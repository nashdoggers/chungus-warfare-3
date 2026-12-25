// Tests src/launch.c without the game: a small stand-in for the menu, the lobby and the loading of a level, once as the host's PC and
// once as the joiner's. The clock is ours.
#include <windows.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static ULONGLONG clock_ms = 5000000;
#define GetTickCount64() clock_ms
#define GetModuleFileNameA(module, name, size) ((void)(module), (DWORD)(strcpy_s(name, size, "build\\saves-test\\iw5sp.exe"), 25))
#include "../launch.c"

static int failed, passed, talk;
#define CHECK(c) do { if (c) passed++; else { failed++; printf("  FAILED line %d: %s (launch: \"%s\", %d commands, last \"%s\")\n", __LINE__, #c, status_of("launch"), g.commands, g.command); } } while (0)

static struct { // the game
    uint8_t active, host, waiting, sent, party, session[0x100], *session_at, running[0x20], so[0x20], *running_at, *so_at, slots[2 * SLOT_SIZE], stats[2 * RECORD_SIZE], start_setting[0x20];
    int32_t heard[2 * MEMBER_SIZE / 4], client, menu;
    int ready, members, closed, stayed_out, launched, menus, so_inside, lobby_works, commands;
    char command[256], name[40][32], value[40][128], role[8];
    const char *map, *start;
    int automatic, dev, opening, ended;
    const char *problem;  // of the scripts
    char said[400];       // to the player when a session ends
} g;
static const char *words[8];
static int word_count;

static const char *status_of(const char *key);
static char keys[16][32], texts[16][256];
static const char *status_of(const char *key) { for (int i = 0; i < 16; i++) if (!strcmp(keys[i], key)) return texts[i]; return ""; }
void status_set(const char *key, const char *format, ...)
{
    va_list ap;
    int i = 0;
    while (i < 15 && *keys[i] && strcmp(keys[i], key)) i++;
    strcpy_s(keys[i], 32, key);
    va_start(ap, format);
    _vsnprintf_s(texts[i], 256, _TRUNCATE, format, ap);
    va_end(ap);
}
void log_printf(const char *format, ...)
{
    va_list ap;
    if (!talk) return;
    va_start(ap, format);
    printf("    %llu ", clock_ms), vprintf(format, ap), printf("\n");
    va_end(ap);
}
void log_flush(void) {}
const char *dvar_get(const char *name) // as in src/mod.c: the text is good for the next seven calls, then something else stands there
{
    static char ring[8][1024];
    static unsigned at;
    for (int i = 0; i < 40; i++) if (!strcmp(g.name[i], name)) { char *out = ring[at++ % 8]; strcpy_s(out, sizeof(ring[0]), g.value[i]); return out; }
    return "";
}
void dvar_set(const char *name, const char *value)
{
    int i = 0;
    dvar_get(name); // src/mod.c looks what the game made of it, for some kinds of settings twice
    dvar_get(name);
    while (i < 39 && *g.name[i] && strcmp(g.name[i], name)) i++;
    strcpy_s(g.name[i], 32, name), strcpy_s(g.value[i], 128, value);
    if (!strcmp(name, "specialops")) g.so[DVAR_VALUE] = (uint8_t)atoi(value);
}
const char *cfg_str(const char *key, const char *fallback) { return !strcmp(key, "role") ? g.role : !strcmp(key, "map") && g.map ? g.map : !strcmp(key, "start") && g.start ? g.start : fallback; }
int cfg_int(const char *key, int fallback) { return !strcmp(key, "auto") ? g.automatic : !strcmp(key, "skill") ? 2 : !strcmp(key, "dev") ? g.dev : !strcmp(key, "opening") && g.opening ? g.opening > 0 : fallback; } // opening: 1 on, -1 off, 0 not in cw3.ini
int con_argc(void) { return word_count; }
const char *con_argv(int i) { return i < word_count ? words[i] : ""; }
void con_command(const char *name, void (*run)(void)) { (void)name, (void)run; }
void lan_stay_out(void) { g.stayed_out++; }
void lan_end(const char *text) { g.ended++; strcpy_s(g.said, sizeof(g.said), text ? text : ""); }
const char *scripts_problem(void) { return g.problem; }
void con_exec(const char *text)
{
    g.commands++;
    strcpy_s(g.command, sizeof(g.command), text);
    if (!strncmp(text, "startPrivateListen", 18) && g.lobby_works) g.active = g.host = g.party = g.session[SESSION_ACTIVE] = 1, g.members = 1;
    if (!strcmp(text, "stopPrivateListen")) g.active = g.host = g.party = g.session[SESSION_ACTIVE] = 0, g.members = 0, g.closed++;
    if (!strcmp(text, "disconnect")) g.running[DVAR_VALUE] = 0, g.client = 0, g.active = g.party = g.session[SESSION_ACTIVE] = 0;
}

