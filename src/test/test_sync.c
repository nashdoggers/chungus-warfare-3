// Tests src/sync.c without the game: two copies of it, one as host and one as joiner, each with its own small fake game.
//   cl /nologo /std:c17 /W4 /WX /c /DSIDE=0 /Fo<dir>\sync0.obj src\test\test_sync.c      (the same with SIDE=1)
//   cl /nologo /std:c17 /W4 /WX src\test\test_sync.c <dir>\sync0.obj <dir>\sync1.obj /Fe<dir>\test_sync.exe
#include <windows.h>
#include <stdint.h>

typedef struct {
    int32_t time, server_id, over, unused;
    const uint8_t *data;
    int32_t max, size;
    uint8_t rest[16];
} Entry;

typedef struct { // a game setting, 60h bytes
    const char *name;
    uint32_t flags;
    uint8_t type, modified, unused[2];
    union { int32_t i[4]; float f[4]; } value, latched, standard;
    union { int32_t i[8]; float f[8]; } limits;
} Setting_;
enum { FRICTION, KNOCKBACK, GRAVITY, SKILL, SKILL_1, SKILL_2, WIDE, SPECIALOPS, RANGE, HIDDEN, CORPSES, VIEW, DISPLAY, PROLOGUE, SETTINGS };

typedef struct {
    Entry ring[20];
    uint8_t data[20][16];
    int32_t ring_index, objects, server_id, sv_time;
    uint32_t check, seed;
    uint8_t entity[8][0x2A0], used[8], client[2][0x400], active, host, wait_client, wait_load, hashing;
    const uint8_t *weapons[256];
    struct { uint8_t before[16]; int32_t value; } paused, running;
    void *paused_at, *running_at;
    Setting_ pool[SETTINGS];
    void *wide_at;
    int32_t pool_count, uses_fma;
    void (*hooked)(int, int); // sync.c's functions
    int (*hooked_frame)(int, int);
    void (*hooked_reset)(int, int);
    const char *(*hooked_getdvar)(const char *, const char *);
    void (*hooked_set)(const char *, const char *, int);
    int key, restarts, bold, loading, harmless, wrong;
    int checkpoint, loaded; // level time of the one in memory, and of the one last loaded
    unsigned math_in_step;
    float view_in_step;
    uint32_t host_check;
    char status[64][2][256];
    int executed, sent, received;
    float (*hooked_warning)(int);
    int behind;                 // another window is in front of the game's
    int silence, longest;       // of the partner, as lan.c would tell it
    float warning;              // what the game itself says about its own waiting text
    char stall[1600], text[64]; // the last stall in the log; what is on the screen in this picture
    int drawn_well;
    uint32_t said;              // everything that went to the other PC, as one number
} World;
extern World world[2];
extern ULONGLONG clock_ms;
void *fake_at(int side, const char *name);
void fake_status(int side, const char *key, const char *format, va_list ap);
void fake_log(int side, const char *format, va_list ap);
int fake_send(int side, const void *data, int size);
int fake_run_frame(int side);
void fake_adds(int side, const char *text);

#ifdef SIDE
#define J2(a, b) a##b
#define J1(a, b) J2(a, b)
#define N(a) J1(a, SIDE)
#define mod_sync N(mod_sync_)
#define sync_on_side N(sync_on_side_)
#define lan_send_side N(lan_send_side_)
#define lan_silence N(lan_silence_)
#define no_lan_silence N(no_lan_silence_)
#define game_at N(game_at_)
#define game_data_at N(game_data_at_)
#define hook_install N(hook_install_)
#define hook_result_text N(hook_result_text_)
#define cfg_str N(cfg_str_)
#define cfg_int N(cfg_int_)
#define dvar_set N(dvar_set_)
#define hook_call_site N(hook_call_site_)
#define con_exec N(con_exec_)
#define con_command N(con_command_)
#define con_argc N(con_argc_)
#define con_argv N(con_argv_)
#define no_checkpoint N(no_checkpoint_)
#define saves_back_to_checkpoint N(saves_back_to_checkpoint_)
#define sync_differs_since N(sync_differs_since_)
#define sync_note_text N(sync_note_text_)
#define sync_checkpoint_settings N(sync_checkpoint_settings_)
#define GetAsyncKeyState(which) ((short)(world[SIDE].key ? 0x8000 : 0))
#define GetForegroundWindow() NULL
#define GetWindowThreadProcessId(window, id) (*(id) = GetCurrentProcessId() + (DWORD)world[SIDE].behind)
#define status_set N(status_set_)
#define log_printf N(log_printf_)
#define log_flush N(log_flush_)
#define mod_path N(mod_path_)
#define GetTickCount64() clock_ms
#include "../sync.c"

