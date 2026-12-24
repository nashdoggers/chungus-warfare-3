// The test player (dev = 1 only). It moves this copy's own player through the game's normal input and reports both
// players from game memory, so "both walk and shoot" is proven by numbers on both PCs. See docs/TESTING.md.
//   pilot = square (default, also 1)  look around, walk a small square, fire a burst, reload, look at the other player, again and again
//   pilot = play     the host leads (route), the partner follows; both fight what they see
//   pilot = route    along cw3coop/routes.txt; without one for this mission to its current objective, along the mission's path nodes
//   pilot = follow   stay close to the other player        pilot = fight   go to the closest enemy and shoot
//   pilot = off (0)  only report
// A test script can stop the walk: setdvar( "cw3_pilot_use", "1" ) lets player one turn to player two and hold the use key (revive),
// "2" the other way round. The other one stands still. "0" goes on. "3" and "4": player one or two taps use, fire and aim again and
// again, "5": both do (scenes that ask for keys). "6": the same, but as long as player two has a gun he turns to the closest enemy and
// shoots at him (the end of Dust to Dust, where he is Yuri). "7" and "8": player one or two holds use and melee, the key that takes him
// to his partner (jump_key in maps/_cw3). "9": both hold use and turn to nobody (skip_key in maps/_cw3_ny_manhattan).
// setdvar( "cw3_pilot_shoot", "<entity number> <height> <player>" ): both turn to that thing and hold the fire key as long as they aim at
// it. height is added to its place (a helicopter's is at the top), player 1 or 2 means only that one, the other stands still. "" goes on.
// Console: cw3_pilot <one of the words above>, cw3_pilot look (go where they see each other, stand still and look, 12 s in all),
// cw3_pilot use <0 to 9> (the setting above for this PC alone; it only exists when a script sets it, so the console can't)
// On the sled of Hunter Killer (any way to play but square) he steers it himself: the "drive" points of the route, then the objective.
// The boat at its end he drives too, along the "boat" points. From a ladder he climbs on or gets down again.
// Whoever is carried along there, or sits unarmed in the other one's seat, leaves mouse and keys alone: the pictures show what a person
// sees who does not touch them.
// Nothing in here changes the mission: it only decides which keys this PC presses, and those reach both PCs like real ones.
#include "pilot.h"

#include <float.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

// What the game sends for a player: 40h bytes, filled by CL_CreateCmd. Fields read off 7C150, 7D260 and 7D9F0.
typedef struct {
    int time;               // +00
    uint32_t buttons;       // +04
    int angles[3];          // +08  16 bits each
    int weapon, offhand;    // +14
    signed char forward;    // +1C  -127..127
    signed char right;      // +1D
    char unknown[2];
    signed char nose, turn; // +20  what the mouse does to a vehicle that is steered with it: down and right are positive (2E62E0 reads them)
    char rest[0x1E];
} usercmd;
_Static_assert(sizeof(usercmd) == 0x40 && offsetof(usercmd, forward) == 0x1C && offsetof(usercmd, nose) == 0x20, "usercmd layout");

enum { ATTACK = 0x1, SPRINT = 0x2, MELEE = 0x4, USE = 0x8, RELOAD = 0x10, PRONE = 0x100, CROUCH = 0x200, JUMP = 0x400, AIM = 0x800 };
enum { IN_GAME = 2, HERE = 2 };

static usercmd *(*create_cmd)(usercmd *out, int local_client);
static float *view;              // local client 0's own view angles: pitch, yaw, roll
static char *entities;           // 2A0h each; 0 and 1 are the two players
static char *slots;              // co-op slots, 2670h each: 0 empty, 2 played on this PC, 4 the other PC
static const uint8_t *coop_on;
static const int *level_time;    // ms, in steps of 50
static const int *step_stage;    // a step can stop half way when the PC is slow and go on in the next picture: 0 to 9, 10 = done
static char **weapon_names;      // per weapon: pointer to {char *name, ...}
static char **weapon_facts;      // per weapon: +368h = its clip number, 0 = same as the weapon

typedef enum { OFF, SQUARE, PLAY, ROUTE, FOLLOW, FIGHT } way_to_play;
static const char *const ways[] = { "off", "square", "play", "route", "follow", "fight" };

static int installed, world_known;
static way_to_play driving;
static struct { int active, use_since, started_at, base_set, cycle; float yaw, pitch, off_yaw, off_pitch; const char *step; } plan;

typedef struct {
    int ok, alive, health, weapon, clip, ammo, team, hint, hint_entity, stance; // hint: the game shows "press use to ..."
    float pos[3], eye[3], pitch, yaw;
    int sled;  // the entity of the submarine or diver's sled he drives, 0 = none (2CECC0 sets both fields when he sits down)
    int boat;  // the same for a boat: the flag of a driver, and the kind of his vehicle is 3 (2CECC0 sets them, 2CF970 takes the flag away)
    int ladder; // he hangs on a ladder, with empty hands (11730 sets and clears it)
    float off_ladder; // the direction away from it
    int tied;  // a script tied him to something: his keys don't move him (11F8E0 sets it in every step)
    int fires; // his fire key was down in the last command
    float off_pitch, off_yaw; // the view's angles minus these are the angles in the world; scripts change them when they turn a player
    char name[48];
} player;
typedef struct { int seen; float last[3]; double walked; int last_ammo, shots, reloads, last_clip, fired; } tally; // fired: steps with the fire key down, also at a gun that needs no bullets
static tally tallies[2];
static struct { int time, next_report, next_trace, next_goal; char map[64]; HANDLE trace; } world;

static int peek(const void *from, void *to, size_t n)
{
    SIZE_T got = 0;
    return from && ReadProcessMemory(GetCurrentProcess(), from, to, n, &got) && got == n; // a bad pointer gives 0, not a crash
}

static int slot_here(void) // which player sits at this PC
{
    if (!*coop_on) return 0;
    for (int i = 0; i < 2; i++)
        if (*(int *)(slots + i * 0x2670) == HERE) return i;
    return 0;
}

static int in_level(void) { return !strcmp(dvar_get("sv_running"), "1") && *level_time > 300; }

static player look_at(int i)
{
    player p = { 0 };
    char *e = entities + i * 0x2A0, *client = *(char **)(e + 0x110);
    int state = 0;
    if (!peek(client + 0xAD54, &state, 4) || state != IN_GAME) return p;
    p.ok = 1;
    p.health = *(int *)(e + 0x16C);
    p.alive = p.health > 0;
    memcpy(p.pos, client + 0x1C, sizeof p.pos);
    p.pitch = *(float *)(client + 0x10C), p.yaw = *(float *)(client + 0x110);
    const usercmd *last = (const usercmd *)(client + 0xAD58); // the command that made these angles
    p.fires = (last->buttons & ATTACK) != 0;
    p.off_pitch = turn_to((float)(last->angles[0] & 0xFFFF) * (360.f / 65536.f) - p.pitch);
    p.off_yaw = turn_to((float)(last->angles[1] & 0xFFFF) * (360.f / 65536.f) - p.yaw);
    memcpy(p.eye, p.pos, sizeof p.eye), p.eye[2] += *(float *)(client + 0x11C);
    p.stance = *(int *)(client + 0xC) & 3; // 1 prone, 2 crouched
    p.sled = *(int *)(client + 0x10) & 0x10000 ? *(int *)(client + 0x180) : 0;
    if (p.sled < 2 || p.sled >= 0x7FF) p.sled = 0;
    p.boat = *(int *)(client + 0xAC) & 0x200000 && *(int *)(client + 0x1A4) == 3 ? *(int *)(client + 0x180) : 0;
    if (p.boat < 2 || p.boat >= 0x7FF) p.boat = 0;
    p.ladder = (*(int *)(client + 0xC) & 8) != 0;
    p.off_ladder = atan2f(*(float *)(client + 0x74), *(float *)(client + 0x70)) * DEGREES;
    p.tied = *(int *)(client + 4) == 1;
    p.hint = *(int *)(client + 0x1B4), p.hint_entity = *(int *)(client + 0x1BC);
    char *sentient = *(char **)(e + 0x120);
    peek(sentient + 8, &p.team, 4);
    p.weapon = *(int *)(client + 0x330);
    p.clip = -1;
    if (p.weapon & 0xFF) {
        char *def = NULL, *facts = NULL, *name = NULL;
        int clip_number = 0;
        peek(weapon_names + (p.weapon & 0xFF), &def, 8);
        if (peek(def, &name, 8)) for (int n = 0; n < (int)sizeof p.name - 1 && peek(name + n, p.name + n, 1) && p.name[n] > ' '; n++) p.name[n + 1] = 0;
        peek(weapon_facts + (p.weapon & 0xFF), &facts, 8);
        if (facts) peek(facts + 0x368, &clip_number, 4);
        if (!clip_number) clip_number = p.weapon;
        for (int k = 0; k < 15; k++) { // clips: {number, bullets, bullets of the left gun}
            const int *c = (int *)(client + 0x3CC + k * 12);
            if (c[0] == clip_number) p.clip = c[1];
        }
    }
    for (int k = 0; k < 15; k++) { // everything he carries, so a shot always shows and a reload never does
        const int *clip = (int *)(client + 0x3CC + k * 12), *stock = (int *)(client + 0x354 + k * 8);
        if (clip[0]) p.ammo += clip[1] + clip[2];
        if (stock[0]) p.ammo += stock[1];
    }
    return p;
}

