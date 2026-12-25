// Starts a mission for two players without the menus (docs/re/LEVEL-LOAD.md, MENUS-FLOW.md, COOP-SESSION.md).
//   cw3_host [mission] [start point]   opens a private lobby, waits for the partner, then starts the mission on both PCs.
//                        mission: a number, name or title from cw3_missions; with dev = 1 also any other map (so_...)
//   cw3_missions         lists the campaign
//   cw3_leave            ends the mission or the lobby and goes back to the main menu
// With role = host and auto = 1 the first happens once by itself as soon as the menu is up (map, start: see mod.h).
// Black Tuesday begins in the crashed car, or with opening = 0 on the host's PC on the street behind it. Both can skip that: the
// mission's script (maps/_cw3_ny_manhattan) then sets cw3_skip and the start point on both PCs, and the host starts the level again.
// The partner's side is cw3_join in lan.c; once in the lobby, the host's launch message starts the map there too.
// The game's own launch does the work: startPrivateListen, coopLaunch, and Coop_LaunchMap on both PCs.
//
// specialops, decided: 1 for so_ maps, 0 for every other map, set on both PCs right before the map command and held there.
// At 0 the campaign scripts run their own branches (weapons, AI). The host's wait for ready stats would then never end
// (263835), so the value is 1 during SV_InitCoOpPlayerStates only; no script runs in there. With 0, _load leaves
// level.laststand_type at 0: no revive. The script part has to set it to 1 (docs/blueprint/MW2-LESSONS.md, trap 2).
#include "mod.h"
#include "missions.h" // the campaign, and how a mission is typed
#include "session.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define DVAR_FLAGS 8            // 26A05A
#define DVAR_VALUE 0x10         // 263831
#define DVAR_READABLE 0x80      // one of the flags 20C4h that let a script read a setting in co-op, 26A05A
#define SLOT_SIZE 0x2670        // 2638CB
#define RECORD_SIZE 0x3E80      // 2638C4
#define MEMBER_SIZE 0x3C        // 86BC7
#define SESSION_ACTIVE 0x10     // 86A18
#define SLOT_THIS_PC 2          // 26384B
#define STATS_READY 0x7F        // 263882
#define MENU_MAIN 1             // states of UI_SetActiveMenu, docs/re/MENUS-FLOW.md
#define LOAD_WAIT_MS "300000"   // the game allows 90 s between the two PCs; a slow disk needs more
#define DEFAULT_MAP "sp_ny_manhattan"
#define DEFAULT_START "manhattan skip briefing" // the first start point that puts player one on foot, armed
#define OPENING_START "intro"   // the opening before it, by its name
#define OPENING 1               // opening = in cw3.ini, 0: on the street
#define PROLOGUE "prologue:"    // in front of the start point in the launch message: sp_intro as the prologue

// ---- the game

static const uint8_t *coop_active;            // 6446AC
static const uint8_t *coop_is_host;           // 247ADD3
static const uint8_t *waiting_for_load;       // 24A2E8A
static uint8_t *loaded_was_sent;              // 24AB474, joiner
static const uint8_t *party_active;           // 6F5E75
static uint8_t **party_session;               // 6F5E80
static volatile int32_t *member_heard;        // 6F5EAC, one per member, 3Ch apart
static const int32_t *client_state;           // 6E2558: 0 menu, 1 film, 3 launching, 4 and up in a level
static const int32_t *menu_state;             // 2615B20
static uint8_t **sv_running, **specialops;    // 1EFB780, 252B618: pointers to the settings
static const uint8_t *slots;                  // 647A00
static uint8_t *stats_ready;                  // 252F469

static uint8_t (*Party_IsReadyToLaunch)(void);
static int (*Session_CountMembers)(void *session);
static void (*UI_SetActiveMenu)(int client, int state);
static uint8_t *(*Dvar_FindVar)(const char *name);
static int (*Sys_Milliseconds)(void);

static void (*launch_map)(int client);
static void (*party_frame)(void);
static void (*init_player_states)(void);

