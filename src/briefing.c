// The film before a mission. Each player sees his own to the end or skips it for himself; the mission starts for both, in the same
// step, when both are done.
//
// What the game does: every PC starts its film when it begins to load (8253F, only for a new mission, not for a restart or a
// checkpoint), and the loading screen goes on showing it when the level is there. Alone, that screen stays until the film is over
// or skipped. In co-op it goes away as soon as both PCs have loaded (29D28C), after about ten seconds, and takes the film with it.
//
// What we do: both games wait until each PC has said "I have loaded" (2662B0). This PC says it only when its own film is done.
// The partner's game then waits as it does for a slower PC, so nobody can cut the film of the other one, and a partner who is
// really gone is noticed as before (lan.c). The film runs on a thread of the game and does not care that the level stands still.
//
// Setting: briefing = 1 as above (default), 0 as the game does it. For a test (dev = 1 with auto = 1 or pilot) the default is 0.
// Status "briefing": off, ready, loading, playing, skipped, over, no film, waiting for partner.
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "mod.h"

enum {
    LONGEST = 150000,       // nobody waits longer than this after loading, whatever the film does
    MARGIN = 20000,         // a film may take this much longer than its length
    STANDS_STILL = 10000,   // the film's position stays the same for this long, with our window in front: it hangs
    NOT_THERE = 5000,       // the game plays nothing at all
    SETTLE = 1000,          // a click just before the film began does not count, and one key does not count twice
    REPORT = 10000,
    GONE_FRAMES = 100, GONE_MS = 3000, // so many frames and so long without a question from the game: no level waits here any more
};
#define WAIT_SETTING "coop_maxServerLoadWaitTime" // how long a PC that is ready waits for the other one
#define WAIT_LONG 450000                          // loading (launch.c) and a film

// ---- the game
static const uint8_t *coop_active;                 // 6446AC
static const uint8_t *waiting_for_load;            // 24A2E8A: the mission waits until both have loaded
static const uint8_t *waiting_for_client;          // 24A2E8B: the host waits for a slow joiner, in the middle of a mission
static const volatile int32_t *film_ms;            // 1833604: where the film is, new with every picture (1A104A)
static uint8_t (*film_finished)(void);             // 1A1E20
static uint8_t (*film_runs)(void);                 // 1A1E50
static void (*film_stop)(void);                    // 1A2810
static void (*read_packets)(void);                 // 2691B0
static void (*film_play)(const char *name, unsigned flags, int from_ms);
static void (*load_wait)(void);
static void (*close_loading_screen)(void);
static const char *(*translate)(const char *name);
static void (*text_colour)(void *screen, const uint8_t *item, float *colour); // 2A8AF0: red, green, blue, how solid

// ---- what we are doing
enum { IDLE, LOADING, PLAYING, DONE };
static volatile LONG stage;
static volatile LONG film_number;                  // the thread of an older film sees that it is not wanted any more
static struct {
    char name[64];
    const char *problem;                           // why there is nothing to see; NULL: all is well
    int length;                                    // ms
    ULONGLONG began, loaded, done, moved, there, reported, asked;
    int32_t at;                                    // seen last
    int frames;                                    // since the game asked last (2662B0)
    const char *result;
} film;
static int works, skip_next;
static char usual_wait[16];
static char hint_text[200];
static const char *volatile hint;                  // shown in place of "Waiting for other player" while the film plays

// ---- the keys
// Read by a thread of our own: the game's main thread is busy while a level loads, and a key pressed then counts too.
static const struct { int code; const char *name; } keys[] = { {VK_SPACE, "Space"}, {VK_RETURN, "Enter"}, {VK_ESCAPE, "Esc"}, {'F', "F"}, {VK_LBUTTON, "the mouse"}, {VK_RBUTTON, "the mouse"} };
enum { KEYS = ARRAYSIZE(keys), BY_SCREEN = KEYS + 1, BY_COMMAND };
static volatile LONG skip_by;                      // 0: nobody; a key + 1; BY_SCREEN, BY_COMMAND
typedef struct { int down[KEYS], front; } Look;

static int held(int code) { return (GetAsyncKeyState(code) & 0x8000) != 0; }
static int in_front(void)
{
    DWORD process = 0;
    GetWindowThreadProcessId(GetForegroundWindow(), &process);
    return process == GetCurrentProcessId();
}
static void skip(LONG by) { InterlockedCompareExchange(&skip_by, by, 0); }

