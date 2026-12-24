// Tests src/lan.c without the game and without a network: two copies of it, the host and the joiner, a line between them that can
// lose, double, delay and swap packets, and a stranger who knows the packets but not the secrets. The clock is ours, so minutes
// pass in a moment. build.cmd compiles this file three times: with COPY=0, with COPY=1, and as the test itself.
#include <winsock2.h>
#include <ws2tcpip.h>
#include <mswsock.h>
#include <windows.h>
#include <bcrypt.h>
#include <share.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef struct sockaddr_in Address;

typedef struct { // what one copy has around it
    uint8_t coop_active, coop_host, party_active, party_host, session[0x200];
    uint8_t *party_session;
    int32_t client_state, menu_state;
    uint64_t player;
    char commands[8][64];
    int command_count, resets, ended, boxes;
    char status[32][2][400], said[2000];
    const char *peer, *files, *cards; // settings; own address in the home network
    const char *player_id;            // set: dev = 1 and this ID
    uint64_t other_dll;               // not 0: another build of the mod
    int automatic;                    // auto = 1, as the launcher starts it
    char partner[64];                 // the setting cw3_partner
} World;
extern World world[2];
extern ULONGLONG clock_ms;
int wire_send(int side, const void *bytes, int size, const Address *to);

typedef struct { // what the test may ask a copy to do
    void (*begin)(const char *version, uint32_t game), (*packet)(const void *p, int size, const Address *from), (*time)(void), (*frame)(void), (*run)(const char *command);
    int (*send)(const void *data, int size), (*get)(void *data, int room, Address *from), (*parse)(const char *text, Address *out), (*side)(const void *data, int size), (*waiting)(void);
    uint32_t (*token)(void);
    void (*count_from)(uint32_t n), (*leave)(void), (*end)(const char *text), (*stay_out)(void);
    unsigned (*tally)(char what);
    int (*place)(int from_packet), (*texts)(int player, int has_run, int last), (*blocks)(const char *kinds);
    uint64_t (*dll)(void);
} Copy;
extern const Copy copy_0, copy_1;

#ifdef COPY
#define J2(a, b) a##b
#define J1(a, b) J2(a, b)
#define N(a) J1(a, COPY)
#define mod_lan N(mod_lan_)
#define lan_send_side N(lan_send_side_)
#define lan_silence N(lan_silence_)
#define lan_stay_out N(lan_stay_out_)
#define lan_end N(lan_end_)
#define mod_path N(mod_path_)
#define hook_call_site N(hook_call_site_)
#define sync_on_side N(sync_on_side_)
#define game_at N(game_at_)
#define game_data_at N(game_data_at_)
#define hook_install N(hook_install_)
#define hook_remove N(hook_remove_)
#define hook_result_text N(hook_result_text_)
#define cfg_str N(cfg_str_)
#define cfg_int N(cfg_int_)
#define dvar_set N(dvar_set_)
#define dvar_get N(dvar_get_)
#define con_exec N(con_exec_)
#define con_command N(con_command_)
#define con_argc N(con_argc_)
#define con_argv N(con_argv_)
#define status_set N(status_set_)
#define log_printf N(log_printf_)
#define scripts_fingerprint N(scripts_fingerprint_)
#define GetTickCount64() clock_ms
#define QueryPerformanceFrequency(t) ((t)->QuadPart = 1000)
#define QueryPerformanceCounter(t) ((t)->QuadPart = (LONGLONG)clock_ms)
#define sendto(s, bytes, size, flags, to, to_size) ((void)(s), (void)(flags), (void)(to_size), wire_send(COPY, bytes, size, (const Address *)(const void *)(to)))
#define WSAIoctl(s, code, in, in_size, out, room, got, a, b) ((void)(s), (void)(in), (void)(in_size), (void)(a), (void)(b), fake_cards(code, out, room, got))
#define closesocket(s) ((void)(s), 0)

static int fake_cards(DWORD code, void *out, DWORD room, DWORD *got)
{
    INTERFACE_INFO *list = out;
    if (code != SIO_GET_INTERFACE_LIST || room < sizeof(*list)) return SOCKET_ERROR;
    memset(list, 0, sizeof(*list));
    list->iiFlags = IFF_UP;
    inet_pton(AF_INET, world[COPY].cards, &list->iiAddress.AddressIn.sin_addr);
    inet_pton(AF_INET, "255.255.255.0", &list->iiNetmask.AddressIn.sin_addr);
    *got = sizeof(*list);
    return 0;
}

#include "../lan.c"

static char argument[2][64];
static uint8_t last_side[SYNC_SIDE_MAX];
static int last_side_size;

const char *cfg_str(const char *key, const char *fallback) { return !strcmp(key, "peer") ? world[COPY].peer : !strcmp(key, "role") ? (COPY ? "join" : "host") : !strcmp(key, "player_id") && world[COPY].player_id ? world[COPY].player_id : !strcmp(key, "name") ? "A ^1very \"odd\" name" : fallback; }
int cfg_int(const char *key, int fallback) { return !strcmp(key, "dev") && world[COPY].player_id ? 1 : !strcmp(key, "auto") ? world[COPY].automatic : fallback; }
int mod_path(wchar_t *out, size_t count, const wchar_t *name) { (void)out, (void)count, (void)name; return 0; }
HookResult hook_call_site(const char *name, void *site, void *mine, void **original) { (void)name, (void)site, (void)mine, (void)original; return HOOK_E_ADDRESS; }
const char *scripts_fingerprint(void) { return world[COPY].files; }
const char *dvar_get(const char *name) { return !strcmp(name, "coop_mapName") ? "sp_ny_manhattan" : ""; }
void dvar_set(const char *name, const char *value) { if (!strcmp(name, "cw3_partner")) strcpy_s(world[COPY].partner, sizeof(world[COPY].partner), value); }
void con_exec(const char *text) { if (world[COPY].command_count < 8) strcpy_s(world[COPY].commands[world[COPY].command_count++], 64, text); }
void con_command(const char *name, void (*run)(void)) { (void)name, (void)run; }
int con_argc(void) { return *argument[1] ? 2 : 1; }
const char *con_argv(int i) { return argument[i & 1]; }
void *game_at(const char *name, uint32_t rva, const char *bytes) { (void)name, (void)rva, (void)bytes; return NULL; }
void *game_data_at(const char *name, uint32_t rva, const char *bytes) { (void)name, (void)rva, (void)bytes; return NULL; }
HookResult hook_install(const char *name, void *target, void *mine, void **original) { (void)name, (void)target, (void)mine, (void)original; return HOOK_E_ADDRESS; }
HookResult hook_remove(void *target) { (void)target; return HOOK_OK; }
const char *hook_result_text(HookResult r) { (void)r; return ""; }
void sync_on_side(const void *data, int size) { memcpy(last_side, data, (size_t)size); last_side_size = size; }

void status_set(const char *key, const char *format, ...)
{
    va_list ap;
    int i = 0;
    while (i < 31 && *world[COPY].status[i][0] && strcmp(world[COPY].status[i][0], key)) i++;
    strcpy_s(world[COPY].status[i][0], 400, key);
    va_start(ap, format);
    _vsnprintf_s(world[COPY].status[i][1], 400, _TRUNCATE, format, ap);
    va_end(ap);
}

int talk_lan(int side, const char *text);
void log_printf(const char *format, ...)
{
    char text[1000];
    va_list ap;
    va_start(ap, format);
    _vsnprintf_s(text, sizeof(text), _TRUNCATE, format, ap);
    va_end(ap);
    talk_lan(COPY, text);
}

// The game's side of joining: open the record, go into the lobby.
static uint8_t fake_join(int client, int controller, const void *record, int *number, uint16_t *port)
{
    NetAdr a;
    (void)client, (void)controller;
    if (!record_to_address(&a, (const uint8_t *)record + 8, record)) return 0;
    *number = a.number;
    *port = a.port;
    return 1;
}
static void fake_reset(const NetAdr *adr) { (void)adr; world[COPY].resets++; }
static void fake_end(const char *why) { (void)why; world[COPY].ended++; world[COPY].coop_active = 0; }
static uint8_t fake_session_join(void *session, int controller, int flags, const void *record, void *zero, int public_slots, int private_slots)
{
    (void)controller, (void)flags, (void)zero, (void)public_slots, (void)private_slots;
    memcpy((uint8_t *)session + SESSION_RECORD, record, RECORD_SIZE);
    ((uint8_t *)session)[SESSION_ACTIVE] = 1;
    return 1;
}
static int fake_menu(int client, const char *name) { (void)client, (void)name; world[COPY].boxes++; return 1; }
static void fake_catcher(int client, int who) { (void)client, (void)who; }
static void fake_message(const char *text) { strncpy_s(world[COPY].said, sizeof(world[COPY].said), text, _TRUNCATE); }