static uint8_t f_ready(void) { return (uint8_t)g.ready; }
static int f_count(void *session) { (void)session; return g.members; }
static void f_menu(int client, int state) { (void)client; g.menus += state == MENU_MAIN; g.menu = 1; }
static uint8_t *f_find(const char *name) { return !strcmp(name, "start") ? g.start_setting : NULL; }
static int f_clock(void) { return (int)clock_ms; }
static void f_launch(int client) { (void)client; g.launched++; }
static void f_party(void) {}
static void f_init(void) { g.so_inside = g.so[DVAR_VALUE]; }
static uint8_t code[32] = {0xB8, 1};

void *game_at(const char *name, uint32_t rva, const char *bytes)
{
    static const struct { const char *name; void *at; } all[] = { {"IsReadyToLaunch", (void *)f_ready}, {"CountMembers", (void *)f_count}, {"SetActiveMenu", (void *)f_menu}, {"FindVar", (void *)f_find},
        {"Sys_Milliseconds", (void *)f_clock}, {"LaunchMap", (void *)f_launch}, {"Party_Frame", (void *)f_party}, {"InitCoOp", (void *)f_init}, {"file not found", code} };
    (void)rva, (void)bytes;
    for (int i = 0; i < ARRAYSIZE(all); i++) if (strstr(name, all[i].name)) return all[i].at;
    printf("unknown function %s\n", name);
    exit(2);
}
void *game_data_at(const char *name, uint32_t rva, const char *bytes)
{
    static LONG readers;
    const struct { const char *name; void *at; } all[] = { {"co-op flag", &g.active}, {"host flag", &g.host}, {"load wait", &g.waiting}, {"loaded was sent", &g.sent}, {"party flag", &g.party}, {"party session", &g.session_at},
        {"last heard", g.heard}, {"client state", &g.client}, {"menu state", &g.menu}, {"sv_running", &g.running_at}, {"specialops", &g.so_at}, {"player slots", g.slots}, {"stats marks", g.stats}, {"list readers", &readers} };
    (void)rva, (void)bytes;
    for (int i = 0; i < ARRAYSIZE(all); i++) if (strstr(name, all[i].name)) return all[i].at;
    printf("unknown data %s\n", name);
    exit(2);
}
void *game_raw(uint32_t rva) { (void)rva; return code; }
HookResult hook_install(const char *name, void *target, void *mine, void **original) { (void)name, (void)mine; *original = target; return HOOK_OK; }
HookResult hook_call_site(const char *name, void *site, void *mine, void **original) { (void)name, (void)site, (void)mine, (void)original; return HOOK_OK; }
const char *hook_result_text(HookResult r) { (void)r; return ""; }

// what parts.c would say
static const char *again_at = "";
static int begun;
const char *parts_again(const char *name) { return strcmp(name, "sp_ny_manhattan") ? "" : again_at; }
void parts_begin(void) { begun++; }

