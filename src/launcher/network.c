// What this PC is called in its networks, and whether a typed address can be one.
#include "launcher.h"

#include <iphlpapi.h>
#include <netfw.h>
#include <stdio.h>
#include <stdlib.h>
#include <ws2tcpip.h>

#pragma comment(lib, "ws2_32.lib")
#pragma comment(lib, "iphlpapi.lib")
#pragma comment(lib, "ole32.lib")
#pragma comment(lib, "oleaut32.lib")
#pragma comment(lib, "uuid.lib")

// The network at home: the one Windows takes to the internet, if that is a cable or Wi-Fi with a router. A VPN for all traffic takes
// that way for itself, and then the first network that looks like home is meant. Without one it is what Windows takes.
typedef struct { DWORD index, type; int router; UCHAR ip[4]; } Way;

static int looks_like_home(const Way *w)
{
    const int private_address = w->ip[0] == 10 || (w->ip[0] == 172 && w->ip[1] >= 16 && w->ip[1] < 32) || (w->ip[0] == 192 && w->ip[1] == 168);
    return w->router && private_address && (w->type == IF_TYPE_ETHERNET_CSMACD || w->type == IF_TYPE_IEEE80211);
}

static DWORD home_network(const Way *way, int n, DWORD internet) // its index
{
    for (int i = 0; i < n; i++) if (way[i].index == internet && looks_like_home(&way[i])) return internet;
    for (int i = 0; i < n; i++) if (looks_like_home(&way[i])) return way[i].index;
    return internet;
}

int network_inside_pc(const Address *a)
{
    static const wchar_t *const names[] = {L"vEthernet", L"VirtualBox", L"VMware"}; // Hyper-V with WSL, and two others of the kind
    for (int i = 0; i < ARRAYSIZE(names); i++) if (!_wcsnicmp(a->name, names[i], wcslen(names[i]))) return !a->main;
    return 0;
}

static int in_use(const IP_ADAPTER_ADDRESSES *a) { return a->OperStatus == IfOperStatusUp && a->IfType != IF_TYPE_SOFTWARE_LOOPBACK; }

int network_addresses(Address *list, int room)
{
    ULONG size = 32768;
    IP_ADAPTER_ADDRESSES *all = malloc(size);
    const ULONG flags = GAA_FLAG_SKIP_ANYCAST | GAA_FLAG_SKIP_MULTICAST | GAA_FLAG_SKIP_DNS_SERVER | GAA_FLAG_INCLUDE_GATEWAYS;
    ULONG r = all ? GetAdaptersAddresses(AF_INET, flags, NULL, all, &size) : ERROR_OUTOFMEMORY;
    if (r == ERROR_BUFFER_OVERFLOW) {
        free(all);
        all = malloc(size);
        r = all ? GetAdaptersAddresses(AF_INET, flags, NULL, all, &size) : ERROR_OUTOFMEMORY;
    }
    // Which one does Windows take to the internet? (Only a look into the routing table: nothing is sent.)
    struct sockaddr_in anywhere = {.sin_family = AF_INET};
    DWORD best = 0;
    anywhere.sin_addr.s_addr = htonl(0x08080808);
    if (GetBestInterfaceEx((struct sockaddr *)&anywhere, &best) != NO_ERROR) best = 0;
    Way way[32];
    int ways = 0;
    for (const IP_ADAPTER_ADDRESSES *a = r == NO_ERROR ? all : NULL; a && ways < ARRAYSIZE(way); a = a->Next) {
        if (!in_use(a) || !a->FirstUnicastAddress) continue;
        way[ways] = (Way){a->IfIndex, a->IfType, a->FirstGatewayAddress != NULL};
        memcpy(way[ways++].ip, &((const struct sockaddr_in *)a->FirstUnicastAddress->Address.lpSockaddr)->sin_addr, 4);
    }
    const DWORD home = home_network(way, ways, best);
    int n = 0;
    for (int main = 1; r == NO_ERROR && main >= 0; main--) // first that one, then the rest (VPNs mostly)
        for (const IP_ADAPTER_ADDRESSES *a = all; a; a = a->Next) {
            if (!in_use(a) || (a->IfIndex == home) != main) continue;
            for (const IP_ADAPTER_UNICAST_ADDRESS *u = a->FirstUnicastAddress; u && n < room; u = u->Next) {
                const struct sockaddr_in *s = (const struct sockaddr_in *)u->Address.lpSockaddr;
                const UCHAR *b = (const UCHAR *)&s->sin_addr;
                if (s->sin_family != AF_INET || b[0] == 169 || b[0] == 127 || !b[0]) continue; // (169.254: Windows made it up, no network)
                sprintf_s(list[n].ip, sizeof(list[n].ip), "%u.%u.%u.%u", b[0], b[1], b[2], b[3]);
                wcsncpy_s(list[n].name, ARRAYSIZE(list[n].name), a->FriendlyName, _TRUNCATE);
                list[n].bits = u->OnLinkPrefixLength;
                list[n++].main = main;
            }
        }
    free(all);
    return n;
}