static void count(int i, const player *p)
{
    tally *t = &tallies[i];
    if (t->seen) {
        const double dx = p->pos[0] - t->last[0], dy = p->pos[1] - t->last[1], d = sqrt(dx * dx + dy * dy);
        if (d < 40 && p->weapon & 0xFF) t->walked += d; // further in one step, or with empty hands: a script moves him, he is not walking
        if (p->ammo < t->last_ammo && t->last_ammo - p->ammo <= 5) t->shots += t->last_ammo - p->ammo;
        if (p->ammo == t->last_ammo && p->clip > t->last_clip && t->last_clip >= 0) t->reloads++;
    }
    t->seen = 1, t->last_ammo = p->ammo, t->last_clip = p->clip;
    t->fired += p->fires;
    memcpy(t->last, p->pos, sizeof t->last);
}

// --------------------------------------------------------------- routes: cw3coop/routes.txt, written by tools/pair.js from local/routes/<map>.json
// map <name> / start <start point, * = any> / x y z [walk|sprint|sneak|crawl|wait|use|melee|jump|fire|prone|crouch|drive|boat [seconds [yaw]]]
enum { ON_SLED = 1, IN_BOAT = 2 };
typedef struct { float at[3], yaw, fast; int has_yaw, ms, drive; uint32_t manner, deed; } stop; // manner: keys on the way there, deed: keys once there, drive: only for a sled or a boat
// Behind "boat" the number is no time but how fast he may be on the way there, in units a second (17.6 are one mile an hour); without it as fast as it goes.
static struct { stop at[512]; int count, next, since, stuck_before; } route;

static void load_route(void)
{
    static const struct { const char *word; uint32_t manner, deed; } words[] = {
        { "walk", 0, 0 }, { "sprint", SPRINT, 0 }, { "sneak", CROUCH, 0 }, { "crawl", PRONE, 0 }, { "wait", 0, 0 }, { "use", 0, USE },
        { "melee", 0, MELEE }, { "jump", 0, JUMP }, { "fire", 0, ATTACK }, { "prone", 0, PRONE }, { "crouch", 0, CROUCH } };
    wchar_t path[MAX_PATH * 2];
    FILE *f = NULL;
    char line[256];
    const char *map = dvar_get("mapname"), *start = dvar_get("start");
    int map_fits = 0, best = 0, taking = 0;
    memset(&route, 0, sizeof route);
    if (!mod_path(path, ARRAYSIZE(path), L"routes.txt") || _wfopen_s(&f, path, L"r") || !f) return;
    while (fgets(line, sizeof line, f)) {
        line[strcspn(line, "\r\n")] = 0;
        if (!strncmp(line, "map ", 4)) { map_fits = !_stricmp(line + 4, map), taking = 0; continue; }
        if (!strncmp(line, "start ", 6)) {
            const int fits = !map_fits ? 0 : !_stricmp(line + 6, start) ? 2 : !strcmp(line + 6, "*");
            taking = fits > best;
            if (taking) best = fits, route.count = 0;
            continue;
        }
        stop s = { 0 };
        char word[16] = "";
        float seconds = 1;
        const int n = sscanf_s(line, "%f %f %f %15s %f %f", &s.at[0], &s.at[1], &s.at[2], word, (unsigned)sizeof word, &seconds, &s.yaw);
        if (!taking || n < 3 || route.count == ARRAYSIZE(route.at)) continue;
        for (int i = 0; i < ARRAYSIZE(words); i++) if (!_stricmp(word, words[i].word)) s.manner = words[i].manner, s.deed = words[i].deed;
        s.has_yaw = n > 5, s.drive = !_stricmp(word, "drive") ? ON_SLED : !_stricmp(word, "boat") ? IN_BOAT : 0, s.fast = s.drive == IN_BOAT && n > 4 ? seconds : 0;
        s.ms = s.deed || !_stricmp(word, "wait") ? (int)(seconds * 1000) : 0;
        route.at[route.count++] = s;
    }
    fclose(f);
    log_printf("pilot: %d points in routes.txt for %s, start point \"%s\"", route.count, map, start);
}

// --------------------------------------------------------------- playing: decided once per step of the mission, in the world's own angles
static struct { int step, active, going, aimed, steers, rests; signed char throttle, wheel, nose, turn; float look_pitch, look_yaw, go, off_pitch, off_yaw; uint32_t press; } want;
static struct {
    path_point at[MAX_PATH_POINTS];
    int count, i, plan_again, better_at, hard_node; // hard_node: the point closest to the goal that he tried since it last got better
    float goal[3], side, best_left, hard_left;
} way;
static struct { int since, last, stage, times; float from[3]; } stuck;
static struct {
    int look_until, used_until, idle_until, enemy_at, fight_since, shot_at, weapon, clip_max, dry_since, hint_since, close, objective, objective_at, enemies, in_sight;
    float objective_place[3], last[3];
    char goal[96];
} mind;

static uint32_t tap(uint32_t key, int t) { return t % 400 < 200 ? key : 0; } // some keys only count when they go down
static int is_enemy(const player *me, int team) { return (team == 1 || team == 2) && team != me->team; } // 1 axis, 2 allies; 3 are civilians

static void no_way_through(const player *me, int t)
{
    stuck.times++;
    world_avoid(way.hard_node, t + 90000);
    way.plan_again = 0, way.best_left = 0;
    status_set("pilot_stuck", "%d times, last at %.0f %.0f %.0f on the way to %s", stuck.times, me->pos[0], me->pos[1], me->pos[2], mind.goal);
}

// He wants to walk but stays where he is: jump, try both sides, hit and use what is there, go back and look for another way.
static void get_unstuck(const player *me, int t)
{
    if (t - stuck.last > 200 || flat_distance(stuck.from, me->pos) > 30 || !(me->weapon & 0xFF)) stuck.since = t, stuck.stage = 0, memcpy(stuck.from, me->pos, sizeof stuck.from);
    stuck.last = t;
    const int stage = (t - stuck.since) / 1000;
    if (stage >= 1 && stage <= 3) want.press |= tap(JUMP, t), want.go += stage == 2 ? 60.f : stage == 3 ? -60.f : 0.f;
    if (stage == 4) want.press |= tap(MELEE, t) | tap(USE, t + 200);
    if (stage >= 5) want.go += 180.f;
    if (stage == 5 && stuck.stage < 5) no_way_through(me, t);
    if (stage > 6) stuck.since = t;
    stuck.stage = stage;
}

