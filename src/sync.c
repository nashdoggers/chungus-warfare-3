// Keeps both copies identical and watches that they are. In co-op both PCs run the whole mission and only the players' inputs
// travel, so one difference makes two games of it, and the game itself never says so. See docs/re/LOCKSTEP.md.
//
// What two PCs could do differently is taken away:
// - The processor: the program calculates sin, cos, pow and others in another way on processors with FMA. Switched off on both.
// - Rounding: a driver or overlay in this process could change how numbers are rounded. Put right before every step.
// - Settings: at each level start both take the settings the host had when the two met. During a level a setting that the mission
//   depends on can only change inside a step, which both PCs run. A change from a menu or the console on one PC is put back.
// - Difficulty: the host's, for both players, for the whole mission. The pause menu would change it on one PC only.
// - Screen shape: scripts are told "wide screen" on both.
//
// - The host's check number is in every step's bundle ("frame"). The game reads and drops it; the joiner compares it here.
// - Twice a second the joiner sends his last steps to the host (check number, random seed, both players), who compares
//   them with his own and answers with what differs. That also finds what the check number does not cover.
// - Steps that come late are logged as a stall, with the reason, and with what this PC knows of it: did our window go behind or come to
//   the front, how the game shows its picture, how long the partner was silent. After a second a line on the screen says that we wait
//   for the other PC. All that is this PC's own: nothing of it is compared or sent. A pause that nobody ends is ended here.
// - When the games really differ, both players are told. F9 (or cw3_restart in the console) on either PC takes both back to the
//   last checkpoint from before the difference, or to the start of the mission when there is none. When only the check number
//   jumps now and then and all else stays equal, only the log, the files and the status say so: see "when do the players hear of it".
//
// status: sync = ok | first-diff at frame N (what)      N = level time / 50, the same on both PCs
//                   | first-diff at frame N (check number), nothing else differs      the players are not told
//         sync_jumps = how often the check number alone jumped in this level, and by how much the last time
//         sync_start = same | different      sync_frames = steps run      stalls, stall_ms = late steps so far
//         settings = what was done to make them equal      sync_repair = what became of a restart after a difference
// Files:  cw3coop/sync-objects.csv    every player, AI character and vehicle at the first difference, for a diff of both PCs
//         cw3coop/sync-changes.csv    the last objects made and removed, sounds waited for and texts of the players, up to the first
//                                     difference: tools/pair.js puts both PCs' files side by side
//         cw3coop/sync-settings.csv   the last settings that scripts read and wrote, with what each adds to the check number:
//                                     node tools/settings-diff.js <host's> <joiner's> names those that only one PC has
//         cw3coop/sync-steps.csv      one line per step; sync_log = 1, on by itself with dev = 1
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <xmmintrin.h>

#include "mod.h"
#include "sync.h"

#pragma comment(lib, "user32.lib")

#ifdef CW3_NO_LAN // built without lan.c
int lan_send_side(const void *data, int size) { (void)data, (void)size; return 0; }
#endif
int no_lan_silence(int *longest) { if (longest) *longest = -1; return -1; }
#ifdef CW3_NO_LAN
#define lan_silence no_lan_silence
#else // for a test that plays the line itself (sync.h)
#pragma comment(linker, "/alternatename:lan_silence=no_lan_silence")
#endif

#define STEP_MS 50
#define HISTORY 512       // steps kept, 25 s
#define REPORT_STEPS 10   // the joiner reports this often, and this many steps at once
#define OBJECT_HISTORY 128
#define OBJECTS_MAX 160
#define SLOTS 2048        // places for objects
#define CHANGES 4096      // changes kept, a power of two
#define CALLS 4096        // reads and writes of settings kept, a power of two
#define JUMPS_TOLD 20     // so many single jumps of the check number are in the log, for each level
#define JUMPS_WRITTEN 3   // and so many in the files
#define STALL_MS 250      // a step later than this counts as a stall
#define PAUSE_MS 2000     // a pause during play is ended after this; the game drops the partner after 60 s, lan.c after 30 s
#define WAIT_TOLD_MS 1000 // no step for so long: the player reads what we wait for
#define WINDOW_MARGIN 200 // ms: the window went behind, one more step ran, and only then the graphics device was gone
#define STEPS_FILE_MAX (64 << 20)
#define TRACKED_MAX 512
#define NORMAL_MATH 0x1F80 // MXCSR as Windows starts every thread: round to nearest, keep very small numbers, no exceptions
#define RESTART_KEY VK_F9
#define RESTART_KEY_NAME "F9"

// ---- the game's data (evidence: docs/re/LOCKSTEP.md; the bytes that name each one were read again for this file) ----

typedef struct {
    int32_t time, server_id;   // server_id changes with each map start or restart
    int32_t overflowed, unused;
    const uint8_t *data;       // +0 server id, +4 the host's check number, +8 time, +12 validate mode, then the inputs
    int32_t max, size;
    uint8_t rest[0x10];
} Frame;
C_ASSERT(sizeof(Frame) == 0x30 && offsetof(Frame, data) == 0x10 && offsetof(Frame, size) == 0x1C);

typedef struct { // a setting of the game
    const char *name;
    uint32_t flags;
    uint8_t type, modified, unused[2];
    int32_t value[4], latched[4], standard[4];
    uint8_t limits[0x20]; // least and most, two numbers of the setting's kind. T_ENUM: how many there are, then the list
} Dvar;
C_ASSERT(sizeof(Dvar) == 0x60 && offsetof(Dvar, value) == 0x10 && offsetof(Dvar, standard) == 0x30);
enum { T_BOOL, T_FLOAT, T_VEC2, T_VEC3, T_INT = 5, T_ENUM = 6 };
#define F_SAVED 1u          // written to config.cfg
#define F_RESET 0x40u       // back to its standard value at each level start (1354BC)
#define F_DETERMINISM 0x80u // the game's own mark for "changes what happens in the mission"
#define F_FIXED 0x2000u     // only the program changes it

static const Frame *ring;                         // 20 entries
static const int32_t *ring_index;                 // the newest
static const uint32_t *check_number, *random_seed;
static const uint8_t *entities;                   // 0x2A0 bytes each; 0 is the host, 1 the joiner
static const int32_t *entity_count, *server_id, *sv_time;
static const uint8_t *hash_on;                    // 0: nothing is added to the check number just now (inside an object's own code)
static const uint8_t *slot_used;                  // one byte for each of the 2048 objects
static const char *(*string_text)(unsigned id);   // NULL for 0
static const uint8_t *coop_active, *coop_host, *wait_client, *wait_load;
static const uint8_t *const *weapon_table;        // 256 pointers; the first thing in each is a pointer to the name
static const Dvar *const *cl_paused, *const *sv_running;
static void (*execute_frame)(int server, int time);

static Dvar *pool_standard;                       // the settings, 0x60 bytes each; this points at the first one's `standard`
static const int32_t *pool_count;
static Dvar *const *wide_screen;
static int32_t *uses_fma;                         // 1: the program's sin, cos, pow... use FMA instructions
static int (*run_frame)(int sliced, int deadline); // one game step, or a part of it
static void (*reset_settings)(int flags, int source);
static const char *(*script_setting)(const char *name, const char *fallback);
static void (*set_saved)(const char *name, const char *text, int source);
static void (*bold_message)(int local_client, const char *text, int flags);
static void (*server_starts)(void);               // 23E610, called once in every "map ..."
static void (*reset_sync)(void);                  // Coop_ResetSync, 267740
// The game's own way to write a line, as it does for "waiting for other player" (39F40)
static float (*wait_warning)(int local_client);   // Coop_WaitWarning, 266A20: how bright that line is, 0 = not there
static const void *(*screen_of)(int local_client);
static void *(*font_of)(const void *screen, int font, float scale);
static int (*text_width)(const char *text, int most, void *font, float scale);
static void (*draw_text)(const void *screen, const char *text, int most, void *font, float x, float y, int across, int down, float scale, const float colour[4], int style);

#define RING 20
#define ENTITY_SIZE 0x2A0
enum { E_TYPE = 0, E_NUMBER = 0x84, E_EVENTS = 0x94, E_ORIGIN = 0xEC, E_ANGLES = 0xF8, E_CLIENT = 0x110, E_CLASS = 0x146, E_HEALTH = 0x16C, E_SOUND = 0x1E8, CLIENT_WEAPON = 0x330 };

// ---- what is kept of each step ----

typedef struct {
    float at[3];
    int32_t health;
    uint32_t weapon; // low byte: place in the weapon table; the rest: attachments
} PlayerState;

typedef struct {
    int32_t time;
    uint32_t check, seed;
    int32_t objects;
    uint32_t settings; // all settings the mission depends on, as one number
    uint32_t slots;    // which object places are in use, as one number
    uint32_t script;   // what the settings that scripts read and wrote in the step before have added to `check`, before the times 2791
    PlayerState player[2];
} Step;
C_ASSERT(sizeof(Step) == 68);

typedef struct {
    uint16_t number;
    uint8_t type, unused;
    int32_t events;
    float at[6]; // position, angles
} Object;

enum { D_CHECK, D_RANDOM, D_OBJECTS, D_HEALTH, D_WEAPON, D_POSITION, D_SETTINGS, D_SLOTS, D_COUNT };
static const char *const difference_name[D_COUNT] = {"check number", "random numbers", "number of objects", "health", "weapon", "position", "settings", "which objects exist"};

// The diary: what came and went. A new object takes the place that became free first, so one object removed on one PC only gives
// all later ones other numbers there, and the check number notices that much later, or in another object.
enum { MADE, GONE, SOUND_WAITS, SOUND_OVER, PLAYER_TEXT };
static const char *const change_name[] = {"made", "gone", "waits for sound", "sound over", "text"};
typedef struct {
    int32_t time;
    uint16_t slot; // of a text: the player
    uint8_t kind, type;
    float at[3];
    char text[44]; // the object's class, or the text
} Change;
C_ASSERT(sizeof(Change) == 64);

// The recorder: every setting that a script reads (getdvar and its sisters) or writes (setsaveddvar). Those are the only things but
// players, soldiers and vehicles that go into the check number during a level.
typedef struct {
    int32_t time;            // of the step that ran; 0: while the level was loading
    uint32_t adds;           // to the check number, before the times 2791
    uint8_t write, counted;  // counted 0: the game had the check number switched off
    char name[50], value[68];
} Call;
C_ASSERT(sizeof(Call) == 128);

// ---- messages between the copies ----

#define SIDE_MAGIC 0x53335743u // "CW3S"
#define SIDE_VERSION 4
enum { SIDE_REPORT = 1, SIDE_ANSWER, SIDE_SETTINGS, SIDE_GOT_SETTINGS, SIDE_VALUES, SIDE_RESTART, SIDE_VERDICT };

typedef struct {
    uint32_t magic;
    uint8_t version, kind;
    uint8_t known;  // report: the differences (bits) the joiner has heard about.  answer: which difference
    uint8_t count;  // report: how many steps follow
    int32_t server_id; // settings and got settings: the number of that list
} SideHead;

typedef struct {
    int32_t real; // 1: the games differ since `time`, first in `what`.  0: `time` is the last jump of the check number, and it was harmless; 0 = no such verdict
    int32_t what, time;
} Verdict;

typedef struct {
    SideHead head;
    uint32_t start_offset;   // host's minus joiner's check number in the first step
    int32_t has_first;       // the joiner found the check numbers to differ, in step `first`
    Step first;
    int32_t jumps;           // so often it was in this level, the last time in step `last`
    uint32_t last_size, sum;
    Step last;
    int32_t run;             // not 0: since this level time it jumps in nearly every step
    Verdict verdict;         // what he believes
    Step step[REPORT_STEPS];
} SideReport;

typedef struct {
    SideHead head;
    Step host, joiner;
} SideAnswer;

typedef struct { // the host's, when the joiner believes something else although he has all answers
    SideHead head;
    Verdict verdict;
} SideVerdict;

#define SETTINGS_MAX 60
typedef struct {
    uint32_t name; // name_number of it
    int32_t value[3];
} Setting;

