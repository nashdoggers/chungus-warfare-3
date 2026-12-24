// Missing soldiers. The game makes no soldier where a player could see him appear, and moves none by script then: with a free line from the
// player's eyes to the spot, whichever way he looks (docs/re/SPAWN-SIGHT.md). It asks for both players, and one who sees it is enough for "no".
// The missions were made for one player: where he sets something off he never sees the spot. With two the other one may, and then a script waits
// for ever for a man who is not there (OBSERVED in Persona Non Grata: the door that nobody kicks in).
// Here it is "no" only when both see it. Whoever set it off, one of them does not, so what comes with one player also comes with two.
// Campaign in co-op only. Both PCs do this in the same step, with the same answer.
#include "mod.h"

#define ENTITY 0x2A0        // from player one to player two: 116804, 11682C
#define VALUE 0x10          // of a setting

static const uint8_t *coop_active;       // 6446AC
static uint8_t **specialops;             // 252B618, pointer to the setting
static int more, saved_men, saved_moves;

static int (*sees_place)(char *player, char *spawner);                                  // 116460: 1 he could see it
static int (*may_move)(char *player, const float *to, uint32_t number, char *actor);    // 114060: 1 he sees neither end; 0 has told the script "0"
static uint8_t (*plays)(const char *player);                                            // 116280
static void (*add_int)(int value);                                                      // 25BEE0
static int quiet;

static int campaign(void) { return *coop_active && *specialops && !(*specialops)[VALUE]; }

// dospawn, player one's question. When the answer is "no" player two decides, and he isn't asked again.
static int one_sees_place(char *player, char *spawner)
{
    more = campaign() && plays(player + ENTITY);
    if (!sees_place(player, spawner)) return 0;
    if (!more) return 1;
    if (sees_place(player + ENTITY, spawner)) return 1;
    saved_men++;
    return 0;
}
static int two_sees_place(char *player, char *spawner) { return more ? 0 : sees_place(player, spawner); }

// The same for teleport. The game's function gives the script its "0" itself, which must happen once and only when it is "no" in the end.
static void answer(int value) { if (!quiet) add_int(value); }
static int one_lets_move(char *player, const float *to, uint32_t number, char *actor)
{
    more = campaign() && plays(player + ENTITY);
    if (!more) return may_move(player, to, number, actor);
    quiet = 1;
    int yes = may_move(player, to, number, actor);
    if (!yes) yes = may_move(player + ENTITY, to, number, actor), saved_moves += yes;
    quiet = 0;
    if (!yes) add_int(0);
    return yes;
}
static int two_lets_move(char *player, const float *to, uint32_t number, char *actor) { return more ? 1 : may_move(player, to, number, actor); }

static int hook(const char *name, void *at, void *mine, void **original)
{
    const HookResult r = hook_call_site(name, at, mine, original);
    if (r != HOOK_OK) log_printf("sight: %s: %s", name, hook_result_text(r));
    return r == HOOK_OK;
}

static void frame(void)
{
    static int told_men, told_moves;
    if (saved_men == told_men && saved_moves == told_moves) return;
    told_men = saved_men, told_moves = saved_moves;
    status_set("sight", "%d soldiers and %d moves that only player one could have seen", saved_men, saved_moves);
}

static void install(void)
{
    coop_active = game_data_at("coop_isActive", 0x269E2D, "44 0F B6 0D ?? ?? ?? ?? 48 8D 15");
    specialops = game_data_at("specialops", 0x263820, "48 8B 05 ?? ?? ?? ?? C7 86 D0 E5 FF FF 04 00 00 00 80 78 10 00");
    *(void **)&plays = game_at("sight: is this a player", 0x116280, "80 B9 B4 00 00 00 00 74 08 80 39 01 75 03 B0 01 C3");
    *(void **)&add_int = game_at("Scr_AddInt", 0x25BEE0, "40 53 48 83 EC 20 83 3D 5F E4 20 02 00 8B D9");
    void *a = game_at("sight: a soldier, player one", 0x11680B, "E8 50 FC FF FF 85 C0 0F 85 92 01 00 00 38 05");
    void *b = game_at("sight: a soldier, player two", 0x116833, "E8 28 FC FF FF 85 C0 0F 85 6A 01 00 00");
    void *c = game_at("sight: a move, player one", 0x113E3B, "E8 20 02 00 00 85 C0 74 82");
    void *d = game_at("sight: a move, player two", 0x113E6A, "E8 F1 01 00 00 85 C0 0F 84 4F FF FF FF E9 2D FE FF FF");
    void *e = game_at("sight: a move, the answer", 0x1140D7, "E8 04 7E 14 00 33 C0");
    // Until both of a pair are in, each only passes on ("more" is 0 without the first one).
    const int men = coop_active && specialops && plays && a && b && hook("soldier, player two", b, (void *)two_sees_place, (void **)&sees_place) &&
                    hook("soldier, player one", a, (void *)one_sees_place, (void **)&sees_place);
    const int moves = men && add_int && c && d && e && hook("answer of a move", e, (void *)answer, NULL) &&
                      hook("move, player two", d, (void *)two_lets_move, (void **)&may_move) && hook("move, player one", c, (void *)one_lets_move, (void **)&may_move);
    if (!men || !moves) log_printf("sight: %s, this game build looks different: soldiers can be missing where the two players are apart", men ? "half" : "off");
    status_set("sight", men && moves ? "ready" : men ? "soldiers only" : "off: this game build looks different");
}

const cw3_module mod_sight = {"sight", install, frame, NULL};
