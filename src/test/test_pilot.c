// Tests what a test script can ask of the test player in src/pilot.c: "shoot at this" (cw3_pilot_shoot), and how he drives the sled of
// Hunter Killer or is carried along behind it, how he drives the boat at its end, and how he gets off a ladder. The players, the thing, the sled and the game that turns a command into angles are made up here; the places in memory are
// the game's.
#include <windows.h>
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "../pilot.h"

static ULONGLONG clock_now;
static ULONGLONG test_clock(void) { return clock_now; }
static char setting[64], use_setting[8];
const char *dvar_get(const char *name) { return !strcmp(name, "cw3_pilot_shoot") ? setting : !strcmp(name, "cw3_pilot_use") ? use_setting : !strcmp(name, "sv_running") ? "1" : !strcmp(name, "mapname") ? "sp_ny_harbor" : ""; }
const char *cfg_str(const char *key, const char *fallback) { (void)key; return fallback; }
int cfg_int(const char *key, int fallback) { (void)key; return fallback; }
void status_set(const char *key, const char *format, ...) { (void)key, (void)format; }
static char logged[256]; // the last line of the log
void log_printf(const char *format, ...) { va_list v; va_start(v, format), vsnprintf(logged, sizeof logged, format, v), va_end(v); }
static int has_routes; // 1: there is a routes.txt, in the folder for temporary files
int mod_path(wchar_t *out, size_t count, const wchar_t *name)
{
    return has_routes && !wcscmp(name, L"routes.txt") && GetTempPathW((DWORD)count, out) && !wcscat_s(out, count, L"cw3-test-pilot-routes.txt");
}
void con_exec(const char *text) { (void)text; }
void con_command(const char *name, void (*run)(void)) { (void)name, (void)run; }
static const char *typed[3] = { "", "", "" }; // into the console
int con_argc(void) { return 0; }
const char *con_argv(int i) { return typed[i]; }
void *game_at(const char *name, uint32_t rva, const char *bytes) { (void)name, (void)rva, (void)bytes; return NULL; }
void *game_data_at(const char *name, uint32_t rva, const char *bytes) { return game_at(name, rva, bytes); }
void *game_raw(uint32_t rva) { (void)rva; return NULL; }
HookResult hook_install(const char *name, void *target, void *mine, void **original) { (void)name, (void)target, (void)mine, (void)original; return HOOK_OK; }
const char *hook_result_text(HookResult r) { (void)r; return ""; }
int world_install(void) { return 1; }
int world_nodes(void) { return 0; }
int world_entity_type(int number) { (void)number; return 0; }
static float objective[3]; // 0 0 0: none
int world_objective(float *at) { memcpy(at, objective, sizeof objective); return objective[0] || objective[1] || objective[2] ? 0 : -1; }
static soldier someone, someone_else; // team 0: nobody there
int world_soldiers(soldier *out, int max)
{
    int n = 0;
    (void)max;
    if (someone.team) out[n++] = someone;
    if (someone_else.team) out[n++] = someone_else;
    return n;
}
int world_sees(const float *from, const float *to, int skip) { (void)from, (void)to, (void)skip; return 1; }
int world_walkable(const float *from, const float *to) { (void)from, (void)to; return 1; }
static way_ahead next_step = WAY_FREE;
way_ahead world_ahead(const float *pos, float yaw, float target_z) { (void)pos, (void)yaw, (void)target_z; return next_step; }
way_ahead world_free_way(const float *pos, float yaw, float target_z, float *side, float *free_yaw) { (void)pos, (void)target_z, (void)side; *free_yaw = yaw; return WAY_FREE; }
int world_path(const float *from, const float *to, int time, path_point *out, int max) { (void)from, (void)to, (void)time, (void)out, (void)max; return 0; }
void world_avoid(int node, int until) { (void)node, (void)until; }
void world_new_level(void) {}
#define GetTickCount64 test_clock
#include "../pilot.c"

enum { THING = 300, SLED = 310, BOAT = 311, THINGS = 400, GUN = 7 };
static char things[THINGS * 0x2A0], clients[2][0xB000], two_slots[2 * 0x2670];
static float my_view[3], turned[2] = { 37, -110 }; // turned: how far scripts turned each player, so the view's angles are not the world's
static int now, whole = 10, passed, failed;
static uint8_t coop = 1;
static char *names[256], *facts[256], *gun_name = "m4", gun_facts[0x400];

static void check(int ok, const char *what)
{
    if (ok) passed++; else failed++, printf("FAILED: %s\n", what);
}