static void look_at_keys(Look *l)
{
    const int front = in_front();
    const int other = held(VK_MENU) || held(VK_CONTROL) || held(VK_LWIN) || held(VK_RWIN); // Alt+Enter, Alt+Esc, Ctrl+Esc
    for (int i = 0; i < KEYS; i++) {
        const int down = held(keys[i].code);
        // The click that brings our window to the front is not for the film.
        if (down && !l->down[i] && front && l->front && !other && GetTickCount64() - film.began > SETTLE) skip(i + 1);
        l->down[i] = down;
    }
    l->front = front;
}

static DWORD WINAPI watch_keys(void *of)
{
    const LONG mine = (LONG)(INT_PTR)of;
    Look l;
    memset(&l, 0xFF, sizeof(l)); // a key that is down already has to come up first
    l.front = 0;
    while (film_number == mine && (stage == LOADING || stage == PLAYING)) {
        look_at_keys(&l);
        Sleep(15);
    }
    return 0;
}

// ---- the film's file
// The game says nothing when a film is missing: it plays "default" (5 s of nothing) under the name of the other one. So look first.
static int read_length(const wchar_t *path, const char **problem)
{
    uint32_t head[11]; // "BIKi", size of the rest, pictures, -, -, width, height, pictures per second as a fraction, ...
    DWORD n = 0;
    LARGE_INTEGER size = {0};
    HANDLE f = CreateFileW(path, GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE, NULL, OPEN_EXISTING, 0, NULL);
    if (f == INVALID_HANDLE_VALUE) return 0;
    const int ok = ReadFile(f, head, sizeof(head), &n, NULL) && n == sizeof(head) && GetFileSizeEx(f, &size);
    CloseHandle(f);
    *problem = "the file is broken";
    if (!ok || (memcmp(head, "BIK", 3) && memcmp(head, "KB2", 3)) || !head[2] || !head[7] || !head[8]) return 0;
    if ((uint64_t)size.QuadPart < (uint64_t)head[1] + 8) { *problem = "the file is cut off"; return 0; }
    const uint64_t ms = (uint64_t)head[2] * 1000 * head[8] / head[7];
    if (!ms || ms > 3600000) return 0;
    *problem = NULL;
    return (int)ms;
}

// The game looks in main/video/<language> and then in main/video (1A1210; also in folders that only its makers had).
static int film_length(const char *name, const char **problem)
{
    wchar_t folder[MAX_PATH], path[MAX_PATH], part[MAX_PATH];
    WIN32_FIND_DATAW d;
    *problem = "the file is missing";
    _snwprintf_s(part, ARRAYSIZE(part), _TRUNCATE, L"..\\main\\video\\%S.bik", name);
    if (mod_path(path, ARRAYSIZE(path), part)) {
        const int length = read_length(path, problem);
        if (length) return length;
    }
    if (!mod_path(folder, ARRAYSIZE(folder), L"..\\main\\video\\*")) return 0;
    HANDLE f = FindFirstFileW(folder, &d);
    int length = 0;
    if (f == INVALID_HANDLE_VALUE) return 0;
    do {
        if (!(d.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY) || d.cFileName[0] == L'.') continue;
        _snwprintf_s(part, ARRAYSIZE(part), _TRUNCATE, L"..\\main\\video\\%s\\%S.bik", d.cFileName, name);
        if (mod_path(path, ARRAYSIZE(path), part)) length = read_length(path, problem);
    } while (!length && FindNextFileW(f, &d));
    FindClose(f);
    return length;
}

// ---- from the start of the film to the start of the mission

// A PC that is ready waits for the other one, who may still load and then watch. Afterwards the old value counts again.
static void wait_longer(int on)
{
    if (on) { // launch.c has just written its own value, also when ours was still there from a session that ended
        if (!*usual_wait) strncpy_s(usual_wait, sizeof(usual_wait), dvar_get(WAIT_SETTING), _TRUNCATE);
        char text[16];
        _snprintf_s(text, sizeof(text), _TRUNCATE, "%d", WAIT_LONG);
        if (*usual_wait && atoi(dvar_get(WAIT_SETTING)) < WAIT_LONG) dvar_set(WAIT_SETTING, text);
    } else if (*usual_wait) {
        dvar_set(WAIT_SETTING, usual_wait);
        *usual_wait = 0;
    }
}