typedef struct { // the host's settings that don't have their standard value.  values: the same in the middle of a level, for the log
    SideHead head;
    Setting setting[SETTINGS_MAX];
} SideSettings;
C_ASSERT(sizeof(SideReport) <= SYNC_SIDE_MAX && sizeof(SideSettings) <= SYNC_SIDE_MAX);

// ---- state ----

static Step history[HISTORY];
static struct {
    int32_t time, count;
    Object object[OBJECTS_MAX];
} object_history[OBJECT_HISTORY];

static struct { uint8_t used, type; uint16_t name; uint32_t sound; float at[3]; } seen[SLOTS]; // as the step before left it
static Change change[CHANGES];
static uint32_t changes; // so many in this level
static Call call[CALLS];
static uint32_t calls;       // so many since the level began to load
static uint32_t calls_add;   // what they have added since the last step began
static int loading;          // from the reset of the settings to the first step of the level
static int drift;            // tests only

static struct {
    int known;          // a step of this level has run
    int live;           // it is being played right now (not loading, not over)
    int32_t server_id, time;
    uint32_t frames, stalls;
    ULONGLONG stall_ms;
    uint32_t start_offset;
    int host_mismatch;
    unsigned differs;   // bits D_*
    unsigned answered;  // joiner: bits the host has told about
    int real;           // the games differ, not only the check number: the players are told
    int32_t first_time; // of the difference that counts: the real one, or the jump that may be the beginning of one
    int first_what;
    int over;           // that jump turned out to be harmless; the next difference is a new one
    Step first;         // joiner: his step where the check numbers parted
    int32_t jumps;      // of the check number alone
    Step last;          // the joiner's step with the last one
    uint32_t last_size, sum; // host minus joiner: by how much that time, and all together since first_time
    uint32_t jumped;    // joiner: one bit for each of the last 32 steps, 1 = it jumped
    uint32_t apart;     // joiner: host minus joiner since the games differ
    int32_t run;        // joiner: since then it jumps in nearly every step
    int start_written;
    Step pair[D_COUNT][2]; // host: both sides of each first difference
    int compared;       // host: steps compared with the joiner's
    int32_t reported;   // joiner: time of the last step sent
    int32_t dumped, written_at;
    int written, written_real, settings_written, jumps_logged;
    ULONGLONG tell_at;  // when the players are told about a difference (again)
    int told, put_back;
    ULONGLONG restart_at, restart_sent; // a restart was asked for, then
} level;

static struct {
    Dvar *d;
    uint32_t name;
    int words;
    int32_t kept[3];
} tracked[TRACKED_MAX]; // the settings that change what happens
static int tracked_count, kept_valid;
static int guarding; // from the first step of a level on; before that the level's own scripts set things outside of the steps, on both PCs
static struct { Dvar *d; int32_t value[3]; } own[8]; // the player's own values of saved settings, for after the session
static int own_count;
// The field of view is two things: a number that scripts read, and where a zoom has got to. At the end of a zoom (lerpfov) the drawing
// writes it down, on that player's PC only (68B6F). Put back like the others, every zoom that should stay jumped back as soon as it was
// over (run 2026-12-23 23:25, both PCs). So a step sees the number both have, and between the steps the drawing has its own.
static struct { Dvar *d; int apart; int32_t own[3]; } view;
static struct { int32_t number; int count, arrived; ULONGLONG sent; Setting setting[SETTINGS_MAX]; } agreed; // the host's settings from when the two met
static int repairing; // a restart because of a difference is under way
static int dev, key_was_down;

static DWORD main_thread;
static ULONGLONG last_step_at, last_game_frame_at, longest_game_frame, paused_since;
static int stall_open;
static const char *stall_reason;
static struct { int known, front, changes; ULONGLONG at; } window; // is the player in our window; how often that changed since the last step, and when the last time
static int side_state = -1; // -1 not tried, else the last answer of lan_send_side
static HANDLE steps_file = INVALID_HANDLE_VALUE;
static char steps_text[8192];
static int steps_used;
static LONGLONG steps_written;

static int is_host(void) { return *coop_host != 0; }
static int paused(void) { return *cl_paused && (*cl_paused)->value[0] != 0; }
static int running(void) { return *coop_active && *sv_running && (uint8_t)(*sv_running)->value[0]; }

static const char *weapon_name(uint32_t weapon)
{
    const uint8_t *def = weapon & 0xFF ? weapon_table[weapon & 0xFF] : NULL;
    const char *name = def ? *(const char *const *)def : NULL;
    return !(weapon & 0xFF) ? "none" : name ? name : "?";
}

// ---- the same settings on both PCs ----

// Settings the game step or a script reads although they don't carry the game's mark. Found by following every call from the
// step (137BD0), the players' commands (11F850) and all script functions in the program, minus what only draws or sounds.
static const char *const unmarked[] = {
    "animSmoothing", "bg_bulletExplDmgFactor", "bg_bulletExplRadius", "bg_legYawTolerance", "bg_swingSpeed", "bullet_penetrationMinFxDist",
    "cg_crosshairVerticalOffset", "cg_fov", "cg_fovscale", "fx_visMinTraceDist", "g_deathDelay", "g_gameskill", "g_gameskill_player_1", "g_gameskill_player_2",
    "glass_damageToDestroy", "glass_damageToWeaken", "glass_meleeDamage", "glass_radiusDamageMultiplier", "laserflarepct", "laserlightradius", "laserradius",
    "mantle_enable", "perk_extendedMagsMGAmmo", "perk_extendedMagsPistolAmmo", "perk_extendedMagsRifleAmmo", "perk_extendedMagsSMGAmmo",
    "perk_extendedMagsSpreadAmmo", "perk_extraBreath", "perk_improvedExtraBreath", "perk_quickDrawSpeedScale", "perk_sprintMultiplier",
    "perk_sprintRecoveryMultiplierActual", "perk_weapRateMultiplier", "perk_weapReloadMultiplier", "perk_weapSpreadMultiplier", "physVeh_collideWithClipOnly",
    "physVeh_explodeForce", "physVeh_explodeSpinScale", "physVeh_jump", "physVeh_minImpactMomentum", "physVeh_slideReductionForHighSpeed",
    "physVeh_StepsPerFrame", "phys_autoDisableAngular", "phys_autoDisableFastAngular", "phys_autoDisableFastLinear", "phys_autoDisableFastTime",
    "phys_autoDisableLinear", "phys_autoDisableTime", "phys_bulletSpinScale", "phys_bulletUpBias", "phys_cfm", "phys_contact_cfm", "phys_contact_cfm_ragdoll",
    "phys_contact_cfm_vehicle", "phys_contact_cfm_vehicleSoft", "phys_contact_erp", "phys_contact_erp_ragdoll", "phys_contact_erp_vehicle",
    "phys_contact_erp_vehicleSoft", "phys_csl", "phys_dragAngular", "phys_dragLinear", "phys_erp", "phys_frictionScale", "phys_gravity", "phys_gravity_ragdoll",
    "phys_jitterMaxMass", "phys_mcv", "phys_mcv_ragdoll", "phys_mcv_vehicle", "phys_noIslands", "phys_qsi", "player_dmgtimer_flinchTime",
    "player_dmgtimer_maxTime", "player_dmgtimer_stumbleTime", "player_dmgtimer_timePerPoint", "r_filmTweakBrightness", "r_filmTweakContrast",
    "r_filmTweakDarkTint", "r_filmTweakDesaturation", "r_filmTweakDesaturationDark", "r_filmTweakEnable", "r_filmTweakInvert", "r_filmTweakLightTint",
    "r_filmTweakMediumTint", "r_glowTweakBloomCutoff", "r_glowTweakBloomDesaturation", "r_glowTweakBloomIntensity0", "r_glowTweakEnable", "r_glowTweakRadius0",
    "r_primaryLightTweakDiffuseStrength", "r_primaryLightTweakSpecularStrength", "r_primaryLightUseTweaks", "r_ssaostrength", "sentry_placement_feet_offset",
    "sentry_placement_feet_trace_dist_z", "sentry_placement_trace_dist", "sentry_placement_trace_min_normal", "sentry_placement_trace_pitch",
    "sentry_placement_trace_radius", "sentry_placement_trace_radius_canon_safety", "serverCulledSounds", "sm_qualityspotshadow", "sm_spotlimit", "sm_sunenable",
    "sm_sunsamplesizenear", "sm_sunshadowscale", "thermalBlurFactorNoScope", "turretSentryRestrictUsageToOwner", "turret_adsEnabled", "turret_adsTime",
    "useTagFlashSilenced",
};
// Marked, but the launch or the session itself writes them.
static const char *const left_alone[] = {"coop", "gameMode", "gamedate", "prologue_select", "requirestats", "so_survival", "specialops", "survival_chaos", "useonlinestats"};

static uint32_t name_number(const char *s)
{
    uint32_t h = 2166136261u;
    for (; *s; s++) h = (h ^ (uint8_t)(*s >= 'A' && *s <= 'Z' ? *s + 32 : *s)) * 16777619u;
    return h;
}

static int in_names(const char *const *list, int n, const char *name)
{
    for (int i = 0; i < n; i++)
        if (_stricmp(list[i], name) == 0) return 1;
    return 0;
}

static Dvar *setting_at(int i) { return (Dvar *)((uint8_t *)pool_standard - offsetof(Dvar, standard) + (size_t)i * sizeof(Dvar)); }

static int words_of(const Dvar *d) // 0: not a number, never tracked
{
    switch (d->type) {
    case T_BOOL: case T_FLOAT: case T_INT: case T_ENUM: return 1;
    case T_VEC2: return 2;
    case T_VEC3: return 3;
    default: return 0;
    }
}

static int is_tracked(const Dvar *d)
{
    if (!d->name || !words_of(d) || in_names(left_alone, ARRAYSIZE(left_alone), d->name)) return 0;
    return (d->flags & F_DETERMINISM) != 0 || in_names(unmarked, ARRAYSIZE(unmarked), d->name);
}

static int is_difficulty(const Dvar *d) { return _strnicmp(d->name, "g_gameskill", 11) == 0; }

static void read_setting(const Dvar *d, const int32_t *from, int32_t to[3])
{
    to[0] = to[1] = to[2] = 0;
    memcpy(to, from, (size_t)words_of(d) * 4);
    if (d->type == T_BOOL) to[0] = (uint8_t)to[0] != 0; // one byte; the rest is anything
}

static int has_value(const Dvar *d, const int32_t value[3])
{
    int32_t now[3];
    read_setting(d, d->value, now);
    return memcmp(now, value, sizeof(now)) == 0;
}

static const char *setting_text(const Dvar *d, const int32_t value[3], char *text, size_t size)
{
    float f[3];
    memcpy(f, value, sizeof(f)); // nine digits bring back exactly the same number
    if (d->type == T_FLOAT) _snprintf_s(text, size, _TRUNCATE, "%.9g", f[0]);
    else if (d->type == T_VEC2) _snprintf_s(text, size, _TRUNCATE, "%.9g %.9g", f[0], f[1]);
    else if (d->type == T_VEC3) _snprintf_s(text, size, _TRUNCATE, "%.9g %.9g %.9g", f[0], f[1], f[2]);
    else _snprintf_s(text, size, _TRUNCATE, "%d", value[0]);
    return text;
}

// Would the game take this value? What write_setting puts into memory by hand has passed no check of the game's, and the numbers come from
// the other PC.
static int is_possible(const Dvar *d, const int32_t value[3])
{
    int32_t least, most;
    float v[3], low, high;
    memcpy(&least, d->limits, 4), memcpy(&most, d->limits + 4, 4), memcpy(&low, d->limits, 4), memcpy(&high, d->limits + 4, 4), memcpy(v, value, sizeof(v));
    if (d->type == T_BOOL) return value[0] == 0 || value[0] == 1;
    if (d->type == T_ENUM) return value[0] >= 0 && value[0] < least;
    if (d->type == T_INT) return value[0] >= least && value[0] <= most;
    for (int i = 0; i < words_of(d); i++) if (!(v[i] >= low && v[i] <= high)) return 0; // (written so that "not a number" fails too)
    return 1;
}