static float *place(int thing) { return (float *)(things + thing * 0x2A0 + 0xEC); }
static void sit(int here) // which player this PC is
{
    *(int *)two_slots = here ? 4 : HERE, *(int *)(two_slots + 0x2670) = here ? HERE : 4;
}
static void bullets(int i, int n) // -1: no gun in his hands
{
    char *c = clients[i];
    *(int *)(c + 0x330) = n < 0 ? 0 : GUN;
    ((int *)(c + 0x3CC))[0] = n < 0 ? 0 : GUN, ((int *)(c + 0x3CC))[1] = max(n, 0);
}

static struct { int fire, pause, aim, reload, moved, both, use, knife; float yaw, pitch; } did; // counted in commands
static void play(int here, int ms) // the game: five pictures in a step of 50 ms, then the last command makes the player's angles
{
    char *c = clients[here];
    memset(&did, 0, sizeof did);
    for (const int until = now + ms; now < until;) {
        usercmd cmd = { 0 };
        for (int picture = 0; picture < 5; picture++) {
            clock_now += 10;
            memset(&cmd, 0, sizeof cmd);
            follow_plan(NULL, 1);
            for (int k = 0; k < 2; k++) cmd.angles[k] = (int)(my_view[k] * (65536.f / 360.f)) & 0xFFFF;
            follow_plan(&cmd, 0);
            if (cmd.buttons & ATTACK) did.fire++; else did.pause++;
            if ((cmd.buttons & (USE | MELEE)) == (USE | MELEE)) did.both++;
            if (cmd.buttons == USE) did.use++;
            if (cmd.buttons & MELEE) did.knife++;
            did.aim += (cmd.buttons & AIM) != 0, did.reload += (cmd.buttons & RELOAD) != 0, did.moved += cmd.forward || cmd.right;
        }
        now += 50;
        memcpy(c + 0xAD58, &cmd, sizeof cmd);
        *(float *)(c + 0x10C) = turn_to(cmd.angles[0] * (360.f / 65536.f));
        *(float *)(c + 0x110) = turn_to(cmd.angles[1] * (360.f / 65536.f) + turned[here]);
        const player p = look_at(here);
        count(here, &p);
    }
    did.pitch = *(float *)(c + 0x10C), did.yaw = *(float *)(c + 0x110);
}

static float miss(int here, float up) // degrees between where he looks and the thing
{
    const float *eye = (float *)(clients[here] + 0x1C), *at = place(THING), z = at[2] + up - eye[2] - 60;
    return max(fabsf(turn_to(did.yaw - direction(eye, at))), fabsf(turn_to(did.pitch + atan2f(z, flat_distance(eye, at)) * DEGREES)));
}

// The sled as the game moves it (2E5840 and 2E62E0, settings of the open water): the command turns it, not the view.
static struct { float turning[2], speed; } sled;
static usercmd *last_command(int here) { return (usercmd *)(clients[here] + 0xAD58); }
static void sit_on_sled(int here, const float *at, float yaw) // yaw of the sled; it stands
{
    *(int *)(clients[here] + 0x10) = 0x10000, *(int *)(clients[here] + 0x180) = SLED;
    memcpy(place(SLED), at, 12), memcpy(place(SLED) + 3, (float[]){ 0, yaw, 0 }, 12), memset(&sled, 0, sizeof sled);
}
static void swim(int here, int ms)
{
    for (const int until = now + ms; now < until;) {
        play(here, 50);
        const usercmd *c = last_command(here);
        float *at = place(SLED), *facing = at + 3;
        sled.turning[0] = sled.turning[0] * 0.9f + 20.f * c->nose / 127.f * 0.05f, sled.turning[1] = sled.turning[1] * 0.9f - 30.f * c->turn / 127.f * 0.05f;
        facing[0] = min(max(facing[0] + sled.turning[0] * 0.05f, -30.f), 30.f), facing[1] = turn_to(facing[1] + sled.turning[1] * 0.05f);
        sled.speed = min(sled.speed + 225.f * c->forward / 127.f * 0.05f, 300.f) * (c->forward ? 1.f : 0.95f);
        const float flat = cosf(facing[0] / DEGREES) * sled.speed * 0.05f;
        at[0] += flat * cosf(facing[1] / DEGREES), at[1] += flat * sinf(facing[1] / DEGREES), at[2] -= sinf(facing[0] / DEGREES) * sled.speed * 0.05f;
        memcpy(clients[here] + 0x1C, at, 12);
    }
}

