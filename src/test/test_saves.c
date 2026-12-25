// Tests src/saves.c without the game: two copies of it, the host's and the joiner's, each with a small stand-in for the game that
// saves, loads, restarts and changes the mission as docs/re/SAVES-MISSIONS.md says. Both run the same steps of 50 ms.
// build.cmd compiles this file three times: with COPY=0, with COPY=1, and as the test itself.
#include <windows.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

enum { PROFILE = 0x717C, STATS = 0x4005, FULL = 1024 * 1024 };
typedef struct { char head[0x10]; union { int i; const char *s; } value; } Setting; // the start of a game setting
typedef struct { __declspec(align(8)) char data[0x500]; } Slot;                  // a checkpoint's slot. What it holds is elsewhere: here only its time, at both ends
#define AT(slot, offset) (*(int *)((char *)(slot) + (offset)))
#define ROOM_OF(slot) (*(char **)((char *)(slot) + 0x480))
enum { S_ID = 0x0C, S_SIZE = 0x44C, S_OVERFLOW = 0x4B5, S_STATE = 0x4C0 };
typedef struct { int time, server_id; char message[40]; } Entry;

typedef struct { // one PC
    uint8_t coop, host, asked;
    char slots[2 * 0x2670], profile[PROFILE], stats[STATS], guest[PROFILE], next_map[64], map[64], won[64];
    int health[2 * 0x2A0 / 4], client_state, server_id, newest, time, exit_requested, exit_success, exit_failed, exit_time, exit_fade, reload_time;
    uint32_t seed, hash;
    Entry ring[20];
    Slot memory[2], *committed, *current;
    int recent, direct, ids, junk; // a load was at that time; a savegame() came in between; the last number given; loads of a slot that is not whole
    Setting mode, name, *mode_at, *name_at;
    struct { char name[32], value[64]; } setting[16];
    struct { int checkpoints, names, profiles, stats, cloud, achievements; } disk; // what the game has written
    struct { int failed, dead, loads, restarts, commands; } own;                  // the game's own functions that were called
    int restarts, loads, launches, waiting, differs_since, dev, argc, texts_noted;
    const char *argv[8];
    char queue[16][160], status[32][2][256];
    int queued;
    const uint8_t *message; // being read
    void *hook[32];
    const char *hook_name[32];
} World;
extern World world[2];
extern ULONGLONG clock_ms;
void game_restart(int side, int from_save);
void game_launch(int side);
void game_send_launch(int side);
void game_note_name(int side);
extern const char *missing; // this place in the game looks different
void test_log(int side, const char *text);

#ifdef COPY
#define J2(a, b) a##b
#define J1(a, b) J2(a, b)
#define N(a) J1(a, COPY)
#define mod_saves N(mod_saves_)
#define saves_back_to_checkpoint N(saves_back_to_checkpoint_)
#define sync_differs_since N(sync_differs_since_)
#define sync_note_text N(sync_note_text_)
#define parts_over N(parts_over_)
#define game_at N(game_at_)
#define game_data_at N(game_data_at_)
#define hook_install N(hook_install_)
#define hook_call_site N(hook_call_site_)
#define hook_result_text N(hook_result_text_)
#define cfg_int N(cfg_int_)
#define dvar_set N(dvar_set_)
#define dvar_get N(dvar_get_)
#define con_exec N(con_exec_)
#define con_command N(con_command_)
#define con_argc N(con_argc_)
#define con_argv N(con_argv_)
#define status_set N(status_set_)
#define log_printf N(log_printf_)
#define GetTickCount64() clock_ms
#define GetModuleFileNameA(module, name, size) ((void)(module), (DWORD)(strcpy_s(name, size, "build\\saves-test\\iw5sp.exe"), 25))
#include "../saves.c"
#define ME (&world[COPY])

int cfg_int(const char *key, int fallback) { return !strcmp(key, "dev") ? ME->dev : fallback; }
int sync_differs_since(void) { return ME->differs_since; }
void sync_note_text(int client, const char *text) { (void)client, (void)text; ME->texts_noted++; }
void parts_over(const char *map) { strcpy_s(ME->won, 64, map); }
int con_argc(void) { return ME->argc; }
const char *con_argv(int i) { return i < ME->argc ? ME->argv[i] : ""; }
void con_exec(const char *text) { if (ME->queued == 16) { printf("too many commands\n"); exit(2); } strcpy_s(ME->queue[ME->queued++], 160, text); }
const char *hook_result_text(HookResult r) { (void)r; return ""; }
const char *dvar_get(const char *name)
{
    for (int i = 0; i < 16; i++) if (!strcmp(ME->setting[i].name, name)) return ME->setting[i].value;
    return "";
}
void dvar_set(const char *name, const char *value)
{
    int i = 0;
    while (i < 15 && *ME->setting[i].name && strcmp(ME->setting[i].name, name)) i++;
    strcpy_s(ME->setting[i].name, 32, name);
    strcpy_s(ME->setting[i].value, 64, value);
}
static void remember(const char *name, void *function)
{
    int i = 0;
    while (i < 31 && ME->hook_name[i] && strcmp(ME->hook_name[i], name)) i++;
    ME->hook_name[i] = name;
    ME->hook[i] = function;
}
void con_command(const char *name, void (*run)(void)) { remember(name, (void *)run); }
void status_set(const char *key, const char *format, ...)
{
    va_list ap;
    int i = 0;
    while (i < 31 && *ME->status[i][0] && strcmp(ME->status[i][0], key)) i++;
    strcpy_s(ME->status[i][0], 256, key);
    va_start(ap, format);
    _vsnprintf_s(ME->status[i][1], 256, _TRUNCATE, format, ap);
    va_end(ap);
}
void log_printf(const char *format, ...)
{
    char text[1000];
    va_list ap;
    va_start(ap, format);
    _vsnprintf_s(text, sizeof(text), _TRUNCATE, format, ap);
    va_end(ap);
    test_log(COPY, text);
}

// ---- the game's functions
static char g_stay(const char *name) { (void)name; return 0; }
static void g_save_name(const char *name) { (void)name; ME->disk.names++; }
static void g_write_profile(int controller) { (void)controller; ME->disk.profiles++; }
static char g_write_stats(int storage, const char *name, const void *data, int size) { (void)name, (void)data, (void)size; if (storage == 1) ME->disk.cloud++; else ME->disk.stats++; return 1; }
static void g_achievement(const char *name) { (void)name; ME->disk.achievements++; }
static void *g_own_value(void *out, int controller, const char *field) { (void)controller, (void)field; return memcpy(out, "own", 4); }
static void *g_guest_value(void *out, const char *field) { (void)field; return memcpy(out, "guest", 6); }
static void g_failed(void) { ME->own.failed++; }
static void g_dead(void) { ME->own.dead++; }
static void g_command(int client, const char *text) { (void)client, (void)text; ME->own.commands++; }
static char g_fill(const char *request, int checksum, char *slot) // 1465A0
{
    const int size = *(const int *)request;
    (void)checksum;
    AT(slot, S_STATE) = 1;
    slot[S_OVERFLOW] = size > FULL;
    ME->recent = -3000;
    memset(ROOM_OF(slot), 0, 8); // what was there is lost
    if (size > FULL) return 0;
    AT(slot, S_SIZE) = size;
    AT(slot, S_ID) = AT(request, 0x180);
    AT(slot, S_STATE) = 2;
    memcpy(ROOM_OF(slot), &ME->time, 4), memcpy(ROOM_OF(slot) + size - 4, &ME->time, 4);
    return 1;
}
static char g_commit_later(char *slot, int id) // 1790B0
{
    (void)id;
    if (AT(slot, S_STATE) != 2) return 0;
    Slot *const other = ME->committed;
    ME->committed = ME->current;
    ME->current = other;
    AT(ME->committed, S_STATE) = 3;
    game_note_name(COPY);
    return 1;
}
static char g_commit_at_once(char *slot) { ME->direct = 1; return g_commit_later(slot, 0); } // 179190
static void g_map_restart(int from_save, int full) { (void)full; game_restart(COPY, from_save); }
static void map_restart_now(int from_save)
{
    for (int i = 0; i < 32; i++) if (ME->hook_name[i] && !strcmp(ME->hook_name[i], "SV_MapRestart")) { ((void (*)(int, int))ME->hook[i])(from_save, 0); return; }
    g_map_restart(from_save, 0);
}
static void g_fast_restart(void) { ME->own.restarts++; map_restart_now(0); }
static void g_load(int keep, int restart) { (void)keep, (void)restart; ME->own.loads++; map_restart_now(ME->committed != NULL); }
static void g_launch(int client) { (void)client; game_launch(COPY); }
static void g_check_exit(void) // 134D60: fades out, then sets the time
{
    if (!ME->exit_requested || ME->mode.value.i == 2) return;
    ME->exit_requested = 0;
    ME->exit_success = 1;
    ME->exit_time = ME->time + ME->exit_fade;
}
static int g_pending(const char *name, const char *text, const char *picture, int type, int flags, uint8_t quiet) { (void)name, (void)text, (void)picture, (void)type, (void)flags, (void)quiet; return 7; }
static void g_send_launch(void) { game_send_launch(COPY); }
static int in_the_lobby;
static void g_on_launch(int client, void *from, void *msg) { (void)client, (void)from, (void)msg; in_the_lobby++; }
static int g_byte(void *msg) { (void)msg; return *ME->message++; }
static int g_long(void *msg) { int v; (void)msg; memcpy(&v, ME->message, 4); ME->message += 4; return v; }
static char *g_string(void *msg, char *out, int size)
{
    (void)msg;
    strncpy_s(out, (size_t)size, (const char *)ME->message, _TRUNCATE);
    ME->message += strlen((const char *)ME->message) + 1;
    return out;
}

