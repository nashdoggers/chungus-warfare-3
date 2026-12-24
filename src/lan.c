// The direct link between the two players: one UDP socket of our own, no online service.
//
// The game sends to a partner only through a "connection number" that the online service's network layer hands out
// (docs/re/COOP-SESSION.md, route A). Here the number 105, the last one in that layer's table, stands for our partner.
// The hooks below carry packets for 105 over our socket and answer "connected" while the link is up. Packets for any
// other number are not sent at all. The game's own lobby and message code runs on top unchanged.
//
//   joiner -> host   HELLO                       host -> joiner   CHALLENGE (proves that the address is real)
//   joiner -> host   JOIN with that cookie       host -> joiner   WELCOME with the lobby record, or WAIT (no lobby yet)
//   then DATA both ways, PING twice a second, BYE at the end. SIDE carries the small messages of sync.c.
//   PATH_ASK and PATH_ANSWER: the partner's address has changed (a router does that); is it really him?
//   SEEK and HERE: who hosts in this home network? Only asked while searching, only answered with an open lobby.
// Every knock says which mod version, which DLL, game build and scripts its sender has. Different ones would be two different
// missions: then the joiner is not let in, and both players are told why.
//
// A game is for two. While somebody is in, and also when he is away for a while, nobody else gets an answer: who the partner is
// counts by his address, or by the token of the last link when that has changed. cw3_leave on the host makes room for somebody else as
// soon as the old partner's game has ended or the line to it is dead, a new start of the game there at once. What a partner sends is
// looked at before the game reads it (lan_guard.c).
//
// A thread reads the socket, so the link also lives while the main thread loads a level. In a mission a break of 25 s is survived; after
// 30 s of silence the link is over, and the mission is ended on both PCs. In the lobby and while nobody plays it is 12 s.
// The token keeps strangers out who cannot read the traffic. Nothing is encrypted: use a VPN on networks you don't trust.
// The log goes to others when something is wrong, so it has the first number of an address only, and never a player's name.
//
// Settings: port, peer (ip[:port]; empty or "search" = look in the home network), name (what others see in their list).
// With dev = 1 a bad network can be played: net_delay, net_jitter (ms, one way), net_loss, net_twice, net_swap (percent).
// status "lan": off, listening, connecting, joined, lost.
// Console: cw3_join [ip[:port] or number in the list], cw3_search, cw3_net (dev). Menus can read cw3_lan_text, cw3_game_1 to 8.
#define WIN32_LEAN_AND_MEAN
#include <winsock2.h>
#include <ws2tcpip.h>
#include <mswsock.h>
#include <bcrypt.h>
#include <share.h>
#include <stdarg.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "mod.h"
#include "session.h"
#include "sync.h"

#pragma comment(lib, "ws2_32.lib")
#pragma comment(lib, "bcrypt.lib")

enum {
    PARTNER = 105,          // our partner's connection number. The table has 106 entries and is filled from 0
    ADR_IP = 4,             // netadr type of a normal address
    LINK_VERSION = 3,
    GAME_MAX = 0x4EE - 2,   // the most the game's own layer takes (22ADA9), less the checksum it would add
    RECORD_SIZE = 61,       // session record: 8 bytes ID, 37 bytes address, 16 bytes key
    QUEUE = 512, SIDE_QUEUE = 16,
    KNOCK_EVERY = 500, KNOCK_REFUSED = 3000, PING_EVERY = 500,
    LINK_TIMEOUT = 12000,   // the game's lobby drops a silent member after the same time (86BA9)
    MISSION_TIMEOUT = 30000, // a slow line must not end the evening. The game itself gives up after 60 s then (launch.c, coop_hosttimeout)
    DEFAULT_PORT = 28960,
    SEEK_EVERY = 1000, SEEK_FOR = 60000, FOUND = 8, FOUND_STAYS = 4000,
    SETTLE_FOUND = 1500,    // a second host has this long to answer before the only one is taken
    MENU_SETTLE = 3000,     // how long the menu has to be up before we join
    ACCEPT_TIMEOUT = 25000, // the game itself gives up after 23 s (86C03)
    MAX_TRIES = 10,
    MOST_ANSWERS = 20,      // a second, to callers who are not our partner yet
};
#define LINK_MAGIC 0x4C335743u // "CW3L"

// ---- the game's structures ----------------------------------------------------------------------

typedef struct { int type; uint8_t ip[4]; uint16_t port; uint8_t other[10]; int number; } NetAdr;
typedef struct { int overflowed, read_only; uint8_t *data; int max_size, size, read_count, bit; } Msg;
_Static_assert(sizeof(NetAdr) == 0x18 && offsetof(NetAdr, number) == 0x14, "NetAdr");
_Static_assert(offsetof(Msg, data) == 8 && offsetof(Msg, size) == 0x14, "Msg");

enum { SESSION_ACTIVE = 0x10, SESSION_RECORD = 0x11, SESSION_MEMBER_1 = 0x68, SESSION_MEMBER_2 = 0xA0 }; // 22EE60, 22CD40

static uint8_t (*send_original)(int size, const void *data, const NetAdr *to);
static void **(*handle_original)(void **out, const NetAdr *adr);
static int (*status_original)(const NetAdr *adr);
static uint8_t (*Session_Join)(void *session, int controller, int flags, const void *record, void *zero, int public_slots, int private_slots);
static uint8_t (*Coop_JoinSession)(int client, int controller, const void *record, int *number, uint16_t *port);
static void (*NET_ReliableReset)(const NetAdr *adr);

static const volatile uint8_t *coop_active, *coop_host, *party_active, *party_host;
static const volatile int32_t *client_state;     // 0 in the menu; joining needs 2 or less; 4 and up in a level
static const volatile int32_t *menu_state;       // 0: no menu open
static uint8_t *const volatile *party_session;
static const volatile uint64_t *live_xuids;      // 0 until the game has read the player ID

// ---- packets ------------------------------------------------------------------------------------

typedef enum { HELLO = 1, CHALLENGE, JOIN, WELCOME, WAIT, DATA, PING, BYE, SIDE, PATH_ASK, PATH_ANSWER, SEEK, HERE } PacketType;

#pragma pack(push, 1)
typedef struct { uint32_t magic; uint8_t version, type; uint16_t size; uint32_t token, count; } Header; // the same in every link version. size: of what follows
typedef struct { char version[8]; uint64_t dll; uint32_t game; uint64_t files; } Make; // mod version, this DLL, build of the game, scripts
_Static_assert(sizeof(CW3_VERSION) <= 8, "the version has to fit"); // up to 0.4.0 the text had 16 bytes and the DLL was not compared: "0.4.0" still reads the same
// A question is never shorter than its answer, so nobody can use us to flood others: HELLO, CHALLENGE, JOIN, WAIT; SEEK, HERE.
typedef struct { uint64_t nonce, cookie; Make make; } Knock;
typedef struct { uint64_t nonce, id; Make make; char name[24], map[32]; } Notice;
typedef struct { uint64_t nonce; uint8_t record[RECORD_SIZE]; } Welcome;
typedef struct { uint32_t sent, echo, held, highest, got; } Ping; // microseconds; the last two say what came through of the other's packets
typedef struct { Header h; union { Knock knock; Notice notice; Welcome welcome; Ping ping; uint64_t number; uint8_t game[GAME_MAX]; } u; } Packet;
#pragma pack(pop)
_Static_assert(sizeof(Header) == 16 && sizeof(Packet) == 16 + GAME_MAX, "Packet");

typedef enum { FITS, OTHER_MOD, OTHER_DLL, OTHER_GAME, OTHER_FILES } Fit;

// Which of our own addresses a packet came to; 0 when it went to everybody. A PC with several network cards has to answer from
// the same one: the other PC does not know its other addresses.
typedef IN_ADDR Local;

static SOCKET sock = INVALID_SOCKET;
static LPFN_WSARECVMSG receive_with_local;
static LPFN_WSASENDMSG send_with_local;
static HANDLE reader;
static volatile LONG stopping;
static int is_host, own_port, dev;
static int only_here;                         // this copy uses another player ID, for tests: only with a partner on this PC
static uint8_t secret[16];
static uint64_t own_id;                       // of this start, so that a host with two cards is one line in the list
static char own_name[24];

// Everything from here to the next line is shared by the reader thread and the game's threads, under `lock`.
static SRWLOCK lock = SRWLOCK_INIT;
static struct {
    int up, left;              // left: he said goodbye
    unsigned generation;       // counts links; packets of a new one wait until frame() has cleaned up after the old one
    struct sockaddr_in peer, first; // where he is now; the address the game knows him by, which stays
    Local via;
    uint32_t token, out_count, in_count;
    uint64_t seen;             // bit n: packet in_count - n has come
    uint64_t nonce;
    ULONGLONG heard, next_ping;
    ULONGLONG silence;         // the longest time without a packet of his, since sync.c last asked
    uint32_t got, ping_sent, ping_at; // his last ping
    uint32_t trip, trip_min, trip_max, his_highest, his_got;
} line;
static struct { struct sockaddr_in at; uint64_t number; ULONGLONG next, until; } path; // an address that may be his new one
static struct { int wanted, by_search, asking, fresh, has_cookie, unanswered, told_to_wait; Fit fit; Make other; struct sockaddr_in host; uint64_t nonce, cookie; ULONGLONG next, answered; } knock; // joiner
static struct { int open; Fit refused; Make other; char map[32]; } door; // host: somebody may come in; who was sent away, and why
static struct { int known, barred; IN_ADDR at, barred_at; uint32_t token; unsigned turned_away; struct sockaddr_in last; } partner; // host: the one who has been in; others who called since
static struct { uint32_t token; IN_ADDR host; } last_link; // joiner: so that the host knows us with a new address
static struct { int ended; char text[200]; } guard; // the partner sent something that no game sends
static char partner_name[33];
static struct { ULONGLONG until, next; uint64_t nonce; } seek; // joiner
static struct { int used; uint64_t id; struct sockaddr_in at; Make make; char name[24], map[32]; ULONGLONG first, heard; } found[FOUND];
static struct { IN_ADDR at, mask; } cards[32];
static int card_count;
static uint8_t lobby[RECORD_SIZE];            // host: our record; joiner: the host's
static struct { unsigned sent, received, missing, ignored, too_long, no_room, refused, repeated, unknown; int other_link; } tally;
static struct { uint16_t size; uint8_t data[GAME_MAX]; } queue[QUEUE];
static unsigned queue_in, queue_out;          // free running
static unsigned delivering;                   // the generation the game may read
static struct { uint16_t size; uint8_t data[SYNC_SIDE_MAX]; } side_queue[SIDE_QUEUE];
static unsigned side_in, side_out;            // free running
static Make ours;                             // files is 0 until frame() knows it
// ----

static LONGLONG micros(void)
{
    static LARGE_INTEGER rate;
    LARGE_INTEGER t;
    if (!rate.QuadPart) QueryPerformanceFrequency(&rate);
    QueryPerformanceCounter(&t);
    return t.QuadPart / rate.QuadPart * 1000000 + t.QuadPart % rate.QuadPart * 1000000 / rate.QuadPart;
}

static void random_bytes(void *out, ULONG size)
{
    if (BCryptGenRandom(NULL, out, size, BCRYPT_USE_SYSTEM_PREFERRED_RNG) < 0) { // does not fail in practice; never leave zeros
        LARGE_INTEGER t;
        for (ULONG i = 0; i < size; i++) { QueryPerformanceCounter(&t); ((uint8_t *)out)[i] = (uint8_t)(t.LowPart * 167 >> 3); }
    }
}

static uint64_t random_id(void)
{
    uint64_t v;
    do random_bytes(&v, sizeof(v)); while (!v);
    return v;
}

static int same_address(const struct sockaddr_in *a, const struct sockaddr_in *b)
{
    return a->sin_addr.s_addr == b->sin_addr.s_addr && a->sin_port == b->sin_port;
}

// Text from the network goes to the log, to menus and into the game's message box, which has signs with a meaning of their own.
static void plain(char *out, int room, const char *in, int size)
{
    int n = 0;
    for (int i = 0; i < size && n < room - 1 && in[i]; i++)
        if (strchr("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 ._-", in[i])) out[n++] = in[i];
    memset(out + n, 0, (size_t)(room - n));
}