// One step closer to the goal, along the mission's path nodes when it is not in plain reach. 1 = he is there.
static int walk_to(const player *me, const float *goal, float near_enough, int t)
{
    if (flat_distance(me->pos, goal) < near_enough && fabsf(goal[2] - me->pos[2]) < 80) { way.count = 0, way.plan_again = 0; return 1; }
    if (t >= way.plan_again || flat_distance(way.goal, goal) > 150) {
        if (flat_distance(way.goal, goal) > 150) way.best_left = 0;
        way.count = way.i = 0;
        if (flat_distance(me->pos, goal) > 300 || !world_walkable(me->pos, goal)) way.count = world_path(me->pos, goal, t, way.at, ARRAYSIZE(way.at));
        memcpy(way.goal, goal, sizeof way.goal);
        way.plan_again = t + 5000;
    }
    for (; way.i < way.count; way.i++) { // straight to the farthest point he can walk to
        const path_point *p = &way.at[way.i], *after = p + 1;
        if (flat_distance(me->pos, p->at) < 28 && fabsf(p->at[2] - me->pos[2]) < 60) continue;
        if (p->jump || way.i + 1 >= way.count || after->jump || flat_distance(me->pos, after->at) > 350 || !world_walkable(me->pos, after->at)) break;
    }
    const float *to = way.i < way.count ? way.at[way.i].at : goal;
    const int over = way.i < way.count && way.at[way.i].jump;
    const float straight = direction(me->pos, to);
    const way_ahead how = world_free_way(me->pos, straight, to[2], &way.side, &want.go);
    // The free directions can lead him round and round in a corner. So the way that is left has to get shorter.
    float left = way.i < way.count ? flat_distance(way.at[way.count - 1].at, goal) : 0;
    for (int i = way.i; i + 1 < way.count; i++) left += flat_distance(way.at[i].at, way.at[i + 1].at);
    const float all = left + flat_distance(me->pos, to);
    if (!way.best_left || all < way.best_left - 50 || t - stuck.last > 1000) way.best_left = all, way.better_at = t, way.hard_left = FLT_MAX, way.hard_node = -1;
    if (way.i < way.count && left < way.hard_left) way.hard_left = left, way.hard_node = way.at[way.i].node;
    if (t - way.better_at > 8000) no_way_through(me, t);
    want.going = 1;
    if (over) want.go = straight;
    if (over || how == WAY_JUMP) want.press |= tap(JUMP, t);
    if (flat_distance(me->pos, goal) > 500 && t - mind.enemy_at > 3000) want.press |= SPRINT;
    get_unstuck(me, t);
    return 0;
}

static int follow_route(const player *me, int t)
{
    const stop *s = &route.at[route.next];
    _snprintf_s(mind.goal, sizeof mind.goal, _TRUNCATE, "point %d of %d at %.0f %.0f %.0f", route.next + 1, route.count, s->at[0], s->at[1], s->at[2]);
    if (route.since) {
        plan.step = "do what the route says";
        want.press |= s->deed & (ATTACK | PRONE | CROUCH | USE) ? s->deed : tap(s->deed, t);
        if (s->has_yaw) want.look_yaw = s->yaw;
        if (t - route.since >= s->ms) route.since = 0, route.next++;
        return 1;
    }
    plan.step = "follow the route";
    want.press |= s->manner;
    if (walk_to(me, s->at, 40, t)) {
        if (s->ms) route.since = t; else route.next++;
        route.stuck_before = stuck.times;
    } else if (stuck.times - route.stuck_before >= 4) {
        log_printf("pilot: gave up on %s", mind.goal);
        route.next++, route.stuck_before = stuck.times;
    }
    return 1;
}

// The sled of Hunter Killer. Where he looks does not turn it, the mouse does (nose and turn of the command), and slowly: 15 degrees a
// second. So he aims at the place on the route one second ahead of him, and slows down for a bend. After the last point he goes to the
// objective, in this mission the first of the divers and later the mine: 100 units to the right of it and a bit lower, so he hits neither
// that diver nor the screws of the submarine, and presses use when he is near.
static struct { int kind, last, next; float at[3], from[3], yaw, speed, turning; } dive; // kind: ON_SLED or IN_BOAT; turning: degrees a second, to the left

static float length3(const float *v) { return sqrtf(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]); }

// How far along the way from a to b he is; off: how far from that line he is.
static float on_the_way(const float *a, const float *b, const float *p, float *length, float *off)
{
    const float leg[3] = { b[0] - a[0], b[1] - a[1], b[2] - a[2] }, to[3] = { p[0] - a[0], p[1] - a[1], p[2] - a[2] };
    *length = length3(leg);
    const float l = max(*length, 1.f), done = (leg[0] * to[0] + leg[1] * to[1] + leg[2] * to[2]) / l, on = min(max(done, 0.f), l) / l;
    *off = length3((float[3]){ to[0] - leg[0] * on, to[1] - leg[1] * on, to[2] - leg[2] * on });
    return done;
}

static int next_drive(int i) { while (i < route.count && route.at[i].drive != dive.kind) i++; return i; }

static void begin_dive(const float *at) // he just sat down, or a script moved him: go on with the closest part of the route
{
    float best = FLT_MAX;
    dive.next = route.count, memcpy(dive.from, at, sizeof dive.from);
    for (int i = next_drive(0), before = -1; i < route.count; before = i, i = next_drive(i + 1)) {
        const float *a = before < 0 ? route.at[i].at : route.at[before].at;
        float length, off;
        on_the_way(a, route.at[i].at, at, &length, &off);
        if (off < best) best = off, dive.next = i, memcpy(dive.from, before < 0 ? at : a, sizeof dive.from);
    }
}

static void set_out(int kind, int thing, int t, float *at, float *facing) // where the thing is that he drives, how fast it is and how fast it turns
{
    memcpy(at, entities + thing * 0x2A0 + 0xEC, 12), memcpy(facing, entities + thing * 0x2A0 + 0xF8, 12);
    const float moved = length3((float[3]){ at[0] - dive.at[0], at[1] - dive.at[1], at[2] - dive.at[2] });
    if (dive.kind != kind || !dive.last || t - dive.last > 1000 || moved > 300) dive.kind = kind, dive.speed = dive.turning = 0, begin_dive(at);
    else if (t > dive.last) dive.speed = moved * 1000.f / (float)(t - dive.last), dive.turning = turn_to(facing[1] - dive.yaw) * 1000.f / (float)(t - dive.last);
    dive.last = t, dive.yaw = facing[1], memcpy(dive.at, at, sizeof dive.at);
}

static int place_ahead(const float *at, float ahead, float *aim) // the place on the route that far ahead of him. 0: no point left
{
    float done = 0, length = 0, off;
    while (dive.next < route.count && (done = on_the_way(dive.from, route.at[dive.next].at, at, &length, &off)) >= length - 10)
        memcpy(dive.from, route.at[dive.next].at, sizeof dive.from), dive.next = next_drive(dive.next + 1);
    if (dive.next >= route.count) return 0;
    ahead += max(done, 0.f);
    const float *a = dive.from;
    for (int i = dive.next;; ) {
        const float *b = route.at[i].at;
        const int after = next_drive(i + 1);
        const float leg[3] = { b[0] - a[0], b[1] - a[1], b[2] - a[2] }, l = max(length3(leg), 1.f);
        if (ahead <= l || after >= route.count) { // beyond the last point: straight on
            for (int k = 0; k < 3; k++) aim[k] = a[k] + leg[k] / l * ahead;
            return 1;
        }
        ahead -= l, a = b, i = after;
    }
}

static void steer(const player *me, int t)
{
    float at[3], facing[3], aim[3];
    set_out(ON_SLED, me->sled, t, at, facing);
    const float speed = dive.speed;
    want.steers = 1, want.throttle = want.nose = want.turn = 0;
    want.look_yaw = facing[1], want.look_pitch = facing[0];
    if (place_ahead(at, max(speed, 150.f), aim)) {
        plan.step = "drive along the route";
        _snprintf_s(mind.goal, sizeof mind.goal, _TRUNCATE, "point %d of %d at %.0f %.0f %.0f, on the sled", dive.next + 1, route.count, route.at[dive.next].at[0], route.at[dive.next].at[1],
                    route.at[dive.next].at[2]);
    } else {
        mind.objective = world_objective(mind.objective_place);
        if (mind.objective < 0) { plan.step = "wait on the sled"; strcpy_s(mind.goal, sizeof mind.goal, "none, on the sled"); return; }
        memcpy(aim, mind.objective_place, sizeof aim);
        const float left = length3((float[3]){ aim[0] - at[0], aim[1] - at[1], aim[2] - at[2] });
        plan.step = "drive to the objective";
        _snprintf_s(mind.goal, sizeof mind.goal, _TRUNCATE, "objective %d at %.0f %.0f %.0f, on the sled", mind.objective, aim[0], aim[1], aim[2]);
        if (left < 600) want.press |= tap(USE, t);
        aim[0] += 100.f * sinf(facing[1] / DEGREES), aim[1] -= 100.f * cosf(facing[1] / DEGREES);
        aim[2] -= min(max((left - 250.f) * 0.3f, 0.f), 50.f);
    }
    const float right = -turn_to(direction(at, aim) - facing[1]), down = turn_to(-atan2f(aim[2] - at[2], max(flat_distance(at, aim), 1.f)) * DEGREES - facing[0]);
    const float fast = max(300.f * (1.f - (max(fabsf(right), fabsf(down)) - 4.f) / 25.f), 45.f); // 4 degrees off: full speed, 25 more: hardly any
    want.turn = (signed char)min(max(right * 12.f, -127.f), 127.f);
    want.nose = (signed char)min(max(down * 12.f, -127.f), 127.f);
    want.throttle = (signed char)min(max((fast - speed) * 4.f, 0.f), 127.f);
}