void *game_at(const char *name, uint32_t rva, const char *bytes)
{
    static const struct { const char *name; void *at; } all[] = {
        {"SV_SavesStayInMemory", (void *)g_stay}, {"SV_SetLastSaveName", (void *)g_save_name}, {"profile file", (void *)g_write_profile}, {"statistics file and cloud", (void *)g_write_stats},
        {"achievements", (void *)g_achievement}, {"Profile_GetGuestValue", (void *)g_guest_value}, {"profile values for scripts", (void *)g_own_value}, {"SV_FastRestart_f", (void *)g_fast_restart},
        {"Coop_LaunchMap", (void *)g_launch}, {"G_CheckExitLevel", (void *)g_check_exit}, {"missionfailed()", (void *)g_failed}, {"dead player", (void *)g_dead}, {"SV_LoadLastSave", (void *)g_load},
        {"ClientCommand", (void *)g_command}, {"SV_AddPendingSave", (void *)g_pending}, {"G_FillSaveSlot", (void *)g_fill}, {"SV_MapRestart", (void *)g_map_restart}, {"SaveMemory_CommitSlot", (void *)g_commit_later},
        {"SaveMemory_SwapAndCommit", (void *)g_commit_at_once}, {"MSG_ReadByte", (void *)g_byte},
        {"MSG_ReadLong", (void *)g_long}, {"MSG_ReadString", (void *)g_string}, {"Coop_SendLaunch", (void *)g_send_launch}, {"Coop_OnLaunch", (void *)g_on_launch} };
    static const char *const layout[] = { "a slot's number", "a slot's size", "a slot's memory", "a slot's overflow", "a slot's state", "a request's number", "the size of a slot" };
    (void)rva, (void)bytes;
    if (missing && !strcmp(missing, name)) return NULL;
    for (int i = 0; i < ARRAYSIZE(all); i++) if (!strcmp(all[i].name, name)) return all[i].at;
    for (int i = 0; i < ARRAYSIZE(layout); i++) if (!strcmp(layout[i], name)) return (void *)layout;
    printf("unknown function %s\n", name);
    exit(2);
}
void *game_data_at(const char *name, uint32_t rva, const char *bytes)
{
    World *w = ME;
    const struct { const char *name; void *at; } all[] = {
        {"coop_isActive", &w->coop}, {"profiles", w->profile}, {"statistics", w->stats}, {"client state", &w->client_state}, {"guest profile", w->guest}, {"coop_isHost", &w->host}, {"coop_slots", w->slots},
        {"player 1's health", w->health}, {"gameMode", &w->mode_at}, {"mapname", &w->name_at}, {"level_time", &w->time}, {"g_exitRequested", &w->exit_requested}, {"g_exitSuccess", &w->exit_success},
        {"g_exitFailed", &w->exit_failed}, {"g_exitTime", &w->exit_time}, {"g_exitFadeTime", &w->exit_fade}, {"g_failedReloadTime", &w->reload_time}, {"g_nextMapName", w->next_map},
        {"coop_serverId", &w->server_id}, {"coop_randomSeed", &w->seed}, {"restart asked for", &w->asked}, {"coop_stateHash", &w->hash}, {"save_committedSlot", &w->committed}, {"save_currentSlot", &w->current},
        {"Coop_frameRing", w->ring}, {"Coop_frameRingIndex", &w->newest} };
    (void)rva, (void)bytes;
    if (missing && !strcmp(missing, name)) return NULL;
    for (int i = 0; i < ARRAYSIZE(all); i++) if (!strcmp(all[i].name, name)) return all[i].at;
    printf("unknown data %s\n", name);
    exit(2);
}
char N(g_fill_)(const char *request, int checksum, char *slot) { return g_fill(request, checksum, slot); }
void N(g_fast_restart_)(void) { g_fast_restart(); }
char N(g_commit_later_)(char *slot, int id) { return g_commit_later(slot, id); }
char N(g_commit_at_once_)(char *slot) { return g_commit_at_once(slot); }
HookResult hook_install(const char *name, void *target, void *mine, void **original) { *original = target; remember(name, mine); return HOOK_OK; }
HookResult hook_call_site(const char *name, void *site, void *mine, void **original) { return hook_install(name, site, mine, original); }

void N(forget_)(void) // the program starts
{
    memset(&own, 0, sizeof(own)), memset(&kept_back, 0, sizeof(kept_back)), memset(&level, 0, sizeof(level)), memset(&checkpoints, 0, sizeof(checkpoints)), memset(&host_left, 0, sizeof(host_left));
    *next_start = 0;
    left_at = 0;
    level_shown = -1;
    mod_saves.install();
}

#else // ---- the test itself -----------------------------------------------------------------------

#include "../mod.h"
extern const cw3_module mod_saves_0, mod_saves_1;
static const cw3_module *const module[2] = { &mod_saves_0, &mod_saves_1 };
int saves_back_to_checkpoint_0(int before);
void g_fast_restart_0(void), g_fast_restart_1(void);
char g_fill_0(const char *request, int checksum, char *slot), g_fill_1(const char *request, int checksum, char *slot);
char g_commit_later_0(char *slot, int id), g_commit_later_1(char *slot, int id), g_commit_at_once_0(char *slot), g_commit_at_once_1(char *slot);
#define N0(name, side) ((side) ? name##_1 : name##_0)
void forget_0(void);
void forget_1(void);

World world[2];
const char *missing;
ULONGLONG clock_ms = 5000000;
static int checks, failed, talk;
static struct { int due, to, kind, id; uint32_t seed; char text[160], map[64], start[64]; } post[32]; // on the way between the PCs
enum { TEXT = 1, RESTART, LAUNCH };
static int steps, latency = 2, lose_last_step;

void test_log(int side, const char *text) { if (talk) printf("    %6d %s | %s\n", world[side].time, side ? "joiner" : "host  ", text); }

static const char *status(int side, const char *key)
{
    for (int i = 0; i < 32; i++) if (!strcmp(world[side].status[i][0], key)) return world[side].status[i][1];
    return "";
}
static void check_at(int ok, const char *what, int line)
{
    checks++;
    if (ok) return;
    failed++;
    printf("  FAILED line %d: %s\n", line, what);
    for (int s = 0; s < 2; s++) printf("    %s: %s, id %x, %d ms, %d restarts, %d loads, %d launches, health %d %d, mission \"%s\"\n", s ? "joiner" : "host  ", world[s].map, world[s].server_id, world[s].time,
                                       world[s].restarts, world[s].loads, world[s].launches, world[s].health[0], world[s].health[0x2A0 / 4], status(s, "mission"));
}
#define CHECK(ok, what) check_at((ok) != 0, what, __LINE__)
#define BOTH(what) (world[0].what && world[1].what)
#define SAME(what) (world[0].what == world[1].what)

static void *hooked(int side, const char *name)
{
    for (int i = 0; i < 32; i++) if (world[side].hook_name[i] && !strcmp(world[side].hook_name[i], name)) return world[side].hook[i];
    printf("no hook %s\n", name);
    exit(2);
}
#define CALL(side, name, type) ((type)hooked(side, name))
static void *hooked_or(int side, const char *name, void *own) // for a place in the game that saves.c may leave alone
{
    for (int i = 0; i < 32; i++) if (world[side].hook_name[i] && !strcmp(world[side].hook_name[i], name)) return world[side].hook[i];
    return own;
}