// "84.x.x.x:28960". The log is passed on when something does not work, and an address says where somebody lives. Those of a VPN
// or a home network are cut as well: a VPN's are as good as a name.
static const char *short_address(const struct sockaddr_in *a)
{
    static __declspec(thread) char text[32];
    sprintf_s(text, sizeof(text), "%u.x.x.x:%d", (unsigned)(ntohl(a->sin_addr.s_addr) >> 24), ntohs(a->sin_port));
    return text;
}

static Fit compare(const Make *other)
{
    if (strncmp(other->version, ours.version, sizeof(ours.version))) return OTHER_MOD;
    if (other->dll != ours.dll) return OTHER_DLL;
    return other->game != ours.game ? OTHER_GAME : other->files != ours.files ? OTHER_FILES : FITS;
}

// Only the real owner of an address sees the cookie we send there. Nothing is stored until it comes back.
static uint64_t cookie_for(const struct sockaddr_in *who, uint64_t nonce)
{
    uint8_t in[14], out[32] = {0};
    uint64_t v;
    memcpy(in, &who->sin_addr, 4);
    memcpy(in + 4, &who->sin_port, 2);
    memcpy(in + 6, &nonce, 8);
    if (BCryptHash(BCRYPT_HMAC_SHA256_ALG_HANDLE, secret, sizeof(secret), in, sizeof(in), out, sizeof(out)) < 0) return 0; // 0 is never accepted
    memcpy(&v, out, sizeof(v));
    return v ? v : 1;
}

static int wire(const void *bytes, int size, const struct sockaddr_in *to, Local via)
{
    if (send_with_local && via.s_addr) {
        union { WSACMSGHDR align; char room[WSA_CMSG_SPACE(sizeof(IN_PKTINFO))]; } control = {0};
        const IN_PKTINFO info = { via, 0 };
        WSABUF data = { (ULONG)size, (char *)bytes };
        WSAMSG m = { (struct sockaddr *)to, sizeof(*to), &data, 1, { sizeof(control), control.room }, 0 };
        DWORD sent;
        control.align.cmsg_len = WSA_CMSG_LEN(sizeof(info));
        control.align.cmsg_level = IPPROTO_IP;
        control.align.cmsg_type = IP_PKTINFO;
        memcpy(WSA_CMSG_DATA(&control.align), &info, sizeof(info));
        if (!send_with_local(sock, &m, 0, &sent, NULL, NULL)) return 1;
        // That address may be gone (cable out, Wi-Fi on): then Windows picks the way.
    }
    return sendto(sock, (const char *)bytes, size, 0, (const struct sockaddr *)to, sizeof(*to)) == size;
}

// ---- a bad network, for tests with dev = 1. Each copy spoils what it sends, so a round trip has the delay twice.
// Packets keep their order in spite of the jitter, as on most real lines; net_swap takes some out of it.

typedef struct { LONGLONG due; int size; struct sockaddr_in to; Local via; uint8_t bytes[sizeof(Packet)]; } Held;
enum { HELD = 1024 };
static struct { int on, delay, jitter, loss, twice, swap; ULONGLONG out_until; LONGLONG last_due; Held *held; uint32_t dice; unsigned lost, doubled, swapped; } sim; // chances: of 10000

static int dice(int sides)
{
    sim.dice ^= sim.dice << 13;
    sim.dice ^= sim.dice >> 17;
    sim.dice ^= sim.dice << 5;
    return (int)(sim.dice % (uint32_t)sides);
}

static void sim_send(const void *bytes, int size, const struct sockaddr_in *to, Local via)
{
    if (GetTickCount64() < sim.out_until || dice(10000) < sim.loss) { sim.lost++; return; }
    const int twice = dice(10000) < sim.twice;
    sim.doubled += (unsigned)twice;
    for (int copy = 0; copy <= twice; copy++) {
        LONGLONG due = micros() + sim.delay * 1000LL + (sim.jitter ? dice(sim.jitter * 2000) - sim.jitter * 1000LL : 0);
        if (dice(10000) < sim.swap) { due += 20000 + dice(60000); sim.swapped++; }
        else due = sim.last_due = max(due, sim.last_due + 1);
        int i = 0;
        while (i < HELD && sim.held[i].size) i++;
        if (i == HELD) { sim.lost++; return; }
        sim.held[i].due = due;
        sim.held[i].size = size;
        sim.held[i].to = *to;
        sim.held[i].via = via;
        memcpy(sim.held[i].bytes, bytes, (size_t)size);
    }
}

static void sim_release(void)
{
    for (const LONGLONG now = micros();;) {
        Held *first = NULL;
        for (Held *h = sim.held; h < sim.held + HELD; h++) if (h->size && h->due <= now && (!first || h->due < first->due)) first = h;
        if (!first) return;
        wire(first->bytes, first->size, &first->to, first->via);
        first->size = 0;
    }
}

static int sim_start(void)
{
    if (!sim.held) sim.held = calloc(HELD, sizeof(Held));
    if (!sim.dice) random_bytes(&sim.dice, sizeof(sim.dice));
    sim.dice |= 1;
    return sim.on = sim.held != NULL;
}

// ---- sending

static int transmit(PacketType type, uint32_t token, uint32_t count, const void *body, int size, const struct sockaddr_in *to, Local via)
{
    Packet p;
    if (size < 0 || size > (int)sizeof(p.u)) return 0;
    p.h = (Header){ LINK_MAGIC, LINK_VERSION, (uint8_t)type, (uint16_t)size, token, count };
    if (size) memcpy(&p.u, body, (size_t)size);
    if (sim.on) { sim_send(&p, (int)sizeof(Header) + size, to, via); return 1; }
    return wire(&p, (int)sizeof(Header) + size, to, via);
}

static int transmit_line(PacketType type, const void *body, int size)
{
    return transmit(type, line.token, ++line.out_count, body, size, &line.peer, line.via);
}

// ---- the link

static void open_line(const struct sockaddr_in *peer, Local via, uint64_t nonce, uint32_t token, ULONGLONG now)
{
    const unsigned generation = line.generation + 1;
    memset(&line, 0, sizeof(line));
    memset(&path, 0, sizeof(path));
    line.up = 1;
    line.generation = generation;
    line.peer = line.first = *peer;
    line.via = via;
    line.nonce = nonce;
    line.token = token;
    if (!is_host) { last_link.token = token; last_link.host = peer->sin_addr; }
    line.heard = now;
    queue_in = queue_out = 0;
    side_in = side_out = 0;
}

static void new_knock(void)
{
    knock.nonce = random_id();
    knock.has_cookie = knock.unanswered = knock.fresh = knock.told_to_wait = 0;
    knock.fit = FITS;
    knock.next = 0;
}

// What has arrived stays readable: a last "the host has ended the game" often comes just before the BYE.
static void close_line(const char *why)
{
    if (line.up) log_printf("lan: link %u ends: %s", line.generation, why); // here and not in frame(): the game may be stuck in a load
    line.up = 0;
    line.token = 0;
    if (!is_host) new_knock();
}

// The two do not go on together: he is told, and we neither call him nor wait for him.
static void end_for_good(const char *why)
{
    const uint8_t could_not = 1; // a BYE with something in it: not the player left, his game could not go on
    for (int i = 0; i < 3 && line.up; i++) transmit_line(BYE, &could_not, 1); // any of them may get lost
    close_line(why);
    knock.wanted = knock.asking = 0;
}

// Host: is this the one we play with? As long as nobody was in, everybody may be.
static int may_be_partner(const Packet *p, const struct sockaddr_in *from)
{
    if (partner.barred && from->sin_addr.s_addr == partner.barred_at.s_addr) return 0;
    if (line.up && from->sin_addr.s_addr != line.peer.sin_addr.s_addr) return p->h.token && p->h.token == line.token;
    return line.up || !partner.known || from->sin_addr.s_addr == partner.at.s_addr || (p->h.token && p->h.token == partner.token);
}

// To somebody who has shown nothing yet, we say little and not often. Our partner always gets an answer.
static int may_answer(const Packet *p, const struct sockaddr_in *from, ULONGLONG now)
{
    static ULONGLONG second;
    static int answers;
    if (!may_be_partner(p, from)) { partner.turned_away++; partner.last = *from; return 0; }
    if (line.up || partner.known) return 1;
    if (now / 1000 != second) { second = now / 1000; answers = 0; }
    return answers < MOST_ANSWERS && ++answers;
}

static void host_packet(const Packet *p, const struct sockaddr_in *from, Local via, ULONGLONG now)
{
    if (p->h.size != sizeof(Knock) || (p->h.type != HELLO && p->h.type != JOIN) || !may_answer(p, from, now)) { tally.ignored++; return; }
    const uint64_t nonce = p->u.knock.nonce, cookie = cookie_for(from, nonce);
    const Knock answer = { nonce, cookie, ours };
    if (!nonce || !cookie || !ours.files) { tally.ignored++; return; }
    if (p->h.type == HELLO) { transmit(CHALLENGE, 0, 0, &answer, sizeof(answer), from, via); return; }
    if (p->u.knock.cookie != cookie) { tally.ignored++; return; }
    // From here on the address is real.
    const int his = line.up && same_address(from, &line.peer);
    if (his && line.nonce != nonce) close_line("the other copy was started again");
    const Fit fit = compare(&p->u.knock.make);
    if (fit != FITS) { door.refused = fit; door.other = p->u.knock.make; } // he compares by himself
    if (fit != FITS || !door.open || (line.up && !his)) { transmit(WAIT, 0, 0, &answer, sizeof(answer), from, via); return; }
    if (!line.up) {
        uint32_t token;
        do random_bytes(&token, sizeof(token)); while (!token);
        open_line(from, via, nonce, token, now);
    }
    Welcome w;
    w.nonce = nonce;
    memcpy(w.record, lobby, RECORD_SIZE);
    transmit(WELCOME, line.token, 0, &w, sizeof(w), from, via);
}

static void joiner_packet(const Packet *p, const struct sockaddr_in *from, Local via, ULONGLONG now)
{
    const int answer = (p->h.type == CHALLENGE || p->h.type == WAIT) && p->h.size == sizeof(Knock) && p->u.knock.nonce == knock.nonce;
    const int welcome = p->h.type == WELCOME && p->h.size == sizeof(Welcome) && p->u.welcome.nonce == knock.nonce && p->h.token;
    if (!knock.wanted || !same_address(from, &knock.host) || (!answer && !welcome)) { tally.ignored++; return; }
    knock.unanswered = 0;
    knock.answered = now;
    if (welcome) {
        if (!line.up || line.token != p->h.token) open_line(from, via, knock.nonce, p->h.token, now);
        memcpy(lobby, p->u.welcome.record, RECORD_SIZE);
        knock.fresh = 1;
        knock.fit = FITS;
        knock.asking = knock.told_to_wait = 0;
        return;
    }
    knock.fit = compare(&p->u.knock.make);
    knock.other = p->u.knock.make;
    if (p->h.type == WAIT) { knock.told_to_wait = 1; return; }
    if (!knock.has_cookie) knock.next = 0; // (repeats do not make us talk faster)
    knock.cookie = p->u.knock.cookie;
    knock.has_cookie = 1;
}

// ---- who hosts in this home network?

static void look_at_cards(ULONGLONG now)
{
    static INTERFACE_INFO list[ARRAYSIZE(cards)];
    static ULONGLONG next;
    DWORD bytes = 0;
    if (now < next) return;
    next = now + 3000; // cards come and go
    card_count = 0;
    if (WSAIoctl(sock, SIO_GET_INTERFACE_LIST, NULL, 0, list, sizeof(list), &bytes, NULL, NULL)) return;
    for (DWORD i = 0; i < bytes / sizeof(*list); i++) {
        const IN_ADDR at = list[i].iiAddress.AddressIn.sin_addr, mask = list[i].iiNetmask.AddressIn.sin_addr;
        if (!(list[i].iiFlags & IFF_UP) || (list[i].iiFlags & IFF_LOOPBACK) || !at.s_addr || !mask.s_addr) continue;
        cards[card_count].at = at;
        cards[card_count++].mask = mask;
    }
}

static Local near_card(const struct sockaddr_in *who) // our address in the network he is in, or 0
{
    for (int i = 0; i < card_count; i++) if (!((who->sin_addr.s_addr ^ cards[i].at.s_addr) & cards[i].mask.s_addr)) return cards[i].at;
    return (Local){0};
}

