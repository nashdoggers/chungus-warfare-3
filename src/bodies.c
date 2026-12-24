// Bodies for players. The soldiers of the campaign have a skeleton with 4 joints less than the one the player animations are
// made for (pelvis, torso_stabilizer, back_low, back_mid). The animations turn the spine as seen from torso_stabilizer; without it
// the spine hangs on the hips, which lie on their side, and the whole upper body leans over. The aiming bends the other three.
//
// So a script can ask for "cw3_<model>": it gets a copy of <model> with the 4 joints put in, built here in memory. The mesh,
// the materials and the rest pose stay the same, only the numbers of the joints change. The soldiers keep the original. Every body
// of the campaign has the same joints in the same places, so this works in every mission, and no other level file is needed.
// The game's own Spec Ops body is made the same way: our copy of body_delta_elite_assault_bb and mp_body_delta_elite_assault_bb
// have the same joints and the same mesh (compared number by number). 482 of the 580 player animations move torso_stabilizer; the
// aiming (1203C0, joint names at 4BF040) bends pelvis, back_low, back_mid and back_up. All 404 soldier bodies of the level files fit.
//
// maps/_cw3 uses the copies when the setting cw3_bodies is 1, which is set here. Both PCs have the same mod, so both agree.
#include "mod.h"

#include <math.h>
#include <stdlib.h>
#include <string.h>

#define PREFIX "cw3_"
#define JOINT 64      // the mesh names a joint by the place of its 64-byte matrix
#define MAX_JOINTS 192 // more than that together ends the game (2F426A)
#define MAX_LODS 4

typedef struct { float quat[4], trans[3], weight; } JointPose;
typedef struct { float middle[3], half[3], radius2; } JointBox;
typedef struct { int16_t v[4]; } PackedQuat;
typedef struct { float v[3]; } Offset;

typedef struct { // one piece of the mesh, 58h bytes
    uint8_t tile, flags;
    uint16_t verts, tris;
    uint8_t zone, pad;
    uint16_t base_tri, base_vert;
    float scale;
    void *tri_list;
    int16_t blended[4];     // how many vertices hang on 1, 2, 3 and 4 joints; they come in that order
    uint16_t *blend;        // per vertex: joint, then joint and weight for each further one
    void *vert_list;
    int rigid_count, pad2;
    struct Rigid *rigid;    // the other vertices, in groups that hang on one joint
    uint32_t joints[6];     // a bit for each joint it needs
} Surface;
typedef struct Rigid { uint16_t joint, verts, first_tri, tris; void *tree; } Rigid;
typedef struct { const char *name; Surface *surfaces; uint16_t count, pad; uint32_t joints[6]; int pad2; } Mesh;
typedef struct { float distance; uint16_t count, first; Mesh *mesh; uint32_t joints[6]; Surface *surfaces; uint8_t rest[8]; } Lod;
typedef struct { // asset type 4, 1A0h bytes
    const char *name;
    uint8_t joint_count, root_count, surface_count, pad;
    float scale;
    uint32_t no_scale[6];
    uint16_t *names;        // the game's numbers for the names
    uint8_t *parents;       // from here on per joint without the roots: how many places back the parent is
    PackedQuat *quats;
    Offset *offsets;
    uint8_t *hit_places;    // from here on per joint
    JointPose *rest_pose;
    void **materials;
    Lod lods[MAX_LODS];
    uint8_t loaded_lod, lod_count, hit_lod, flags;
    uint8_t *hit_surfaces;
    int hit_surface_count, contents;
    JointBox *boxes;
    float radius, bounds[6];
    int memory;
    void *more[4];
} Model;
_Static_assert(sizeof(Surface) == 0x58 && offsetof(Surface, blend) == 0x20 && offsetof(Surface, rigid) == 0x38 && offsetof(Surface, joints) == 0x40, "Surface layout");
_Static_assert(sizeof(Rigid) == 0x10 && sizeof(Mesh) == 0x30 && offsetof(Mesh, joints) == 0x14 && sizeof(Lod) == 0x38 && offsetof(Lod, surfaces) == 0x28, "Mesh layout");
_Static_assert(sizeof(Model) == 0x1A0 && offsetof(Model, names) == 0x28 && offsetof(Model, lods) == 0x60 && offsetof(Model, hit_surfaces) == 0x148 && offsetof(Model, boxes) == 0x158 && offsetof(Model, more) == 0x180, "Model layout");

enum { PELVIS, STABILIZER, BACK_LOW, BACK_MID, NEW_JOINTS };                 // the new ones
enum { MAINROOT = NEW_JOINTS, SPINE_LOWER, SPINE_UPPER, ALL_NAMES };         // and the ones they belong to
static const char *const joint_names[ALL_NAMES] = {"pelvis", "torso_stabilizer", "back_low", "back_mid", "j_mainroot", "j_spinelower", "j_spineupper"};

