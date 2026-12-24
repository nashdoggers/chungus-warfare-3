// Tests src/films.c without the game: two copies of it, the host's and the joiner's, each with a stand-in for the game that runs a
// script every 50 ms of mission time and plays films by its own clock, as docs/re/LOCKSTEP.md says ("Films"). The two PCs draw,
// open files and catch up differently; what the script does, and in which step, must be equal.
// build.cmd compiles this file three times: with COPY=0, with COPY=1, and as the test itself.
//   test_films.exe                 the tests; each scene is also played without films.c, to show that the two games part there
//   test_films.exe <game folder>   compares the list of lengths with the film files of a game (only read)
#include <windows.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

enum { EVENTS = 400 };
typedef struct { int at; const char *what; } Event;
typedef struct { // one PC
    // the game
    uint8_t coop, begun;                 // begun: 1833715
    int32_t level_time, server_id;
    char waits[256];                     // 1833610
    int waits_flags;
    int answer, asked_original;
    // its film thread, in ms of its own clock
    int clock, open, finished, held, again, opens_at, left;
    int stops;
    // what this PC is like
    int file_ms;                         // the length of the film in its files; 0: missing, the game plays "default"
    int slow_ms;                         // opening a film takes this long
    int cannot;                          // a film never comes to its end
    int blind;                           // draws nothing, so no film begins
    // the script
    int line, wait_until;
    const char *film;
    // what happened in the mission
    Event event[EVENTS];
    int events;
    const char *wrong;                   // an address that does not fit
    int without;                         // films.c is not there
    int hooks;
    char status[128], log[6000];
} Pc;
extern Pc pc[2];
extern int talk;

#ifdef COPY
#define J2(a, b) a##b
#define J1(a, b) J2(a, b)
#define N(a) J1(a, COPY)
#define ME (&pc[COPY])
#define mod_films N(mod_films_)
#define game_at N(game_at_)
#define game_data_at N(game_data_at_)
#define hook_install N(hook_install_)
#define hook_call_site N(hook_call_site_)
#define hook_result_text N(hook_result_text_)
#define status_set N(status_set_)
#define log_printf N(log_printf_)
#include "../films.c"

const char *hook_result_text(HookResult r) { (void)r; return "no"; }
void status_set(const char *key, const char *format, ...)
{
    va_list ap;
    (void)key;
    va_start(ap, format);
    _vsnprintf_s(ME->status, sizeof(ME->status), _TRUNCATE, format, ap);
    va_end(ap);
}
void log_printf(const char *format, ...)
{
    char text[600];
    va_list ap;
    va_start(ap, format);
    _vsnprintf_s(text, sizeof(text), _TRUNCATE, format, ap);
    va_end(ap);
    if (talk) printf("    %s %6d %s\n", COPY ? "joiner" : "host  ", ME->level_time, text);
    if (strlen(ME->log) + strlen(text) + 2 < sizeof(ME->log)) strcat_s(ME->log, sizeof(ME->log), text), strcat_s(ME->log, sizeof(ME->log), "\n");
}

// ---- the game's functions
static void g_add_int(int v) { ME->answer = v; }
static void g_is_playing(void) { ME->asked_original++; g_add_int((ME->open && !ME->finished) || ME->begun); } // 15BD30
static void g_start(const char *name, unsigned flags) { strcpy_s(ME->waits, sizeof(ME->waits), name); ME->waits_flags = (int)flags; }
static void g_forget_waiting(void) { *ME->waits = 0; }
static void g_stop(void) { ME->stops++; ME->begun = 0, ME->finished = 0, ME->open = 0, ME->opens_at = 0; }
static void g_hold(int state, uint8_t by_script) { if (by_script) ME->held = state; }