// "Press Space to skip", in the player's language: the game's own text, with a key that always works in place of the bound one.
static void make_hint(void)
{
    static const char use[] = "[{+activate}]";
    char text[160], space[32];
    if (!translate) return;
    const char *t = translate("PLATFORM_PRESS_TO_SKIP");
    strncpy_s(text, sizeof(text), t ? t : "", _TRUNCATE);
    t = translate("KEY_SPACE");
    strncpy_s(space, sizeof(space), t && *t && strcmp(t, "KEY_SPACE") ? t : "Space", _TRUNCATE);
    char *key = strstr(text, use);
    if (key) {
        *key = 0;
        _snprintf_s(hint_text, sizeof(hint_text), _TRUNCATE, "%s%s%s", text, space, key + sizeof(use) - 1);
    } else {
        _snprintf_s(hint_text, sizeof(hint_text), _TRUNCATE, "Press %s to skip", space);
    }
    hint = hint_text;
}

static void leave(const char *status)
{
    hint = NULL;
    stage = IDLE;
    wait_longer(0);
    status_set("briefing", "%s", status);
}

// 8253F: a new mission begins to load, on this PC, and its film starts.
static void my_film_play(const char *name, unsigned flags, int from_ms)
{
    if (!works || !*coop_active) { film_play(name, flags, from_ms); return; }
    if (!strcmp(dvar_get("ui_autoContinue"), "1")) { // somebody wants no loading screen at all
        log_printf("briefing: ui_autoContinue is on, the film of %s is left to the game", name);
        film_play(name, flags, from_ms);
        leave("ready");
        return;
    }
    stage = IDLE;
    memset(&film, 0, sizeof(film));
    strncpy_s(film.name, sizeof(film.name), name, _TRUNCATE);
    film.length = film_length(name, &film.problem);
    film.began = GetTickCount64();
    skip_by = 0;
    if (skip_next) { skip_next = 0; skip(BY_COMMAND); }
    film_play(name, flags, from_ms);
    hint = NULL;
    stage = LOADING;
    const LONG number = InterlockedIncrement(&film_number);
    HANDLE t = CreateThread(NULL, 0, watch_keys, (void *)(INT_PTR)number, 0, NULL);
    if (t) CloseHandle(t);
    else log_printf("briefing: no thread for the keys, error %lu; the loading screen's own keys still work", GetLastError());
    wait_longer(1);
    status_set("briefing", "loading");
    if (film.problem) log_printf("briefing: film %s: %s, so there is nothing to wait for", film.name, film.problem);
    else log_printf("briefing: film %s starts, %.1f s long", film.name, film.length / 1000.0);
}

static void level_is_there(ULONGLONG now)
{
    stage = PLAYING;
    film.loaded = film.moved = film.there = film.reported = now;
    film.at = *film_ms;
    if (film.problem) return;
    make_hint();
    status_set("briefing", "playing");
    log_printf("briefing: the level is loaded after %.1f s; film %s is %s at %.1f of %.1f s. This PC says \"loaded\" when it is over or skipped", (now - film.began) / 1000.0, film.name,
               film_finished() ? "over" : film_runs() ? "playing" : "not playing", film.at / 1000.0, film.length / 1000.0);
}

static void film_is_done(ULONGLONG now, const char *result, const char *why)
{
    log_printf("briefing: %s: %s; %.1f s after loading, film at %.1f of %.1f s", result, why, (now - film.loaded) / 1000.0, film.at / 1000.0, film.length / 1000.0);
    hint = NULL; // the game's own text is there again: "Waiting for other player"
    film_stop(); // nothing is left of it but the black loading screen
    film.done = now;
    film.result = result;
    stage = DONE;
    status_set("briefing", "%s", result);
}

// Is this player done with his film?
static void look_at_film(ULONGLONG now)
{
    char why[80];
    const LONG by = skip_by;
    const int32_t before = film.at;
    const int runs = film_runs(), over = film_finished() || (!runs && now - film.began > (ULONGLONG)film.length + SETTLE);
    if (over) film.at = film.length;
    else if (runs) film.at = *film_ms;
    if (film.at != before || !in_front()) film.moved = now; // without its window the game may draw nothing
    if (runs) film.there = now;
    if (film.problem) film_is_done(now, "no film", film.problem);
    else if (over) film_is_done(now, "over", "it was played to the end");
    else if (by) {
        _snprintf_s(why, sizeof(why), _TRUNCATE, "by %s", by <= KEYS ? keys[by - 1].name : by == BY_SCREEN ? "a key of the loading screen" : "cw3_briefing");
        film_is_done(now, "skipped", why);
    } else if (now - film.loaded > LONGEST) film_is_done(now, "over", "the time limit");
    else if (now - film.loaded > (ULONGLONG)(film.length + MARGIN)) film_is_done(now, "over", "the time limit, it takes much longer than it should");
    else if (now - film.there > NOT_THERE) film_is_done(now, "over", "the game does not play it");
    else if (now - film.moved > STANDS_STILL) film_is_done(now, "over", "it stands still");
    else if (now - film.reported > REPORT) {
        film.reported = now;
        log_printf("briefing: film at %.1f of %.1f s, %.1f s to go, window %s", film.at / 1000.0, film.length / 1000.0, (film.length - film.at) / 1000.0, in_front() ? "in front" : "behind another one");
    }
}

