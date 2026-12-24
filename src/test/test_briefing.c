// Tests src/briefing.c without the game: two copies of it, the host's and the joiner's, each with a small stand-in for the game that
// loads, plays a film, shows the loading screen and waits for the other PC as docs/re/COOP-SESSION.md and MENUS-FLOW.md say.
// build.cmd compiles this file three times: with COPY=0, with COPY=1, and as the test itself. The clock is ours, 20 ms per round.
#include <windows.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef struct { // one PC
    uint8_t coop, waiting, waiting_client;
    int host;
    // its film
    int playing, hangs, real_length;     // what the player of the game does, whatever the file says
    int32_t ms;                          // where it is, new with every picture (1A104A)
    ULONGLONG film_began, film_ended;    // ended: stopped or over
    int stops;
    char film[64];
    // loading and waiting
    ULONGLONG busy_until, loaded_since;  // loaded_since: when it said "I have loaded"
    int loading, screen, heard, said, frames, dropped, steps, closed, packets;
    ULONGLONG started;                   // the first step of the mission
    // the player
    uint8_t key[256];
    int behind;                          // another window is in front
    int gone;                            // the session has ended, only the lobby is still there: no server frame
    // settings
    char wait[16], automatic_screen[4], role[8], pilot[16];
    int dev, automatic, briefing;        // briefing -1: not in the settings
    const char *wrong;                   // an address that does not fit
    int threads, sleeps;
    float solid;                         // how solid the menu wants its text at this moment, 0 to 0.5
    char status[256], history[600], log[8000];
    const char *word;
    void *hook[8];
    const char *hook_name[8];
    void (*command)(void);
} Pc;
extern Pc pc[2];
extern ULONGLONG clock_ms;
extern int talk;

#ifdef COPY
#define J2(a, b) a##b
#define J1(a, b) J2(a, b)
#define N(a) J1(a, COPY)
#define ME (&pc[COPY])
#define mod_briefing N(mod_briefing_)
#define game_at N(game_at_)
#define game_data_at N(game_data_at_)
#define hook_install N(hook_install_)
#define hook_call_site N(hook_call_site_)
#define hook_result_text N(hook_result_text_)
#define cfg_int N(cfg_int_)
#define cfg_str N(cfg_str_)
#define dvar_set N(dvar_set_)
#define dvar_get N(dvar_get_)
#define con_command N(con_command_)
#define con_argc N(con_argc_)
#define con_argv N(con_argv_)
#define status_set N(status_set_)
#define log_printf N(log_printf_)
#define mod_path N(mod_path_)
static DWORD front_window(DWORD *process) { *process = ME->behind ? 0 : GetCurrentProcessId(); return 1; }
static HANDLE new_thread(DWORD (WINAPI *run)(void *), void *of) { (void)run, (void)of; ME->threads++; return NULL; }
static void sleep_ms(void);
#define GetTickCount64() clock_ms
#define GetAsyncKeyState(code) ((SHORT)(ME->key[code] ? 0x8000 : 0))
#define GetForegroundWindow() NULL
#define GetWindowThreadProcessId(window, process) front_window(process)
#define CreateThread(a, b, run, of, c, d) new_thread(run, of)
#define Sleep(ms) sleep_ms()
#include "../briefing.c"