static void write_setting(Dvar *d, const int32_t value[3])
{
    char text[64];
    if (d->type != T_ENUM) dvar_set(d->name, setting_text(d, value, text, sizeof(text)));
    if (!has_value(d, value)) memcpy(d->value, value, d->type == T_BOOL ? 1 : (size_t)words_of(d) * 4); // refused, or an enum
}

static uint32_t settings_number(void)
{
    uint32_t sum = 0;
    for (int i = 0; i < tracked_count; i++) {
        int32_t now[3], standard[3];
        read_setting(tracked[i].d, tracked[i].d->value, now);
        read_setting(tracked[i].d, tracked[i].d->standard, standard);
        if (memcmp(now, standard, sizeof(now)) == 0) continue; // so a setting that only one PC has registered yet does not count
        uint32_t h = tracked[i].name;
        for (int k = 0; k < 3; k++) h = (h ^ (uint32_t)now[k]) * 16777619u, h ^= h >> 15;
        sum += h;
    }
    return sum;
}

// The settings that are not at their standard value. in_level = 0: those that both should start a level with.
static int list_settings(Setting *out, int in_level)
{
    int n = 0, left_out = 0;
    for (int i = 0; i < *pool_count; i++) {
        const Dvar *d = setting_at(i);
        int32_t standard[3];
        if (!is_tracked(d)) continue;
        if (!in_level && (d->flags & (F_RESET | F_FIXED) || d->type == T_ENUM || is_difficulty(d))) continue;
        read_setting(d, d->standard, standard);
        if (has_value(d, standard)) continue;
        if (n == SETTINGS_MAX) { left_out++; continue; }
        out[n].name = name_number(d->name);
        read_setting(d, d->value, out[n++].value);
    }
    if (left_out) log_printf("sync: %d changed settings do not fit in the message to the other copy", left_out);
    return n;
}

// A saved setting of the player (ai_corpseCount: bodies count as objects, so it must be equal) gets the host's value for the session only.
static void remember_own(Dvar *d, int again)
{
    int i = 0;
    if (!(d->flags & F_SAVED)) return;
    while (i < own_count && own[i].d != d) i++;
    if (i == ARRAYSIZE(own) || (i < own_count && !again)) return;
    own[i].d = d;
    read_setting(d, d->value, own[i].value);
    if (i == own_count) own_count++;
}

static void give_own_back(void)
{
    for (; own_count > 0; own_count--) {
        write_setting(own[own_count - 1].d, own[own_count - 1].value);
        log_printf("sync: %s is the player's own again", own[own_count - 1].d->name);
    }
}

static const int32_t *find_setting(const Setting *list, int n, uint32_t name)
{
    for (int i = 0; i < n; i++)
        if (list[i].name == name) return list[i].value;
    return NULL;
}

// At each level start, on both PCs, right after the game has registered its settings and before any script runs.
static void level_settings(void)
{
    char was[64], now[64];
    int changed = 0;
    Dvar *host_skill = NULL;
    tracked_count = kept_valid = guarding = view.apart = 0;
    view.d = NULL;
    for (int i = 0; i < *pool_count; i++) {
        Dvar *d = setting_at(i);
        if (!is_tracked(d)) continue;
        if (tracked_count == TRACKED_MAX) { log_printf("sync: too many settings, the rest is not watched"); break; }
        tracked[tracked_count].d = d;
        tracked[tracked_count].words = words_of(d);
        tracked[tracked_count++].name = name_number(d->name);
        if (_stricmp(d->name, "g_gameskill_player_1") == 0) host_skill = d;
        if (_stricmp(d->name, "cg_fov") == 0) view.d = d;
    }
    for (int i = 0; i < tracked_count; i++) {
        Dvar *d = tracked[i].d;
        int32_t want[3];
        if (is_difficulty(d)) {
            if (!host_skill) continue;
            read_setting(host_skill, host_skill->value, want); // the launch gave both PCs the same number for player one
        } else {
            if (!agreed.number || d->flags & (F_RESET | F_FIXED) || d->type == T_ENUM) continue;
            const int32_t *from_host = find_setting(agreed.setting, agreed.count, tracked[i].name);
            read_setting(d, from_host ? from_host : d->standard, want);
            if (from_host && !is_possible(d, want)) {
                log_printf("sync: setting %s: the host's %s is not possible, the usual value is used", d->name, setting_text(d, want, now, sizeof(now)));
                read_setting(d, d->standard, want);
            }
        }
        if (has_value(d, want)) continue;
        setting_text(d, d->value, was, sizeof(was));
        remember_own(d, 0);
        write_setting(d, want);
        changed++;
        log_printf("sync: setting %s: %s here, the host's %s is used", d->name, was, setting_text(d, want, now, sizeof(now)));
    }
    status_set("settings", agreed.number ? "%d watched, %d taken from the host" : "%d watched, %d changed, NOT compared with the host", tracked_count, changed);
}

static void keep_settings(void)
{
    for (int i = 0; i < tracked_count; i++) read_setting(tracked[i].d, tracked[i].d->value, tracked[i].kept);
    kept_valid = 1;
}

static void say(const char *text);

// Between two steps only this PC runs: menus, console, drawing. What changed there did not change on the other PC.
static void put_settings_back(void)
{
    char was[64], now[64];
    int difficulty = 0;
    for (int i = 0; kept_valid && i < tracked_count; i++) {
        Dvar *d = tracked[i].d;
        if (has_value(d, tracked[i].kept)) continue;
        if (d == view.d) {
            read_setting(d, d->value, view.own);
            view.apart = 1;
            write_setting(d, tracked[i].kept);
            continue;
        }
        setting_text(d, d->value, was, sizeof(was));
        remember_own(d, 1); // chosen in the menu just now
        write_setting(d, tracked[i].kept);
        difficulty |= is_difficulty(d);
        if (level.put_back++ < 50) log_printf("sync: setting %s was changed to %s on this PC alone, put back to %s", d->name, was, setting_text(d, tracked[i].kept, now, sizeof(now)));
        status_set("settings_put_back", "%d, last %s", level.put_back, d->name);
    }
    if (difficulty) say("The difficulty cannot change during a mission for two."); // the pause menu offers another one
}

static void give_view_back(void) // after the step
{
    if (view.apart) write_setting(view.d, view.own);
    view.apart = 0;
}

// ---- calculating the same on both PCs ----

static void normal_math(void)
{
    static int times;
    const unsigned mode = _mm_getcsr();
    if ((mode & 0xFFC0) == NORMAL_MATH) return; // the low six bits only say what has happened so far
    _mm_setcsr(NORMAL_MATH);
    if (times++ < 20) log_printf("sync: something on this PC changed how numbers are rounded (mode %04x), put right", mode);
    status_set("rounding", "put right %d times", times);
}

static int in_step;

// The game writes a checkpoint between two steps (26C0B0). There each PC may have a number of its own in cg_fov, the one of its picture, and
// would write that into its file: after the way back to this checkpoint the two copies differed from the first step on, and the mission
// started again from its beginning (OBSERVED by two people in the gunship of Iron Lady: host 65, joiner 55). So the file gets what a step sees.
void sync_checkpoint_settings(int begins)
{
    if (!*coop_active || !guarding || in_step) return;
    if (begins) put_settings_back();
    else give_view_back();
}

static int my_run_frame(int sliced, int deadline)
{
    normal_math();
    if (*coop_active && guarding) put_settings_back();
    in_step = 1;
    const int done = run_frame(sliced, deadline);
    in_step = 0;
    if (*coop_active && guarding) keep_settings(), give_view_back(); // it may have begun in this step
    return done;
}

static void my_reset_settings(int flags, int source)
{
    reset_settings(flags, source);
    if (*coop_active) level_settings();
    else tracked_count = kept_valid = guarding = 0;
    calls = calls_add = 0; // no script of the new level has run yet
    loading = 1;
}

// ---- the settings that scripts read and write ----

#define HASH_FACTOR 2791u        // AE7h: the check number grows by (v + 1) * 2791 for each number v it gets (2654EF, 265596)
#define HASH_INVERSE 3893323991u // times 2791 it is 1, in 32 bits

// v + 1 for a text, as 265510 makes it. Compared with the game's own code for 200,000 texts, see docs/re/LOCKSTEP.md.
static uint32_t text_adds(const char *s)
{
    uint32_t v = 1;
    for (uint32_t i = 0; s[i]; i++) v += (uint32_t)(signed char)s[i] + i % 137 * 0x115F;
    return v;
}

static void copy_text(char *to, const char *from, int room) // it goes into a table
{
    int n = 0;
    for (; from[n] && n < room - 1; n++) to[n] = (unsigned char)from[n] < ' ' || from[n] == ',' ? ' ' : from[n];
    to[n] = 0;
}

// Only memory of ours: no question to the game, so nothing in the mission can depend on it. Returns what the call adds.
static uint32_t note_call(int write, const char *name, const char *value)
{
    Call *c = &call[calls++ % CALLS];
    c->time = level.live && !loading ? level.time : 0;
    c->write = (uint8_t)write;
    c->counted = !hash_on || *hash_on;
    c->adds = c->counted ? text_adds(value) + (write ? 0 : text_adds(name)) : 0; // of a write only the value (1580A9), of a read both (26A0A6, 26A0BB)
    copy_text(c->name, name, sizeof(c->name));
    copy_text(c->value, value, sizeof(c->value));
    calls_add += c->adds;
    return c->adds;
}

// getdvar and its three sisters in a script. The game sets wideScreen from this PC's window, and the answer goes into the check number.
static const char *my_script_setting(const char *name, const char *fallback)
{
    static int wrong;
    if (!*coop_active) return script_setting(name, fallback);
    Dvar *wide = wide_screen && _stricmp(name, "widescreen") == 0 ? *wide_screen : NULL;
    uint8_t *value = wide ? (uint8_t *)wide->value : NULL;
    const uint8_t was = value ? *value : 0;
    const uint32_t before = *check_number;
    if (value) *value = 1;
    const char *answer = script_setting(name, fallback);
    if (value) *value = was;
    const uint32_t grown = *check_number - before, adds = note_call(0, name, answer);
    if (adds * HASH_FACTOR != grown && !wrong++) log_printf("sync: reading %s added %u to the check number, not %u x 2791: this recorder is wrong", name, grown, adds);
    return answer;
}

// setsaveddvar, right after its value went into the check number (1580A9) and before the setting gets it.
static void my_set_saved(const char *name, const char *text, int source)
{
    if (*coop_active) note_call(1, name, text);
    if (view.apart && _stricmp(name, "cg_fov") == 0) view.apart = 0; // a script sets it: that is for the picture too
    set_saved(name, text, source);
}

// ---- what is kept of each step ----

static void take_step(Step *s, int32_t time)
{
    memset(s, 0, sizeof(*s));
    s->time = time;
    s->check = *check_number;
    s->seed = *random_seed;
    s->objects = *entity_count;
    s->script = calls_add;
    calls_add = 0;
    s->settings = settings_number();
    s->slots = 2166136261u;
    for (int i = 0; slot_used && i < *entity_count && i < SLOTS; i++)
        if (slot_used[i]) s->slots = (s->slots ^ (uint32_t)i) * 16777619u;
    for (int i = 0; i < 2; i++) {
        const uint8_t *e = entities + i * ENTITY_SIZE;
        const uint8_t *client = *(const uint8_t *const *)(e + E_CLIENT);
        memcpy(s->player[i].at, e + E_ORIGIN, sizeof(s->player[i].at));
        s->player[i].health = *(const int32_t *)(e + E_HEALTH);
        s->player[i].weapon = client ? *(const uint32_t *)(client + CLIENT_WEAPON) : 0;
    }
}

// The objects whose type, number, events, position and angles the game adds to the check number.
static void take_objects(int32_t time)
{
    const int slot = (time / STEP_MS) % OBJECT_HISTORY;
    int n = 0;
    object_history[slot].time = time;
    for (int i = 0; i < *entity_count && i < 2048 && n < OBJECTS_MAX; i++) {
        const uint8_t *e = entities + (size_t)i * ENTITY_SIZE;
        if (e[E_TYPE] != 1 && e[E_TYPE] != 9 && e[E_TYPE] != 13) continue;
        Object *o = &object_history[slot].object[n++];
        o->number = *(const uint16_t *)(e + E_NUMBER);
        o->type = e[E_TYPE];
        o->events = *(const int32_t *)(e + E_EVENTS);
        memcpy(o->at, e + E_ORIGIN, sizeof(o->at)); // the angles follow the position
    }
    object_history[slot].count = n;
}