static void begin(const char *version, uint32_t game) // the program starts
{
    World *w = &world[COPY];
    const World keep = *w;
    const unsigned generation = line.generation;
    memset(w, 0, sizeof(*w));
    w->peer = keep.peer, w->files = keep.files, w->cards = keep.cards, w->player_id = keep.player_id, w->other_dll = keep.other_dll, w->automatic = keep.automatic;
    w->party_session = w->session;
    w->menu_state = 1;
    w->player = 1;
    coop_active = &w->coop_active, coop_host = &w->coop_host, party_active = &w->party_active, party_host = &w->party_host;
    client_state = &w->client_state, menu_state = &w->menu_state, live_xuids = &w->player, party_session = &w->party_session;
    Session_Join = fake_session_join, Coop_JoinSession = fake_join, NET_ReliableReset = fake_reset;
    Coop_RequestEnd = fake_end, UI_OpenMenuByName = fake_menu, Key_AddCatcher = fake_catcher, Com_SetErrorMessage = fake_message;
    memset(&line, 0, sizeof(line)), memset(&path, 0, sizeof(path)), memset(&knock, 0, sizeof(knock)), memset(&door, 0, sizeof(door));
    memset(&seek, 0, sizeof(seek)), memset(found, 0, sizeof(found)), memset(&tally, 0, sizeof(tally)), memset(&ours, 0, sizeof(ours));
    memset(lobby, 0, sizeof(lobby));
    memset(&partner, 0, sizeof(partner)), memset(&last_link, 0, sizeof(last_link)), memset(&guard, 0, sizeof(guard)), memset(partner_name, 0, sizeof(partner_name));
    only_here = test_player_id() != 0;
    line.generation = delivering = generation;
    queue_in = queue_out = side_in = side_out = 0;
    step = REST;
    by_itself = tries = was_joined = enter_failed = games_to_choose = leaving = 0;
    menu_since = step_since = retry_at = show_lost_until = next_report = 0;
    *box_text = 0;
    is_host = !COPY;
    sock = (SOCKET)1; // never used: sendto() is ours
    own_port = DEFAULT_PORT + COPY * 10;
    random_bytes(secret, sizeof(secret));
    describe_us();
    strcpy_s(ours.version, sizeof(ours.version), version);
    ours.game = game;
    ours.dll ^= w->other_dll;
    if (is_host) { // the lobby is open
        w->coop_active = w->coop_host = w->party_active = w->party_host = 1;
        create_session(w->session, 0, 0, 1, 1, 0);
        w->session[SESSION_MEMBER_1] = 1;
    } else {
        *argument[1] = 0;
        join_command();
    }
}

static void packet(const void *p, int size, const Address *from)
{
    AcquireSRWLockExclusive(&lock);
    on_packet(p, size, from, (Local){0}, clock_ms);
    ReleaseSRWLockExclusive(&lock);
}
static void pass_time(void) { AcquireSRWLockExclusive(&lock); on_time(clock_ms); ReleaseSRWLockExclusive(&lock); }
static void run(const char *command) // "cw3_join 1"
{
    const char *space = strchr(command, ' ');
    strcpy_s(argument[1], sizeof(argument[1]), space ? space + 1 : "");
    if (!strncmp(command, "cw3_join", 8)) join_command();
    else if (!strcmp(command, "cw3_search")) search_command();
    else if (!strcmp(command, "cw3_lan_enter")) enter_command();
}
static void one_frame(void) { mod_lan.frame(); }
static int game_send(const void *data, int size)
{
    const NetAdr to = { .type = ADR_IP, .number = PARTNER };
    return send_packet(size, data, &to);
}
static int game_get(void *data, int room, Address *from)
{
    NetAdr a = {0};
    Msg m = { .data = data, .max_size = room };
    if (!get_packet(&a, &m)) return 0;
    from->sin_port = a.port;
    memcpy(&from->sin_addr, a.ip, 4);
    return a.number == PARTNER ? m.size : -1;
}
static int side_message(const void *data, int size) // the last one that came, or 0
{
    const int same = last_side_size == size && !memcmp(last_side, data, (size_t)size);
    last_side_size = 0;
    return same;
}
static int waiting(void) { return (int)(queue_in - queue_out); }
static uint32_t line_token(void) { return line.up ? line.token : 0; }
static void count_from(uint32_t n) { line.out_count = n; }
static void leave(void) { sim.on = 0; reader = NULL; mod_lan.stop(); stopping = 0; }
static int fake_read_byte(Msg *msg) { return msg->read_count; }
static int place(int from_packet) { Msg m = { .read_count = from_packet }; MSG_ReadByte = fake_read_byte; return read_command_place(&m); }
static int fake_read_long(Msg *msg) { return msg->read_count; }
static int texts(int player, int has_run, int last) // how many texts of this player the game runs, -1: something else is wrong
{
    static uint8_t records[2 * CLIENT_SIZE];
    int32_t *count[2] = { (int32_t *)(void *)(records + CLIENT_LAST_TEXT), (int32_t *)(void *)(records + CLIENT_SIZE + CLIENT_LAST_TEXT) };
    int64_t runs = -1;
    clients = records, MSG_ReadLong = fake_read_long;
    for (int bit = 0; bit < 24; bit++) { // the bit that says whose they are can be at any place
        uint8_t data[3];
        for (int i = 0; i < 3; i++) data[i] = player ? 0 : 0xFF;
        data[bit >> 3] ^= (uint8_t)(1 << (bit & 7));
        Msg m = { .data = data, .size = 3, .read_count = last, .bit = bit + 1 };
        *count[0] = *count[1] = has_run;
        if (read_last_text(&m) != last || *count[!player] != has_run) return -1;
        const int64_t now = max((int64_t)last - *count[player], 0);
        if (bit && now != runs) return -1;
        runs = now;
    }
    return (int)min(runs, INT32_MAX);
}
static const char *next_kind;
static int fake_read_bits(Msg *msg, int bits) { (void)bits; msg->read_count++; return *next_kind++ - '0'; }
static int blocks(const char *kinds) // how many blocks of a frame the game works on
{
    Msg m = { .read_count = 4 + 4 + 4 + 1 };
    int n = 0;
    next_kind = kinds, MSG_ReadBits = fake_read_bits;
    while (*next_kind) { read_block(&m, 3); if (m.overflowed) break; n++; }
    return n;
}
static unsigned read_tally(char what)
{
    switch (what) { case 'u': return tally.unknown; case 'i': return tally.ignored; case 'm': return tally.missing; case 'n': return tally.no_room; case 'r': return tally.repeated; case 'l': return tally.too_long; default: return 0; }
}
const Copy N(copy_) = { begin, packet, pass_time, one_frame, run, game_send, game_get, parse_address, side_message, waiting, line_token, count_from, leave, lan_end, lan_stay_out, read_tally, place, texts, blocks, own_dll };

#else // ---- the test itself -----------------------------------------------------------------------

#include "../lan_guard.c" // one for both: it remembers nothing
#include "../mod_version.h"

World world[2];
ULONGLONG clock_ms = 5000000;
static const Copy *const copy[2] = { &copy_0, &copy_1 };
int lan_send_side_0(const void *data, int size);
int lan_send_side_1(const void *data, int size);
int lan_silence_0(int *longest);
int lan_silence_1(int *longest);

enum { ON_THE_WAY = 4096, BIGGEST = 1500 };
static struct { ULONGLONG due; int size, to; Address from; uint8_t bytes[BIGGEST]; } air[ON_THE_WAY];
static struct { int delay, jitter, loss, twice, swap, cut[2]; } net; // ms, ms, percent ...; cut[side]: nothing of his arrives
static Address at[2], stranger;                                      // where the world sees each of them
static int silent[2];                                                // his program hangs or is gone
static struct { int count, bytes, last_size; uint8_t last[BIGGEST]; } to_stranger;
static unsigned sent_count[2], to_host;
static uint8_t *edge;                                                // the end of readable memory
static int checks, failed, talk;
static uint32_t build;                                               // of the game. Another one each time, because lan.c tells a player only once about the same PC

static int told;                                                      // lines of the log with somebody's whole address, or a player's name
static char last_told[200];
static int link_lines;                                                // "somebody calls with link version"
static char link_end[2][200];                                         // why the last link was over
int talk_lan(int side, const char *text)
{
    static const char *const secrets[] = { "192.168.1.10", "192.168.1.20:28970", "192.168.1.66", "192.168.1.99", "203.0.113.9", "198.51.100.7", "Soap" };
    for (int i = 0; i < ARRAYSIZE(secrets); i++) if (strstr(text, secrets[i])) { told++; strncpy_s(last_told, sizeof(last_told), text, _TRUNCATE); }
    link_lines += strstr(text, "somebody calls with link version") != NULL;
    if (strstr(text, "lan: link ") && strstr(text, " ends: ")) strcpy_s(link_end[side], sizeof(link_end[side]), strstr(text, " ends: ") + 7);
    return talk ? printf("    %8llu %s | %s\n", clock_ms, side ? "joiner" : "host  ", text) : 0;
}

static const char *status(int side, const char *key)
{
    for (int i = 0; i < 32; i++) if (!strcmp(world[side].status[i][0], key)) return world[side].status[i][1];
    return "";
}

static void check_at(int ok, const char *what, int line_number)
{
    checks++;
    if (ok) return;
    failed++;
    printf("  FAILED line %d: %s (host \"%s: %s\", joiner \"%s: %s\")\n", line_number, what, status(0, "lan"), status(0, "lan_detail"), status(1, "lan"), status(1, "lan_detail"));
}
#define CHECK(ok, what) check_at((ok) != 0, what, __LINE__)

static Address address(const char *ip, int port)
{
    Address a = { .sin_family = AF_INET, .sin_port = htons((u_short)port) };
    inet_pton(AF_INET, ip, &a.sin_addr);
    return a;
}
static int same(const Address *a, const Address *b) { return a->sin_addr.s_addr == b->sin_addr.s_addr && a->sin_port == b->sin_port; }

// The packet ends where readable memory ends: whoever reads further than its size crashes the test.
static void hand_over(int side, const void *bytes, int size, const Address *from)
{
    uint8_t *p = edge - size;
    memcpy(p, bytes, (size_t)size);
    copy[side]->packet(p, size, from);
}

static void put_in_air(const void *bytes, int size, int to, const Address *from, ULONGLONG due)
{
    int i = 0;
    while (i < ON_THE_WAY && air[i].size) i++;
    if (i == ON_THE_WAY) { printf("the line is full\n"); exit(2); }
    air[i].due = due, air[i].size = size, air[i].to = to, air[i].from = *from;
    memcpy(air[i].bytes, bytes, (size_t)size);
}