const char *cfg_str(const char *key, const char *fallback) { const char *v = !strcmp(key, "role") ? ME->role : !strcmp(key, "pilot") ? ME->pilot : ""; return *v ? v : fallback; }
int cfg_int(const char *key, int fallback) { return !strcmp(key, "dev") ? ME->dev : !strcmp(key, "auto") ? ME->automatic : !strcmp(key, "briefing") && ME->briefing >= 0 ? ME->briefing : fallback; }
static char *setting(const char *name) { return !strcmp(name, "coop_maxServerLoadWaitTime") ? ME->wait : ME->automatic_screen; }
const char *dvar_get(const char *name) { return setting(name); }
void dvar_set(const char *name, const char *value) { strcpy_s(setting(name), 16, value); }
int con_argc(void) { return 1 + (*ME->word != 0); }
const char *con_argv(int i) { return i ? ME->word : "cw3_briefing"; }
void con_command(const char *name, void (*run)(void)) { (void)name; ME->command = run; }
const char *hook_result_text(HookResult r) { (void)r; return "no"; }
int mod_path(wchar_t *out, size_t count, const wchar_t *name) { return _snwprintf_s(out, count, _TRUNCATE, L"build\\briefing-test\\%d\\cw3coop\\%s", COPY, name) > 0; }
void status_set(const char *key, const char *format, ...)
{
    char text[256];
    va_list ap;
    (void)key;
    va_start(ap, format);
    _vsnprintf_s(text, sizeof(text), _TRUNCATE, format, ap);
    va_end(ap);
    if (!strcmp(text, ME->status)) return;
    strcpy_s(ME->status, sizeof(ME->status), text);
    strcat_s(ME->history, sizeof(ME->history), text), strcat_s(ME->history, sizeof(ME->history), ". ");
}
void log_printf(const char *format, ...)
{
    char text[600];
    va_list ap;
    va_start(ap, format);
    _vsnprintf_s(text, sizeof(text), _TRUNCATE, format, ap);
    va_end(ap);
    if (talk) printf("    %s %7.2f %s\n", ME->host ? "host  " : "joiner", clock_ms / 1000.0, text);
    if (strlen(ME->log) + strlen(text) + 2 < sizeof(ME->log)) strcat_s(ME->log, sizeof(ME->log), text), strcat_s(ME->log, sizeof(ME->log), "\n");
}

// ---- the game's functions
static int is_over(void) { return ME->playing && !ME->hangs && clock_ms - ME->film_began >= (ULONGLONG)ME->real_length; }
static uint8_t g_finished(void) { return (uint8_t)is_over(); }
static uint8_t g_runs(void) { return (uint8_t)(ME->playing && !is_over()); }
static void g_stop(void) { if (ME->playing) { ME->stops++; ME->film_ended = is_over() ? ME->film_began + ME->real_length : clock_ms; } ME->playing = 0; }
static void g_play(const char *name, unsigned flags, int from) { (void)flags, (void)from; strcpy_s(ME->film, sizeof(ME->film), name); ME->playing = 1, ME->film_began = clock_ms, ME->ms = 0; }
static void g_packets(void) { ME->packets++; if (pc[!COPY].said) ME->heard = 1; }
static void g_close(void) { ME->screen = 0, ME->closed++; g_stop(); }
static const char *g_translate(const char *name) { return !strcmp(name, "PLATFORM_PRESS_TO_SKIP") ? "Hold^3 [{+activate}] ^7to go on" : !strcmp(name, "KEY_SPACE") ? "Leertaste" : name; }
static void g_colour(void *screen, const uint8_t *item, float *colour) { (void)screen, (void)item; colour[0] = colour[1] = colour[2] = 1, colour[3] = ME->solid; } // 2A8AF0
static void g_wait(void) // 2662B0, 269D30: says "I have loaded", then needs the other's word and his answer to our own
{
    if (!ME->said) ME->said = 1, ME->loaded_since = clock_ms;
    g_packets();
    if (COPY == 0 ? ME->heard && pc[1].said : pc[0].frames) { ME->waiting = 0; if (COPY == 0) ME->frames = 1; }
    else if (clock_ms - ME->loaded_since > (ULONGLONG)atoi(ME->wait)) ME->dropped = 1;
}

void *game_at(const char *name, uint32_t rva, const char *bytes)
{
    static const struct { const char *name; void *at; } all[] = { {"R_Cinematic_IsFinished", (void *)g_finished}, {"R_Cinematic_IsStarted", (void *)g_runs}, {"R_Cinematic_StopPlayback", (void *)g_stop},
        {"Coop_ReadPackets", (void *)g_packets}, {"start of the loading film", (void *)g_play}, {"Coop_LoadWaitFrame", (void *)g_wait}, {"UI_PlayerStart", (void *)g_close}, {"UI_SafeTranslateString", (void *)g_translate}, {"colour of a text on the screen", (void *)g_colour} };
    (void)rva, (void)bytes;
    if (ME->wrong && !strcmp(ME->wrong, name)) return NULL;
    for (int i = 0; i < ARRAYSIZE(all); i++) if (!strcmp(all[i].name, name)) return all[i].at;
    printf("unknown function %s\n", name);
    exit(2);
}
void *game_data_at(const char *name, uint32_t rva, const char *bytes)
{
    const struct { const char *name; void *at; } all[] = { {"briefing: co-op flag", &ME->coop}, {"briefing: wait for a slow joiner", &ME->waiting_client}, {"briefing: load wait", &ME->waiting},
        {"briefing: film position", &ME->ms} };
    (void)rva, (void)bytes;
    if (ME->wrong && !strcmp(ME->wrong, name)) return NULL;
    for (int i = 0; i < ARRAYSIZE(all); i++) if (!strcmp(all[i].name, name)) return all[i].at;
    printf("unknown data %s\n", name);
    exit(2);
}
static int hooks;
HookResult hook_install(const char *name, void *target, void *mine, void **original) { *original = target; ME->hook_name[hooks] = name, ME->hook[hooks++] = mine; return HOOK_OK; }
HookResult hook_call_site(const char *name, void *site, void *mine, void **original) { return hook_install(name, (uint8_t *)site - (strcmp(name, "start of the loading film") ? 10 : 12), mine, original); }
static void *now_at(const char *name, void *own) { for (int i = 0; i < hooks; i++) if (!strcmp(ME->hook_name[i], name)) return ME->hook[i]; return own; }