static void note(int32_t time, int kind, int slot, int type, const float at[3], const char *text)
{
    Change *c = &change[changes++ % CHANGES];
    *c = (Change){.time = time, .kind = (uint8_t)kind, .slot = (uint16_t)slot, .type = (uint8_t)type};
    if (at) memcpy(c->at, at, sizeof(c->at));
    int n = 0;
    for (; text && text[n] && n < (int)sizeof(c->text) - 1; n++) c->text[n] = text[n] < ' ' || text[n] == ',' ? ' ' : text[n]; // it goes into a table
}

// What is different since the step before. first: only look, nothing came or went.
static void take_changes(int32_t time, int first)
{
    for (int i = 0; slot_used && i < SLOTS; i++) {
        const int used = i < *entity_count && slot_used[i];
        if (!used && !seen[i].used) continue;
        const uint8_t *e = entities + (size_t)i * ENTITY_SIZE;
        const uint16_t name = used ? *(const uint16_t *)(e + E_CLASS) : 0;
        uint32_t sound = used ? *(const uint32_t *)(e + E_SOUND) : 0; // what the script waits for (low half) and the sound
        if (!(sound & 0xFFFF)) sound = 0;
        const int same = used && seen[i].used && seen[i].type == e[E_TYPE] && seen[i].name == name;
        if (!first) {
            char text[32];
            const char *what = string_text ? string_text(same || used ? name : seen[i].name) : NULL;
            if (seen[i].used && !same) note(time, GONE, i, seen[i].type, seen[i].at, string_text ? string_text(seen[i].name) : NULL);
            if (used && !same) note(time, MADE, i, e[E_TYPE], (const float *)(e + E_ORIGIN), what);
            const uint32_t before = same ? seen[i].sound : 0;
            if (used && sound != before) {
                _snprintf_s(text, sizeof(text), _TRUNCATE, "%u", (sound ? sound : before) >> 16);
                note(time, sound ? SOUND_WAITS : SOUND_OVER, i, e[E_TYPE], (const float *)(e + E_ORIGIN), text);
            }
        }
        seen[i].used = (uint8_t)used;
        if (!used) continue;
        seen[i].type = e[E_TYPE];
        seen[i].name = name;
        seen[i].sound = sound;
        memcpy(seen[i].at, e + E_ORIGIN, sizeof(seen[i].at));
    }
}

static const Step *find_step(int32_t time)
{
    if (time <= 0) return NULL;
    const Step *s = &history[(time / STEP_MS) % HISTORY];
    return s->time == time ? s : NULL;
}

static const char *describe(const Step *s, char *text, size_t size)
{
    int n = _snprintf_s(text, size, _TRUNCATE, "check %08x, random %08x, settings %08x, %d objects", s->check, s->seed, s->settings, s->objects);
    for (int i = 0; i < 2 && n > 0; i++) {
        const PlayerState *p = &s->player[i];
        const int m = _snprintf_s(text + n, size - n, _TRUNCATE, "; %s: health %d, weapon %s (%x), at %.3f %.3f %.3f", i ? "joiner" : "host", p->health,
                                  weapon_name(p->weapon), p->weapon, p->at[0], p->at[1], p->at[2]);
        n = m < 0 ? -1 : n + m;
    }
    return text;
}

// ---- files ----

static HANDLE open_file(const wchar_t *name, DWORD how)
{
    wchar_t path[MAX_PATH * 2];
    if (!mod_path(path, ARRAYSIZE(path), name)) return INVALID_HANDLE_VALUE;
    return CreateFileW(path, FILE_APPEND_DATA | SYNCHRONIZE, FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE, NULL, how, FILE_ATTRIBUTE_NORMAL, NULL);
}

// Files are written by a thread of their own. On a slow disk one write took 2 s, and that stops the game for both players.
typedef struct Block {
    struct Block *next;
    HANDLE file;
    const wchar_t *name; // instead of file: open it, write this, close it
    int size, last;      // last: close the file then
    char text[1];
} Block;
static SRWLOCK blocks_lock = SRWLOCK_INIT;
static CONDITION_VARIABLE blocks_come = CONDITION_VARIABLE_INIT;
static Block *blocks, **blocks_end = &blocks;

static void write_block(Block *b)
{
    DWORD written;
    if (b->name) b->file = open_file(b->name, OPEN_ALWAYS), b->last = 1;
    if (b->size && b->file != INVALID_HANDLE_VALUE) WriteFile(b->file, b->text, (DWORD)b->size, &written, NULL);
    if (b->last && b->file != INVALID_HANDLE_VALUE) CloseHandle(b->file);
    free(b);
}

static DWORD WINAPI writer(void *unused)
{
    (void)unused;
    AcquireSRWLockExclusive(&blocks_lock);
    for (;;) {
        while (!blocks) SleepConditionVariableSRW(&blocks_come, &blocks_lock, INFINITE, 0);
        Block *b = blocks;
        blocks = b->next;
        if (!blocks) blocks_end = &blocks;
        ReleaseSRWLockExclusive(&blocks_lock);
        write_block(b);
        AcquireSRWLockExclusive(&blocks_lock);
    }
}

static void write_later(HANDLE file, const wchar_t *name, const char *text, int size, int last)
{
    static HANDLE thread;
    Block *b = malloc(sizeof(Block) + (size_t)size);
    if (!b) return;
    *b = (Block){.file = file, .name = name, .size = size, .last = last};
    memcpy(b->text, text, (size_t)size);
    if (!thread) thread = CreateThread(NULL, 0, writer, NULL, 0, NULL);
    if (!thread) { write_block(b); return; }
    AcquireSRWLockExclusive(&blocks_lock);
    *blocks_end = b;
    blocks_end = &b->next;
    ReleaseSRWLockExclusive(&blocks_lock);
    WakeConditionVariable(&blocks_come);
}

static void write_rest(void) // the game ends
{
    if (!TryAcquireSRWLockExclusive(&blocks_lock)) return;
    while (blocks) {
        Block *b = blocks;
        blocks = b->next;
        write_block(b);
    }
    blocks_end = &blocks;
    ReleaseSRWLockExclusive(&blocks_lock);
}

static void steps_flush(void)
{
    if (steps_file == INVALID_HANDLE_VALUE || !steps_used) return;
    steps_written += steps_used;
    const int full = steps_written > STEPS_FILE_MAX;
    write_later(steps_file, NULL, steps_text, steps_used, full);
    steps_used = 0;
    if (full) {
        log_printf("sync: sync-steps.csv is full, no more steps are written");
        steps_file = INVALID_HANDLE_VALUE;
    }
}

static void steps_line(const Step *s)
{
    if (steps_file == INVALID_HANDLE_VALUE) return;
    if (steps_used > (int)sizeof(steps_text) - 400) steps_flush();
    // The first check number may differ for a known reason, so the file holds it as it is.
    const int n = _snprintf_s(steps_text + steps_used, sizeof(steps_text) - steps_used, _TRUNCATE,
                              "%d,%d,%08x,%08x,%08x,%d,%d,%x,%.9g,%.9g,%.9g,%d,%x,%.9g,%.9g,%.9g,%08x,%u\n", level.server_id, s->time, s->check, s->seed, s->settings, s->objects,
                              s->player[0].health, s->player[0].weapon, s->player[0].at[0], s->player[0].at[1], s->player[0].at[2], s->player[1].health,
                              s->player[1].weapon, s->player[1].at[0], s->player[1].at[1], s->player[1].at[2], s->slots, s->script);
    if (n > 0) steps_used += n;
    if (s->time % 1000 == 0) steps_flush();
}

static void dump_objects(int32_t time)
{
    const int slot = (time / STEP_MS) % OBJECT_HISTORY;
    if (time <= 0 || time == level.dumped) return;
    level.dumped = time;
    if (object_history[slot].time != time) {
        log_printf("sync: the objects of level time %d are no longer in memory", time);
        return;
    }
    static char text[(OBJECTS_MAX + 1) * 160];
    int used = _snprintf_s(text, sizeof(text), _TRUNCATE, "level time %d: number,type,events,x,y,z,pitch,yaw,roll\n", time);
    for (int i = 0; i < object_history[slot].count; i++) {
        const Object *o = &object_history[slot].object[i];
        const int n = _snprintf_s(text + used, sizeof(text) - (size_t)used, _TRUNCATE, "%u,%s,%d,%.9g,%.9g,%.9g,%.9g,%.9g,%.9g\n", o->number, o->type == 1 ? "player" : o->type == 9 ? "vehicle" : "ai",
                        o->events, o->at[0], o->at[1], o->at[2], o->at[3], o->at[4], o->at[5]);
        if (n < 0) break;
        used += n;
    }
    write_later(NULL, L"sync-objects.csv", text, used, 1);
    log_printf("sync: %d objects of level time %d are in sync-objects.csv; compare it with the other PC's", object_history[slot].count, time);
}

// ---- everything (tests only) ----

// With dev = 1 and sync_state = 1: the last steps with all objects, both players, all soldiers and the level, as they are in memory.
// At the first difference they go into sync-state.bin; tools/states.js compares the files of the two PCs and names what parted first.
#define STATES 20
#define PLAYER_BYTES 0xB100
#define SOLDIER_BYTES (32 * 0x1568) // the list at level + 30h
#define LEVEL_BYTES 0x8E00          // with the old places of the soldiers (16CB70)
#define STATE_BYTES (8 + 2 * PLAYER_BYTES + SOLDIER_BYTES + LEVEL_BYTES + SLOTS * ENTITY_SIZE)
static uint8_t *states;
static uint32_t state_count;
static const uint8_t *level_locals;

static void take_state(int32_t time)
{
    if (!states) return;
    uint8_t *p = states + (size_t)(state_count++ % STATES) * STATE_BYTES;
    memset(p, 0, STATE_BYTES);
    memcpy(p, &time, 4), memcpy(p + 4, random_seed, 4);
    p += 8;
    for (int i = 0; i < 2; i++, p += PLAYER_BYTES) {
        const uint8_t *client = *(const uint8_t *const *)(entities + i * ENTITY_SIZE + E_CLIENT);
        if (client) memcpy(p, client, PLAYER_BYTES);
    }
    const uint8_t *soldiers = *(const uint8_t *const *)(level_locals + 0x30);
    if (soldiers) memcpy(p, soldiers, SOLDIER_BYTES);
    memcpy(p + SOLDIER_BYTES, level_locals, LEVEL_BYTES);
    memcpy(p + SOLDIER_BYTES + LEVEL_BYTES, entities, SLOTS * ENTITY_SIZE);
}

static void write_states(void)
{
    const uint32_t from = state_count > STATES ? state_count - STATES : 0;
    const uint32_t head[8] = {0x53335743, STATE_BYTES, PLAYER_BYTES, SOLDIER_BYTES, LEVEL_BYTES, SLOTS * ENTITY_SIZE, state_count - from, 0};
    DWORD done;
    if (!states || !state_count) return;
    const HANDLE f = open_file(L"sync-state.bin", CREATE_ALWAYS);
    if (f == INVALID_HANDLE_VALUE) return;
    WriteFile(f, head, sizeof(head), &done, NULL); // here and now: the games differ already, a pause no longer matters
    for (uint32_t i = from; i != state_count; i++) WriteFile(f, states + (size_t)(i % STATES) * STATE_BYTES, STATE_BYTES, &done, NULL);
    CloseHandle(f);
    log_printf("sync: the last %u steps with everything in them are in sync-state.bin", state_count - from);
}