// The boat at the end of Hunter Killer. Forward is the throttle, right is the wheel, by the square of the key (2E14B0), and the view turns
// nothing: the mission holds it. He aims at the place on the route 0.6 seconds ahead and turns the wheel back when the boat already comes
// round. Below 30 miles an hour for 5 seconds the mission fails (after the ramp below 50; there he was below it for 2.8 seconds at most in two
// runs), so he only lets go of the throttle, above 35, where the route or a sharp bend asks for it. Without a point left he makes for the
// objective, which is the boat he has to follow.
static void drive_boat(const player *me, int t)
{
    float at[3], facing[3], aim[3];
    set_out(IN_BOAT, me->boat, t, at, facing);
    const int before = dive.next;
    want.steers = want.rests = 1, want.nose = want.turn = 0;
    if (place_ahead(at, max(dive.speed * 0.6f, 250.f), aim)) {
        plan.step = "drive the boat along the route";
        _snprintf_s(mind.goal, sizeof mind.goal, _TRUNCATE, "point %d of %d at %.0f %.0f, in the boat, %.0f units a second", dive.next + 1, route.count, route.at[dive.next].at[0],
                    route.at[dive.next].at[1], dive.speed);
    } else if ((mind.objective = world_objective(mind.objective_place)) >= 0) {
        memcpy(aim, mind.objective_place, sizeof aim);
        plan.step = "drive the boat to the objective";
        _snprintf_s(mind.goal, sizeof mind.goal, _TRUNCATE, "objective %d at %.0f %.0f, in the boat, %.0f units a second", mind.objective, aim[0], aim[1], dive.speed);
    } else {
        aim[0] = at[0] + 1000 * cosf(facing[1] / DEGREES), aim[1] = at[1] + 1000 * sinf(facing[1] / DEGREES);
        plan.step = "drive the boat straight on";
        strcpy_s(mind.goal, sizeof mind.goal, "none, in the boat");
    }
    // The last point may never be reached: near the helicopter the mission takes over. So the log says it when he makes for it.
    const int another = dive.next != before && dive.next < route.count;
    if (another && next_drive(dive.next + 1) >= route.count) log_printf("pilot: the boat is on the last part of its route, %s", mind.goal);
    else if (another && dive.next / 10 != before / 10) log_printf("pilot: drives the boat, %s", mind.goal);
    const float off = turn_to(direction(at, aim) - facing[1]), wheel = off - dive.turning * 0.05f; // to his left is positive
    const float fast = dive.next < route.count && route.at[dive.next].fast ? route.at[dive.next].fast : FLT_MAX;
    want.wheel = (signed char)((wheel < 0 ? 127.f : -127.f) * sqrtf(min(fabsf(wheel) / 16.f, 1.f)));
    want.throttle = dive.speed > (fabsf(wheel) > 25 ? min(fast, 620.f) : fast) ? 0 : 127;
}

// On a ladder the hands are empty, nothing falls, and forward and back move him up and down as long as he does not look down (13870). Who
// presses nothing hangs there for ever. So he climbs when the next place on his way is above him, else he climbs down until he stands and
// steps away. When he gets no higher (his head is at a ceiling: he got on at the wrong side) he climbs down too, and when he gets no lower
// he lets go with a jump. 0: no ladder.
static struct { int last, up, better_at, stay_low, times; float best, away; } ladder;

static int is_above(const player *me, const player *other, int leads, int t)
{
    float place[3];
    const float *to = NULL;
    int i = route.next;
    while (i < route.count && route.at[i].drive) i++;
    if (driving == SQUARE || driving == FIGHT) to = NULL; // nobody to go to
    else if (t < way.plan_again && way.i < way.count) to = way.at[way.i].at;
    else if (!leads) to = other->ok ? other->pos : NULL;
    else if (i < route.count) to = route.at[i].at;
    else if (world_objective(place) >= 0) to = place;
    if (to && fabsf(to[2] - me->pos[2]) > 40) return to[2] > me->pos[2];
    return world_ahead(me->pos, me->off_ladder, me->pos[2]) == WAY_EDGE; // as high as he is, or nowhere to go: up only when there is no floor below
}

static int climb(const player *me, const player *other, int leads, int t)
{
    if (me->ladder && !me->tied) {
        if (!ladder.last || t - ladder.last > 100) { // he just got on it
            ladder.times = ladder.last && t - ladder.last < 10000 ? ladder.times + 1 : 1;
            ladder.up = t >= ladder.stay_low && is_above(me, other, leads, t);
            ladder.best = me->pos[2], ladder.better_at = t;
        }
        ladder.last = t;
        // The third time in a row he goes off to the side, or he would walk onto it again and again.
        ladder.away = me->off_ladder + (ladder.times < 3 ? 0.f : ladder.times % 2 ? 70.f : -70.f);
        if (ladder.up ? me->pos[2] > ladder.best + 4 : me->pos[2] < ladder.best - 4) ladder.best = me->pos[2], ladder.better_at = t;
        const int stays = t - ladder.better_at > 1500;
        if (ladder.up && stays) ladder.up = 0, ladder.stay_low = t + 15000, ladder.best = me->pos[2], ladder.better_at = t;
        else if (stays) want.press |= tap(JUMP, t);
        want.look_yaw = me->off_ladder + 180.f, want.look_pitch = -20;
        want.steers = 1, want.nose = want.turn = 0;
        want.throttle = me->pitch > 5 ? 0 : ladder.up ? 127 : -127;
        plan.step = ladder.up ? "climb the ladder" : "get off the ladder";
        return 1;
    }
    if (!ladder.last || ladder.up || t - ladder.last > (ladder.times < 3 ? 700 : 1500)) return 0;
    want.go = ladder.away, want.going = world_ahead(me->pos, want.go, me->pos[2]) == WAY_FREE;
    way.plan_again = 0;
    plan.step = "step away from the ladder";
    return 1;
}

static int lies_there(const player *me) // "press use" would pick up a gun (type 2) or a grenade (type 3)
{
    const int type = me->hint ? world_entity_type(me->hint_entity) : 0;
    return type == 2 || type == 3;
}

static int go_first(const player *me, const soldier *men, int n, int t) // 0: nothing to go to
{
    if (driving != FIGHT) {
        while (route.next < route.count && route.at[route.next].drive) route.next++; // on foot
        if (route.next < route.count) return follow_route(me, t);
        if (t >= mind.objective_at) mind.objective_at = t + 500, mind.objective = world_objective(mind.objective_place);
        if (mind.objective >= 0) {
            const float *at = mind.objective_place;
            _snprintf_s(mind.goal, sizeof mind.goal, _TRUNCATE, "objective %d at %.0f %.0f %.0f", mind.objective, at[0], at[1], at[2]);
            plan.step = "go to the objective";
            if (!mind.used_until && !walk_to(me, at, 110, t)) return 1;
            // There. Often something has to be used: step up to it, look at it and hold the key for 4 s. Then something else for a while.
            if (!mind.used_until) mind.used_until = t + 4000;
            if (t >= mind.used_until || flat_distance(me->pos, at) > 200) { mind.used_until = 0, mind.idle_until = t + 15000; return 0; }
            plan.step = "use what is at the objective";
            want.look_yaw = flat_distance(me->pos, at) > 10 ? direction(me->pos, at) : me->yaw;
            want.look_pitch = -atan2f(at[2] - me->eye[2], max(flat_distance(me->pos, at), 20.f)) * DEGREES;
            want.go = want.look_yaw;
            want.aimed = 1;
            want.going = flat_distance(me->pos, at) > 45 && world_ahead(me->pos, want.go, me->pos[2]) == WAY_FREE;
            if ((mind.used_until - t) % 2000 < 1700 && !lies_there(me)) want.press |= USE;
            return 1;
        }
    }
    const soldier *closest = NULL;
    for (int i = 0; i < n; i++) if (is_enemy(me, men[i].team) && (!closest || flat_distance(me->pos, men[i].at) < flat_distance(me->pos, closest->at))) closest = &men[i];
    if (!closest) return 0;
    _snprintf_s(mind.goal, sizeof mind.goal, _TRUNCATE, "the closest enemy at %.0f %.0f %.0f", closest->at[0], closest->at[1], closest->at[2]);
    plan.step = "go to the closest enemy";
    if (walk_to(me, closest->at, 200, t)) plan.step = "wait for the enemy";
    return 1;
}

