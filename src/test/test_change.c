// Several missions in one session, without the game: do the text commands of both players still arrive, once and in order?
//   cl /nologo /std:c17 /W4 /WX src\test\test_change.c /Fe<dir>\test_change.exe
//
// Two PCs in one program. Each has the game's three numbers for text commands and follows the game's own rules for them (addresses
// at each function); src/sync.c is compiled in and sits at the same call as in the game. Every story is told twice, with our part
// and without it: without it the session has to end just as it did on 2026-12-23, or this test is about something else.
#include <windows.h>
#include <stdint.h>
#include "../sync.c"

enum { TEXTS = 128, LINE = 64, IN_ONE_STEP = 32, DONE_MAX = 4096 };
typedef struct { int number; char text[LINE]; } Text;
typedef struct { int32_t time, server_id; int texts, joiner_number; Text text[IN_ONE_STEP]; } Bundle;
typedef struct {
    // what sync.c looks at
    Frame ring[RING];
    int32_t ring_index, server_id, time;
    uint8_t active, host, wait_client, wait_load;
    Dvar running, paused;
    // the text commands
    int newest, acknowledged; char mine[TEXTS][LINE];           // 64C6D4, 64C6D8, 64C6DC: this PC's own
    struct { int number; char text[TEXTS][LINE]; int32_t moved_at; } list[2]; // 24A3350: what has arrived from each player
    int ran[2];                                                 // 252CC50, 256CAD0: what has been run
    // the start of a level
    int said_loaded, loaded[2], stats;                          // 24AB474; 64A034, 64C6A4; 25332E9: the joiner's rank and so on have come
    Bundle bundle[RING];
    // for the test
    char done[DONE_MAX][LINE]; int done_count;
    int resets, lost_text, steps, moves; // steps of this level, and in how many of them the host could move
} Pc;

static Pc pc[2], *me = &pc[0];          // the PC whose turn it is; be() makes sync.c look at it, too
static int with_our_part = 1, checks, failed, talk;
static Bundle sent[RING]; static int sent_count; // the host's last bundles on their way
static void (*our_part)(void), (*without_it)(void);
static const Dvar *running_at = &pc[0].running, *paused_at = &pc[0].paused;
static char status_text[128];

static void be(int which)
{
    me = &pc[which];
    ring = me->ring, ring_index = &me->ring_index, server_id = &me->server_id;
    coop_active = &me->active, coop_host = &me->host;
    running_at = &me->running, paused_at = &me->paused;
}

// ---- the game's functions, as far as they touch the numbers ----

static void arm_load_wait(void) // 265DC0
{
    me->said_loaded = 0;
    me->wait_load = me->active;
    me->paused.value[0] = me->active;
    me->loaded[0] = me->loaded[1] = 0;
}

static void game_reset_sync(void) // 267740
{
    me->resets++;
    arm_load_wait();
    for (int i = 0; i < RING; i++) me->ring[i].time = me->ring[i].server_id = 0;
    me->ring_index = 0;
    me->wait_client = 0;
    memset(me->list, 0, sizeof(me->list));
}

static void game_server_starts(void) {} // 23E610: sound and pictures
static void only_reset(void) { if (me->running.value[0]) game_reset_sync(); } // our part without its entry in the joiner's list

static void add_text(const char *text) // 7FB30
{
    me->newest++;
    strcpy_s(me->mine[me->newest & 127], LINE, text);
}

static void run_text(const char *text) // 2639B0
{
    if (me->done_count < DONE_MAX) strcpy_s(me->done[me->done_count++], LINE, text);
}

static void own_packet(void) // 7BD70 and 266F90: this PC's own texts, all that were not run yet, go into its own list
{
    const int slot = !me->host;
    for (int n = me->acknowledged + 1; n <= me->newest; n++) {
        me->list[slot].number = n;
        strcpy_s(me->list[slot].text[n & 127], LINE, me->mine[n & 127]);
    }
}

static void execute(const Bundle *b) // 2688B0
{
    me->time = b->time;
    for (int i = 0; i < b->texts; i++) {
        if (me->ran[0] >= b->text[i].number) continue;
        if (b->text[i].number > me->ran[0] + 1) { me->lost_text = 1; return; } // 268A7F: EXE_LOSTRELIABLECOMMANDS
        run_text(b->text[i].text);
        me->ran[0] = b->text[i].number;
    }
    while (me->ran[1] < b->joiner_number) run_text(me->list[1].text[++me->ran[1] & 127]); // 268C00
    me->acknowledged = me->ran[!me->host];                                                // 7BD30
}