static int is_makeshift(IN_ADDR at) { return (ntohl(at.s_addr) & 0xFFFF0000u) == 0xA9FE0000u; } // 169.254.x.x: a card nobody gave an address

static void ask_everybody(ULONGLONG now)
{
    Notice question = { .nonce = seek.nonce, .make = ours };
    look_at_cards(now);
    for (int i = 0; i < card_count; i++) { // 255.255.255.255 would leave through one card only
        const uint32_t mask = ntohl(cards[i].mask.s_addr);
        if (mask >= 0xFFFFFFFEu) continue; // most VPNs: no network to ask
        struct sockaddr_in to = { .sin_family = AF_INET, .sin_port = htons(DEFAULT_PORT) };
        to.sin_addr.s_addr = cards[i].at.s_addr | ~cards[i].mask.s_addr;
        transmit(SEEK, 0, 0, &question, sizeof(question), &to, cards[i].at);
    }
}

static void seek_packet(const Packet *p, const struct sockaddr_in *from, ULONGLONG now)
{
    static ULONGLONG second;
    static int answers;
    if (now / 1000 != second) { second = now / 1000; answers = 0; }
    look_at_cards(now);
    const Local via = near_card(from);
    if (!is_host || !door.open || line.up || !ours.files || p->h.size != sizeof(Notice) || !via.s_addr || !may_be_partner(p, from) || ++answers > MOST_ANSWERS) { tally.ignored++; return; }
    Notice here = { .nonce = p->u.notice.nonce, .id = own_id, .make = ours };
    memcpy(here.name, own_name, sizeof(here.name));
    memcpy(here.map, door.map, sizeof(here.map));
    transmit(HERE, 0, 0, &here, sizeof(here), from, via);
}

static void here_packet(const Packet *p, const struct sockaddr_in *from, ULONGLONG now)
{
    int at = -1;
    if (is_host || now >= seek.until || p->h.size != sizeof(Notice) || p->u.notice.nonce != seek.nonce) { tally.ignored++; return; }
    for (int i = FOUND - 1; i >= 0; i--) {
        if (found[i].used && found[i].id == p->u.notice.id) { at = i; break; }
        if (!found[i].used) at = i;
    }
    if (at < 0) return;
    if (!found[at].used) { found[at].used = 1; found[at].id = p->u.notice.id; found[at].first = now; found[at].at = *from; }
    if (is_makeshift(found[at].at.sin_addr) && !is_makeshift(from->sin_addr)) found[at].at = *from;
    if (!same_address(from, &found[at].at)) return; // the same host through another card
    found[at].heard = now;
    found[at].make = p->u.notice.make;
    plain(found[at].name, sizeof(found[at].name), p->u.notice.name, sizeof(p->u.notice.name));
    plain(found[at].map, sizeof(found[at].map), p->u.notice.map, sizeof(p->u.notice.map));
}

// ---- every packet

// A router may give the partner a new address in the middle of the game. His packets still have the token, so they are taken,
// but ours go to the new address only after he has shown that he can read there.
static void other_path(const Packet *p, const struct sockaddr_in *from, Local via, int newer, ULONGLONG now)
{
    if (p->h.type == PATH_ANSWER && p->h.size == sizeof(uint64_t) && path.number && p->u.number == path.number && same_address(from, &path.at)) {
        log_printf("lan: link %u goes on with the partner's new address %s", line.generation, short_address(from));
        line.peer = *from;
        line.via = via;
        if (!is_host) knock.host = *from;
        path.number = 0;
    } else if (newer && now >= path.next) {
        if (!path.number || now >= path.until || !same_address(from, &path.at)) { path.number = random_id(); path.until = now + 5000; }
        path.at = *from;
        path.next = now + 500;
        transmit(PATH_ASK, line.token, ++line.out_count, &path.number, sizeof(path.number), from, via);
    }
}

// 1 when this packet is new. Counts what is missing.
static int count_packet(uint32_t count, int *newer)
{
    const int32_t ahead = (int32_t)(count - line.in_count);
    *newer = ahead > 0;
    if (ahead > 0) {
        tally.missing += (unsigned)ahead - 1;
        line.in_count = count;
        line.seen = ahead < 64 ? line.seen << ahead | 1 : 1;
    } else {
        if (ahead <= -64 || line.seen >> -ahead & 1) { tally.repeated++; return 0; }
        line.seen |= 1ull << -ahead;
        if (tally.missing) tally.missing--; // came late after all
    }
    line.got++;
    return 1;
}

static void ping_packet(const Ping *p)
{
    const uint32_t now = (uint32_t)micros();
    line.ping_sent = p->sent;
    line.ping_at = now;
    line.his_highest = p->highest;
    line.his_got = p->got;
    if (!p->echo) return;
    const uint32_t trip = now - p->echo - p->held;
    if (trip > 60000000) return;
    line.trip = line.trip ? line.trip + ((int32_t)(trip - line.trip)) / 8 : trip;
    line.trip_min = line.trip_min ? min(line.trip_min, trip) : trip;
    line.trip_max = max(line.trip_max, trip);
}

static void on_packet(const Packet *p, int size, const struct sockaddr_in *from, Local via, ULONGLONG now)
{
    if (size < (int)sizeof(Header) || p->h.magic != LINK_MAGIC || p->h.size != size - (int)sizeof(Header) || from->sin_family != AF_INET
        || (only_here && from->sin_addr.s_addr != htonl(INADDR_LOOPBACK))) { tally.ignored++; return; }
    if (p->h.version != LINK_VERSION) {
        // All that every link version understands is the header. So the answer to a caller is just that, and he can say why it does not work.
        tally.ignored++;
        tally.other_link = p->h.version;
        if (is_host && p->h.type == HELLO && may_answer(p, from, now)) transmit(WAIT, 0, 0, NULL, 0, from, via);
        else if (!is_host && knock.wanted && !line.up && same_address(from, &knock.host)) {
            knock.fit = OTHER_MOD;
            memset(&knock.other, 0, sizeof(knock.other));
            knock.unanswered = 0;
            knock.answered = now;
        }
        return;
    }
    if (p->h.type == SEEK) { seek_packet(p, from, now); return; }
    if (p->h.type == HERE) { here_packet(p, from, now); return; }
    if (p->h.type < DATA) {
        if (is_host) host_packet(p, from, via, now);
        else joiner_packet(p, from, via, now);
        return;
    }
    if (p->h.type > PATH_ANSWER || !line.up || p->h.token != line.token) { tally.ignored++; return; }
    int newer;
    line.silence = max(line.silence, now - line.heard);
    line.heard = now;
    if (!count_packet(p->h.count, &newer)) return;
    if (!same_address(from, &line.peer)) other_path(p, from, via, newer, now);
    switch (p->h.type) {
    case BYE:
        close_line("the other copy has left");
        line.left = p->h.size ? 2 : 1;
        return;
    case PING:
        if (p->h.size == sizeof(Ping)) ping_packet(&p->u.ping);
        return;
    case PATH_ASK:
        if (p->h.size == sizeof(uint64_t)) transmit_line(PATH_ANSWER, &p->u.number, sizeof(uint64_t));
        return;
    case SIDE:
        if (!p->h.size || p->h.size > SYNC_SIDE_MAX || side_in - side_out >= SIDE_QUEUE) return; // no room: sync.c sends again
        side_queue[side_in % SIDE_QUEUE].size = p->h.size;
        memcpy(side_queue[side_in % SIDE_QUEUE].data, p->u.game, p->h.size);
        side_in++;
        return;
    case DATA:
        if (!p->h.size) return;
        if (queue_in - queue_out >= QUEUE) { tally.no_room++; return; } // the game is not reading (loading): it asks again later
        queue[queue_in % QUEUE].size = p->h.size;
        memcpy(queue[queue_in % QUEUE].data, p->u.game, p->h.size);
        queue_in++;
        tally.received++;
    }
}

static volatile LONGLONG last_frame; // when the game last ran a frame

static void on_time(ULONGLONG now)
{
    static ULONGLONG next_note;
    const int mission = *coop_active && !*party_active;
    if (line.up && now - line.heard > (ULONGLONG)(mission ? MISSION_TIMEOUT : LINK_TIMEOUT)) {
        transmit_line(BYE, NULL, 0); // perhaps only one direction is dead
        close_line(mission ? "no answer for 30 s" : "no answer for 12 s");
    }
    const ULONGLONG frame_at = (ULONGLONG)last_frame, quiet = frame_at && now > frame_at ? now - frame_at : 0;
    if (quiet < 10000) next_note = 0;
    else if (line.up && now >= next_note) {
        next_note = now + 20000;
        log_printf("lan: link %u is up, last heard %llu ms ago; the game has been busy for %llu s", line.generation, now - line.heard, quiet / 1000);
    }
    if (line.up && now >= line.next_ping) {
        const uint32_t t = (uint32_t)micros();
        const Ping ping = { t | 1, line.ping_sent, line.ping_sent ? t - line.ping_at : 0, line.in_count, line.got };
        line.next_ping = now + PING_EVERY;
        transmit_line(PING, &ping, sizeof(ping));
    }
    if (is_host || !ours.files) return;
    if (knock.wanted && (!line.up || knock.asking) && now >= knock.next) {
        if (++knock.unanswered > 6) knock.has_cookie = 0; // the host was restarted: its old cookies are worth nothing
        const Knock k = { knock.nonce, knock.has_cookie ? knock.cookie : 0, ours };
        transmit(knock.has_cookie ? JOIN : HELLO, last_link.host.s_addr == knock.host.sin_addr.s_addr ? last_link.token : 0, 0, &k, sizeof(k), &knock.host, (Local){0});
        knock.next = now + (knock.fit == FITS ? KNOCK_EVERY : KNOCK_REFUSED);
    }
    if (now < seek.until && now >= seek.next) { seek.next = now + SEEK_EVERY; ask_everybody(now); }
    for (int i = 0; i < FOUND; i++) if (found[i].used && now - found[i].heard > FOUND_STAYS) found[i].used = 0;
}

// The size of one packet, or -1 with the reason in *error.
static int receive(Packet *p, struct sockaddr_in *from, Local *via, int *error)
{
    _Alignas(8) char control[WSA_CMSG_SPACE(sizeof(IN_PKTINFO)) + 64];
    WSABUF data = { sizeof(*p), (char *)p };
    WSAMSG m = { (struct sockaddr *)from, sizeof(*from), &data, 1, { sizeof(control), control }, 0 };
    DWORD size = 0;
    *via = (Local){0};
    if (!receive_with_local) {
        int from_size = sizeof(*from);
        const int n = recvfrom(sock, (char *)p, sizeof(*p), 0, (struct sockaddr *)from, &from_size);
        *error = n < 0 ? WSAGetLastError() : 0;
        return n;
    }
    if (receive_with_local(sock, &m, &size, NULL, NULL)) { *error = WSAGetLastError(); return -1; }
    *error = 0;
    for (WSACMSGHDR *c = WSA_CMSG_FIRSTHDR(&m); c; c = WSA_CMSG_NXTHDR(&m, c)) {
        IN_PKTINFO info;
        if (c->cmsg_level != IPPROTO_IP || c->cmsg_type != IP_PKTINFO) continue;
        memcpy(&info, WSA_CMSG_DATA(c), sizeof(info));
        if (!(m.dwFlags & (MSG_BCAST | MSG_MCAST))) *via = info.ipi_addr;
    }
    return (int)size;
}

static DWORD WINAPI read_socket(LPVOID unused)
{
    static Packet p; // one thread only
    (void)unused;
    while (!stopping) {
        struct sockaddr_in from = {0};
        Local via = {0};
        int error = 0, size = -1;
        // Not SO_RCVTIMEO: Windows drops a packet that arrives just as that time runs out (measured: 14 of 16000 at the game's
        // pace of one every 50 ms, none of 32000 this way).
        WSAPOLLFD ready = { sock, POLLRDNORM, 0 };
        const int any = WSAPoll(&ready, 1, sim.on ? 1 : 50);
        if (any < 0) error = WSAGetLastError();
        else if (any) size = receive(&p, &from, &via, &error);
        if (stopping) break;
        if (error && error != WSAEWOULDBLOCK && error != WSAEMSGSIZE) Sleep(20);
        AcquireSRWLockExclusive(&lock);
        const ULONGLONG now = GetTickCount64();
        if (size >= 0 && now >= sim.out_until) on_packet(&p, size, &from, via, now);
        else if (error == WSAEMSGSIZE) tally.ignored++; // longer than anything of ours
        on_time(now);
        if (sim.on) sim_release();
        ReleaseSRWLockExclusive(&lock);
    }
    return 0;
}

