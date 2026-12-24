// A film inside a mission is over in the same step on both PCs.
//
// What the game does: a script starts a film and asks "is it still playing?" (iscinematicplaying, 15BD30). The answer comes from a
// thread that plays the film by this PC's clock, so the two PCs go on in different steps, and seconds apart when one of them loads
// slowly or cannot play the film. What the script does next then happens at two different times: two games. docs/re/LOCKSTEP.md.
//
// What we do in co-op: the answer comes from the mission's own clock and from the list below, which is the same on both PCs. Nothing
// that this PC knows by itself goes into it: not its film thread, not its files. A film that starts in step T plays until
// T + its length, rounded up to a step, + one step for the start. One that repeats plays until a script stops it. While a script
// holds a film, its time stands still. After a restart or a loaded checkpoint there is no film: the game stops it there too (79054).
// The picture is left alone, with one exception: a PC that is late loses the end of it, so that it doesn't cover what comes next.
//
// Alone, in menus and for the film before a mission (briefing.c) nothing changes: those do not come through the script functions.
// Status "films": off, ready, "<name> until <level time>", "<name> over at <level time>".
#include <string.h>
#include "mod.h"

enum { STEP = 50, TO_START = 50 };
enum { AGAIN = 2, HELD = 0x10 }; // flags of a film (1A2070): repeats; stands at its first picture until a script lets it go

// The films that scripts of the campaign start, in ms: pictures * 1000 / pictures per second, from the head of each file.
// `build\test\test_films.exe <game folder>` compares this list with the files.
static const struct { const char *name; int ms; } lengths[] = {
    {"default", 5333}, // first: what the game plays for a film it does not have (1A252A), so also our length for one we don't know
    {"berlin_tvanamorphic", 45076}, {"black", 5333}, {"castle_securitycam", 13000}, {"castle_static", 967}, {"castle_tv", 59993},
    {"dubai_pip01", 8908}, {"dubai_pip02", 8875}, {"dubai_pip03", 8908}, {"dubai_reflection", 10243}, {"hijack_map_black", 4070},
    {"india_flashback_1_1", 3903}, {"india_flashback_2_1", 5138}, {"india_flashback_3_1", 5205}, {"india_flashback_4_1", 5205},
    {"india_flashback_5_1", 5655}, {"london_football", 33116}, {"london_posters", 28695}, {"ny_manhattan_tvanamorphic", 45078},
    {"opening", 9509}, {"payback_fade", 1666}, {"uav_fadein", 1434}, {"uav_fadeout", 1501}, {"ugv_startup", 5839},
};

static const uint8_t *coop_active;           // 6446AC
static const int32_t *level_time;            // 1140C88
static const int32_t *server_id;             // 252B5C4: another number after a restart or a loaded checkpoint (263319)
static const volatile uint8_t *picture;      // 1833715: this PC has begun a film and not stopped it
static const volatile char *picture_waits;   // 1833610: the name of a film that begins with the next drawn picture
static void (*add_int)(int value);           // the script function's answer
static void (*picture_stop)(void);           // 1A2810
static void (*is_playing)(void);
static void (*start)(const char *name, unsigned flags);
static void (*forget_waiting)(void);         // 1A2C60
static void (*hold)(int state, uint8_t by_script);
static int works;

static struct {
    char name[64];
    int known;           // a script has started it; not stopped and not over
    int32_t level;       // server_id
    int32_t began, end;  // level time
    int32_t left;        // what is still to come, while a script holds it
    int again, held, told;
    int seen;            // this PC's own picture, for the log only
    int32_t gone;        // when it was over here
} film;

static int in_steps(int ms) { return (ms + STEP - 1) / STEP * STEP + TO_START; }

static int length_of(const char *name)
{
    for (int i = 0; i < ARRAYSIZE(lengths); i++) if (!_stricmp(lengths[i].name, name)) return lengths[i].ms;
    return 0;
}

// Is it a film of this level? (Never look at anything here that only this PC knows.)
static int here(void) { return film.known && film.level == *server_id && *level_time >= film.began; }
static int plays(void) { return here() && (film.again || film.held || *level_time < film.end); }

static void my_start(const char *name, unsigned flags)
{
    start(name, flags);
    if (!works || !*coop_active) { film.known = 0; return; }
    if (!*name) return; // starts nothing
    const int ms = length_of(name), same = film.level == *server_id && !_stricmp(film.name, name);
    strncpy_s(film.name, sizeof(film.name), name, _TRUNCATE);
    film.known = 1;
    film.level = *server_id;
    film.began = *level_time;
    film.left = in_steps(ms ? ms : lengths[0].ms);
    film.end = film.began + film.left;
    film.again = (flags & AGAIN) != 0;
    film.held = (flags & HELD) != 0;
    film.seen = film.gone = 0;
    film.told = !same; // a television starts the same one all the time: one line is enough
    if (!film.told) return;
    if (!ms) log_printf("films: %s is not in our list, so both PCs take the length of the game's empty film", name);
    if (film.again) log_printf("films: %s starts at level time %d and repeats", name, film.began);
    else if (film.held) log_printf("films: %s is ready at level time %d, %d ms long, and waits for the script", name, film.began, film.left);
    else log_printf("films: %s starts at level time %d, over at %d on both PCs", name, film.began, film.end);
    if (film.again || film.held) status_set("films", "%s", film.name);
    else status_set("films", "%s until %d", film.name, film.end);
}