// ---- what we are doing

typedef enum { WANT_NOTHING, WANT_HOST, WANT_LEAVE } Want;
typedef enum { AT_START, AT_MENU, AT_LOBBY, AT_LOADING, AT_LEVEL, AT_ENDED } Phase;

static int works;                   // all addresses fit and the launch hook is in
static int joiner;                  // role = join
static Want want;
static Phase phase;
static ULONGLONG phase_since, next_try, ready_since, told_at, resend_at;
static int tries, launches, launch_sent, relaunched_after;
static char map[64], start[80], level[64]; // what to host; level: the map that runs or ran last
static char began[80];                     // the start point that map was begun at
static int level_prologue;                 // that map was the prologue
static ULONGLONG level_since;
static int auto_done, held;
static int gave_up;                        // the reason stays in the status
static char refusal[260];                  // why no mission was started; stays in the status until the next one

static int is_so(const char *name) { return !_strnicmp(name, "so_", 3); }
static int dvar_byte(uint8_t **d) { return d && *d ? (*d)[DVAR_VALUE] : 0; }
static int session_up(void) { return *coop_active && *party_active && *party_session && (*party_session)[SESSION_ACTIVE]; }
static int members(void) { return session_up() ? Session_CountMembers(*party_session) : 0; }
static int in_menu(void) { return *client_state == 0 && !dvar_byte(sv_running) && *menu_state != 0; }

static void set_wanted(Want w)
{
    want = w;
    tries = launch_sent = gave_up = 0;
    next_try = ready_since = told_at = 0;
}

// session.h: back to the menu, and the reason stays.
void launch_failed(const char *why)
{
    strncpy_s(refusal, sizeof(refusal), why, _TRUNCATE);
    relaunched_after = launches; // the same mission would only fail again
    set_wanted(WANT_LEAVE);
    status_set("launch", "failed: %s", refusal);
}

// Map and start point come from the partner on the joiner's PC, and from a menu, the console or cw3.ini on the host's. The game puts the
// name into the line "map <name>" for its console (265B93): with a line end or a semicolon in it, the partner would run commands here.
// So only a mission of the campaign may start, with dev = 1 any map of the game. NULL: it may.
static const char *not_startable(const char *name, const char *from)
{
    static char text[160];
    char clean[MAP_MAX];
    safe_text(clean, sizeof(clean), name);
    if (!*name || !is_map_text(name) || (!mission_on(name, 0) && !cfg_int("dev", 0)))
        _snprintf_s(text, sizeof(text), _TRUNCATE, "'%s' is not a mission of the campaign", clean);
    else if (!have_map(name)) _snprintf_s(text, sizeof(text), _TRUNCATE, "the map %s is not installed", clean);
    else if (!is_start_text(from)) _snprintf_s(text, sizeof(text), _TRUNCATE, "the start point for %s is not possible", clean);
    else return NULL;
    return text;
}

// In co-op a script reads a setting only when it has one of the flags 20C4h; without one it gets an empty text (26A040).
static void make_readable(const char *name)
{
    uint8_t *d = Dvar_FindVar(name);
    if (d) *(uint32_t *)(d + DVAR_FLAGS) |= DVAR_READABLE;
    else log_printf("launch: setting %s does not exist", name);
}

// ---- hooks

