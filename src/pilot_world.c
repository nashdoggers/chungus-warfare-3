// The test player's eyes and map: path nodes, objectives, soldiers, sight lines and free ways, all read from the running mission.
// Where each address comes from: docs/TESTING.md. Nothing in here writes to the game.
#include "pilot.h"

#include <float.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

enum { MAX_NODES = 0x2000, NODE_SIZE = 0xA8, ACTORS = 32, ACTOR_SIZE = 0x1568, ENTITY_SIZE = 0x2A0, NOBODY = 0x7FF };
enum { NODE_NEGOTIATION_BEGIN = 0x10, SOLID_FOR_SIGHT = 0x801803, SOLID_FOR_PLAYERS = 0x810011 };
enum { OBJECTIVES = 32, FIRST_OBJECTIVE_TEXT = 0x11, OBJECTIVE_ACTIVE = 1, OBJECTIVE_CURRENT = 4 };

typedef struct { float distance; uint16_t node; uint8_t rest[6]; } node_link; // 12 bytes, 172330
typedef struct { float middle[3], half[3]; } bounds;                         // 3E9B20: {0,0,35} {15,15,35}

static const uint32_t *node_count;
static char *const *nodes;
static char *const *actors;
static char *entities;
static void (*get_text)(int index, char *out, int size);                                                          // SV_GetConfigstring
static void (*sight_trace)(int *hit, const float *from, const float *to, int skip, int skip_too, int solid);
static void (*body_trace)(float *result, const float *from, const float *to, const bounds *body, int skip, int solid);

static int avoid_until[MAX_NODES];

static const char *node_at(int i) { return *nodes + (size_t)i * NODE_SIZE; }
static const float *node_place(int i) { return (const float *)(node_at(i) + 0x14); }
static int node_links(int i) { return *(const int16_t *)(node_at(i) + 0x6C); } // only the open ones; a closed door's are behind them

int world_nodes(void) { return *nodes && *node_count <= MAX_NODES ? (int)*node_count : 0; }
void world_new_level(void) { memset(avoid_until, 0, sizeof avoid_until); }
void world_avoid(int node, int until) { if (node >= 0 && node < MAX_NODES) avoid_until[node] = until; }
int world_entity_type(int number) { return number > 0 && number < NOBODY ? *(uint8_t *)(entities + number * ENTITY_SIZE) : 0; }

// ---- who is there

int world_soldiers(soldier *out, int max)
{
    int n = 0;
    if (!*actors) return 0;
    for (int i = 0; i < ACTORS && n < max; i++) {
        const char *a = *actors + i * ACTOR_SIZE;
        if (!a[0x1500]) continue; // the same questions as the game's getaiarray, 1581F0 and EA840
        const char *entity = *(char *const *)a, *sentient = *(char *const *)(a + 8);
        if (!entity || !sentient || !*(const int *)(a + 0xEBC) || a[0x166] || *(const int *)(a + 0x10) == 1 || *(const int *)(entity + 0x16C) <= 0) continue;
        soldier *s = &out[n++];
        memcpy(s->at, entity + 0xEC, sizeof s->at);
        // The game keeps his eye's place here and works it out anew only when it asks (1158E0). Asking would write, so take what is there.
        memcpy(s->eye, a + 0x1B8, sizeof s->eye);
        if (flat_distance(s->eye, s->at) > 60 || s->eye[2] < s->at[2] || s->eye[2] > s->at[2] + 90) memcpy(s->eye, s->at, sizeof s->eye), s->eye[2] += 50;
        s->team = *(const int *)(sentient + 8);
        s->number = (int)((entity - entities) / ENTITY_SIZE);
    }
    return n;
}

// "\key\value\key\value"
static const char *text_value(const char *text, const char *key, char *out, size_t size)
{
    const size_t n = strlen(key);
    *out = 0;
    for (const char *p = text; *p == '\\';) {
        const char *name = ++p, *end = strchr(name, '\\');
        if (!end) break;
        const char *value = end + 1, *stop = strchr(value, '\\');
        if ((size_t)(end - name) == n && !strncmp(name, key, n)) { strncpy_s(out, size, value, min(size - 1, stop ? (size_t)(stop - value) : strlen(value))); break; }
        if (!stop) break;
        p = stop;
    }
    return out;
}