// ---- what the test does with this PC
static Look look;
static int watched;
static void sleep_ms(void) { if (++ME->sleeps == 5) stage = DONE; }
void N(start_program_)(void)
{
    stage = IDLE, film_number = 0, skip_by = 0, works = skip_next = 0, *usual_wait = 0, hint = NULL, translate = NULL, hooks = watched = 0;
    memset(&film, 0, sizeof(film));
    mod_briefing.install();
}
void N(launch_)(const char *name, int load_ms) // Coop_LaunchMap and SV_SpawnServer
{
    ME->coop = ME->waiting = 1, ME->loading = 1;
    ME->screen = ME->heard = ME->said = ME->frames = ME->steps = ME->closed = ME->gone = 0;
    strcpy_s(ME->wait, sizeof(ME->wait), "300000"); // launch.c, before every launch
    ME->started = ME->film_ended = 0;
    ME->busy_until = clock_ms + load_ms;
    ((void (*)(const char *, unsigned, int))now_at("start of the loading film", (void *)g_play))(name, 1, 0);
}
void N(restart_)(void) { ME->waiting = 1; ME->said = ME->heard = ME->frames = 0, ME->steps = 0, ME->started = 0; } // SV_MapRestart
void N(close_)(void) { ((void (*)(void))now_at("UI_PlayerStart", (void *)g_close))(); }
const char *N(say_)(const char *name) { return ((const char *(*)(const char *))now_at("UI_SafeTranslateString", (void *)g_translate))(name); }
float N(seen_)(const char *name) // what the loading screen draws for an item with this text: how solid
{
    uint8_t item[0x200] = {0};
    float colour[4] = {0};
    *(const char **)(item + 0xF0) = name;
    ((void (*)(void *, const uint8_t *, float *))now_at("colour of a text on the screen", (void *)g_colour))(NULL, item, colour);
    return colour[3];
}
int N(watch_)(void) { ME->sleeps = 0; stage = PLAYING; watch_keys((void *)(INT_PTR)film_number); const int n = ME->sleeps; stage = PLAYING; watch_keys((void *)(INT_PTR)(film_number - 1)); return n == 5 && ME->sleeps == 5; }
void N(round_)(void)
{
    if (film_number != watched) { watched = film_number; memset(&look, 0xFF, sizeof(look)); look.front = 0; } // our thread
    if (stage == LOADING || stage == PLAYING) look_at_keys(&look);
    if (g_runs() && !ME->hangs) ME->ms = (int32_t)(clock_ms - ME->film_began); // the film's thread
    if (clock_ms < ME->busy_until) return; // the main thread is busy
    if (ME->loading) ME->loading = 0, ME->screen = 1;
    if (mod_briefing.frame) mod_briefing.frame();
    if (ME->coop && !ME->gone && (ME->waiting || ME->waiting_client || works)) ((void (*)(void))now_at("Coop_LoadWaitFrame", (void *)g_wait))();
    if (ME->coop && !ME->waiting && !ME->steps++) ME->started = clock_ms;
    if (ME->screen && !ME->waiting) N(close_)(); // 29D28C
}