static int mail(int to, int kind)
{
    int i = 0;
    while (i < 32 && post[i].kind) i++;
    if (i == 32) { printf("too much mail\n"); exit(2); }
    memset(&post[i], 0, sizeof(post[i]));
    post[i].to = to, post[i].kind = kind, post[i].due = steps + latency;
    return i;
}

static void empty_slots(int side) // 179280, at each start of a level that is not a load
{
    static char room[2][2][FULL];
    World *w = &world[side];
    memset(w->memory, 0, sizeof(w->memory));
    for (int i = 0; i < 2; i++) ROOM_OF(&w->memory[i]) = room[side][i];
    w->committed = &w->memory[0], w->current = &w->memory[1];
    w->recent = -3000;
}

static int time_in(const Slot *slot) { int first; memcpy(&first, ROOM_OF(slot), 4); return first; }
static int whole(const Slot *slot) // may be loaded
{
    int last = 0;
    if (AT(slot, S_STATE) != 3 || slot->data[S_OVERFLOW] || AT(slot, S_SIZE) < 8 || AT(slot, S_SIZE) > FULL) return 0;
    memcpy(&last, ROOM_OF(slot) + AT(slot, S_SIZE) - 4, 4);
    return last && last == time_in(slot);
}

void game_note_name(int side) { CALL(side, "SV_SetLastSaveName", void (*)(const char *))("x"); }

static void script_starts(int side);

void game_restart(int side, int from_save) // SV_MapRestart
{
    World *w = &world[side];
    if (from_save && !whole(w->committed)) w->junk++;
    if (!w->asked && w->coop) {
        const int i = mail(!side, RESTART);
        post[i].seed = w->seed, post[i].id = w->server_id;
    }
    w->server_id = (w->server_id & ~15) | ((w->server_id + 1) & 15);
    w->seed += 1000;
    w->time = from_save ? time_in(w->committed) : 0;
    if (!from_save) empty_slots(side);
    else {
        w->recent = w->time;
        if (AT(w->current, S_STATE) == 2) AT(w->current, S_STATE) = 0; // 179080
    }
    script_starts(side);
    w->hash = from_save ? (uint32_t)w->time * 31 : 0;
    w->health[0] = w->health[0x2A0 / 4] = 100;
    w->exit_requested = w->exit_success = w->exit_failed = w->exit_time = w->reload_time = 0;
    w->differs_since = 0;
    memset(w->ring, 0, sizeof(w->ring));
    w->newest = 0;
    w->restarts += !from_save, w->loads += from_save;
}

void game_launch(int side) { world[side].launches++; world[side].waiting = 1; }

void game_send_launch(int side)
{
    const int i = mail(!side, LAUNCH);
    const World *w = &world[side];
    post[i].id = w->server_id, post[i].seed = w->seed;
    for (int k = 0; k < 16; k++) {
        if (!strcmp(w->setting[k].name, "coop_mapName")) strcpy_s(post[i].map, 64, w->setting[k].value);
        if (!strcmp(w->setting[k].name, "coop_start")) strcpy_s(post[i].start, 64, w->setting[k].value);
    }
}

static void start_map(World *w, const char *map)
{
    strcpy_s(w->map, 64, map);
    w->name.value.s = w->map;
    w->client_state = 9;
    w->server_id = (w->server_id & ~15) + 16;
    w->time = 0, w->hash = 0, w->waiting = 0;
    w->health[0] = w->health[0x2A0 / 4] = 100;
    w->exit_requested = w->exit_success = w->exit_failed = w->exit_time = 0;
    *w->next_map = 0;
    memset(w->ring, 0, sizeof(w->ring));
    empty_slots((int)(w - world));
    script_starts((int)(w - world));
}

static const char *setting(int side, const char *name)
{
    for (int i = 0; i < 16; i++) if (!strcmp(world[side].setting[i].name, name)) return world[side].setting[i].value;
    return "";
}

static void fast_restart_on(int side) { ((void (*)(void))hooked_or(side, "SV_FastRestart_f", (void *)N0(g_fast_restart, side)))(); }

static void command(int side, const char *text) // the console
{
    if (!strcmp(text, "fast_restart")) { fast_restart_on(side); return; }
    if (strncmp(text, "cmd ", 4)) return;
    if (!world[side].coop) { CALL(side, "ClientCommand", void (*)(int, const char *))(0, text + 4); return; }
    const int i = mail(2, TEXT); // both get it in the same step
    post[i].id = side;
    strcpy_s(post[i].text, 160, text + 4);
}

static void type_in(int side, const char *line) // "cw3_next goalpost start_x"
{
    static char words[160];
    char *next = NULL;
    World *w = &world[side];
    strcpy_s(words, sizeof(words), line);
    w->argc = 0;
    for (char *t = strtok_s(words, " ", &next); t && w->argc < 8; t = strtok_s(NULL, " ", &next)) w->argv[w->argc++] = t;
    CALL(side, w->argv[0], void (*)(void))();
}

static int alone(void) { return !world[1].coop; }

// ---- saving, as the game does it. The three questions of the scripts are answered as in 15B680, 15B760 and 15B6C0.

static void to_disk(int side, const Slot *slot) // 179560
{
    if (!CALL(side, "SV_SavesStayInMemory", char (*)(const char *))("x") && (AT(slot, S_STATE) == 2 || AT(slot, S_STATE) == 3)) world[side].disk.checkpoints++;
}

static void write_slot(int side, int size, const char *text, int id, int flags) // 145440, between two steps. flags: 2 commit, 4 disk
{
    World *w = &world[side];
    __declspec(align(8)) char request[0x190] = "";
    char (*const at_once)(char *) = (char (*)(char *))hooked_or(side, "SaveMemory_SwapAndCommit", (void *)N0(g_commit_at_once, side));
    if (w->health[0] <= 0) return;
    if (AT(w->current, S_STATE) == 2 && flags & 6) at_once(w->current->data);
    Slot *slot = w->current;
    memcpy(request, &size, 4);
    memcpy(request + 0x180, &id, 4);
    strcpy_s(request + 0x40, 0x40, text);
    if (!((char (*)(const char *, int, char *))hooked_or(side, "G_FillSaveSlot", (void *)N0(g_fill, side)))(request, 0, slot->data)) return; // 145500
    if (flags & 2) at_once(slot->data);
    if (flags & 6) to_disk(side, slot);
}
static void save(int side, int size, const char *text) { write_slot(side, size, text, ++world[side].ids, strcmp(text, "auto") ? 6 : 2); }

static int is_saved(int side) { return !world[side].current->data[S_OVERFLOW]; }                                                    // issavesuccessful()
static int would_be_valid(int side, int id) { const World *w = &world[side]; return !w->direct && AT(w->current, S_STATE) == 2 && AT(w->current, S_ID) == id; } // commitwouldbevalid(id)
static int commit(int side, int id) // commitsave(id). 0: the script that calls it is stopped
{
    World *w = &world[side];
    if (w->direct) { w->direct = 0; return 1; }
    if (AT(w->current, S_STATE) != 2) return AT(w->committed, S_ID) == id || !AT(w->committed, S_ID);
    if (AT(w->current, S_ID) != id) return 0;
    const Slot *const slot = w->current;
    if (!((char (*)(char *, int))hooked_or(side, "SaveMemory_CommitSlot", (void *)N0(g_commit_later, side)))(w->current->data, id)) return 0;
    to_disk(side, slot);
    return 1;
}

// A mission's script that wants a checkpoint: it makes one, looks at it twice in the next 2.5 seconds, and then it counts or not. All that
// time a flag is up, and something else in the mission waits for its end. While the game says "not saved" it begins again and again.
static struct { int phase, at, id, flag, made, refused, stopped, size, direct_size; } script[2];
static int uneven, uneven_at; // steps in which the two PCs' scripts heard or did something different

static void script_starts(int side) { memset(&script[side], 0, sizeof(script[side])); }
static void script_step(int side)
{
    World *w = &world[side];
    if (script[side].direct_size) { // savegame()
        w->direct = 0;
        write_slot(side, script[side].direct_size, "auto", ++w->ids, 2);
        script[side].direct_size = 0;
    }
    if (!script[side].phase || w->time < script[side].at) return;
    if (!is_saved(side)) { script[side].phase = 1, script[side].at = w->time + 250; return; }
    if (script[side].phase == 1) { // savegamenocommit()
        w->direct = 0;
        script[side].id = ++w->ids;
        write_slot(side, script[side].size, "auto", script[side].id, 1);
        script[side].phase = 2, script[side].at = w->time + 1300;
    } else if (script[side].phase == 2) script[side].phase = 3, script[side].at = w->time + 1250;
    else {
        if (!would_be_valid(side, script[side].id)) script[side].refused++;
        else if (commit(side, script[side].id)) script[side].made++;
        else script[side].stopped++;
        script[side].phase = script[side].flag = 0;
    }
}
static void want_checkpoint(int host_size, int joiner_size) // like maps\_autosave: one at a time
{
    for (int s = 0; s < 2; s++) if (!script[s].flag) script[s].flag = script[s].phase = 1, script[s].at = world[s].time, script[s].size = s ? joiner_size : host_size;
}
static void want_one_at_once(int host_size, int joiner_size) { script[0].direct_size = host_size, script[1].direct_size = joiner_size; }