// Coop_LaunchMap, 265A50, runs on both PCs right before "map <coop_mapName>". The launch message carries map, seed,
// difficulty and coop_start, but not specialops and gameMode, and the lobby menu may have changed them. So they are set here.
// Every launch passes here, also the next mission and the way back after a checkpoint (saves.c). So this is where map and start point are
// looked at, before anything is set or put into the console. The game calls again in the next frame until its lobby is closed.
static void launch_map_hook(int client)
{
    char name[1024]; // a copy: dvar_get's own text is gone after seven more calls (at 23:01 the level was called "0"). As long as that text can be
    strcpy_s(name, sizeof(name), dvar_get("coop_mapName")); // get, so that nothing is cut off before it is looked at
    const char *why = not_startable(name, dvar_get("coop_start"));
    if (!why) why = scripts_problem();
    if (why) {
        char text[360];
        if (want == WANT_LEAVE && *refusal) return; // said already
        _snprintf_s(text, sizeof(text), _TRUNCATE, "The mission was not started: %s. Both PCs need the same version of the mod and all missions of the game.", why);
        log_printf("launch: REFUSED: %s (asked for by %s)", why, *coop_is_host ? "this PC" : "the host");
        launch_failed(why);
        lan_end(text);
        return;
    }
    *refusal = 0;
    const int so = is_so(name);
    dvar_set("specialops", so ? "1" : "0");
    dvar_set("gameMode", "so"); // keeps the game from changing the level or loading a save by itself (134D60, LEVEL-LOAD.md)
    dvar_set("ui_autoContinue", "0"); // would end the pause before the partner is there
    dvar_set("coop_maxServerLoadWaitTime", LOAD_WAIT_MS);
    dvar_set("coop_hosttimeout", "60000"); // the game drops a partner who is silent for 10 s after the load (269D76, 26623D)
    // Read by maps/_cw3, has to be equal on both PCs. From the lobby only: later missions keep what cw3_god (saves.c) has set.
    // Without god it stays as it is: with dev = 1 on one PC only, "0" here and "" there would count as a difference.
    if (cfg_int("dev", 0) && *client_state == 0 && (cfg_int("god", 0) || *dvar_get("cw3_god"))) dvar_set("cw3_god", cfg_int("god", 0) ? "1" : "0");
    level_prologue = 0;
    *began = 0;
    if (!so) {
        // Campaign maps don't use coop_start, so the host sends the start point in it: it is in the message that is repeated
        // until it arrives, while the heartbeat with "start" may get lost.
        const char *from = dvar_get("coop_start");
        level_prologue = !_strnicmp(from, PROLOGUE, sizeof(PROLOGUE) - 1);
        if (level_prologue) from += sizeof(PROLOGUE) - 1;
        if (_strnicmp(from, "so_", 3)) strncpy_s(began, sizeof(began), from, _TRUNCATE);
        dvar_set("start", began);
        dvar_set("prologue_select", level_prologue ? "1" : "0");
        make_readable("start");
        make_readable("prologue_select");
    }
    parts_begin();
    strncpy_s(level, sizeof(level), name, _TRUNCATE);
    phase = AT_LOADING;
    phase_since = level_since = resend_at = GetTickCount64();
    held = 0;
    launches++;
    if (want == WANT_HOST) want = WANT_NOTHING; // done; ending the level does not start it again
    status_set("launch", "loading %s", level);
    log_printf("launch: both players start %s%s, start point \"%s\", specialops %s, gameMode %s, coop %s, difficulty %s, %s", level, level_prologue ? " (prologue)" : "", dvar_get("start"),
               dvar_get("specialops"), dvar_get("gameMode"), dvar_get("coop"), dvar_get("g_gameskill"), *coop_is_host ? "host" : "partner");
    log_flush();
    launch_map(client);
}

// Party_Frame, 86A00, drops a member it has not heard for 12 s (86BA9). A PC that loads a level says nothing for longer than
// that, so nobody counts as silent until both have loaded. The game's own load wait still ends it when the partner is gone.
static void party_frame_hook(void)
{
    if (*coop_active && (*waiting_for_load || *client_state == 3)) {
        const int now = Sys_Milliseconds();
        for (int i = 0; i < 2; i++) *(volatile int32_t *)((volatile uint8_t *)member_heard + i * MEMBER_SIZE) = now;
    }
    party_frame();
}

// SV_InitCoOpPlayerStates, 263790: see the top of this file. gates.c does the same around the call; both together do no harm, and this one
// is there when that part is off.
static void init_player_states_hook(void)
{
    uint8_t *value = *coop_active && *specialops ? *specialops + DVAR_VALUE : NULL;
    const uint8_t was = value ? *value : 0;
    if (value) *value = 1;
    init_player_states();
    if (value) *value = was;
}