// ---- what the game sees -------------------------------------------------------------------------

static int text_at(char *out, int room, const uint8_t *data, int size, int at)
{
    int n = 0;
    while (at < size && n < room - 1 && data[at] > 32 && data[at] < 127) out[n++] = (char)data[at++];
    out[n] = 0;
    return n;
}

// Writes the names of the game's lobby messages to the log: without them a failed join says nothing.
// "RM" is a parcel of messages that are repeated until confirmed: {number (1), length (4), text and contents} each.
static void note_message(const char *way, const uint8_t *data, int size)
{
    static char seen[24][20];
    static volatile LONG lines;
    char name[20], all[120] = "";
    if (size < 6 || *(const int32_t *)data != -1 || lines > 400) return;
    const int parcel = size > 12 && !memcmp(data + 4, "RM", 3);
    for (int at = parcel ? 12 : 4; at < size;) {
        if (text_at(name, sizeof(name), data, size, at)) {
            if (*all) strncat_s(all, sizeof(all), " + ", _TRUNCATE);
            strncat_s(all, sizeof(all), name, _TRUNCATE);
        }
        int length = 0;
        if (parcel && at >= 4) memcpy(&length, data + at - 4, 4);
        if (length <= 0 || length > size - at) break;
        at += length + 5;
    }
    if (!*all) return;
    if (!strstr(all, "coop")) { // the lobby's chatter: once each
        int i = 0;
        text_at(name, sizeof(name), (const uint8_t *)all, (int)strlen(all), 0);
        while (i < ARRAYSIZE(seen) && seen[i][0] && strcmp(seen[i], name)) i++;
        if (i == ARRAYSIZE(seen) || seen[i][0]) return;
        strcpy_s(seen[i], sizeof(seen[i]), name);
    }
    InterlockedIncrement(&lines);
    log_printf("lan: %s %s, %d bytes", way, all, size);
}

static NetAdr game_address(void) // under the lock. The game compares addresses, so this one stays when the partner's real one changes
{
    NetAdr a = { .type = ADR_IP, .port = line.first.sin_port, .number = PARTNER };
    memcpy(a.ip, &line.first.sin_addr, 4);
    return a;
}

// Sys_SendPacket, 2F1F10: the last step for every packet that leaves the PC.
static uint8_t send_packet(int size, const void *data, const NetAdr *to)
{
    if (to->type != ADR_IP) return send_original(size, data, to);
    if (to->number != PARTNER) return 0; // would go to the online service's network layer
    int up = 0;
    AcquireSRWLockExclusive(&lock);
    if (size <= 0 || size > GAME_MAX) tally.too_long++;
    else if (line.up && delivering == line.generation) {
        // Windows may refuse one packet. For the game that has to look like one that got lost, which it handles. On a "no" it
        // forgets its repeat queue (2CC707), drops the partner (88D93) or ends with EXE_HOSTUNREACH (847C5).
        up = 1;
        if (transmit_line(DATA, data, size)) { tally.sent++; note_message("sent", data, size); }
        else tally.refused++;
    }
    ReleaseSRWLockExclusive(&lock);
    return (uint8_t)up;
}

// Is this one for the game? One that no game sends ends the session: the partner's program is broken or means harm.
static int let_in(uint8_t *data, int size)
{
    static char seen[24][24];
    PacketNote note;
    char name[24];
    const PacketVerdict v = guard_packet(data, size, is_host, &note);
    if (v == PACKET_GOOD) {
        if (*note.partner) strcpy_s(partner_name, sizeof(partner_name), note.partner);
        return 1;
    }
    safe_text(name, sizeof(name), note.message);
    if (v == PACKET_UNKNOWN) {
        int i = 0;
        tally.unknown++;
        while (i < ARRAYSIZE(seen) && seen[i][0] && strcmp(seen[i], name)) i++;
        if (i == ARRAYSIZE(seen) || seen[i][0]) return 0;
        strcpy_s(seen[i], sizeof(seen[i]), *name ? name : "?");
        log_printf("lan: the game does not get the message \"%s\", %d bytes: %s", name, size, note.why);
        return 0;
    }
    log_printf("lan: REFUSED: the message \"%s\", %d bytes: %s", name, size, note.why);
    _snprintf_s(guard.text, sizeof(guard.text), _TRUNCATE, "The other PC sent something that the game never sends (%s), so the connection was ended. Install the same version of the mod on both PCs and try again.", name);
    guard.ended = 1;
    partner.barred = 1; // until the player here leaves the lobby or starts the game again
    partner.barred_at = line.peer.sin_addr;
    partner.known = 0;
    end_for_good("the partner sent something that no game sends");
    queue_out = queue_in;
    return 0;
}

// Sys_GetPacket, 2F1C20: the only way in. The game's own socket is not read any more: a packet from a stranger there
// would keep whatever connection number was in memory before.
static int get_packet(NetAdr *from, Msg *msg)
{
    int got = 0;
    AcquireSRWLockExclusive(&lock);
    while (!got && delivering == line.generation && queue_in != queue_out) {
        const int size = queue[queue_out % QUEUE].size;
        const uint8_t *data = queue[queue_out % QUEUE].data;
        queue_out++;
        if (size >= msg->max_size) { tally.too_long++; continue; }
        memcpy(msg->data, data, (size_t)size);
        if (!let_in(msg->data, size)) continue;
        msg->size = size;
        msg->read_count = 0;
        *from = game_address();
        note_message("received", data, size);
        got = 1;
    }
    ReleaseSRWLockExclusive(&lock);
    return got;
}

// For sync.c: one small message to the other copy, beside the game's own packets. It may get lost.
int lan_send_side(const void *data, int size)
{
    int sent = 0;
    if (size <= 0 || size > SYNC_SIDE_MAX || sock == INVALID_SOCKET) return 0;
    AcquireSRWLockExclusive(&lock);
    if (line.up && delivering == line.generation) sent = transmit_line(SIDE, data, size);
    ReleaseSRWLockExclusive(&lock);
    return sent;
}

// For sync.c: how long nothing has come from the other PC, in ms; -1 without a link. longest, when given: the longest such time since it
// was asked for the last time, the one that is not over yet included. Only for the log and this PC's screen.
int lan_silence(int *longest)
{
    const ULONGLONG now = GetTickCount64();
    int silent = -1;
    if (longest) *longest = -1;
    if (sock == INVALID_SOCKET) return -1;
    AcquireSRWLockExclusive(&lock);
    if (line.up) {
        const ULONGLONG since = now > line.heard ? now - line.heard : 0; // the reader may have heard him a moment after we looked at the clock
        silent = (int)since;
        if (longest) { *longest = (int)max(line.silence, since); line.silence = 0; }
    }
    ReleaseSRWLockExclusive(&lock);
    return silent;
}

static void deliver_side(void) // main thread
{
    static uint8_t data[SYNC_SIDE_MAX];
    for (int i = 0; i < SIDE_QUEUE; i++) {
        int size = 0;
        AcquireSRWLockExclusive(&lock);
        if (delivering == line.generation && side_in != side_out) {
            size = side_queue[side_out % SIDE_QUEUE].size;
            memcpy(data, side_queue[side_out % SIDE_QUEUE].data, (size_t)size);
            side_out++;
        }
        ReleaseSRWLockExclusive(&lock);
        if (!size) return;
        sync_on_side(data, size); // outside the lock: it may answer at once
    }
}

static int line_up(void)
{
    AcquireSRWLockShared(&lock);
    const int up = line.up;
    ReleaseSRWLockShared(&lock);
    return up;
}

// dwNet_GetHandle, 22A5C0. Its two callers (2CBD23, 2CBEC4) only test for null and give the use back. Ours never gets to 0 uses.
static void *nothing(void *self, int free_it) { (void)free_it; return self; }
static void *const stand_in_functions[8] = { (void *)nothing, (void *)nothing, (void *)nothing, (void *)nothing, (void *)nothing, (void *)nothing, (void *)nothing, (void *)nothing };
static struct { void *const *functions; volatile LONG uses; uint8_t rest[256]; } stand_in = { stand_in_functions, 0x20000000, {0} };

static void **get_handle(void **out, const NetAdr *adr)
{
    if (!adr || adr->number != PARTNER) return handle_original(out, adr);
    *out = NULL;
    if (line_up()) { InterlockedIncrement(&stand_in.uses); *out = &stand_in; }
    return out;
}

// dwNet_GetConnectionStatus, 229C70: 1 connected, 2 none or lost.
static int connection_status(const NetAdr *adr)
{
    if (adr->number != PARTNER) return status_original(adr);
    return line_up() ? 1 : 2;
}

// The address part of our lobby records. No online address starts like this, and the online layer never gets to see it.
static const char mark[] = "CW3 direct link";

// dwNet_CommonAddrToNetadr, 2295E0: opens the connection a record names.
static uint8_t record_to_address(NetAdr *out, const uint8_t *address, const void *id)
{
    (void)id;
    if (!out) return 0;
    *out = (NetAdr){ .number = -1 };
    AcquireSRWLockShared(&lock);
    const int ok = address && line.up && !memcmp(address, mark, sizeof(mark));
    if (ok) *out = game_address();
    ReleaseSRWLockShared(&lock);
    if (!ok) log_printf("lan: a session record without a direct link was refused");
    return (uint8_t)ok;
}

// Session_Create, 22EFD0, the host's side: asks the online layer for an ID, a key and our address, and ends in an error
// without it. We make the record ourselves. Session_Join only copies it and marks the session as active.
static void create_session(void *session, int controller, int flags, int private_slots, int public_slots, uint8_t unused)
{
    uint8_t record[RECORD_SIZE] = {0};
    (void)unused;
    random_bytes(record, 8);
    record[0] |= 1;
    memcpy(record + 8, mark, sizeof(mark));
    random_bytes(record + 45, 16);
    Session_Join(session, controller, flags & ~8, record, NULL, public_slots, private_slots); // 8: offer it to strangers online
    log_printf("lan: lobby made without the online service");
}

// ---- messages for the player --------------------------------------------------------------------

static void (*Com_SetErrorMessage)(const char *text);                // 23E7A0: a text that starts with \x15 is taken as it is
static int (*UI_OpenMenuByName)(int client, const char *name);       // 29BFA0
static void (*Key_AddCatcher)(int client, int who);                  // 7EDE0
static void (*Coop_RequestEnd)(const char *why);                     // 267940
static char box_text[400];

// The game's own message box, as Com_Error shows it (23C8A8 to 23C8D2). It waits until the player is back in the menu.
static void tell_player(const char *text)
{
    log_printf("lan: message for the player: %s", text);
    strncpy_s(box_text, sizeof(box_text), text, _TRUNCATE);
}

static void show_box(int ready)
{
    char text[sizeof(box_text) + 1];
    if (!*box_text || !ready || !Com_SetErrorMessage || !UI_OpenMenuByName || !Key_AddCatcher) return;
    _snprintf_s(text, sizeof(text), _TRUNCATE, "\x15%s", box_text);
    *box_text = 0;
    Com_SetErrorMessage(text);
    UI_OpenMenuByName(0, "error_popmenu");
    Key_AddCatcher(0, 0x10);
}

static void detail(const char *format, ...)
{
    static char last[256];
    char text[256];
    va_list ap;
    va_start(ap, format);
    _vsnprintf_s(text, sizeof(text), _TRUNCATE, format, ap);
    va_end(ap);
    status_set("lan_detail", "%s", text);
    if (!strcmp(text, last)) return;
    strcpy_s(last, sizeof(last), text);
    dvar_set("cw3_lan_text", text);
}

static const char *misfit_text(Fit fit, const Make *other)
{
    static char text[300];
    char version[sizeof(other->version) + 1];
    plain(version, sizeof(version), other->version, sizeof(other->version));
    if (fit == OTHER_DLL) {
        _snprintf_s(text, sizeof(text), _TRUNCATE, "The other PC has version %s of the co-op mod too, but another build of it. Install the mod from the same download on both PCs, then try again.", ours.version);
        return text;
    }
    if (fit == OTHER_GAME) return "The other PC has another build of Modern Warfare 3. Let Steam update the game on both PCs, then try again.";
    if (fit == OTHER_FILES) return "The other PC has different mission scripts. Install the same version of the mod on both PCs, with the same settings, then try again.";
    _snprintf_s(text, sizeof(text), _TRUNCATE, "The other PC has %s%s of the co-op mod, this one has version %s. Install the same version on both PCs, then try again.",
                *version ? "version " : "another version", version, ours.version);
    return text;
}