static void begin(const char *role, int automatic, const char *mission_name, const char *from) // the program starts; the menu is not there yet
{
    memset(&g, 0, sizeof(g)), memset(keys, 0, sizeof(keys)), memset(texts, 0, sizeof(texts));
    strcpy_s(g.role, sizeof(g.role), role);
    g.automatic = automatic, g.map = mission_name, g.start = from, g.lobby_works = 1, g.client = 1;
    g.session_at = g.session, g.running_at = g.running, g.so_at = g.so;
    works = joiner = launches = relaunched_after = auto_done = held = level_prologue = gave_up = 0;
    want = WANT_NOTHING, phase = AT_START, phase_since = 0, *map = *start = *level = *began = *refusal = 0, init_player_states = NULL;
    set_wanted(WANT_NOTHING);
    mod_launch.install();
}
static void wait_ms(int ms) { for (int t = 0; t < ms; t += 20) { clock_ms += 20; mod_launch.frame(); } }
static void type_in(const char *line)
{
    static char text[200];
    char *next = NULL;
    strcpy_s(text, sizeof(text), line);
    word_count = 0;
    for (char *t = strtok_s(text, " ", &next); t; t = strtok_s(NULL, " ", &next)) words[word_count++] = t;
    if (!strcmp(words[0], "cw3_host")) host_command(); else if (!strcmp(words[0], "cw3_leave")) leave_command(); else missions_command();
}
static void menu_up(void) { g.client = 0, g.menu = 1; }
static void partner(int here) { g.members = 1 + here, g.ready = here; }
static void load_level(void) { launch_map_hook(0); g.party = 0, g.client = 3, g.waiting = 1; dvar_set("mapname", dvar_get("coop_mapName")); }
static void level_runs(void) { g.client = 9, g.running[DVAR_VALUE] = 1, g.waiting = 0; }
#define IS(name, text) (!strcmp(dvar_get(name), text))

static void test_host(void)
{
    printf("hosting\n");
    begin("host", 1, "sp_ny_manhattan", NULL);
    wait_ms(30000);
    CHECK(!g.commands); // the film
    menu_up(); wait_ms(3000);
    CHECK(g.commands == 1 && !strncmp(g.command, "startPrivateListen", 18) && IS("coop_mapName", "sp_ny_manhattan"));
    CHECK(!strcmp(status_of("launch"), "lobby 1 of 2 sp_ny_manhattan"));
    dvar_set("coop_mapName", "so_something"); wait_ms(60000); // the lobby's menu writes its own
    CHECK(IS("coop_mapName", "sp_ny_manhattan") && g.commands == 1); // and nobody starts alone
    g.members = 2; wait_ms(5000);
    CHECK(g.commands == 1); // the line is still being tested
    partner(1); wait_ms(1000);
    CHECK(g.commands == 1);
    wait_ms(1000);
    CHECK(g.commands == 2 && !strcmp(g.command, "setNetCoOpDifficulty 2; coopLaunch") && IS("g_gameskill", "2") && IS("coop_start", "intro"));
    load_level();
    CHECK(g.launched == 1 && IS("specialops", "0") && IS("gameMode", "so") && IS("start", "intro") && IS("prologue_select", "0") && (*(uint32_t *)(g.start_setting + DVAR_FLAGS) & DVAR_READABLE));
    wait_ms(60000);
    CHECK(!strcmp(status_of("launch"), "loading sp_ny_manhattan") && g.commands == 2);
    init_player_states_hook();
    CHECK(g.so_inside == 1 && g.so[DVAR_VALUE] == 0); // only for that one call
    g.waiting = 1; g.heard[0] = g.heard[MEMBER_SIZE / 4] = 0; party_frame_hook();
    CHECK(g.heard[0] == (int)clock_ms && g.heard[MEMBER_SIZE / 4] == (int)clock_ms); // nobody is thrown out while loading
    level_runs(); wait_ms(1000);
    CHECK(!strcmp(status_of("launch"), "inlevel sp_ny_manhattan"));
    g.heard[0] = 5; party_frame_hook();
    CHECK(g.heard[0] == 5); // but in the game silence counts
    g.so[DVAR_VALUE] = 1; wait_ms(40);
    CHECK(g.so[DVAR_VALUE] == 0);
    wait_ms(60000);
    CHECK(g.commands == 2);

    // The partner is lost, the lobby comes back, then he does.
    g.client = 0, g.running[DVAR_VALUE] = 0, g.party = 1, g.menu = 1; partner(0); wait_ms(10000);
    CHECK(!strncmp(status_of("last_level"), "sp_ny_manhattan", 15) && g.commands == 2);
    partner(1); wait_ms(6000);
    CHECK(g.commands == 3 && strstr(g.command, "coopLaunch") && IS("coop_mapName", "sp_ny_manhattan"));
    CHECK(IS("coop_start", "intro")); // no part was reached: as it was started

    // Once more, and this time they had got to a part: there, and not where the settings say.
    load_level(); level_runs(); wait_ms(1000);
    CHECK(begun == 2); // each start of a mission forgets what was reached before
    again_at = "15 broad";
    g.client = 0, g.running[DVAR_VALUE] = 0, g.party = 1, g.menu = 1; partner(0); wait_ms(10000);
    partner(1); wait_ms(6000);
    CHECK(g.commands == 4 && strstr(g.command, "coopLaunch") && IS("coop_start", "15 broad"));

    // And a mission that is won is not begun again by itself. The host can still pick one.
    load_level(); level_runs(); wait_ms(1000);
    again_at = NULL;
    g.client = 0, g.running[DVAR_VALUE] = 0, g.party = 1, g.menu = 1; partner(0); wait_ms(10000);
    partner(1); wait_ms(30000);
    CHECK(g.commands == 4 && !strcmp(status_of("launch"), "lobby 2 of 2 sp_ny_manhattan won"));
    type_in("cw3_host sp_ny_harbor"); wait_ms(6000);
    CHECK(g.commands == 5 && IS("coop_mapName", "sp_ny_harbor") && IS("coop_start", ""));
    again_at = "";

    // Continue: the start point in the settings is for the first start. The partner leaves before the next part is reached: there again.
    begin("host", 1, "sp_dubai", "elevator");
    menu_up(); wait_ms(3000); partner(1); wait_ms(6000);
    CHECK(g.commands == 2 && IS("coop_mapName", "sp_dubai") && IS("coop_start", "elevator"));
    load_level(); level_runs(); wait_ms(1000);
    g.client = 0, g.running[DVAR_VALUE] = 0, g.party = 1, g.menu = 1; partner(0); wait_ms(10000);
    partner(1); wait_ms(6000);
    CHECK(g.commands == 3 && IS("coop_mapName", "sp_dubai") && IS("coop_start", "elevator"));
    // They go to another mission and pick the first one once more: from its beginning, also when the partner leaves then.
    load_level(); level_runs(); wait_ms(1000);
    g.client = 0, g.running[DVAR_VALUE] = 0, g.party = 1, g.menu = 1; partner(0); wait_ms(10000);
    type_in("cw3_host sp_dubai"); partner(1); wait_ms(6000);
    CHECK(g.commands == 4 && IS("coop_mapName", "sp_dubai") && IS("coop_start", ""));
    load_level(); level_runs(); wait_ms(1000);
    g.client = 0, g.running[DVAR_VALUE] = 0, g.party = 1, g.menu = 1; partner(0); wait_ms(10000);
    partner(1); wait_ms(6000);
    CHECK(g.commands == 5 && IS("coop_mapName", "sp_dubai") && IS("coop_start", ""));
}