static void compare_scripts(void)
{
    if (alone() || !SAME(server_id) || !SAME(time) || !BOTH(current)) return;
    const int same = is_saved(0) == is_saved(1) && would_be_valid(0, script[0].id) == would_be_valid(1, script[1].id) && SAME(direct) && (world[0].time - world[0].recent < 2000) == (world[1].time - world[1].recent < 2000) &&
                     script[0].phase == script[1].phase && script[0].at == script[1].at && script[0].flag == script[1].flag && script[0].made == script[1].made && script[0].refused == script[1].refused && script[0].stopped == script[1].stopped;
    if (!same && !uneven++) uneven_at = world[0].time;
}

static void step(void)
{
    steps++;
    clock_ms += 50;
    for (int i = 0; i < 32; i++) { // messages between the PCs, not game steps
        const int kind = post[i].kind, to = post[i].to;
        if (!kind || post[i].due > steps || kind == TEXT) continue;
        World *w = &world[to];
        post[i].kind = 0;
        if (kind == RESTART && w->server_id == post[i].id) { w->seed = post[i].seed; w->asked = 1; fast_restart_on(to); w->asked = 0; }
        if (kind == LAUNCH) {
            uint8_t m[200] = {2};
            size_t n = 1;
            n += (size_t)sprintf_s((char *)m + n, 64, "%s", post[i].map) + 1;
            memcpy(m + n, &post[i].id, 4), n += 4;
            n += (size_t)sprintf_s((char *)m + n, 64, "%s", post[i].start) + 1;
            memcpy(m + n, &post[i].seed, 4);
            w->message = m;
            CALL(to, "Coop_OnLaunch", void (*)(int, void *, void *))(0, NULL, NULL);
        }
    }
    for (int s = 0; s < 2; s++) { // console commands run between steps
        const int n = world[s].queued;
        static char lines[16][160];
        memcpy(lines, world[s].queue, sizeof(lines));
        world[s].queued = 0;
        for (int i = 0; i < n; i++) command(s, lines[i]);
        module[s]->frame();
    }
    if (BOTH(waiting)) for (int s = 0; s < 2; s++) { char map[64]; strcpy_s(map, 64, setting(s, "coop_mapName")); start_map(&world[s], map); }
    const int together = SAME(server_id) || alone();
    for (int s = 0; s < 2; s++) {
        World *w = &world[s];
        if (w->waiting || !w->client_state || (!together && !lose_last_step) || (alone() && s)) continue;
        if (lose_last_step && s && world[0].waiting) continue; // the host's last packet got lost: he stands still
        if (s && !alone() && w->time + 50 - w->ring[w->newest].time > 50 && w->time > 250) continue; // 266D99: he would wait for ever
        w->time += 50;
        w->hash = (uint32_t)w->time * 31;
        w->ring[w->newest = (w->newest + 1) % 20].time = w->time;
        for (int i = 0; i < 32; i++) if (post[i].kind == TEXT && post[i].due <= steps) CALL(s, "ClientCommand", void (*)(int, const char *))(post[i].id, post[i].text);
        for (int p = 0; p < 2; p++) if (w->health[p * 0x2A0 / 4] <= 0) CALL(s, "dead player", void (*)(void))();
        CALL(s, "G_CheckExitLevel", void (*)(void))();
        script_step(s);
    }
    compare_scripts();
    if (together) for (int i = 0; i < 32; i++) if (post[i].kind == TEXT && post[i].due <= steps) post[i].kind = 0;
}
static void wait_ms(int ms) { for (int i = 0; i < ms; i += 50) step(); }

static int is_there(int side) { return strstr(status(side, "checkpoint"), " at ") != NULL; }
static void save_both(void) { save(0, 300000, "auto"); save(1, 300000, "auto"); }
static void health(int player, int value) { for (int s = 0; s < 2; s++) world[s].health[player * 0x2A0 / 4] = value; }
static void kill_both(void) { health(0, 0), health(1, 0); }

static void both_in(const char *map, int coop) // both programs start and are in a mission
{
    memset(world, 0, sizeof(world)), memset(post, 0, sizeof(post));
    lose_last_step = 0, latency = 2;
    uneven = 0;
    for (int s = 0; s < 2; s++) {
        World *w = &world[s];
        w->mode_at = &w->mode, w->name_at = &w->name, w->mode.value.i = 1, w->name.value.s = "";
        for (int i = 0; i < PROFILE; i++) w->profile[i] = (char)(i * 7 + s);
        for (int i = 0; i < STATS; i++) w->stats[i] = (char)(i * 13 + s);
        w->host = !s;
        empty_slots(s);
        w->ids = s ? 3 : 170; // each PC counts its own saves since the program started
        s ? forget_1() : forget_0();
        module[s]->frame();
        w->coop = (uint8_t)coop;
        *(int *)w->slots = s ? 4 : 2, *(int *)(w->slots + 0x2670) = s ? 2 : 4;
        module[s]->frame(); // the lobby
        start_map(w, map);
    }
    wait_ms(100);
    for (int s = 0; s < 2; s++) save(s, 200000, "Start Level Save");
    wait_ms(900);
}

static void write_everything(int side)
{
    if (!CALL(side, "SV_SavesStayInMemory", char (*)(const char *))("x")) world[side].disk.checkpoints++;
    CALL(side, "SV_SetLastSaveName", void (*)(const char *))("x");
    CALL(side, "profile file", void (*)(int))(0);
    CALL(side, "statistics file and cloud", char (*)(int, const char *, const void *, int))(0, "x", "", 0);
    CALL(side, "statistics file and cloud", char (*)(int, const char *, const void *, int))(1, "x", "", 0);
    CALL(side, "achievements", void (*)(const char *))("x");
}
static int written(int side) { const World *w = &world[side]; return w->disk.checkpoints + w->disk.names + w->disk.profiles + w->disk.stats + w->disk.achievements; }

static void test_own_files(void)
{
    printf("the player's own files\n");
    both_in("sp_ny_manhattan", 0);
    int before = written(0);
    write_everything(0);
    CHECK(written(0) == before + 5 && !world[0].disk.cloud, "alone the game writes as always, only the cloud never");

    both_in("sp_ny_manhattan", 1);
    static char profile[PROFILE], stats[STATS];
    for (int i = 0; i < PROFILE; i++) profile[i] = (char)(i * 7);
    for (int i = 0; i < STATS; i++) stats[i] = (char)(i * 13);
    before = written(0);
    CHECK(!before, "a session with a checkpoint and a mission has written nothing");
    CHECK(world[0].profile[0x2991] == 0 && world[0].guest[0x2991] == 0 && !memcmp(world[0].profile + 0x2993, world[0].guest + 0x2993, 0x40) && !memcmp(world[0].profile + 0x2993, world[1].profile + 0x2993, 0x40)
          && world[0].profile[0x41] == 1 && world[1].guest[0x41] == 1, "the scripts of both PCs read the same progress");
    for (int i = 0; i < 6; i++) { write_everything(0); write_everything(1); save_both(); wait_ms(500); }
    for (int i = 0; i < 300; i++) world[0].profile[rand() % PROFILE] ^= 5, world[0].stats[0x2005 + rand() % 0x2000] ^= 5; // the session goes on in memory
    CHECK(!written(0) && !written(1) && !world[0].disk.cloud && !world[1].disk.cloud, "nothing is written in a session, whatever the game asks");
    world[0].coop = 0;
    write_everything(0);
    CHECK(!written(0), "nor in the moment after it, before the own values are back");
    module[0]->frame();
    CHECK(!memcmp(world[0].profile, profile, PROFILE) && !memcmp(world[0].stats + 0x2005, stats + 0x2005, 0x2000), "then every byte is as before the session");
    write_everything(0);
    CHECK(written(0) == 5 && !world[0].disk.cloud, "and the game may write again");
    world[0].profile[5] ^= 1; // played alone
    module[0]->frame();
    world[0].coop = 1; module[0]->frame(); world[0].profile[5] = 99; world[0].coop = 0; module[0]->frame();
    CHECK(world[0].profile[5] == (char)(profile[5] ^ 1), "a second session puts back what was there before it, not before the first");

    char out[16];
    both_in("sp_ny_manhattan", 1);
    void *(*value)(void *, int, const char *) = CALL(0, "profile values for scripts", void *(*)(void *, int, const char *));
    CHECK(!strcmp(value(out, 0, "autoAim"), "guest") && !strcmp(value(out, 0, "viewSensitivity"), "guest") && !strcmp(value(out, 0, "takeCoverWarnings"), "own"), "controller settings are the same for both PCs' scripts");
    world[0].coop = 0;
    CHECK(!strcmp(value(out, 0, "autoAim"), "own"), "alone they are the player's own");
}