static void use_route(const char *const *text, int lines) // the mission starts anew with this routes.txt
{
    wchar_t path[MAX_PATH];
    FILE *f = NULL;
    has_routes = 1;
    check(mod_path(path, MAX_PATH, L"routes.txt") && !_wfopen_s(&f, path, L"w") && f, "(a routes.txt for the test)");
    for (int i = 0; f && i < lines; i++) fprintf(f, "%s\n", text[i]);
    if (f) fclose(f);
    now += 1000, start_over();
    DeleteFileW(path), has_routes = 0;
}

// The boat: the wheel by the square of the key, less of it the faster it is (2E14B0 and the settings of zodiac_player_harbor), full lock
// only after a while, and it drifts. How well the real one turns is not known exactly, so it has to work with lazy and with quick ones.
static struct { float turning, course, speed; } boat;
static void sit_in_boat(int here, const float *at, float yaw)
{
    *(int *)(clients[here] + 0xAC) = 0x1200000, *(int *)(clients[here] + 0x180) = BOAT, *(int *)(clients[here] + 0x1A4) = 3;
    memcpy(place(BOAT), at, 12), memcpy(place(BOAT) + 3, (float[]){ 0, yaw, 0 }, 12), memset(&boat, 0, sizeof boat), boat.course = yaw;
}
static void sail(int here, int ms, float quick, float late)
{
    for (const int until = now + ms; now < until;) {
        play(here, 50);
        const usercmd *c = last_command(here);
        float *at = place(BOAT), *facing = at + 3;
        const float key = c->right / 127.f, most = 35.f * (1.f - 0.6f * min(boat.speed / 880.f, 1.f));
        const float full = quick * boat.speed / 172.f * tanf(most / DEGREES) * DEGREES; // degrees a second
        boat.turning += (-key * fabsf(key) * full - boat.turning) * 0.05f / late;
        facing[1] = turn_to(facing[1] + boat.turning * 0.05f), boat.course = turn_to(boat.course + turn_to(facing[1] - boat.course) * 0.05f / late);
        boat.speed = min(max(boat.speed + (c->forward > 0 ? 260.f : -200.f) * 0.05f, 0.f), 950.f);
        at[0] += boat.speed * 0.05f * cosf(boat.course / DEGREES), at[1] += boat.speed * 0.05f * sinf(boat.course / DEGREES);
        memcpy(clients[here] + 0x1C, at, 12);
    }
}

// A ladder at x = 0, he comes from the left (the direction away from it is 180). As the game moves him there (11730, 13870, 9F30).
static struct { float floor, ceiling, top; int sticks, jumped, on_again; } rungs; // sticks: nothing below lets him stand
static float *feet(int here) { return (float *)(clients[here] + 0x1C); }
static int hangs(int here) { return *(int *)(clients[here] + 0xC) & 8; }
static void hang(int here, float height)
{
    memcpy(feet(here), (float[]){ -15, 0, height }, 12), *(int *)(clients[here] + 0xC) |= 8, bullets(here, -1);
    *(float *)(clients[here] + 0x70) = -1, *(float *)(clients[here] + 0x74) = 0;
}
static void ladder_for(int here, int ms)
{
    static int jump_before;
    for (const int until = now + ms; now < until;) {
        play(here, 50);
        const usercmd *c = last_command(here);
        float *at = feet(here);
        const int jump = (c->buttons & JUMP) != 0;
        if (hangs(here)) {
            const float up = min(max((sinf(-did.pitch / DEGREES) + 0.25f) * 2.5f, -1.f), 1.f);
            at[2] = min(at[2] + up * 95.f * c->forward / 127.f * 0.05f, rungs.ceiling);
            int off = at[2] >= rungs.top;
            if (at[2] <= rungs.floor) at[2] = rungs.floor, off |= !rungs.sticks && c->forward <= 0;
            if (jump && !jump_before) rungs.jumped++, at[0] -= 60, off = 1;
            if (off) *(int *)(clients[here] + 0xC) &= ~8, bullets(here, 30);
        } else {
            const float yaw = did.yaw / DEGREES;
            at[0] += (c->forward * cosf(yaw) + c->right * sinf(yaw)) / 127.f * 9.5f, at[1] += (c->forward * sinf(yaw) - c->right * cosf(yaw)) / 127.f * 9.5f;
            if (at[2] < rungs.top) {
                at[2] = rungs.floor;
                if (at[0] > -15 && fabsf(at[1]) < 20) hang(here, at[2] + 4), rungs.on_again++;
            }
        }
        jump_before = jump;
    }
}