static int go_after(const player *me, const player *other, int t)
{
    if (!other->ok) return 0;
    _snprintf_s(mind.goal, sizeof mind.goal, _TRUNCATE, "the other player, %.0f away", flat_distance(me->pos, other->pos));
    if (flat_distance(me->pos, other->pos) < (mind.close ? 220 : 120) && fabsf(other->pos[2] - me->pos[2]) < 80) {
        if (!mind.close) mind.close = t;
        if (t - mind.close > 5000) { mind.idle_until = t + 15000, mind.close = 0; return 0; }
        plan.step = "wait for the other player";
        return 1;
    }
    mind.close = 0;
    plan.step = "follow the other player";
    walk_to(me, other->pos, 100, t);
    return 1;
}

static int somebody_between(const player *me, const player *other, const soldier *men, int n, const float *aim)
{
    const float d[3] = { aim[0] - me->eye[0], aim[1] - me->eye[1], aim[2] - me->eye[2] }, length = sqrtf(d[0] * d[0] + d[1] * d[1] + d[2] * d[2]);
    for (int i = -1; i < n; i++) {
        if (i < 0 ? !other->ok : is_enemy(me, men[i].team)) continue;
        const float *at = i < 0 ? other->pos : men[i].at, v[3] = { at[0] - me->eye[0], at[1] - me->eye[1], at[2] + 40 - me->eye[2] };
        const float along = (v[0] * d[0] + v[1] * d[1] + v[2] * d[2]) / length;
        if (along < 0 || along > length + 100) continue;
        const float off[3] = { v[0] - d[0] / length * along, v[1] - d[1] / length * along, (v[2] - d[2] / length * along) * 0.5f }; // a man is taller than wide
        if (off[0] * off[0] + off[1] * off[1] + off[2] * off[2] < 26 * 26) return 1;
    }
    return 0;
}

// The knife takes whoever is in front of him, also a friend, and in the zero gravity of Turbulence one touch of a guard ends the mission (seen).
static int friend_in_reach(const player *me, const soldier *men, int n)
{
    for (int i = 0; i < n; i++) if (!is_enemy(me, men[i].team) && flat_distance(me->pos, men[i].at) < 110 && fabsf(men[i].at[2] - me->pos[2]) < 80) return 1;
    return 0;
}

// Aim at the closest enemy he can see and shoot. 0: he sees none.
static int fight(const player *me, const player *other, const soldier *men, int n, int walking, int t)
{
    const soldier *enemy = NULL;
    float aim[3] = { 0 }, best = 3500;
    mind.enemies = mind.in_sight = 0;
    for (int i = 0; i < n; i++) {
        if (!is_enemy(me, men[i].team)) continue;
        mind.enemies++;
        const float d = flat_distance(me->pos, men[i].at), chest[3] = { men[i].at[0], men[i].at[1], men[i].at[2] + 36 };
        const int eye = d < best && world_sees(me->eye, men[i].eye, slot_here());
        if (d >= best || (!eye && !world_sees(me->eye, chest, slot_here()))) continue;
        mind.in_sight++;
        enemy = &men[i], best = d;
        memcpy(aim, eye ? men[i].eye : chest, sizeof aim);
        if (eye) aim[2] -= 8;
    }
    if (!enemy) return 0;
    if (t - mind.enemy_at > 2000) mind.fight_since = t;
    mind.enemy_at = t;
    want.look_yaw = direction(me->eye, aim);
    want.look_pitch = -atan2f(aim[2] - me->eye[2], max(best, 1.f)) * DEGREES;
    want.press &= ~SPRINT;
    if (!walking || driving == FIGHT || t - mind.fight_since < 6000) { // stand and fight, with a step to the side now and then
        const int beat = t / 1200 % 4;
        plan.step = "fight";
        want.press &= ~JUMP;
        want.go = want.look_yaw + (beat ? 90.f : -90.f);
        want.going = beat % 2 == 0 && world_ahead(me->pos, want.go, me->pos[2]) == WAY_FREE;
        stuck.last = 0;
    } else plan.step = "fight on the way";
    const float miss = fabsf(turn_to(want.look_yaw - me->yaw)) + fabsf(turn_to(want.look_pitch - me->pitch));
    if (best < 70 && !friend_in_reach(me, men, n)) want.press |= tap(MELEE, t);
    else if (me->clip == 0) want.press |= tap(RELOAD, t);
    else {
        if (best > 350) want.press |= AIM;
        if (miss < max(1.5f, 800.f / best) && !somebody_between(me, other, men, n, aim)) want.press |= t % 300 < 200 ? ATTACK : 0, mind.shot_at = t;
    }
    return 1;
}

static void look_after_the_gun(const player *me, int enemy, int t)
{
    if (me->weapon != mind.weapon) mind.weapon = me->weapon, mind.clip_max = 0, mind.dry_since = 0;
    if (!(me->weapon & 0xFF)) { mind.shot_at = max(mind.shot_at, t - 10000); return; }
    mind.clip_max = max(mind.clip_max, me->clip);
    if (!enemy && t - mind.enemy_at > 3000 && me->clip * 2 < mind.clip_max) want.press = (want.press & ~SPRINT) | tap(RELOAD, t);
    if (me->clip > 0) mind.dry_since = 0;
    else if (!mind.dry_since) mind.dry_since = t;
    else if (t - mind.dry_since > 5000) mind.dry_since = t, con_exec("weapnext"); // nothing left for this one
    // Every 15 s without a shot a burst into the air, so that a run shows both can shoot. Never at anybody.
    const int into = t - mind.shot_at - 15000;
    if (enemy || into < 0 || me->clip <= 0) return;
    if (into > 1500) { mind.shot_at = t; return; }
    want.press &= ~(SPRINT | RELOAD);
    want.look_pitch = -65;
    if (me->pitch < -45) want.press |= t % 300 < 200 ? ATTACK : 0;
}