// stopcinematicingame. The game stops the picture itself right after this.
static void my_forget_waiting(void)
{
    film.known = 0;
    forget_waiting();
}

// pausecinematicingame(1) and (0)
static void my_hold(int state, uint8_t by_script)
{
    hold(state, by_script);
    if (!works || !*coop_active || !plays() || !state == !film.held) return;
    film.held = state != 0;
    if (film.held) film.left = film.end - *level_time;
    else film.end = *level_time + film.left;
    if (film.told && !film.held && !film.again) {
        log_printf("films: %s goes on at level time %d, over at %d on both PCs", film.name, *level_time, film.end);
        status_set("films", "%s until %d", film.name, film.end);
    }
}

static void over(void)
{
    const int late = *picture || *picture_waits;
    film.known = 0;
    if (late) forget_waiting(), picture_stop();
    if (!film.told) return;
    if (late) log_printf("films: %s is over at level time %d on both PCs; here its picture was not at the end yet, cut", film.name, *level_time);
    else if (film.gone) log_printf("films: %s is over at level time %d on both PCs; here its picture ended at %d", film.name, *level_time, film.gone);
    else log_printf("films: %s is over at level time %d on both PCs; here nothing was seen of it", film.name, *level_time);
    status_set("films", "%s over at %d", film.name, *level_time);
}

static void my_is_playing(void)
{
    if (!works || !*coop_active) { is_playing(); return; }
    const int yes = plays();
    if (!yes && here()) over();
    add_int(yes);
}

static void frame(void)
{
    if (!film.known) return;
    if (!*coop_active || film.level != *server_id) film.known = 0; // both PCs say no to it already
    else if (*picture) film.seen = 1, film.gone = 0;
    else if (film.seen && !film.gone) film.gone = *level_time;
}

static int hook(const char *name, void *at, void *mine, void **original, int site)
{
    const HookResult r = site ? hook_call_site(name, at, mine, original) : hook_install(name, at, mine, original);
    if (r != HOOK_OK) log_printf("films: %s: %s", name, hook_result_text(r));
    return r == HOOK_OK;
}

static void install(void)
{
    coop_active = game_data_at("films: co-op flag", 0x2662B4, "80 3D F1 E3 3D 00 00");
    level_time = game_data_at("films: level time", 0x46BE, "8B 15 C4 C5 13 01");
    server_id = game_data_at("films: number of the level", 0x263306, "8B 05 B8 82 2C 02 8D 48 01");
    picture = game_data_at("films: a film has begun", 0x1A1E40, "0F B6 05 CE 18 69 01 C3");
    picture_waits = game_data_at("films: a film waits", 0x1A22D4, "80 3D 35 13 69 01 00");
    *(void **)&add_int = game_at("Scr_AddInt", 0x25BEE0, "40 53 48 83 EC 20 83 3D 5F E4 20 02 00 8B D9");
    *(void **)&picture_stop = game_at("films: R_Cinematic_StopPlayback", 0x1A2810, "?? ?? ?? ?? 8B 05 02 0F 69 01 B9 19 00 00 00"); // (briefing.c calls it too)
    void *ask = game_at("iscinematicplaying", 0x15BD30, "48 83 EC 28 E8 17 61 04 00 84 C0 75 14 E8 FE 60 04 00 84 C0 75 0B");
    void *begin = game_at("R_Cinematic_SetNextPlayback", 0x1A2070, "48 89 5C 24 08 57 48 83 EC 20 48 8B D9 8B FA B9 1C 00 00 00");
    void *stop = game_at("stopcinematicingame", 0x15BD72, "E8 E9 6E 04 00 48 83 C4 28 E9 90 6A 04 00");
    void *pause = game_at("pausecinematicingame", 0x15BDA7, "E9 14 63 04 00");
    if (!coop_active || !level_time || !server_id || !picture || !picture_waits || !add_int || !picture_stop || !ask || !begin || !stop || !pause) {
        log_printf("films: off, this game build looks different. A film can part the two games where a mission waits for its end");
        status_set("films", "off: this game build looks different");
        return;
    }
    // Until works is set each of them only passes on, so a part of them does no harm.
    if (!hook("iscinematicplaying", ask, (void *)my_is_playing, (void **)&is_playing, 0) || !hook("R_Cinematic_SetNextPlayback", begin, (void *)my_start, (void **)&start, 0) ||
        !hook("stopcinematicingame", stop, (void *)my_forget_waiting, (void **)&forget_waiting, 1) || !hook("pausecinematicingame", pause, (void *)my_hold, (void **)&hold, 1)) {
        status_set("films", "off: a part of the game could not be changed");
        return;
    }
    works = 1;
    status_set("films", "ready");
}

const cw3_module mod_films = {"films", install, frame, NULL};