static void test_failing(void)
{
    printf("failing\n");
    both_in("sp_ny_manhattan", 1);
    health(1, 0); wait_ms(8000);
    CHECK(!world[0].restarts && !world[0].loads, "one dead player is not the end");
    health(1, 100); health(0, 0); wait_ms(8000);
    CHECK(!world[0].restarts && !world[0].loads, "whoever it is");
    health(1, 0); wait_ms(50); health(0, 100); health(1, 100); wait_ms(4000);
    CHECK(world[0].restarts == 1, "(both, even for a moment)");
    both_in("sp_ny_manhattan", 1); health(1, 0); wait_ms(1000);
    health(0, 0); wait_ms(2500);
    CHECK(!world[0].restarts, "two are, 3 seconds later");
    wait_ms(1500);
    CHECK(world[0].restarts == 1 && world[1].restarts == 1 && SAME(server_id) && !world[0].loads, "without a checkpoint both start the mission again, once");
    wait_ms(5000);
    CHECK(SAME(time) && world[0].time > 4000 && world[0].restarts == 1, "and it goes on");

    save_both(); wait_ms(3000);
    const int made = time_in(world[0].committed);
    CHECK(strstr(status(0, "checkpoint"), "sp_ny_manhattan at") && strstr(status(1, "checkpoint"), "sp_ny_manhattan at"), "both know that both have the checkpoint");
    wait_ms(6000); kill_both(); wait_ms(3500);
    CHECK(world[0].loads == 1 && world[1].loads == 1 && world[0].restarts == 1 && SAME(server_id), "with one both load it");
    CHECK(SAME(time) && world[0].time >= made && world[0].time < made + 1000, "the same one, and the joiner moves again");
    wait_ms(6000); kill_both(); wait_ms(3500);
    CHECK(world[0].loads == 2 && world[1].loads == 2, "and again the next time");
    CALL(0, "missionfailed()", void (*)(void))(); CALL(1, "missionfailed()", void (*)(void))(); wait_ms(3500);
    CHECK(world[0].loads == 3 && world[1].loads == 3 && !world[0].own.failed, "a script that says \"failed\" does the same, not the game's own way");
    type_in(1, "cw3_back"); wait_ms(1000);
    CHECK(world[0].loads == 4 && world[1].loads == 4, "cw3_back on the joiner's PC takes both back at once");
    CALL(1, "SV_LoadLastSave", void (*)(int, int))(0, 1); wait_ms(1000);
    CHECK(world[0].loads == 5 && world[1].loads == 5, "so does \"last checkpoint\" in his menu");
    for (int i = 0; i < 5; i++) { type_in(i & 1, "cw3_back"); wait_ms(1000); }
    CHECK(world[0].loads == 10 && world[1].loads == 10 && world[0].restarts == 1, "as often as he wants");
    wait_ms(6000);
    for (int i = 0; i < 6; i++) { kill_both(); wait_ms(3500); wait_ms(500); }
    CHECK(world[0].restarts == 1 && world[1].restarts == 1, "until then it is loaded again each time");
    kill_both(); wait_ms(3500);
    CHECK(world[0].restarts == 2 && world[1].restarts == 2 && SAME(server_id), "a checkpoint that kills at once six times in a row is given up");
    CHECK(!world[0].own.dead && !world[1].own.dead, "the game's own timer never starts");
}

static void test_agreeing(void)
{
    printf("checkpoints that the PCs do not both have\n");
    both_in("sp_ny_manhattan", 1);
    save(0, 300000, "auto"); wait_ms(6000); kill_both(); wait_ms(6000);
    CHECK(world[0].restarts == 1 && world[1].restarts == 1 && !world[0].loads && !world[1].loads, "only the host has it: both start again");
    both_in("sp_ny_manhattan", 1);
    save(0, 300000, "auto"); world[1].hash ^= 1; save(1, 300000, "auto"); wait_ms(6000); kill_both(); wait_ms(6000);
    CHECK(world[0].restarts == 1 && world[1].restarts == 1 && !world[0].loads && !world[1].loads, "two different ones: both start again");
    both_in("sp_ny_manhattan", 1);
    save(0, 300000, "auto"); const uint32_t same = world[0].hash; step(); world[1].hash = same; save(1, 300000, "auto"); wait_ms(6000); kill_both(); wait_ms(6000);
    CHECK(world[0].restarts == 1 && world[1].restarts == 1 && !world[0].loads && !world[1].loads, "equal ones from two different steps: both start again");
    both_in("sp_ny_manhattan", 1);
    save_both(); wait_ms(3000); save(0, FULL + 1, "auto"); save(1, FULL + 1, "auto"); wait_ms(3000); kill_both(); wait_ms(3500);
    CHECK(world[0].loads == 1 && world[1].loads == 1 && world[0].time < 3000, "too big for the memory on both: the one before it counts");
    both_in("sp_ny_manhattan", 1);
    latency = 20; // one second
    wait_ms(6000); save_both(); step(); kill_both(); wait_ms(3500); wait_ms(3000);
    CHECK(world[0].loads == 1 && world[1].loads == 1, "a slow line: the host waits for the word about it");
    latency = 40;
    type_in(0, "cw3_back"); wait_ms(6000);
    CHECK(SAME(server_id) && SAME(time) && world[0].loads + world[0].restarts == 2, "even with 2 seconds both end up in the same place");
    both_in("sp_ny_manhattan", 1);
    latency = 70;
    wait_ms(6000); save_both(); step(); kill_both(); wait_ms(3200);
    CHECK(!world[0].loads && !world[0].restarts, "the word takes 3.5 seconds: he waits a little longer than usual");
    wait_ms(6000);
    CHECK(world[0].loads == 1 && world[1].loads == 1 && SAME(time), "and both load it");
    both_in("sp_ny_manhattan", 1);
    save_both(); wait_ms(6000);
    world[1].committed = world[1].current = NULL; // cannot happen; if it does
    kill_both(); wait_ms(6000);
    CHECK(SAME(server_id) && SAME(time) && world[1].restarts >= 1 && !world[1].loads, "the joiner lost his: both end up at the start");
    both_in("sp_ny_manhattan", 1);
    save_both(); wait_ms(3000);
    type_in(0, "cw3_next goalpost"); wait_ms(5000);
    CHECK(!strcmp(world[0].map, "hamburg") && !strcmp(world[1].map, "hamburg"), "(on to another mission)");
    kill_both(); wait_ms(4000);
    CHECK(!world[0].loads && world[0].restarts == 1 && world[1].restarts == 1, "a checkpoint of the mission before does not count");
}

static void test_different(void)
{
    printf("after the two games have become different\n");
    both_in("sp_ny_manhattan", 1);
    wait_ms(2000); save_both();
    const int good = time_in(world[0].committed);
    wait_ms(6000);
    world[0].differs_since = world[1].differs_since = world[0].time;
    wait_ms(500); save_both(); wait_ms(1000);
    CHECK(time_in(world[0].committed) == good && time_in(world[1].committed) == good, "no new checkpoint takes the place of the good one");
    CHECK(saves_back_to_checkpoint_0(world[0].differs_since), "the key: there is one to go back to");
    wait_ms(1000);
    CHECK(world[0].loads == 1 && world[1].loads == 1 && !world[0].restarts && SAME(time) && world[0].time < good + 1200, "both are back at the last good one");
    wait_ms(3000); save_both(); wait_ms(1000);
    CHECK(time_in(world[0].committed) > good && time_in(world[1].committed) > good, "and new ones count again");

    world[0].differs_since = world[1].differs_since = time_in(world[0].committed) - 100; // noticed only after the checkpoint
    CHECK(!saves_back_to_checkpoint_0(world[0].differs_since), "one from after the difference is not worth loading");
    wait_ms(3000); kill_both(); wait_ms(3500);
    CHECK(world[0].loads == 1 && world[0].restarts == 1 && world[1].restarts == 1, "not after dying either");
    CHECK(!saves_back_to_checkpoint_0(world[0].time), "after a new start there is none");
    wait_ms(15000); kill_both(); wait_ms(5000);
    CHECK(world[0].loads == 1 && world[1].loads == 1 && world[0].restarts == 2 && world[1].restarts == 2, "also much later: the ones from before the start are forgotten");
    save_both(); wait_ms(500);
    CHECK(saves_back_to_checkpoint_0(world[0].time), "without a difference any one will do");
    wait_ms(1000);
    CHECK(world[0].loads == 2 && world[1].loads == 2, "and it is loaded");
}