static void test_failures(void)
{
    printf("when something does not work\n");
    begin("host", 1, "sp_ny_manhattan", NULL);
    g.lobby_works = 0; menu_up(); wait_ms(80000);
    CHECK(g.commands == 6 && !strcmp(status_of("launch"), "failed: the lobby does not open"));
    begin("host", 1, "sp_ny_manhattan", NULL);
    menu_up(); wait_ms(3000); partner(1); wait_ms(60000);
    CHECK(g.commands == 6 && !strcmp(status_of("launch"), "failed: the game does not launch")); // 1 lobby + 5 tries
    type_in("cw3_host london"); wait_ms(100);
    CHECK(!strcmp(status_of("launch"), "lobby 2 of 2 london")); // another try
    begin("host", 1, "no_such_map", NULL);
    menu_up(); wait_ms(10000);
    CHECK(!g.commands);
    begin("host", 0, NULL, NULL);
    menu_up(); wait_ms(10000);
    CHECK(!g.commands); // auto = 0: nothing by itself
    type_in("cw3_host hambrug"); wait_ms(3000);
    CHECK(!g.commands && strstr(status_of("launch"), "'hambrug' is not a mission"));
    type_in("cw3_host so_test"); wait_ms(3000);
    CHECK(!g.commands && strstr(status_of("launch"), "not a mission")); // it is there, but not for players
    g.dev = 1;
    type_in("cw3_host hambrug"); wait_ms(3000);
    CHECK(!g.commands && strstr(status_of("launch"), "hambrug is not installed"));
    g.dev = 0;
    type_in("cw3_host a;quit"); type_in("cw3_host ../x"); wait_ms(3000);
    CHECK(!g.commands);
    begin("off", 1, "sp_ny_manhattan", NULL);
    menu_up(); wait_ms(10000); leave_command();
    CHECK(!g.commands && !strcmp(status_of("launch"), "off"));
}