static Bundle *new_entry(int time)
{
    me->ring_index = (me->ring_index + 1) % RING;
    me->ring[me->ring_index].time = time;
    me->ring[me->ring_index].server_id = me->server_id;
    return &me->bundle[me->ring_index];
}

static void host_step(void) // 267D70, 266F90, 267970, 266E90
{
    Bundle *b = new_entry(me->time + STEP_MS);
    b->time = me->time + STEP_MS, b->server_id = me->server_id, b->texts = 0;
    const int before = me->list[0].number;
    own_packet();
    for (int n = before + 1; n <= me->list[0].number; n++) { // 26754F
        if (b->texts == IN_ONE_STEP) exit(2);
        b->text[b->texts].number = n;
        strcpy_s(b->text[b->texts++].text, LINE, me->list[0].text[n & 127]);
    }
    b->joiner_number = me->list[1].number; // 268BD4
    me->steps++;
    if (b->time >= me->list[0].moved_at) me->list[0].moved_at = b->time, me->moves++; // 266431: only what is newer than his last movement
    memmove(&sent[1], &sent[0], sizeof(sent) - sizeof(sent[0]));
    sent[0] = *b;
    if (sent_count < RING) sent_count++;
    execute(b);
}

static void joiner_hears(int bundles) // 266C80, the oldest first; the host sends the last few again and again
{
    for (int i = min(bundles, sent_count) - 1; i >= 0; i--) {
        const Frame *newest = &me->ring[me->ring_index];
        int from = newest->time && newest->server_id == me->server_id ? newest->time : 0;
        from = max(from, me->time - STEP_MS);
        if (sent[i].server_id != me->server_id || sent[i].time <= from || (sent[i].time > from + STEP_MS && from > 250)) continue;
        *new_entry(sent[i].time) = sent[i];
        if (me->wait_client || me->wait_load) me->wait_load = 0, me->paused.value[0] = 0; // 266E45
    }
}

static void joiner_step(void)
{
    own_packet();
    for (int i = 0; i < RING; i++)
        if (me->ring[i].time == me->time + STEP_MS && me->ring[i].server_id == me->server_id) { execute(&me->bundle[i]); return; }
}

static void load_wait(void) // 2662B0; the partner's coopLoaded arrives in the same moment
{
    if (!me->active || !me->wait_load) return;
    if (me->host) { me->loaded[0] = 1; return; }
    if (me->said_loaded) { pc[0].stats = 1; return; } // 269B10: from the second time on
    me->said_loaded = 1;
    be(0);
    me->loaded[1] = 1;
    be(1);
}

// 26B220. late: so many bundles of the old mission still arrive while the new level loads.
static void spawn_server(int late)
{
    me->newest = me->acknowledged = 0;               // 1388A0 > 7FE30
    memset(me->mine, 0, sizeof(me->mine));
    if (with_our_part) our_part(); else without_it(); // 26B336
    if (!me->running.value[0]) {                      // 26B354
        me->running.value[0] = 1;
        game_reset_sync();
    }
    if (!me->host) joiner_hears(late);                // 26B3E1, 26B4E6
    me->server_id = (me->server_id + 16) & 255;      // 26B4FF
    if (!(me->server_id & 0xF0)) me->server_id += 16;
    me->ran[0] = me->ran[1] = 0;                     // 2637B4
    me->stats = 0;                                   // the same
    me->steps = me->moves = 0;
    me->time = 0;
    me->paused.value[0] = 1;
}

static void restart_level(void) // 263230: the reset comes always, 26326D
{
    game_reset_sync();
    me->newest = me->acknowledged = 0;
    me->ran[0] = me->ran[1] = 0;
    me->server_id = (me->server_id & 0xF0) | ((me->server_id + 1) & 15);
    me->time = 0;
}

// ---- one session ----

static void check(int good, const char *what)
{
    checks++;
    if (good && !talk) return;
    printf("  %s %s\n", good ? "ok  " : "FAIL", what);
    failed += !good;
}

static void type(int player, const char *format, int n)
{
    char text[LINE];
    sprintf_s(text, sizeof(text), format, n);
    be(player);
    add_text(text);
}

static int session_is_over(void)
{
    return pc[0].lost_text || pc[1].lost_text;
}

static void joiner_packet_arrives(void) // 267390 on the host, only for the level he is in
{
    be(1);
    const int first = me->acknowledged + 1, last = me->newest, id = me->server_id;
    static char text[TEXTS][LINE];
    memcpy(text, me->mine, sizeof(text));
    be(0);
    if (id != me->server_id) return;
    for (int n = first; n <= last; n++) {
        me->list[1].number = n;
        strcpy_s(me->list[1].text[n & 127], LINE, text[n & 127]);
    }
}