// Coop_LoadWaitFrame, 2662B0: every frame while this PC has loaded and the mission waits. The first call says "I have loaded".
static void my_load_wait(void)
{
    film.asked = GetTickCount64(), film.frames = 0;
    if (*coop_active && *waiting_for_load && !*waiting_for_client) {
        const ULONGLONG now = GetTickCount64();
        if (stage == LOADING) level_is_there(now);
        if (stage == PLAYING) look_at_film(now);
        if (stage == PLAYING) { read_packets(); return; } // the partner may have something to say
    } else if (stage == LOADING && *coop_active && !*waiting_for_load) {
        log_printf("briefing: the level runs already, nobody waits for a film");
        leave("ready");
    }
    load_wait();
}

// UI_PlayerStart, 29CCB0: closes the loading screen and stops the film. The screen itself calls it for Esc, a click and the
// gamepad, also in co-op, where it would show a level that stands still.
static void my_close_loading_screen(void)
{
    if (*coop_active && *waiting_for_load && !*waiting_for_client) {
        if (stage == LOADING || stage == PLAYING) { skip(BY_SCREEN); return; }
        // Done, but the partner is not. Esc still leads out of here, to the pause menu, for a player who does not want to wait.
        if (stage == DONE && !(GetTickCount64() - film.done > SETTLE && held(VK_ESCAPE))) return;
    }
    close_loading_screen();
}

// The loading screen has one text that is there in co-op only, bottom right, over the film.
#define WAITING_TEXT "COOP_WAITINGFORPLAYER"
static const char *my_translate(const char *name)
{
    const char *h = hint;
    return h && *name == 'C' && !strcmp(name, WAITING_TEXT) ? h : translate(name);
}

// The menu lets this text come and go: between nothing and half solid, once in 4.4 s, (sin(milliseconds / 700) + 1) / 4. Over a
// film that is hard to read, and a picture taken at the wrong moment shows nothing at all. So the hint is solid all the time, and
// "Waiting for other player" goes between half and fully solid.
static void my_text_colour(void *screen, const uint8_t *item, float *colour)
{
    text_colour(screen, item, colour);
    if (!*coop_active || !*waiting_for_load || *waiting_for_client) return;
    const char *text = *(const char *const *)(item + 0xF0);
    if (!text || *text != '@' || strcmp(text + 1, WAITING_TEXT)) return;
    colour[3] = hint || colour[3] > 0.5f ? 1.0f : colour[3] + 0.5f;
}

static void frame(void)
{
    if (stage == IDLE) return;
    if (!*coop_active || (stage == LOADING && GetTickCount64() - film.began > 900000)) {
        log_printf("briefing: the session is over, nobody waits any more");
        leave("ready");
    } else if (stage != LOADING && !*waiting_for_load) {
        if (stage == PLAYING) log_printf("briefing: the game does not wait any more, film %s was at %.1f of %.1f s", film.name, film.at / 1000.0, film.length / 1000.0);
        else log_printf("briefing: the mission starts, %.1f s after this player was done", (GetTickCount64() - film.done) / 1000.0);
        leave(stage == DONE ? film.result : "over");
    } else if (stage != LOADING && ++film.frames > GONE_FRAMES && GetTickCount64() - film.asked > GONE_MS) { // the partner is gone; the lobby and both flags stay (266C20)
        log_printf("briefing: the level is gone, nobody waits any more");
        leave("ready");
    } else if (stage == DONE) status_set("briefing", "waiting for partner");
}

// For tests, because nobody can press a key there: "skip" now, or "next" for the next film, while it still loads.
static void command(void)
{
    static const char *const stages[] = {"no film", "loading", "playing", "done"};
    const char *what = con_argc() > 1 ? con_argv(1) : "";
    if (!_stricmp(what, "skip") && (stage == LOADING || stage == PLAYING)) skip(BY_COMMAND);
    else if (!_stricmp(what, "next")) skip_next = 1;
    else log_printf("briefing: %s; film %s at %.1f of %.1f s. cw3_briefing skip | next", stages[stage], film.name, film.at / 1000.0, film.length / 1000.0);
}