// The start of each address must be the right one, so that two of them can't be mixed up.
void *game_at(const char *name, uint32_t rva, const char *bytes)
{
    static const struct { uint32_t rva; void *at; } all[] = { {0x25BEE0, (void *)g_add_int}, {0x1A2810, (void *)g_stop}, {0x15BD30, (void *)g_is_playing}, {0x1A2070, (void *)g_start}, {0x15BD72, (void *)g_forget_waiting}, {0x15BDA7, (void *)g_hold} };
    (void)bytes;
    if (ME->wrong && !strcmp(ME->wrong, name)) return NULL;
    for (int i = 0; i < ARRAYSIZE(all); i++) if (all[i].rva == rva) return all[i].at;
    printf("unknown function %s\n", name);
    exit(2);
}
void *game_data_at(const char *name, uint32_t rva, const char *bytes)
{
    const struct { uint32_t rva; void *at; } all[] = { {0x2662B4, &ME->coop}, {0x46BE, &ME->level_time}, {0x263306, &ME->server_id}, {0x1A1E40, &ME->begun}, {0x1A22D4, ME->waits} };
    (void)bytes;
    if (ME->wrong && !strcmp(ME->wrong, name)) return NULL;
    for (int i = 0; i < ARRAYSIZE(all); i++) if (all[i].rva == rva) return all[i].at;
    printf("unknown data %s\n", name);
    exit(2);
}
static struct { void *target, *mine; } changed[8];
HookResult hook_install(const char *name, void *target, void *mine, void **original)
{
    if (ME->wrong && !strcmp(ME->wrong, "hook") && ME->hooks == 2) { (void)name; return HOOK_E_FULL; }
    changed[ME->hooks].target = target, changed[ME->hooks++].mine = mine;
    *original = target;
    return HOOK_OK;
}
HookResult hook_call_site(const char *name, void *site, void *mine, void **original) { return hook_install(name, site, mine, original); }
static void *now_at(void *own) { for (int i = 0; i < ME->hooks; i++) if (changed[i].target == own) return changed[i].mine; return own; }

// ---- what scripts call
void N(cinematicingame_)(const char *name, int flags) { ((void (*)(const char *, unsigned))now_at((void *)g_start))(name, (unsigned)flags); }
int N(iscinematicplaying_)(void) { ((void (*)(void))now_at((void *)g_is_playing))(); return ME->answer; }
void N(stopcinematicingame_)(void) { ((void (*)(void))now_at((void *)g_forget_waiting))(); g_stop(); }
void N(pausecinematicingame_)(int on) { ((void (*)(int, uint8_t))now_at((void *)g_hold))(on ? 2 : 0, 1); }

// ---- the PC
void N(start_program_)(void)
{
    memset(&film, 0, sizeof(film));
    works = 0;
    if (!ME->without) mod_films.install();
}
void N(draw_)(void) // 39F40
{
    if (*ME->waits && !ME->blind) { // 1A22D0
        ME->begun = 1, ME->finished = ME->open = 0;
        ME->again = (ME->waits_flags & 2) != 0, ME->held = (ME->waits_flags & 0x10) ? 2 : 0;
        ME->opens_at = ME->clock + 1 + ME->slow_ms, ME->left = ME->file_ms ? ME->file_ms : 5333;
        *ME->waits = 0;
    }
    if (ME->finished) g_stop();
    if (!ME->without && mod_films.frame) mod_films.frame();
}
void N(time_goes_)(int ms) // the film thread, 1A2960
{
    ME->clock += ms;
    if (ME->opens_at && ME->clock >= ME->opens_at) ME->open = 1, ME->opens_at = 0;
    if (ME->open && !ME->held && !ME->again && !ME->cannot && !ME->finished && (ME->left -= ms) <= 0) ME->finished = 1;
}
int N(steps_for_)(int ms) { return in_steps(ms); }
int N(list_)(int i, const char **name) { if (i >= ARRAYSIZE(lengths)) return 0; *name = lengths[i].name; return lengths[i].ms; }

#else
Pc pc[2];
int talk;
static int failed, passed;
#define CHECK(c) do { if (c) passed++; else { failed++; printf("  FAILED line %d: %s\n", __LINE__, #c); } } while (0)
#define HOST (&pc[0])
#define JOINER (&pc[1])
#define DECLARE(type, name, ...) type name##0(__VA_ARGS__); type name##1(__VA_ARGS__)
DECLARE(void, cinematicingame_, const char *name, int flags);
DECLARE(int, iscinematicplaying_, void);
DECLARE(void, stopcinematicingame_, void);
DECLARE(void, pausecinematicingame_, int on);
DECLARE(void, start_program_, void);
DECLARE(void, draw_, void);
DECLARE(void, time_goes_, int ms);
DECLARE(int, steps_for_, int ms);
DECLARE(int, list_, int i, const char **name);
static void play(int i, const char *name, int flags) { i ? cinematicingame_1(name, flags) : cinematicingame_0(name, flags); }
static int playing(int i) { return i ? iscinematicplaying_1() : iscinematicplaying_0(); }
static void stop(int i) { i ? stopcinematicingame_1() : stopcinematicingame_0(); }
static void hold(int i, int on) { i ? pausecinematicingame_1(on) : pausecinematicingame_0(on); }