int wire_send(int side, const void *bytes, int size, const Address *to)
{
    static ULONGLONG last_due[2];
    if (size > BIGGEST) { printf("a packet of %d bytes\n", size); exit(2); }
    sent_count[side]++;
    if (same(to, &stranger)) {
        to_stranger.count++, to_stranger.bytes += size, to_stranger.last_size = size;
        memcpy(to_stranger.last, bytes, (size_t)size);
        return size;
    }
    const int everybody = (ntohl(to->sin_addr.s_addr) & 255) == 255;
    const int target = everybody ? (side == 1 && to->sin_port == at[0].sin_port ? 0 : -1) : same(to, &at[0]) ? 0 : same(to, &at[1]) ? 1 : -1;
    to_host += target == 0;
    if (target < 0 || target == side || net.cut[side] || rand() % 100 < net.loss) return size; // Windows says "sent" all the same
    for (int i = 0; i <= (rand() % 100 < net.twice); i++) {
        ULONGLONG due = clock_ms + (ULONGLONG)net.delay + (net.jitter ? (ULONGLONG)(rand() % net.jitter) : 0);
        if (rand() % 100 < net.swap) due += 20 + (ULONGLONG)(rand() % 60);
        else due = last_due[side] = max(due, last_due[side]);
        put_in_air(bytes, size, target, &at[side], due);
    }
    return size;
}

static void deliver(void)
{
    for (;;) {
        int first = -1;
        for (int i = 0; i < ON_THE_WAY; i++) if (air[i].size && air[i].due <= clock_ms && (first < 0 || air[i].due < air[first].due)) first = i;
        if (first < 0) return;
        const int size = air[first].size, to = air[first].to;
        const Address from = air[first].from;
        static uint8_t bytes[BIGGEST];
        memcpy(bytes, air[first].bytes, (size_t)size);
        air[first].size = 0;
        if (!silent[to]) hand_over(to, bytes, size, &from);
    }
}

static void wait_ms(int ms) // both programs run; what the game does with their commands
{
    for (int t = 0; t < ms; t += 5) {
        clock_ms += 5;
        deliver();
        for (int s = 0; s < 2; s++) {
            World *w = &world[s];
            if (silent[s]) continue;
            if (clock_ms % 10 == 0) copy[s]->time();
            if (clock_ms % 15) continue;
            copy[s]->frame();
            const int n = w->command_count;
            char commands[8][64];
            memcpy(commands, w->commands, sizeof(commands));
            w->command_count = 0;
            for (int i = 0; i < n; i++) {
                if (strcmp(commands[i], "connect 105")) { copy[s]->run(commands[i]); continue; }
                w->coop_active = w->party_active = 1; // the game's own lobby: both see two players
                for (int k = 0; k < 2; k++) world[k].session[0x10] = world[k].session[0x68] = world[k].session[0xA0] = 1;
            }
        }
    }
}

static int until(const char *want, int most) // ms until both say so, or -1
{
    for (int t = 0; t < most; t += 15) { if (!strcmp(status(0, "lan"), want) && !strcmp(status(1, "lan"), want)) return t; wait_ms(15); }
    return -1;
}

static void start_both(const char *peer)
{
    memset(&net, 0, sizeof(net)), memset(air, 0, sizeof(air)), memset(silent, 0, sizeof(silent)), memset(&to_stranger, 0, sizeof(to_stranger));
    at[0] = address("192.168.1.10", 28960), at[1] = address("192.168.1.20", 28970), stranger = address("192.168.1.66", 4444);
    world[0].cards = "192.168.1.10", world[1].cards = "192.168.1.20";
    world[0].files = world[1].files = "script a, script b";
    world[1].peer = peer;
    world[0].player_id = world[1].player_id = NULL, world[0].other_dll = world[1].other_dll = 0;
    build += 10;
    copy[0]->begin(CW3_VERSION, build);
    copy[1]->begin(CW3_VERSION, build);
}

static void lobby_after_a_break(void) { world[0].session[0xA0] = 0; world[1].coop_active = world[1].party_active = 0; world[1].session[0x10] = 0; } // the game's own time-out

// Numbered packets of many sizes both ways for a while. Each must come at most once and unchanged.
static struct { unsigned sent, came, wrong, order; } traffic[2];
static void play(int ms)
{
    static unsigned next[2], highest[2];
    static uint8_t seen[2][1 << 16];
    memset(traffic, 0, sizeof(traffic)), memset(seen, 0, sizeof(seen));
    next[0] = next[1] = highest[0] = highest[1] = 0;
    for (int t = 0; t < ms + 2000; t += 15) {
        for (int s = 0; s < 2; s++) {
            uint8_t data[1300];
            if (t < ms) {
                const unsigned n = next[s]++;
                const int size = 8 + (int)(n * 37 % 1250);
                memcpy(data, &n, 4), memset(data + 4, (int)(n & 127), (size_t)size - 4);
                traffic[s].sent += (unsigned)copy[s]->send(data, size);
            }
            Address from = {0};
            for (int size; (size = copy[s]->get(data, sizeof(data), &from)) != 0;) {
                unsigned n;
                memcpy(&n, data, 4);
                int good = size == 8 + (int)(n * 37 % 1250) && n < sizeof(seen[0]) && !seen[s][n & 0xFFFF]++;
                for (int i = 4; i < size; i++) good &= data[i] == (n & 127);
                traffic[!s].came++, traffic[!s].wrong += !good;
                if (n < highest[s]) traffic[!s].order++; else highest[s] = n;
            }
        }
        wait_ms(15);
    }
}

// ---- what the game would get to read (lan_guard.c)

// Put together as the game does it; the sizes must be those that our logs show for real ones.
static struct { uint8_t data[2048]; int size, bit; } made;
static void put(const void *data, int n) { memcpy(made.data + made.size, data, (size_t)n); made.size += n; }
static void put_byte(int v) { const uint8_t b = (uint8_t)v; put(&b, 1); }
static void put_long(uint32_t v) { put(&v, 4); }
static void put_text(const char *text) { put(text, (int)strlen(text) + 1); }
static void put_zeros(int n) { memset(made.data + made.size, 0, (size_t)n); made.size += n; }
static void put_bit(int v)
{
    if (!(made.bit & 7)) { made.bit = made.size * 8; put_byte(0); }
    made.data[made.bit >> 3] |= (uint8_t)(v << (made.bit & 7));
    made.bit++;
}
static void start_message(const char *name) { made.size = made.bit = 0; put_long(0xFFFFFFFF); put_text(name); }
static void put_profile(const char *stars) { put_zeros(26); put_text(""); put_zeros(4 + 1 + 128); put_text(stars); }

static void in_a_parcel(void) // "RM", number, length, message
{
    uint8_t message[2048];
    const int n = made.size - 4;
    memcpy(message, made.data + 4, (size_t)n);
    start_message("RM"), put_byte(7), put_long((uint32_t)n), put(message, n);
}

static void make_launch(const char *map, const char *start, int players, int slot_0, int slot_1, int end)
{
    start_message("coopLaunch");
    put_byte(players), put_text(map), put_long(1234), put_text(start), put_long(99);
    put_byte(slot_0), put_byte(1), put_byte(slot_1), put_byte(1);
    if (end) put_byte(2), put_zeros(4), put_bit(1), put_byte(2);
}
static const char stars_50[] = "01230123012301230123012301230123012301230123012301";
static void make_accept(const char *map, const char *start, int players, const char *name)
{
    start_message("coopAccept");
    put_byte(1), put_byte(players), put_text(map), put_zeros(4 + 1 + 1 + 4 + 4 + 5), put_bit(1), put_long(5), put_profile(stars_50);
    put_byte(1), put_text(start), put_zeros(8 + 61 + 8), put_text(name), put_zeros(2);
}
static void make_heartbeat(const char *map, const char *start, int slot, int end)
{
    start_message("hb");
    put_text(map), put_text(start), put_zeros(2 + 4), put_bit(1);
    for (int i = 0; i < 2; i++) {
        put_byte(i ? slot : 0), put_byte(1), put_bit(1), put_text(i ? "" : stars_50), put_zeros(4 + 4 + 1 + 4 + 1 + 2 + 2), put_text(""), put_bit(0), put_bit(1);
        put_text(""), put_zeros(2), put_text(""), put_zeros(2);
    }
    if (end) put_byte(2);
}

static PacketNote note;
static PacketVerdict judge(int we_host) // at the end of readable memory: reading one byte too far ends the test
{
    uint8_t *p = edge - made.size;
    memcpy(p, made.data, (size_t)made.size);
    const PacketVerdict v = guard_packet(p, made.size, we_host, &note);
    memcpy(made.data, p, (size_t)made.size);
    return v;
}