static int think(void) // 0: nothing to do, walk the square
{
    const int t = *level_time, here = slot_here(), leads = driving == ROUTE || driving == FIGHT || (driving == PLAY && !here);
    const player me = look_at(here), other = look_at(!here);
    soldier men[32];
    want.press = 0, want.going = 0, want.aimed = 0, want.steers = 0, want.rests = 0, want.wheel = 0;
    want.off_pitch = me.off_pitch, want.off_yaw = me.off_yaw;
    want.look_pitch = 0, want.look_yaw = me.yaw;
    if (driving == SQUARE) return climb(&me, &other, leads, t);
    if (me.sled || me.boat) { // also while the other one looks at him for a picture: who stops there is left behind
        if (me.sled) steer(&me, t); else drive_boat(&me, t);
        if (t < mind.look_until) plan.step = "drive on, can't look at the other player"; // tools/pair.js waits for the last words
        return 1;
    }
    if (climb(&me, &other, leads, t)) return 1;
    // In one seat the other one is in no direction. Right above or below him, on a rope or between two walls (castle), is no seat: there he has keys to press.
    const int one_seat = me.tied && other.ok && flat_distance(me.pos, other.pos) < 20 && fabsf(me.pos[2] - other.pos[2]) < 20;
    const int carried = me.tied && (other.sled || (one_seat && !leads && !(me.weapon & 0xFF)));
    if (t < mind.look_until && other.ok && here && !carried && mind.look_until - t > 4000 && !world_sees(me.eye, other.eye, here)) { // something is in between
        walk_to(&me, other.pos, 100, t);
        if (want.going) want.look_yaw = want.go;
        plan.step = "go where they see each other";
        return 1;
    }
    if (t < mind.look_until && other.ok) {
        plan.step = "look at the other player";
        want.rests = one_seat;
        want.look_yaw = direction(me.pos, other.pos);
        want.look_pitch = -atan2f(other.pos[2] - me.pos[2], max(flat_distance(me.pos, other.pos), 1.f)) * DEGREES;
        want.go = want.look_yaw + 180.f; // too close to see all of him: a few steps back
        want.going = !carried && flat_distance(me.pos, other.pos) < 110 && world_ahead(me.pos, want.go, me.pos[2]) == WAY_FREE;
        return 1;
    }
    if (carried) { // not even the view: the script says where it begins and turns it with the sled
        want.rests = 1;
        plan.step = "carried along, hands off";
        strcpy_s(mind.goal, sizeof mind.goal, "none, he is carried along");
        return 1;
    }
    if (flat_distance(mind.last, me.pos) > 300) { // a script moved him: go on from the closest point
        way.plan_again = 0, route.since = 0;
        for (int i = 0; i < route.count; i++) if (flat_distance(me.pos, route.at[i].at) < flat_distance(me.pos, route.at[min(route.next, route.count - 1)].at)) route.next = i;
    }
    memcpy(mind.last, me.pos, sizeof mind.last);
    const int n = world_soldiers(men, ARRAYSIZE(men));
    int busy = 0;
    if (t >= mind.idle_until) busy = leads ? go_first(&me, men, n, t) : go_after(&me, &other, t);
    if (want.going && !want.aimed) want.look_yaw = want.go;
    const int enemy = fight(&me, &other, men, n, want.going, t);
    if (enemy) mind.idle_until = 0;
    if (!enemy && !busy) return 0;
    // "Press use to ...": hold the key, but leave guns and grenades where they lie
    if (!me.hint || lies_there(&me)) mind.hint_since = 0;
    else if (!mind.hint_since) mind.hint_since = t;
    else if (leads && !enemy && (t - mind.hint_since) % 4000 > 500 && (t - mind.hint_since) % 4000 < 2000) want.press |= USE, want.going = 0;
    look_after_the_gun(&me, enemy, t);
    return 1;
}

// Player two at the end of Dust to Dust: he stands in Yuri's place and only has to aim. Before the scene lets him shoot his pistol is
// empty. 0: no gun, or nobody to shoot at.
static int stand_and_shoot(void)
{
    const int t = *level_time, here = slot_here();
    const player me = look_at(here);
    soldier men[32];
    const soldier *enemy = NULL;
    float best = 3500;
    want.press = 0, want.going = 0, want.aimed = 1, want.steers = 0;
    if (!me.ok || !(me.weapon & 0xFF)) return 0;
    const int n = world_soldiers(men, ARRAYSIZE(men));
    for (int i = 0; i < n; i++) {
        const float d = flat_distance(me.eye, men[i].eye);
        if (is_enemy(&me, men[i].team) && d < best) enemy = &men[i], best = d;
    }
    if (!enemy) return 0;
    want.off_pitch = me.off_pitch, want.off_yaw = me.off_yaw;
    want.look_yaw = direction(me.eye, enemy->eye);
    want.look_pitch = -atan2f(enemy->eye[2] - 8 - me.eye[2], max(best, 1.f)) * DEGREES;
    want.press = AIM | tap(ATTACK, t);
    plan.step = world_sees(me.eye, enemy->eye, here) ? "aim at the enemy, nothing in between" : "aim at the enemy, something in between";
    return 1;
}

// What a test script wants shot at (cw3_pilot_shoot). number 0: nothing.
typedef struct { int number, who; float up; } mark;
static mark marked(void)
{
    mark m = { 0 };
    char text[64];
    strncpy_s(text, sizeof text, dvar_get("cw3_pilot_shoot"), _TRUNCATE);
    if (sscanf_s(text, "%d %f %d", &m.number, &m.up, &m.who) < 1 || m.number < 2 || m.number >= 0x7FF) m.number = 0;
    return m;
}

// The gun of a helicopter's door hangs on no soldier and can't be told from memory, so whoever has no gun in his hands counts as one who
// sits at such a gun: he only presses fire. 0: not his turn, or the thing is gone.
static int shoot_at(const mark *m)
{
    const int t = *level_time, here = slot_here();
    const player me = look_at(here);
    float aim[3];
    want.press = 0, want.going = 0, want.aimed = 1, want.steers = 0;
    memcpy(aim, entities + m->number * 0x2A0 + 0xEC, sizeof aim);
    if (!me.ok || !me.alive || (m->who && m->who != here + 1) || (!aim[0] && !aim[1] && !aim[2])) return 0;
    aim[2] += m->up;
    want.off_pitch = me.off_pitch, want.off_yaw = me.off_yaw;
    want.look_yaw = direction(me.eye, aim);
    want.look_pitch = -atan2f(aim[2] - me.eye[2], max(flat_distance(me.eye, aim), 1.f)) * DEGREES;
    const int armed = me.weapon & 0xFF, there = fabsf(turn_to(want.look_yaw - me.yaw)) < 3 && fabsf(turn_to(want.look_pitch - me.pitch)) < 3;
    plan.step = there ? "shoot at the mark" : "turn to the mark";
    if (armed) want.press = AIM;
    if (armed && !me.clip) want.press = tap(RELOAD, t);
    else if (there) want.press |= !armed || t % 300 < 200 ? ATTACK : 0; // his own gun may fire once per press
    return 1;
}

static float closer(float from, float to, float most) { return from + min(max(turn_to(to - from), -most), most); }

static void start_over(void) // a new mission or a restart
{
    memset(&want, 0, sizeof want), memset(&way, 0, sizeof way), memset(&stuck, 0, sizeof stuck), memset(&mind, 0, sizeof mind), memset(&dive, 0, sizeof dive), memset(&ladder, 0, sizeof ladder);
    mind.objective = -1;
    plan.base_set = 0;
    world_new_level();
    load_route();
}

// --------------------------------------------------------------- the plan, on the game's own clock so it waits when the game waits
static char use_here; // "cw3_pilot use": what the console said, 0 = nothing, then the setting counts

static void turn_the_view(void) // in every picture a bit, to where he wants to look
{
    static ULONGLONG turned_at;
    const ULONGLONG clock = GetTickCount64();
    const float turn = 0.6f * (float)min(clock - turned_at, 50); // degrees since the last picture
    turned_at = clock;
    view[1] = closer(view[1], want.look_yaw + want.off_yaw, turn);
    view[0] = closer(view[0], want.look_pitch + want.off_pitch, turn);
}

// Scripts hear of keys in two ways: they ask whether a button is down, which is in the command above, or they wait for the key itself
// (notifyonplayercommand). For that the game sends a text of its own, "n <number>", when a key goes down (7C3A0 calls 7FC00). A button
// that only we set never made it, so a test player could not fire the missile of the drone.
static void (*tell_key)(int local_client, int key); // 7FC00
static void tell_keys(uint32_t keys)
{
    static const struct { uint32_t button; int key; } known[] = { // the numbers are places in the game's list of keys (4C1870)
        {ATTACK, 1}, {MELEE, 3}, {JUMP, 25}, {USE, 51}, {RELOAD, 53}, {AIM, 59}, // +attack +melee +gostand +activate +reload +toggleads_throw
    };
    static uint32_t held;
    const uint32_t went_down = keys & ~held;
    held = keys;
    for (int i = 0; tell_key && i < _countof(known); i++)
        if (went_down & known[i].button) tell_key(0, known[i].key);
}