int world_objective(float *at)
{
    int best = -1, best_state = 0;
    for (int i = 0; i < OBJECTIVES; i++) {
        char text[1024], word[64];
        get_text(FIRST_OBJECTIVE_TEXT + i, text, sizeof text);
        const int state = atoi(text_value(text, "state", word, sizeof word));
        if ((state != OBJECTIVE_ACTIVE && state != OBJECTIVE_CURRENT) || state <= best_state) continue;
        float place[3] = { 0 };
        const int on = atoi(text_value(text, "entNumPlusOne0", word, sizeof word)) - 1; // it moves with somebody: "follow him"
        if (on >= 0 && on < NOBODY) {
            float off[3] = { 0 };
            (void)sscanf_s(text_value(text, "entOffset0", word, sizeof word), "%f %f %f", &off[0], &off[1], &off[2]);
            for (int k = 0; k < 3; k++) place[k] = ((const float *)(entities + on * ENTITY_SIZE + 0xEC))[k] + (k < 2 ? off[k] : 0);
        } else if (sscanf_s(text_value(text, "org0", word, sizeof word), "%f %f %f", &place[0], &place[1], &place[2]) != 3) continue;
        if (!place[0] && !place[1] && !place[2]) continue;
        memcpy(at, place, sizeof place), best = i, best_state = state;
    }
    return best;
}

// ---- lines and bodies through the world

int world_sees(const float *from, const float *to, int skip)
{
    int hit = 0;
    sight_trace(&hit, from, to, skip, NOBODY, SOLID_FOR_SIGHT);
    return !hit;
}

// How far a box gets from a to b: 1 = all the way. low, high: its height above the ground.
static float slide(const float *a, const float *b, float low, float high, float half)
{
    float result[64] = { 0 }; // the game's result is smaller; the first number is the part of the way
    const bounds body = { { 0, 0, (low + high) / 2 }, { half, half, (high - low) / 2 } };
    body_trace(result, a, b, &body, NOBODY, SOLID_FOR_PLAYERS);
    return result[0];
}

static int has_floor(const float *at, float above, float below)
{
    const float from[3] = { at[0], at[1], at[2] + above }, to[3] = { at[0], at[1], at[2] - below };
    return slide(from, to, 0, 16, 8) < 1.f;
}

int world_walkable(const float *from, const float *to)
{
    if (fabsf(to[2] - from[2]) > 40 + flat_distance(from, to) * 0.7f || slide(from, to, 18, 68, 14) < 1.f) return 0;
    const int steps = (int)(flat_distance(from, to) / 48);
    for (int i = 1; i <= steps; i++) {
        const float part = (float)i / (float)(steps + 1), at[3] = { from[0] + (to[0] - from[0]) * part, from[1] + (to[1] - from[1]) * part, from[2] + (to[2] - from[2]) * part };
        if (!has_floor(at, 18, 60)) return 0;
    }
    return 1;
}

way_ahead world_ahead(const float *pos, float yaw, float target_z)
{
    const float to[3] = { pos[0] + cosf(yaw / DEGREES) * 44, pos[1] + sinf(yaw / DEGREES) * 44, pos[2] };
    way_ahead way = WAY_FREE;
    if (slide(pos, to, 18, 68, 14) < 1.f) {
        if (slide(pos, to, 40, 70, 14) < 1.f) return WAY_BLOCKED;
        way = WAY_JUMP;
    }
    if (target_z > pos[2] - 80 && !has_floor(to, way == WAY_JUMP ? 40.f : 18.f, 120)) return WAY_EDGE;
    return way;
}

way_ahead world_free_way(const float *pos, float yaw, float target_z, float *side, float *free_yaw)
{
    static const float turns[] = { 0, 22, 45, 67, 90, 115 };
    if (!*side) *side = 1;
    for (int i = 0; i < ARRAYSIZE(turns); i++)
        for (int k = 0; k < (i ? 2 : 1); k++) { // the side that worked last comes first, so he does not swing to and fro
            const float try_yaw = yaw + turns[i] * (k ? -*side : *side);
            const way_ahead way = world_ahead(pos, try_yaw, target_z);
            if (way != WAY_FREE && way != WAY_JUMP) continue;
            if (k) *side = -*side;
            *free_yaw = try_yaw;
            return way;
        }
    *free_yaw = yaw;
    return WAY_BLOCKED;
}

// ---- the way along the path nodes (A*)

static struct { float cost[MAX_NODES], guess[MAX_NODES]; int from[MAX_NODES], place[MAX_NODES], heap[MAX_NODES + 1], used; } search; // place: 0 unseen, -1 done

static void heap_put(int node, int i)
{
    for (; i > 1 && search.guess[search.heap[i / 2]] > search.guess[node]; i /= 2) search.place[search.heap[i] = search.heap[i / 2]] = i;
    search.place[search.heap[i] = node] = i;
}