static void write_diary(void)
{
    const uint32_t from = changes > CHANGES ? changes - CHANGES : 0;
    const size_t room = (size_t)(changes - from) * 160 + 200;
    write_states();
    if (!slot_used) return;
    char *text = malloc(room);
    if (!text) return;
    int used = _snprintf_s(text, room, _TRUNCATE, "level %d, written at level time %d: time,what,object,type,x,y,z,class or text\n", level.server_id, level.time);
    for (uint32_t i = from; i != changes; i++) {
        const Change *c = &change[i % CHANGES];
        const int n = _snprintf_s(text + used, room - (size_t)used, _TRUNCATE, "%d,%s,%u,%u,%.9g,%.9g,%.9g,%s\n", c->time, change_name[c->kind], c->slot, c->type, c->at[0], c->at[1], c->at[2], c->text);
        if (n < 0) break;
        used += n;
    }
    write_later(NULL, L"sync-changes.csv", text, used, 1);
    free(text);
    log_printf("sync: the last %u of %u changes are in sync-changes.csv", changes - from, changes);
}

// The steps up to this one: the check number at the start of each, and what the settings of the step before have added to it.
static int step_lines(char *text, int used, size_t room, int32_t *next, int32_t until)
{
    for (; *next <= until; *next += STEP_MS) {
        const Step *s = find_step(*next);
        const int n = s ? _snprintf_s(text + used, room - (size_t)used, _TRUNCATE, "%d,step,%u,,%08x\n", s->time, s->script, s->check) : 0;
        if (n > 0) used += n;
    }
    return used;
}

static void write_settings(void)
{
    const uint32_t from = calls > CALLS ? calls - CALLS : 0;
    const size_t room = (size_t)(calls - from) * 180 + HISTORY * 50 + 200;
    if (level.settings_written++ >= 8 && !level.real) return;
    char *text = malloc(room);
    if (!text) return;
    int used = _snprintf_s(text, room, _TRUNCATE, "level %d, written at level time %d by the %s: time,what,adds,name,value\n", level.server_id, level.time, is_host() ? "host" : "joiner");
    int32_t next = max(STEP_MS, level.time - (HISTORY - 1) * STEP_MS);
    for (uint32_t i = from; i != calls; i++) {
        const Call *c = &call[i % CALLS];
        used = step_lines(text, used, room, &next, c->time);
        const int n = _snprintf_s(text + used, room - (size_t)used, _TRUNCATE, "%d,%s%s,%u,%s,%s\n", c->time, c->write ? "write" : "read", c->counted ? "" : " uncounted", c->adds, c->name, c->value);
        if (n < 0) break;
        used += n;
    }
    used = step_lines(text, used, room, &next, level.time);
    write_later(NULL, L"sync-settings.csv", text, used, 1);
    free(text);
    log_printf("sync: the last %u of %u settings that scripts read or wrote are in sync-settings.csv", calls - from, calls);
}

// For the comparison of both PCs afterwards: at the first single jumps of the check number, and once more when the games really differ.
static void write_down(int32_t time)
{
    if (level.written_real || (!level.real && (level.written >= JUMPS_WRITTEN || (level.written && time - level.written_at < 1000)))) return;
    if (!level.real) dump_objects(time);
    level.written++;
    level.written_at = time;
    level.written_real = level.real;
    write_diary();
    write_settings();
}

// ---- when do the players hear of it? ----
//
// The check number is a sum over the whole level: once it parted, it stays different for ever. But that alone does not mean that the
// games went apart. In the first game over the internet it parted by 99 x 2791 while all else stayed equal, and the players were sent
// back two minutes for nothing: a script had written two settings some steps earlier on one PC. So:
// - Random numbers, objects, health, weapon, position, settings, slots: a real difference, told at once.
// - Only the check number: after each jump the joiner's number is set to the host's, so each later difference shows as a new jump and
//   saves.c, which compares the numbers of two checkpoints, can go on. (Nothing in the game reads the joiner's.) Then it counts how often it jumps:
//   * A setting that only one PC read or wrote makes one jump, in that step. When the other PC does the same later, a second one back.
//   * A player, soldier or vehicle whose place, angles, number or events differ goes into the sum in EVERY step, also when he
//     stands still. In both recorded games that really parted (runs 17-28-21 and 17-33-44) it jumped in each of the 800 steps left.
//   So RUN_JUMPS jumps within RUN_STEPS steps are real: known half a second after it began, a second when it jumps in every other step
//   only. Single jumps never are, however many in a level, not even four in a second.
//   (Not a sign: whether the jump is a multiple of 2791. One soldier with another number gives those too, 729 x 2791 in run 17-33-44.)
// - Only the check number, and SETTLE_MS later still nothing else: harmless. What differs in the random numbers or the objects does
//   not go away again, so one later report without a difference is enough. When a real difference comes before that, it began with the jump.
//
// Who decides: the joiner knows both check numbers in every step and nothing gets lost there, so he finds the jumps and the runs. The
// host knows both sides of all else, so he finds the rest and what is harmless. Each says it again until the other one has it.
#define RUN_STEPS 20
#define RUN_JUMPS 10
#define SETTLE_MS 3000

static void show_sync(void)
{
    status_set("sync", level.real ? "first-diff at frame %d (%s)" : "first-diff at frame %d (%s), nothing else differs", level.first_time / STEP_MS, difference_name[level.first_what]);
}

static void difference(int what, int32_t time)
{
    level.differs |= 1u << what;
    if (what != D_CHECK) level.real = 1;
    if (level.over) level.over = level.first_time = 0;
    if (!level.first_time || time < level.first_time) {
        level.first_time = time;
        level.first_what = what;
    }
    show_sync();
}

// "276309 = 99 x 2791". Every number is a multiple of 2791 in 32 bits; only a small one means something (a chance number: 1 in 256).
static const char *size_text(uint32_t size, char *text, size_t room)
{
    const int32_t times = (int32_t)(size * HASH_INVERSE);
    if (times > -(1 << 23) && times < 1 << 23) _snprintf_s(text, room, _TRUNCATE, "%d = %d x 2791", (int32_t)size, times);
    else _snprintf_s(text, room, _TRUNCATE, "%d", (int32_t)size);
    return text;
}

static void show_jumps(void)
{
    char size[48];
    status_set("sync_jumps", "%d, the last at frame %d by %s", level.jumps, level.last.time / STEP_MS, size_text(level.last_size, size, sizeof(size)));
}

// The settings that scripts read or wrote on this PC in the step before this level time.
static void log_calls(int32_t time)
{
    char text[900] = "";
    int n = 0, left_out = 0;
    uint32_t i = calls > CALLS ? calls - CALLS : 0;
    while (i != calls && call[i % CALLS].time < time - STEP_MS) i++;
    for (; i != calls && call[i % CALLS].time < time; i++) {
        const Call *c = &call[i % CALLS];
        const int more = left_out ? -1 : _snprintf_s(text + n, sizeof(text) - (size_t)n, _TRUNCATE, "%s%s %s \"%s\" (%u)", n ? ", " : "", c->write ? "write" : "read", c->name, c->value, c->adds);
        if (more < 0) text[n] = 0, left_out++;
        else n += more;
    }
    log_printf("sync:   settings that scripts read or wrote in that step here: %s%s", n ? text : "none", left_out ? ", and more" : "");
}

// Where a jump comes from. Known when both sides of the step are.
static void log_cause(const Step *host, const Step *joiner)
{
    char text[48];
    const uint32_t size = host->check - joiner->check - level.start_offset, settings = (host->script - joiner->script) * HASH_FACTOR;
    log_printf("sync:   host minus joiner: %s. Settings that scripts read or wrote in that step add %u on the host, %u on the joiner: %s", size_text(size, text, sizeof(text)),
               host->script, joiner->script, settings == size ? "that is all of it" : settings ? "that is only a part of it" : "it does not come from them, but from a player, soldier or vehicle");
}

// The check number jumped by itself, in the step before this one of the joiner. The first jump of a level is told as FIRST DIFFERENCE.
static void note_jump(const Step *joiner, uint32_t size, uint32_t sum, int first)
{
    char text[48];
    level.last = *joiner;
    level.last_size = size;
    level.sum = sum;
    difference(D_CHECK, joiner->time);
    show_jumps();
    if (level.jumps_logged++ >= JUMPS_TOLD) return;
    if (!first) log_printf("sync: the check number jumped again, seen at level time %d (frame %d): host minus joiner %s", joiner->time, joiner->time / STEP_MS, size_text(size, text, sizeof(text)));
    log_calls(joiner->time);
}

// It does so in nearly every step.
static void note_run(int32_t since)
{
    difference(D_CHECK, since);
    level.real = 1;
    show_sync();
    log_printf("sync: the check number has jumped in %d of %d steps since level time %d: a player, soldier or vehicle differs. THE GAMES DIFFER", RUN_JUMPS, RUN_STEPS, since);
    dump_objects(since);
    write_down(since);
}

static void note_harmless(void)
{
    char text[48];
    level.over = 1;
    if (level.jumps_logged > JUMPS_TOLD) return;
    log_printf("sync: only the check number differed, since level time %d, by %s%s. Nothing else has differed for %d s after the last jump, so the games are the same and the players are not told",
               level.first_time, size_text(level.sum ? level.sum : level.last_size, text, sizeof(text)),
               level.sum ? "" : ", and back again: one PC did a little later what the other one had done", SETTLE_MS / 1000);
    write_settings(); // with the steps after the jump: the other PC may have done the same there
}

static Verdict verdict(void)
{
    if (level.real) return (Verdict){1, level.first_what, level.first_time};
    return (Verdict){0, 0, level.over ? level.last.time : 0};
}

static void log_pair(unsigned what, const Step *host, const Step *joiner)
{
    char text[640] = "";
    for (int i = 0; i < D_COUNT; i++)
        if (what & 1u << i) { strcat_s(text, sizeof(text), *text ? ", " : ""); strcat_s(text, sizeof(text), difference_name[i]); }
    log_printf("sync: FIRST DIFFERENCE in %s, seen at level time %d (frame %d), so it happened in the step before", text, host->time, host->time / STEP_MS);
    log_printf("sync:   host's copy:   %s", describe(host, text, sizeof(text)));
    log_printf("sync:   joiner's copy: %s", describe(joiner, text, sizeof(text)));
    if (what & 1u << D_CHECK) log_cause(host, joiner);
}

// Host: compares one of the joiner's steps with ours.
static void compare(const Step *joiner, uint32_t start_offset)
{
    const Step *host = find_step(joiner->time);
    unsigned now = 0;
    if (!host) return;
    level.compared++;
    if (host->check - joiner->check != start_offset) now |= 1u << D_CHECK;
    if (host->seed != joiner->seed) now |= 1u << D_RANDOM;
    if (host->objects != joiner->objects) now |= 1u << D_OBJECTS;
    if (host->settings != joiner->settings) now |= 1u << D_SETTINGS;
    if (host->slots != joiner->slots) now |= 1u << D_SLOTS;
    for (int i = 0; i < 2; i++) {
        const PlayerState *a = &host->player[i], *b = &joiner->player[i];
        if (a->health != b->health) now |= 1u << D_HEALTH;
        if (a->weapon != b->weapon) now |= 1u << D_WEAPON;
        if (memcmp(a->at, b->at, sizeof(a->at)) != 0) now |= 1u << D_POSITION;
    }
    now &= ~level.differs;
    if (now & ~(1u << D_CHECK)) level.real = 1;
    for (int what = 0; what < D_COUNT; what++) {
        if (!(now & 1u << what)) continue;
        level.pair[what][0] = *host;
        level.pair[what][1] = *joiner;
        difference(what, host->time);
    }
    if (!now) return;
    log_pair(now, host, joiner);
    const uint32_t size = host->check - joiner->check - start_offset;
    if (now & 1u << D_CHECK && !level.real) level.jumps = 1, note_jump(joiner, size, size, 1);
    dump_objects(host->time);
    write_down(host->time);
}

static int side_send(const void *data, int size)
{
    const int sent = lan_send_side(data, size) != 0;
    if (sent != side_state) log_printf(sent ? "sync: messages to the other copy go out" : "sync: no way to send to the other copy right now");
    side_state = sent;
    return sent;
}

// ---- the host's settings go to the joiner before the first level ----

static int send_settings(int kind, int32_t number, const Setting *list, int n)
{
    SideSettings m = {.head = {SIDE_MAGIC, SIDE_VERSION, (uint8_t)kind, 0, (uint8_t)n, number}};
    memcpy(m.setting, list, (size_t)n * sizeof(Setting));
    return side_send(&m, (int)(offsetof(SideSettings, setting) + n * sizeof(Setting)));
}