// ---- how long from an input to its effect -------------------------------------------------------
// Both PCs play the same steps of 50 ms. An input becomes a command (7D500), goes to the host, comes back inside a step, and
// only then moves the player, on both PCs. Measured here for the player at this PC: from the frame in which a command exists
// until the frame in which his player has carried it out. Only reads; as exact as one frame.

enum { COMMANDS = 128, COMMAND_SIZE = 0x40, BINS = 200, BIN = 5000 };
static const volatile int32_t *command_number;   // 6E4750
static const uint8_t *commands;                  // 6E2750, the ring of commands; the time comes first
static const uint8_t *slots, *entities;          // 647A00, F57CF0
static const volatile int32_t *sv_time;          // 2543930
typedef struct { unsigned count, bins[BINS], steps, late; LONGLONG sum, longest, gap; } Delays;

static void add_delay(Delays *d, LONGLONG t)
{
    d->count++;
    d->sum += t;
    d->bins[min(t / BIN, BINS - 1)]++;
    d->longest = max(d->longest, t);
}

static void say_delays(const char *key, const Delays *d)
{
    unsigned n = 0, bin = 0;
    if (!d->count) return;
    while (bin < BINS - 1 && (n += d->bins[bin]) < d->count - d->count / 20) bin++;
    status_set(key, "input to world %lld ms on average, 95%% under %u, longest %lld; %u steps, %u later than 100 ms, longest gap %lld ms",
               d->sum / d->count / 1000, (bin + 1) * BIN / 1000, d->longest / 1000, d->steps, d->late, d->gap / 1000);
}

// Frames name the joiner's commands by their number (268C61), and he takes them from his own ring of 128. While he waits for the
// host the game goes on making commands. After more than 128 he would play a newer one than the host did: the two games part.
enum { MOST_WITHOUT_STEP = 48 };
static void (*create_command_original)(void);
static int measuring;
static int32_t newest_at_step;                   // command number at the last step
static unsigned held_back;

static void create_command(void) // 7D500: makes one command per picture
{
    if (!is_host && measuring && *command_number - newest_at_step >= MOST_WITHOUT_STEP) { held_back++; return; }
    create_command_original();
}

static void measure_delay(void)
{
    static LONGLONG made[COMMANDS], step_at, next_report;
    static int32_t newest, waiting, last_time;   // command numbers; the last step
    static unsigned held_before;
    static Delays now10, all;
    if (!command_number || !commands || !slots || !entities || !sv_time) return;
    const uint8_t *me = NULL;
    if (*coop_active && !*party_active && *client_state >= 4)
        for (int i = 0; i < 2; i++) if (*(const int32_t *)(slots + i * 0x2670) == 2) me = *(const uint8_t *const *)(entities + i * 0x2A0 + 0x110);
    const LONGLONG t = micros();
    if (!me) {
        if (measuring) say_delays("lan_delay_all", &all);
        measuring = 0;
        return;
    }
    if (!measuring) {
        measuring = 1;
        memset(&now10, 0, sizeof(now10));
        memset(&all, 0, sizeof(all));
        newest = newest_at_step = *command_number;
        waiting = newest + 1;
        held_before = held_back;
        last_time = *sv_time;
        step_at = 0;
        next_report = t + 10000000;
        log_printf("lan: lockstep settings: frames in a packet %s, client may be %s to %s frames behind, commands in a packet %s, packets a second %s, doubled %s, waiting %s",
                   dvar_get("coop_maxFramesPerPacket"), dvar_get("coop_minFramesClientCanBeBehind"), dvar_get("coop_maxFramesClientCanBeBehind"),
                   dvar_get("coop_maxPacketUserCmds"), dvar_get("cl_maxpackets"), dvar_get("cl_packetdup"), dvar_get("coop_backoffScheme"));
    }
    for (const int32_t n = *command_number; newest < n && n - newest < COMMANDS;) made[++newest & (COMMANDS - 1)] = t;
    if (newest != *command_number) waiting = (newest = *command_number) + 1; // started again
    if (newest - waiting >= COMMANDS) waiting = newest - COMMANDS + 1; // written over in a long break
    const int32_t done = *(const int32_t *)(me + 0xAD58);
    for (; waiting <= newest; waiting++) {
        if (*(const int32_t *)(commands + (waiting & (COMMANDS - 1)) * COMMAND_SIZE) - done > 0) break;
        add_delay(&now10, t - made[waiting & (COMMANDS - 1)]);
        add_delay(&all, t - made[waiting & (COMMANDS - 1)]);
    }
    const int32_t time = *sv_time;
    if (time != last_time) {
        if (step_at && t - step_at > 1000000)
            log_printf("lan: the game stood still for %lld ms at %d; %d inputs were made meanwhile, %u held back", (t - step_at) / 1000, last_time, newest - newest_at_step, held_back - held_before);
        held_before = held_back;
        newest_at_step = newest;
        if (time < last_time) waiting = newest + 1; // the mission began again
        for (int i = 0; step_at && time > last_time && i < 2; i++) {
            Delays *d = i ? &all : &now10;
            d->steps += (unsigned)(time - last_time) / 50;
            d->gap = max(d->gap, t - step_at);
            if (t - step_at > 100000) d->late++;
        }
        step_at = t;
        last_time = time;
    }
    if (t < next_report) return;
    next_report = t + 10000000;
    say_delays("lan_delay", &now10);
    memset(&now10, 0, sizeof(now10));
}

// The game chooses these at the launch from a test of the line in the lobby. The test gives up after one second (84429), so on a
// slow line it can fail, and then the whole mission runs with 5 packets a second and 3 commands in each (265AAD to 265B82).
// And every command is sent only once: one lost packet takes 50 ms of keys with it. Sent three times it still counts once,
// because a step only runs a command that is newer than the last one (268D0E). All this changes only what is sent.
static void set_sending(void)
{
    static const struct { const char *name; int least; } settings[] = { { "cl_maxpackets", 60 }, { "coop_maxFramesPerPacket", 10 }, { "coop_maxPacketUserCmds", 32 }, { "cl_packetdup", 2 } };
    static int was;
    const int mission = *coop_active && !*party_active;
    if (mission && !was) for (int i = 0; i < ARRAYSIZE(settings); i++) {
        const char *now = dvar_get(settings[i].name);
        char text[12];
        if (!*now || atoi(now) >= settings[i].least) continue;
        log_printf("lan: %s is %s, now %d", settings[i].name, now, settings[i].least);
        _snprintf_s(text, sizeof(text), _TRUNCATE, "%d", settings[i].least);
        dvar_set(settings[i].name, text);
    }
    was = mission;
}

// ---- the main thread ----------------------------------------------------------------------------

typedef enum { REST, ASK, ENTER, ACCEPT, INSIDE } Step; // the joiner's way into the lobby
static Step step;
static int by_itself, tries, was_joined, enter_failed;
static int leaving;                             // host: cw3_leave, and the game is still on its way out of the session
static ULONGLONG menu_since, step_since, retry_at, show_lost_until, next_report;

static void go(Step to, ULONGLONG now) { step = to; step_since = now; }

static int menu_ready(ULONGLONG now) { return menu_since && now - menu_since >= MENU_SETTLE; }

static int parse_address(const char *text, struct sockaddr_in *out)
{
    char ip[64];
    const size_t n = strcspn(text, ":");
    int port = DEFAULT_PORT;
    if (!n || n >= sizeof(ip)) return 0;
    memcpy(ip, text, n);
    ip[n] = 0;
    if (text[n]) {
        char *end;
        const long v = strtol(text + n + 1, &end, 10);
        if (end == text + n + 1 || *end || v < 1 || v > 65535) return 0;
        port = (int)v;
    }
    *out = (struct sockaddr_in){ .sin_family = AF_INET, .sin_port = htons((u_short)port) };
    if (inet_pton(AF_INET, ip, &out->sin_addr) != 1) return 0;
    const unsigned first = ntohl(out->sin_addr.s_addr) >> 24;
    return first != 0 && first < 224; // no "any", multicast or broadcast
}

static void call_host(const struct sockaddr_in *host, int by_search)
{
    AcquireSRWLockExclusive(&lock);
    if (line.up && !same_address(host, &line.peer)) {
        transmit_line(BYE, NULL, 0);
        close_line("another host was chosen");
    }
    if (!knock.wanted || !same_address(host, &knock.host)) new_knock();
    knock.host = *host;
    knock.wanted = 1;
    knock.by_search = by_search;
    knock.answered = GetTickCount64();
    ReleaseSRWLockExclusive(&lock);
}

static void search(ULONGLONG until)
{
    AcquireSRWLockExclusive(&lock);
    if (GetTickCount64() >= seek.until) { seek.nonce = random_id(); seek.next = 0; }
    seek.until = max(seek.until, until);
    ReleaseSRWLockExclusive(&lock);
}

static int searches(const char *peer) { return !*peer || !_stricmp(peer, "search"); }

static int set_peer(const char *text)
{
    struct sockaddr_in host;
    if (searches(text)) { // find_host() takes the only one that answers
        AcquireSRWLockExclusive(&lock);
        if (!line.up) knock.wanted = 0;
        ReleaseSRWLockExclusive(&lock);
        return 1;
    }
    if (parse_address(text, &host)) {
        if (!only_here || host.sin_addr.s_addr == htonl(INADDR_LOOPBACK)) { call_host(&host, 0); return 1; }
        log_printf("lan: player_id is only for two copies on one PC, so only a host at 127.0.0.1 can be called");
        detail("player_id is only for tests on one PC");
        return 0;
    }
    log_printf("lan: the host's address is not one like 192.168.1.20:28960"); // (not what it is: it may be a real one with a slip in it)
    detail("the host's address is wrong");
    return 0;
}

// Console: cw3_join [ip[:port] or number]
static void join_command(void)
{
    const char *text = con_argc() > 1 ? con_argv(1) : cfg_str("peer", "");
    const int number = strlen(text) == 1 ? *text - '0' : 0;
    if (sock == INVALID_SOCKET) return;
    if (step == INSIDE) { log_printf("lan: already in a game"); return; }
    if (number >= 1 && number <= FOUND) {
        AcquireSRWLockShared(&lock);
        const int used = found[number - 1].used;
        const struct sockaddr_in at = found[number - 1].at;
        ReleaseSRWLockShared(&lock);
        if (!used) { log_printf("lan: there is no game number %d", number); return; }
        call_host(&at, 1);
    } else if (!set_peer(text)) return;
    by_itself = 1;
    tries = 0;
    retry_at = 0;
    go(REST, GetTickCount64());
}

// Console: cw3_search looks for a minute; the list is in the log, in status "lan_games" and in cw3_game_1 to 8.
static void search_command(void) { if (sock != INVALID_SOCKET) search(GetTickCount64() + SEEK_FOR); }

// Console, dev = 1: cw3_net [delay|jitter|loss|twice|swap <number>] [out <ms>] [version <text>] [dll <number>]
static void net_command(void)
{
    AcquireSRWLockExclusive(&lock);
    if (sim_start()) for (int i = 1; i + 1 < con_argc(); i += 2) {
        const char *what = con_argv(i);
        const double v = min(max(atof(con_argv(i + 1)), 0), 600000);
        if (!strcmp(what, "delay")) sim.delay = min((int)v, 5000);
        else if (!strcmp(what, "jitter")) sim.jitter = min((int)v, 5000);
        else if (!strcmp(what, "loss")) sim.loss = (int)(v * 100);
        else if (!strcmp(what, "twice")) sim.twice = (int)(v * 100);
        else if (!strcmp(what, "swap")) sim.swap = (int)(v * 100);
        else if (!strcmp(what, "out")) sim.out_until = GetTickCount64() + (ULONGLONG)v;
        else if (!strcmp(what, "version")) strncpy_s(ours.version, sizeof(ours.version), con_argv(i + 1), _TRUNCATE); // to try a refusal and its end
        else if (!strcmp(what, "dll")) ours.dll ^= (uint64_t)v;
    }
    ReleaseSRWLockExclusive(&lock);
    log_printf("lan: bad network: delay %d ms, jitter %d ms, loss %.2f%%, twice %.2f%%, swap %.2f%%, out for %d ms", sim.delay, sim.jitter, sim.loss / 100.0,
               sim.twice / 100.0, sim.swap / 100.0, (int)max((LONGLONG)(sim.out_until - GetTickCount64()), 0));
}