// What comes from the partner, in place of the name of a map: nothing of it may reach the console.
static void test_foul_play(void)
{
    printf("what a partner could send\n");
    static const char *const bad[][3] = { // map, start point, dev
        {"sp_dubai;quit", "", ""}, {"sp_dubai\nquit", "", ""}, {"sp_dubai quit", "", ""}, {"\"", "", ""}, {"..\\x", "", ""}, {"%s%n", "", ""}, {"", "", ""}, {"no_such_map", "", ""},
        {"so_killspree_paris_a", "so_char_host", ""}, {"mp_dome", "", ""}, {"sp_dubaiaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", "", ""},
        {"sp_dubai", "a;quit", ""}, {"sp_dubai", "a\nquit", ""}, {"sp_dubai", "\"", ""}, {"sp_dubai;quit", "", "1"}, {"no_such_map", "", "1"}, {"sp_dubai", "a;quit", "1"} };
    for (int side = 0; side < 2; side++) for (int i = 0; i < ARRAYSIZE(bad); i++) {
        begin(side ? "join" : "host", 0, NULL, NULL);
        g.dev = *bad[i][2] != 0;
        menu_up(); wait_ms(5000);
        g.active = g.party = g.session[SESSION_ACTIVE] = 1, g.members = 2, g.host = !side;
        wait_ms(1000);
        dvar_set("coop_mapName", bad[i][0]), dvar_set("coop_start", bad[i][1]), dvar_set("start", "untouched"), dvar_set("specialops", "1");
        const int before = g.commands;
        for (int k = 0; k < 3; k++) launch_map_hook(0); // the game calls in every frame, until its lobby is closed
        const int nothing = !g.launched && g.commands == before && IS("start", "untouched") && IS("specialops", "1");
        if (!nothing) printf("    \"%s\" \"%s\"\n", bad[i][0], bad[i][1]);
        CHECK(nothing && g.ended == 1 && strstr(g.said, "was not started") && !strpbrk(g.said, "\n;%\""));
        CHECK(!strncmp(status_of("launch"), "failed: ", 8) && !strpbrk(status_of("launch"), "\n;%\""));
        wait_ms(4000);
        CHECK(!g.active && !strncmp(status_of("launch"), "failed: ", 8) && g.menus == 1 && want == WANT_NOTHING); // back in the menu, and it still says why
    }
    begin("join", 0, NULL, NULL); // the next one is all right
    menu_up(); wait_ms(5000);
    g.active = g.party = g.session[SESSION_ACTIVE] = 1, g.members = 2;
    dvar_set("coop_mapName", "x;quit"); launch_map_hook(0); wait_ms(8000);
    g.active = g.party = g.session[SESSION_ACTIVE] = 1, g.members = 2; wait_ms(1000);
    CHECK(!strncmp(status_of("launch"), "lobby 2 of 2", 12));
    dvar_set("coop_mapName", "SP_DUBAI"), dvar_set("coop_start", "prologue:a-b c.d_1"); load_level();
    CHECK(g.launched == 1 && !strcmp(status_of("launch"), "loading SP_DUBAI") && g.ended == 1);
    begin("join", 0, NULL, NULL); // dev = 1: any map that is there
    g.dev = 1; menu_up(); wait_ms(1000); g.active = g.party = g.session[SESSION_ACTIVE] = 1, g.members = 2;
    dvar_set("coop_mapName", "so_test"), dvar_set("coop_start", "so_char_host"); load_level();
    CHECK(g.launched == 1 && IS("specialops", "1"));

    printf("our scripts do not fit\n");
    begin("host", 1, "sp_dubai", NULL);
    g.problem = "the file is damaged. Install the mod again";
    menu_up(); wait_ms(20000);
    CHECK(!g.commands && !strcmp(status_of("launch"), "failed: the file is damaged. Install the mod again")); // not even a lobby
    begin("join", 1, NULL, NULL);
    menu_up(); wait_ms(5000);
    g.active = g.party = g.session[SESSION_ACTIVE] = 1, g.members = 2, g.problem = "the file is damaged. Install the mod again";
    dvar_set("coop_mapName", "sp_dubai"), dvar_set("coop_start", ""); load_level();
    CHECK(!g.launched && g.ended == 1 && strstr(g.said, "Install the mod again") && strstr(status_of("launch"), "Install the mod again"));
    // It shows only while the mission loads (scripts.c): the game is back in the menu, the reason stays, and nobody tries the same again.
    begin("host", 1, "sp_dubai", NULL);
    menu_up(); wait_ms(3000); partner(1); wait_ms(3000); load_level(); wait_ms(5000);
    launch_failed("script 224 is another one");
    g.client = 0, g.waiting = 0, g.active = 0; wait_ms(20000);
    CHECK(!strcmp(status_of("launch"), "failed: script 224 is another one") && g.menu == 1 && IS("specialops", "0"));
    const int before = g.commands;
    g.active = g.party = g.host = g.session[SESSION_ACTIVE] = 1; partner(1); wait_ms(20000);
    CHECK(g.commands == before);
}