#else
Pc pc[2];
ULONGLONG clock_ms = 5000000;
int talk;
static int failed, passed;
#define CHECK(c) do { if (c) passed++; else { failed++; printf("  FAILED line %d: %s (host \"%s\", joiner \"%s\")\n", __LINE__, #c, pc[0].history, pc[1].history); } } while (0)
#define HOST (&pc[0])
#define JOINER (&pc[1])
#define BOTH(name, ...) (name##0(__VA_ARGS__), name##1(__VA_ARGS__))
#define ONE(i, name, ...) ((i) ? name##1(__VA_ARGS__) : name##0(__VA_ARGS__))
#define DECLARE(type, name, ...) type name##0(__VA_ARGS__); type name##1(__VA_ARGS__)
DECLARE(void, start_program_, void);
DECLARE(void, launch_, const char *name, int load_ms);
DECLARE(void, restart_, void);
DECLARE(void, close_, void);
DECLARE(const char *, say_, const char *name);
DECLARE(int, watch_, void);
DECLARE(float, seen_, const char *name);
DECLARE(void, round_, void);

static void run(int ms) { for (int t = 0; t < ms; t += 20) { clock_ms += 20; BOTH(round_); } }
static int until_start(int longest) { int t = 0; while ((!HOST->started || !JOINER->started) && t < longest) run(20), t += 20; return t; }
static void press(int i, int key) { pc[i].key[key] = 1; run(100); pc[i].key[key] = 0; run(40); }

static void film_file(int i, const char *folder, const char *name, int length_ms, int broken)
{
    char path[200];
    uint32_t head[16] = {0};
    FILE *f;
    sprintf_s(path, sizeof(path), "build\\briefing-test\\%d\\main\\video\\%s%s.bik", i, folder, name);
    memcpy(head, broken == 1 ? "RIFF" : "BIKi", 4);
    head[1] = sizeof(head) - 8 + (broken == 2 ? 1000 : 0), head[2] = length_ms * 30 / 1000, head[7] = 30, head[8] = 1;
    if (fopen_s(&f, path, "wb") || !f) { printf("cannot write %s\n", path); exit(2); }
    fwrite(head, 1, sizeof(head), f);
    fclose(f);
}
static void begin(void) // both PCs start the program
{
    memset(pc, 0, sizeof(pc));
    for (int i = 0; i < 2; i++) {
        pc[i].host = !i, pc[i].briefing = -1, pc[i].automatic = 1, pc[i].word = "", pc[i].real_length = 40000; // auto = 1: as the launcher does
        strcpy_s(pc[i].role, 8, i ? "join" : "host"), strcpy_s(pc[i].wait, 16, "300000"), strcpy_s(pc[i].automatic_screen, 4, "0");
    }
    BOTH(start_program_);
    clock_ms += 60000;
}
static void launch(const char *name, int host_loads, int joiner_loads) { launch_0(name, host_loads), launch_1(name, joiner_loads); }
static int lasted(int i) { return (int)(pc[i].film_ended - pc[i].film_began); }
static void g_ends(Pc *p) { p->gone = 1, p->playing = 0, p->screen = 0; }
static int in_log(int i, const char *text) { return strstr(pc[i].log, text) != NULL; }

static void test_full(void)
{
    printf("both watch to the end\n");
    begin();
    CHECK(!strcmp(HOST->status, "ready") && !strcmp(JOINER->status, "ready"));
    launch("mission_load", 8000, 12000);
    CHECK(HOST->threads == 1 && atoi(HOST->wait) == 450000);
    run(13000);
    CHECK(!strcmp(HOST->status, "playing") && !strcmp(JOINER->status, "playing"));
    CHECK(HOST->playing && JOINER->playing && !HOST->steps && !JOINER->steps && !HOST->said && !JOINER->said);
    CHECK(HOST->packets > 100 && JOINER->packets > 10); // the network goes on
    const int t = 13000 + until_start(100000);
    CHECK(t >= 40000 && t < 40300);
    CHECK(lasted(0) == 40000 && lasted(1) == 40000 && HOST->closed == 1 && JOINER->closed == 1);
    CHECK(JOINER->started - HOST->started <= 20); // the first step waits for nothing but the way through the network
    run(200);
    CHECK(!strcmp(HOST->status, "over") && !strcmp(JOINER->status, "over"));
    CHECK(!strcmp(HOST->history, "ready. loading. playing. over. ") || !strcmp(HOST->history, "ready. loading. playing. over. waiting for partner. over. "));
    CHECK(!strcmp(HOST->wait, "300000") && !strcmp(JOINER->wait, "300000"));
    CHECK(in_log(0, "film mission_load starts, 40.0 s long") && in_log(0, "it was played to the end") && in_log(0, "the mission starts"));
}