// A checkpoint that fits into the memory of one PC only. They are packed and hold what each PC shows and plays, so the sizes differ.
static void test_one_side_full(void)
{
    enum { FITS = 500000, BIG = FULL + 1 };
    static const char *const who[] = { "the joiner's", "the host's", "both PCs'" };
    printf("a checkpoint that does not fit on one PC\n");
    for (int full = 0; full < 3; full++) {
        const int h = full ? BIG : FITS, j = full != 1 ? BIG : FITS;
        char what[160];
#define SAY(text) (sprintf_s(what, sizeof(what), "%s memory is too small: %s", who[full], text), what)
        both_in("sp_dubai", 1);
        want_checkpoint(FITS, FITS); wait_ms(4000);
        const int good = time_in(world[0].committed);
        CHECK(good > 1000 && good == time_in(world[1].committed) && script[0].made == 1 && script[1].made == 1, SAY("(first a good one)"));
        want_checkpoint(h, j); wait_ms(4000);
        CHECK(!script[0].flag && !script[1].flag, SAY("no script waits for ever"));
        CHECK(!uneven, SAY("both scripts hear and do the same in every step"));
        CHECK(!script[0].stopped && !script[1].stopped, SAY("no script is stopped by an error"));
        CHECK(whole(world[0].committed) && whole(world[1].committed) && time_in(world[full != 1].committed) == good, SAY("what did not fit never becomes the one that counts"));
        kill_both(); wait_ms(6000);
        CHECK(world[0].loads == 1 && world[1].loads == 1 && !world[0].restarts && !world[1].restarts && SAME(server_id) && SAME(time), SAY("both load the last one that both have"));
        CHECK(!world[0].junk && !world[1].junk && world[0].time < good + 3500, SAY("that one and nothing else"));

        for (int i = 0; i < 5; i++) { want_checkpoint(h, j); wait_ms(3000); want_one_at_once(h, j); wait_ms(1000); }
        kill_both(); wait_ms(6000);
        CHECK(world[0].loads == 2 && world[1].loads == 2 && !world[0].restarts && !world[0].junk && !world[1].junk && SAME(time), SAY("ten more that do not fit, and the good one is still there"));
        want_checkpoint(FITS, FITS); wait_ms(4000);
        const int newer = time_in(world[0].committed);
        CHECK(newer > good && newer == time_in(world[1].committed) && strstr(status(0, "checkpoint"), "sp_dubai at") && atoi(strstr(status(0, "checkpoint"), "at ") + 3) == newer, SAY("a later one that fits counts again"));
        kill_both(); wait_ms(4500);
        CHECK(world[0].loads == 3 && world[1].loads == 3 && world[0].time >= newer && world[0].time < newer + 2000 && SAME(time), SAY("and is loaded"));
        CHECK(!uneven, SAY("still the same in every step"));

        both_in("sp_dubai", 1); // saved at once, and between a script's two halves
        want_one_at_once(FITS, FITS); wait_ms(1000);
        const int first = time_in(world[0].committed);
        want_one_at_once(h, j); wait_ms(1000);
        want_checkpoint(h, j); wait_ms(500); want_one_at_once(FITS, FITS); wait_ms(4000);
        want_checkpoint(FITS, FITS); wait_ms(500); want_one_at_once(h, j); wait_ms(4000);
        CHECK(!uneven && !script[0].flag && !script[1].flag && !script[0].stopped && !script[1].stopped, SAY("the same with savegame()"));
        type_in(1, "cw3_back"); wait_ms(3000);
        CHECK(world[0].loads == 1 && world[1].loads == 1 && !world[0].junk && !world[1].junk && SAME(time) && world[0].time > first, SAY("and what both have is loaded"));

        both_in("sp_dubai", 1); // the one from the start of the level
        for (int s = 0; s < 2; s++) save(s, s ? j : h, "Start Level Save");
        want_checkpoint(FITS, FITS); wait_ms(4000);
        CHECK(!uneven && script[0].made == 1 && script[1].made == 1, SAY("already at the start: the next one is made all the same"));
        CHECK(!world[0].disk.checkpoints && !world[1].disk.checkpoints, SAY("nothing goes to the disk"));
#undef SAY
    }

    both_in("sp_dubai", 1); // the PCs learn at different times that the games have parted
    want_checkpoint(FITS, FITS); wait_ms(4000);
    const int good = time_in(world[0].committed);
    world[0].differs_since = world[0].time;
    want_checkpoint(FITS, FITS); wait_ms(4000);
    world[1].differs_since = world[0].differs_since;
    CHECK(!uneven && !script[0].flag && !script[1].flag, "only the host knows that the games have parted: the scripts still do the same");
    CHECK(saves_back_to_checkpoint_0(world[0].differs_since), "and there is one to go back to");
    wait_ms(1000);
    CHECK(world[0].loads == 1 && world[1].loads == 1 && !world[0].junk && !world[1].junk && SAME(time) && world[0].time < good + 1200, "both load the last good one");

    both_in("sp_dubai", 1); // the joiner is a few steps behind: he has not heard yet that the newest one is on both PCs, but the host loads it
    save_both(); wait_ms(3000);
    latency = 40; save_both(); step(); latency = 1;
    for (int s = 0; s < 2; s++) {
        char text[80];
        sprintf_s(text, sizeof(text), "cw3cp %d %d %u", world[0].server_id, time_in(world[0].committed), (unsigned)time_in(world[0].committed) * 31);
        CALL(0, "ClientCommand", void (*)(int, const char *))(s, text);
    }
    const int newest = time_in(world[0].committed);
    saves_back_to_checkpoint_0(world[0].time); wait_ms(500);
    CHECK(world[0].loads == 1 && world[1].loads == 1 && !world[1].restarts && SAME(time) && world[0].time >= newest && world[0].time < newest + 600, "the joiner is a few steps behind the host: he loads the same one");

    both_in("sp_dubai", 1); // the old one goes, the new one is only on the host's PC, and the word about the one between is late
    latency = 60;
    want_checkpoint(FITS, FITS); wait_ms(3000); want_checkpoint(FITS, FITS); wait_ms(3000); want_checkpoint(FITS, BIG); wait_ms(3000);
    kill_both(); wait_ms(12000);
    CHECK(!uneven && SAME(server_id) && SAME(time) && !world[0].junk && !world[1].junk && world[0].loads + world[0].restarts == 1, "3 seconds on the way: whatever counts, both end up in the same place");

    static const char *const places[] = { "SaveMemory_CommitSlot", "SaveMemory_SwapAndCommit", "save_currentSlot", "a slot's number", "a slot's size", "a slot's memory", "a slot's overflow", "a slot's state",
                                          "a request's number", "the size of a slot" };
    for (int i = 0; i < ARRAYSIZE(places); i++) {
        missing = places[i];
        both_in("sp_dubai", 1);
        missing = NULL;
        save_both(); wait_ms(2000); kill_both(); wait_ms(6000);
        CHECK(strstr(status(0, "checkpoints"), "off") && !strcmp(setting(0, "cw3_checkpoints"), "0") && world[0].restarts == 1 && world[1].restarts == 1 && !world[0].loads, places[i]);
    }

    for (int spec_ops = 0; spec_ops < 2; spec_ops++) { // not our business
        both_in(spec_ops ? "so_killspree_paris_a" : "sp_dubai", spec_ops);
        for (int s = 0; s <= spec_ops; s++) {
            save(s, BIG, "auto");
            CHECK(!is_saved(s) && !would_be_valid(s, world[s].ids) && AT(world[s].current, S_STATE) == 1, spec_ops ? "a Spec Ops mission: the game's own answers" : "alone: the game's own answers");
            save(s, FITS, "auto");
            const Slot *const last = world[s].committed;
            CHECK(is_saved(s) && time_in(last) == world[s].time && whole(last), "and its own checkpoints");
            CHECK(world[s].direct && !would_be_valid(s, world[s].ids), "one made at once came in between");
            world[s].direct = 0; // savegamenocommit()
            write_slot(s, FITS, "auto", 900, 1);
            CHECK(would_be_valid(s, 900) && !would_be_valid(s, 901) && world[s].committed == last && commit(s, 900) && world[s].committed != last && AT(world[s].committed, S_ID) == 900, "one that is committed later");
        }
    }
    both_in("sp_dubai", 1);
    want_checkpoint(FITS, BIG); wait_ms(1500);
    world[1].coop = 0; module[1]->frame(); // the session is over in the middle of it
    const int on_disk = world[1].disk.checkpoints;
    CHECK(commit(1, script[1].id) && world[1].disk.checkpoints == on_disk, "the session ends before the script is done: what did not fit is not written to the disk");
    write_slot(1, FITS, "auto", 901, 1);
    world[1].direct = 0;
    CHECK(would_be_valid(1, 901) && commit(1, 901) && whole(world[1].committed) && AT(world[1].committed, S_ID) == 901, "after a session the slot that was too small is a normal one again");
}