static const char *fake_string(unsigned id) { return id == 1 ? "player" : id == 2 ? "script_origin" : id ? "actor" : NULL; }
static void fake_execute(int server, int time) { (void)server, (void)time; world[SIDE].executed++; }
int lan_send_side(const void *data, int size) { return fake_send(SIDE, data, size); }
int lan_silence(int *longest)
{
    World *w = &world[SIDE];
    if (longest) *longest = max(w->longest, w->silence), w->longest = 0;
    return w->silence;
}
// The game's own functions for a line of text, and the one that says whether it writes its own.
static int fake_place, fake_letters;
static const void *fake_screen(int client) { return client ? NULL : &fake_place; }
static void *fake_font(const void *screen, int font, float scale) { return screen == &fake_place && font == 9 && scale == 0.4f ? &fake_letters : NULL; }
static int fake_width(const char *text, int most, void *font, float scale) { return !most && font == &fake_letters && scale == 0.4f ? (int)strlen(text) * 6 : 0; }
static void fake_draw(const void *screen, const char *text, int most, void *font, float x, float y, int across, int down, float scale, const float colour[4], int style)
{
    World *w = &world[SIDE];
    strcpy_s(w->text, sizeof(w->text), text);
    w->drawn_well = screen == &fake_place && most == 0x7FFFFFFF && font == &fake_letters && x == -(float)strlen(text) * 3 && y > 0 && y < 200 && across == 2 && down == 1 &&
                    scale == 0.4f && colour[0] == 1 && colour[1] == 1 && colour[2] == 1 && colour[3] == 1 && style == 3;
}
static float fake_warning(int client) { return client ? -1 : world[SIDE].warning; }
static int fake_frame(int sliced, int deadline) { (void)sliced, (void)deadline; return fake_run_frame(SIDE); }
static void fake_bold(int client, const char *text, int flags) { (void)client, (void)flags; world[SIDE].bold++; log_printf("on screen: %s", text); }
static void fake_reset(int flags, int source)
{
    (void)source;
    for (int i = 0; i < SETTINGS; i++) if (world[SIDE].pool[i].flags & (uint32_t)flags) world[SIDE].pool[i].value = world[SIDE].pool[i].standard;
}
static const char *fake_getdvar(const char *name, const char *fallback)
{
    for (int i = 0; i < SETTINGS; i++) if (i != VIEW && !_stricmp(world[SIDE].pool[i].name, name)) fallback = world[SIDE].pool[i].value.i[0] ? "1" : "0";
    fake_adds(SIDE, name);
    fake_adds(SIDE, fallback);
    return fallback;
}
static void fake_set_saved(const char *name, const char *text, int source) { (void)name, (void)text, (void)source; }
int saves_back_to_checkpoint(int before) // the short form of saves.c
{
    World *w = &world[SIDE];
    const int since = sync_differs_since();
    if (!w->checkpoint || w->checkpoint >= before || (since && w->checkpoint >= since)) return 0;
    w->loaded = w->checkpoint;
    return 1;
}
void *game_at(const char *name, uint32_t rva, const char *bytes)
{
    (void)rva, (void)bytes;
    if (!strcmp(name, "G_RunFrame")) return (void *)fake_frame;
    if (!strcmp(name, "CG_BoldGameMessage")) return (void *)fake_bold;
    if (!strcmp(name, "SL_ConvertToString")) return (void *)fake_string;
    if (!strcmp(name, "place of the screen")) return (void *)fake_screen;
    if (!strcmp(name, "font")) return (void *)fake_font;
    if (!strcmp(name, "width of a text")) return (void *)fake_width;
    if (!strcmp(name, "drawing a text")) return (void *)fake_draw;
    return (void *)fake_execute;
}
void *game_data_at(const char *name, uint32_t rva, const char *bytes) { (void)rva, (void)bytes; return fake_at(SIDE, name); }
HookResult hook_install(const char *name, void *target, void *mine, void **original)
{
    *original = target;
    if (!strcmp(name, "G_RunFrame")) world[SIDE].hooked_frame = (int (*)(int, int))mine;
    else world[SIDE].hooked = (void (*)(int, int))mine;
    return HOOK_OK;
}
HookResult hook_call_site(const char *name, void *site, void *mine, void **original)
{
    (void)site;
    if (!strcmp(name, "setsaveddvar")) *original = (void *)fake_set_saved, world[SIDE].hooked_set = (void (*)(const char *, const char *, int))mine;
    else if (!strncmp(name, "getdvar", 7)) *original = (void *)fake_getdvar, world[SIDE].hooked_getdvar = (const char *(*)(const char *, const char *))mine;
    else if (!strcmp(name, "server start")) *original = (void *)fake_reset; // see test_change.c
    else if (!strcmp(name, "Coop_WaitWarning")) *original = (void *)fake_warning, world[SIDE].hooked_warning = (float (*)(int))mine;
    else *original = (void *)fake_reset, world[SIDE].hooked_reset = (void (*)(int, int))mine;
    return HOOK_OK;
}
void con_exec(const char *text) { if (!strcmp(text, "fast_restart")) world[SIDE].restarts++; }
void con_command(const char *name, void (*run)(void)) { (void)name, (void)run; }
int con_argc(void) { return 0; }
const char *con_argv(int i) { (void)i; return ""; }
const char *hook_result_text(HookResult r) { (void)r; return ""; }
const char *cfg_str(const char *key, const char *fallback) { return !strcmp(key, "role") ? (SIDE ? "join" : "host") : fallback; }
int cfg_int(const char *key, int fallback) { return !strcmp(key, "sync_log") ? 1 : fallback; }
void dvar_set(const char *name, const char *value)
{
    if (!strcmp(name, "cl_paused")) world[SIDE].paused.value = atoi(value);
    for (int i = 0; i < SETTINGS; i++) {
        Setting_ *s = &world[SIDE].pool[i];
        if (_stricmp(s->name, name)) continue;
        if (s->type == 5 || s->type == 0) s->value.i[0] = atoi(value);
        else sscanf_s(value, "%f %f", &s->value.f[0], &s->value.f[1]);
    }
}
void status_set(const char *key, const char *format, ...) { va_list ap; va_start(ap, format); fake_status(SIDE, key, format, ap); va_end(ap); }
void log_printf(const char *format, ...) { va_list ap; va_start(ap, format); fake_log(SIDE, format, ap); va_end(ap); }
void log_flush(void) {}
int mod_path(wchar_t *out, size_t count, const wchar_t *name) { return _snwprintf_s(out, count, _TRUNCATE, L"build\\sync-test\\%d-%s", SIDE, name) > 0; }

#else
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "../mod.h"

extern const cw3_module mod_sync_0, mod_sync_1;
static const cw3_module *const module[2] = {&mod_sync_0, &mod_sync_1};
void sync_note_text_0(int, const char *);
void sync_note_text_1(int, const char *);
void sync_on_side_0(const void *, int);
void sync_on_side_1(const void *, int);
int sync_differs_since_0(void);
int sync_differs_since_1(void);
void sync_checkpoint_settings_0(int), sync_checkpoint_settings_1(int);

World world[2];
ULONGLONG clock_ms = 1000000;
static int loss, checks, failed, talk, fake_script_setting;
static const char *names[3] = {"none", "m4_hybrid_grunt_optim", "xm25"};

void *fake_at(int side, const char *name)
{
    World *w = &world[side];
    const struct { const char *name; void *at; } all[] = {
        {"Coop_frameRing", w->ring}, {"Coop_frameRingIndex", &w->ring_index}, {"Coop_stateHash", &w->check}, {"G_randomSeed", &w->seed}, {"g_entities", w->entity},
        {"g_entity_count", &w->objects}, {"coop_serverId", &w->server_id}, {"sv_time", &w->sv_time}, {"coop_isActive", &w->active}, {"coop_isHost", &w->host},
        {"Coop_waitingForClient", &w->wait_client}, {"Coop_waitingForLoad", &w->wait_load}, {"weapon table", w->weapons}, {"cl_paused", &w->paused_at},
        {"sv_running", &w->running_at}, {"settings", &w->pool[0].standard}, {"number of settings", &w->pool_count}, {"wideScreen", &w->wide_at},
        {"math switch", &w->uses_fma}, {"objects in use", w->used}, {"check number switch", &w->hashing}};
    for (int i = 0; i < ARRAYSIZE(all); i++) if (!strcmp(all[i].name, name)) return all[i].at;
    printf("unknown data %s\n", name);
    exit(2);
}

void fake_status(int side, const char *key, const char *format, va_list ap)
{
    int i = 0;
    while (world[side].status[i][0][0] && strcmp(world[side].status[i][0], key)) i++;
    strcpy_s(world[side].status[i][0], 256, key);
    vsprintf_s(world[side].status[i][1], 256, format, ap);
}

static const char *status(int side, const char *key)
{
    for (int i = 0; i < 64; i++) if (!strcmp(world[side].status[i][0], key)) return world[side].status[i][1];
    return "";
}