static void test_names(void)
{
    printf("missions a player types\n");
    static const char *const typed[][4] = { // typed, map, start point in the launch message, "prologue_select"
        {"cw3_host", "sp_ny_manhattan", "intro", "0"}, {"cw3_host goalpost", "hamburg", "", "0"}, {"cw3_host 1", "sp_intro", "prologue:", "1"}, {"cw3_host 4", "sp_intro", "", "0"},
        {"cw3_host black tuesday", "sp_ny_manhattan", "intro", "0"}, {"cw3_host Black Tuesday rooftop", "sp_ny_manhattan", "rooftop", "0"}, {"cw3_host dubai a b c", "sp_dubai", "a b c", "0"},
        {"cw3_host prologue bar", "sp_intro", "prologue:bar", "1"} };
    for (int i = 0; i < ARRAYSIZE(typed); i++) {
        begin("host", 0, NULL, NULL);
        menu_up(); wait_ms(100); type_in(typed[i][0]); wait_ms(3000); partner(1); wait_ms(3000);
        const int sent = IS("coop_mapName", typed[i][1]) && IS("coop_start", typed[i][2]) && strstr(g.command, "coopLaunch");
        load_level(); // on both PCs: the joiner has only these two settings
        const char *from = strncmp(typed[i][2], "prologue:", 9) ? typed[i][2] : typed[i][2] + 9;
        if (!sent || !IS("start", from) || !IS("prologue_select", typed[i][3])) printf("    %s: %s \"%s\"\n", typed[i][0], dvar_get("coop_mapName"), dvar_get("coop_start"));
        CHECK(sent && IS("start", from) && IS("prologue_select", typed[i][3]));
    }
    begin("host", 1, "goalpost", "street_x"); // from cw3.ini
    menu_up(); wait_ms(3000);
    CHECK(IS("coop_mapName", "hamburg") && !strcmp(start, "street_x"));
    set_wanted(WANT_NOTHING); type_in("cw3_host london");
    CHECK(!strcmp(map, "london") && !*start); // the start point belongs to the mission in cw3.ini only
}

// Black Tuesday with the ride before it, and both skip that: the mission's script sets cw3_skip and the start point on both PCs.
static void test_opening(void)
{
    printf("the opening of Black Tuesday\n");
    static const struct { int opening; const char *typed, *map, *start, *own; } from[] = { {0, "cw3_host", "sp_ny_manhattan", "intro", NULL}, {-1, "cw3_host", "sp_ny_manhattan", "manhattan skip briefing", NULL},
        {1, "cw3_host", "sp_ny_manhattan", "intro", NULL}, {1, "cw3_host black tuesday", "sp_ny_manhattan", "intro", NULL}, {1, "cw3_host goalpost", "hamburg", "", NULL}, {1, "cw3_host black tuesday jammer", "sp_ny_manhattan", "jammer", NULL},
        {1, "cw3_host", "sp_ny_manhattan", "tiffanys", "tiffanys"}, {0, "cw3_host black tuesday intro", "sp_ny_manhattan", "intro", NULL} };
    for (int i = 0; i < ARRAYSIZE(from); i++) {
        begin("host", 0, NULL, from[i].own);
        g.opening = from[i].opening;
        menu_up(); wait_ms(100); type_in(from[i].typed);
        if (strcmp(map, from[i].map) || strcmp(start, from[i].start)) printf("    %d, %s: %s \"%s\"\n", from[i].opening, from[i].typed, map, start);
        CHECK(!strcmp(map, from[i].map) && !strcmp(start, from[i].start));
    }
    for (int join = 0; join < 2; join++) {
        begin(join ? "join" : "host", 0, NULL, NULL);
        menu_up(); wait_ms(3000);
        g.active = 1, g.host = !join, g.party = g.session[SESSION_ACTIVE] = 1, g.members = 2;
        dvar_set("coop_mapName", "sp_ny_manhattan"), dvar_set("coop_start", "intro");
        wait_ms(1000); load_level(); level_runs(); wait_ms(1000);
        CHECK(IS("start", "intro") && !strcmp(status_of("launch"), "inlevel sp_ny_manhattan"));
        const int before = g.commands;
        wait_ms(10000);
        CHECK(g.commands == before); // nobody has asked for it
        dvar_set("start", DEFAULT_START), dvar_set("cw3_skip", "1"); wait_ms(100);
        CHECK(join ? g.commands == before : g.commands == before + 1 && !strcmp(g.command, "fast_restart")); // the host alone starts again
        CHECK(IS("cw3_skip", "0") && IS("start", DEFAULT_START));
        wait_ms(20000);
        CHECK(g.commands == before + !join); // once
    }
    dvar_set("coop_mapName", "hamburg"), dvar_set("coop_start", ""); load_level(); level_runs(); wait_ms(1000); // another mission has nothing to do with it
    dvar_set("cw3_skip", "1"); wait_ms(100);
    CHECK(IS("cw3_skip", "1"));
}