typedef void (*Script)(int i, Pc *p);
static void happens(Pc *p, const char *what) { if (p->events < EVENTS) p->event[p->events].at = p->level_time, p->event[p->events++].what = what; }
static void wait(Pc *p, int ms) { p->wait_until = p->level_time + ms; }
static int when(Pc *p, const char *what) { for (int i = 0; i < p->events; i++) if (!strcmp(p->event[i].what, what)) return p->event[i].at; return -1; }
static int equal(void)
{
    if (HOST->events != JOINER->events) return 0;
    for (int i = 0; i < HOST->events; i++) if (HOST->event[i].at != JOINER->event[i].at || strcmp(HOST->event[i].what, JOINER->event[i].what)) return 0;
    return 1;
}
static int in_log(int i, const char *text) { return strstr(pc[i].log, text) != NULL; }

static void begin(int without)
{
    memset(pc, 0, sizeof(pc));
    for (int i = 0; i < 2; i++) pc[i].coop = 1, pc[i].server_id = 0x10, pc[i].without = without, pc[i].file_ms = 8875, pc[i].film = "dubai_pip02";
    start_program_0(), start_program_1();
}
// Mission time goes on by `ms` on both. The joiner is behind: he runs his steps in bunches of three with one picture in between,
// and the host draws three pictures for each step.
static void run(Script script, int ms)
{
    for (int t = 0; t < ms; t += 150) {
        for (int k = 0; k < 3; k++) {
            HOST->level_time += 50;
            if (HOST->level_time >= HOST->wait_until) script(0, HOST);
            for (int d = 0; d < 3; d++) draw_0(), time_goes_0(d ? 17 : 16);
        }
        for (int k = 0; k < 3; k++) {
            JOINER->level_time += 50;
            if (JOINER->level_time >= JOINER->wait_until) script(1, JOINER);
        }
        draw_1(), time_goes_1(150);
    }
}

// The three films of Dust to Dust and the opening one: start, wait a second, then ask in every step.
static void s_waits(int i, Pc *p)
{
    switch (p->line) {
    case 0: if (p->level_time < 1000) return; play(i, p->film, 0); happens(p, "starts"); p->line = 1; wait(p, 1000); return;
    case 1: if (playing(i)) return; happens(p, "over"); p->line = 2; return;
    }
}

static void test_end(void)
{
    printf("a mission waits for a film\n");
    for (int without = 0; without < 2; without++) for (int k = 0; k < 6; k++) {
        begin(without);
        Pc *odd = &pc[k & 1];
        if (k < 2) odd->slow_ms = 2500;     // a slow disk
        else if (k < 4) odd->file_ms = 0;   // the file is missing
        else odd->cannot = 1;               // it hangs
        run(s_waits, 30000);
        if (without) { CHECK(!equal()); continue; } // what films.c is for
        CHECK(equal() && when(HOST, "starts") == 1000 && when(HOST, "over") == 1000 + 8900 + 50);
        CHECK(!strcmp(HOST->status, "dubai_pip02 over at 9950") && !strcmp(JOINER->status, HOST->status));
        CHECK(in_log(k & 1, k < 2 || k > 3 ? "not at the end yet, cut" : "its picture ended at 6"));
        if (k & 1) CHECK(in_log(0, "its picture ended at 98")); // the other PC keeps its whole film
        CHECK(!pc[0].begun && !pc[1].begun);
        CHECK(!HOST->asked_original && !JOINER->asked_original);
    }
    begin(0); // both PCs are fine: the picture comes to its end by itself on the one that is in time
    run(s_waits, 30000);
    CHECK(equal() && in_log(0, "dubai_pip02 starts at level time 1000, over at 9950 on both PCs") && in_log(0, "its picture ended at 98") && HOST->stops == 1);
    const size_t said = strlen(HOST->log);
    CHECK(!playing(0) && !playing(0) && strlen(HOST->log) == said && HOST->stops == 1); // asked again: still no, and its end is told only once
    begin(0); // a PC that draws nothing: the film waits in the queue all the time
    JOINER->blind = 1;
    run(s_waits, 12000);
    CHECK(equal() && when(HOST, "over") == 9950 && !*JOINER->waits);
    JOINER->blind = 0;
    run(s_waits, 1500);
    CHECK(!JOINER->begun); // and doesn't start after its end
}