// Runs as a console command, so that an error inside the game's code ends in the game's own error handler.
static void enter_command(void)
{
    uint8_t record[RECORD_SIZE];
    int number = -1;
    uint16_t port = 0;
    if (step != ENTER) return;
    AcquireSRWLockShared(&lock);
    memcpy(record, lobby, sizeof(record));
    ReleaseSRWLockShared(&lock);
    if (!Coop_JoinSession(0, 0, record, &number, &port) || number != PARTNER) { enter_failed = 1; return; }
    con_exec("connect 105");
    go(ACCEPT, GetTickCount64());
}

static void try_again(const char *why, ULONGLONG now)
{
    tries++;
    go(REST, now);
    retry_at = now + min(5000 * tries, 30000);
    log_printf("lan: try %d to join failed: %s", tries, why);
    if (tries < MAX_TRIES) return;
    by_itself = 0;
    show_lost_until = now + 3000;
    log_printf("lan: giving up. cw3_join tries again");
}

static int games_to_choose;

// The list for the player, and the choice when there is only one.
static void find_host(ULONGLONG now)
{
    static char shown[FOUND][96];
    static ULONGLONG next;
    static const char *const why[] = { "", " (other mod version)", " (other build of the mod)", " (other game build)", " (other scripts)" };
    char all[256] = "";
    int fits = 0, misfits = 0, best = -1, misfit = -1;
    struct sockaddr_in at[FOUND];
    AcquireSRWLockExclusive(&lock);
    const int unwanted = !knock.wanted;
    // The host may have got another address since we found him.
    if (knock.wanted && knock.by_search && !line.up && step == REST && now - knock.answered > 10000) knock.wanted = 0;
    ReleaseSRWLockExclusive(&lock);
    if (by_itself && unwanted && step == REST) search(now + 2000);
    if (now < next) return;
    next = now + 250;
    for (int i = 0; i < FOUND; i++) {
        char text[96] = "", name[24];
        AcquireSRWLockShared(&lock);
        const int used = found[i].used;
        if (used) {
            const Fit fit = compare(&found[i].make);
            at[i] = found[i].at;
            _snprintf_s(text, sizeof(text), _TRUNCATE, "%s - %s%s", found[i].name, found[i].map, why[fit]);
            if (now - found[i].first >= SETTLE_FOUND) { if (fit == FITS) { fits++; best = i; } else { misfits++; misfit = i; } }
        }
        ReleaseSRWLockShared(&lock);
        if (used) {
            const size_t n = strlen(all);
            _snprintf_s(all + n, sizeof(all) - n, _TRUNCATE, "%s%d: %s", n ? ", " : "", i + 1, text);
        }
        if (!strcmp(text, shown[i])) continue;
        strcpy_s(shown[i], sizeof(shown[i]), text);
        _snprintf_s(name, sizeof(name), _TRUNCATE, "cw3_game_%d", i + 1);
        dvar_set(name, text);
    }
    static int any;
    if (*all || any) status_set("lan_games", "%s", all);
    any |= !!*all;
    if (!by_itself || !unwanted || step != REST) return;
    games_to_choose = fits;
    if (fits == 1) call_host(&at[best], 1);
    else if (misfits == 1) call_host(&at[misfit], 1); // his answer says what does not fit
}

static void joiner_frame(int up, int members, ULONGLONG now)
{
    const int active = *coop_active;
    switch (step) {
    case REST:
        if (!by_itself || now < retry_at || !up || !menu_ready(now)) return;
        AcquireSRWLockExclusive(&lock);
        knock.fresh = 0; // the host may have a new lobby since the last WELCOME
        knock.asking = 1;
        knock.next = 0;
        ReleaseSRWLockExclusive(&lock);
        go(ASK, now);
        return;
    case ASK: {
        AcquireSRWLockShared(&lock);
        const int fresh = knock.fresh;
        ReleaseSRWLockShared(&lock);
        if (!up) go(REST, now);
        else if (fresh && *client_state <= 2) { enter_failed = 0; go(ENTER, now); con_exec("cw3_lan_enter"); }
        return;
    }
    case ENTER:
        if (enter_failed) try_again("the lobby could not be opened", now);
        else if (now - step_since > 5000) try_again("the game did not run the command", now);
        return;
    case ACCEPT:
        if (active && members == 2) { tries = 0; go(INSIDE, now); log_printf("lan: in the host's lobby"); }
        else if (!up) try_again("the link went down", now);
        else if (!active && now - step_since > 3000) try_again("the host said no", now);
        else if (now - step_since > ACCEPT_TIMEOUT) try_again("the host did not answer", now);
        return;
    case INSIDE:
        if (up && active) return;
        log_printf("lan: the game with the host is over: %s", up ? "it was ended" : "the link went down");
        go(REST, now);
        retry_at = now + 5000;
        if (!cfg_int("auto", 0)) by_itself = 0;
    }
}

// For launch.c: the player at this PC has left by himself, so don't bring him back. A host who does that may want to play with
// somebody else.
void lan_stay_out(void)
{
    if (is_host) {
        AcquireSRWLockExclusive(&lock);
        partner.known = partner.barred = 0;
        ReleaseSRWLockExclusive(&lock);
        leaving = 1;
        return;
    }
    by_itself = 0;
    AcquireSRWLockExclusive(&lock);
    knock.asking = 0;
    ReleaseSRWLockExclusive(&lock);
}

// session.h: the session must not go on.
void lan_end(const char *text)
{
    by_itself = 0;
    if (text) tell_player(text);
    if (sock == INVALID_SOCKET) return;
    AcquireSRWLockExclusive(&lock);
    end_for_good("this copy ends the session");
    ReleaseSRWLockExclusive(&lock);
}

// Same number = same scripts. Asked for once in a while: scripts.c reads its folder again before each mission.
static void look_at_files(ULONGLONG now)
{
    static ULONGLONG next;
    if (now < next) return;
    next = now + 1000;
    uint64_t h = 0xCBF29CE484222325u; // FNV-1a
    for (const char *p = scripts_fingerprint(); *p; p++) h = (h ^ (uint8_t)*p) * 0x100000001B3u;
    AcquireSRWLockExclusive(&lock);
    ours.files = h ? h : 1;
    ReleaseSRWLockExclusive(&lock);
}

// The two PCs do not fit together. The joiner sees it once per reason; the host at most once a minute, because anybody who can
// reach his port can cause it.
static const char *look_at_misfit(Fit fit, const Make *other, ULONGLONG now)
{
    static Make told;
    static ULONGLONG until, next;
    static char text[300];
    if (fit != FITS) {
        const int known = !memcmp(&told, other, sizeof(told)) && next;
        until = now + 5000;
        strncpy_s(text, sizeof(text), misfit_text(fit, other), _TRUNCATE);
        if (!known && now >= next) {
            told = *other;
            next = is_host ? now + 60000 : 1;
            tell_player(text);
            if (fit == OTHER_FILES) log_printf("lan: our scripts are %s", scripts_fingerprint());
        }
    }
    return now < until ? text : NULL;
}

// The link went down in the middle of a mission. The game itself would notice after a minute on one PC and not at all on the
// other, and the one who is left could not go on alone.
static void end_mission_without_partner(int up, int left, ULONGLONG now)
{
    static int had_partner, in_lobby;
    static ULONGLONG next;
    const int mission = *coop_active && !*party_active;
    if (up) had_partner = mission, in_lobby = *coop_active && !mission;
    // His copy can say no to a mission (launch.c) before this one has begun with it. It would load and wait for minutes, and nobody comes.
    else if (!*coop_active) in_lobby = 0;
    else if (mission && in_lobby) had_partner = 1, in_lobby = 0;
    if (up || !had_partner) return;
    if (!mission) { had_partner = 0; return; }
    if (now < next || !Coop_RequestEnd) return;
    next = now + 1000; // while a level loads nobody listens yet
    if (had_partner == 1) {
        had_partner = 2;
        if (!*box_text) tell_player(left == 2 ? "The mission could not go on at the other PC. The reason is on its screen." : left ? "The other player has left the game." : "The connection to the other player was lost.");
    }
    Coop_RequestEnd("the connection to the other player is gone"); // the game's own end of a session, at its next step
}

// Host: from now on this one is the partner. The address he has now, for it may change in the middle of a game.
static void remember_partner(int joined)
{
    static unsigned said;
    static ULONGLONG next;
    const ULONGLONG now = GetTickCount64();
    AcquireSRWLockExclusive(&lock);
    if (joined && line.up) {
        partner.known = 1;
        partner.at = line.peer.sin_addr;
        partner.token = line.token;
    }
    const unsigned away = partner.turned_away;
    const struct sockaddr_in last = partner.last;
    ReleaseSRWLockExclusive(&lock);
    if (away == said || now < next) return;
    log_printf("lan: %u calls from somebody else got no answer, the last from %s: this game has its partner", away - said, short_address(&last));
    said = away;
    next = now + 60000; // anybody can call as often as he likes
}

// For menus: who it is, as his game says. Not in the log and not in status.json, which is written there as well.
static void show_partner(int joined)
{
    static char told[sizeof(partner_name)];
    char name[sizeof(partner_name)] = "";
    AcquireSRWLockShared(&lock);
    if (joined) strcpy_s(name, sizeof(name), partner_name);
    ReleaseSRWLockShared(&lock);
    if (!strcmp(name, told)) return;
    strcpy_s(told, sizeof(told), name);
    dvar_set("cw3_partner", name);
}