// The number of a level comes from the host's PC (2643E8, 263F87). So a level of the next session can have the same one as the last
// level of the session before.
static void test_next_session(void)
{
    static const char *const who[] = { "the same two", "the joiner is somebody else", "the host is somebody else" };
    printf("a second session\n");
    for (int other = 0; other < 3; other++) {
        both_in("sp_dubai", 1);
        want_checkpoint(500000, 500000); wait_ms(9000);
        CHECK(is_there(0) && is_there(1), "(a checkpoint that both have)");
        const int number = world[0].server_id & 0xF0;
        for (int s = 0; s < 2; s++) world[s].coop = 0, module[s]->frame();
        if (other) other == 1 ? forget_1() : forget_0(), module[other == 1]->frame();
        for (int s = 0; s < 2; s++) world[s].server_id = number - 16, world[s].coop = 1, module[s]->frame(), start_map(&world[s], "sp_dubai");
        wait_ms(100);
        for (int s = 0; s < 2; s++) save(s, 200000, "Start Level Save");
        wait_ms(900);
        kill_both(); wait_ms(6000);
        CHECK((world[0].server_id & 0xF0) == number && !world[0].loads && !world[1].loads && world[0].restarts == 1 && world[1].restarts == 1 && SAME(server_id) && SAME(time), who[other]);
        want_checkpoint(500000, 500000); wait_ms(9000); kill_both(); wait_ms(6000);
        CHECK(world[0].loads == 1 && world[1].loads == 1 && world[0].restarts == 1 && world[1].restarts == 1 && SAME(time), "its own checkpoints count");
    }
}

// Any order of all that, on lines of any speed: the scripts of both PCs hear the same, nothing broken is loaded, both stay together.
static void test_any_order(void)
{
    int loads = 0, restarts = 0, bad = 0;
    printf("checkpoints in any order\n");
    for (int round = 0; round < 150 && !bad; round++) {
        both_in("sp_dubai", 1);
        latency = 1 + rand() % 50;
        for (int i = 0; i < 40; i++) {
            const int h = rand() % 4 ? 300000 + rand() % 200000 : FULL + 1 + rand() % 9, j = rand() % 4 ? 300000 + rand() % 200000 : FULL + 1 + rand() % 9;
            switch (SAME(server_id) && SAME(time) ? rand() % 8 : 7) { // (not while one of them is still on the way back)
            case 0: case 1: case 2: want_checkpoint(h, j); break;
            case 3: want_one_at_once(h, j); break;
            case 4: if (rand() % 3 == 0) kill_both(); break;
            case 5: if (rand() % 3 == 0) type_in(rand() & 1, "cw3_back"); break;
            case 6: if (rand() % 6 == 0) world[rand() & 1].differs_since = world[0].time; break;
            }
            wait_ms(50 * (rand() % 60));
        }
        wait_ms(20000);
        bad = uneven || world[0].junk || world[1].junk || !SAME(server_id) || !SAME(time) || !SAME(loads);
        if (bad) printf("    round %d, latency %d: %d steps differ from %d ms, broken %d %d, loads %d %d\n", round, latency, uneven, uneven_at, world[0].junk, world[1].junk, world[0].loads, world[1].loads);
        loads += world[0].loads, restarts += world[0].restarts;
    }
    CHECK(!bad, "150 missions with 40 events each");
    CHECK(loads > 200, "with enough loads among them");
    if (talk) printf("    %d loads, %d restarts\n", loads, restarts);
}

static void test_next_mission(void)
{
    static const char *const campaign[] = { "sp_intro", "sp_ny_manhattan", "sp_ny_harbor", "sp_intro", "hijack", "sp_warlord", "london", "innocent", "hamburg", "sp_payback", "sp_paris_a", "sp_paris_b", "paris_ac130",
                                            "sp_prague", "prague_escape", "castle", "sp_berlin", "rescue_2", "sp_dubai" };
    printf("the next mission\n");
    both_in("sp_ny_manhattan", 1);
    for (int s = 0; s < 2; s++) strcpy_s(world[s].next_map, 64, "sp_ny_harbor"), world[s].exit_requested = 1, world[s].exit_fade = 1000; // changelevel()
    wait_ms(3000);
    CHECK(world[0].launches == 1 && world[1].launches == 1 && !strcmp(world[0].map, "sp_ny_harbor") && !strcmp(world[1].map, "sp_ny_harbor") && SAME(server_id), "both go on together");
    CHECK(!*setting(0, "coop_start") && !*setting(1, "coop_start"), "from the start of it");
    CHECK(!strcmp(world[0].won, "sp_ny_manhattan") && !strcmp(world[1].won, "sp_ny_manhattan"), "and both PCs know that this one is won");

    both_in("sp_ny_manhattan", 1);
    lose_last_step = 1;
    type_in(1, "cw3_next down the rabbit hole yard_one");
    wait_ms(3000);
    CHECK(world[0].launches == 1 && !world[1].launches, "the host's last packet is lost: the joiner stands still");
    wait_ms(2500);
    CHECK(world[1].launches == 1 && !strcmp(world[1].map, "rescue_2") && !strcmp(world[0].map, "rescue_2"), "but he follows 3 seconds later");
    CHECK(!strcmp(setting(1, "coop_start"), "yard_one") && !strcmp(setting(0, "coop_start"), "yard_one"), "to the same place in it");
    CHECK(!*world[0].won && !*world[1].won, "the mission that they left is not won");

    both_in("sp_dubai", 1);
    for (int s = 0; s < 2; s++) world[s].exit_requested = 1, world[s].exit_fade = 1000;
    wait_ms(3000);
    CHECK(!world[0].launches && !world[0].exit_success && !world[1].exit_success, "after the last mission: no next one, no victory screen");
    CHECK(!strcmp(world[0].won, "sp_dubai") && !strcmp(world[1].won, "sp_dubai"), "it is won");

    both_in("sp_dubai", 1);
    for (int s = 0; s < 2; s++) strcpy_s(world[s].next_map, 64, "sp_intro"), world[s].exit_requested = 1, world[s].exit_fade = 1000; // the game's own wish after the credits
    wait_ms(3000);
    CHECK(!world[0].launches && !world[1].launches && !world[0].exit_success && !world[1].exit_success, "nor the first mission, though the game asks for it");
    CHECK(!strcmp(world[0].won, "sp_dubai") && !strcmp(world[1].won, "sp_dubai"), "won all the same");

    both_in("sp_dubai", 1);
    type_in(1, "cw3_next 2");
    wait_ms(3000);
    CHECK(world[0].launches == 1 && world[1].launches == 1 && !strcmp(world[0].map, "sp_ny_manhattan"), "a player who asks for a mission gets it");
    both_in("sp_dubai", 1);
    type_in(0, "cw3_next Persona Non Grata");
    wait_ms(3000);
    CHECK(world[0].launches == 1 && world[1].launches == 1 && !strcmp(world[0].map, "sp_intro") && !strcmp(world[1].map, "sp_intro"), "the first one too");

    both_in("sp_intro", 1);
    for (int s = 0; s < 2; s++) strcpy_s(world[s].setting[8].name, 32, "prologue_select"), strcpy_s(world[s].setting[8].value, 64, "1");
    int right = 1;
    for (int i = 1; i < ARRAYSIZE(campaign); i++) {
        type_in(i & 1, "cw3_next"); wait_ms(3000);
        for (int s = 0; s < 2; s++) strcpy_s(world[s].setting[8].value, 64, "0");
        if (strcmp(world[0].map, campaign[i]) || strcmp(world[1].map, campaign[i])) { printf("    %d: %s instead of %s\n", i, world[0].map, campaign[i]); right = 0; break; }
    }
    CHECK(right, "cw3_next walks through the whole campaign in its order");
    const int launches = world[0].launches;
    type_in(0, "cw3_next"); wait_ms(3000);
    CHECK(world[0].launches == launches, "and stops at its end");
    type_in(0, "cw3_next 1"); wait_ms(3000);
    CHECK(!strcmp(world[0].map, "sp_intro") && !strcmp(setting(1, "coop_start"), "prologue:"), "number 1 is the prologue");

    type_in(1, "cw3_next hambrug"); wait_ms(3000);
    CHECK(!strcmp(world[0].map, "sp_intro") && !strcmp(world[1].map, "sp_intro"), "a name with a mistake in it: nobody goes anywhere");
    static const char *const names[][3] = { {"cw3_next 9", "hamburg", ""}, {"cw3_next BAG AND DRAG part 2 start_x", "sp_paris_b", "start_x"}, {"cw3_next dubai", "sp_dubai", ""}, {"cw3_next Persona Non Grata", "sp_intro", ""},
                                            {"cw3_next iron-lady", "paris_ac130", ""}, {"cw3_next my_own_map a b", "my_own_map", "a b"} };
    for (int i = 0; i < ARRAYSIZE(names); i++) {
        if (!strcmp(names[i][1], "my_own_map")) {
            type_in(0, names[i][0]); wait_ms(3000);
            CHECK(strcmp(world[0].map, "my_own_map") && strcmp(world[1].map, "my_own_map"), "a map that is not in the campaign: only for tests");
            world[0].dev = world[1].dev = 1;
        }
        type_in(0, names[i][0]); wait_ms(3000);
        CHECK(!strcmp(world[0].map, names[i][1]) && !strcmp(world[1].map, names[i][1]) && !strcmp(setting(0, "coop_start"), names[i][2]) && !strcmp(setting(1, "coop_start"), names[i][2]), names[i][0]);
    }
}