static void test_names(void)
{
    static const char *const films[] = {"DUBAI_PIP01", "castle_static", "estate_fade", "not_in_the_list_at_all_and_with_a_name_that_is_much_longer_than_our_place_for_it"};
    static const int lasts[] = {8950 + 50, 1000 + 50, 5350 + 50, 5350 + 50};
    printf("names and lengths\n");
    for (int k = 0; k < 4; k++) {
        begin(0);
        for (int i = 0; i < 2; i++) pc[i].film = films[k];
        HOST->file_ms = 20000, JOINER->file_ms = k == 2 ? 0 : 3000; // other files on the two PCs
        run(s_waits, 30000);
        CHECK(equal() && when(HOST, "over") == 1000 + max(lasts[k], 1000));
        CHECK(in_log(0, "is not in our list") == (k > 1) && in_log(1, "is not in our list") == (k > 1));
        CHECK(!HOST->begun && in_log(0, "cut")); // his longer film doesn't cover the mission
    }
    CHECK(steps_for_0(0) == 50 && steps_for_0(1) == 100 && steps_for_0(50) == 100 && steps_for_0(51) == 150); // never over in its own step
    const char *name, *other;
    for (int i = 0, ms; (ms = list_0(i, &name)) != 0; i++) {
        CHECK(ms > 0 && ms < 600000 && strlen(name) < 60);
        for (int k = 0; k < i; k++) { list_0(k, &other); CHECK(_stricmp(name, other)); }
    }
}

// A television starts its film again as soon as it is over, without any other wait.
static void s_television(int i, Pc *p)
{
    if (p->line && playing(i)) return;
    play(i, p->film, 0), happens(p, "again"), p->line = 1;
}
static void s_repeats(int i, Pc *p)
{
    switch (p->line) {
    case 0: play(i, p->film, 0xE); p->line = 1; return;
    case 1: if (!playing(i)) happens(p, "over although it repeats"); if (p->level_time == 100000) stop(i), happens(p, playing(i) ? "stopped, still plays" : "stopped"), p->line = 2; return;
    case 2: if (playing(i)) happens(p, "plays after the stop"); return;
    }
}
static void test_repeats(void)
{
    printf("films that repeat\n");
    begin(0);
    JOINER->slow_ms = 700;
    for (int i = 0; i < 2; i++) pc[i].film = "hijack_map_black", pc[i].file_ms = 4070;
    run(s_television, 60000);
    CHECK(equal() && HOST->events == 1 + 60000 / 4150 && HOST->event[1].at - HOST->event[0].at == 4150);
    CHECK(strlen(HOST->log) < 400); // one start and one end, not one for each round
    begin(0);
    JOINER->file_ms = 0;
    run(s_repeats, 120000);
    CHECK(equal() && HOST->events == 1 && !strcmp(HOST->event[0].what, "stopped"));
}

// The opening films: one is made ready while the scene still runs, then let go. Others are held in the middle.
static void s_held(int i, Pc *p)
{
    switch (p->line) {
    case 0: play(i, "india_flashback_1_1", 0x10); p->line = 1; wait(p, 7000); return;
    case 1: happens(p, playing(i) ? "ready" : "ready, but does not play"); hold(i, 0); happens(p, "goes"); p->line = 2; wait(p, 1000); return;
    case 2: hold(i, 1); p->line = 3; wait(p, 1500); return;
    case 3: hold(i, 1); p->line = 4; wait(p, 18500); return; // a second time changes nothing
    case 4: happens(p, playing(i) ? "held" : "held, but does not play"); hold(i, 0); happens(p, "goes on"); p->line = 5; wait(p, 1000); return;
    case 5: hold(i, 0); p->line = 6; return;
    case 6: if (playing(i)) return; happens(p, "over"); play(i, "castle_static", 0); p->line = 7; wait(p, 3000); return;
    case 7: hold(i, 1); happens(p, playing(i) ? "held after its end, plays" : "held after its end"); p->line = 8; return;
    }
}
static void test_held(void)
{
    printf("a film that a script holds\n");
    for (int without = 0; without < 2; without++) {
        begin(without);
        HOST->file_ms = 3903, JOINER->file_ms = 3903, JOINER->slow_ms = 7300;
        run(s_held, 45000);
        if (without) { CHECK(!equal()); continue; }
        CHECK(equal() && when(HOST, "ready") > 0 && when(HOST, "held") > 0 && HOST->events == 6 && when(HOST, "held after its end") > 0);
        CHECK(when(HOST, "over") == when(HOST, "goes on") + 3950 + 50 - 1000);
    }
}