static void test_guard(void)
{
    printf("what a partner may send\n");
    // Real ones. The sizes are from the logs of runs with two copies.
    make_launch("sp_ny_manhattan", "manhattan skip briefing", 2, 0, 1, 1), in_a_parcel();
    CHECK(judge(0) == PACKET_GOOD && made.size == 83, "coopLaunch, as big as in the log");
    make_accept("sp_ny_manhattan", "", 2, "Captain_Price1"), in_a_parcel();
    CHECK(judge(0) == PACKET_GOOD && made.size == 372 && !strcmp(note.partner, "Captain_Price1"), "coopAccept, and the partner's name");
    start_message("coopConnect"), put_long(4911), put_zeros(8), put_text("Captain_Price1"), put_long(5), in_a_parcel();
    CHECK(judge(1) == PACKET_GOOD && made.size == 55 && !strcmp(note.partner, "Captain_Price1"), "coopConnect");
    {   // The two that a joiner sends together. A parcel counts its messages, so the second one follows the first.
        uint8_t second[400];
        start_message("coopAcceptAck"), put_zeros(16), put_profile(stars_50);
        const int n = made.size - 4;
        memcpy(second, made.data + 4, (size_t)n);
        start_message("coopConnect"), put_long(4911), put_zeros(8), put_text("Captain_Price1"), put_long(5), in_a_parcel();
        put_byte(8), put_long((uint32_t)n), put(second, n);
        CHECK(judge(1) == PACKET_GOOD && made.size == 301, "coopConnect and coopAcceptAck in one parcel");
        made.size -= 30;
        CHECK(judge(1) == PACKET_BAD, "and the second one cut off");
    }
    start_message("coopConnect"), put_long(4911), put_zeros(8), put_text("^1A \"name\"\n%n of far more than 32 letters, as Steam allows it"), put_long(5);
    CHECK(judge(1) == PACKET_GOOD && !strcmp(note.partner, "1A namen of far more than 32 let"), "a long name is no fault, and is cleaned for our own use");
    make_heartbeat("sp_ny_manhattan", "", 1, 1);
    CHECK(judge(0) == PACKET_GOOD && made.size == 138, "hb");
    make_heartbeat("sp_dubai", " ** no_game finale_ending finale_beatdown finale_crash_site finale_chopper_sequence restaurant_exit restaurant_destruction top_floor intro ", 1, 1);
    CHECK(judge(0) == PACKET_GOOD, "hb after a mission: \"start\" is what the game's scripts have made of it"); // (seen in the logs of runs with two missions)
    make_heartbeat("sp_dubai", "a\";quit\n** b", 1, 1);
    CHECK(judge(0) == PACKET_GOOD && !strcmp((char *)made.data + 4 + 3 + 9, "a  quit    b"), "but nothing in it means anything any more");
    make_accept("sp_dubai", "so_char_host", 2, "Captain_Price1"), in_a_parcel();
    CHECK(judge(0) == PACKET_GOOD && made.size == 377, "coopAccept in the second lobby");
    static const struct { const char *text; int size, zeros, parcel, we_host; } others[] = {
        {"coopLoaded", 23, 0, 1, 1}, {"coopRestart", 32, 8, 1, 0}, {"stats", 1251, 1241, 0, 1}, {"coopDis", 12, 0, 0, 0}, {"bwres", 22, 4, 1, 1}, {"bw", 256, 249, 0, 0} };
    for (int i = 0; i < ARRAYSIZE(others); i++) {
        start_message(others[i].text), put_zeros(others[i].zeros);
        if (others[i].parcel) in_a_parcel();
        CHECK(judge(others[i].we_host) == PACKET_GOOD && made.size == others[i].size, others[i].text);
    }
    static const char *const lines[] = { "disLobby", "statsAck 3", "hdst 4", "ttl 12", "clan ABC", "eclvl 80", "stars 0123" };
    for (int i = 0; i < ARRAYSIZE(lines); i++) { start_message(lines[i]); CHECK(judge(0) == PACKET_GOOD && judge(1) == PACKET_GOOD, lines[i]); }
    made.size = 0, put_long(7), put("anything", 8);
    CHECK(judge(0) == PACKET_GOOD && judge(1) == PACKET_GOOD, "a numbered piece of the mission goes on as it is");

    // The hole this is about: the map goes into the console.
    static const char *const maps[] = { "sp_ny_manhattan;quit", "sp_ny_manhattan\nquit", "a b", "..\\x", "%s%n", "\"", "x;exec evil", "ab/cd" };
    for (int i = 0; i < ARRAYSIZE(maps); i++) {
        make_launch(maps[i], "", 2, 0, 1, 1);
        CHECK(judge(0) == PACKET_BAD, "a command in place of the map: coopLaunch");
        in_a_parcel();
        CHECK(judge(0) == PACKET_BAD, "in a parcel");
        make_accept(maps[i], "", 2, "x");
        CHECK(judge(0) == PACKET_BAD, "in coopAccept");
        make_heartbeat(maps[i], "", 1, 1);
        CHECK(judge(0) == PACKET_BAD, "in hb");
    }
    char long_map[300];
    memset(long_map, 'a', sizeof(long_map)), long_map[299] = 0;
    make_launch(long_map, "", 2, 0, 1, 1);
    CHECK(judge(0) == PACKET_BAD, "a map name of 299 letters");
    make_launch("london", "a;quit", 2, 0, 1, 1);
    CHECK(judge(0) == PACKET_BAD, "a command in the start point");
    make_launch("london", "x\ny", 2, 0, 1, 1);
    CHECK(judge(0) == PACKET_BAD, "a second line in the start point");

    // Numbers that write outside the lists, and lists without an end.
    make_launch("london", "", 200, 0, 1, 1); CHECK(judge(0) == PACKET_BAD, "200 players");
    make_launch("london", "", 2, 0, 90, 1); CHECK(judge(0) == PACKET_BAD, "player 90 in coopLaunch");
    make_launch("london", "", 2, 0, 1, 0); CHECK(judge(0) == PACKET_BAD, "a list without its end: the game would hang");
    make_accept("london", "", 9, "x"); CHECK(judge(0) == PACKET_BAD, "coopAccept with 9 players");
    make_heartbeat("london", "", 77, 1); CHECK(judge(0) == PACKET_BAD, "player 77 in hb");
    make_heartbeat("london", "", 1, 0); CHECK(judge(0) == PACKET_BAD, "hb without its end");
    start_message("stats"), put_byte(7), put_zeros(100); CHECK(judge(1) == PACKET_BAD, "piece 7 of the stats");
    start_message("coopRestart"), put_zeros(5); CHECK(judge(0) == PACKET_BAD, "coopRestart cut off");
    start_message("RM"), put_byte(1), put_long(0x7FFFFFFF), put_text("hba"); CHECK(judge(1) == PACKET_BAD, "a parcel that says it is longer than it is");
    start_message("RM"), put_byte(1), put_long(0), put_byte(2), put_long(0); CHECK(judge(1) == PACKET_BAD, "or empty");

    // Not needed, so the game never sees it: these start another program, call other addresses, or are for the other side.
    static const char *const no[] = { "MP", "mp", "openport 1.2.3.4 5", "openport", "joinParty", "getinfo", "infoResponse", "v", "vt", "chkint 1", "coopInvitation", "coopInviteRequest", "COOPLAUNCH", "", "coopLaunchX", "rcon x" };
    for (int i = 0; i < ARRAYSIZE(no); i++) {
        start_message(no[i]);
        CHECK(judge(0) == PACKET_UNKNOWN && judge(1) == PACKET_UNKNOWN, no[i]);
        in_a_parcel();
        CHECK(judge(0) == PACKET_UNKNOWN && judge(1) == PACKET_UNKNOWN, "in a parcel");
    }
    make_launch("london", "", 2, 0, 1, 1); CHECK(judge(1) == PACKET_UNKNOWN, "the host takes no launch from the joiner");
    make_accept("london", "", 2, "x"); CHECK(judge(1) == PACKET_UNKNOWN, "and no coopAccept");
    start_message("coopConnect"), put_zeros(30); CHECK(judge(0) == PACKET_UNKNOWN, "the joiner lets nobody in");
    start_message("coopLoaded"), in_a_parcel(), in_a_parcel(); CHECK(judge(0) == PACKET_UNKNOWN, "no parcel in a parcel");

    start_message("coopDis"), put_text("The host's game: over %s%n; quit\n");
    CHECK(judge(0) == PACKET_GOOD && !strcmp((char *)made.data + 12, "The host's game: over  s n  quit "), "the reason of an end is cleaned, not lost");
    made.size = 3; CHECK(judge(0) == PACKET_UNKNOWN, "3 bytes");

    // Cut at every length, and one byte changed at every place: never a read behind the end (that would crash here), and what passes as a
    // launch is whole.
    int early = 0;
    for (int kind = 0; kind < 4; kind++) for (int parcel = 0; parcel < 2; parcel++) {
        static uint8_t whole_one[2048];
        if (kind == 0) make_launch("sp_dubai", "a b", 2, 0, 1, 1);
        if (kind == 1) make_accept("sp_dubai", "a b", 2, "Name");
        if (kind == 2) make_heartbeat("sp_dubai", "a b", 1, 1);
        if (kind == 3) start_message("coopConnect"), put_long(4911), put_zeros(8), put_text("Name"), put_long(5);
        if (parcel) in_a_parcel();
        const int size = made.size;
        memcpy(whole_one, made.data, sizeof(whole_one));
        for (int n = parcel ? 9 : 4 + 12; n < size; n++) { made.size = n; early += judge(kind == 3) == PACKET_GOOD; memcpy(made.data, whole_one, sizeof(whole_one)); }
        for (int n = 4; n < size; n++) for (int v = 0; v < 256; v += 5) { made.size = size; made.data[n] = (uint8_t)v; judge(kind == 3); memcpy(made.data, whole_one, sizeof(whole_one)); }
    }
    CHECK(!early, "none of them passes when its end is missing");
    static const char *const names[] = { "coopLaunch", "coopAccept", "coopConnect", "coopAcceptAck", "hb", "RM", "stats", "coopDis", "coopRestart" };
    for (int i = 0; i < 300000; i++) { start_message(names[i % 9]); for (int n = rand() % 200; n > 0; n--) put_byte(rand() % 3 ? rand() % 4 : rand()); judge(rand() & 1); }
    CHECK(copy[0]->place(0) == 0 && copy[0]->place(127) == 127 && copy[1]->place(128) == 0 && copy[1]->place(255) == 127 && copy[1]->place(-1) == 127, "the place of a player's command stays in its list of 128");
    for (int player = 0; player < 2; player++) {
        CHECK(copy[player]->texts(player, 5, 5) == 0 && copy[player]->texts(player, 5, 4) == 0 && copy[player]->texts(player, 5, 8) == 3 && copy[player]->texts(player, 0, 128) == 128, "a player's texts run");
        CHECK(copy[player]->texts(player, 5, 134) == 128 && copy[player]->texts(player, 0, INT32_MAX) == 128 && copy[player]->texts(player, INT32_MIN, INT32_MAX) == 128 && !copy[player]->texts(player, 5, INT32_MIN), "never more than the list holds");
    }
    CHECK(copy[1]->blocks("32214145") == 8 && copy[1]->blocks("415") == 3 && copy[0]->blocks("5") == 1, "the blocks of a frame");
    CHECK(copy[1]->blocks("1") == 0 && copy[1]->blocks("25") == 0 && copy[1]->blocks("51") == 1 && copy[0]->blocks("02") == 1, "no commands of nobody");
}