static void test_one_skips(void)
{
    static const int all[] = {VK_SPACE, VK_RETURN, VK_ESCAPE, 'F', VK_LBUTTON};
    printf("one skips, the other one watches\n");
    for (int who = 0; who < 2; who++) for (int k = 0; k < ARRAYSIZE(all); k++) {
        begin();
        launch("mission_load", 8000, 8000);
        run(15000);
        press(who, all[k]);
        CHECK(!strcmp(pc[who].status, "waiting for partner") && !pc[who].playing && lasted(who) > 14900 && lasted(who) < 15200);
        CHECK(!strcmp(pc[!who].status, "playing") && pc[!who].playing && pc[who].screen && in_log(who, "skipped: by "));
        CHECK(!strcmp(ONE(who, say_, "COOP_WAITINGFORPLAYER"), "COOP_WAITINGFORPLAYER")); // the game's own text again
        until_start(100000);
        CHECK(lasted(!who) == 40000 && clock_ms - pc[!who].film_began < 40300 && HOST->started && JOINER->started - HOST->started <= 20);
        run(100);
        CHECK(!strcmp(pc[who].status, "skipped") && !strcmp(pc[!who].status, "over"));
    }
}

static void test_both_skip(void)
{
    printf("both skip, one while it loads\n");
    begin();
    launch("mission_load", 8000, 8000);
    run(10000), press(0, VK_SPACE), run(3000), press(1, VK_RETURN);
    CHECK(until_start(60000) < 100 && lasted(0) < 10300 && lasted(1) < 13500);
    begin();
    launch("mission_load", 8000, 20000);
    run(3000), press(0, VK_SPACE);
    CHECK(HOST->playing && !strcmp(HOST->status, "loading")); // counts, but the level is not there yet
    run(4500);
    CHECK(HOST->playing);
    run(1000);
    CHECK(!HOST->playing && !strcmp(HOST->status, "waiting for partner") && lasted(0) < 8200);
    run(5000), press(1, VK_ESCAPE), run(8000);
    CHECK(HOST->started && JOINER->started && lasted(1) < 20200);
}

static void test_keys(void)
{
    printf("keys that do not count\n");
    begin();
    launch("mission_load", 2000, 2000);
    press(0, VK_LBUTTON); // the double click that started the mission
    HOST->key[VK_RETURN] = 1; // and a key that is down since then ...
    run(3000);
    HOST->behind = 1, run(100), press(0, VK_SPACE); // he types into another window
    HOST->key[VK_LBUTTON] = 1, run(40), HOST->behind = 0, run(100), HOST->key[VK_LBUTTON] = 0, run(100); // and clicks his way back
    HOST->key[VK_MENU] = 1, press(0, VK_ESCAPE), HOST->key[VK_MENU] = 0, run(40); // Alt+Esc
    press(0, 'W');
    CHECK(HOST->playing && !strcmp(HOST->status, "playing"));
    HOST->key[VK_RETURN] = 0, run(100);
    CHECK(HOST->playing);
    press(0, VK_RETURN);
    CHECK(!HOST->playing);
    CHECK(watch_0() && watch_1()); // the thread ends with the film, and when a newer one has begun
}

static void test_screen(void)
{
    printf("the loading screen's own keys and its text\n");
    begin();
    CHECK(!strcmp(say_0("COOP_WAITINGFORPLAYER"), "COOP_WAITINGFORPLAYER"));
    launch("mission_load", 2000, 2000);
    run(5000);
    CHECK(!strcmp(say_0("COOP_WAITINGFORPLAYER"), "Hold^3 Leertaste ^7to go on") && !strcmp(say_0("COOP_OTHER"), "COOP_OTHER"));
    close_0(); // Esc, a click or the gamepad
    CHECK(HOST->screen && !HOST->closed);
    run(100);
    CHECK(!HOST->playing && HOST->screen && !strcmp(HOST->status, "waiting for partner") && in_log(0, "by a key of the loading screen"));
    HOST->key[VK_ESCAPE] = 1, close_0();
    CHECK(HOST->screen); // still the same key
    run(2000), HOST->key[VK_ESCAPE] = 0, close_0();
    CHECK(HOST->screen); // a click
    HOST->key[VK_ESCAPE] = 1, close_0(), HOST->key[VK_ESCAPE] = 0;
    CHECK(!HOST->screen && HOST->closed == 1); // Esc again: out of here, as before
    until_start(60000);
    CHECK(HOST->started && lasted(1) == 40000);
}