int network_good_peer(const wchar_t *text, char out[32])
{
    unsigned a, b, c, d, port;
    int used = 0;
    while (iswspace(*text)) text++;
    const int n = swscanf_s(text, L"%3u.%3u.%3u.%3u%n", &a, &b, &c, &d, &used);
    if (n != 4 || a > 255 || b > 255 || c > 255 || d > 255 || !a || a >= 224) return 0;
    text += used;
    port = 0;
    if (*text == L':') {
        used = 0;
        if (swscanf_s(text + 1, L"%5u%n", &port, &used) != 1 || !port || port > 65535) return 0;
        text += 1 + used;
    }
    if (*text && !iswspace(*text)) return 0;
    while (iswspace(*text)) text++;
    if (*text && *text != L'(') return 0; // "192.168.1.20  (a found game)"
    if (port) sprintf_s(out, 32, "%u.%u.%u.%u:%u", a, b, c, d, port);
    else sprintf_s(out, 32, "%u.%u.%u.%u", a, b, c, d);
    return 1;
}

// ---- the firewall

// A rule counts when it is on, is for this program and for the kind of network the PC is in now. One that blocks wins.
static Wall rule_says(INetFwRule *r, const wchar_t *exe, long profiles)
{
    BSTR name = NULL;
    VARIANT_BOOL on = VARIANT_FALSE;
    NET_FW_RULE_DIRECTION way = NET_FW_RULE_DIR_OUT;
    NET_FW_ACTION action = NET_FW_ACTION_MAX;
    long in = 0;
    wchar_t full[PATH_ROOM] = L"";
    if (INetFwRule_get_ApplicationName(r, &name) == S_OK && name && *name) ExpandEnvironmentStringsW(name, full, PATH_ROOM);
    SysFreeString(name);
    if (_wcsicmp(full, exe)) return WALL_NOT_ASKED;
    INetFwRule_get_Enabled(r, &on), INetFwRule_get_Direction(r, &way), INetFwRule_get_Profiles(r, &in), INetFwRule_get_Action(r, &action);
    if (!on || way != NET_FW_RULE_DIR_IN || !(in & profiles)) return WALL_NOT_ASKED;
    return action == NET_FW_ACTION_BLOCK ? WALL_BLOCKED : WALL_OPEN;
}

Wall network_firewall(const wchar_t *exe) // the thread has called CoInitializeEx
{
    INetFwPolicy2 *policy = NULL;
    INetFwRules *rules = NULL;
    IUnknown *unknown = NULL;
    IEnumVARIANT *list = NULL;
    VARIANT v;
    long profiles = 0;
    int off = 1;
    Wall wall = WALL_UNKNOWN;
    if (FAILED(CoCreateInstance(&CLSID_NetFwPolicy2, NULL, CLSCTX_INPROC_SERVER, &IID_INetFwPolicy2, (void **)&policy))) return wall;
    if (SUCCEEDED(INetFwPolicy2_get_CurrentProfileTypes(policy, &profiles)) && SUCCEEDED(INetFwPolicy2_get_Rules(policy, &rules)) &&
        SUCCEEDED(INetFwRules_get__NewEnum(rules, &unknown)) && SUCCEEDED(IUnknown_QueryInterface(unknown, &IID_IEnumVARIANT, (void **)&list))) {
        for (long bit = 1; bit <= 4; bit <<= 1) { // domain, private, public
            VARIANT_BOOL on = VARIANT_TRUE;
            if (profiles & bit && (FAILED(INetFwPolicy2_get_FirewallEnabled(policy, (NET_FW_PROFILE_TYPE2)bit, &on)) || on)) off = 0;
        }
        wall = off ? WALL_OFF : WALL_NOT_ASKED;
        for (VariantInit(&v); !off && wall != WALL_BLOCKED && IEnumVARIANT_Next(list, 1, &v, NULL) == S_OK; VariantClear(&v)) {
            INetFwRule *r = NULL;
            if (v.vt != VT_DISPATCH || FAILED(IDispatch_QueryInterface(v.pdispVal, &IID_INetFwRule, (void **)&r))) continue;
            wall = max(wall, rule_says(r, exe, profiles)); // (blocked is the highest)
            INetFwRule_Release(r);
        }
        VariantClear(&v);
    }
    if (list) IEnumVARIANT_Release(list);
    if (unknown) IUnknown_Release(unknown);
    if (rules) INetFwRules_Release(rules);
    INetFwPolicy2_Release(policy);
    return wall;
}