static void test_bad_partner(void)
{
    uint8_t data[1300];
    Address from = {0};
    printf("a partner who means harm\n");
    start_both("192.168.1.10");
    until("joined", 20000);
    const uint32_t token = copy[0]->token();
    make_accept("london", "", 2, "Soap MacTavish"), copy[0]->send(made.data, made.size);
    start_message("coopConnect"), put_long(4911), put_zeros(8), put_text("Soap 2"), put_long(5), copy[1]->send(made.data, made.size);
    start_message("MP"), copy[0]->send(made.data, made.size), copy[1]->send(made.data, made.size);
    start_message("openport 1 2"), copy[0]->send(made.data, made.size);
    start_message("coopLoaded"), copy[0]->send(made.data, made.size), copy[1]->send(made.data, made.size);
    wait_ms(60);
    CHECK(copy[1]->get(data, 1300, &from) > 100 && copy[1]->get(data, 1300, &from) == 15 && !copy[1]->get(data, 1300, &from) && copy[1]->tally('u') == 2, "what the mod does not need never reaches the joiner's game");
    CHECK(copy[0]->get(data, 1300, &from) > 20 && copy[0]->get(data, 1300, &from) == 15 && !copy[0]->get(data, 1300, &from) && copy[0]->tally('u') == 1, "nor the host's");
    wait_ms(60);
    CHECK(!strcmp(world[1].partner, "Soap MacTavish") && !strcmp(world[0].partner, "Soap 2"), "menus can show the partner's name");
    CHECK(copy[0]->token() == token && copy[1]->token() == token, "and the link stays");

    make_launch("london;quit", "", 2, 0, 1, 1), copy[0]->send(made.data, made.size);
    start_message("coopLoaded"), copy[0]->send(made.data, made.size);
    wait_ms(60);
    CHECK(!copy[1]->get(data, 1300, &from), "the host sends a command as the map: the game gets neither this nor what follows");
    wait_ms(100);
    CHECK(!copy[0]->token() && !copy[1]->token(), "the session is over on both");
    world[0].coop_active = world[1].coop_active = 0, world[1].party_active = 0; // both in the menu
    wait_ms(4000);
    CHECK(strstr(world[1].said, "something that the game never sends (coopLaunch)") && world[1].boxes == 1, "and the player is told");
    world[0].coop_active = 1;
    const unsigned before = sent_count[1];
    wait_ms(60000);
    CHECK(sent_count[1] == before && !copy[1]->token(), "he does not call this host again by himself");

    start_both("192.168.1.10");
    until("joined", 20000);
    start_message("coopAcceptAck"), put_zeros(20), copy[1]->send(made.data, made.size);
    wait_ms(60);
    CHECK(!copy[0]->get(data, 1300, &from), "the joiner sends half a message");
    wait_ms(20000);
    CHECK(!copy[0]->token() && strstr(world[0].said, "coopAcceptAck") != NULL, "the host ends it as well");
    world[0].coop_active = world[0].coop_host = world[0].party_active = world[0].party_host = 1, world[0].session[0xA0] = 0; // his lobby is open again
    lobby_after_a_break();
    const unsigned asked = to_host;
    copy[1]->run("cw3_join");
    wait_ms(20000);
    CHECK(to_host > asked + 3 && !copy[0]->token(), "and does not let him in again, however often he calls");
    copy[0]->stay_out();
    CHECK(until("joined", 20000) >= 0, "(only after the host has left and opened a new lobby)");
}

// ---- packets made by hand, as a stranger could

#pragma pack(push, 1)
typedef struct { uint32_t magic; uint8_t version, type; uint16_t size; uint32_t token, count; uint8_t body[1300]; } Raw;
#pragma pack(pop)
enum { HELLO = 1, CHALLENGE, JOIN, WELCOME, WAIT, DATA, PING, BYE, SIDE, PATH_ASK, PATH_ANSWER, SEEK, HERE, KNOCK = 44, NOTICE = 100 };

static int raw(Raw *r, int type, int body, uint32_t token, uint32_t count)
{
    memset(r, 0, sizeof(*r));
    r->magic = 0x4C335743u, r->version = 3, r->type = (uint8_t)type, r->size = (uint16_t)body, r->token = token, r->count = count;
    for (int i = 0; i < body; i++) r->body[i] = (uint8_t)rand();
    return 16 + body;
}

static void test_join(void)
{
    printf("joining\n");
    start_both("192.168.1.10");
    const int took = until("joined", 20000);
    CHECK(took >= 0 && took < 6000, "both are in the lobby within seconds");
    CHECK(copy[0]->token() && copy[0]->token() == copy[1]->token(), "one link, the same on both");
    CHECK(world[0].resets == 1 && world[1].resets == 1, "the game's old messages are forgotten once");
    play(20000);
    CHECK(traffic[0].came == traffic[0].sent && traffic[1].came == traffic[1].sent && traffic[0].sent > 1000 && !traffic[0].wrong && !traffic[1].wrong && !traffic[0].order, "a good line: everything comes, once and in order");
    CHECK(strstr(status(0, "lan_line"), "lost on the way here 0.0%"), "and nothing counts as lost");
    uint8_t big[1300] = {0};
    CHECK(!copy[0]->send(big, 1261) && !copy[0]->send(big, 0) && copy[0]->tally('l') == 2, "a packet that is too long or empty is refused");
    CHECK(copy[0]->send(big, 1260), "the longest one goes out");
    wait_ms(30);
    Address from = {0};
    CHECK(copy[1]->get(big, 1300, &from) == 1260, "and arrives whole");
    copy[0]->send(big, 200); copy[0]->send(big, 100); wait_ms(30);
    CHECK(copy[1]->get(big, 200, &from) == 100, "what does not fit into the game's room is left out, not cut");
    CHECK(lan_send_side_0("hello", 5) && !lan_send_side_0(big, 1001) && !lan_send_side_1(big, 0), "small messages of the watcher: sizes");
    wait_ms(60);
    CHECK(copy[1]->side("hello", 5), "and they arrive");
}

static void test_bad_line(void)
{
    static const struct { const char *name; int delay, jitter, loss, twice, swap; } lines[] = { {"5% lost", 20, 5, 5, 0, 0}, {"60 ms away, 10% lost, doubled, swapped", 60, 30, 10, 5, 5}, {"200 ms away, 25% lost", 200, 80, 25, 2, 2} };
    for (int i = 0; i < ARRAYSIZE(lines); i++) {
        printf("bad line: %s\n", lines[i].name);
        start_both("192.168.1.10");
        net.delay = lines[i].delay, net.jitter = lines[i].jitter, net.loss = lines[i].loss, net.twice = lines[i].twice, net.swap = lines[i].swap;
        CHECK(until("joined", 40000) >= 0, "both get in");
        const uint32_t token = copy[0]->token();
        const unsigned late = copy[0]->tally('m');
        play(60000);
        CHECK(!traffic[0].wrong && !traffic[1].wrong, "nothing comes twice or damaged");
        for (int s = 0; s < 2; s++) CHECK(traffic[s].came * 100.0 / traffic[s].sent > 100 - lines[i].loss - 4, "no more is lost than the line loses");
        CHECK(copy[0]->token() == token && copy[1]->token() == token, "the link holds");
        const double said = atof(strstr(status(0, "lan_line"), "way here") ? strstr(status(0, "lan_line"), "way here") + 9 : "-1");
        CHECK(said > lines[i].loss - 4 && said < lines[i].loss + 4, "the loss it shows is right");
        CHECK(copy[0]->tally('m') >= late, "the count of missing packets is sane");
        CHECK(copy[0]->tally('m') < 60000, "and did not run below zero");
    }
}

static void refuse(const char *version, uint64_t dll, uint32_t other_build, const char *files, const char *word)
{
    start_both("192.168.1.10");
    world[1].other_dll = dll;
    copy[1]->begin(version, build + other_build);
    world[1].files = files;
    wait_ms(8000);
    CHECK(!copy[0]->token() && !copy[1]->token(), "no link");
    CHECK(strstr(world[0].said, word) && strstr(world[1].said, word), "both players are told why");
    CHECK(world[0].boxes == 1 && world[1].boxes == 1, "once");
    const unsigned before = sent_count[1];
    wait_ms(30000);
    CHECK(sent_count[1] - before <= 11, "and he only asks again every 3 seconds");
    CHECK(world[0].boxes == 1 && world[1].boxes == 1, "without a new message each time");
}