static void frame(void)
{
    const ULONGLONG now = GetTickCount64();
    InterlockedExchange64(&last_frame, (LONGLONG)now);
    if (sock == INVALID_SOCKET) return;
    look_at_files(now);
    if (*client_state != 0 || !*menu_state || !*live_xuids) menu_since = 0;
    else if (!menu_since) menu_since = now;

    const uint8_t *session = *party_session;
    const int members = session && session[SESSION_ACTIVE] ? !!session[SESSION_MEMBER_1] + !!session[SESSION_MEMBER_2] : 0;
    const int open = is_host && *coop_active && *coop_host && *party_active && *party_host && session && session[SESSION_ACTIVE] && members == 1
                     && !memcmp(session + SESSION_RECORD + 8, mark, sizeof(mark));
    const char *map = is_host ? dvar_get("coop_mapName") : "";

    AcquireSRWLockExclusive(&lock);
    if (is_host) {
        door.open = open;
        if (open) memcpy(lobby, session + SESSION_RECORD, RECORD_SIZE);
        plain(door.map, sizeof(door.map), map, (int)strlen(map));
    }
    const int up = line.up, left = line.left, fresh_line = delivering != line.generation, waiting = knock.told_to_wait, other_link = tally.other_link;
    const int called = knock.wanted, silent = knock.unanswered > 12, asked_port = ntohs(knock.host.sin_port);
    const Fit fit = is_host ? door.refused : up ? FITS : knock.fit;
    const Make other = is_host ? door.other : knock.other;
    door.refused = FITS;
    const unsigned generation = line.generation;
    const NetAdr his = game_address();
    const struct sockaddr_in peer = line.peer;
    const int refused = guard.ended;
    char refused_text[sizeof(guard.text)];
    strcpy_s(refused_text, sizeof(refused_text), guard.text);
    guard.ended = 0;
    const unsigned counts[9] = { tally.sent, tally.received, tally.missing, tally.ignored, tally.too_long, tally.no_room, tally.refused, tally.repeated, tally.unknown };
    const uint32_t trip[3] = { line.trip, line.trip_min, line.trip_max };
    const double lost_here = line.in_count ? 100.0 * (line.in_count - line.got) / line.in_count : 0, lost_there = line.his_highest ? 100.0 * (line.his_highest - line.his_got) / line.his_highest : 0;
    const unsigned spoiled[3] = { sim.lost, sim.doubled, sim.swapped };
    ReleaseSRWLockExclusive(&lock);

    if (refused) { by_itself = 0; tell_player(refused_text); }
    if (fresh_line && up) {
        NET_ReliableReset(&his); // unconfirmed messages for the one who had the number before
        AcquireSRWLockExclusive(&lock);
        delivering = generation;
        ReleaseSRWLockExclusive(&lock);
        // While one waits for the other, both send again. The game doubles the pause each time (50, 100, ... ms), so after a break
        // of some seconds it would stand still for some more, and one lost packet would cost more than it has to.
        dvar_set("coop_backoffScheme", "none");
        log_printf("lan: link %u is up with %s", generation, short_address(&peer));
    }

    deliver_side();
    set_sending();
    measure_delay();
    end_mission_without_partner(up, left, now);
    if (!is_host) { find_host(now); joiner_frame(up, members, now); }
#ifdef CW3_NO_LAUNCH // launch.c opens the lobby; without it we do, so that this part can be tried alone
    static ULONGLONG next_open;
    if (is_host && cfg_int("auto", 0) && !*coop_active && menu_ready(now) && now >= next_open) { next_open = now + 30000; con_exec("startPrivateListen"); }
#endif

    // Joined: the game has counted both players once. In a mission the lobby is switched off, so the count alone says nothing there.
    static unsigned last_up;
    const int joined = up && *coop_active && (is_host ? members == 2 || (was_joined && !*party_active) : step == INSIDE);
    if (was_joined && !joined) show_lost_until = now + 3000;
    if (last_up && last_up != generation + 1 && !was_joined) show_lost_until = now + 3000;
    last_up = up ? generation + 1 : 0;
    was_joined = joined;
    if (!joined) leaving = 0;
    if (is_host) remember_partner(joined && !leaving); // (the next frames after cw3_leave still have him)
    show_partner(joined);

    status_set("lan", "%s", joined ? "joined" : now < show_lost_until ? "lost" : is_host ? (up ? "connecting" : "listening") : (by_itself ? "connecting" : tries ? "lost" : "off"));
    const char *misfit = look_at_misfit(fit, &other, now);
    if (joined) detail("both players are connected");
    else if (misfit) detail("refused: %s", misfit);
    else if (is_host && now < show_lost_until) detail("the partner is gone");
    else if (up) detail("the other copy answers, the lobby is next");
    else if (is_host) detail("port %d, %s", own_port, open ? "the lobby is open" : "no open lobby yet");
    else if (by_itself && !called && games_to_choose > 1) detail("%d games in the home network, choose one: cw3_join and its number", games_to_choose);
    else if (by_itself && !called) detail("looking for a host in the home network");
    else if (by_itself && silent) detail("no answer: is the game running as host on the other PC, is the address right, does its firewall let UDP port %d in, and has it no other partner yet?", asked_port);
    else if (by_itself) detail("%s", waiting ? "the host has no open lobby yet" : "calling the host");
    if (joined) *box_text = 0; // both are together again
    show_box(menu_ready(now));

    if (now < next_report) return;
    static int link_said;
    static ULONGLONG next_link; // a stranger can call with another version each time
    next_report = now + 2000;
    status_set("lan_packets", "sent %u, received %u, missing %u, ignored %u, too long %u, no room %u, refused %u, repeated %u, not for the game %u", counts[0], counts[1], counts[2], counts[3], counts[4], counts[5], counts[6], counts[7], counts[8]);
    if (trip[0]) status_set("lan_line", "round trip %u ms (%u to %u), lost on the way here %.1f%%, on the way there %.1f%%", trip[0] / 1000, trip[1] / 1000, trip[2] / 1000, lost_here, lost_there);
    if (sim.on) status_set("lan_bad_network", "delay %d ms, jitter %d ms, loss %.1f%%: %u packets lost, %u doubled, %u swapped on purpose", sim.delay, sim.jitter, sim.loss / 100.0, spoiled[0], spoiled[1], spoiled[2]);
    if (other_link && other_link != link_said && now >= next_link) { link_said = other_link; next_link = now + 60000; log_printf("lan: somebody calls with link version %d, ours is %d: both need the same mod", other_link, LINK_VERSION); }
}

// ---- start and stop -----------------------------------------------------------------------------

static int open_socket(int port)
{
    WSADATA wsa;
    if (WSAStartup(MAKEWORD(2, 2), &wsa)) { log_printf("lan: Windows networking does not start"); return 0; }
    const int tries_left = is_host ? 1 : 10; // the joiner has to know the host's port, nobody has to know the joiner's
    for (int i = 0; i < tries_left; i++) {
        const SOCKET s = socket(AF_INET, SOCK_DGRAM, IPPROTO_UDP);
        if (s == INVALID_SOCKET) break;
        const BOOL yes = TRUE;
        static GUID receive_id = WSAID_WSARECVMSG, send_id = WSAID_WSASENDMSG;
        BOOL no = FALSE;
        u_long at_once = 1; // reading never waits, read_socket() does that
        const int in = 1 << 20, out = 1 << 18;
        DWORD n;
        setsockopt(s, SOL_SOCKET, SO_EXCLUSIVEADDRUSE, (const char *)&yes, sizeof(yes));
        setsockopt(s, SOL_SOCKET, SO_RCVBUF, (const char *)&in, sizeof(in));
        setsockopt(s, SOL_SOCKET, SO_SNDBUF, (const char *)&out, sizeof(out));
        setsockopt(s, SOL_SOCKET, SO_BROADCAST, (const char *)&yes, sizeof(yes)); // only for SEEK
        if (setsockopt(s, IPPROTO_IP, IP_PKTINFO, (const char *)&yes, sizeof(yes))
            || WSAIoctl(s, SIO_GET_EXTENSION_FUNCTION_POINTER, &receive_id, sizeof(receive_id), &receive_with_local, sizeof(receive_with_local), &n, NULL, NULL)
            || WSAIoctl(s, SIO_GET_EXTENSION_FUNCTION_POINTER, &send_id, sizeof(send_id), &send_with_local, sizeof(send_with_local), &n, NULL, NULL)) {
            receive_with_local = NULL; // then answers leave through the card that Windows chooses, which is wrong only with several
            send_with_local = NULL;
            log_printf("lan: this Windows does not say where a packet came in");
        }
        WSAIoctl(s, SIO_UDP_CONNRESET, &no, sizeof(no), NULL, 0, &n, NULL, NULL); // else a closed port on the other side ends our reading
        struct sockaddr_in here = { .sin_family = AF_INET, .sin_port = htons((u_short)(port + i)) }; // on every network card
        if (!ioctlsocket(s, FIONBIO, &at_once) && !bind(s, (const struct sockaddr *)&here, sizeof(here))) {
            sock = s;
            own_port = port + i;
            return 1;
        }
        log_printf("lan: UDP port %d cannot be opened (Windows error %d)", port + i, WSAGetLastError());
        closesocket(s);
    }
    return 0;
}

// While a mission runs, each frame carries the commands of both players, and with each one the place in a list of 128 where it goes
// (24A3350 + player * 408Ch + 208Ch, 40h bytes each). Coop_RunFullCommands (269890) and Coop_ExecuteFrame (2688B0) take that place from
// the packet as it is, up to 255: a partner could write up to 8 KB behind the list. The game's own numbers are below 128 (24A3350 is
// followed by the next player at 408Ch), so cutting the byte changes nothing for them.
static int (*MSG_ReadByte)(Msg *msg);
static int read_command_place(Msg *msg) { return MSG_ReadByte(msg) & 0x7F; }

// With the joiner's commands comes the number of his last text ("n 5"). Coop_ExecuteFrame (268BD4 to 268C4D) runs all texts from the last
// one it has run (+1618h in the player's record) up to that number, however many: with 7FFFFFFFh both games would stand still (DERIVED).
// The list has 128 places, so older ones are gone anyway: only the last 128 run. Both PCs have the same frame and the same record.
enum { CLIENT_SIZE = 0x3E80, CLIENT_LAST_TEXT = 0x1618, TEXTS = 128 };
static uint8_t *clients; // svs_clients
static int (*MSG_ReadLong)(Msg *msg);
static int read_last_text(Msg *msg)
{
    const int whose = msg->bit - 1; // the bit before the number
    int32_t *has_run = (int32_t *)(void *)(clients + (msg->data[whose >> 3] >> (whose & 7) & 1) * CLIENT_SIZE + CLIENT_LAST_TEXT);
    const int last = MSG_ReadLong(msg);
    if ((int64_t)last - *has_run > TEXTS) *has_run = last - TEXTS;
    return last;
}

// A frame is a row of blocks: 3 and 4 say whose commands follow, 1 (full commands) and 2 (a text) belong to that player, 5 is the end.
// With 1 or 2 before any 3 or 4 Coop_ExecuteFrame works with a player at address 0 and crashes (DERIVED). The game's own frames never do
// that (2674E2 to 267680). Such a frame ends there, as one that is cut off.
enum { FRAME_HEAD = 13 }; // bytes
static int (*MSG_ReadBits)(Msg *msg, int bits);
static int read_block(Msg *msg, int bits)
{
    static int player_known;
    if (msg->read_count == FRAME_HEAD) player_known = 0;
    const int block = MSG_ReadBits(msg, bits);
    if (block == 3 || block == 4) player_known = 1;
    else if ((block == 1 || block == 2) && !player_known) msg->overflowed = 1;
    return block;
}

static int bound_commands(void)
{
    static const struct { const char *name; uint32_t rva; const char *bytes; void *mine, **original; } calls[] = {
        { "place of a player's command", 0x2699A3, "E8 78 E3 FD FF 4C 8D 43 E8", (void *)read_command_place, (void **)&MSG_ReadByte },
        { "place of a player's command", 0x268CA4, "E8 77 F0 FD FF 44 8B 83 10 16 00 00", (void *)read_command_place, (void **)&MSG_ReadByte },
        { "number of a player's last text", 0x268BD4, "E8 B7 F2 FD FF 8B 93 18 16 00 00 8B E8 3B D0", (void *)read_last_text, (void **)&MSG_ReadLong },
        { "next block of a frame", 0x268A28, "E8 13 F2 FD FF 8B 0F 85 C9", (void *)read_block, (void **)&MSG_ReadBits },
    };
    clients = game_data_at("svs_clients", 0x268A8E, "48 8D 05 A3 2B 2C 02");
    if (!clients) return 0;
    for (int i = 0; i < ARRAYSIZE(calls); i++) {
        void *at = game_at(calls[i].name, calls[i].rva, calls[i].bytes);
        const HookResult r = at ? hook_call_site(calls[i].name, at, calls[i].mine, calls[i].original) : HOOK_E_ADDRESS;
        if (r != HOOK_OK) { log_printf("lan: the %s: %s", calls[i].name, hook_result_text(r)); return 0; }
    }
    return 1;
}