static uint32_t bit(int joint) { return 0x80000000u >> (joint & 31); }

static void move_bits(uint32_t *to, const uint32_t *from, int count, const uint8_t *place)
{
    uint32_t moved[6] = {0};
    for (int i = 0; i < count; i++)
        if (from[i >> 5] & bit(i)) moved[place[i] >> 5] |= bit(place[i]);
    memcpy(to, moved, sizeof(moved));
}

static int blend_length(const Surface *s) { return s->blended[0] + 3 * s->blended[1] + 5 * s->blended[2] + 7 * s->blended[3]; }

static size_t surfaces_size(const Surface *s, int count)
{
    size_t size = count * sizeof(*s);
    for (int i = 0; i < count; i++) size += ((blend_length(&s[i]) * sizeof(uint16_t) + 15) & ~(size_t)15) + s[i].rigid_count * sizeof(Rigid);
    return size;
}

// Copies a piece of memory to the end of the block.
static void *put(uint8_t **end, const void *data, size_t size)
{
    uint8_t *p = *end;
    if (data) memcpy(p, data, size);
    *end += (size + 15) & ~(size_t)15;
    return p;
}

static Surface *move_surfaces(uint8_t **end, const Surface *from, int count, int joints, const uint8_t *hang)
{
    Surface *to = put(end, from, count * sizeof(*from));
    for (int i = 0; i < count; i++) {
        Surface *s = &to[i];
        const int length = blend_length(s);
        if (length && s->blend) {
            uint16_t *b = s->blend = put(end, s->blend, length * sizeof(*b));
            for (int k = 0; k < 4; k++)
                for (int v = 0; v < s->blended[k]; v++) {
                    *b = (uint16_t)(hang[*b / JOINT] * JOINT), b++;
                    for (int j = 0; j < k; j++, b += 2) *b = (uint16_t)(hang[*b / JOINT] * JOINT);
                }
        }
        if (s->rigid_count) s->rigid = put(end, s->rigid, s->rigid_count * sizeof(Rigid));
        for (int r = 0; r < s->rigid_count; r++) s->rigid[r].joint = (uint16_t)(hang[s->rigid[r].joint / JOINT] * JOINT);
        move_bits(s->joints, s->joints, joints, hang);
    }
    return to;
}

static int16_t pack(float v) { return (int16_t)(v * 32767.0f); }