static void test_refusals(void)
{
    char path[MAX_PATH] = "";
    uint8_t *program = malloc(0x1000000), sum[32] = {0};
    FILE *f = _fsopen(GetModuleFileNameA(NULL, path, sizeof(path)) ? path : "", "rb", _SH_DENYNO);
    const size_t n = f && program ? fread(program, 1, 0x1000000, f) : 0;
    BCryptHash(BCRYPT_SHA256_ALG_HANDLE, NULL, 0, program, (ULONG)n, sum, sizeof(sum));
    CHECK(n > 10000 && copy[0]->dll() && !memcmp(sum, (uint64_t[]){copy[0]->dll()}, 8), "a copy knows its own file: the first 8 bytes of its SHA-256");
    if (f) fclose(f);
    free(program);
    printf("two PCs that do not fit\n");
    clock_ms += 100000; refuse("0.3.9", 0, 0, "script a, script b", "version 0.3.9");
    clock_ms += 100000; refuse("0.4.0", 5, 0, "script a, script b", "version 0.4.0"); // (his DLL is another one as well: the version says more)
    clock_ms += 100000; refuse(CW3_VERSION, 5, 0, "script a, script b", "another build of it. Install the mod from the same download on both PCs");
    clock_ms += 100000; refuse(CW3_VERSION, 0, 1, "script a, script b", "another build of Modern Warfare 3");
    clock_ms += 100000; refuse(CW3_VERSION, 0, 0, "script a", "different mission scripts");
    world[1].files = "script a, script b"; // he installs the right ones
    CHECK(until("joined", 20000) >= 0, "after the repair he gets in without a new start");

    printf("a version of the mod with another kind of packets\n");
    start_both("192.168.1.10");
    Raw r;
    int size = raw(&r, HELLO, 60, 0, 0);
    r.version = 4;
    hand_over(0, &r, size, &stranger);
    CHECK(to_stranger.count == 1 && to_stranger.last_size == 16, "he gets a bare header back");
    silent[0] = 1;
    wait_ms(1000);
    size = raw(&r, WAIT, 0, 0, 0);
    r.version = 2;
    hand_over(1, &r, size, &at[0]);
    wait_ms(6000);
    CHECK(strstr(world[1].said, "another version"), "and we say what is wrong when such an answer comes");
}

static void test_waiting(void)
{
    printf("the lobby is not open yet\n");
    start_both("192.168.1.10");
    world[0].coop_active = 0;
    wait_ms(10000);
    CHECK(!copy[0]->token() && !copy[1]->token() && strstr(status(1, "lan_detail"), "no open lobby"), "he waits, and says so");
    world[0].coop_active = 1;
    const int took = until("joined", 10000);
    CHECK(took >= 0 && took < 3000, "and is in soon after it opens");

    printf("a second player calls while one is in\n");
    // He has asked before the first one was in, so he has a right cookie and the right version.
    Raw r, answer;
    int size = raw(&r, HELLO, KNOCK, 0, 0);
    start_both("192.168.1.10");
    silent[1] = 1;
    wait_ms(1000);
    hand_over(0, &r, size, &stranger);
    memcpy(&answer, to_stranger.last, sizeof(answer));
    CHECK(to_stranger.count == 1 && answer.type == CHALLENGE, "(as long as nobody is in, everybody gets an answer)");
    silent[1] = 0;
    CHECK(until("joined", 20000) >= 0, "(then the first one comes in)");
    const uint32_t token = copy[0]->token();
    to_stranger.count = 0;
    r.type = JOIN;
    memcpy(r.body, answer.body, KNOCK);
    hand_over(0, &r, size, &stranger);
    r.type = HELLO;
    hand_over(0, &r, size, &stranger);
    r.version = 9;
    hand_over(0, &r, size, &stranger);
    size = raw(&r, SEEK, NOTICE, 0, 0);
    hand_over(0, &r, size, &stranger);
    CHECK(!to_stranger.count && copy[0]->token() == token, "he gets no answer at all and the first one stays");
}

// Once somebody was in, the game is his until the host leaves or is started again.
static void test_first_partner(void)
{
    printf("the first partner\n");
    Raw r;
    start_both("192.168.1.10");
    until("joined", 20000);
    const uint32_t token = copy[0]->token();
    net.cut[0] = net.cut[1] = 1; wait_ms(14000);
    CHECK(!copy[0]->token() && !copy[1]->token(), "(the line is gone)");
    lobby_after_a_break();
    to_stranger.count = 0;
    static const int types[] = { HELLO, JOIN, SEEK, PING, BYE };
    for (int i = 0; i < 50; i++) { const int size = raw(&r, types[i % 5], i % 5 == 2 ? NOTICE : KNOCK, i % 2 ? 0 : (uint32_t)rand(), 1); hand_over(0, &r, size, &stranger); }
    wait_ms(100);
    CHECK(!to_stranger.count, "while he is away nobody else gets an answer");
    int size = raw(&r, HELLO, KNOCK, token, 1);
    hand_over(0, &r, size, &stranger);
    CHECK(to_stranger.count == 1, "only with the number of the last link: he may have a new address");
    net.cut[0] = net.cut[1] = 0;
    at[1] = address("192.168.1.99", 50123); // and he does
    wait_ms(1000);
    copy[1]->run("cw3_join");
    CHECK(until("joined", 30000) >= 0 && copy[0]->token() && copy[0]->token() != token, "he comes back, although his address is another one now");

    copy[1]->leave();
    silent[1] = 1;
    wait_ms(1000);
    to_stranger.count = 0;
    size = raw(&r, HELLO, KNOCK, 0, 0);
    hand_over(0, &r, size, &stranger);
    CHECK(!to_stranger.count, "also after he has left");
    copy[0]->stay_out(); // cw3_leave
    hand_over(0, &r, size, &stranger);
    CHECK(to_stranger.count == 1, "when the host leaves too, somebody else may come");
    clock_ms += 2000, to_stranger.count = 0;
    for (int i = 0; i < 200; i++) hand_over(0, &r, size, &stranger);
    CHECK(to_stranger.count > 0 && to_stranger.count <= 20, "and gets at most 20 answers a second");
    r.version = 9, clock_ms += 2000, to_stranger.count = 0;
    for (int i = 0; i < 200; i++) hand_over(0, &r, size, &stranger);
    CHECK(to_stranger.count > 0 && to_stranger.count <= 20, "with another version of the mod as well");
}

static int answers_a_stranger(void)
{
    Raw r;
    const int size = raw(&r, HELLO, KNOCK, 0, 0);
    to_stranger.count = 0;
    hand_over(0, &r, size, &stranger);
    return to_stranger.count;
}

// cw3_leave while the partner is there: his copy stays connected and is in the next lobby again. When he goes, somebody else may come.
static void test_leave(void)
{
    printf("the host leaves\n");
    world[1].automatic = 1; // as the launcher starts it
    for (int round = 0; round < 3; round++) {
        const int mission = round == 1;
        start_both("192.168.1.10");
        until("joined", 20000);
        const uint32_t token = copy[0]->token();
        if (mission) world[0].party_active = world[1].party_active = 0, world[0].client_state = world[1].client_state = 9, wait_ms(1000);
        for (int again = 0; again < 2; again++) {
            copy[0]->stay_out(); // the game needs some frames until the session is over
            wait_ms(60);
            world[0].coop_active = world[0].party_active = 0, world[0].client_state = 0;
            lobby_after_a_break(), world[1].client_state = 0;
            wait_ms(5000);
            if (again) break;
            CHECK(!answers_a_stranger() && copy[0]->token() == token && !world[1].ended, "the old partner's game is still there: the link stays");
            world[0].coop_active = world[0].coop_host = world[0].party_active = world[0].party_host = 1; // the lobby for the next mission
            CHECK(until("joined", 20000) >= 0 && copy[0]->token() == token, "and he is back without a new link");
            if (round == 2) break;
        }
        copy[1]->leave();
        silent[1] = 1;
        wait_ms(100);
        CHECK(answers_a_stranger() == (round < 2), round < 2 ? "he ends his game: now somebody else may come" : "but not when the host has opened a lobby for him again");
    }
    world[1].automatic = 0;
}

// One of the copies says that the two cannot go on: launch.c and scripts.c do that.
static void test_end(void)
{
    for (int i = 0; i < 3; i++) {
        const int who = i > 0;
        printf("the %s ends the session\n", i == 2 ? "joiner, who has found the host by himself," : who ? "joiner" : "host");
        world[1].automatic = i; // (with auto = 1 he comes back by himself after every other end)
        start_both(i == 2 ? "" : "192.168.1.10");
        until("joined", 20000);
        world[0].party_active = world[1].party_active = 0, world[0].client_state = world[1].client_state = 9; // in a mission
        wait_ms(1000);
        copy[who]->end("This does not fit: reason.");
        wait_ms(100);
        CHECK(!copy[0]->token() && !copy[1]->token() && world[!who].ended, "both links end at once, and the other one's mission");
        for (int s = 0; s < 2; s++) world[s].coop_active = 0, world[s].client_state = 0; // both in the menu
        lobby_after_a_break();
        wait_ms(4000);
        CHECK(strstr(world[who].said, "reason") && strstr(world[!who].said, "could not go on at the other PC"), "both players are told");
        CHECK(world[0].boxes == 1 && world[1].boxes == 1, "once");
        world[0].coop_active = world[0].coop_host = world[0].party_active = world[0].party_host = 1;
        const unsigned before = sent_count[1];
        wait_ms(60000);
        if (who) CHECK(sent_count[1] == before && !copy[1]->token(), "and he does not call again by himself");
    }
    world[1].automatic = 0;
    for (int who = 0; who < 2; who++) { // he says no to the launch, and the other one begins to load a moment later
        start_both("192.168.1.10");
        until("joined", 20000);
        copy[who]->end("This does not fit: reason.");
        wait_ms(60);
        CHECK(!copy[!who]->token() && !world[!who].ended, "(the link ends in the lobby)");
        world[!who].party_active = 0, world[!who].client_state = 3;
        wait_ms(1500);
        CHECK(world[!who].ended, "the one who begins alone does not wait for minutes");
        world[!who].client_state = 0;
        wait_ms(4000);
        CHECK(strstr(world[!who].said, "could not go on at the other PC"), "and is told why");
    }
}