static void follow_plan(usercmd *cmd, int before)
{
    static uint32_t press;
    static signed char forward;
    if (before) {
        press = 0, forward = 0;
        const int user = !driving || !in_level() ? -1 : (use_here ? use_here : dvar_get("cw3_pilot_use")[0]) - '1'; // 0 or 1: that player holds the use key
        if (user >= 6 && user <= 8) {
            plan.active = 1, plan.base_set = 0, plan.use_since = 0, want.active = 0;
            const int both = user == 8, mine = both || user - 6 == slot_here();
            plan.step = both ? "hold use, both do" : mine ? "hold use and melee" : "stand still";
            if (mine) press = both ? USE : USE | MELEE;
            return;
        }
        if (user >= 2 && user <= 5) {
            plan.active = 1, plan.base_set = 0, plan.use_since = 0;
            if (user < 5 || !slot_here() || !world_known) want.active = 0;
            else if (*level_time != want.step && *step_stage >= 10) want.step = *level_time, want.active = stand_and_shoot();
            if (want.active) { turn_the_view(); return; }
            const int taps = user >= 4 || user - 2 == slot_here();
            plan.step = taps ? "tap the keys" : "stand still";
            if (taps) press = tap(USE | ATTACK | AIM, *level_time);
            return;
        }
        if (user == 0 || user == 1) {
            const player me = look_at(slot_here()), other = look_at(!slot_here());
            plan.active = 1, plan.base_set = 0, want.active = 0;
            if (user != slot_here() || !me.ok || !other.ok) { plan.step = "stand still"; plan.use_since = 0; return; }
            if (!plan.use_since) plan.use_since = *level_time;
            plan.step = "hold the use key";
            if (*level_time - plan.use_since < 1000) { plan.off_yaw = view[1] - me.yaw, plan.off_pitch = view[0] - me.pitch; return; }
            const float dx = other.pos[0] - me.pos[0], dy = other.pos[1] - me.pos[1], dz = other.pos[2] + 20.f - me.pos[2] - 60.f; // chest of one who lies, from the eyes
            view[1] = plan.off_yaw + atan2f(dy, dx) * 57.29578f;
            view[0] = plan.off_pitch - atan2f(dz, sqrtf(dx * dx + dy * dy)) * 57.29578f;
            press = USE;
            return;
        }
        plan.use_since = 0;
        const mark shoot = driving && in_level() ? marked() : (mark){ 0 };
        if (shoot.number) {
            plan.active = 1, plan.base_set = 0;
            if (*level_time != want.step && *step_stage >= 10) want.step = *level_time, want.active = shoot_at(&shoot);
            if (want.active) turn_the_view(); else plan.step = "stand still";
            return;
        }
        plan.active = driving && in_level() && look_at(slot_here()).alive;
        if (!plan.active) { plan.base_set = 0; plan.step = driving ? "waiting for a living player in a mission" : "off"; want.active = 0; return; }
        if (!world_known) want.active = 0;
        else if (*level_time != want.step && *step_stage >= 10) want.step = *level_time, want.active = think();
        if (want.active) {
            plan.base_set = 0;
            if (!want.rests) turn_the_view();
            return;
        }
        if (!plan.base_set) plan.base_set = 1, plan.started_at = *level_time, plan.cycle = 0, plan.yaw = view[1], plan.pitch = view[0];
        const int second = slot_here() == 1, t = *level_time - plan.started_at;
        const float side = second ? -90.f : 90.f, first = plan.yaw + (second ? 180.f : 0.f); // the two walk apart from each other
        plan.cycle = t / 15000;
        const int c = t % 15000;
        float yaw = first, pitch = plan.pitch;
        if (c < 2000) {
            plan.step = "look around";
            yaw = first + 360.f * (float)c / 2000.f;
            pitch += 20.f * sinf((float)c * 3.14159f / 1000.f);
        } else if (c < 8000) {
            const int leg = (c - 2000) / 1500, into = (c - 2000) % 1500;
            plan.step = "walk a square";
            yaw = first + side * ((float)leg + (into < 400 ? (float)into / 400.f - 1.f : 0.f));
            if (into >= 400) {
                const player me = look_at(slot_here()); // walls don't matter, but nobody walks off a roof
                if (!world_known || world_ahead(me.pos, turn_to(yaw - me.off_yaw), me.pos[2]) != WAY_EDGE) forward = 127;
            }
        } else if (c < 9500) {
            plan.step = "fire";
            yaw = first + side * 3.f;
            pitch -= 35.f; // up in the air: never at the other player or a friend
            if (c > 8300 && c % 300 < 200) press = ATTACK; // press and let go, for guns that fire once per press
        } else {
            plan.step = c < 9700 ? "reload" : "rest";
            yaw = first + side * 3.f;
            if (c < 9700) press = RELOAD;
            const player me = look_at(slot_here()), other = look_at(!slot_here());
            // The body's angles are the view's angles plus an offset the scripts may set. Read while he stands still: the body follows
            // in steps of 50 ms, the view in every picture, so a correction in each picture would add up and spin him round.
            if (c < 11000) plan.off_yaw = view[1] - me.yaw, plan.off_pitch = view[0] - me.pitch;
            else if (me.ok && other.ok) { // turn to the other player, for the pictures: does each PC show him?
                const float dx = other.pos[0] - me.pos[0], dy = other.pos[1] - me.pos[1], dz = other.pos[2] - me.pos[2];
                plan.step = "look at the other player";
                yaw = plan.off_yaw + atan2f(dy, dx) * 57.29578f;
                pitch = plan.off_pitch - atan2f(dz, sqrtf(dx * dx + dy * dy)) * 57.29578f;
            }
        }
        view[0] = pitch, view[1] = yaw;
    } else if (plan.active) {
        const float beside = (want.go - (view[1] - want.off_yaw)) / DEGREES; // where he walks, seen from where he looks
        const int walks = want.active && want.going;
        uint32_t keys = want.active ? want.press : press;
        if (cosf(beside) < 0.7f) keys &= ~SPRINT;
        if (keys & (PRONE | CROUCH)) cmd->buttons &= ~(PRONE | CROUCH);
        cmd->buttons |= keys;
        tell_keys(keys);
        cmd->forward = want.active ? (signed char)(walks ? 127.f * cosf(beside) : 0) : forward;
        cmd->right = (signed char)(walks ? -127.f * sinf(beside) : 0);
        if (want.active && want.steers) cmd->forward = want.throttle, cmd->right = want.wheel, cmd->nose = want.nose, cmd->turn = want.turn;
    } else tell_keys(0);
}

static usercmd *create_cmd_hook(usercmd *out, int local_client)
{
    if (local_client) return create_cmd(out, local_client);
    follow_plan(NULL, 1);
    usercmd *r = create_cmd(out, local_client);
    follow_plan(r, 0);
    return r;
}

// --------------------------------------------------------------- reports
static void trace(const char *text)
{
    DWORD n;
    if (world.trace) WriteFile(world.trace, text, (DWORD)strlen(text), &n, NULL);
}

static void report(int i, const player *p)
{
    const char *key = i ? "p1" : "p0", *where = slot_here() == i ? "here" : "other PC";
    if (!p->ok) { status_set(key, "not in the game"); return; }
    status_set(key, "%s x=%.0f y=%.0f z=%.0f yaw=%.0f health=%d alive=%d weapon=%s clip=%d ammo=%d walked=%.0f shots=%d fire=%.1f reloads=%d stance=%s t=%d", where, p->pos[0],
               p->pos[1], p->pos[2], p->yaw, p->health, p->alive, p->name[0] ? p->name : "none", p->clip, p->ammo, tallies[i].walked, tallies[i].shots,
               tallies[i].fired / 20.f, tallies[i].reloads, p->stance & 1 ? "prone" : p->stance ? "crouched" : "standing", world.time);
}

// When no picture comes for 30 s, the log gets the place where the game's main thread is and the calls that led there.
// An endless wait then shows itself by the same places again and again. Addresses are offsets in iw5sp.exe.
static volatile LONG pictures;
static HANDLE main_thread;

static double read_so_far(void) // MB this program has read from files: a slow disk keeps counting, a real hang does not
{
    IO_COUNTERS io;
    return GetProcessIoCounters(GetCurrentProcess(), &io) ? (double)io.ReadTransferCount / 1048576. : 0;
}