static void test_bright(void)
{
    static const float wave[] = {0, 0.1f, 0.25f, 0.4f, 0.5f};
    printf("the text can be read at every moment\n");
    begin();
    for (int i = 0; i < 5; i++) { HOST->solid = wave[i]; CHECK(seen_0("@COOP_WAITINGFORPLAYER") == wave[i]); } // nobody waits: as the game has it
    launch("mission_load", 2000, 2000);
    run(5000), press(1, VK_SPACE);
    CHECK(HOST->playing && !JOINER->playing);
    for (int i = 0; i < 5; i++) {
        HOST->solid = JOINER->solid = wave[i];
        CHECK(seen_0("@COOP_WAITINGFORPLAYER") == 1);                                                     // "Press Space to skip", over the film
        CHECK(seen_1("@COOP_WAITINGFORPLAYER") >= 0.5f && seen_1("@COOP_WAITINGFORPLAYER") <= 1);         // "Waiting for other player"
        CHECK(seen_0("@COOP_OTHER") == wave[i] && seen_0("COOP_WAITINGFORPLAYER") == wave[i] && seen_0(NULL) == wave[i]); // every other text
    }
    CHECK(seen_1("@COOP_WAITINGFORPLAYER") == 1); // it still comes and goes
    JOINER->waiting_client = 1;
    CHECK(seen_1("@COOP_WAITINGFORPLAYER") == 0.5f);
    JOINER->waiting_client = 0;
    until_start(60000);
    HOST->solid = 0.1f;
    CHECK(HOST->started && seen_0("@COOP_WAITINGFORPLAYER") == 0.1f);
    begin(); // another build of the game: dark, but all the rest works
    HOST->wrong = "colour of a text on the screen";
    start_program_0();
    launch("mission_load", 2000, 2000);
    run(5000);
    CHECK(HOST->playing && !strcmp(say_0("COOP_WAITINGFORPLAYER"), "Hold^3 Leertaste ^7to go on") && in_log(0, "stays as dark as the game makes it"));
    press(0, VK_SPACE);
    CHECK(!strcmp(HOST->status, "waiting for partner"));
}

static void test_no_film(void)
{
    static const char *const films[] = {"not_there_load", "broken_load", "cut_off_load"}, *const why[] = {"the file is missing", "the file is broken", "the file is cut off"};
    printf("no film on one PC\n");
    for (int who = 0; who < 2; who++) for (int k = 0; k < 3; k++) {
        begin();
        ONE(who, launch_, films[k], 3000), ONE(!who, launch_, "mission_load", 3000);
        run(3100);
        CHECK(!strcmp(pc[who].status, "waiting for partner") && !pc[who].playing && strstr(pc[who].history, "no film") && in_log(who, why[k]));
        CHECK(pc[!who].playing);
        press(!who, VK_SPACE), run(100);
        CHECK(HOST->started && JOINER->started);
    }
    begin(); // the file is fine, but the game does not play it
    launch("mission_load", 3000, 3000);
    HOST->playing = 0;
    run(8200);
    CHECK(in_log(0, "the game does not play it") && !strcmp(HOST->status, "waiting for partner"));
    begin(); // in the folder of a language
    launch("spoken_load", 3000, 3000);
    run(4000);
    CHECK(HOST->playing && in_log(0, "film spoken_load starts, 12.0 s long"));
    begin(); // over while the level still loads
    HOST->real_length = JOINER->real_length = 10000;
    launch("short_load", 30000, 30000);
    CHECK(until_start(60000) < 30200 && !strcmp(HOST->film, "short_load") && in_log(0, "it was played to the end"));
}

static void test_limits(void)
{
    printf("a film that does not end\n");
    begin();
    launch("mission_load", 5000, 5000);
    run(12000), HOST->hangs = 1, run(11000);
    CHECK(!strcmp(HOST->status, "waiting for partner") && in_log(0, "it stands still") && JOINER->playing);
    begin(); // behind another window it may stand still, but not for ever
    launch("mission_load", 5000, 5000);
    HOST->behind = 1;
    run(12000), HOST->hangs = 1, run(45000);
    CHECK(!strcmp(HOST->status, "playing"));
    run(9000);
    CHECK(!strcmp(HOST->status, "over") && in_log(0, "the time limit") && HOST->started && JOINER->started);
    begin();
    HOST->real_length = JOINER->real_length = 900000;
    launch("long_load", 5000, 5000);
    run(154900);
    CHECK(HOST->playing);
    CHECK(until_start(60000) < 300 && !HOST->dropped && !JOINER->dropped);
}