static void test_one_account(void)
{
    printf("two copies with one account\n");
    static const struct { const char *host, *joiner, *peer, *host_ip, *joiner_ip; int joined; } tries[] = {
        {NULL, "1", "127.0.0.1:28960", "127.0.0.1", "127.0.0.1", 1}, {"1", NULL, "127.0.0.1", "127.0.0.1", "127.0.0.1", 1},
        {"1", NULL, "192.168.1.10", "192.168.1.10", "192.168.1.20", 0} }; // the host has another ID: nobody from another PC gets in
    for (int i = 0; i < ARRAYSIZE(tries); i++) {
        start_both(tries[i].peer);
        at[0] = address(tries[i].host_ip, 28960), at[1] = address(tries[i].joiner_ip, 28970);
        world[0].player_id = tries[i].host, world[1].player_id = tries[i].joiner;
        copy[0]->begin(CW3_VERSION, build), copy[1]->begin(CW3_VERSION, build);
        const int took = until("joined", 20000);
        CHECK((took >= 0) == tries[i].joined && (copy[0]->token() != 0) == tries[i].joined, tries[i].joined ? "on one PC they play" : "between two PCs they do not");
    }
    start_both("127.0.0.1");
    world[1].player_id = "1";
    copy[1]->begin(CW3_VERSION, build);
    wait_ms(1000);
    const unsigned before = to_host;
    copy[1]->run("cw3_join 192.168.1.10"); // typed later
    wait_ms(10000);
    CHECK(!copy[1]->token() && !copy[0]->token() && to_host == before, "nor when the joiner types another address later");
}

static void test_strangers(void)
{
    printf("strangers\n");
    start_both("192.168.1.10");
    Raw r, sent;
    int size = raw(&r, HELLO, KNOCK, 0, 0), worst = 0;
    silent[1] = 1;
    wait_ms(1000);
    for (int type = 0; type < 256; type++) for (int k = 0; k < 3; k++) { // nobody can use us to flood others
        static const int bodies[] = { 0, KNOCK, NOTICE };
        size = raw(&r, type, bodies[k], 0, 1);
        const int before = to_stranger.bytes;
        hand_over(0, &r, size, &stranger);
        worst = max(worst, to_stranger.bytes - before - size);
        r.version = (uint8_t)rand();
        const int again = to_stranger.bytes;
        hand_over(0, &r, size, &stranger);
        worst = max(worst, to_stranger.bytes - again - size);
    }
    CHECK(worst <= 0, "no answer is longer than its question");
    CHECK(!copy[0]->token(), "and none of that opens a link");
    wait_ms(61000); // the versions from above are told
    link_lines = 0;
    for (int i = 0; i < 30; i++) {
        size = raw(&r, HELLO, KNOCK, 0, 1), r.version = (uint8_t)(100 + i);
        hand_over(0, &r, size, &stranger);
        wait_ms(4000);
    }
    CHECK(link_lines >= 1 && link_lines <= 3, "calls with other link versions do not fill the log");

    clock_ms += 2000;
    const Address far_away = address("203.0.113.9", 4444), near_by = stranger;
    stranger = far_away;
    to_stranger.count = 0;
    size = raw(&r, SEEK, NOTICE, 0, 0);
    hand_over(0, &r, size, &stranger);
    CHECK(!to_stranger.count, "from the internet nobody learns that we host");
    stranger = near_by;
    for (int i = 0; i < 200; i++) hand_over(0, &r, size, &stranger);
    CHECK(to_stranger.count > 0 && to_stranger.count <= 20, "at home at most 20 answers a second");

    size = raw(&r, HELLO, KNOCK, 0, 0);
    hand_over(0, &r, size, &stranger);
    memcpy(&sent, to_stranger.last, sizeof(sent));
    r = sent, r.type = JOIN;
    const Address other = address("192.168.1.67", 4444);
    hand_over(0, &r, size, &other);
    CHECK(!copy[0]->token(), "a cookie is only good for the address it was sent to");
    r.body[8] ^= 1;
    hand_over(0, &r, size, &stranger);
    CHECK(!copy[0]->token(), "a wrong cookie opens nothing");
    r.body[8] ^= 1;
    hand_over(0, &r, size, &stranger);
    CHECK(copy[0]->token(), "(the right one would)");

    start_both("192.168.1.10");
    until("joined", 20000);
    const uint32_t token = copy[0]->token();
    uint8_t data[1300];
    Address from = {0};
    for (int s = 0; s < 2; s++) for (int type = DATA; type <= PATH_ANSWER; type++) { // he even fakes the sender's address
        size = raw(&r, type, type == PING ? 20 : 8, token ^ 1, 5000);
        hand_over(s, &r, size, &at[!s]);
        r.token = 0;
        hand_over(s, &r, size, &at[!s]);
    }
    CHECK(copy[0]->token() == token && copy[1]->token() == token && !copy[0]->get(data, 1300, &from) && !copy[1]->get(data, 1300, &from), "without the token nobody can say anything or end the game");
    size = raw(&r, WELCOME, 69, 1234, 0);
    hand_over(1, &r, size, &at[0]);
    CHECK(copy[1]->token() == token, "a false welcome changes nothing");
}

static void mission(void) // both leave the lobby
{
    world[0].party_active = world[1].party_active = 0, world[0].client_state = world[1].client_state = 9;
    wait_ms(1000);
}

static void test_silence(void) // how long nothing has come from the partner: sync.c writes it into the log and onto the screen
{
    printf("silence\n");
    int longest = 5;
    start_both("192.168.1.10");
    CHECK(lan_silence_0(&longest) == -1 && longest == -1 && lan_silence_1(NULL) == -1, "no link, no number");
    until("joined", 20000);
    mission();
    lan_silence_1(&longest);
    wait_ms(3000);
    CHECK(lan_silence_1(NULL) >= 0 && lan_silence_1(NULL) <= 520, "a good line: he is heard twice a second, also when the game sends nothing");
    CHECK(lan_silence_1(&longest) <= 520 && longest >= 400 && longest <= 520, "and never longer than that");
    net.cut[0] = 1; wait_ms(7000);
    CHECK(lan_silence_1(NULL) >= 6500 && lan_silence_1(NULL) <= 7600 && lan_silence_0(NULL) <= 520, "nothing comes from the host for 7 seconds: the joiner knows how long");
    net.cut[0] = 0; wait_ms(1000);
    const int now = lan_silence_1(&longest);
    CHECK(now >= 0 && now <= 520 && longest >= 6900 && longest <= 7600, "afterwards it is still known how long it was");
    wait_ms(1000);
    CHECK(lan_silence_1(&longest) <= 520 && longest <= 520, "but told only once");
    net.cut[0] = 1; wait_ms(3000);
    CHECK(lan_silence_1(&longest) >= 2500 && longest >= 2500, "one that is not over counts too");
    net.cut[0] = 0;
}

static void test_breaks(void)
{
    printf("breaks\n");
    start_both("192.168.1.10");
    until("joined", 20000);
    const uint32_t token = copy[0]->token();
    net.cut[0] = net.cut[1] = 1; wait_ms(8000); net.cut[0] = net.cut[1] = 0; wait_ms(1000);
    CHECK(copy[0]->token() == token && copy[1]->token() == token, "8 seconds without a line are survived");
    play(5000);
    CHECK(traffic[0].came == traffic[0].sent && traffic[1].came == traffic[1].sent, "and it goes on as before");

    net.cut[0] = net.cut[1] = 1; wait_ms(11000);
    CHECK(copy[0]->token() == token && copy[1]->token() == token, "in the lobby 11 seconds are survived");
    wait_ms(2000);
    CHECK(!copy[0]->token() && !copy[1]->token() && !strcmp(link_end[0], "no answer for 12 s") && !strcmp(link_end[1], link_end[0]), "after 12 it is over there, as for the game itself");

    start_both("192.168.1.10");
    until("joined", 20000);
    mission();
    for (int s = 0; s < 2; s++) world[s].coop_active = 0, world[s].client_state = 0; // the mission is over, both are in the menu
    wait_ms(1000);
    link_end[0][0] = link_end[1][0] = 0;
    net.cut[0] = net.cut[1] = 1; wait_ms(11000);
    const int still = !*link_end[0] && !*link_end[1];
    wait_ms(2000);
    CHECK(still && !strcmp(link_end[0], "no answer for 12 s") && !strcmp(link_end[1], link_end[0]), "and the same in the menu, when nobody plays any more");
    net.cut[0] = net.cut[1] = 0;

    start_both("192.168.1.10");
    until("joined", 20000);
    mission();
    const uint32_t second = copy[0]->token();
    net.cut[0] = net.cut[1] = 1; wait_ms(25000); net.cut[0] = net.cut[1] = 0; wait_ms(1000);
    CHECK(second && copy[0]->token() == second && copy[1]->token() == second && !world[0].ended && !world[1].ended, "in a mission 25 seconds are survived");
    play(5000);
    CHECK(traffic[0].came == traffic[0].sent && traffic[1].came == traffic[1].sent && traffic[0].sent > 300 && traffic[1].sent > 300, "and that goes on too");
    net.cut[0] = net.cut[1] = 1; wait_ms(29000);
    CHECK(copy[0]->token() == second && copy[1]->token() == second && !world[0].ended && !world[1].ended, "29 as well");
    wait_ms(2000);
    CHECK(!copy[0]->token() && !copy[1]->token() && !strcmp(link_end[0], "no answer for 30 s") && !strcmp(link_end[1], link_end[0]), "after 30 seconds it is over");
    CHECK(world[0].ended && world[1].ended, "and the mission ends on both PCs");
    net.cut[0] = net.cut[1] = 0;

    start_both("192.168.1.10");
    until("joined", 20000);
    mission();
    net.cut[1] = 1; wait_ms(32000);
    CHECK(!copy[0]->token() && !copy[1]->token(), "only one direction is dead: over on both, not on one");

    start_both("192.168.1.10");
    until("joined", 20000);
    world[0].party_active = world[1].party_active = 0;
    wait_ms(200);
    copy[1]->leave();
    silent[1] = 1;
    wait_ms(200);
    CHECK(!copy[0]->token() && world[0].ended, "when he leaves the host knows at once");
    world[0].coop_active = 0, world[0].client_state = 0; // back in the menu
    wait_ms(4000);
    CHECK(strstr(world[0].said, "has left the game"), "and is told so");
}