// ---- a mistake in the game that stops a level from loading

// DB_IsXAssetDefault, A6430, takes a share of the lock on the list of loaded files (A648C). When it finds no file with that
// name it returns without giving the share back (A6503 to A651C; the other way out does it at A6525). From then on nothing can
// be added to the list, and the next load waits forever on both threads. The unmodified game only asks about names it has just
// looked up, so it never gets there. scripts.c did until 05:47 on 2026-12-23: both copies hung in the first co-op load, share
// count 1. It no longer asks, so this is a safety net; no run has shown it at work.
static volatile LONG *list_readers; // C5CEE8

static int file_not_found(void)
{
    InterlockedDecrement(list_readers);
    return 1;
}

static void repair_file_lock(void)
{
    // At A6503: mov eax,1. Same length as a call, and that call may change every register the code after it does not restore.
    uint8_t *at = game_at("launch: file not found", 0xA6503, "B8 01 00 00 00 48 8B 5C 24 30 48 8B 6C 24 38 48 8B 74 24 40 48 83 C4 20 5F C3");
    list_readers = game_data_at("launch: list readers", 0xA5AD0, "8B 05 12 74 BB 00");
    static const uint8_t old[5] = {0xB8, 1, 0, 0, 0}, call[5] = {0xE8, 0, 0, 0, 0};
    DWORD was;
    if (!at || !list_readers || !VirtualProtect(at, sizeof(call), PAGE_EXECUTE_READWRITE, &was)) return;
    memcpy(at, call, sizeof(call)); // the game has not started yet, nothing runs here between these two steps
    const HookResult r = hook_call_site("DB_IsXAssetDefault, not found", at, (void *)file_not_found, NULL);
    if (r != HOOK_OK) {
        memcpy(at, old, sizeof(old));
        log_printf("launch: DB_IsXAssetDefault: %s", hook_result_text(r));
    }
    VirtualProtect(at, sizeof(call), was, &was);
    FlushInstructionCache(GetCurrentProcess(), at, sizeof(call));
}

// ---- commands

static int usable(void)
{
    if (!works) log_printf("launch: not available, see the lines about launch at the start of this log");
    return works;
}

static void begin_host(const char *name, int prologue, const char *from)
{
    const Mission *m = mission_on(name, prologue);
    const char *why = not_startable(name, from);
    if (!why) why = scripts_problem();
    if (why) {
        log_printf("launch: %s. cw3_missions lists the campaign", why);
        status_set("launch", "failed: %s", why);
        return;
    }
    *refusal = 0;
    strcpy_s(map, sizeof(map), name);
    _snprintf_s(start, sizeof(start), _TRUNCATE, "%s%s", prologue ? PROLOGUE : "", from);
    set_wanted(WANT_HOST);
    log_printf("launch: host %s (%s), start point \"%s\"", map, m ? m->title : "not from the campaign", from);
}

int launch_is_prologue(void) { return level_prologue; }

// The start point in cw3.ini belongs to the mission in cw3.ini, and only to the first start: it is where Continue goes on. Whoever picks that
// mission again later in the same evening wants its beginning.
static const char *start_for(const char *name, int prologue)
{
    const char *own = cfg_str("map", DEFAULT_MAP), *usual = _stricmp(name, DEFAULT_MAP) ? "" : cfg_int("opening", OPENING) ? OPENING_START : DEFAULT_START;
    const Mission *m = mission_named(own);
    if (launches) return usual;
    return !_stricmp(m ? m->map : own, name) && (m ? m->prologue : 0) == prologue ? cfg_str("start", usual) : usual;
}

static void begin_host_from_settings(void)
{
    const char *text = cfg_str("map", DEFAULT_MAP);
    const Mission *m = mission_named(text);
    const char *name = m ? m->map : text;
    const int prologue = m ? m->prologue : 0;
    begin_host(name, prologue, start_for(name, prologue));
}