void fake_log(int side, const char *format, va_list ap)
{
    char text[1600];
    vsprintf_s(text, sizeof(text), format, ap);
    world[side].harmless += strstr(text, "only the check number differed, since") != NULL;
    world[side].wrong += strstr(text, "this recorder is wrong") != NULL;
    if (strstr(text, "sync: stall of ")) strcpy_s(world[side].stall, sizeof(world[side].stall), text);
    if (talk) printf("    %s | %s\n", side ? "joiner" : "host  ", text);
}

static int spoil;
static uint32_t spoil_with;
int fake_send(int side, const void *data, int size)
{
    if (size > 1000) { printf("message of %d bytes\n", size); exit(2); }
    world[side].sent++;
    for (int i = 0; i < size; i++) world[side].said = (world[side].said ^ ((const uint8_t *)data)[i]) * 16777619u;
    if (rand() % 100 < loss) return 1; // lost on the way
    world[!side].received++;
    static uint8_t spoiled[1000];
    if (spoil && !side && ((const uint8_t *)data)[5] == 3) { // the host's settings {name, three numbers}: the first number of each is another one
        memcpy(spoiled, data, (size_t)size);
        *(int32_t *)(void *)(spoiled + 8) += spoil;
        for (int i = 12; i < size; i += 16) memcpy(spoiled + i + 4, &spoil_with, 4);
        data = spoiled;
    }
    (side ? sync_on_side_0 : sync_on_side_1)(data, size);
    return 1;
}

// 265510: one text goes into the check number.
void fake_adds(int side, const char *text)
{
    int32_t v = 0;
    for (int i = 0; text[i]; i++) v += text[i] + (i % 137) * 4447;
    if (world[side].hashing) world[side].check += (uint32_t)(v + 1) * 2791u;
}

static void check(int ok, const char *what)
{
    checks++;
    if (!ok) { failed++; printf("  FAILED: %s (host \"%s\", joiner \"%s\")\n", what, status(0, "sync"), status(1, "sync")); }
}

static void default_settings(World *w)
{
    static const Setting_ standard[SETTINGS] = {
        [FRICTION] = {"phys_frictionScale", 4, 1, .standard.f = {1}}, [KNOCKBACK] = {"g_knockback", 0x80, 1, .standard.f = {1000}},
        [GRAVITY] = {"g_gravity", 0xC0, 1, .standard.f = {800}}, [SKILL] = {"g_gameskill", 0, 5, .standard.i = {1}},
        [SKILL_1] = {"g_gameskill_player_1", 0, 5, .standard.i = {1}}, [SKILL_2] = {"g_gameskill_player_2", 0, 5, .standard.i = {1}},
        [WIDE] = {"wideScreen", 0x2000, 0, .standard.i = {1}}, [SPECIALOPS] = {"specialops", 0x80, 0, .standard.i = {0}},
        [RANGE] = {"missileRemoteSpeedTargetRange", 0x84, 2, .standard.f = {3000, 6000}}, [HIDDEN] = {"r_gamma", 1, 1, .standard.f = {0.8f}},
        [CORPSES] = {"ai_corpseCount", 0x81, 5, .standard.i = {16}}, [VIEW] = {"cg_fov", 0x40, 1, .standard.f = {65}},
        [DISPLAY] = {"r_displayMode", 1, 6, .standard.i = {2}}, [PROLOGUE] = {"prologue_select", 0x180, 0, .standard.i = {0}}};
    static const char *const displays[] = {"fullscreen", "windowed (no border)", "windowed"}, *const *list = displays;
    for (int i = 0; i < SETTINGS; i++) {
        w->pool[i] = standard[i], w->pool[i].value = standard[i].standard;
        if (standard[i].type == 5) w->pool[i].limits.i[1] = 100;
        else if (standard[i].type == 6) w->pool[i].limits.i[0] = ARRAYSIZE(displays), memcpy(&w->pool[i].limits.i[2], &list, sizeof(list));
        else w->pool[i].limits.f[0] = -1e6f, w->pool[i].limits.f[1] = 1e6f;
    }
    w->pool_count = SETTINGS;
    w->wide_at = &w->pool[WIDE];
}

static uint32_t draw(World *w) { return (w->seed = w->seed * 0x343FD + 0x269EC3) >> 17; }

static void start_level(int server)
{
    for (int s = 0; s < 2; s++) {
        World *w = &world[s];
        w->active = 1; w->host = !s; w->running.value = 1; w->hashing = 1; w->server_id = server; w->sv_time = 200; w->wait_load = 0;
        w->seed = 12345 + server; w->check = 777; w->objects = 6;
        memset(w->ring, 0, sizeof(w->ring));
        memset(w->used, 0, sizeof(w->used));
        for (int i = 0; i < 6; i++) {
            uint8_t *e = w->entity[i];
            w->used[i] = 1;
            *(uint16_t *)(e + 0x146) = (uint16_t)(i < 2 ? 1 : i < 5 ? 3 : 2);
            *(uint32_t *)(e + 0x1E8) = 0;
            e[0] = i < 2 ? 1 : i < 4 ? 13 : i == 4 ? 9 : 3;
            *(uint16_t *)(e + 0x84) = (uint16_t)i;
            *(int32_t *)(e + 0x16C) = 100;
            memset(e + 0xEC, 0, 24);
            if (i < 2) { *(uint8_t **)(e + 0x110) = w->client[i]; *(uint32_t *)(w->client[i] + 0x330) = 1; }
        }
        w->hooked_reset(0x40, 0);
        w->hooked_getdvar("start", ""); // while loading
        w->loading = 1; // the game runs a few steps without the partner, and the level's scripts start in between
        w->hooked_frame(0, 0);
        if (server == 21) w->pool[KNOCKBACK].value.f[0] = 400;
        w->hooked_frame(0, 0);
        w->loading = 0;
    }
}

// What a script does in a step. The game adds the value before the setting gets it (1580A9), of a read also the name.
static void script_writes(int side, const char *name, const char *value) { fake_adds(side, value); if (world[side].hooked_set) world[side].hooked_set(name, value, 2); }
static void (*script)(int side, int time);

// The film in the corner: the script waits until this PC's film is over, then writes two settings. The host's is over 6 steps earlier.
static int film_ends;
static void film_script(int side, int time)
{
    world[side].hooked_getdvar("g_gravity", "");
    world[side].hashing = 0, world[side].hooked_getdvar("cg_fov", side ? "65" : "80"), world[side].hashing = 1; // inside an object's own code
    if (time == film_ends + side * 300) script_writes(side, "cg_cinematicCanPause", "0"), script_writes(side, "cg_cinematicFullScreen", "1");
}
static void other_answer_script(int side, int time) { if (time % 250 == 0) world[side].hooked_getdvar("cw3_answer", side ? "0" : "1"); } // 4 times a second

// One 50 ms step in one copy: the host's check number goes into both rings, sync.c runs, then the objects move.
static void step(int side, uint32_t host_check)
{
    world[side].host_check = host_check;
    world[side].hooked_frame(0, 0);
}