static void test_slow_partner(void)
{
    printf("a slow partner\n");
    begin();
    launch("mission_load", 8000, 290000);
    run(9000), press(0, VK_SPACE);
    JOINER->playing = 1, JOINER->film_began = clock_ms, JOINER->real_length = 330000; // still his film, long after 300 s
    run(300000);
    CHECK(!HOST->started && !HOST->dropped && !strcmp(HOST->status, "waiting for partner"));
    press(1, VK_SPACE);
    CHECK(until_start(1000) < 100 && !HOST->dropped);
}

static void test_leaves(void)
{
    printf("the partner leaves while one watches\n");
    for (int who = 0; who < 2; who++) {
        begin();
        launch("mission_load", 4000, 4000);
        run(8000);
        if (who) press(0, VK_SPACE);
        HOST->coop = JOINER->coop = HOST->waiting = JOINER->waiting = 0; // lan.c ends the session
        run(100);
        CHECK(!strcmp(HOST->status, "ready") && in_log(0, "the session is over") && !strcmp(HOST->wait, "300000") && !strcmp(say_0("COOP_WAITINGFORPLAYER"), "COOP_WAITINGFORPLAYER"));
        close_0();
        CHECK(HOST->closed); // everything as without us
        launch("mission_load", 4000, 4000); // and the next try is a new one
        run(6000);
        CHECK(!strcmp(HOST->status, "playing") && HOST->playing);
    }
    for (int who = 0; who < 2; who++) { // the lobby stays open: co-op is still on and so is the wait, but no level runs (266C20, 23F0D0)
        begin();
        launch("mission_load", 4000, 4000);
        run(8000);
        if (who) press(0, VK_SPACE);
        clock_ms += 5000, run(100); // one long frame is not the end
        CHECK(!strcmp(HOST->status, who ? "waiting for partner" : "playing"));
        g_ends(HOST), run(5000);
        CHECK(!strcmp(HOST->status, "ready") && in_log(0, "the level is gone") && !strcmp(HOST->wait, "300000") && !strcmp(say_0("COOP_WAITINGFORPLAYER"), "COOP_WAITINGFORPLAYER"));
        launch("next_load", 4000, 4000); // the partner is back
        CHECK(atoi(HOST->wait) == 450000);
        g_ends(HOST), run(1000);
        launch("mission_load", 4000, 4000); // at once, before we could notice
        CHECK(atoi(HOST->wait) == 450000);
        until_start(100000), run(100);
        CHECK(HOST->started && JOINER->started && lasted(0) == 40000 && !strcmp(HOST->status, "over") && !strcmp(HOST->wait, "300000"));
    }
}

static void test_restart(void)
{
    printf("restart, checkpoint and the next mission\n");
    begin();
    launch("mission_load", 4000, 4000);
    run(6000), press(0, VK_SPACE), press(1, VK_SPACE), run(5000);
    CHECK(HOST->steps > 100 && JOINER->steps > 100);
    for (int i = 0; i < 2; i++) { // fast_restart and a checkpoint are the same here: no film
        BOTH(restart_);
        CHECK(until_start(5000) <= 100 && !strcmp(HOST->status, "skipped") && !HOST->playing);
        run(1000);
    }
    HOST->waiting_client = 1, run(100); // a wait in the middle of the mission is the game's own
    CHECK(!strcmp(HOST->status, "skipped"));
    HOST->waiting_client = 0;
    launch("next_load", 4000, 6000);
    run(7000);
    CHECK(!strcmp(HOST->status, "playing") && !strcmp(JOINER->status, "playing") && !strcmp(HOST->film, "next_load") && atoi(JOINER->wait) == 450000);
    until_start(100000), run(100);
    CHECK(HOST->started && lasted(0) == 40000 && lasted(1) == 40000 && !strcmp(HOST->wait, "300000"));
}