static void host_command(void)
{
    if (!usable()) return;
    if (con_argc() < 2) { begin_host_from_settings(); return; }
    const TypedMission t = typed_mission();
    const int prologue = t.mission ? t.mission->prologue : 0;
    begin_host(t.map, prologue, t.has_start ? t.start : start_for(t.map, prologue));
}

static void missions_command(void)
{
    for (int i = 0; i < ARRAYSIZE(missions); i++)
        log_printf("%2d  %-22s %s%s", i + 1, missions[i].title, missions[i].map, have_map(missions[i].map) ? "" : "  (not installed)");
    log_printf("cw3_host <number, title or map> [start point]");
}

static void leave_command(void)
{
    if (!usable()) return;
    lan_stay_out();
    set_wanted(WANT_LEAVE);
}

// ---- every frame

static void say_waiting(ULONGLONG now, const char *what)
{
    if (now < told_at) return;
    told_at = now + 15000;
    log_printf("launch: %s (players %d, co-op %d, client state %d, menu %d)", what, members(), *coop_active, *client_state, *menu_state);
}

static void session_settings(void)
{
    dvar_set("solo_play", "0");
    dvar_set("gameMode", "so");
    dvar_set("so_survival", _strnicmp(map, "so_survival_", 12) ? "0" : "1");
    dvar_set("survival_chaos", "0");
    dvar_set("dw_presence_coop_join_active", "0"); // don't announce the lobby to the online service (82B04)
    dvar_set("coop_maxServerLoadWaitTime", LOAD_WAIT_MS);
}

static void host_step(ULONGLONG now)
{
    if (*coop_active && !*coop_is_host) { log_printf("launch: this PC is in someone's lobby, use cw3_leave first"); set_wanted(WANT_NOTHING); return; }
    if (!session_up()) {
        ready_since = 0;
        if (!in_menu() || now < next_try) { say_waiting(now, "waiting for the menu before hosting"); return; }
        next_try = now + 10000;
        if (tries++) log_printf("launch: the lobby did not open, attempt %d", tries);
        if (tries > 6) { status_set("launch", "failed: the lobby does not open"); set_wanted(WANT_NOTHING); return; }
        session_settings();
        dvar_set("coop_mapName", map);
        con_exec("startPrivateListenNoMenuChange");
        return;
    }
    // coop_mapName again and again: the lobby's own menu may write a map of its own over it.
    if (_stricmp(dvar_get("coop_mapName"), map)) dvar_set("coop_mapName", map);
    if (!Party_IsReadyToLaunch()) { // two members, no answer pending, line test over (87790)
        ready_since = 0;
        say_waiting(now, members() == 2 ? "the partner is here, the game is still testing the line" : "waiting for the partner");
        return;
    }
    if (!ready_since) { ready_since = now; log_printf("launch: the partner is ready"); }
    if (now - ready_since < 1500 || *client_state != 0) return; // a heartbeat or two, so the partner knows the lobby as well
    if (launch_sent && now < next_try) return;
    if (launch_sent++ >= 5) { status_set("launch", "failed: the game does not launch"); set_wanted(WANT_NOTHING); gave_up = 1; return; }
    next_try = now + 5000;
    const int skill = cfg_int("skill", 1) & 3;
    char line[64], number[8];
    _snprintf_s(number, sizeof(number), _TRUNCATE, "%d", skill);
    _snprintf_s(line, sizeof(line), _TRUNCATE, "setNetCoOpDifficulty %d; coopLaunch", skill);
    session_settings();
    dvar_set("g_gameskill", number);
    dvar_set("start", is_so(map) ? "" : start);
    dvar_set("coop_start", is_so(map) ? "so_char_host" : start);
    con_exec(line);
}

static void leave_step(ULONGLONG now)
{
    if (now < next_try) return;
    next_try = now + 1000;
    if (dvar_byte(sv_running) || *client_state >= 3) {
        if (++tries == 1 || tries % 10 == 0) con_exec("disconnect"); // tells the partner (268590)
        return;
    }
    if (*coop_active) { con_exec("stopPrivateListen"); return; }
    dvar_set("specialops", "0"); // or the game opens the Spec Ops menu (2B01D0)
    dvar_set("so_survival", "0");
    dvar_set("gameMode", "none");
    dvar_set("start", "");
    UI_SetActiveMenu(0, MENU_MAIN);
    set_wanted(WANT_NOTHING);
    log_printf("launch: back at the main menu");
}