static int heap_take(void)
{
    const int best = search.heap[1], last = search.heap[search.used--];
    int i = 1;
    for (int child; (child = i * 2) <= search.used; i = child) {
        if (child < search.used && search.guess[search.heap[child + 1]] < search.guess[search.heap[child]]) child++;
        if (search.guess[search.heap[child]] >= search.guess[last]) break;
        search.place[search.heap[i] = search.heap[child]] = i;
    }
    if (search.used) search.place[search.heap[i] = last] = i;
    search.place[best] = -1;
    return best;
}

static float distance(const float *a, const float *b) { return hypotf(flat_distance(a, b), b[2] - a[2]); }

// The closest node he can walk to in a straight line, else the closest one.
static int closest_node(const float *at, int time, int check_walk)
{
    enum { TRIES = 10 };
    int best[TRIES], n = 0;
    float far_off[TRIES];
    for (int i = 0, count = world_nodes(); i < count; i++) {
        const float *p = node_place(i), d = flat_distance(at, p) + 3 * fabsf(p[2] - at[2]);
        if (!node_links(i) || avoid_until[i] > time || (n == TRIES && d >= far_off[n - 1])) continue;
        int k = n < TRIES ? n++ : n - 1;
        for (; k > 0 && far_off[k - 1] > d; k--) far_off[k] = far_off[k - 1], best[k] = best[k - 1];
        far_off[k] = d, best[k] = i;
    }
    for (int k = 0; check_walk && k < n; k++) if (far_off[k] < 600 && world_walkable(at, node_place(best[k]))) return best[k];
    return n ? best[0] : -1;
}

int world_path(const float *from, const float *to, int time, path_point *out, int max)
{
    const int count = world_nodes(), first = count ? closest_node(from, time, 1) : -1, goal = count ? closest_node(to, time, 0) : -1;
    if (first < 0 || goal < 0) return 0;
    memset(search.place, 0, count * sizeof *search.place);
    search.used = 0;
    search.cost[first] = 0, search.guess[first] = distance(node_place(first), node_place(goal)), search.from[first] = -1;
    heap_put(first, ++search.used);
    int closest = first;
    float left = search.guess[first];
    while (search.used) {
        const int at = heap_take();
        const float here = distance(node_place(at), node_place(goal));
        if (here < left) left = here, closest = at;
        if (at == goal) break;
        const node_link *link = *(const node_link *const *)(node_at(at) + 0x40);
        for (int k = 0, links = node_links(at); k < links; k++) {
            const int next = link[k].node;
            if (next >= count || search.place[next] < 0) continue;
            const int jump = *(const int *)node_at(at) == NODE_NEGOTIATION_BEGIN && *(const int *)node_at(next) == NODE_NEGOTIATION_BEGIN + 1;
            const float cost = search.cost[at] + distance(node_place(at), node_place(next)) + (jump ? 200.f : 0.f) + (avoid_until[next] > time ? 3000.f : 0.f);
            if (search.place[next] > 0 && cost >= search.cost[next]) continue;
            search.cost[next] = cost, search.from[next] = at;
            search.guess[next] = cost + distance(node_place(next), node_place(goal));
            heap_put(next, search.place[next] > 0 ? search.place[next] : ++search.used);
        }
    }
    // The parts of a mission are often not joined. Then as close as it gets.
    int n = 0;
    for (int i = closest; i >= 0; i = search.from[i]) n++;
    for (int i = closest, k = n - 1; i >= 0; i = search.from[i], k--) {
        if (k >= max) continue;
        memcpy(out[k].at, node_place(i), sizeof out[k].at);
        out[k].node = i;
        out[k].jump = search.from[i] >= 0 && *(const int *)node_at(i) == NODE_NEGOTIATION_BEGIN + 1 && *(const int *)node_at(search.from[i]) == NODE_NEGOTIATION_BEGIN;
    }
    return min(n, max);
}

int world_install(void)
{
    node_count = game_data_at("number of path nodes", 0x17497D, "39 1D 81 28 04 01");
    nodes = game_data_at("path nodes", 0x1722FD, "4C 03 15 3C A8 DD 00 49 0F BF 42 6C 45 0F B7 42 38");
    actors = game_data_at("actors", 0xEA840, "4C 8B 1D 19 64 05 01");
    entities = game_data_at("first entity", 0x11F860, "48 8D 05 89 84 E3 00");
    *(void **)&get_text = game_at("SV_GetConfigstring", 0x26ACD0, "48 89 5C 24 08 57 48 83 EC 20 48 63 C1");
    *(void **)&sight_trace = game_at("sight line", 0x138AF0, "48 83 EC 48 8B 44 24 78 89 44 24 30 8B 44 24 70");
    *(void **)&body_trace = game_at("body trace", 0x138B20, "48 89 5C 24 08 48 89 6C 24 10 48 89 74 24 18 57 48 83 EC 60");
    return node_count && nodes && actors && entities && get_text && sight_trace && body_trace;
}