static void s_one_after_another(int i, Pc *p)
{
    switch (p->line) {
    case 0: play(i, "castle_static", 0); p->line = 1; wait(p, 500); return;
    case 1: play(i, "castle_tv", 0); happens(p, "second"); p->line = 2; return; // before the first one is over
    case 2: if (playing(i)) return; happens(p, "second over"); play(i, "castle_static", 0), play(i, "uav_fadein", 0); happens(p, "fourth"); p->line = 3; return; // two in one step
    case 3: if (playing(i)) return; happens(p, "fourth over"); play(i, "", 0); if (playing(i)) happens(p, "an empty name plays"); p->line = 4; return;
    }
}
static void test_several(void)
{
    printf("several films\n");
    begin(0);
    HOST->file_ms = 60000, JOINER->file_ms = 1000, JOINER->slow_ms = 300;
    run(s_one_after_another, 90000);
    CHECK(equal() && HOST->events == 4);
    CHECK(when(HOST, "second over") - when(HOST, "second") == 60000 + 50 && when(HOST, "fourth over") - when(HOST, "fourth") == 1450 + 50);
}

// A checkpoint is loaded, or the mission starts again: the script's threads are back where they were, the game has stopped the film.
static void load(int level_time, int line)
{
    for (int i = 0; i < 2; i++) pc[i].server_id++, pc[i].level_time = level_time, pc[i].line = line, pc[i].wait_until = 0, *pc[i].waits = 0;
    HOST->open = HOST->finished = HOST->begun = 0; // 79054
}
static void test_checkpoint(void)
{
    printf("checkpoint and restart\n");
    for (int without = 0; without < 2; without++) for (int again = 0; again < 2; again++) {
        begin(without);
        run(s_waits, 6000); // the film has started at 1000
        load(3000, 1);      // a checkpoint from 3000: its script waits for the film. The joiner's game still has it
        if (again) JOINER->open = JOINER->begun = 0;
        run(s_waits, 9000);
        if (without) { if (!again) CHECK(!equal()); continue; }
        CHECK(equal() && when(HOST, "over") == 3050); // no film, both in the first step
        load(0, 0);
        HOST->events = JOINER->events = 0;
        run(s_waits, 15000);
        CHECK(equal() && when(HOST, "over") == 9950);
    }
    begin(0); // 16 restarts later the number of the level is the same again
    run(s_repeats, 3000);
    for (int k = 0; k < 16; k++) { load(0, 2); for (int i = 0; i < 2; i++) pc[i].server_id = 0x10 + (pc[i].server_id & 15); run(s_repeats, 150); }
    CHECK(HOST->server_id == 0x10);
    run(s_repeats, 6000);
    CHECK(equal() && !HOST->events);
}

static void test_alone(void)
{
    printf("alone, other films, another build\n");
    begin(0); // without co-op the game answers itself
    HOST->coop = JOINER->coop = 0;
    HOST->file_ms = 3000;
    run(s_waits, 20000);
    CHECK(when(HOST, "over") > 4000 && when(HOST, "over") < 4200 && HOST->asked_original > 0 && !*HOST->log && HOST->stops == 1);
    begin(0); // the film before the mission still runs on one PC
    HOST->open = HOST->begun = 1, HOST->left = 100000;
    CHECK(!playing(0) && !playing(1) && HOST->begun && !HOST->stops);
    begin(0); // nobody asks about this one: it may be as late as it likes
    HOST->slow_ms = 3000, HOST->file_ms = 1666;
    play(0, "payback_fade", 1);
    for (int t = 0; t < 4000; t += 50) HOST->level_time += 50, draw_0(), time_goes_0(50);
    CHECK(HOST->open && !HOST->stops);
    static const char *const wrong[] = {"films: co-op flag", "films: level time", "films: number of the level", "films: a film has begun", "films: a film waits", "Scr_AddInt", "films: R_Cinematic_StopPlayback",
                                        "iscinematicplaying", "R_Cinematic_SetNextPlayback", "stopcinematicingame", "pausecinematicingame", "hook"};
    for (int k = 0; k < ARRAYSIZE(wrong); k++) {
        begin(1);
        HOST->without = JOINER->without = 0, HOST->wrong = JOINER->wrong = wrong[k];
        start_program_0(), start_program_1();
        CHECK(!strncmp(HOST->status, "off: ", 5) && (!strcmp(wrong[k], "hook") || !HOST->hooks));
        run(s_waits, 15000);
        CHECK(HOST->asked_original > 0 && when(HOST, "over") > 9000); // the game as it is
    }
}