static DWORD WINAPI watch_for_hang(LPVOID unused)
{
    static BYTE stack[0x6000];
    (void)unused;
    const ULONGLONG image = (ULONGLONG)GetModuleHandleW(NULL);
    LONG seen = -1;
    double had[3] = { 0 }; // read 15, 10 and 5 s ago
    for (int idle = 0;; ) {
        Sleep(5000);
        const double has = read_so_far(), speed = (has - had[0]) / 15;
        had[0] = had[1], had[1] = had[2], had[2] = has;
        if (pictures != seen) {
            if (idle >= 30) status_set("hang", "over after %d s", idle);
            seen = pictures, idle = 0;
            continue;
        }
        if ((idle += 5) < 30 || idle % 15) continue;
        CONTEXT c;
        c.ContextFlags = CONTEXT_CONTROL;
        SIZE_T got = 0;
        if (SuspendThread(main_thread) == (DWORD)-1) continue;
        const BOOL ok = GetThreadContext(main_thread, &c);
        if (ok) for (got = sizeof stack; got && !peek((void *)c.Rsp, stack, got); got /= 2) {} // near its end the stack is shorter
        ResumeThread(main_thread); // nothing between the two that could wait for a lock that thread holds
        if (!ok) continue;
        char where[200] = "";
        int n = c.Rip - image < 0x44BE000 ? _snprintf_s(where, sizeof where, _TRUNCATE, "%llX", c.Rip - image) : _snprintf_s(where, sizeof where, _TRUNCATE, "in Windows");
        for (SIZE_T i = 0, found = 0; i + 8 <= got && found < 14 && n > 0; i += 8) {
            const ULONGLONG q = *(ULONGLONG *)(stack + i) - image;
            BYTE b[6];
            if (q < 0x1006 || q >= 0x3E3000 || !peek((char *)image + q - 6, b, 6) || (b[1] != 0xE8 && b[0] != 0xFF && b[3] != 0xFF && b[4] != 0xFF)) continue; // not behind a call
            const int more = _snprintf_s(where + n, sizeof where - n, _TRUNCATE, " < %llX", q);
            if (more < 0) break;
            n += more, found++;
        }
        status_set("hang", "%d s without a picture, reads %.1f MB/s (%.0f MB so far), main thread at %s", idle, speed, has, where);
    }
}

static void frame(void)
{
    static ULONGLONG world_at;
    InterlockedIncrement(&pictures);
    if (!installed) return;
    const ULONGLONG now = GetTickCount64();
    if (now >= world_at) { // also before a mission: which mission, which clock, is co-op on
        world_at = now + 1000;
        status_set("world", "map=%s t=%d running=%d coop=%d slots=%d,%d", dvar_get("mapname"), *level_time, in_level(), *coop_on, *(int *)slots,
                   *(int *)(slots + 0x2670));
        status_set("pilot", "%s", plan.step ? plan.step : "ready");
    }
    if (!in_level() || *level_time == world.time || *step_stage < 10) return; // only whole steps, or the two PCs show different halves
    const char *map = dvar_get("mapname");
    if (*level_time < world.time || strcmp(map, world.map)) { // a new mission or a restart
        memset(tallies, 0, sizeof tallies);
        world.next_report = world.next_trace = world.next_goal = 0;
        start_over();
        strncpy_s(world.map, sizeof world.map, map, _TRUNCATE);
        trace("map,"), trace(map), trace("\r\n");
    }
    world.time = *level_time;
    const player p[2] = { look_at(0), look_at(1) };
    for (int i = 0; i < 2; i++) if (p[i].ok) count(i, &p[i]);
    if (world.time >= world.next_trace) { // both PCs write the same moments, so the two files can be compared line by line
        world.next_trace = world.time - world.time % 250 + 250;
        char line[256];
        int n = _snprintf_s(line, sizeof line, _TRUNCATE, "%d", world.time);
        for (int i = 0; i < 2 && n > 0; i++)
            n += _snprintf_s(line + n, sizeof line - n, _TRUNCATE, ",%.2f,%.2f,%.2f,%d,%d", p[i].pos[0], p[i].pos[1], p[i].pos[2], p[i].health, p[i].ammo);
        strcat_s(line, sizeof line, "\r\n");
        trace(line);
    }
    if (world.time >= world.next_report) {
        world.next_report = world.time - world.time % 1000 + 1000;
        for (int i = 0; i < 2; i++) report(i, &p[i]);
    }
    if (driving > SQUARE && world.time >= world.next_goal) {
        world.next_goal = world.time + 5000;
        const player *me = &p[slot_here()];
        status_set("pilot_goal", "%s; %d nodes, way %d of %d, enemies %d, in sight %d, hint %d of %d (type %d), team %d, stuck %d", *mind.goal ? mind.goal : "none", world_nodes(), way.i,
                   way.count, mind.enemies, mind.in_sight, me->hint, me->hint_entity, world_entity_type(me->hint_entity), me->team, stuck.times);
    }
}

static void drive(const char *word)
{
    driving = word[0] == '0' ? OFF : SQUARE;
    for (int i = 0; i < ARRAYSIZE(ways); i++) if (!_stricmp(word, ways[i])) driving = i;
    if (driving > SQUARE && !world_known) log_printf("pilot: this game build looks different, only the square works");
    mind.idle_until = 0;
}

static void pilot_command(void)
{
    if (!_stricmp(con_argv(1), "look")) { mind.look_until = *level_time + 12000; return; }
    if (!_stricmp(con_argv(1), "use")) {
        const char what = con_argv(2)[0];
        use_here = what >= '1' && what <= '9' ? what : 0;
        log_printf("pilot: use %c", use_here ? use_here : '0');
        return;
    }
    if (con_argc() > 1) drive(con_argv(1));
    log_printf("pilot: %s", ways[driving]);
}

static void install(void)
{
    if (!cfg_int("dev", 0)) return;
    void *target = game_at("CL_CreateCmd", 0x7E1E0, "48 89 5C 24 10 48 89 74 24 18 48 89 7C 24 20 41 56 48 83 EC 30");
    *(void **)&tell_key = game_at("a key for the scripts", 0x7FC00, "48 89 5C 24 08 57 48 81 EC 20 04 00 00 8B DA 8B F9");
    char *client = game_data_at("client state", 0x7E21C, "48 8D 35 BD 44 66 00");
    entities = game_data_at("g_entities", 0x11F860, "48 8D 05 89 84 E3 00");
    slots = game_data_at("co-op slots", 0x2659BD, "48 8D 05 3C 20 3E 00");
    level_time = game_data_at("level time", 0x46BE, "8B 15 C4 C5 13 01");
    step_stage = game_data_at("step stage", 0x137BF0, "44 8B 05 C1 9C 00 01");
    weapon_names = game_data_at("weapon names", 0x21150, "48 8D 1D 89 75 4C 00");
    const int facts_ok = game_at("weapon facts", 0x1F82C, "48 8B 84 C7 60 8E 4E 00") != NULL; // mov rax,[image + weapon * 8 + 4E8E60h]
    const int coop_ok = game_at("co-op flag", 0x2659A0, "80 3D 05 ED 3D 00 00") != NULL;       // cmp byte [6446ACh],0
    if (!target || !client || !entities || !slots || !level_time || !step_stage || !weapon_names || !facts_ok || !coop_ok) {
        status_set("pilot", "off: this game build looks different");
        return;
    }
    view = (float *)(client + 0x58);
    weapon_facts = game_raw(0x4E8E60), coop_on = game_raw(0x6446AC);
    world_known = world_install();
    drive(cfg_str("pilot", "square"));
    const HookResult r = hook_install("CL_CreateCmd", target, (void *)create_cmd_hook, (void **)&create_cmd);
    if (r != HOOK_OK) { status_set("pilot", "off: %s", hook_result_text(r)); return; }
    wchar_t path[MAX_PATH * 2];
    if (mod_path(path, ARRAYSIZE(path), L"pilot.csv")) {
        world.trace = CreateFileW(path, GENERIC_WRITE, FILE_SHARE_READ | FILE_SHARE_DELETE, NULL, CREATE_ALWAYS, FILE_ATTRIBUTE_NORMAL, NULL);
        if (world.trace == INVALID_HANDLE_VALUE) world.trace = NULL;
    }
    con_command("cw3_pilot", pilot_command);
    installed = 1;
    if (DuplicateHandle(GetCurrentProcess(), GetCurrentThread(), GetCurrentProcess(), &main_thread, 0, FALSE, DUPLICATE_SAME_ACCESS)) {
        HANDLE t = CreateThread(NULL, 0, watch_for_hang, NULL, 0, NULL);
        if (t) CloseHandle(t);
    }
    status_set("pilot", "ready");
}

const cw3_module mod_pilot = { "pilot", install, frame, NULL };