static void play(int steps)
{
    for (int i = 0; i < steps && !session_is_over(); i++) {
        if (i % 3) joiner_packet_arrives(); // some are lost on the way
        be(0);
        host_step();
        be(1);
        if (i % 4) joiner_hears(4); // some of these too
        joiner_step();
        joiner_step();
    }
    for (int i = 0; i < 8 && !session_is_over(); i++) { be(1); joiner_hears(RING); joiner_step(); } // he catches up
}

static void begin_session(void)
{
    memset(pc, 0, sizeof(pc));
    memset(&level, 0, sizeof(level));
    sent_count = 0;
    for (int i = 0; i < 2; i++) pc[i].active = 1, pc[i].host = !i, pc[i].server_id = 0x20;
}

// Both PCs go into the next mission: from the lobby, or out of the mission that runs. Returns how the wait for each other ended.
enum { BOTH_READY = 1, JOINER_SILENT = 2, STARTED_TOO_EARLY = 4 };
static int next_mission(int hold_host, int hold_joiner, int late, int typed_in_hold)
{
    int how = BOTH_READY;
    for (int i = 0; i < 2; i++) { be(i); arm_load_wait(); } // 265A50, before "map"
    be(1);
    if (me->running.value[0]) load_wait(); // the old level still runs for one frame and says "loaded" (seen in the joiner's log)
    for (int i = 0; i < 2; i++) { be(i); spawn_server(late); }
    if (!me->wait_load) how |= STARTED_TOO_EARLY;
    for (int t = 0; t < 400; t++) { // each PC that still shows its film says nothing (briefing.c)
        if (t == 10) for (int i = 0; i < typed_in_hold; i++) type(i & 1, "typed while waiting %d", i);
        be(0);
        if (t >= hold_host) load_wait();
        be(1);
        if (t >= hold_joiner) load_wait();
        be(0);
        if (t >= hold_host && me->loaded[0] && me->loaded[1] && me->stats) { // 269E70, 269E75
            if (t < hold_joiner) how |= STARTED_TOO_EARLY;
            me->wait_load = 0;
            me->paused.value[0] = 0;
            return how;
        }
    }
    return JOINER_SILENT;
}

static void both_restart(void)
{
    for (int i = 0; i < 2; i++) { be(i); restart_level(); }
    for (int i = 1; i >= 0; i--) { be(i); load_wait(); }
    me->wait_load = 0;
}

// What ran must be the same on both PCs, and each text exactly once and in order for each player.
static int all_ran(int from[2], int host_texts, int joiner_texts, const char *prefix_host, const char *prefix_joiner)
{
    int good = 1;
    for (int i = 0; i < 2; i++) {
        int found[2] = {0, 0};
        for (int k = from[i]; k < pc[i].done_count; k++) {
            char want[2][LINE];
            sprintf_s(want[0], LINE, prefix_host, found[0]);
            sprintf_s(want[1], LINE, prefix_joiner, found[1]);
            if (!strcmp(pc[i].done[k], want[0])) found[0]++;
            else if (!strcmp(pc[i].done[k], want[1])) found[1]++;
            else { if (talk) printf("    %s: unexpected \"%s\"\n", i ? "joiner" : "host", pc[i].done[k]); good = 0; }
        }
        if (found[0] != host_texts || found[1] != joiner_texts) { if (talk) printf("    %s ran %d and %d texts\n", i ? "joiner" : "host", found[0], found[1]); good = 0; }
    }
    return good;
}

static int texts_arrive(int host_texts, int joiner_texts, int mission)
{
    int from[2] = {pc[0].done_count, pc[1].done_count};
    char h[LINE], j[LINE];
    sprintf_s(h, LINE, "host %d.%%d", mission);
    sprintf_s(j, LINE, "joiner %d.%%d", mission);
    for (int i = 0; i < max(host_texts, joiner_texts); i++) {
        if (i < host_texts) type(0, h, i);
        if (i < joiner_texts) type(1, j, i);
        play(1 + i % 3);
    }
    play(12);
    return !session_is_over() && all_ran(from, host_texts, joiner_texts, h, j);
}

// ---- the stories ----