// Host, between levels. The list is made once per partner and stays the same for all missions with him: both PCs use the same
// list at every level start, no matter which message arrives when. Sent again and again: his game may have been started anew.
static void offer_settings(ULONGLONG now)
{
    if (!is_host() || !*coop_active || now - agreed.sent < 500) return;
    agreed.sent = now;
    if (!agreed.number) {
        agreed.count = list_settings(agreed.setting, 0);
        agreed.number = (int32_t)(now | 1);
        agreed.arrived = 0;
    }
    if (!send_settings(SIDE_SETTINGS, agreed.number, agreed.setting, agreed.count)) agreed.number = 0; // nobody there: a new list for the next one
}

static void on_settings(const SideSettings *m, int size)
{
    if (m->head.count > SETTINGS_MAX || size != (int)(offsetof(SideSettings, setting) + m->head.count * sizeof(Setting))) return;
    const SideHead got = {SIDE_MAGIC, SIDE_VERSION, SIDE_GOT_SETTINGS, 0, 0, m->head.server_id};
    if (agreed.number != m->head.server_id) {
        agreed.number = m->head.server_id;
        agreed.count = m->head.count;
        memcpy(agreed.setting, m->setting, sizeof(agreed.setting));
        log_printf("sync: the host has %d changed settings; they count from the next level start", agreed.count);
        for (int i = 0; i < agreed.count; i++)
            for (int k = 0; k < *pool_count; k++) {
                char text[64];
                const Dvar *d = setting_at(k);
                if (d->name && name_number(d->name) == agreed.setting[i].name) log_printf("sync:   %s %s", d->name, setting_text(d, agreed.setting[i].value, text, sizeof(text)));
            }
        status_set("settings", "%d from the host", agreed.count);
    }
    side_send(&got, sizeof(got));
}

// Joiner: which settings differ? Asked for the log only, so a step more or less does not matter.
static void on_values(const SideSettings *m, int size)
{
    if (m->head.count > SETTINGS_MAX || size != (int)(offsetof(SideSettings, setting) + m->head.count * sizeof(Setting))) return;
    for (int i = 0; i < tracked_count; i++) {
        char host[64], ours[64];
        int32_t want[3];
        const Dvar *d = tracked[i].d;
        const int32_t *from_host = find_setting(m->setting, m->head.count, tracked[i].name);
        read_setting(d, from_host ? from_host : d->standard, want);
        if (!has_value(d, want)) log_printf("sync:   setting %s: host %s, here %s", d->name, setting_text(d, want, host, sizeof(host)), setting_text(d, d->value, ours, sizeof(ours)));
    }
}

// ---- starting again together ----

int no_checkpoint(int before_level_time) { (void)before_level_time; return 0; }
#ifdef CW3_NO_SAVES
#define saves_back_to_checkpoint no_checkpoint
#else // as long as saves.c does not have it (sync.h)
#pragma comment(linker, "/alternatename:saves_back_to_checkpoint=no_checkpoint")
#endif

int sync_differs_since(void) { return level.known && level.real ? level.first_time - STEP_MS : 0; } // what a step shows happened in the one before

static void say(const char *text)
{
    if (bold_message && level.live) bold_message(0, text, 0); // drawn on this PC only, the mission does not know of it
}

static void restart_together(void) // host
{
    if (!level.live || level.restart_at) return;
    level.restart_at = GetTickCount64();
    repairing = level.differs != 0;
    say("Starting again, together.");
    if (saves_back_to_checkpoint(level.real ? sync_differs_since() : level.time)) { // (not real: the last one is as good as any)
        log_printf("sync: both go back to the last checkpoint");
        return;
    }
    log_printf("sync: both start the mission again");
    status_set("sync_repair", "both start again from frame %d", level.time / STEP_MS);
    con_exec("fast_restart"); // the game takes the partner along (coopRestart) and gives both a new random seed
}

static void ask_restart(void)
{
    if (!level.live || !*coop_active) { log_printf("sync: starting again works in a mission for two"); return; }
    if (is_host()) { restart_together(); return; }
    if (level.restart_at) return;
    level.restart_at = GetTickCount64();
    repairing = level.differs != 0;
    say("Starting again, together.");
    log_printf("sync: the host is asked to start the mission again");
}

static void look_at_window(ULONGLONG now)
{
    DWORD owner = 0;
    GetWindowThreadProcessId(GetForegroundWindow(), &owner);
    const int front = owner == GetCurrentProcessId();
    if (window.known && front != window.front) window.changes++, window.at = now;
    window.known = 1;
    window.front = front;
}

static void look_after_difference(ULONGLONG now)
{
    // The key counts only while the player is in our window. Read here, not bound in the game: that would stay in his config.cfg.
    const int down = window.front && (GetAsyncKeyState(RESTART_KEY) & 0x8000) != 0;
    const int pressed = down && !key_was_down;
    key_was_down = down;
    if (!level.live) return;
    if (level.restart_at) {
        if (is_host()) {
            if (now - level.restart_at > 10000) level.restart_at = 0; // it did not happen, allow another try
        } else if (now - level.restart_sent > 500) { // until the host starts again, messages can get lost
            const SideHead m = {SIDE_MAGIC, SIDE_VERSION, SIDE_RESTART, 0, 0, level.server_id};
            level.restart_sent = now;
            side_send(&m, sizeof(m));
            if (now - level.restart_at > 10000) level.restart_at = 0;
        }
        return;
    }
    if (!level.differs) return;
    if (pressed) { ask_restart(); return; } // also when only the check number jumped: they may see more than we do
    if (!level.real || now < level.tell_at) return;
    level.tell_at = now + (level.told++ < 3 ? 20000 : 60000);
    say("Your two games are no longer the same.");
    say("Press " RESTART_KEY_NAME " to start again together.");
}

static void send_report(void)
{
    SideReport r = {.head = {SIDE_MAGIC, SIDE_VERSION, SIDE_REPORT, (uint8_t)level.answered, 0, level.server_id}, .start_offset = level.start_offset};
    r.has_first = (level.differs >> D_CHECK) & 1 && level.first.time;
    if (r.has_first) r.first = level.first;
    r.jumps = level.jumps;
    r.last = level.last;
    r.last_size = level.last_size;
    r.sum = level.sum;
    r.run = level.run;
    r.verdict = verdict();
    int32_t t = level.time - (REPORT_STEPS - 1) * STEP_MS;
    if (t <= level.reported) t = level.reported + STEP_MS;
    for (; t <= level.time && r.head.count < REPORT_STEPS; t += STEP_MS) {
        const Step *s = find_step(t);
        if (s) r.step[r.head.count++] = *s;
    }
    if (side_send(&r, (int)(offsetof(SideReport, step) + r.head.count * sizeof(Step)))) level.reported = level.time;
}

static void on_report(const SideReport *r, int size)
{
    if (size < (int)offsetof(SideReport, step) || r->head.count > REPORT_STEPS || size != (int)(offsetof(SideReport, step) + r->head.count * sizeof(Step))) return;
    if (!level.compared) log_printf("sync: the joiner's numbers arrive; his check number started %s", r->start_offset ? "different from ours" : "equal to ours");
    level.start_offset = r->start_offset;
    if (r->start_offset) status_set("sync_start", "different");
    if (r->start_offset && !level.start_written++) write_settings();
    for (int i = 0; i < r->head.count; i++) compare(&r->step[i], r->start_offset); // oldest first
    // The report with the step where he saw it first may have got lost; that step counts, also when we found a later one.
    if (r->has_first && find_step(r->first.time) && (!(level.differs & 1u << D_CHECK) || r->first.time < level.pair[D_CHECK][0].time)) {
        level.differs &= ~(1u << D_CHECK);
        compare(&r->first, r->start_offset);
    }
    const Step *host = find_step(r->last.time);
    if (r->jumps > level.jumps && host) {
        const int again = !level.real && r->last.time > (level.last.time ? level.last.time : r->first.time), alone = r->last.time - level.last.time >= RUN_STEPS * STEP_MS;
        level.jumps = r->jumps; // (between two reports we only hear of the last one)
        if (again) {
            note_jump(&r->last, r->last_size, r->sum, 0);
            log_cause(host, &r->last);
            if (alone) write_down(host->time);
        }
    }
    // Also when the host knows already: after lost reports he has found it in a later step than the one it began in.
    if (r->run > 0 && r->run <= level.time && (!level.real || r->run < level.first_time)) note_run(r->run);
    if (level.compared && !level.differs) status_set("sync", "ok");
    const int32_t newest = r->head.count ? r->step[r->head.count - 1].time : 0;
    if (level.jumps && level.jumps == r->jumps && !level.real && !level.over && newest >= level.last.time + SETTLE_MS && find_step(newest)) note_harmless();
    for (int what = 0; what < D_COUNT; what++) { // again with each report until he knows
        if (!(level.differs & ~(unsigned)r->head.known & 1u << what)) continue;
        SideAnswer a = {.head = {SIDE_MAGIC, SIDE_VERSION, SIDE_ANSWER, (uint8_t)what, 0, level.server_id}, .host = level.pair[what][0], .joiner = level.pair[what][1]};
        side_send(&a, sizeof(a));
        if (what == D_SETTINGS) {
            Setting now[SETTINGS_MAX];
            send_settings(SIDE_VALUES, level.server_id, now, list_settings(now, 1));
        }
    }
    const SideVerdict ours = {{SIDE_MAGIC, SIDE_VERSION, SIDE_VERDICT, 0, 0, level.server_id}, verdict()};
    if (ours.verdict.time && !(level.differs & ~(unsigned)r->head.known) && memcmp(&ours.verdict, &r->verdict, sizeof(Verdict))) side_send(&ours, sizeof(ours));
}

static void on_verdict(const Verdict *v, int size)
{
    if (size != sizeof(SideVerdict) || v->time <= 0 || (unsigned)v->what >= D_COUNT) return;
    if (v->real) { // the host knows better when it began
        level.real = 1;
        level.over = 0;
        level.differs |= 1u << v->what;
        level.first_time = v->time;
        level.first_what = v->what;
        show_sync();
        write_down(v->time);
    } else if (!level.real && !level.over && v->time == level.last.time) note_harmless(); // not when it has jumped again since
}

static void on_answer(const SideAnswer *a, int size)
{
    const int what = a->head.known;
    if (size != sizeof(*a) || what >= D_COUNT || level.answered & 1u << what) return;
    level.answered |= 1u << what;
    difference(what, a->host.time);
    log_printf("sync: the host answers:");
    log_pair(1u << what, &a->host, &a->joiner);
    dump_objects(a->host.time);
    write_down(a->host.time);
}

void sync_on_side(const void *data, int size)
{
    static int wrong_thread;
    union {
        SideHead head;
        SideReport report;
        SideAnswer answer;
        SideVerdict verdict;
        SideSettings settings;
    } m; // a copy: aligned, and it cannot change while it is read
    if (!execute_frame || !data || size < (int)sizeof(SideHead) || size > (int)sizeof(m)) return;
    if (GetCurrentThreadId() != main_thread) {
        if (!wrong_thread++) log_printf("sync: a message came on another thread than the game's main one, not used");
        return;
    }
    memset(&m, 0, sizeof(m));
    memcpy(&m, data, (size_t)size);
    if (m.head.magic != SIDE_MAGIC || m.head.version != SIDE_VERSION) return;
    if (m.head.kind == SIDE_SETTINGS && !is_host()) on_settings(&m.settings, size);
    if (m.head.kind == SIDE_GOT_SETTINGS && is_host() && agreed.number == m.head.server_id && !agreed.arrived++) {
        log_printf("sync: the joiner has our %d changed settings", agreed.count);
        status_set("settings", "%d sent to the partner", agreed.count);
    }
    if (!level.known || m.head.server_id != level.server_id) return;
    if (m.head.kind == SIDE_VALUES && !is_host()) on_values(&m.settings, size);
    if (m.head.kind == SIDE_RESTART && is_host() && level.live && !level.restart_at) {
        log_printf("sync: the joiner asks to start the mission again");
        restart_together();
    }
    if (m.head.kind == SIDE_REPORT && is_host()) on_report(&m.report, size);
    if (m.head.kind == SIDE_ANSWER && !is_host()) on_answer(&m.answer, size);
    if (m.head.kind == SIDE_VERDICT && !is_host()) on_verdict(&m.verdict.verdict, size);
}