static void test_restart(void)
{
    printf("one of the programs is started again\n");
    start_both("192.168.1.10");
    until("joined", 20000);
    uint32_t token = copy[0]->token();
    uint8_t data[1300] = {0};
    Address from = {0};
    for (int i = 0; i < 5; i++) copy[1]->send(data, 50);
    wait_ms(30);
    copy[1]->begin(CW3_VERSION, build); // crashed: no goodbye, the same port
    world[0].session[0xA0] = 0;
    CHECK(until("joined", 20000) >= 0 && copy[0]->token() != token && copy[0]->token() == copy[1]->token(), "the joiner: a new link, without waiting for the old one to die");
    CHECK(!copy[0]->get(data, 1300, &from), "nothing from the old link is left in the new one");

    token = copy[0]->token();
    copy[0]->begin(CW3_VERSION, build); // new secrets, no memory of him
    wait_ms(13000);
    lobby_after_a_break();
    copy[1]->run("cw3_join");
    CHECK(until("joined", 30000) >= 0 && copy[0]->token() != token && copy[0]->token() == copy[1]->token(), "the host: he gets in again, although his old cookie is worth nothing");
}

static void test_new_address(void)
{
    printf("a router gives him a new address in the middle of the game\n");
    start_both("192.168.1.10");
    until("joined", 20000);
    const uint32_t token = copy[0]->token();
    at[1] = address("192.168.1.99", 50123);
    wait_ms(2000);
    play(10000);
    CHECK(copy[0]->token() == token && traffic[0].came == traffic[0].sent && traffic[1].came == traffic[1].sent, "the link goes on, both ways");
    uint8_t data[1300] = {0};
    Address from = {0};
    copy[1]->send(data, 50); wait_ms(30);
    const Address before = address("192.168.1.20", 28970);
    CHECK(copy[0]->get(data, 1300, &from) == 50 && same(&from, &before), "the game itself does not notice");

    // A stranger who can read the line sends a copy of a packet from his own address. He cannot answer our question.
    Raw r;
    int size = raw(&r, PING, 20, token, 1000000);
    memset(r.body, 0, 20);
    to_stranger.count = 0;
    hand_over(0, &r, size, &stranger);
    CHECK(to_stranger.count == 1 && to_stranger.last[5] == PATH_ASK, "a packet from somewhere else: we ask");
    size = raw(&r, PATH_ANSWER, 8, token, 1000001);
    hand_over(0, &r, size, &stranger);
    to_stranger.count = 0;
    copy[0]->send(data, 50); wait_ms(1000);
    CHECK(!to_stranger.count, "a wrong answer gets him nothing of ours");
}

static void test_numbers(void)
{
    printf("counting and full queues\n");
    start_both("192.168.1.10");
    until("joined", 20000);
    static const uint32_t steps[] = { 0x60000000, 0xC0000000, 0xFFFFFF00 }; // as after months: less than half of all numbers at once
    for (int i = 0; i < ARRAYSIZE(steps); i++) { copy[0]->count_from(steps[i]); copy[0]->send("....", 4); wait_ms(15); }
    uint8_t data[1300];
    Address from = {0};
    while (copy[1]->get(data, 1300, &from)) {}
    play(10000);
    CHECK(traffic[0].came == traffic[0].sent && !traffic[0].wrong, "the number of a packet may run over its end");

    memset(data, 7, sizeof(data));
    for (int i = 0; i < 700; i++) { copy[0]->send(data, 100); if (i % 20 == 0) wait_ms(5); } // the other game loads a level and does not read
    wait_ms(50);
    CHECK(copy[1]->waiting() == 512 && copy[1]->tally('n') == 188, "512 packets wait, the rest is dropped and counted");
    int came = 0;
    while (copy[1]->get(data, 1300, &from)) came++;
    CHECK(came == 512, "and all that waited can be read");
    play(3000);
    CHECK(traffic[0].came == traffic[0].sent, "then it goes on");
}

static void test_search(void)
{
    printf("looking for a game at home\n");
    start_both("");
    const int took = until("joined", 20000);
    CHECK(took >= 0 && took < 12000, "one host answers: he goes in by himself");
    start_both("search");
    net.delay = 20;
    wait_ms(1000);
    Raw r;
    int found_second = 0;
    // A second host. The joiner's question has gone to everybody, so we take its number from the first host's answer.
    for (int t = 0; t < 4000 && !found_second; t += 5) {
        for (int i = 0; i < ON_THE_WAY; i++) if (air[i].size && air[i].bytes[5] == HERE) {
            memcpy(&r, air[i].bytes, (size_t)air[i].size);
            r.body[8] ^= 0xFF; // another id
            memcpy(r.body + 44, "Bad\x15 ^2Host;quit\n\"", 19);
            put_in_air(&r, 16 + NOTICE, 1, &stranger, clock_ms + 5);
            found_second = 1;
            break;
        }
        wait_ms(5);
    }
    CHECK(found_second, "(the second host answers)");
    wait_ms(600);
    CHECK(strstr(status(1, "lan_games"), "Bad 2Hostquit - "), "names from the network are cleaned");
    CHECK(strstr(status(1, "lan_games"), "A 1very odd name - sp_ny_manhattan"), "so is our own");
    wait_ms(6000);
    CHECK(!strstr(status(1, "lan_games"), "Bad"), "a host that is silent for 4 seconds is taken off the list");

    start_both("search");
    world[0].files = "script z";
    wait_ms(12000);
    CHECK(strstr(world[1].said, "different mission scripts") && !copy[1]->token(), "the only host does not fit: he is told why");
}

static void test_address(void)
{
    printf("addresses that a player types\n");
    static const char *const good[] = { "192.168.1.20", "192.168.1.20:28961", "10.0.0.1:1", "25.1.2.3:65535" };
    static const char *const bad[] = { "", ":28960", "192.168.1", "192.168.1.256", "192.168.1.20:", "192.168.1.20:0", "192.168.1.20:65536", "192.168.1.20:28960x", "192.168.1.20 ", "localhost", "0.0.0.0", "224.0.0.1",
                                       "255.255.255.255", "::1", "1.2.3.4:-5", "99999999999999999999999999999999999999999999999999999999999999999999999999999999999999:1" };
    Address a = {0};
    int ok = 1;
    for (int i = 0; i < ARRAYSIZE(good); i++) ok &= copy[1]->parse(good[i], &a);
    CHECK(ok && ntohs(a.sin_port) == 65535, "good ones are taken");
    for (int i = 0; i < ARRAYSIZE(bad); i++) { ok = !copy[1]->parse(bad[i], &a); if (!ok) printf("    \"%s\"\n", bad[i]); CHECK(ok, "a bad one is refused"); }
}

static void test_rubbish(int rounds)
{
    printf("rubbish from the network\n");
    start_both("192.168.1.10");
    until("joined", 20000);
    const uint32_t token = copy[0]->token();
    uint8_t data[1300];
    Address from = {0};
    uint32_t count = 100000; // half of them come with the next number, else they would be put aside as old ones
    for (int i = 0; i < rounds; i++) {
        Raw r;
        const int body = rand() % 4 ? rand() % 120 : rand() % 1261;
        int size = raw(&r, rand() % 16, body, rand() % 4 ? token : (uint32_t)rand(), rand() % 2 ? ++count : (uint32_t)rand());
        if (r.type == BYE && r.token == token) r.type = DATA; // that one is allowed to end it
        if (rand() % 4 == 0) r.size = (uint16_t)rand();
        if (rand() % 8 == 0) r.version = (uint8_t)rand();
        if (rand() % 8 == 0) size = rand() % (size + 1);
        for (int s = 0; s < 2; s++) hand_over(s, &r, size, rand() % 2 ? &at[!s] : &stranger); // reading past the end crashes here
        if (i % 64 == 0) { wait_ms(5); for (int s = 0; s < 2; s++) while (copy[s]->get(data, rand() % 1300 + 1, &from)) {} }
    }
    for (int s = 0; s < 2; s++) copy[s]->count_from(count);
    wait_ms(1000);
    CHECK(copy[0]->token() == token && copy[1]->token() == token, "the link is still there");
    CHECK(!strcmp(status(0, "lan"), "joined") && !strcmp(status(1, "lan"), "joined"), "and both players too");
    for (int s = 0; s < 2; s++) while (copy[s]->get(data, 1300, &from)) {}
    play(3000);
    CHECK(traffic[0].came == traffic[0].sent && traffic[1].came == traffic[1].sent && !traffic[0].wrong && !traffic[1].wrong, "and the game goes on");
}

int main(int argc, char **argv)
{
    WSADATA wsa;
    SYSTEM_INFO si;
    DWORD old;
    unsigned seed = 12345; // --log: everything both copies say; a number: other random numbers
    for (int i = 1; i < argc; i++) if (!strcmp(argv[i], "--log")) talk = 1; else seed = (unsigned)atoi(argv[i]);
    GetSystemInfo(&si);
    uint8_t *room = VirtualAlloc(NULL, si.dwPageSize * 3, MEM_RESERVE | MEM_COMMIT, PAGE_READWRITE);
    if (!room || !VirtualProtect(room + si.dwPageSize * 2, si.dwPageSize, PAGE_NOACCESS, &old) || WSAStartup(MAKEWORD(2, 2), &wsa)) return 2;
    edge = room + si.dwPageSize * 2;
    srand(seed);
    test_address();
    test_join();
    test_bad_line();
    test_guard();
    test_bad_partner();
    test_refusals();
    test_waiting();
    test_first_partner();
    test_leave();
    test_end();
    test_one_account();
    test_strangers();
    test_silence();
    test_breaks();
    test_restart();
    test_new_address();
    test_numbers();
    test_search();
    test_rubbish(200000);
    if (told) printf("    in the log: %s\n", last_told);
    CHECK(!told, "the log has nobody's whole address and no name of a player");
    printf("lan: %d checks passed, %d failed\n", checks - failed, failed);
    return failed != 0;
}
#endif