static void test_foul_play(void)
{
    printf("nonsense from the other PC\n");
    static const char *const bad[] = { "cw3next ../../x", "cw3next a;quit", "cw3next ", "cw3next  sp_dubai", "cw3next aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", "cw3next SP_DUBAI\"", "cw3next my_own_map", "cw3next so_killspree_paris_a", "cw3next sp_dubai a;quit", "cw3next sp_dubai a\nquit",
                                       "cw3next sp_dubai aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
                                       "cw3god 1", "cw3save", "cw3", "cw3cp", "cw3cp 1 2", "cw3cp 99999999999999 -1 -1", "cw3nothing" };
    both_in("sp_ny_manhattan", 1);
    void (*said)(int, const char *) = CALL(0, "ClientCommand", void (*)(int, const char *));
    for (int i = 0; i < ARRAYSIZE(bad); i++) said(1, bad[i]);
    wait_ms(3000);
    CHECK(!world[0].launches && !world[0].restarts && !world[0].loads && !*setting(0, "cw3_god") && !strcmp(world[0].map, "sp_ny_manhattan"), "false orders do nothing");
    char text[1000];
    for (int i = 0; i < 100000; i++) {
        static const char *const starts[] = { "cw3cp ", "cw3next ;", "cw3god ", "cw3", "" };
        int n = sprintf_s(text, sizeof(text), "%s", starts[rand() % 5]);
        for (int k = rand() % 200; k > 0; k--) text[n++] = (char)(rand() % 255 + 1);
        text[n] = 0;
        said(rand() % 4 - 1, text);
    }
    wait_ms(3000);
    CHECK(!world[0].restarts && !world[0].loads, "nor does rubbish");
    save_both(); wait_ms(3000); kill_both(); wait_ms(3500);
    CHECK(world[0].loads == 1 && world[1].loads == 1, "and the checkpoint still works");
    both_in("sp_ny_manhattan", 1);
    static const char *const good[] = { "n 45", "mr 3 1 yes", "mr 12 -1 popmenu_ok", "sl 0 1", "sl 2047 -7" };
    static const char *const no[] = { "sl 2048 1", "sl -1 1", "sl 99999999 1", "sl 1", "sl", "sl  1 1", "fogswitch a b c", "removecorpse", "say hello", "kill", "\"fogswitch\" 1", "FOGSWITCH 1", "" };
    for (int i = 0; i < ARRAYSIZE(good); i++) said(i & 1, good[i]);
    CHECK(world[0].own.commands == ARRAYSIZE(good), "what a mission needs to hear goes to the game");
    for (int i = 0; i < ARRAYSIZE(no); i++) said(i & 1, no[i]);
    CHECK(world[0].own.commands == ARRAYSIZE(good), "an object outside the list of 2048, and what only the game's makers need, does not");
    void (*joiner_said)(int, const char *) = CALL(1, "ClientCommand", void (*)(int, const char *));
    for (int i = 0; i < ARRAYSIZE(no); i++) joiner_said(i & 1, no[i]);
    CHECK(!world[1].own.commands, "the same on the other PC");

    lose_last_step = 0;
    const int i = mail(1, LAUNCH);
    strcpy_s(post[i].map, 64, "x;quit"), post[i].id = world[1].server_id;
    wait_ms(5000);
    CHECK(!world[1].launches, "a launch message with a false name is not followed");
    static const char *const wrong[][2] = { {"my_own_map", ""}, {"sp_dubai", "a;quit"} };
    for (int n = 0; n < ARRAYSIZE(wrong); n++) {
        const int j = mail(1, LAUNCH);
        strcpy_s(post[j].map, 64, wrong[n][0]), strcpy_s(post[j].start, 64, wrong[n][1]), post[j].id = world[1].server_id;
        wait_ms(5000);
        CHECK(!world[1].launches, "nor one with a map that is no mission, or a command as the start point");
    }
    const int k = mail(1, LAUNCH);
    strcpy_s(post[k].map, 64, "sp_dubai"), post[k].id = world[1].server_id - 16;
    wait_ms(5000);
    CHECK(!world[1].launches, "nor an old one from the mission before");
}

static void test_others(void)
{
    printf("not our business\n");
    both_in("sp_ny_manhattan", 0);
    CALL(0, "missionfailed()", void (*)(void))(); CALL(0, "dead player", void (*)(void))(); CALL(0, "SV_LoadLastSave", void (*)(int, int))(0, 1);
    const int noted = world[0].texts_noted;
    CALL(0, "ClientCommand", void (*)(int, const char *))(0, "cw3fail");
    CHECK(world[0].texts_noted == noted + 1, "the diary of sync.c hears of every text");
    CHECK(world[0].own.failed == 1 && world[0].own.dead == 1 && world[0].own.loads == 1, "alone the game does everything its own way");
    both_in("so_killspree_paris_a", 1);
    world[0].mode.value.i = world[1].mode.value.i = 2;
    kill_both(); wait_ms(8000);
    CHECK(!world[0].restarts && !world[0].loads && world[0].own.dead > 100, "a Spec Ops mission keeps its own ending");
    write_everything(0);
    CHECK(!written(0), "but writes nothing either");
}

int main(int argc, char **argv)
{
    talk = argc > 1 && !strcmp(argv[1], "--log");
    srand(1);
    static const char *const files[] = { "", "\\zone", "\\zone\\english", "sp_intro", "sp_ny_manhattan", "sp_ny_harbor", "hijack", "sp_warlord", "london", "innocent", "hamburg", "sp_payback", "sp_paris_a", "sp_paris_b",
                                         "paris_ac130", "sp_prague", "prague_escape", "castle", "sp_berlin", "rescue_2", "sp_dubai", "my_own_map" };
    for (int i = 0; i < ARRAYSIZE(files); i++) { // the game's folder
        char path[MAX_PATH];
        sprintf_s(path, sizeof(path), i < 3 ? "build\\saves-test%s" : "build\\saves-test\\zone\\english\\%s.ff", files[i]);
        if (i < 3) { CreateDirectoryA(path, NULL); continue; }
        const HANDLE h = CreateFileA(path, GENERIC_WRITE, 0, NULL, CREATE_ALWAYS, 0, NULL);
        if (h == INVALID_HANDLE_VALUE) { printf("cannot write %s: start this in the project's folder\n", path); return 2; }
        CloseHandle(h);
    }
    test_own_files();
    test_failing();
    test_agreeing();
    test_different();
    test_one_side_full();
    test_next_session();
    test_any_order();
    test_next_mission();
    test_foul_play();
    test_others();
    printf("saves: %d checks passed, %d failed\n", checks - failed, failed);
    return failed != 0;
}
#endif