static Phase look(ULONGLONG now)
{
    if (dvar_byte(sv_running) && *client_state >= 4) {
        if (!*coop_active || !*waiting_for_load) return AT_LEVEL;
        return AT_LOADING;
    }
    if (*client_state >= 3 || (phase == AT_LOADING && now - phase_since < 10000)) return AT_LOADING; // the map command comes a frame later
    if (phase == AT_LOADING || phase == AT_LEVEL || (phase == AT_ENDED && now - phase_since < 5000)) return AT_ENDED;
    if (session_up()) return AT_LOBBY;
    return in_menu() ? AT_MENU : phase == AT_START ? AT_START : AT_MENU;
}

static void enter(Phase next, ULONGLONG now)
{
    const Phase was = phase;
    gave_up = 0;
    if (next == AT_LEVEL || (next == AT_LOBBY && was == AT_MENU && now - phase_since > 3000 && want != WANT_LEAVE)) *refusal = 0; // something new has begun
    if (next == AT_LOADING || (next == AT_LEVEL && was != AT_LOADING)) { // also a map started by hand, or a restart
        const char *name = dvar_get("mapname");
        if (*name && (was != AT_LOADING || !*level)) strncpy_s(level, sizeof(level), name, _TRUNCATE);
        if (was != AT_LEVEL) level_since = now;
    }
    phase = next;
    phase_since = now;
    switch (next) {
    case AT_MENU: if (!*refusal) status_set("launch", "menu"); break;
    case AT_LOBBY: break; // with the number of players, below
    case AT_LOADING: resend_at = now; status_set("launch", "loading %s", level); break;
    case AT_LEVEL:
        status_set("launch", "inlevel %s", level);
        log_printf("launch: %s runs after %llu ms, specialops %s, gameMode %s, start point \"%s\", stats %02x %02x, slots %d %d", level, now - level_since,
                   dvar_get("specialops"), dvar_get("gameMode"), dvar_get("start"), stats_ready[0], stats_ready[RECORD_SIZE], *(const int *)slots,
                   *(const int *)(slots + SLOT_SIZE));
        break;
    case AT_ENDED:
        if (!*refusal) status_set("launch", "ended %s", level);
        status_set("last_level", "%s, %llu s", level, (now - level_since) / 1000);
        held = 0;
        if (!*coop_active && want == WANT_NOTHING) { // the session is gone too: leave nothing of it in the settings
            dvar_set("specialops", "0");
            dvar_set("so_survival", "0");
            dvar_set("gameMode", "none");
            dvar_set("start", "");
        }
        break;
    default: break;
    }
}

static void while_loading(ULONGLONG now)
{
    if (!*waiting_for_load) return;
    if (!init_player_states) { // nobody could hook 263790: set the mark it leaves out. The stats themselves then stay empty here
        for (int i = 0; i < 2; i++) {
            uint8_t *mark = stats_ready + i * RECORD_SIZE;
            if (*(const int *)(slots + i * SLOT_SIZE) == SLOT_THIS_PC && *mark != STATS_READY) *mark = STATS_READY;
        }
    }
    // The partner says once that it has loaded. The game repeats that for 30 s (2CC601), then never again; a host that needs
    // longer would wait for nothing. Clearing this byte makes the game say it again (2662E9).
    if (*coop_is_host || !*loaded_was_sent) resend_at = now;
    else if (now - resend_at > 32000) {
        resend_at = now;
        *loaded_was_sent = 0;
        log_printf("launch: the host is still loading, telling it again that we are ready");
    }
}