static void test_settings(void)
{
    printf("settings\n");
    for (int k = 0; k < 6; k++) { // briefing, dev, auto, pilot, on?
        static const struct { int briefing, dev, automatic; const char *pilot; int on; } all[] = { {0, 0, 1, "", 0}, {-1, 1, 1, "", 0}, {-1, 1, 0, "square", 0}, {1, 1, 1, "play", 1}, {-1, 1, 0, "off", 1}, {-1, 0, 0, "", 1} };
        begin();
        for (int i = 0; i < 2; i++) pc[i].briefing = all[k].briefing, pc[i].dev = all[k].dev, pc[i].automatic = all[k].automatic, strcpy_s(pc[i].pilot, 16, all[k].pilot), *pc[i].history = 0;
        BOTH(start_program_);
        launch("mission_load", 4000, 6000);
        run(10000);
        CHECK(all[k].on ? HOST->playing && !HOST->started : HOST->started && JOINER->started && lasted(0) < 6200 && !strcmp(HOST->status, "off")); // off: the game alone cuts it
    }
    static const char *const names[] = {"briefing: load wait", "briefing: film position", "Coop_ReadPackets", "start of the loading film", "Coop_LoadWaitFrame", "UI_PlayerStart", "R_Cinematic_StopPlayback"};
    for (int k = 0; k < ARRAYSIZE(names); k++) { // another build of the game
        begin();
        for (int i = 0; i < 2; i++) pc[i].wrong = names[k];
        BOTH(start_program_);
        launch("mission_load", 4000, 6000);
        run(6200);
        CHECK(HOST->started && JOINER->started && !strncmp(HOST->status, "off: ", 5));
    }
    begin();
    HOST->wrong = "UI_SafeTranslateString"; // only the text is missing
    start_program_0();
    launch("mission_load", 4000, 4000);
    run(6000);
    CHECK(HOST->playing && !strcmp(HOST->status, "playing"));
    begin();
    strcpy_s(HOST->automatic_screen, 4, "1"), strcpy_s(JOINER->automatic_screen, 4, "1");
    launch("mission_load", 4000, 4000);
    run(4200);
    CHECK(HOST->started && JOINER->started);
    begin(); // alone
    HOST->coop = 0;
    launch_0("mission_load", 4000);
    HOST->coop = HOST->waiting = 0;
    run(5000);
    CHECK(HOST->closed == 1);
}

static void test_command(void)
{
    printf("the test command\n");
    begin();
    for (int i = 0; i < 2; i++) pc[i].dev = 1, pc[i].briefing = 1;
    BOTH(start_program_);
    JOINER->word = "next", JOINER->command();
    launch("mission_load", 4000, 4000);
    run(6000);
    CHECK(!strcmp(JOINER->status, "waiting for partner") && lasted(1) < 4200 && HOST->playing);
    HOST->command();
    CHECK(in_log(0, "cw3_briefing skip | next") && HOST->playing);
    HOST->word = "skip", HOST->command();
    run(100);
    CHECK(HOST->started && JOINER->started && in_log(0, "skipped: by cw3_briefing"));
    launch("next_load", 4000, 4000);
    run(6000);
    CHECK(JOINER->playing && HOST->playing); // "next" was for one film
}

int main(int count, char **words)
{
    static const char *const folders[] = {"", "\\0", "\\0\\main", "\\0\\main\\video", "\\0\\main\\video\\english", "\\1", "\\1\\main", "\\1\\main\\video", "\\1\\main\\video\\english"};
    char path[200];
    talk = count > 1 && !strcmp(words[1], "-v");
    for (int i = 0; i < ARRAYSIZE(folders); i++) { sprintf_s(path, sizeof(path), "build\\briefing-test%s", folders[i]); CreateDirectoryA(path, NULL); }
    for (int i = 0; i < 2; i++) {
        film_file(i, "", "mission_load", 40000, 0), film_file(i, "", "next_load", 40000, 0), film_file(i, "", "short_load", 10000, 0), film_file(i, "", "long_load", 900000, 0);
        film_file(i, "", "broken_load", 40000, 1), film_file(i, "", "cut_off_load", 40000, 2), film_file(i, "english\\", "spoken_load", 12000, 0);
    }
    test_full();
    test_one_skips();
    test_both_skip();
    test_keys();
    test_screen();
    test_bright();
    test_no_film();
    test_limits();
    test_slow_partner();
    test_leaves();
    test_restart();
    test_settings();
    test_command();
    printf("briefing: %d checks passed, %d failed\n", passed, failed);
    return failed != 0;
}
#endif