static void script_view(int side, int time) { (void)time; script_writes(side, "cg_fov", "65"); }

int fake_run_frame(int side)
{
    World *w = &world[side];
    const uint32_t host_check = w->host_check;
    if (w->loading) return 1;
    w->math_in_step = _mm_getcsr() & 0xFFC0;
    w->view_in_step = w->pool[VIEW].value.f[0];
    const int t = w->sv_time + 50;
    w->sv_time = t;
    w->ring_index = (w->ring_index + 1) % 20;
    Entry *e = &w->ring[w->ring_index];
    uint8_t *d = w->data[w->ring_index];
    memcpy(d, &w->server_id, 4); memcpy(d + 4, &host_check, 4); memcpy(d + 8, &t, 4);
    e->time = t; e->server_id = w->server_id; e->data = d; e->size = 13;
    w->hooked(w->server_id, t);
    if (fake_script_setting && side) w->pool[RANGE].value.f[0] = 5; // a script, inside the step
    if (script) script(side, t);
    for (int i = 0; i < 5; i++) {
        float *at = (float *)(w->entity[i] + 0xEC);
        at[0] += 1.0f + (t % 500 == 0 ? (float)(draw(w) % 100) : 0);
        uint32_t bits; memcpy(&bits, at, 4);
        w->check += (bits + 1) * 0xCB5;
    }
    return 1;
}

static void both(int steps)
{
    while (steps--) {
        const uint32_t host_check = world[0].check;
        clock_ms += 50;
        step(0, host_check);
        step(1, host_check);
        module[0]->frame();
        module[1]->frame();
    }
}

// Steps until both players have read something new, at most `most`.
static int steps_until_told(int most)
{
    const int a = world[0].bold, b = world[1].bold;
    int n = 0;
    while (n < most && (world[0].bold == a || world[1].bold == b)) both(1), n++;
    return n;
}

// How often a line that begins like this is in one copy's file, after its last headline. The file is written by a thread of its own.
static const char *table = "changes";
static int lines_in(int side, const char *begin)
{
    static char text[1 << 20];
    char name[64], *at;
    FILE *f = NULL;
    size_t n = 0;
    int count = 0;
    sprintf_s(name, sizeof(name), "build\\sync-test\\%d-sync-%s.csv", side, table);
    for (int i = 0; i < 100 && !n; i++) {
        Sleep(20);
        if (fopen_s(&f, name, "rb") || !f) continue;
        n = fread(text, 1, sizeof(text) - 1, f);
        fclose(f);
    }
    text[n] = 0;
    for (char *next = at = text; (next = strstr(next, "level ")) != NULL; next++) at = next;
    while ((at = strchr(at, '\n')) != NULL && *++at) count += !strncmp(at, begin, strlen(begin));
    return count;
}
static void forget_file(int side) { char name[64]; sprintf_s(name, sizeof(name), "build\\sync-test\\%d-sync-%s.csv", side, table); Sleep(60); remove(name); }

static void wait_ms(int ms) { for (; ms > 0; ms -= 16) { clock_ms += 16; module[0]->frame(); module[1]->frame(); } }

// A PC that is busy for so long (its graphics device is gone, say) runs nothing at all; the other one goes on drawing. Then both have a step.
static void busy_for(int side, int ms)
{
    for (; ms > 0; ms -= 16) clock_ms += 16, module[!side]->frame();
    both(1);
}

static const char *picture(int side) // what is on this PC's screen in the next picture; "" when it is nothing of ours
{
    World *w = &world[side];
    *w->text = 0, w->drawn_well = 1;
    if (w->hooked_warning(0) != w->warning || !w->drawn_well) return "drawn in a wrong way";
    return w->text;
}
#define LINE(side, what) (!strcmp(picture(side), what))
#define STALL(side, what) (strstr(world[side].stall, what) != NULL)

// Twenty seconds with some waiting. odd: also with everything that only this PC knows of. What went to the other PC, as one number.
static uint32_t evening(int odd)
{
    start_level(40);
    world[0].said = world[1].said = 0;
    for (int i = 0; i < 8; i++) {
        World *w = &world[i & 1];
        both(40);
        w->wait_client = 1;
        if (odd) w->behind = !w->behind, w->longest = 7000 + i, w->silence = 1500, w->pool[DISPLAY].value.i[0] = i % 3;
        wait_ms(1600);
        if (odd) picture(0), picture(1);
        w->wait_client = 0;
        both(1);
        w->behind = w->silence = 0;
    }
    both(20);
    return world[0].said * 31 + world[1].said + world[0].check * 7 + world[1].check * 5 + world[0].seed + world[1].seed;
}

static int frame_of(int side)
{
    const char *s = strstr(status(side, "sync"), "frame ");
    return s ? atoi(s + 6) : 0;
}