// Both have skipped the opening. A restart loads nothing, and the game takes the partner along (coopRestart).
static void skip_opening(void)
{
    if (strcmp(dvar_get("cw3_skip"), "1")) return;
    dvar_set("cw3_skip", "0"); // on both PCs: it counts once
    if (joiner) return;
    log_printf("launch: both skip the opening, the level starts again at \"%s\"", dvar_get("start"));
    con_exec("fast_restart");
}

// Both are back in the lobby and the mission it stands for is won: nothing begins by itself (see the partner who is back, above).
static int stays_won(void) { return launches && *level && !_stricmp(dvar_get("coop_mapName"), level) && !parts_again(level); }

static void frame(void)
{
    if (!works) return;
    const ULONGLONG now = GetTickCount64();
    const Phase next = look(now);
    if (next != phase) enter(next, now);
    if (phase == AT_LOBBY && !gave_up && !*refusal) status_set("launch", "lobby %d of 2 %s%s", members(), dvar_get("coop_mapName"), stays_won() ? " won" : "");
    if (phase == AT_LOADING) while_loading(now);
    if (phase == AT_LEVEL && *coop_active && *specialops && !is_so(level) && (*specialops)[DVAR_VALUE]) { // MW2's partner had this happen
        (*specialops)[DVAR_VALUE] = 0;
        if (!held++) log_printf("launch: something switched specialops on during %s, switched off again", level);
    }
    if (phase == AT_LEVEL && *coop_active && !_stricmp(level, DEFAULT_MAP)) skip_opening();
    if (!auto_done && phase == AT_MENU && now - phase_since > 1500) {
        auto_done = 1;
        if (want == WANT_NOTHING && cfg_int("auto", 0) == 1 && !joiner) begin_host_from_settings();
    }
    // When the host closes its lobby, the game opens one of its own on the partner's PC (seen 2026-12-23). Nobody would find it
    // there, so back to the menu. lan.c calls the host again from there when auto = 1.
    if (joiner && want == WANT_NOTHING && *coop_active && *coop_is_host && (phase == AT_ENDED || phase == AT_LOBBY)) {
        log_printf("launch: the host has closed the lobby");
        set_wanted(WANT_LEAVE);
    }
    // The partner was gone and is back in the lobby: play the last mission again, from the part the two were in. A launch that failed is not
    // tried again, and a mission that is won is not played once more: the host picks another one.
    if (!joiner && want == WANT_NOTHING && phase == AT_LOBBY && launches && launches != relaunched_after && now - phase_since > 3000
        && cfg_int("auto", 0) == 1 && *level && !*refusal && Party_IsReadyToLaunch()) {
        char again[64];
        relaunched_after = launches;
        strcpy_s(again, sizeof(again), level);
        const char *part = parts_again(again);
        log_printf("launch: the partner is back%s", part ? "" : ", but this mission is won");
        if (part) begin_host(again, level_prologue, *part ? part : began);
    }
    if (phase == AT_ENDED && want != WANT_LEAVE) return;
    switch (want) {
    case WANT_HOST: if (phase < AT_LOADING) host_step(now); break;
    case WANT_LEAVE: leave_step(now); break;
    default: break;
    }
}