// A copy of the model with the 4 joints; one block of memory, free() it. NULL and a reason when the model does not fit.
void *bodies_convert(const void *model, const uint16_t ids[ALL_NAMES], const char **why)
{
    const Model *m = model;
    const int n = m->joint_count, roots = m->root_count, count = n + NEW_JOINTS;
    int at[ALL_NAMES];
    *why = "it is no soldier with the joints of the campaign";
    for (int k = 0; k < ALL_NAMES; k++) {
        at[k] = -1;
        if (!ids[k]) { *why = "the player animations are not loaded"; return NULL; }
        for (int i = 0; i < n; i++) if (m->names[i] == ids[k]) at[k] = i;
    }
    if (at[STABILIZER] >= 0) { *why = "it has the joints already"; return NULL; }
    if (at[PELVIS] >= 0 || at[BACK_LOW] >= 0 || at[BACK_MID] >= 0 || at[MAINROOT] < roots || at[SPINE_LOWER] < roots || at[SPINE_UPPER] < roots) return NULL;
    #define PARENT(i) ((i) - m->parents[(i) - roots])
    if (PARENT(at[SPINE_LOWER]) != at[MAINROOT] || PARENT(at[SPINE_UPPER]) != at[SPINE_LOWER] || !m->rest_pose || !m->hit_places || count > MAX_JOINTS) return NULL;
    if (m->hit_surface_count) { *why = "it has a hit mesh of its own"; return NULL; } // (no campaign body has)

    // The new order. place: where an old joint goes. hang: what the mesh and the children of an old joint hang on from now on.
    uint8_t place[256] = {0}, hang[256] = {0}, extra[NEW_JOINTS] = {0};
    int next = 0;
    for (int i = 0; i < n; i++) {
        if (i == at[SPINE_LOWER]) extra[STABILIZER] = (uint8_t)next++;
        hang[i] = place[i] = (uint8_t)next++;
        if (i == at[MAINROOT]) hang[i] = extra[PELVIS] = (uint8_t)next++;
        if (i == at[SPINE_LOWER]) hang[i] = extra[BACK_LOW] = (uint8_t)next++;
        if (i == at[SPINE_UPPER]) hang[i] = extra[BACK_MID] = (uint8_t)next++;
    }

    size_t size = sizeof(Model) + count * (sizeof(uint16_t) + 1 + sizeof(PackedQuat) + sizeof(Offset) + 1 + sizeof(JointPose) + sizeof(JointBox)) + 16 * 16;
    for (int l = 0; l < m->lod_count && l < MAX_LODS; l++) {
        const Lod *lod = &m->lods[l];
        if (lod->mesh) size += sizeof(Mesh) + surfaces_size(lod->mesh->surfaces, lod->mesh->count) + 16 * (2 + 2 * (size_t)lod->mesh->count);
        if (lod->surfaces && (!lod->mesh || lod->surfaces != lod->mesh->surfaces)) size += surfaces_size(lod->surfaces, lod->count) + 16 * (1 + 2 * (size_t)lod->count);
    }
    uint8_t *block = calloc(1, size), *end = block;
    if (!block) { *why = "no memory"; return NULL; }
    Model *c = put(&end, m, sizeof(*m));
    c->joint_count = (uint8_t)count;
    c->names = put(&end, NULL, count * sizeof(*c->names));
    c->parents = put(&end, NULL, count);
    c->quats = put(&end, NULL, count * sizeof(*c->quats));
    c->offsets = put(&end, NULL, count * sizeof(*c->offsets));
    c->hit_places = put(&end, NULL, count);
    c->rest_pose = put(&end, NULL, count * sizeof(*c->rest_pose));
    if (m->boxes) c->boxes = put(&end, NULL, count * sizeof(*c->boxes));

    for (int i = 0; i < n; i++) {
        const int p = place[i];
        c->names[p] = m->names[i];
        c->hit_places[p] = m->hit_places[i];
        c->rest_pose[p] = m->rest_pose[i];
        if (m->boxes) c->boxes[hang[i]] = m->boxes[i]; // the box goes where the mesh goes
        if (i < roots) continue;
        c->quats[p - roots] = m->quats[i - roots];
        c->offsets[p - roots] = m->offsets[i - roots];
        c->parents[p - roots] = (uint8_t)(p - (i == at[SPINE_LOWER] ? extra[STABILIZER] : hang[PARENT(i)]));
    }
    static const uint8_t from[NEW_JOINTS] = {MAINROOT, MAINROOT, SPINE_LOWER, SPINE_UPPER}; // same place in the rest pose, no turn of its own
    for (int k = 0; k < NEW_JOINTS; k++) {
        const int p = extra[k], old = at[from[k]];
        c->names[p] = ids[k];
        c->hit_places[p] = m->hit_places[old];
        c->rest_pose[p] = m->rest_pose[old];
        c->quats[p - roots] = (PackedQuat){{0, 0, 0, 32767}};
        c->parents[p - roots] = (uint8_t)(p - (k == STABILIZER ? extra[PELVIS] : place[old]));
    }
    // Only torso_stabilizer turns: back upright, whatever the hips do. The spine is seen from there.
    const JointPose *hips = &m->rest_pose[at[MAINROOT]], *spine = &m->rest_pose[at[SPINE_LOWER]];
    JointPose *upright = &c->rest_pose[extra[STABILIZER]];
    const int s = extra[STABILIZER] - roots, l = place[at[SPINE_LOWER]] - roots;
    for (int i = 0; i < 4; i++) {
        c->quats[s].v[i] = pack(i < 3 ? -hips->quat[i] : hips->quat[i]);
        c->quats[l].v[i] = pack(spine->quat[i]);
        upright->quat[i] = i == 3 ? 1.0f : 0.0f;
    }
    for (int i = 0; i < 3; i++) c->offsets[l].v[i] = spine->trans[i] - hips->trans[i];

    move_bits(c->no_scale, m->no_scale, n, hang);
    for (int k = 0; k < m->lod_count && k < MAX_LODS; k++) {
        const Lod *old = &m->lods[k];
        Lod *lod = &c->lods[k];
        if (old->mesh) {
            lod->mesh = put(&end, old->mesh, sizeof(Mesh));
            lod->mesh->surfaces = move_surfaces(&end, old->mesh->surfaces, old->mesh->count, n, hang);
            move_bits(lod->mesh->joints, old->mesh->joints, n, hang);
        }
        if (old->surfaces) lod->surfaces = old->mesh && old->surfaces == old->mesh->surfaces ? lod->mesh->surfaces : move_surfaces(&end, old->surfaces, old->count, n, hang);
        move_bits(lod->joints, old->joints, n, hang);
    }
    c->memory += (int)(end - block);
    *why = (size_t)(end - block) <= size ? NULL : "MORE MEMORY USED THAN ASKED FOR";
    return block;
}

// ---- in the game --------------------------------------------------------------------------------

typedef struct { char name[64]; Model before, *copy; uint16_t names[256]; } Body;
static Body bodies[64];
static int body_count;
static SRWLOCK lock = SRWLOCK_INIT;
static void *(*find_model)(const char *name); // the only way from a name to a model
static int (*find_text)(const char *text);    // the game's number for a text, 0 = nobody uses it