static void what_happened(void) // the run of 2026-12-23, 22:15:32, and what the numbers do without our part
{
    char text[160];
    with_our_part = 0;
    begin_session();
    check(next_mission(0, 0, 3, 0) == BOTH_READY && texts_arrive(3, 4, 1), "without our part: the first mission is fine");
    both_restart();
    check(texts_arrive(3, 4, 2), "without our part: so is a restart");
    check(next_mission(0, 60, 3, 0) == BOTH_READY, "without our part: the change itself works, as in that run");
    const int host_before = pc[0].done_count, joiner_before = pc[1].done_count;
    play(5);
    int again = 0;
    for (int k = host_before; k < pc[0].done_count; k++) again += !strncmp(pc[0].done[k], "joiner 2.", 9);
    sprintf_s(text, sizeof(text), "without our part: the joiner's old texts run a second time (%d of 4)", again);
    check(again == 4 && pc[1].done_count - joiner_before == 4, text);
    check(pc[0].steps == 5 && pc[0].moves == 0, "without our part: the host cannot move in the new mission");
    type(0, "first %d", 0);
    play(10);
    check(!session_is_over() && strcmp(pc[0].done[pc[0].done_count - 1], "first 0"), "without our part: the host's first text is lost");
    type(0, "second %d", 0);
    play(10);
    check(session_is_over() && pc[0].lost_text, "without our part: his second one ends the session, as on 2026-12-23");
    with_our_part = 1;
}

static void many_missions(int hold_host, int hold_joiner, int late, int typed, const char *what)
{
    char text[200];
    begin_session();
    int good = next_mission(0, 0, late, 0) == BOTH_READY && texts_arrive(3, 2, 0);
    sprintf_s(text, sizeof(text), "%s: the first mission, from the lobby", what);
    check(good && pc[0].resets == 1 && pc[1].resets == 1, text);
    for (int m = 1; m <= 5; m++) {
        const int from[2] = {pc[0].done_count, pc[1].done_count};
        const int how = next_mission(hold_host, hold_joiner, late, typed);
        sprintf_s(text, sizeof(text), "%s: change %d: both wait for each other, and nobody longer", what, m);
        check(how == BOTH_READY, text);
        if (typed) {
            play(6);
            int found[2] = {0, 0};
            for (int i = 0; i < 2; i++) for (int k = from[i]; k < pc[i].done_count; k++) found[i] += !strncmp(pc[i].done[k], "typed while", 11);
            sprintf_s(text, sizeof(text), "%s: change %d: what was typed while waiting runs once", what, m);
            check(found[0] == typed && found[1] == typed && pc[0].done_count - from[0] == typed, text);
        }
        sprintf_s(text, sizeof(text), "%s: change %d: every text of both players runs once, in order, on both PCs", what, m);
        check(texts_arrive(m == 3 ? 200 : 2 + m, m == 4 ? 150 : 5 - m, m), text); // more than the 128 places, too
        sprintf_s(text, sizeof(text), "%s: change %d: the session goes on, and the host can move in every step", what, m);
        check(!session_is_over() && pc[0].steps > 10 && pc[0].moves == pc[0].steps, text);
        if (m == 2) {
            both_restart();
            sprintf_s(text, sizeof(text), "%s: and after a restart in it", what);
            check(texts_arrive(3, 3, 100 + m), text);
        }
    }
}

static void others(void)
{
    // The joiner types the change. His text must not run again in the new mission, or it would start over and over.
    begin_session();
    next_mission(0, 0, 0, 0);
    texts_arrive(1, 1, 1);
    type(1, "cw3next %d", 7);
    play(6);
    next_mission(0, 0, 4, 0);
    play(20);
    int count[2] = {0, 0};
    for (int i = 0; i < 2; i++) for (int k = 0; k < pc[i].done_count; k++) count[i] += !strcmp(pc[i].done[k], "cw3next 7");
    check(count[0] == 1 && count[1] == 1, "a change that the joiner asks for happens once");

    // Why the joiner's list is not left empty: a late bundle of the old mission would end his waiting, and he would never say "loaded".
    begin_session();
    next_mission(0, 0, 0, 0);
    texts_arrive(1, 1, 1);
    with_our_part = 0, without_it = only_reset;
    check(next_mission(0, 30, 4, 0) != BOTH_READY, "with an empty list, late bundles of the old mission would spoil the start");
    with_our_part = 1, without_it = game_server_starts;

    // Back to the lobby and on: the game does the reset, we stay out of it.
    begin_session();
    next_mission(0, 0, 0, 0);
    texts_arrive(2, 2, 8);
    for (int i = 0; i < 2; i++) { be(i); me->running.value[0] = 0; me->resets = 0; }
    check(next_mission(0, 30, 0, 0) == BOTH_READY && texts_arrive(4, 4, 9), "from the lobby again");
    check(pc[0].resets == 1 && pc[1].resets == 1, "from the lobby only the game itself resets");

    // Alone, without co-op: none of our business.
    be(0);
    me->active = 0, me->running.value[0] = 1, me->resets = 0;
    our_part();
    check(me->resets == 0, "a mission without co-op is left alone");

    // The host's list of bundles has to be empty: an entry in it would count as one that the joiner has not answered (266AE0).
    begin_session();
    next_mission(0, 0, 0, 0);
    texts_arrive(1, 1, 1);
    be(0);
    our_part();
    int used = 0;
    for (int i = 0; i < RING; i++) used += me->ring[i].time != 0;
    check(used == 0, "the host's list of bundles is empty after the reset");
}