int main(void)
{
    entities = things, slots = two_slots, coop_on = &coop, level_time = &now, step_stage = &whole, view = my_view, weapon_names = names, weapon_facts = facts;
    names[GUN] = (char *)&gun_name, facts[GUN] = gun_facts;
    for (int i = 0; i < 2; i++) {
        *(char **)(things + i * 0x2A0 + 0x110) = clients[i], *(int *)(things + i * 0x2A0 + 0x16C) = 100;
        *(int *)(clients[i] + 0xAD54) = IN_GAME, *(float *)(clients[i] + 0x11C) = 60;
        ((float *)(clients[i] + 0x1C))[1] = i * 50.f;
        bullets(i, i ? 30 : -1);
    }
    now = 1000, world_known = 1, driving = SQUARE;
    sit(0), start_over();

    // Without the setting: the square, as ever.
    play(0, 1500); check(!strcmp(plan.step, "look around") && !did.fire, "nothing set: he looks around");
    play(0, 2000); check(!strcmp(plan.step, "walk a square") && did.moved > 100, "nothing set: he walks his square");
    for (int i = 0; i < 4; i++) {
        static const char *const wrong[] = { "nonsense", "1", "99999", "-5 -60 1" };
        strcpy_s(setting, sizeof setting, wrong[i]);
        check(!marked().number, wrong[i]);
    }

    // Player one at the gun of the helicopter: nothing in his hands.
    memcpy(place(THING), (float[]){ -2000, 700, 300 }, 12);
    strcpy_s(setting, sizeof setting, "300 -60");
    play(0, 100); check(!did.fire && !did.moved && miss(0, -60) > 10, "he does not fire before he aims at it");
    play(0, 1000); play(0, 1000);
    check(miss(0, -60) < 0.3f, "he aims at the thing, height and turned view counted in");
    check(did.fire > 90 && !did.pause && !did.aim && !did.reload && !did.moved, "at a gun he keeps the fire key down and presses nothing else");
    check(tallies[0].fired > 25 && !tallies[0].shots, "the report counts the time with the key down");
    for (int i = 0; i < 40; i++) place(THING)[1] -= 30, play(0, 50); // it flies: 600 units a second
    check(miss(0, -60) < 1.5f && did.fire == 5, "he stays on it when it flies");
    turned[0] = 80; play(0, 1000); play(0, 500); // the helicopter turns under him
    check(miss(0, -60) < 0.3f && !did.pause, "a script turns him: he finds it again");

    // Only player two: player one leaves everything alone.
    strcpy_s(setting, sizeof setting, "300 -60 2");
    play(0, 500); { const float yaw = did.yaw; play(0, 500); check(!did.fire && !did.aim && !did.moved && did.yaw == yaw, "not his turn: he stands still"); }
    sit(1), start_over(), my_view[0] = my_view[1] = 0;
    play(1, 1500); play(1, 1500);
    check(miss(1, -60) < 0.3f && did.aim > 140 && did.fire > 80 && did.pause > 30, "player two aims down his sights and fires bursts");
    bullets(1, 0), play(1, 1000); check(!did.fire && did.reload > 30 && did.reload < 70, "an empty gun: he reloads");
    bullets(1, 30);
    strcpy_s(use_setting, sizeof use_setting, "1"); play(1, 500); check(!did.fire && !strcmp(plan.step, "stand still"), "cw3_pilot_use goes first");
    strcpy_s(use_setting, sizeof use_setting, "8"); play(1, 500); check(did.both > 40 && did.both == did.pause && !did.moved && !strcmp(plan.step, "hold use and melee"), "8: player two holds the two keys of the jump, without a pause");
    strcpy_s(use_setting, sizeof use_setting, "7"); play(1, 500); check(!did.both && !did.moved && !strcmp(plan.step, "stand still"), "7: that is player one's, he stands still");
    for (int here = 0; here < 2; here++) {
        const float pitch = my_view[0] = 12, yaw = my_view[1] = 34;
        sit(here), strcpy_s(use_setting, sizeof use_setting, "9"), play(here, 1500);
        check(did.use == 150 && !did.moved && my_view[0] == pitch && my_view[1] == yaw, here ? "9: player two holds use and nothing else, his view stays" : "9: player one holds use and nothing else, his view stays");
    }
    *use_setting = 0, typed[1] = "use", typed[2] = "9", pilot_command(), play(1, 500); check(did.use == 50, "cw3_pilot use 9 in the console: the same");
    typed[2] = "0", pilot_command(), play(1, 500); check(!did.use, "cw3_pilot use 0: over");
    *use_setting = 0;
    memset(place(THING), 0, 12), play(1, 500); check(!did.fire && !did.moved, "the thing is gone: he stands still");
    *setting = 0; play(1, 1000); check(!strcmp(plan.step, "look around"), "the setting is gone: the square again");
    driving = OFF, strcpy_s(setting, sizeof setting, "300"), memcpy(place(THING), (float[]){ 500, 0, 0 }, 12);
    play(1, 500); check(!did.fire && !did.moved, "switched off is switched off");

    // The sled of Hunter Killer.
    static const char *const text[] = { "map sp_ny_manhattan", "start *", "1 2 3 use", "map sp_ny_harbor", "start *", "2000 0 -1500 drive", "3500 900 -1300 drive", "4500 2400 -1700 drive", "100 50 0" };
    sit(0), driving = PLAY, *setting = 0, turned[0] = 25, use_route(text, ARRAYSIZE(text));
    check(route.count == 4 && route.at[0].drive && route.at[2].drive && !route.at[3].drive && !route.at[0].ms, "the word drive in routes.txt");

    memset(clients[0] + 0x1C, 0, 12), play(0, 500);
    check(route.next == 3 && !last_command(0)->nose && !last_command(0)->turn && did.moved, "on foot: the points for the sled are left out, nothing steers");

    sit_on_sled(0, (float[]){ 0, 200, -1600 }, 40);
    swim(0, 500);
    check(last_command(0)->turn > 0 && !strcmp(plan.step, "drive along the route"), "the route is to his right: he steers to the right");
    check(last_command(0)->nose < 0, "it is above him: nose up");
    check(sled.speed > 5 && last_command(0)->right == 0 && !last_command(0)->buttons, "and drives, without any other key");
    mind.look_until = now + 12000, swim(0, 1000);
    check(strstr(plan.step, "look at the other") && last_command(0)->forward > 0, "a picture is taken: he drives on, and tools/pair.js does not wait for him");
    mind.look_until = 0;
    float nearest[3] = { 1e9f, 1e9f, 1e9f };
    int seconds = 0;
    for (; seconds < 400 && dive.next < 3; seconds++) {
        swim(0, 100);
        for (int i = 0; i < 3; i++) nearest[i] = min(nearest[i], length3((float[3]){ place(SLED)[0] - route.at[i].at[0], place(SLED)[1] - route.at[i].at[1], place(SLED)[2] - route.at[i].at[2] }));
    }
    check(dive.next == 4 && nearest[0] < 60 && nearest[1] < 60 && nearest[2] < 60, "he passes all three points, none further away than 60 units");
    swim(0, 100); check(!strcmp(plan.step, "wait on the sled") && !last_command(0)->forward && !last_command(0)->turn && !last_command(0)->nose, "no point and no objective: he lets go");

    memcpy(objective, (float[]){ 6000, 3000, -1900 }, 12); // the mine
    int used_far = 0, used_near = 0;
    float right_of_it = -1e9f;
    for (int i = 0; i < 600 && right_of_it < -1e8f; i++) {
        swim(0, 50);
        const float *at = place(SLED), to[3] = { objective[0] - at[0], objective[1] - at[1], objective[2] - at[2] }, left = length3(to), yaw = at[4] / DEGREES;
        if (last_command(0)->buttons & USE) *(left < 700 ? &used_near : &used_far) += 1;
        if (to[0] * cosf(yaw) + to[1] * sinf(yaw) < 0) right_of_it = to[1] * cosf(yaw) - to[0] * sinf(yaw);
    }
    check(!used_far && used_near > 3, "he presses use at the objective, not before");
    check(right_of_it > 20 && right_of_it < 180, "and passes on its right side");

    memcpy(place(SLED), (float[]){ 3400, 800, -1300 }, 12), swim(0, 100);
    check(dive.next == 1, "a script or a checkpoint sets him down elsewhere: on with the closest part of the route");
    for (int i = 0; i < 3; i++) {
        driving = i == 2 ? OFF : SQUARE, strcpy_s(use_setting, sizeof use_setting, i == 1 ? "3" : ""), play(0, 200);
        check(!last_command(0)->nose && !last_command(0)->turn, i == 2 ? "switched off: he does not steer" : i ? "a script wants keys: he does not steer" : "the square: he does not steer");
    }
    *use_setting = 0, driving = PLAY, *(int *)(clients[0] + 0x10) = 0, play(0, 500);
    check(!last_command(0)->nose && !last_command(0)->turn && !want.steers, "off the sled: he does not steer any more");

    // Player two on that dive: tied to player one's seat, then to a sled of his own 130 units behind. Scripts turn him with it.
    static const float seat[] = { 0, 0, -1500 }, behind[] = { -130, 20, -1480 };
    sit_on_sled(0, seat, 0), memcpy(clients[0] + 0x1C, seat, 12), memcpy(clients[1] + 0x1C, seat, 12);
    sit(1), bullets(1, -1), *(int *)(clients[1] + 4) = 1, my_view[0] = 5, my_view[1] = 70, turned[1] = -65, now += 1000, start_over();
    for (int i = 0; i < 2; i++) {
        memcpy(clients[1] + 0x1C, i ? behind : seat, 12), mind.look_until = 0;
        play(1, 17000);
        check(my_view[0] == 5 && my_view[1] == 70 && !did.moved && !did.fire && !did.reload, i ? "on his own sled: he touches neither mouse nor keys" : "in player one's seat: he touches neither mouse nor keys");
        turned[1] += 40; play(1, 1000);
        check(fabsf(turn_to(did.yaw - (70 + turned[1]))) < 0.1f && my_view[1] == 70, "the sled turns: he is turned with it and does not turn back");
        mind.look_until = now + 12000, play(1, 1000);
        check(strstr(plan.step, "look at the other player") && !did.moved, "a picture of player one is wanted: tools/pair.js hears that he looks");
        if (!i) check(my_view[1] == 70, "in the same seat player one is in no direction: he looks straight ahead");
        else check(fabsf(turn_to(did.yaw - direction(behind, seat))) < 0.3f, "from his own sled he turns to him");
        my_view[0] = 5, my_view[1] = 70;
    }
    mind.look_until = 0, *(int *)(clients[0] + 0x10) = 0, memcpy(clients[1] + 0x1C, seat, 12), play(1, 3000);
    check(my_view[1] == 70 && !did.moved, "the sled is taken away and both see the mine from one seat: still hands off");
    static const float below[] = { 5, 0, -1600 }; // on a rope or a wall right under player one: that is no seat, there he has keys to press
    memcpy(clients[1] + 0x1C, below, 12), play(1, 3000);
    check(did.moved && !strstr(plan.step, "hands off"), "tied right below player one: he goes on pressing his keys");
    mind.look_until = now + 12000, play(1, 5000);
    check(did.pitch < -80, "and when he has to look at player one he looks up");
    mind.look_until = 0, my_view[0] = 5, my_view[1] = 70, memcpy(clients[1] + 0x1C, seat, 12), start_over(), play(1, 1000);
    *(int *)(clients[1] + 4) = 0, play(1, 9000); // he waits for 5 seconds, then the square
    check(my_view[1] != 70 && did.moved, "free again: he does what he always does");

    // The boat at the end of the same mission.
    static const char *const bends[] = { "map sp_ny_harbor", "start *", "100 100 -1500 drive", "1500 0 -200 boat", "3000 -600 -200 boat", "4000 -1800 -200 boat", "4000 -3500 -200 boat",
                                         "4700 -4600 -200 boat", "6000 -5000 -200 boat 700", "8000 -5000 -200 boat 700", "10000 -5300 -200 boat", "100 50 0" };
    memset(objective, 0, sizeof objective), memset(clients[0] + 0x1C, 0, 12), memcpy(clients[1] + 0x1C, (float[]){ 0, 50, 0 }, 12);
    sit(0), driving = PLAY, turned[0] = 25, use_route(bends, ARRAYSIZE(bends));
    check(route.count == 10 && route.at[0].drive == ON_SLED && route.at[1].drive == IN_BOAT && !route.at[1].fast && route.at[6].fast == 700 && !route.at[6].ms && !route.at[9].drive, "the word boat in routes.txt, and how fast");
    play(0, 500);
    check(route.next == 9 && did.moved, "on foot: the points for the boat are left out too");
    my_view[0] = 5, my_view[1] = 70, sit_in_boat(0, (float[]){ 0, 200, -220 }, 0), sail(0, 500, 1, 0.15f);
    check(!strcmp(plan.step, "drive the boat along the route") && dive.next == 1 && last_command(0)->forward == 127, "in the boat: full throttle, along the points for the boat");
    check(last_command(0)->right > 0 && !last_command(0)->nose && !last_command(0)->turn && !last_command(0)->buttons, "the route is to his right: he steers to the right, without any other key");
    check(my_view[0] == 5 && my_view[1] == 70, "the view turns no boat: he leaves it alone");
    place(BOAT)[1] = -200, sail(0, 200, 1, 0.15f);
    check(last_command(0)->right < 0, "the route is to his left: he steers to the left");
    mind.look_until = now + 12000, sail(0, 1000, 1, 0.15f);
    check(strstr(plan.step, "look at the other") && last_command(0)->forward > 0, "a picture is taken: he drives on");
    mind.look_until = 0;
    static const float boats[][2] = { { 1, 0.1f }, { 0.7f, 0.3f }, { 3, 0.1f } }; // how well it turns, how late
    static const char *const names_of[] = { "a boat as we think it is", "a lazy one", "a quick one" };
    for (int k = 0; k < 3; k++) {
        float closest[9], fastest = 0;
        int slow = 0, slowest = 0, longest = 0;
        for (int i = 0; i < 9; i++) closest[i] = 1e9f;
        sit_in_boat(0, (float[]){ 0, 0, -220 }, 0);
        use_route(bends, ARRAYSIZE(bends));
        for (int i = 0, last = now, was = dive.next; i < 1200 && dive.next < 10; i++) {
            sail(0, 50, boats[k][0], boats[k][1]);
            for (int n = 1; n < 9; n++) closest[n] = min(closest[n], flat_distance(place(BOAT), route.at[n].at));
            slow = i > 60 && boat.speed < 528 ? slow + 50 : 0, slowest = max(slowest, slow);
            if (dive.next == 7) fastest = max(fastest, boat.speed);
            if (dive.next != was) was = dive.next, longest = max(longest, now - last), last = now;
        }
        float worst = 0;
        for (int n = 1; n < 9; n++) worst = max(worst, closest[n]);
        char what[128];
        sprintf_s(what, sizeof what, "%s: past every point, none further away than 120 units", names_of[k]), check(dive.next == 10 && worst < 120, what); // he cuts the corners, more with a quick boat
        check(strstr(logged, "the boat is on the last part of its route") != NULL, "the log says when only the last part is left");
        sprintf_s(what, sizeof what, "%s: never too slow for the mission", names_of[k]), check(!slowest && longest < 8000, what);
        sprintf_s(what, sizeof what, "%s: not faster than the route says", names_of[k]), check(fastest > 600 && fastest < 730, what);
    }
    sail(0, 100, 1, 0.15f), check(!strcmp(plan.step, "drive the boat straight on") && last_command(0)->forward == 127 && abs(last_command(0)->right) < 30, "no point and no objective: straight on");
    memcpy(objective, place(BOAT), 12), objective[0] += 1000, objective[1] -= 900, sail(0, 200, 1, 0.15f);
    check(!strcmp(plan.step, "drive the boat to the objective") && last_command(0)->right > 0, "then after the objective, the boat he has to follow");
    memset(objective, 0, sizeof objective);
    // The crash: for some seconds he is tied to a copy of the boat, then he drives on from another place.
    *(int *)(clients[0] + 0xAC) = 0, *(int *)(clients[0] + 4) = 1, bullets(0, 30), someone = (soldier){ .team = 1, .number = 50 };
    memcpy(someone.at, place(BOAT), 12), someone.at[0] += 300, memcpy(someone.eye, someone.at, 12), someone.eye[2] += 60;
    play(0, 1500);
    check(did.fire > 10 && !want.steers && !last_command(0)->turn, "in the crash he does not drive and shoots at the man on the other boat");
    *(int *)(clients[0] + 4) = 0, someone.team = 0, bullets(0, -1), sit_in_boat(0, (float[]){ 4020, -2600, -220 }, -90), sail(0, 100, 1, 0.15f);
    check(dive.next == 4 && last_command(0)->forward == 127, "after it: on with the closest part of the route");
    *(int *)(clients[0] + 0x1A4) = 1, play(0, 200), check(!want.steers && !want.rests, "another kind of vehicle: he does not drive it");
    *(int *)(clients[0] + 0x1A4) = 3, driving = OFF, play(0, 200), check(!last_command(0)->forward && !last_command(0)->right, "switched off: he does not drive");
    driving = SQUARE, play(0, 200), check(!want.steers && !strcmp(plan.step, "look around"), "the square: he does not drive");
    // Player two in his seat, one step behind player one: he looks for enemies and shoots, as ever.
    driving = PLAY, sit(1), turned[1] = -65, now += 1000, start_over(), *(int *)(clients[1] + 4) = 1, bullets(1, 30);
    memcpy(clients[1] + 0x1C, place(BOAT), 12), feet(1)[0] -= 20, feet(1)[1] -= 40, someone.team = 1;
    memcpy(someone.at, feet(1), 12), someone.at[1] -= 500, memcpy(someone.eye, someone.at, 12), someone.eye[2] += 60;
    play(1, 3000), check(did.fire > 50 && fabsf(turn_to(did.yaw + 90)) < 2 && !want.steers, "player two in his seat shoots at what he sees");
    // The knife: somebody he can touch. With a friend beside that one he shoots instead, the knife would take the friend.
    someone.at[1] = feet(1)[1] - 50, someone.eye[1] = someone.at[1], play(1, 1500);
    check(did.knife > 0, "an enemy he can touch gets the knife");
    someone_else = someone, someone_else.at[0] += 60, someone_else.team = 3, someone_else.number = 51; // beside him; 3: neither side, nobody to stab
    play(1, 1500), check(!did.knife && did.fire > 0, "not with a friend within reach: he shoots");
    someone.team = someone_else.team = 0, *(int *)(clients[1] + 4) = 0, *(int *)(clients[0] + 0xAC) = 0;

    // A ladder. Player two walked onto one without wanting to and hung there for two minutes.
    memcpy(clients[0] + 0x1C, (float[]){ -200, 150, 0 }, 12), rungs.floor = 0, rungs.ceiling = rungs.top = 1000;
    now += 1000, start_over(), hang(1, 16), ladder_for(1, 1200);
    check(!hangs(1) && feet(1)[2] == 0 && !rungs.jumped, "player one is down here: he climbs down again");
    ladder_for(1, 3000), check(feet(1)[0] < -60 && !rungs.on_again && strstr(plan.step, "the other player"), "steps away from it and goes on to player one");
    rungs.top = 180, memcpy(clients[0] + 0x1C, (float[]){ 50, 0, 180 }, 12), now += 1000, start_over(), hang(1, 16), my_view[0] = *(float *)(clients[1] + 0x10C) = 60, play(1, 50);
    check(!last_command(1)->forward, "he looks down, there forward would be down: he waits until he looks up");
    ladder_for(1, 4000), check(!hangs(1) && feet(1)[2] >= 180 && !rungs.jumped, "player one is up there: he climbs up");
    rungs.top = 1000, rungs.ceiling = 40, now += 1000, start_over(), hang(1, 16), ladder_for(1, 1000);
    check(hangs(1) && feet(1)[2] == 40 && !strcmp(plan.step, "climb the ladder"), "a ceiling: his head is at it");
    ladder_for(1, 2000), check(!hangs(1) && feet(1)[2] == 0, "he climbs down again");
    ladder_for(1, 10000), check(rungs.on_again < 6, "and does not climb it again and again");
    rungs.ceiling = 1000, memcpy(clients[0] + 0x1C, (float[]){ -200, 150, 0 }, 12), rungs.sticks = 1, now += 1000, start_over(), hang(1, 16), ladder_for(1, 3000);
    check(!hangs(1) && rungs.jumped == 1, "nothing below lets him stand: he lets go with a jump");
    rungs.sticks = 0, memcpy(clients[0] + 0x1C, (float[]){ 100, 0, 180 }, 12), rungs.top = 180, next_step = WAY_EDGE, now += 1000, start_over(), hang(1, 160), ladder_for(1, 1000);
    check(!hangs(1) && feet(1)[2] >= 180, "at its upper end, player one as high as he is and no floor below: he climbs up");
    next_step = WAY_FREE, rungs.top = 1000, driving = SQUARE, now += 1000, start_over(), hang(1, 16), ladder_for(1, 1500);
    check(!hangs(1) && feet(1)[2] == 0, "the square: off the ladder too");
    ladder_for(1, 1000), check(!strcmp(plan.step, "look around"), "and on with the square");
    driving = PLAY, now += 1000, start_over(), hang(1, 16), *(int *)(clients[1] + 4) = 1, play(1, 1000);
    check(!want.steers && !strstr(plan.step, "ladder"), "a script holds him there: that is none of his business");

    printf("test_pilot: %d passed, %d failed\n", passed, failed);
    return failed != 0;
}