static int wanted(void)
{
    // The launcher sets auto = 1 for every player, so auto alone is no test.
    const char *pilot = cfg_str("pilot", "");
    const int test = cfg_int("dev", 0) && (cfg_int("auto", 0) == 1 || (*pilot && strcmp(pilot, "0") && _stricmp(pilot, "off")));
    return cfg_int("briefing", !test) != 0;
}

static int hook(const char *name, void *target, void *mine, void **original)
{
    const HookResult r = hook_install(name, target, mine, original);
    if (r != HOOK_OK) log_printf("briefing: %s: %s", name, hook_result_text(r));
    return r == HOOK_OK;
}

static void install(void)
{
    const char *role = cfg_str("role", "off");
    if ((_stricmp(role, "host") && _stricmp(role, "join")) || !wanted()) { status_set("briefing", "off"); return; }
    coop_active = game_data_at("briefing: co-op flag", 0x2662B4, "80 3D F1 E3 3D 00 00");
    waiting_for_client = game_data_at("briefing: wait for a slow joiner", 0x2662C1, "80 3D C3 CB 23 02 00");
    waiting_for_load = game_data_at("briefing: load wait", 0x2662CA, "80 3D B9 CB 23 02 00");
    film_ms = game_data_at("briefing: film position", 0x1A1AB8, "8B 05 46 1B 69 01 48 8D 15");
    *(void **)&film_finished = game_at("R_Cinematic_IsFinished", 0x1A1E20, "0F B6 05 ED 18 69 01 84 C0 75 01 C3 8B 05");
    *(void **)&film_runs = game_at("R_Cinematic_IsStarted", 0x1A1E50, "0F B6 05 BD 18 69 01 84 C0 74 0E 8B 05");
    *(void **)&film_stop = game_at("R_Cinematic_StopPlayback", 0x1A2810, "48 83 EC 28 8B 05 02 0F 69 01 B9 19 00 00 00");
    *(void **)&read_packets = game_at("Coop_ReadPackets", 0x2691B0, "40 55 48 8D AC 24 90 FB FF FF 48 81 EC 70 05 00 00 41 B8 01 40 01 00");
    uint8_t *start = game_at("start of the loading film", 0x82533, "45 33 C0 48 8D 4C 24 20 41 8D 50 01 E8 4C FE 11 00");
    void *wait = game_at("Coop_LoadWaitFrame", 0x2662B0, "48 83 EC 28 80 3D F1 E3 3D 00 00 0F 84");
    void *close = game_at("UI_PlayerStart", 0x29CCB0, "48 83 EC 28 48 8D 0D 95 83 36 02 E8 20 DB 00 00 85 C0 7E 3E");
    void *text = game_at("UI_SafeTranslateString", 0x29F120, "40 53 48 83 EC 20 80 39 15 48 8B D9 75 05");
    uint8_t *colour = game_at("colour of a text on the screen", 0x2AA069, "4C 8D 45 90 49 8B D5 49 8B CE E8 78 EA FF FF 49 8B 95 00 01 00 00");
    if (!coop_active || !waiting_for_client || !waiting_for_load || !film_ms || !film_finished || !film_runs || !film_stop || !read_packets || !start || !wait || !close) {
        status_set("briefing", "off: this game build looks different");
        return;
    }
    // Until works is set they all only pass on, so a part of them does no harm. The film's start comes last: it begins everything.
    if (!text || !hook("UI_SafeTranslateString", text, (void *)my_translate, (void **)&translate)) {
        translate = NULL;
        log_printf("briefing: nothing on the screen will say how to skip a film");
    }
    HookResult r = colour ? hook_call_site("colour of a text on the screen", colour + 10, (void *)my_text_colour, (void **)&text_colour) : HOOK_E_NOT_A_CALL;
    if (r != HOOK_OK) log_printf("briefing: the text on the loading screen stays as dark as the game makes it: %s", hook_result_text(r));
    if (!hook("UI_PlayerStart", close, (void *)my_close_loading_screen, (void **)&close_loading_screen) || !hook("Coop_LoadWaitFrame", wait, (void *)my_load_wait, (void **)&load_wait)) {
        status_set("briefing", "off: a part of the game could not be changed");
        return;
    }
    r = hook_call_site("start of the loading film", start + 12, (void *)my_film_play, (void **)&film_play);
    if (r != HOOK_OK) { status_set("briefing", "off: %s", hook_result_text(r)); return; }
    if (cfg_int("dev", 0)) con_command("cw3_briefing", command);
    works = 1;
    status_set("briefing", "ready");
}

const cw3_module mod_briefing = {"briefing", install, frame, NULL};