// The same model again: the copy from before. Another mission has other models at other addresses, then a new one is made. The old
// copy stays in memory (about 150 KB): something may still be drawing it.
static void *player_body(const char *name, const Model *m)
{
    Body *b = NULL;
    for (int i = 0; i < body_count && !b; i++) if (!_stricmp(bodies[i].name, name)) b = &bodies[i];
    if (b && !memcmp(&b->before, m, sizeof(*m)) && !memcmp(b->names, m->names, m->joint_count * sizeof(*m->names))) return b->copy ? b->copy : (void *)m;
    if (!b && body_count == ARRAYSIZE(bodies)) { log_printf("bodies: too many, %s stays as it is", name); return (void *)m; }
    if (!b) b = &bodies[body_count++];

    uint16_t ids[ALL_NAMES];
    const char *why;
    for (int k = 0; k < ALL_NAMES; k++) ids[k] = (uint16_t)find_text(joint_names[k]);
    strcpy_s(b->name, sizeof(b->name), name);
    b->before = *m;
    memcpy(b->names, m->names, m->joint_count * sizeof(*m->names));
    b->copy = bodies_convert(m, ids, &why);
    if (why) log_printf("bodies: %s stays as it is: %s", name, why);
    else log_printf("bodies: %s has %d joints now, %d before", name, b->copy->joint_count, m->joint_count);
    status_set("bodies", "%s%s%s", name, why ? " stays as it is: " : " fits the player animations", why ? why : "");
    return b->copy ? b->copy : (void *)m;
}

static void *my_find_model(const char *name)
{
    if (!name || _strnicmp(name, PREFIX, sizeof(PREFIX) - 1)) return find_model(name);
    name += sizeof(PREFIX) - 1;
    const Model *m = find_model(name); // (a stand-in when there is no such model; it has no spine and stays as it is)
    if (!m || !m->names || strlen(name) >= sizeof(bodies[0].name)) return (void *)m;
    AcquireSRWLockExclusive(&lock);
    void *body = player_body(name, m);
    ReleaseSRWLockExclusive(&lock);
    return body;
}

// The game writes the partner's name over him also when a script has hidden him: 3B5E0 asks only whether he is there. A hidden one has
// no name here. hide() sets the bits 10h and 20h of his flags, one for each player who looks (15A769, 15A7C3); CG_AddPlayers hands the same
// bits to the drawing (54E84, 54EC5). Only drawing: nothing in the mission depends on it.
#define THING_SIZE 0x1A8 // 54F6C
static void (*draw_names)(int local);
static int (*player_number)(int local);
static const uint8_t *flags_of_player; // 54EAE8: of the first of the two, as this PC draws them

static void my_draw_names(int local)
{
    const int me = player_number(local) != 0;
    if (!(*(const uint32_t *)(flags_of_player + !me * THING_SIZE) & 0x10u << me)) draw_names(local);
}

static void install_names(void)
{
    const uint8_t *things = game_data_at("bodies: players in the picture", 0x3B714, "48 8D 2D 05 33 51 00");
    *(void **)&player_number = game_at("bodies: number of this player", 0x49430, "80 3D 75 B2 5F 00 00 44 8B C1 75 03 8B C1 C3");
    void *target = game_at("bodies: names over players", 0x3B5E0, "41 56 48 81 EC 00 01 00 00 44 8B F1 E8");
    flags_of_player = things ? things - 0x20 + 0xE8 : NULL; // (that instruction points 20h into the first one)
    const HookResult r = things && player_number && target ? hook_install("bodies: names over players", target, (void *)my_draw_names, (void **)&draw_names) : HOOK_E_ADDRESS;
    if (r != HOOK_OK) log_printf("bodies: a hidden partner keeps his name: %s", hook_result_text(r));
}

static void install(void)
{
    install_names();
    *(void **)&find_text = game_at("bodies: number of a text", 0x255AB0, "40 56 57 B8 28 20 00 00 E8 03 F9 10 00 48 2B E0 48 8B F1");
    void *target = game_at("bodies: model by name", 0x304110, "41 B8 01 00 00 00 48 8B D1 41 8D 48 03 E9 FE 18 DA FF");
    const HookResult r = find_text && target ? hook_install("bodies: model by name", target, (void *)my_find_model, (void **)&find_model) : HOOK_E_ADDRESS;
    if (r != HOOK_OK) { log_printf("bodies: off, the players get the bodies of the soldiers: %s", hook_result_text(r)); status_set("bodies", "off"); return; }
    dvar_set("cw3_bodies", "1"); // maps/_cw3 asks for it
    status_set("bodies", "ready");
}

const cw3_module mod_bodies = {"bodies", install, NULL, NULL};