int main(int argc, char **argv)
{
    talk = argc > 1 && !strcmp(argv[1], "-v");
    CreateDirectoryW(L"build", NULL);
    CreateDirectoryW(L"build\\sync-test", NULL);
    for (int s = 0; s < 2; s++) {
        World *w = &world[s];
        w->paused_at = &w->paused; w->running_at = &w->running;
        static const char *const *def[2] = {&names[1], &names[2]};
        w->weapons[1] = (const uint8_t *)def[0]; w->weapons[2] = (const uint8_t *)def[1];
        default_settings(w);
        w->uses_fma = !s; // the two PCs have different processors
        module[s]->install();
    }
    check(!world[0].uses_fma && !world[1].uses_fma, "no FMA on either PC");
#define BOTH(text) (!strcmp(status(0, "sync"), text) && !strcmp(status(1, "sync"), text))

    printf("equal games\n");
    start_level(1); both(400);
    check(BOTH("ok"), "equal games are ok");
    check(world[0].executed == 400 && world[1].executed == 400, "every step reaches the game");
    check(!strcmp(status(0, "stall_ms"), "0") && !strcmp(status(1, "sync_frames"), "400"), "no stall, 400 steps");
    check(world[1].sent == 40 && world[0].sent == 0, "a report each 10 steps, no answers");
    check(strstr(status(0, "settings"), "NOT compared") != NULL, "says that settings were not compared");

    printf("one extra random draw on the joiner's PC\n");
    start_level(2); both(101);
    int t = world[0].sv_time / 50 + 1;
    draw(&world[1]); both(60);
    check(frame_of(0) == t && frame_of(1) == t && strstr(status(1, "sync"), "(random numbers)"), "both name the exact step and the random numbers");
    check(world[0].sent == 3, "one answer each for random numbers, check number and position");
    check(world[0].bold == 2 && world[1].bold == 2, "two lines on both screens");
    printf("the same on a line that loses 70 of 100 messages\n");
    loss = 70;
    start_level(12); both(101); t = world[0].sv_time / 50 + 1;
    draw(&world[1]); both(300);
    check(frame_of(0) >= t && frame_of(0) - t <= 60 && !strcmp(status(0, "sync"), status(1, "sync")), "both agree on a step soon after");
    loss = 0;

    printf("health, weapon\n");
    start_level(3); both(57); t = world[0].sv_time / 50 + 1;
    *(int32_t *)(world[0].entity[1] + 0x16C) = 60; both(30);
    check(frame_of(0) == t && frame_of(1) == t && strstr(status(1, "sync"), "(health)"), "different health, exact step");
    start_level(4); both(33); t = world[0].sv_time / 50 + 1;
    *(uint32_t *)(world[1].client[0] + 0x330) = 0x1002; both(30);
    check(frame_of(0) == t && frame_of(1) == t && strstr(status(0, "sync"), "(weapon)"), "different weapon, exact step");

    printf("an AI character stands elsewhere\n");
    start_level(5); both(41);
    *(float *)(world[1].entity[3] + 0xF0) += 0.5f; *(float *)(world[1].entity[3] + 0xEC) += 0.5f; both(1); t = world[0].sv_time / 50 + 1; both(1);
    check(frame_of(1) == t && strstr(status(1, "sync"), "(check number)"), "the joiner sees it at once");
    check(frame_of(0) == t, "the host knows with the same step");

    printf("an object is removed on one PC only\n");
    forget_file(0); forget_file(1);
    start_level(8); both(20);
    for (int s = 0; s < 2; s++) { *(uint32_t *)(world[s].entity[5] + 0x1E8) = 77u << 16 | 9; memset(world[s].entity[6], 0, 0x2A0); *(uint16_t *)(world[s].entity[6] + 0x146) = 2; world[s].used[6] = 1; world[s].objects = 7; }
    both(10);
    char line[80];
    const int made = world[0].sv_time - 9 * 50;
    sync_note_text_0(1, "sl 5 77,x\n"), sync_note_text_1(1, "sl 5 77,x\n");
    for (int s = 0; s < 2; s++) *(uint32_t *)(world[s].entity[5] + 0x1E8) = 77u << 16;
    both(10);
    check(BOTH("ok"), "what comes and goes on both is no difference");
    t = world[0].sv_time / 50 + 1;
    world[1].used[5] = 0; both(30);
    check(frame_of(0) == t && frame_of(1) == t && strstr(status(1, "sync"), "(which objects exist)"), "both name the exact step");
    sprintf_s(line, sizeof(line), "%d,made,6,0,0,0,0,script_origin", made);
    check(lines_in(0, line) == 1 && lines_in(1, line) == 1, "the new object is in both diaries");
    sprintf_s(line, sizeof(line), "%d,waits for sound,5,3,", made);
    check(lines_in(0, line) == 1 && lines_in(1, line) == 1, "so is the start of a sound");
    sprintf_s(line, sizeof(line), "%d,text,1,0,0,0,0,sl 5 77 x ", made + 9 * 50);
    check(lines_in(0, line) == 1 && lines_in(1, line) == 1, "and the player's text, without what would break the table");
    sprintf_s(line, sizeof(line), "%d,sound over,5,3,", made + 10 * 50);
    check(lines_in(0, line) == 1 && lines_in(1, line) == 1, "and the end of the sound");
    sprintf_s(line, sizeof(line), "%d,gone,5,3,", t * 50);
    check(lines_in(0, line) == 0 && lines_in(1, line) == 1, "only the joiner's diary has the removed one");
    check(lines_in(0, "level") == 0 && lines_in(0, "") == 4, "one diary per level, nothing else in it");
    start_level(9); both(20);
    for (int s = 0; s < 2; s++) *(uint16_t *)(world[s].entity[5] + 0x146) = 3; // removed, and its place taken in the same step
    both(20); draw(&world[1]); both(30);
    sprintf_s(line, sizeof(line), "%d,gone,5,3,", (t = world[0].sv_time - 49 * 50));
    check(lines_in(0, line) == 1, "an object whose place was taken at once: gone");
    sprintf_s(line, sizeof(line), "%d,made,5,3,", t);
    check(lines_in(0, line) == 1, "and made");

#define SINCE(ms) (sync_differs_since_0() == (ms) && sync_differs_since_1() == (ms))
#define TOLD (world[0].bold + world[1].bold)
    printf("only the check number, once: the playtest of 2026-12-23\n");
    start_level(30); both(100);
    int told = TOLD, quiet[2] = {world[0].harmless, world[1].harmless};
    t = world[0].sv_time / 50 + 1;
    world[0].check += 276309; both(1);
    check(frame_of(0) == t && frame_of(1) == t && strstr(status(0, "sync"), "(check number)") && !strcmp(status(0, "sync"), status(1, "sync")), "the status of both shows it, with the exact step");
    check(strstr(status(0, "sync"), "nothing else differs") != NULL, "and that it is only that");
    both(400);
    check(TOLD == told, "the players are never told");
    check(SINCE(0) && world[0].check == world[1].check, "checkpoints after it stay allowed, with the same number on both PCs");
    check(world[0].harmless == quiet[0] + 1 && world[1].harmless == quiet[1] + 1, "both logs say once that it is over");
    check(!strncmp(status(0, "sync"), "first-diff at frame", 19) && frame_of(0) == t && frame_of(1) == t, "a test still sees it");
    check(strstr(status(0, "sync_jumps"), "by 276309 = 99 x 2791") && !strcmp(status(0, "sync_jumps"), status(1, "sync_jumps")), "its size, as a multiple too");
    world[0].checkpoint = world[1].checkpoint = world[0].sv_time - 1000;
    both(20); world[1].key = 1; both(20); world[1].key = 0;
    check(world[0].loaded == world[0].checkpoint, "who presses the key all the same goes back to the last checkpoint, also one from after the jump");
    world[0].checkpoint = world[1].checkpoint = 0;

    printf("the same on a line that loses 70 of 100 messages\n");
    start_level(31); both(100); told = TOLD; loss = 70;
    world[1].check += 276309; both(600); loss = 0;
    check(TOLD == told && SINCE(0) && world[0].check == world[1].check, "nobody is told, checkpoints are allowed");
    check(!strcmp(status(0, "sync"), status(1, "sync")) && strstr(status(0, "sync"), "nothing else differs"), "both say the same");

    printf("five single jumps\n");
    start_level(32); both(100); told = TOLD;
    for (int i = 0; i < 5; i++) world[i & 1].check += 2791 * (7 + i), both(90 + 13 * i);
    check(TOLD == told && SINCE(0) && !strncmp(status(1, "sync_jumps"), "5, ", 3), "far apart: nobody is told");
    script = other_answer_script; both(400); script = NULL; both(80);
    check(TOLD == told && SINCE(0), "a script that gets another answer four times a second: nobody is told");
    check(!strncmp(status(0, "sync"), "first-diff", 10) && !strcmp(status(0, "sync"), status(1, "sync")), "the status does");

    printf("a film in the corner ends 0.3 s earlier on one PC\n");
    table = "settings"; forget_file(0); forget_file(1);
    film_ends = -1;
    start_level(33); script = film_script; both(100); told = TOLD;
    film_ends = world[0].sv_time + 500; both(200);
    check(TOLD == told && SINCE(0), "nobody is told");
    check(strstr(status(0, "sync_jumps"), "2, the last") && strstr(status(0, "sync_jumps"), "-276309 = -99 x 2791"), "one jump there and one back");
    for (int s = 0; s < 2; s++) {
        sprintf_s(line, sizeof(line), "%d,write,49,cg_cinematicCanPause,0", film_ends + s * 300);
        check(lines_in(s, line) == 1, "the first setting is in the file, with its time");
        sprintf_s(line, sizeof(line), "%d,write,50,cg_cinematicFullScreen,1", film_ends + s * 300);
        check(lines_in(s, line) == 1, "and the second one: 49 + 50 = 99");
        check(lines_in(s, "0,read,") == 1, "what was read while loading");
        sprintf_s(line, sizeof(line), "%d,read uncounted,0,cg_fov,%s", film_ends, s ? "65" : "80");
        check(lines_in(s, line) == 1, "a read that the game does not count is marked");
        sprintf_s(line, sizeof(line), "%d,step,", film_ends);
        check(lines_in(s, line) == 1, "the check number of each step");
        check(!world[s].wrong, "the recorder's numbers are the game's");
    }
    Sleep(100); // both files stay for tools/settings-diff.js
    CopyFileA("build\\sync-test\\0-sync-settings.csv", "build\\sync-test\\film-host.csv", FALSE);
    CopyFileA("build\\sync-test\\1-sync-settings.csv", "build\\sync-test\\film-joiner.csv", FALSE);
    script = NULL; table = "changes";

    printf("somebody stands elsewhere: a jump in every step\n");
    for (int bad = 0; bad < 2; bad++) {
        start_level(34 + bad); both(200); loss = 70 * bad;
        t = world[0].sv_time;
        *(float *)(world[1].entity[3] + 0xF0) += 0.5f; *(float *)(world[1].entity[3] + 0xEC) += 0.5f;
        const int steps = steps_until_told(200);
        printf("  told after %d ms\n", steps * 50);
        check(steps <= (bad ? 100 : 40), bad ? "both are told, also on the bad line" : "both are told within 2 s");
        both(100); loss = 0; both(20);
        check(SINCE(t + 50) && !strcmp(status(0, "sync"), status(1, "sync")) && !strstr(status(0, "sync"), "nothing else"), "checkpoints count only from before it began, the same on both");
    }
    printf("random numbers: told as before\n");
    start_level(36); both(200); t = world[0].sv_time;
    draw(&world[0]);
    check(steps_until_told(200) <= 20 && SINCE(t), "at once");

    printf("a single jump, later a real difference\n");
    start_level(37); both(100); told = TOLD;
    world[0].check += 276309; both(200);
    check(TOLD == told, "not told yet");
    world[0].checkpoint = world[1].checkpoint = world[0].sv_time - 2000; // after the jump
    t = world[0].sv_time;
    draw(&world[1]);
    check(steps_until_told(200) <= 20 && SINCE(t) && strstr(status(0, "sync"), "(random numbers)") && !strcmp(status(0, "sync"), status(1, "sync")), "told, and it began with the real one");
    world[0].loaded = 0; world[0].key = 1; both(5); world[0].key = 0;
    check(world[0].loaded == world[0].checkpoint, "back to the checkpoint in between");
    start_level(38); both(100);
    t = world[0].sv_time;
    world[0].check += 276309; both(20); draw(&world[1]);
    check(steps_until_told(200) <= 20 && SINCE(t) && strstr(status(1, "sync"), "(check number)"), "soon after the jump: it may have begun with the jump, so a checkpoint in between does not count");
    world[0].checkpoint = world[1].checkpoint = 0;
    both(100);
    start_level(39); both(1);
    check(!strcmp(status(0, "sync_jumps"), "0") && !strcmp(status(1, "sync_jumps"), "0"), "a new level has not jumped yet");
    both(99); world[0].check += 276309; both(200);
    t = world[0].sv_time;
    loss = 100; draw(&world[1]); both(40); loss = 0; both(40); // the reports of the first two seconds get lost
    check(strstr(status(0, "sync"), "nothing else") == NULL && sync_differs_since_0() <= t + 500 && SINCE(sync_differs_since_0()), "reports lost just then: a checkpoint made after the soldiers parted does not count");

    printf("different from the start; restart; time going back\n");
    start_level(6); world[1].check += 5; both(50);
    check(BOTH("ok") && !strcmp(status(0, "sync_start"), "different") && !strcmp(status(1, "sync_start"), "different"), "a different start is told, then ok");
    start_level(6); both(50);
    check(BOTH("ok") && !strcmp(status(0, "sync_start"), "same") && !strcmp(status(0, "sync_frames"), "1"), "the same level again starts afresh");

    printf("stalls and pause\n");
    world[0].wait_client = 1; wait_ms(1600); world[0].wait_client = 0; both(20);
    check(!strcmp(status(0, "stalls"), "1") && atoi(status(0, "stall_ms")) >= 1600 && atoi(status(0, "stall_ms")) < 1700, "one stall of 1.6 s");
    world[1].paused.value = 1; wait_ms(1500);
    check(world[1].paused.value == 1, "a short pause is left alone");
    wait_ms(700);
    check(world[1].paused.value == 0, "a long pause is ended");
    both(5);
    world[0].wait_load = world[1].wait_load = 1; world[1].paused.value = 1; wait_ms(9000);
    check(world[1].paused.value == 1 && !strcmp(status(0, "stalls"), "2"), "loading is neither a pause nor a stall");
    world[1].paused.value = 0;

    printf("why the game waits: the log\n");
    start_level(41); both(50);
    world[0].pool[DISPLAY].value.i[0] = 0, world[1].pool[DISPLAY].value.i[0] = 1;
    world[0].behind = 1; module[0]->frame(); both(1); // Alt+Tab: one more step runs, then the graphics device is gone
    world[1].silence = 16; busy_for(0, 640);
    check(STALL(0, "sync: stall of 690 ms") && STALL(0, ": this copy is busy;") && STALL(0, "; our window went behind another one 740 ms ago; display mode fullscreen;"), "the host has left the window");
    check(STALL(1, "sync: stall of 690 ms") && STALL(1, ": no new step from the host;") && STALL(1, "; our window was in front; display mode windowed (no border); longest silence of the partner 16 ms"), "at the joiner's it is the host");
    both(100); busy_for(0, 640);
    check(STALL(0, "; our window was behind another one; display"), "still behind, but that was long before this stall");
    both(20); clock_ms += 1000; world[0].behind = 0; module[0]->frame(); clock_ms += 700; both(1);
    check(STALL(0, "sync: stall of 1750 ms") && STALL(0, "; our window came to the front 750 ms ago; display"), "he comes back");
    both(20); clock_ms += 300; world[0].behind = 1; module[0]->frame(); clock_ms += 300; world[0].behind = 0; module[0]->frame(); clock_ms += 16; both(1);
    check(STALL(0, "; our window came to the front 66 ms ago (2 changes); display"), "away and back in one go");
    both(20); busy_for(0, 320);
    check(STALL(0, "; our window was in front; display"), "nothing of it is left at the next stall");
    both(20); world[0].behind = 1; clock_ms += 640; both(1);
    check(STALL(0, "; our window went behind another one 0 ms ago;"), "also when only the step itself sees it");
    world[0].behind = 0; both(20);
    world[1].longest = 7012; world[1].silence = 40; busy_for(0, 640);
    check(STALL(1, "; longest silence of the partner 7012 ms"), "the line was silent");
    both(20); busy_for(0, 640);
    check(STALL(1, "; longest silence of the partner 40 ms"), "each stall has its own silence");
    world[0].pool[DISPLAY].value.i[0] = 3; busy_for(0, 640);
    check(STALL(0, "; display mode ?;"), "a mode that is not in the game's list");
    world[0].pool[DISPLAY].value.i[0] = -1; both(20); busy_for(0, 640);
    check(STALL(0, "; display mode ?;"), "nor is this one");
    world[0].pool[DISPLAY].value.i[0] = 0; world[0].pool[DISPLAY].name = "r_other"; both(20); busy_for(0, 640);
    check(STALL(0, "; display mode ?;"), "no such setting");
    world[0].pool[DISPLAY].name = "r_displayMode"; both(20);
    check(BOTH("ok"), "and the games are the same all the time");

    printf("why the game waits: the screen\n");
    start_level(42); both(50);
    for (int s = 0; s < 2; s++) world[s].silence = 200, world[s].warning = 0;
    check(LINE(0, "") && LINE(1, ""), "nothing while all goes well");
    world[0].wait_client = 1; wait_ms(900);
    check(LINE(0, "") && LINE(1, ""), "nor in a short stall");
    wait_ms(120);
    check(LINE(0, "Waiting for the other PC ...") && LINE(1, "Waiting for the other PC ..."), "after a second both read it");
    world[1].silence = 1200;
    check(LINE(0, "Waiting for the other PC ...") && LINE(1, "The connection is slow ..."), "nothing at all comes from the other PC");
    world[1].silence = -1;
    check(LINE(1, "Waiting for the other PC ..."), "no link any more");
    world[1].silence = 200, world[0].wait_client = 0;
    check(LINE(0, "") && LINE(1, "Waiting for the other PC ..."), "this PC itself is the late one: it has nobody to wait for");
    const int newest = world[1].ring_index;
    world[1].ring[newest].time += 50;
    check(LINE(1, ""), "nor has the joiner when the next step is there");
    world[1].ring[newest].time -= 50;
    world[1].paused.value = 1;
    check(LINE(1, ""), "nor in his own pause");
    world[1].paused.value = 0;
    check(!LINE(1, ""), "(the pause is over)");
    world[1].server_id++;
    check(LINE(1, ""), "nor when the game already has the next level");
    world[1].server_id--;
    both(1);
    check(LINE(0, "") && LINE(1, ""), "gone with the next step");
    world[0].wait_client = 1; wait_ms(1600); world[0].warning = 0.25f;
    check(LINE(0, "Waiting for the other PC ..."), "the game's own answer stays what it is");
    world[0].wait_load = world[1].wait_load = 1;
    check(LINE(0, "") && LINE(1, ""), "while loading the game writes its own");
    wait_ms(1600);
    world[0].wait_load = world[1].wait_load = 0;
    check(LINE(0, "") && LINE(1, ""), "nor before the next level has begun");
    world[0].warning = 0, world[0].wait_client = 0;
    start_level(43); both(50);
    world[0].wait_client = 1; wait_ms(1600); world[0].running.value = 0;
    check(LINE(0, "") && LINE(1, "Waiting for the other PC ..."), "nor when the mission is over");
    world[0].running.value = 1, world[0].wait_client = 0;
    const uint32_t plain = evening(0);
    check(BOTH("ok") && evening(1) == plain && BOTH("ok"), "nothing of all this goes to the other PC or into the check number");
    for (int s = 0; s < 2; s++) world[s].silence = world[s].longest = 0, world[s].pool[DISPLAY].value.i[0] = 2;

    printf("the key counts in our window only\n");
    start_level(44); both(50); draw(&world[1]); both(60);
    const int began = world[0].restarts;
    world[0].behind = world[0].key = 1; both(3);
    check(world[0].restarts == began, "F9 in another window is not for us");
    world[0].behind = world[0].key = 0; both(1); world[0].key = 1; both(3); world[0].key = 0;
    check(world[0].restarts == began + 1, "in ours it is");
    world[0].restarts = began;

    printf("settings\n");
    #define VALUE(side, which) world[side].pool[which].value
    VALUE(0, FRICTION).f[0] = 1.2345678f; VALUE(0, SKILL).i[0] = VALUE(0, SKILL_1).i[0] = VALUE(1, SKILL_1).i[0] = 2; VALUE(0, GRAVITY).f[0] = 100;
    VALUE(0, RANGE).f[1] = 7000.1f; VALUE(0, SPECIALOPS).i[0] = 1;
    VALUE(1, CORPSES).i[0] = 4; VALUE(0, CORPSES).i[0] = 20;
    VALUE(1, KNOCKBACK).f[0] = 7; VALUE(1, SKILL_2).i[0] = 0; VALUE(1, HIDDEN).f[0] = 2;
    VALUE(0, PROLOGUE).i[0] = VALUE(1, PROLOGUE).i[0] = 1; // the launch writes it on both PCs, from its own message
    for (int s = 0; s < 2; s++) world[s].running.value = 0; // back in the lobby
    loss = 70; wait_ms(20000); loss = 0;
    check(!strcmp(status(1, "settings"), "3 from the host") && !strcmp(status(0, "settings"), "3 sent to the partner"), "the host's three changed settings arrive");
    start_level(20); both(60);
    check(VALUE(1, FRICTION).i[0] == VALUE(0, FRICTION).i[0] && VALUE(1, RANGE).i[1] == VALUE(0, RANGE).i[1], "the joiner has the host's numbers, to the last bit");
    check(VALUE(1, KNOCKBACK).f[0] == 1000, "what only the joiner had changed is standard again");
    check(VALUE(0, SKILL_2).i[0] == 2 && VALUE(1, SKILL_2).i[0] == 2 && VALUE(1, SKILL).i[0] == 2, "the host's difficulty for both players on both PCs");
    check(VALUE(1, CORPSES).i[0] == 20, "the host's number of bodies");
    check(VALUE(1, SPECIALOPS).i[0] == 0 && VALUE(1, HIDDEN).f[0] == 2, "the launch's settings and his own are left alone");
    check(VALUE(0, PROLOGUE).i[0] == 1 && VALUE(1, PROLOGUE).i[0] == 1, "and the Prologue stays the Prologue");
    check(BOTH("ok"), "equal");
    static const struct { uint32_t with; float friction, range; int corpses; const char *what; } foul[] = { // a host whose program is broken or means harm
        {0x49F42400, 1, 3000, 16, "2000000: outside the limits of all three"}, {0xC9F42400, 1, 3000, 16, "-2000000"}, {0x7FC00000, 1, 3000, 16, "not a number"}, {0xFFFFFFFF, 1, 3000, 16, "-1, and not a number"},
        {17, 0, 0, 17, "17 bodies: possible"} };
    for (int i = 0; i < ARRAYSIZE(foul); i++) {
        spoil = 2 + i * 2, spoil_with = foul[i].with;
        for (int s = 0; s < 2; s++) world[s].running.value = 0;
        wait_ms(3000);
        start_level(24 + i); both(2);
        check(fabsf(VALUE(1, FRICTION).f[0] - foul[i].friction) < 1e-6f && fabsf(VALUE(1, RANGE).f[0] - foul[i].range) < 1e-6f && VALUE(1, CORPSES).i[0] == foul[i].corpses, foul[i].what);
    }
    spoil = 0;
    for (int s = 0; s < 2; s++) world[s].running.value = 0;
    wait_ms(3000);
    start_level(30); both(60);
    const int lines = world[1].bold;
    VALUE(1, SKILL_1).i[0] = VALUE(1, SKILL).i[0] = 0; VALUE(1, FRICTION).f[0] = 9; both(30);
    check(BOTH("ok") && VALUE(1, SKILL_1).i[0] == 2 && VALUE(1, FRICTION).i[0] == VALUE(0, FRICTION).i[0], "a change on one PC between two steps is put back");
    check(!strncmp(status(1, "settings_put_back"), "3, last", 7) && world[1].bold == lines + 1, "and told, once");
    VALUE(1, VIEW).f[0] = 35; both(30); // the drawing has finished player two's zoom
    check(BOTH("ok") && world[0].view_in_step == 65 && world[1].view_in_step == 65, "his zoom: a step sees the same number on both PCs");
    check(VALUE(1, VIEW).f[0] == 35 && VALUE(0, VIEW).f[0] == 65, "and his picture keeps the zoom");
    check(!strncmp(status(1, "settings_put_back"), "3, last", 7), "nothing was put back for it");
    sync_checkpoint_settings_0(1), sync_checkpoint_settings_1(1);
    check(VALUE(1, VIEW).f[0] == 65 && VALUE(0, VIEW).f[0] == 65, "a checkpoint in the middle of a zoom: both files get the same number");
    sync_checkpoint_settings_0(0), sync_checkpoint_settings_1(0);
    check(VALUE(1, VIEW).f[0] == 35 && VALUE(0, VIEW).f[0] == 65, "and the picture stays as it is");
    both(2);
    check(BOTH("ok") && VALUE(1, VIEW).f[0] == 35, "and the game goes on");
    script = script_view; both(1); script = NULL; both(30);
    check(BOTH("ok") && VALUE(0, VIEW).f[0] == 65 && VALUE(1, VIEW).f[0] == 65, "a script sets the number: for both pictures");
    VALUE(0, VIEW).f[0] = 35; both(2);
    _mm_setcsr(0xFFC0); both(1);
    check(world[0].math_in_step == 0x1F80 && world[1].math_in_step == 0x1F80, "rounding is right inside the step");
    VALUE(1, WIDE).i[0] = 0;
    check(!strcmp(world[1].hooked_getdvar("widescreen", ""), "1") && VALUE(1, WIDE).i[0] == 0 && !strcmp(world[1].hooked_getdvar("specialops", ""), "0"), "scripts see a wide screen, the game its own");
    start_level(21); both(33);
    check(VALUE(0, VIEW).f[0] == 65 && world[0].view_in_step == 65, "no zoom is left in the next level");
    check(VALUE(0, KNOCKBACK).f[0] == 400 && VALUE(1, KNOCKBACK).f[0] == 400, "what the level's scripts set while loading stays");
    t = world[0].sv_time / 50 + 1;
    fake_script_setting = 1; both(1); fake_script_setting = 0; both(30);
    check(frame_of(0) == t + 1 && frame_of(1) == t + 1 && strstr(status(1, "sync"), "(settings)"), "a setting that a script changed on one PC only");

    printf("starting again together\n");
    start_level(22); both(40);
    world[1].key = 1; both(5); world[1].key = 0; both(5);
    check(!world[0].restarts && !world[1].restarts, "the key does nothing while all is well");
    draw(&world[1]); both(40);
    loss = 70; world[1].key = 1; both(3); world[1].key = 0; both(150); loss = 0;
    check(world[0].restarts == 1 && world[1].restarts == 0, "the joiner's key: the host starts again, once");
    start_level(23); both(120);
    check(BOTH("ok") && !strcmp(status(0, "sync_repair"), "the same again after the restart") && !strcmp(status(1, "sync_repair"), status(0, "sync_repair")), "then both are the same again");
    draw(&world[0]); both(40); world[0].key = 1; both(20); world[0].key = 0;
    check(world[0].restarts == 2 && world[1].restarts == 0, "the host's key");

    printf("rubbish from the network\n");
    start_level(7); both(20);
    for (int i = 0; i < 200000; i++) {
        uint8_t m[1100];
        const int n = rand() % (int)sizeof(m);
        for (int k = 0; k < n; k++) m[k] = (uint8_t)rand();
        if (i & 1 && n >= 12) { memcpy(m, "CW3S", 4); m[4] = 4; m[5] = (uint8_t)(1 + i / 2 % 7); m[7] &= 63; *(int32_t *)(m + 8) = 8; } // right head, another level
        sync_on_side_0(m, n); sync_on_side_1(m, n);
    }
    sync_on_side_0(NULL, 5); both(20);
    check(BOTH("ok"), "rubbish changes nothing");
    for (int i = 0; i < 200000; i++) { // the right level too: it may say what it wants, but nothing breaks
        uint8_t m[1000];
        const int kind = 1 + i % 7, n = kind == 1 ? 12 + rand() % 250 * 4 : 12 + rand() % 45 * 4;
        for (int k = 0; k < n; k++) m[k] = rand() & 3 ? 0 : (uint8_t)rand();
        memcpy(m, "CW3S", 4); m[4] = 4; m[5] = (uint8_t)kind; m[6] &= 7; m[7] = (uint8_t)(rand() % 11); *(int32_t *)(m + 8) = 7;
        if (kind != 6) sync_on_side_0(m, n), sync_on_side_1(m, n);
    }
    both(50);

    world[1].active = 0; module[1]->frame();
    check(VALUE(1, CORPSES).i[0] == 4, "his own number of bodies after the session");
    module[0]->stop(); module[1]->stop();
    printf("%d checks, %d failed\n", checks, failed);
    return failed != 0;
}
#endif