static void install(void)
{
    const char *role = cfg_str("role", "off");
    joiner = !_stricmp(role, "join");
    if (_stricmp(role, "host") && !joiner) { status_set("launch", "off"); return; }

    coop_active = game_data_at("launch: co-op flag", 0x2637E0, "80 3D C5 0E 3E 00 00");
    coop_is_host = game_data_at("launch: host flag", 0x2662D7, "80 3D F5 4A 21 02 00");
    waiting_for_load = game_data_at("launch: load wait flag", 0x2662CA, "80 3D B9 CB 23 02 00");
    loaded_was_sent = game_data_at("launch: loaded was sent", 0x2662E9, "80 3D 84 51 24 02 00");
    party_active = game_data_at("launch: party flag", 0x86A04, "80 3D 6A F4 66 00 00");
    party_session = game_data_at("launch: party session", 0x86A11, "48 8B 05 68 F4 66 00");
    member_heard = game_data_at("launch: last heard", 0x86B6A, "48 8D 3D 3B F3 66 00");
    client_state = game_data_at("launch: client state", 0x82B0B, "83 3D 46 FA 65 00 02");
    menu_state = game_data_at("launch: menu state", 0x29CCC9, "C7 05 4D 8E 37 02 00 00 00 00");
    sv_running = game_data_at("launch: sv_running", 0x80BBA, "48 8B 05 BF AB E7 01");
    specialops = game_data_at("launch: specialops", 0x263820, "48 8B 05 F1 7D 2C 02");
    slots = game_data_at("launch: player slots", 0x2637CD, "48 8D 2D 2C 42 3E 00");
    stats_ready = game_data_at("launch: stats marks", 0x269E35, "48 8D 15 2D 56 2C 02");
    *(void **)&Party_IsReadyToLaunch = game_at("launch: Party_IsReadyToLaunch", 0x87790, "48 83 EC 28 E8 87 E9 1D 00 84 C0 75 21");
    *(void **)&Session_CountMembers = game_at("launch: Session_CountMembers", 0x22CD40, "33 D2 38 51 68 0F 95 C2");
    *(void **)&UI_SetActiveMenu = game_at("launch: UI_SetActiveMenu", 0x29F3F0, "48 89 5C 24 08 57 48 83 EC 20 48 63 D9 48 8D 0D");
    *(void **)&Dvar_FindVar = game_at("launch: Dvar_FindVar", 0x2C3980, "E9 0B FF FF FF");
    *(void **)&Sys_Milliseconds = game_at("launch: Sys_Milliseconds", 0x2F2210, "48 83 EC 28 83 3D ?? ?? ?? ?? 00 75 26 FF 15");
    if (!coop_active || !coop_is_host || !waiting_for_load || !loaded_was_sent || !party_active || !party_session || !member_heard ||
        !client_state || !menu_state || !sv_running || !specialops || !slots || !stats_ready || !Party_IsReadyToLaunch || !Session_CountMembers ||
        !UI_SetActiveMenu || !Dvar_FindVar || !Sys_Milliseconds) {
        status_set("launch", "failed: this game build looks different");
        return;
    }

    HookResult r = hook_install("Coop_LaunchMap", game_at("launch: Coop_LaunchMap", 0x265A50, "48 89 5C 24 08 48 89 74 24 10 57 48 83 EC 20 48 63 C1"),
                                (void *)launch_map_hook, (void **)&launch_map);
    if (r != HOOK_OK) { // without it the two PCs could start with different settings
        log_printf("launch: Coop_LaunchMap: %s", hook_result_text(r));
        status_set("launch", "failed: the launch could not be prepared");
        return;
    }
    r = hook_install("Party_Frame", game_at("launch: Party_Frame", 0x86A00, "48 83 EC 28 80 3D 6A F4 66 00 00"), (void *)party_frame_hook, (void **)&party_frame);
    if (r != HOOK_OK) log_printf("launch: Party_Frame: %s. A load that takes 12 s longer on one PC ends the session", hook_result_text(r));
    r = hook_install("SV_InitCoOpPlayerStates", game_at("launch: SV_InitCoOpPlayerStates", 0x263790, "48 89 5C 24 10 48 89 6C 24 18 48 89 74 24 20 41 56 48 83 EC 20 33"),
                     (void *)init_player_states_hook, (void **)&init_player_states);
    if (r == HOOK_E_ALREADY) *(void **)&init_player_states = game_raw(0x263790); // gates.c has it: only a mark that it is taken care of
    else if (r != HOOK_OK) log_printf("launch: SV_InitCoOpPlayerStates: %s. The ready mark is set by hand instead", hook_result_text(r));

    repair_file_lock();
    if (!joiner) con_command("cw3_host", host_command);
    con_command("cw3_missions", missions_command);
    con_command("cw3_leave", leave_command);
    works = 1;
    status_set("launch", "starting");
}

const cw3_module mod_launch = { "launch", install, frame, NULL };