// Anything in any order, on two PCs that are as different as can be.
static unsigned dice;
static int roll(int n) { dice = dice * 1103515245 + 12345; return (int)(dice >> 16 & 0x7FFF) % n; }
static unsigned script_dice[2];
static int script_roll(int i, int n) { script_dice[i] = script_dice[i] * 1103515245 + 12345; return (int)(script_dice[i] >> 16 & 0x7FFF) % n; }
static void s_anything(int i, Pc *p)
{
    static const char *const names[] = {"castle_static", "uav_fadein", "payback_fade", "hijack_map_black", "unknown_one", "opening", ""};
    static const int flags[] = {0, 0, 0, 1, 2, 0xE, 0x10};
    switch (script_roll(i, 8)) {
    case 0: play(i, names[script_roll(i, 7)], flags[script_roll(i, 7)]); break;
    case 1: if (!script_roll(i, 3)) stop(i); break;
    case 2: hold(i, script_roll(i, 2)); break;
    default: happens(p, playing(i) ? "yes" : "no"); if (script_roll(i, 4) == 0) happens(p, playing(i) ? "yes" : "no");
    }
    wait(p, 50 * script_roll(i, 30));
}
static void test_anything(void)
{
    int different = 0, without_it = 0, yes = 0, no = 0;
    printf("3000 random missions\n");
    for (int n = 0; n < 6000; n++) {
        dice = n / 2 + 1;
        begin(n & 1);
        for (int i = 0; i < 2; i++) pc[i].file_ms = roll(4) ? roll(12000) : 0, pc[i].slow_ms = roll(3) ? roll(40) : roll(5000), pc[i].cannot = !roll(8), pc[i].blind = !roll(12);
        script_dice[0] = script_dice[1] = n / 2 + 77;
        run(s_anything, 30000);
        load(roll(200) * 50, 0);
        run(s_anything, 30000);
        if (n & 1) without_it += !equal(); else different += !equal();
        for (int k = 0; !(n & 1) && k < HOST->events; k++) yes += !strcmp(HOST->event[k].what, "yes"), no += !strcmp(HOST->event[k].what, "no");
    }
    printf("  the two games part in %d of them, without films.c in %d; %d times yes, %d times no\n", different, without_it, yes, no);
    CHECK(!different && without_it > 1500 && yes > 5000 && no > 5000);
}

static int compare_with(const char *game)
{
    const char *name;
    int bad = 0, n = 0;
    for (int i = 0, ms; (ms = list_0(i, &name)) != 0; i++, n++) {
        char path[MAX_PATH];
        uint32_t head[11] = {0};
        FILE *f;
        sprintf_s(path, sizeof(path), "%s/main/video/%s.bik", game, name);
        const int there = !fopen_s(&f, path, "rb") && f;
        if (there) { if (fread(head, 1, sizeof(head), f) != sizeof(head)) head[7] = 0; fclose(f); }
        const int is = head[7] ? (int)((uint64_t)head[2] * 1000 * head[8] / head[7]) : 0;
        if (is != ms) bad++, printf("%s: %d ms in the list, %d in the file%s\n", name, ms, is, there ? "" : " (missing)");
    }
    printf("%d films compared, %d different\n", n, bad);
    return bad != 0;
}

int main(int argc, char **argv)
{
    talk = argc > 1 && !strcmp(argv[1], "talk");
    if (argc > 1 && !talk) return compare_with(argv[1]);
    test_end();
    test_names();
    test_repeats();
    test_held();
    test_several();
    test_checkpoint();
    test_alone();
    test_anything();
    printf("films: %d checks, %d failed\n", passed + failed, failed);
    return failed != 0;
}
#endif