// ---- stalls ----

#define BUSY "this copy is busy"

static int partner_is_late(void) // and not this copy
{
    if (*wait_load || paused()) return 0;
    if (is_host()) return *wait_client != 0;
    const int i = *ring_index;
    return !(i >= 0 && i < RING && ring[i].server_id == level.server_id && ring[i].time > *sv_time);
}

static const char *why_waiting(void)
{
    if (*wait_load) return "loading";
    if (paused()) return "this copy is paused";
    return !partner_is_late() ? BUSY : is_host() ? "the joiner's copy is behind" : "no new step from the host";
}

// In true full screen the game loses the graphics device when the player leaves the window, and makes it anew when he comes back (1BC190).
// That takes a second or so, and the other PC waits for it. So the log says which of the two it was.
static const char *window_text(ULONGLONG now, char *text, size_t size)
{
    if (!window.changes) return window.front ? "our window was in front" : "our window was behind another one";
    const int n = _snprintf_s(text, size, _TRUNCATE, "our window %s %llu ms ago", window.front ? "came to the front" : "went behind another one", now - window.at);
    if (n > 0 && window.changes > 1) _snprintf_s(text + n, size - (size_t)n, _TRUNCATE, " (%d changes)", window.changes);
    return text;
}

static const char *display_mode(void) // only read. "fullscreen", "windowed (no border)" or "windowed"
{
    for (int i = 0; pool_standard && pool_count && i < *pool_count; i++) {
        const Dvar *d = setting_at(i);
        if (!d->name || strcmp(d->name, "r_displayMode")) continue;
        int32_t count;
        const char *const *list;
        memcpy(&count, d->limits, sizeof(count)), memcpy(&list, d->limits + 8, sizeof(list));
        return d->type == T_ENUM && list && d->value[0] >= 0 && d->value[0] < count && list[d->value[0]] ? list[d->value[0]] : "?";
    }
    return "?";
}

static void stall_ends(ULONGLONG now, int silence)
{
    char about_window[100];
    const ULONGLONG gap = now - last_step_at;
    if (gap <= STALL_MS) return;
    level.stalls++;
    level.stall_ms += gap;
    if (last_game_frame_at && now - last_game_frame_at > longest_game_frame) longest_game_frame = now - last_game_frame_at; // the one we are in
    if (level.stalls <= 100 || gap > 1000)
        log_printf("sync: stall of %llu ms before level time %d: %s; longest time between two game frames of this copy %llu ms; %s; display mode %s; longest silence of the partner %d ms",
                   gap, level.time, stall_reason ? stall_reason : BUSY, longest_game_frame, window_text(now, about_window, sizeof(about_window)), display_mode(), silence);
    status_set("stalls", "%u", level.stalls);
    status_set("stall_ms", "%llu", level.stall_ms);
}

static void level_pauses_here(const char *why)
{
    if (!level.live) return;
    level.live = 0;
    stall_open = 0;
    steps_flush();
    status_set("sync_frames", "%u", level.frames);
    log_printf("sync: level %d %s at level time %d: %u steps, %u stalls (%llu ms), %s", level.server_id, why, level.time, level.frames, level.stalls, level.stall_ms,
               level.real ? "the copies DIFFER" : level.differs ? "only the check number differed" : is_host() && !level.compared ? "never compared: no numbers from the joiner" : "no difference found");
}

static void watch(ULONGLONG now)
{
    if (last_game_frame_at && now - last_game_frame_at > longest_game_frame) longest_game_frame = now - last_game_frame_at;
    last_game_frame_at = now;
    if (!level.live) return;
    if (!running()) { level_pauses_here("is over"); return; }
    if (*wait_load || *server_id != level.server_id) { level_pauses_here("waits for loading"); return; }

    const ULONGLONG gap = now - last_step_at;
    if (gap > STALL_MS) {
        const char *why = why_waiting();
        if (!stall_reason || strcmp(stall_reason, BUSY) == 0) stall_reason = why; // the first real reason
        if (gap > 1000 && !stall_open) {
            stall_open = 1;
            log_printf("sync: no step for %llu ms: %s", gap, stall_reason);
        }
    }

    // The pause trap: a paused copy runs no steps and sends no inputs, so the other one stands still too, and after 60 s
    // the game ends the session. The game's own menus don't pause in co-op (83AE0), so this should not happen.
    if (!paused()) paused_since = 0;
    else if (!paused_since) {
        paused_since = now;
        log_printf("sync: this copy got paused at level time %d", level.time);
    } else if (now - paused_since > PAUSE_MS) {
        log_printf("sync: still paused after %llu ms, which stops the other player too: ending the pause", now - paused_since);
        status_set("sync_pause", "ended at frame %d", level.time / STEP_MS);
        dvar_set("cl_paused", "0");
        paused_since = 0;
    }
}

// ---- what we wait for, on this PC's screen ----

// No step runs, so nothing of the mission can write (the clock of its texts stands still as well: a "bold" text would come and never go).
// But the game goes on drawing. In every picture it asks whether to write its own "waiting for other player", which it only does while
// loading. We answer the same as before, and write our line when a step is late because of the other PC. Nothing in the mission changes.
static const char *waiting_text(ULONGLONG now)
{
    if (!level.live || !running() || *server_id != level.server_id || now - last_step_at < WAIT_TOLD_MS || !partner_is_late()) return NULL;
    return lan_silence(NULL) >= WAIT_TOLD_MS ? "The connection is slow ..." : "Waiting for the other PC ...";
}

static float my_wait_warning(int local_client)
{
    enum { FONT = 9, CENTRE = 2, TOP = 1, SHADOW = 3 }; // the font and the size of the game's own line
    static const float white[4] = {1, 1, 1, 1}, scale = 0.4f;
    const char *text = waiting_text(GetTickCount64());
    const void *screen = text ? screen_of(local_client) : NULL;
    void *font = screen ? font_of(screen, FONT, scale) : NULL;
    if (font) draw_text(screen, text, INT32_MAX, font, (float)-text_width(text, 0, font, scale) / 2, 60, CENTRE, TOP, scale, white, SHADOW);
    return wait_warning(local_client);
}

// ---- each step ----

static const Frame *find_frame(int server, int time)
{
    for (int i = 0; i < RING; i++)
        if (ring[i].time == time && ring[i].server_id == server) return &ring[i];
    return NULL;
}

static void new_level(int server, int time)
{
    level_pauses_here("ends");
    memset(&level, 0, sizeof(level));
    memset(history, 0, sizeof(history));
    memset(object_history, 0, sizeof(object_history));
    changes = 0;
    if (!loading) calls = calls_add = 0; // a checkpoint: the calls in memory are from the game that is over
    loading = drift = 0;
    level.known = 1;
    level.server_id = server;
    level.reported = time - STEP_MS;
    guarding = 1;
    status_set("sync", is_host() ? "waiting for the joiner's numbers" : "ok");
    status_set("sync_jumps", "0");
    status_set("stalls", "0");
    status_set("stall_ms", "0");
}

// Joiner: the host's number moved away from ours in the step before, by so much.
static void check_number_jumped(const Step *s, uint32_t size, uint32_t host)
{
    char text[640];
    const int first = !(level.differs & 1u << D_CHECK), alone = s->time - level.last.time >= RUN_STEPS * STEP_MS;
    int jumps = 0, oldest = 0;
    for (int i = 0; i < RUN_STEPS; i++)
        if (level.jumped >> i & 1) jumps++, oldest = i;
    if (!level.run && jumps >= RUN_JUMPS) level.run = s->time - oldest * STEP_MS;
    if (level.real) level.apart += size;
    else *(uint32_t *)check_number += size;
    level.jumps++;
    if (first) {
        level.first = *s;
        log_printf("sync: FIRST DIFFERENCE in check number at level time %d (frame %d), so it happened in the step before: host %08x, ours %08x", s->time,
                   s->time / STEP_MS, host, s->check);
        log_printf("sync:   our copy: %s", describe(s, text, sizeof(text)));
        log_printf("sync:   host minus joiner: %s", size_text(size, text, sizeof(text)));
    }
    if (level.real && !first) return;
    note_jump(s, size, first || level.over ? size : level.sum + size, first);
    if (!level.real && level.run) note_run(level.run);
    else if (first || alone) write_down(s->time);
    else return;
    send_report();
}

static void before_step(int server, int time)
{
    const ULONGLONG now = GetTickCount64();
    const Frame *f = find_frame(server, time);
    char text[640];
    if (!f || !f->data || f->size < 13 || *(const int32_t *)f->data != server) {
        log_printf("sync: no usable bundle for level time %d, server id %d", time, server);
        return;
    }
    const int first = !level.known || server != level.server_id || time <= level.time;
    int silence;
    lan_silence(&silence); // since the last step; asked in every step, for it begins anew
    look_at_window(now);
    if (first) new_level(server, time);
    else if (level.live) stall_ends(now, silence);
    if (now - window.at > WINDOW_MARGIN) window.changes = 0;
    level.live = 1;
    level.time = time;
    level.frames++;
    last_step_at = now;
    longest_game_frame = 0;
    stall_open = 0;
    stall_reason = NULL;

    Step *s = &history[(time / STEP_MS) % HISTORY];
    take_step(s, time);
    take_objects(time);
    take_changes(time, first);
    take_state(time);
    steps_line(s);

    const uint32_t host = *(const uint32_t *)(f->data + 4), offset = host - s->check;
    if (first) {
        level.start_offset = offset;
        log_printf("sync: level %d starts at level time %d as %s: %s", server, time, is_host() ? "host" : "joiner", describe(s, text, sizeof(text)));
        if (offset) log_printf("sync: the check numbers differ from the start (host %08x, ours %08x): other scripts, settings or seed while loading", host, s->check);
        status_set("sync_start", offset ? "different" : "same");
        if (offset && !is_host()) write_settings(); // what the scripts read while loading is in there
    }
    if (is_host()) {
        if (offset && !level.host_mismatch++) log_printf("sync: our own check number is not the one in our bundle (%08x, %08x): this watcher is wrong", host, s->check);
    } else {
        const uint32_t size = offset - level.start_offset - level.apart;
        level.jumped = level.jumped << 1 | (size != 0);
        if (size) check_number_jumped(s, size, host);
        if (time - level.reported >= REPORT_STEPS * STEP_MS) send_report();
    }
    if (level.frames == 1 || level.frames % 100 == 0) status_set("sync_frames", "%u", level.frames);
    if (repairing && !level.restart_at && level.frames >= 100) { // in the new level, after 5 s: enough to see a cause that is still there
        repairing = 0;
        status_set("sync_repair", level.real ? "different again after the restart" : "the same again after the restart");
        if (!level.real) say("Both games are the same again.");
    }
}

static void my_execute_frame(int server, int time)
{
    if (*coop_active) before_step(server, time);
    if (*coop_active && drift) *(uint32_t *)check_number += HASH_FACTOR;
    execute_frame(server, time);
}

void sync_note_text(int client, const char *text) // it runs in a step, on both PCs
{
    if (execute_frame && *coop_active && level.live) note(level.time, PLAYER_TEXT, client, 0, NULL, text);
}

// ---- a mission out of a running one ----

// Text commands (`cmd ...`, key notifies "n 12") have running numbers in three places: with the one who sends them (64C6D4), in the
// list of what has arrived (24A3350), and with the one who runs them (252CC50). The start of a level sets the first and the third to
// 0 (7FE30, 2637B4). The list is emptied by Coop_ResetSync only, and "map" calls that only when no level ran before (26B354),
// because the game itself always goes back to the lobby between two missions. We go from one straight into the next. Then the list
// still ends with the old mission's number: the host's first text is lost, and his second one arrives as number 2 where 1 is
// expected, which ends the session with EXE_LOSTRELIABLECOMMANDS (seen 2026-12-23). The joiner's old texts all run a second time.
// The host's movement is in that list as well. New commands with a lower time than the last old one are left out (266431), so he
// could not move until the new mission had run for longer than the old one.
//
// So we call the same function at the same place. It also takes back the "I have loaded" that the joiner says too early, while the
// old level still runs; he says it again when it is true.
static void my_server_starts(void)
{
    const int from_a_level = running();
    server_starts();
    if (!from_a_level) return; // the game does it itself, a few lines further on
    reset_sync();
    if (!is_host()) {
        // The old server id counts until the new level is loaded (26B4FF). A late bundle of the old mission would go into the empty
        // list and end the waiting for the host (266E45). Nothing is newer than this entry, and it goes out of use with the id.
        Frame *last = (Frame *)&ring[*ring_index];
        last->time = INT32_MAX;
        last->server_id = *server_id;
    }
    log_printf("sync: from one mission into the next: the numbers of the text commands start again");
}