// ---- the rest of the mod ----

int lan_send_side(const void *data, int size) { (void)data, (void)size; return 0; }
void *game_at(const char *name, uint32_t rva, const char *bytes)
{
    (void)bytes;
    if (!strcmp(name, "Coop_ResetSync")) return rva == 0x267740 ? (void *)game_reset_sync : NULL;
    if (!strcmp(name, "server start")) return rva == 0x26B336 ? (void *)pc : NULL;
    return NULL; // sync.c's other parts stay off
}
void *game_data_at(const char *name, uint32_t rva, const char *bytes)
{
    (void)rva, (void)bytes;
    const struct { const char *name; void *at; } all[] = {
        {"Coop_frameRing", me->ring}, {"Coop_frameRingIndex", &me->ring_index}, {"coop_serverId", &me->server_id}, {"sv_time", &me->time},
        {"coop_isActive", &me->active}, {"coop_isHost", &me->host}, {"Coop_waitingForClient", &me->wait_client}, {"Coop_waitingForLoad", &me->wait_load},
        {"cl_paused", (void *)&paused_at}, {"sv_running", (void *)&running_at}};
    for (int i = 0; i < ARRAYSIZE(all); i++) if (!strcmp(all[i].name, name)) return all[i].at;
    return NULL;
}
HookResult hook_install(const char *name, void *target, void *mine, void **original) { (void)name, (void)target, (void)mine, (void)original; return HOOK_E_ADDRESS; }
HookResult hook_call_site(const char *name, void *site, void *mine, void **original)
{
    if (site != (void *)pc || strcmp(name, "server start")) return HOOK_E_ADDRESS;
    *original = (void *)game_server_starts;
    *(void **)&our_part = mine;
    return HOOK_OK;
}
const char *hook_result_text(HookResult r) { (void)r; return "not in this test"; }
void con_exec(const char *text) { (void)text; }
void con_command(const char *name, void (*run)(void)) { (void)name, (void)run; }
int con_argc(void) { return 0; }
const char *con_argv(int i) { (void)i; return ""; }
const char *cfg_str(const char *key, const char *fallback) { return !strcmp(key, "role") ? "host" : fallback; }
int cfg_int(const char *key, int fallback) { return !strcmp(key, "sync_log") ? 0 : fallback; }
void dvar_set(const char *name, const char *value) { (void)name, (void)value; }
int saves_back_to_checkpoint(int before) { (void)before; return 0; }
void status_set(const char *key, const char *format, ...)
{
    va_list ap;
    va_start(ap, format);
    if (!strcmp(key, "next_mission")) vsprintf_s(status_text, sizeof(status_text), format, ap);
    va_end(ap);
}
void log_printf(const char *format, ...) { if (talk > 1) { va_list ap; va_start(ap, format); printf("    "); vprintf(format, ap); printf("\n"); va_end(ap); } }
void log_flush(void) {}
int mod_path(wchar_t *out, size_t count, const wchar_t *name) { (void)out, (void)count, (void)name; return 0; }

int main(int argc, char **argv)
{
    talk = argc > 1 ? atoi(argv[1]) : 0;
    without_it = game_server_starts;
    mod_sync.install();
    check(our_part != NULL && !strcmp(status_text, "ready"), "sync.c sits at the start of the server, also when its other parts are off");
    if (!our_part) our_part = game_server_starts;
    what_happened();
    many_missions(0, 0, 0, 0, "nobody watches a film");
    many_missions(0, 0, 5, 0, "late bundles of the old mission");
    many_missions(200, 0, 3, 0, "the host watches, the joiner waits");
    many_missions(0, 200, 3, 0, "the joiner watches, the host waits");
    many_missions(150, 90, 5, 6, "both watch, and both type while they wait");
    others();
    printf("test_change: %d checks, %d failed\n", checks, failed);
    return failed != 0;
}
