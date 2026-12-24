// Tests src/sight.c without the game: the two commands that ask whether a player sees a spot, played as the game's code does it (docs/re/SPAWN-SIGHT.md).
#include <stdarg.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>
#include "../sight.c"

static struct { int sees; } eyes[2];
static char entities[2 * ENTITY], spawner[ENTITY], actor[ENTITY];
static uint8_t coop, setting[0x20], *setting_at = setting;
static int told[4], told_count, asked[2], broken, hooks, passed, failed;
static char state[200];
static struct { void *mine; } site[5];   // soldier one, two; move one, two; the answer

static void check(int ok, const char *what) { if (ok) passed++; else failed++, printf("FAILED: %s\n", what); }

// ---- the game's own functions
static int which(const char *player) { return player == entities ? 0 : 1; }
static int game_sees(char *player, char *s) { asked[which(player)]++; return s == spawner && eyes[which(player)].sees; }
static void game_add_int(int v) { told[told_count++ & 3] = v; }
static int game_may_move(char *player, const float *to, uint32_t number, char *a)
{
    asked[which(player)]++;
    if (!to || number != 77 || a != actor) return 0;
    if (!eyes[which(player)].sees) return 1;
    ((void (*)(int))(site[4].mine ? site[4].mine : (void *)game_add_int))(0);
    return 0;
}
static uint8_t game_plays(const char *player) { return player[0xB4] && player[0] == 1; }

// ---- the mod's side
void *game_at(const char *name, uint32_t rva, const char *bytes)
{
    (void)name, (void)bytes;
    if ((int)rva == broken) return NULL;
    switch (rva) {
    case 0x116280: return (void *)game_plays;
    case 0x25BEE0: return (void *)game_add_int;
    case 0x11680B: return &site[0];
    case 0x116833: return &site[1];
    case 0x113E3B: return &site[2];
    case 0x113E6A: return &site[3];
    case 0x1140D7: return &site[4];
    }
    return NULL;
}
void *game_data_at(const char *name, uint32_t rva, const char *bytes)
{
    (void)name, (void)bytes;
    return (int)rva == broken ? NULL : rva == 0x269E2D ? (void *)&coop : (void *)&setting_at;
}
HookResult hook_call_site(const char *name, void *at, void *mine, void **original)
{
    (void)name;
    const int i = (int)(((char *)at - (char *)site) / sizeof site[0]);
    site[i].mine = mine, hooks++;
    if (original) *original = i < 2 ? (void *)game_sees : (void *)game_may_move;
    return HOOK_OK;
}
const char *hook_result_text(HookResult r) { (void)r; return "no"; }
void log_printf(const char *f, ...) { (void)f; }
void status_set(const char *key, const char *f, ...) { (void)key; va_list v; va_start(v, f), vsprintf_s(state, sizeof state, f, v), va_end(v); }

// dospawn (1167C0): 1 the man comes
static int spawn(void)
{
    typedef int (*ask)(char *, char *);
    memset(asked, 0, sizeof asked);
    if ((site[0].mine ? (ask)site[0].mine : game_sees)(entities, spawner)) return 0;
    if (entities[ENTITY + 0xB4] && entities[ENTITY] == 1 && (site[1].mine ? (ask)site[1].mine : game_sees)(entities + ENTITY, spawner)) return 0;
    return 1;
}
// teleport (113E2D to 113DC1): what the script gets; -1: not one answer
static int move(void)
{
    typedef int (*ask)(char *, const float *, uint32_t, char *);
    const float to[3] = { 1, 2, 3 };
    told_count = 0, memset(asked, 0, sizeof asked);
    if ((site[2].mine ? (ask)site[2].mine : game_may_move)(entities, to, 77, actor) &&
        (!game_plays(entities + ENTITY) || (site[3].mine ? (ask)site[3].mine : game_may_move)(entities + ENTITY, to, 77, actor))) game_add_int(1);
    return told_count == 1 ? told[0] : -1;
}
static void look(int one, int two) { eyes[0].sees = one, eyes[1].sees = two; }
static void again(int without) { memset(site, 0, sizeof site), hooks = 0, broken = without, install(); }

int main(void)
{
    entities[0] = entities[ENTITY] = 1, entities[0xB4] = entities[ENTITY + 0xB4] = 1, coop = 1;

    look(0, 1), check(!spawn() && move() == 0, "the game alone: player two sees it, nobody comes");
    look(1, 0), check(!spawn() && move() == 0, "the game alone: player one sees it, nobody comes");

    again(0);
    check(hooks == 5 && !strcmp(state, "ready"), "all five places are taken");
    look(0, 0), check(spawn() && move() == 1, "nobody sees it: he comes");
    look(0, 1), check(spawn() && move() == 1, "only player two sees it: he comes");
    look(1, 0), check(spawn() && move() == 1, "only player one sees it: he comes");
    look(1, 1), check(!spawn() && move() == 0, "both see it: he does not");
    frame(), check(!strncmp(state, "1 soldiers and 1 moves", 22), "counted: what the game alone would have refused because of player one");

    entities[ENTITY + 0xB4] = 0;
    look(1, 0), check(!spawn() && move() == 0, "no player two: as the game does it");
    look(0, 1), check(spawn() && move() == 1, "no player two: nobody asks him");
    entities[ENTITY + 0xB4] = 1;

    for (int k = 0; k < 2; k++) {
        coop = (uint8_t)k, setting[VALUE] = (uint8_t)k; // alone, then Spec Ops
        look(0, 1), check(!spawn() && move() == 0, k ? "Spec Ops, player two sees it: as the game does it" : "not in co-op, the second one sees it: as the game does it");
        look(1, 0), check(!spawn() && move() == 0, k ? "Spec Ops, player one sees it: as the game does it" : "not in co-op, the first one sees it: as the game does it");
        look(0, 0), check(spawn() && move() == 1, k ? "Spec Ops, nobody sees it" : "not in co-op, nobody sees it");
    }
    coop = 1, setting[VALUE] = 0;

    again(0x116833), look(0, 1), check(!hooks && !spawn() && move() == 0 && !strncmp(state, "off", 3), "another build of the game: nothing is changed");
    again(0x269E2D), check(!hooks, "no co-op flag: nothing is changed");
    again(0x1140D7), look(0, 1), check(hooks == 2 && spawn() && move() == 0 && !strcmp(state, "soldiers only"), "the place for the answer is another one: only soldiers");

    printf("test_sight: %d passed, %d failed\n", passed, failed);
    return failed != 0;
}