static void test_joiner(void)
{
    printf("joining\n");
    begin("join", 1, NULL, NULL);
    menu_up(); wait_ms(20000);
    CHECK(!g.commands); // lan.c brings him in
    g.active = g.party = g.session[SESSION_ACTIVE] = 1, g.members = 2;
    dvar_set("coop_mapName", "sp_ny_harbor"), dvar_set("coop_start", ""), dvar_set("start", "old"), dvar_set("specialops", "1");
    wait_ms(1000); load_level();
    CHECK(IS("start", "") && IS("specialops", "0") && IS("gameMode", "so"));
    g.sent = 1; wait_ms(31000);
    CHECK(g.sent == 1);
    wait_ms(2000);
    CHECK(g.sent == 0); // a slow host: he says again that he is ready
    level_runs(); wait_ms(1000);
    CHECK(!strcmp(status_of("launch"), "inlevel sp_ny_harbor"));
    g.client = 0, g.running[DVAR_VALUE] = 0, g.party = 1, g.host = 1, g.menu = 1; wait_ms(8000); // the host has closed; the game made a lobby here
    CHECK(g.closed == 1 && !g.active && want == WANT_NOTHING && IS("specialops", "0") && IS("gameMode", "none") && g.menus == 1);
    wait_ms(20000);
    CHECK(g.closed == 1 && !g.stayed_out);

    printf("leaving\n");
    g.active = g.party = g.session[SESSION_ACTIVE] = 1, g.host = 0; load_level(); level_runs(); wait_ms(1000);
    type_in("cw3_leave"); wait_ms(3000);
    CHECK(!strcmp(g.command, "disconnect") && g.stayed_out == 1 && want == WANT_NOTHING && IS("specialops", "0") && IS("start", ""));
}

int main(int argc, char **argv)
{
    talk = argc > 1 && !strcmp(argv[1], "--log");
    static const char *const files[] = { "build\\saves-test", "build\\saves-test\\zone", "build\\saves-test\\zone\\english" };
    for (int i = 0; i < ARRAYSIZE(files); i++) CreateDirectoryA(files[i], NULL);
    for (int i = 0; i < ARRAYSIZE(missions) + 3; i++) {
        static const char *const more[] = { "so_test", "so_killspree_paris_a", "mp_dome" };
        char path[MAX_PATH];
        sprintf_s(path, sizeof(path), "%s\\%s.ff", files[2], i < ARRAYSIZE(missions) ? missions[i].map : more[i - ARRAYSIZE(missions)]);
        const HANDLE h = CreateFileA(path, GENERIC_WRITE, 0, NULL, OPEN_ALWAYS, 0, NULL);
        if (h == INVALID_HANDLE_VALUE) { printf("cannot write %s: start this in the project's folder\n", path); return 2; }
        CloseHandle(h);
    }
    test_host();
    test_failures();
    test_foul_play();
    test_names();
    test_opening();
    test_joiner();
    printf("launch: %d checks passed, %d failed\n", passed, failed);
    return failed != 0;
}