static int install_hooks(void)
{
    static const struct { const char *name; uint32_t rva; const char *bytes; void *mine; void **original; } hooks[] = {
        { "Sys_SendPacket", 0x2F1F10, "48 89 74 24 10 57 48 81 EC 50 05 00 00 48 63 F9 4C 8D 54 24 60", (void *)send_packet, (void **)&send_original },
        { "Sys_GetPacket", 0x2F1C20, "48 89 5C 24 10 48 89 74 24 20 57 41 56 41 57 48 83 EC 40 33 DB", (void *)get_packet, NULL },
        { "dwNet_GetHandle", 0x22A5C0, "40 53 48 83 EC 20 48 8B D9 48 85 D2 74 11 8B 52 14", (void *)get_handle, (void **)&handle_original },
        { "dwNet_GetConnectionStatus", 0x229C70, "40 55 48 83 EC 30 48 63 69 14 B9 1E 00 00 00", (void *)connection_status, (void **)&status_original },
        { "dwNet_CommonAddrToNetadr", 0x2295E0, "40 55 57 41 54 41 55 41 57 48 8D 6C 24 90 48 81 EC 70 01 00 00", (void *)record_to_address, NULL },
        { "Session_Create", 0x22EFD0, "48 83 EC 48 8B 44 24 70 4C 8B D1 41 BB 00 00 00 00 41 F6 C0 08", (void *)create_session, NULL },
    };
    static const struct { const char *name; uint32_t rva; const char *bytes; const void **to; } reads[] = { // for measure_delay()
        { "command number", 0x7D59A, "8B 0D B0 71 66 00", (const void **)&command_number },
        { "commands", 0x7D5C2, "48 8D 05 87 51 66 00", (const void **)&commands },
        { "coop_slots", 0x26542B, "48 8D 3D CE 25 3E 00", (const void **)&slots },
        { "g_entities", 0x11F860, "48 8D 05 89 84 E3 00 48 03 D8 48 8B 83 10 01 00 00 0F 10 80 58 AD 00 00", (const void **)&entities },
        { "sv_time", 0x26618E, "3B 0D 9C D7 2D 02", (const void **)&sv_time },
    };
    void *at[ARRAYSIZE(hooks)];
    int good = 1;

    *(void **)&Session_Join = game_at("Session_Join", 0x22EE60, "48 89 5C 24 08 48 89 6C 24 10 48 89 74 24 18 48 89 7C 24 20 41 54 41 56 41 57 48 83 EC 20 49 8B E9");
    *(void **)&Coop_JoinSession = game_at("Coop_JoinSession", 0x265370, "48 89 5C 24 08 48 89 6C 24 10 48 89 74 24 18 57 48 83 EC 30 48 8B 05 5D 26 3E 00");
    *(void **)&NET_ReliableReset = game_at("NET_ReliableReset", 0x2CBCC0, "48 83 EC 28 45 33 C0 48 8D 54 24 38 E8 1F 00 00 00 85 C0 74 0E");
    party_active = game_data_at("party_active", 0x868C0, "C6 05 AE F5 66 00 01 E8"); // (not in 86A00: launch.c hooks that one)
    party_session = game_data_at("party_session", 0x88381, "48 8B 0D F8 DA 66 00 33 C0");
    party_host = game_data_at("party_isHost", 0x88456, "C6 05 17 DA 66 00 01 E8");
    coop_active = game_data_at("coop_isActive", 0x82C2D, "C6 05 78 1A 5C 00 01");
    coop_host = game_data_at("coop_isHost", 0x82C16, "C6 05 B6 81 3F 02 01");
    client_state = game_data_at("client state", 0x82B0B, "83 3D 46 FA 65 00 02 0F 8F 65 02 00 00");
    menu_state = game_data_at("menu state", 0x29CCC9, "C7 05 4D 8E 37 02 00 00 00 00");
    live_xuids = game_data_at("live_xuids", 0x2EC403, "48 8D 0D ?? ?? ?? ?? 48 6B C0 68 48 8B 04 08 C3");
    for (int i = 0; i < ARRAYSIZE(hooks); i++) good &= (at[i] = game_at(hooks[i].name, hooks[i].rva, hooks[i].bytes)) != NULL;
    if (!good || !Session_Join || !Coop_JoinSession || !NET_ReliableReset || !party_active || !party_session || !party_host || !coop_active
        || !coop_host || !client_state || !menu_state || !live_xuids || !bound_commands()) return 0;

    // Without these the link works, but there is no message box, a lost partner ends the mission late, or no delay is measured.
    *(void **)&Com_SetErrorMessage = game_at("Com_SetErrorMessage", 0x23E7A0, "40 57 48 83 EC 20 48 8B F9 B9 23 00 00 00");
    *(void **)&UI_OpenMenuByName = game_at("UI_OpenMenuByName", 0x29BFA0, "48 8D 0D A9 90 36 02 E9 A4 19 01 00");
    *(void **)&Key_AddCatcher = game_at("Key_AddCatcher", 0x7EDE0, "48 63 C1 48 69 C8 90 01 00 00 48 8D 05 5F 37 66 00 09 14 01 C3");
    *(void **)&Coop_RequestEnd = game_at("Coop_RequestEnd", 0x267940, "80 3D 41 B5 23 02 00 75 1C 48 8B D1 C6 05 35 B5 23 02 01 48 8D 0D F6 B8 23 02");
    for (int i = 0; i < ARRAYSIZE(reads); i++) *reads[i].to = game_data_at(reads[i].name, reads[i].rva, reads[i].bytes);

    if (!is_host && command_number && sv_time) {
        void *create = game_at("CL_CreateNewCommands", 0x7D500, "48 83 EC 68 48 8B 05 75 E2 E7 01 80 78 10 00 74 24");
        const HookResult r = create ? hook_install("CL_CreateNewCommands", create, (void *)create_command, (void **)&create_command_original) : HOOK_E_ADDRESS;
        if (r != HOOK_OK) log_printf("lan: CL_CreateNewCommands: %s; after a long break the two games may differ", hook_result_text(r));
    }

    for (int i = 0; i < ARRAYSIZE(hooks); i++) { // all or none: half a link would be worse than no link
        const HookResult r = hook_install(hooks[i].name, at[i], hooks[i].mine, hooks[i].original);
        if (r == HOOK_OK) continue;
        log_printf("lan: %s: %s", hooks[i].name, hook_result_text(r));
        while (i-- > 0) hook_remove(at[i]);
        return 0;
    }
    return 1;
}

// A number over this DLL. Two builds can carry the same version text, for instance when somebody built it himself, and still play two
// different games. The launcher's start moves the file away before we get here (mod.c), Windows still names the old place.
static uint64_t own_dll(void)
{
    wchar_t file[MAX_PATH * 2];
    HMODULE self = NULL;
    FILE *f = NULL;
    uint8_t *data = NULL, sum[32] = {0};
    uint64_t number = 0;
    size_t size = 0;
    if (GetModuleHandleExW(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT, (const wchar_t *)(void *)own_dll, &self)) {
        const DWORD n = GetModuleFileNameW(self, file, ARRAYSIZE(file));
        if (n && n < ARRAYSIZE(file)) f = _wfsopen(file, L"rb", _SH_DENYNO);
    }
    if (!f && mod_path(file, ARRAYSIZE(file), L"winmm.dll")) f = _wfsopen(file, L"rb", _SH_DENYNO);
    if (f && !fseek(f, 0, SEEK_END)) {
        const long n = ftell(f);
        rewind(f);
        data = n > 0 && n < 0x4000000 ? malloc((size_t)n) : NULL;
        size = data ? fread(data, 1, (size_t)n, f) : 0;
        if (size && size == (size_t)n && BCryptHash(BCRYPT_SHA256_ALG_HANDLE, NULL, 0, data, (ULONG)size, sum, sizeof(sum)) >= 0) memcpy(&number, sum, sizeof(number));
    }
    free(data);
    if (f) fclose(f);
    if (number) return number;
    // Not readable: then the moment it was built, which is as good unless both PCs differ in this too.
    log_printf("lan: our own DLL cannot be read, the partner's is compared by its date");
    return self ? ((const IMAGE_NT_HEADERS *)((const uint8_t *)self + ((const IMAGE_DOS_HEADER *)self)->e_lfanew))->FileHeader.TimeDateStamp : 1;
}

// What this PC has, and how it is called in the list of others: the player's own choice or two random words. Never the name of
// the PC, of the Windows user or of the Steam account.
static void describe_us(void)
{
    static const char *const first[] = { "Quiet", "Brave", "Rusty", "Lucky", "Silver", "Stormy", "Golden", "Frosty", "Swift", "Hidden", "Steady", "Bright", "Wild", "Iron", "Crimson", "Sleepy" };
    static const char *const second[] = { "Falcon", "Badger", "Comet", "Harbor", "Lantern", "Otter", "Canyon", "Rocket", "Walrus", "Anchor", "Meadow", "Tiger", "Glacier", "Beacon", "Raven", "Compass" };
    const char *name = cfg_str("name", "");
    const uint8_t *exe = (const uint8_t *)GetModuleHandleW(NULL);
    own_id = random_id();
    plain(own_name, sizeof(own_name), name, (int)strlen(name));
    if (!*own_name) _snprintf_s(own_name, sizeof(own_name), _TRUNCATE, "%s %s", first[own_id & 15], second[own_id >> 4 & 15]);
    strncpy_s(ours.version, sizeof(ours.version), dev ? cfg_str("net_version", CW3_VERSION) : CW3_VERSION, _TRUNCATE); // (net_version, net_dll, net_game: to try the refusals)
    ours.dll = own_dll();
    if (dev) ours.dll ^= (uint32_t)cfg_int("net_dll", 0);
    ours.game = ((const IMAGE_NT_HEADERS *)(exe + ((const IMAGE_DOS_HEADER *)exe)->e_lfanew))->FileHeader.TimeDateStamp;
    if (dev) ours.game ^= (uint32_t)cfg_int("net_game", 0);
}

static void read_bad_network(void)
{
    if (!dev) return;
    sim.delay = min(max(cfg_int("net_delay", 0), 0), 5000);
    sim.jitter = min(max(cfg_int("net_jitter", 0), 0), 5000);
    sim.loss = (int)(atof(cfg_str("net_loss", "0")) * 100);
    sim.twice = (int)(atof(cfg_str("net_twice", "0")) * 100);
    sim.swap = (int)(atof(cfg_str("net_swap", "0")) * 100);
    if ((sim.delay || sim.jitter || sim.loss > 0 || sim.twice > 0 || sim.swap > 0) && sim_start())
        log_printf("lan: BAD NETWORK ON PURPOSE: delay %d ms, jitter %d ms, loss %.2f%%, twice %.2f%%, swap %.2f%%", sim.delay, sim.jitter, sim.loss / 100.0, sim.twice / 100.0, sim.swap / 100.0);
}

// Which networks this PC is in, for whoever looks for a mistake. The player gets the whole address from the launcher.
static void log_addresses(void)
{
    AcquireSRWLockExclusive(&lock);
    look_at_cards(GetTickCount64());
    int said = 0;
    for (int i = 0; i < card_count; i++) {
        const struct sockaddr_in a = { .sin_family = AF_INET, .sin_port = htons((u_short)own_port), .sin_addr = cards[i].at };
        if (!is_makeshift(cards[i].at)) log_printf("lan: this PC's address %d: %s", ++said, short_address(&a)); // (makeshift: of no use to anybody)
    }
    if (!said) log_printf("lan: this PC has no address in a network");
    ReleaseSRWLockExclusive(&lock);
}

static void install(void)
{
    const char *role = cfg_str("role", "off");
    is_host = !_stricmp(role, "host");
    dev = cfg_int("dev", 0);
    status_set("lan", "off");
    if (!is_host && _stricmp(role, "join")) return;

    const int port = cfg_int("port", DEFAULT_PORT);
    if (port < 1 || port > 65535 - 10) { status_set("lan_detail", "port %d is not possible", port); return; }
    only_here = test_player_id() != 0;
    if (only_here) log_printf("lan: dev: another player ID, so only a partner on this PC is let in or called");
    random_bytes(secret, sizeof(secret));
    describe_us();
    read_bad_network();
    // Now and not later: the game opens its own socket on the same number afterwards and then takes the next free one.
    if (!open_socket(port)) { status_set("lan_detail", "UDP port %d is taken", port); return; }
    if (install_hooks()) reader = CreateThread(NULL, 0, read_socket, NULL, 0, NULL);
    if (!reader) {
        // (with the hooks in but no thread, the link never comes up and the game says "not connected")
        closesocket(sock);
        sock = INVALID_SOCKET;
        status_set("lan_detail", "the game's code is not as expected, no direct link");
        return;
    }
    SetThreadPriority(reader, THREAD_PRIORITY_ABOVE_NORMAL);
    log_printf("lan: UDP port %d is open, this copy is the %s", own_port, is_host ? "host" : "joiner");
    log_addresses();
    if (dev) con_command("cw3_net", net_command);
    if (is_host) { status_set("lan", "listening"); log_printf("lan: others see this game as \"%s\"", own_name); return; }
    con_command("cw3_search", search_command);
    con_command("cw3_join", join_command);
    con_command("cw3_lan_enter", enter_command);
    if (cfg_int("auto", 0) && set_peer(cfg_str("peer", ""))) { by_itself = 1; status_set("lan", "connecting"); }
}

static void stop(void)
{
    if (sock == INVALID_SOCKET) return;
    AcquireSRWLockExclusive(&lock);
    if (line.up) {
        if (GetTickCount64() < sim.out_until) line.up = 0; // (a test: the cable is out)
        sim.on = 0; // nobody would send what waits
        for (int i = 0; i < 3 && line.up; i++) transmit_line(BYE, NULL, 0); // any of them may get lost
        close_line("this copy ends");
    }
    knock.wanted = 0;
    InterlockedExchange(&stopping, 1);
    ReleaseSRWLockExclusive(&lock);
    WaitForSingleObject(reader, 500);
    closesocket(sock);
    sock = INVALID_SOCKET;
    status_set("lan", "off");
}

const cw3_module mod_lan = { "lan", install, frame, stop };