// ---- module ----

// Tests only (dev = 1): makes this copy differ from the other one on purpose.
static void test_command(void)
{
    const char *what = con_argc() > 1 ? con_argv(1) : "";
    if (!strcmp(what, "random")) *(uint32_t *)random_seed = *random_seed * 0x343FD + 0x269EC3; // one draw more than the other PC
    else if (!strcmp(what, "fma") && uses_fma) *uses_fma = !*uses_fma;
    else if (!strcmp(what, "rounding")) _mm_setcsr(NORMAL_MATH | 0xE040); // down, and very small numbers become 0
    else if (!strcmp(what, "check")) *(uint32_t *)check_number += 99 * HASH_FACTOR; // one jump: the players must not be told
    else if (!strcmp(what, "drift")) drift = !drift;                                // a jump in every step: they must
    else { log_printf("use: cw3_sync_test random | check | drift | fma | rounding"); return; }
    log_printf("sync: test at level time %d: %s changed on this PC (FMA is now %d)", level.time, what, uses_fma ? *uses_fma : -1);
}

static int redirect(const char *name, uint32_t rva, const char *bytes, void *mine, void **original)
{
    void *site = game_at(name, rva, bytes);
    const HookResult r = site ? hook_call_site(name, site, mine, original) : HOOK_E_ADDRESS;
    if (r != HOOK_OK) log_printf("sync: %s is left as it was: %s", name, hook_result_text(r));
    return r == HOOK_OK;
}

// What keeps the copies equal. Each part works without the others.
static void install_equal(void)
{
    // Written once, at 3B6591, by the program's own start-up, which is over by now. Eleven functions read it and nothing else does.
    uses_fma = game_data_at("math switch", 0x3B6591, "44 89 05 78 EB 07 04");
    if (uses_fma) {
        log_printf("sync: this processor %s; both PCs calculate without it", *uses_fma ? "has FMA" : "has no FMA");
        *uses_fma = 0;
    }
    status_set("math", uses_fma ? "the same on every processor" : "NOT the same on every processor");

    pool_standard = game_data_at("settings", 0x2C50E6, "48 8D 1D 43 EB 3C 02");
    pool_count = game_data_at("number of settings", 0x2C50D5, "8B 05 15 6B 3C 02");
    void *step = game_at("G_RunFrame", 0x137BD0, "48 89 5C 24 08 48 89 6C 24 18 48 89 74 24 20 89 54 24 10 57 41 54 41 55 41 56 41 57 48 83 EC 30");
    int ok = 0;
    if (pool_standard && pool_count && step) {
        const HookResult r = hook_install("G_RunFrame", step, (void *)my_run_frame, (void **)&run_frame);
        if (r != HOOK_OK) log_printf("sync: G_RunFrame: %s", hook_result_text(r));
        else ok = redirect("Dvar_ResetAll at the level start", 0x1354BC, "E8 DF FB 18 00", (void *)my_reset_settings, (void **)&reset_settings);
    }
    status_set("settings", ok ? "ready" : "NOT kept equal");

    wide_screen = game_data_at("wideScreen", 0x23DAF2, "48 89 05 FF DE CB 01");
    static const struct { const char *name; uint32_t rva; const char *bytes; } reader[] = {
        {"getdvar", 0x14A062, "E8 D9 FF 11 00"}, {"getdvarint", 0x14A0E2, "E8 59 FF 11 00"},
        {"getdvarfloat", 0x14A162, "E8 D9 FE 11 00"}, {"getdvarvector", 0x14A1E3, "E8 58 FE 11 00"}};
    for (int i = 0; i < ARRAYSIZE(reader); i++) redirect(reader[i].name, reader[i].rva, reader[i].bytes, (void *)my_script_setting, (void **)&script_setting);
    // The next call after the one that adds the value to the check number (1580A9), in the same function, with nothing in between. It
    // gets the same text and the name as well: rcx = name, rdx = text.
    hash_on = game_data_at("check number switch", 0x2654E0, "80 3D 91 5F 24 02 00");
    redirect("setsaveddvar", 0x1580BC, "E8 CF D8 16 00", (void *)my_set_saved, (void **)&set_saved);

    *(void **)&bold_message = game_at("CG_BoldGameMessage", 0x498D0, "48 83 EC 38 48 8B 05 95 36 5E 00 45 33 C9 44 89 44 24 28 44 8B 40 10");
}

// Without it nobody reads what the game waits for, and all else is the same.
static void install_waiting_text(void)
{
    *(void **)&screen_of = game_at("place of the screen", 0x8D8F0, "8B 0D 86 9B 68 00 85 C9 74 11 83 E9 01 74 0C 48");
    *(void **)&font_of = game_at("font", 0x29B4A0, "40 53 48 83 EC 30 0F 29 74 24 20 0F 28 F2 48 8B D9 83 FA 02");
    *(void **)&text_width = game_at("width of a text", 0x29FB10, "48 89 5C 24 08 48 89 74 24 10 57 48 83 EC 30 48 8B F1 0F 29 74 24 20");
    *(void **)&draw_text = game_at("drawing a text", 0x29A2B0, "48 89 5C 24 08 48 89 6C 24 10 48 89 74 24 18 57 48 83 EC 70 F3 0F 10 8C 24 C0 00 00 00");
    const int ok = screen_of && font_of && text_width && draw_text &&
                   redirect("Coop_WaitWarning", 0x3A357, "E8 C4 C6 22 00 0F 28 F0 0F 2E F7 7A 06", (void *)my_wait_warning, (void **)&wait_warning);
    if (!ok) log_printf("sync: no line on the screen when the other PC is late");
}

// Works without the watcher. Without this, the second text command after a change of missions ends the session.
static void install_next_mission(void)
{
    *(void **)&reset_sync = game_at("Coop_ResetSync", 0x267740, "40 53 48 83 EC 20 33 DB 89 1D 3E B7 23 02 88 1D");
    const int ok = reset_sync && ring && ring_index && server_id && coop_active && coop_host && sv_running &&
                   redirect("server start", 0x26B336, "E8 D5 32 FD FF", (void *)my_server_starts, (void **)&server_starts);
    status_set("next_mission", ok ? "ready" : "NOT safe");
    if (!ok) log_printf("sync: after a change of missions the session can end with EXE_LOSTRELIABLECOMMANDS");
}

static void install(void)
{
    main_thread = GetCurrentThreadId();
    if (_stricmp(cfg_str("role", "off"), "off") == 0) return;
    dev = cfg_int("dev", 0);

    void *target = game_at("Coop_ExecuteFrame", 0x2688B0, "89 54 24 10 56 41 55 48 81 EC 48 04 00 00");
    ring = game_data_at("Coop_frameRing", 0x2688C7, "48 8D 15 C2 A5 23 02");
    ring_index = game_data_at("Coop_frameRingIndex", 0x266160, "48 63 05 19 CD 23 02");
    check_number = game_data_at("Coop_stateHash", 0x2654E9, "8B 05 9D D9 23 02 69 C9 E7 0A 00 00");
    random_seed = game_data_at("G_randomSeed", 0x16BE2D, "89 0D 2D BB 35 00 C3");
    entities = game_data_at("g_entities", 0x11F860, "48 8D 05 89 84 E3 00 48 03 D8");
    entity_count = game_data_at("g_entity_count", 0x135344, "8B 05 F6 B8 00 01");
    server_id = game_data_at("coop_serverId", 0x26617F, "8B 05 3F 54 2C 02");
    sv_time = game_data_at("sv_time", 0x26618E, "3B 0D 9C D7 2D 02");
    coop_active = game_data_at("coop_isActive", 0x120484, "80 3D 21 42 52 00 00");
    coop_host = game_data_at("coop_isHost", 0x120496, "80 3D 36 A9 35 02 00");
    wait_client = game_data_at("Coop_waitingForClient", 0x265A20, "80 3D 64 D4 23 02 00");
    wait_load = game_data_at("Coop_waitingForLoad", 0x265A2C, "0F B6 05 57 D4 23 02");
    weapon_table = game_data_at("weapon table", 0x21150, "48 8D 1D 89 75 4C 00");
    cl_paused = game_data_at("cl_paused", 0x26BA5F, "48 8B 05 42 FD C8 01 83 78 10 00");
    sv_running = game_data_at("sv_running", 0x26B976, "48 8B 05 03 FE C8 01");
    install_next_mission();
    if (!target || !ring || !ring_index || !check_number || !random_seed || !entities || !entity_count || !server_id || !sv_time || !coop_active || !coop_host ||
        !wait_client || !wait_load || !weapon_table || !cl_paused || !sv_running) {
        log_printf("sync: off, an address is not confirmed");
        status_set("sync", "off");
        return;
    }
    const HookResult r = hook_install("Coop_ExecuteFrame", target, (void *)my_execute_frame, (void **)&execute_frame);
    if (r != HOOK_OK) {
        execute_frame = NULL;
        log_printf("sync: off, %s", hook_result_text(r));
        status_set("sync", "off");
        return;
    }
    // The diary. Without it the watcher works as well.
    slot_used = game_data_at("objects in use", 0x137BF7, "48 8D 3D B2 25 01 01");
    *(void **)&string_text = game_at("SL_ConvertToString", 0x255A60, "85 C9 74 12 48 8B 05 9D A4 DC 01 48 83 C0 04");
    if (dev && cfg_int("sync_state", 0)) {
        level_locals = game_data_at("level", 0x16CBB1, "48 8D 05 78 40 FD 00");
        states = level_locals ? malloc((size_t)STATES * STATE_BYTES) : NULL;
        log_printf("sync: everything of the last %d steps is kept for a test: %s", STATES, states ? "yes" : "no");
    }
    if (cfg_int("sync_log", dev)) {
        static const char columns[] = "server_id,time,check,random,settings,objects,host_health,host_weapon,host_x,host_y,host_z,joiner_health,joiner_weapon,joiner_x,joiner_y,joiner_z,slots,script\n";
        steps_file = open_file(L"sync-steps.csv", CREATE_ALWAYS);
        memcpy(steps_text, columns, sizeof(columns) - 1);
        steps_used = sizeof(columns) - 1;
    }
    wchar_t old[MAX_PATH * 2];
    if (mod_path(old, ARRAYSIZE(old), L"sync-objects.csv")) DeleteFileW(old); // ours, from the last run
    if (mod_path(old, ARRAYSIZE(old), L"sync-changes.csv")) DeleteFileW(old);
    if (mod_path(old, ARRAYSIZE(old), L"sync-settings.csv")) DeleteFileW(old);
    if (mod_path(old, ARRAYSIZE(old), L"sync-state.bin")) DeleteFileW(old);
    install_equal();
    install_waiting_text();
    con_command("cw3_restart", ask_restart);
    if (dev) con_command("cw3_sync_test", test_command);
    status_set("sync", "waiting for a level");
    log_printf("sync: watching");
}

static void frame(void)
{
    if (!execute_frame) return;
    const ULONGLONG now = GetTickCount64();
    normal_math(); // loading calculates too
    look_at_window(now);
    watch(now);
    look_after_difference(now);
    if (own_count && !*coop_active) give_own_back();
    if (pool_standard && pool_count && !level.live && !running()) offer_settings(now);
}

static void stop(void)
{
    if (execute_frame) level_pauses_here("ends with the game");
    give_own_back();
    steps_flush();
    write_rest();
}

const cw3_module mod_sync = {"sync", install, frame, stop};