// ---- who hosts here?
// The same packets as in lan.c. tools/release.js makes sure that LINK_VERSION is the same there.

enum { LINK_VERSION = 3, SEEK = 12, HERE = 13 };
#define LINK_MAGIC 0x4C335743u
#pragma pack(push, 1)
typedef struct { uint32_t magic; uint8_t version, type; uint16_t size; uint32_t token, count; } Header;
typedef struct { char version[16]; uint32_t game; uint64_t files; } Make;
typedef struct { Header h; uint64_t nonce, id; Make make; char name[24], map[32]; } Notice;
#pragma pack(pop)
_Static_assert(sizeof(Notice) == 116, "Notice");

SOCKET network_seek_open(void) // not bound to a port by us: Windows would ask about the firewall
{
    u_long on = 1;
    BOOL yes = TRUE;
    SOCKET s = socket(AF_INET, SOCK_DGRAM, IPPROTO_UDP);
    if (s == INVALID_SOCKET) return s;
    ioctlsocket(s, FIONBIO, &on);
    setsockopt(s, SOL_SOCKET, SO_BROADCAST, (const char *)&yes, sizeof(yes));
    return s;
}

static void ask(SOCKET s, uint64_t number, uint32_t ip, int port) // ip as the network writes it
{
    const Notice q = {.h = {LINK_MAGIC, LINK_VERSION, SEEK, sizeof(q) - sizeof(q.h), 0, 0}, .nonce = number};
    struct sockaddr_in to = {.sin_family = AF_INET, .sin_port = htons((u_short)port)};
    to.sin_addr.s_addr = ip;
    sendto(s, (const char *)&q, sizeof(q), 0, (const struct sockaddr *)&to, sizeof(to));
}

void network_seek(SOCKET s, uint64_t number, int port)
{
    Address list[16];
    const int n = network_addresses(list, ARRAYSIZE(list));
    for (int i = 0; i < n; i++) {
        struct in_addr a;
        if (list[i].bits < 1 || list[i].bits > 30 || inet_pton(AF_INET, list[i].ip, &a) != 1) continue; // (many VPNs have no network to ask)
        ask(s, number, a.s_addr | htonl(0xFFFFFFFFu >> list[i].bits), port);
    }
}

static void plain_text(char *out, const char *in, int size) // from a stranger: only plain signs
{
    int n = 0;
    for (; n < size && in[n]; n++) out[n] = in[n] >= 32 && in[n] < 127 ? in[n] : '?';
    out[n] = 0;
}

int network_heard(SOCKET s, uint64_t number, Found *out)
{
    Notice p;
    struct sockaddr_in from;
    char ip[INET_ADDRSTRLEN];
    for (int i = 0; i < 100; i++) {
        int size = sizeof(from);
        const int n = recvfrom(s, (char *)&p, sizeof(p), 0, (struct sockaddr *)&from, &size);
        if (n == SOCKET_ERROR && WSAGetLastError() == WSAEWOULDBLOCK) return 0;
        if (n != sizeof(p) || p.h.magic != LINK_MAGIC || p.h.type != HERE || p.h.size != sizeof(p) - sizeof(p.h) || p.nonce != number || !inet_ntop(AF_INET, &from.sin_addr, ip, sizeof(ip))) continue;
        out->id = p.id;
        if (ntohs(from.sin_port) == 28960) strcpy_s(out->peer, sizeof(out->peer), ip);
        else sprintf_s(out->peer, sizeof(out->peer), "%s:%d", ip, ntohs(from.sin_port));
        plain_text(out->name, p.name, sizeof(p.name));
        plain_text(out->map, p.map, sizeof(p.map));
        plain_text(out->version, p.make.version, sizeof(p.make.version));
        return 1;
    }
    return 0;
}
