// Saves, failing and the next mission in a co-op session. Addresses and reasons: docs/re/SAVES-MISSIONS.md.
//
// 1. Nothing of the player's own is written while a session is on: no checkpoint file, no "last save" name, no profile
//    (settings_c/settings_s), no .stat file, no achievement. Checkpoints stay in memory. What the session changed in the
//    profile and the statistics in memory is put back when it ends, so a later write cannot carry it to the disk.
//    Steam's cloud is not written at all while the mod is on.
// 2. Checkpoints: both PCs save in the same step, each its own copy in memory. Once both have told each other that theirs is
//    from the same step of the same game, both can load it together. The way is that of MW2 Enhanced v1.7.5 (MIT, see
//    THIRD-PARTY.md); the message is the game's own coopRestart, whose seed says which checkpoint is meant.
//    One that fits into the memory of only one PC never counts, the scripts of both PCs hear the same about it, and the last one that
//    both have stays.
// 3. A campaign mission fails when a script says so or when no player is alive. That is decided in game time, in the same
//    step on both PCs. The host then loads the checkpoint, or restarts the level when there is none, and the joiner follows.
// 4. When a campaign mission ends, both PCs start the next one in the same step.
// Normal Spec Ops missions (maps called so_...) keep the game's own summary and restart; only 1 applies to them.
//
// Console, in a level: cw3_next [mission] [start point]   ends the mission now and goes to that one (default: the next one)
//                      cw3_fail         fails the mission now
//                      cw3_back         back to the last checkpoint, both players
// With dev = 1:        cw3_checkpoint   makes a checkpoint now       cw3_god 0|1   nobody dies
// All travel as a player's text command, so both PCs run them in the same step. It is enough to type them on one PC.
#include "mod.h"
#include "session.h"
#include "missions.h"
#include "sync.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define PLAYERS 2
#define SLOT_SIZE 0x2670
#define ENTITY_SIZE 0x2A0
#define PROFILE_SIZE 0x717C
#define STATS_OFFSET 0x2005 // a checksum and the statistics, as they are written to the .stat file
#define STATS_SIZE 0x2000
#define FAIL_DELAY 3000     // ms of game time between failing and the restart
#define FAIL_RETRY 10000    // the host asks again when nothing happened
#define AGREE_WAIT 1500     // and waits this long for the partner's word about a checkpoint
#define QUICK_FAIL 5000     // failing so soon after a checkpoint, six times in a row: it is no good, start the mission again
#define QUICK_FAILS 6
#define FOLLOW_AFTER 3000   // ms on the clock: the host has gone to the next mission and this PC has not

enum { GAME_MODE_SP = 1, GAME_MODE_SO = 2 };

typedef struct { char head[0x10]; union { int i; const char *s; } value; } dvar_head; // the start of a game setting

// Data of the game
static const volatile uint8_t *coop_on, *is_host;
static const char *slots;           // per player: 0 = empty
static const char *health;          // of player 1; player 2's is ENTITY_SIZE further
static dvar_head **game_mode, **map_name;
static const int *client_state;     // 0 = no level
static const int *server_id;        // 10h more with each map, the last digit counts restarts and loads
static uint32_t *seed;              // of both PCs' random numbers; travels with coopRestart
static const uint8_t *asked_by_partner; // coopRestart has arrived, "fast_restart" is on its way
static const uint32_t *state_hash;  // the game's own running number over what happens in the level
static struct { int time, server_id; char message[40]; } *frame_ring; // the host's frames, one per game step; the joiner has them too
_Static_assert(sizeof(*frame_ring) == 0x30, "one entry of the list of frames");
static const int *newest_frame;     // index in frame_ring
static char **committed_slot;       // the checkpoint that counts, one of two memory slots
static char **current_slot;         // the other one: the next checkpoint is written into it
static char *guest_profile;         // stands in for the profile of the player at the other PC
static const int *level_time;       // ms, in steps of 50; starts again with each level and restart
static int *exit_requested, *exit_success, *exit_failed, *exit_time, *exit_fade, *reload_time;
static char *next_map;              // 64 characters
static char *profile, *stats;

// Functions of the game
static void (*check_exit)(void);
static void (*mission_failed_effects)(void), (*player_dead_effects)(void);
static void (*load_last_save)(int keep, int restart_if_none);
static void (*fast_restart)(void);
static void (*launch_map)(int local_client);
static void (*client_command)(int client, const char *text);
static char (*saves_stay_in_memory)(const char *name);
static void (*set_last_save_name)(const char *name);
static void (*write_profile)(int controller);
static char (*write_stats)(int storage, const char *name, const void *data, int size);
static void (*unlock_achievement)(const char *name);
static void *(*profile_value)(void *out, int controller, const char *field), *(*guest_value)(void *out, const char *field);
static char (*fill_slot)(const char *request, int map_checksum, char *slot);
static char (*commit_later)(char *slot, int id), (*commit_at_once)(char *slot); // make the slot just written the one that counts
static void (*map_restart)(int from_save, int full);
static int (*add_pending_save)(const char *name, const char *text, const char *picture, int type, int flags, uint8_t quiet);
static void (*send_launch)(void);
static void (*on_launch)(int client, void *from, void *msg);
static int (*MSG_ReadByte)(void *msg), (*MSG_ReadLong)(void *msg);
static char *(*MSG_ReadString)(void *msg, char *out, int size);

static int pretend; // dev only, saves_test = 1: act as in a session with one copy

static struct { int copied, held; char profile[PROFILE_SIZE], stats[STATS_SIZE]; } own; // the player's own values from before the session
static struct { int saves, names, profiles, stats, cloud, achievements; } kept_back;
static struct { int last_step, id, seen_alive, failed_at, fail_at, asked_at, by_hand, leaving, asked_next; } level; // of the running level, since its last start or load
static char next_start[64]; // for go_to_next: start point, with "prologue:" in front when it is that

static int in_session(void) { return pretend || (coop_on && *coop_on); }
static int guarded(void) { return own.held || in_session(); } // until the player's own values are back, too

static const char *current_map(void)
{
    const char *name = map_name && *map_name ? (*map_name)->value.s : NULL;
    return name ? name : "";
}

static int campaign_session(void) { return in_session() && *current_map() && _strnicmp(current_map(), "so_", 3); }

// ---- 1. the player's own files ------------------------------------------------------------------

static void note_kept_back(int *count)
{
    ++*count;
    status_set("saves_kept_back", "checkpoints %d, save names %d, profile %d, statistics %d, cloud %d, achievements %d", kept_back.saves, kept_back.names,
               kept_back.profiles, kept_back.stats, kept_back.cloud, kept_back.achievements);
}

static char saves_stay_in_memory_hook(const char *name)
{
    if (!guarded()) return saves_stay_in_memory(name);
    note_kept_back(&kept_back.saves);
    return 1;
}

static void set_last_save_name_hook(const char *name)
{
    if (!guarded()) set_last_save_name(name);
    else note_kept_back(&kept_back.names);
}

static void write_profile_hook(int controller)
{
    if (!guarded()) write_profile(controller);
    else note_kept_back(&kept_back.profiles);
}

// The only place that writes to Steam's cloud (storage 1); any other storage is <name>.stat in players2.
// The cloud belongs to the player's Steam account, not to this folder: with the mod on it is never written, session or not.
static char write_stats_hook(int storage, const char *name, const void *data, int size)
{
    if (storage != 1 && !guarded()) return write_stats(storage, name, data, size);
    note_kept_back(storage == 1 ? &kept_back.cloud : &kept_back.stats);
    return 1; // "written", or the game would try again
}

// The only place that unlocks one. A mission played by two, perhaps started in the middle, is not the player's own achievement.
static void unlock_achievement_hook(const char *name)
{
    if (!guarded()) { unlock_achievement(name); return; }
    log_printf("saves: achievement %s is not unlocked in a co-op session", name ? name : "?");
    note_kept_back(&kept_back.achievements);
}

// The mission scripts read player one's profile. On the partner's PC that is a stand-in which knows only a part of it, so the
// scripts would go different ways on the two PCs. (The game exchanges what Spec Ops needs, 89120.) So both start alike:
// progress is set to that of a new profile on both, for the time of the session, and three controller settings read as the
// stand-in's. Field positions from the game's table 3F67E0, the values of a new profile from 8C760.
static void even_out_profiles(void)
{
    char *const both[] = {profile, guest_profile};
    for (int i = 0; i < 2 && profile && guest_profile; i++) {
        both[i][0x41] = 1;                               // hasEverPlayed_SP
        *(int *)(both[i] + 0x2904) = 0;                  // cheatPoints: intel found
        both[i][0x2991] = 0;                             // highestMission
        memset(both[i] + 0x2993, '0', 50);               // missionHighestDifficulty: one digit per mission
        memset(both[i] + 0x2993 + 50, 0, 0x40 - 50);
    }
}

static void *profile_value_hook(void *out, int controller, const char *field)
{
    if (guest_value && campaign_session() && (!_stricmp(field, "viewSensitivity") || !_stricmp(field, "autoAim") || !_stricmp(field, "canSkipOffensiveMissions")))
        return guest_value(out, field);
    return profile_value(out, controller, field);
}

static void copy_own(void)
{
    if (profile) memcpy(own.profile, profile, PROFILE_SIZE);
    if (stats) memcpy(own.stats, stats + STATS_OFFSET, STATS_SIZE);
    own.copied = 1;
}

static void put_own_back(void)
{
    const int changed = (profile && memcmp(own.profile, profile, PROFILE_SIZE)) + 2 * (stats && memcmp(own.stats, stats + STATS_OFFSET, STATS_SIZE));
    if (profile) memcpy(profile, own.profile, PROFILE_SIZE);
    if (stats) memcpy(stats + STATS_OFFSET, own.stats, STATS_SIZE);
    own.held = 0;
    log_printf("saves: the session changed %s in memory, put back", changed == 3 ? "profile and statistics" : changed == 2 ? "the statistics" : changed ? "the profile" : "nothing");
    status_set("saves", "session over, your own values are back");
}

// ---- 2. checkpoints -----------------------------------------------------------------------------

// The game has two memory slots of 1 MB. It writes a checkpoint into the one that does not count, and "commits" it later, or at once:
// then the two change places. A slot: 480h bytes about the checkpoint, where its 1 MB is, and what state it is in.
enum { SLOT_ID = 0x0C, SLOT_USED = 0x44C, SLOT_ABOUT = 0x480, SLOT_ROOM = 0x480, SLOT_OVERFLOW = 0x4B5, SLOT_STATE = 0x4C0, ROOM = 0x100000 };
enum { EMPTY = 0, WRITTEN = 2, COMMITTED = 3 }; // SLOT_STATE
enum { REQUEST_TITLE = 0x40, REQUEST_ID = 0x180 };

typedef struct {
    char *slot;
    int time, size, level_id; // size 0 = nothing for us
    uint32_t hash;
    int no_good;              // did not fit, or came after the games had parted: it must never count, see fill_slot_hook
} Checkpoint;

static struct {
    int works;                // all parts are there
    Checkpoint in[2];         // what the game's two memory slots hold
    struct { int id, time; uint32_t hash; } said[PLAYERS], told; // what each player has reported, and what this PC did
    struct { int time; uint32_t hash; } agreed; // the last one that both have reported: the same on both PCs in every step. time 0 = none
    Checkpoint copy;          // this PC's own copy of that one, in the two below; no slot
    int load;                 // the next restart that this PC starts is a load
    int loaded, quick_fails;  // host: the last one loaded, and how often in a row it led to a quick end
    unsigned turn;
} checkpoints;
static char copy_about[SLOT_ABOUT], copy_data[ROOM];

static int level_number(void) { return *server_id & 0xF0; } // the same for all restarts of a level
static int number_at(const char *p, int offset) { return *(const int *)(p + offset); }

static void forget_checkpoints(void)
{
    memset(checkpoints.in, 0, sizeof(checkpoints.in));
    memset(&checkpoints.agreed, 0, sizeof(checkpoints.agreed));
    memset(&checkpoints.copy, 0, sizeof(checkpoints.copy));
    checkpoints.loaded = checkpoints.quick_fails = 0;
}

static Checkpoint *entry_of(const char *slot)
{
    Checkpoint *in = checkpoints.in;
    return in[0].slot != slot && (in[1].slot == slot || in[0].slot) ? &in[1] : &in[0];
}

// The game has just written everything into a memory slot. That happens between two steps, so in the same place on both PCs.
// The one from the start of a level does not count: starting again does the same and is known to work with two players.
//
// A checkpoint can be no good on ONE PC: it is packed and holds what that PC shows and plays, so the two sizes differ and only one of
// them may fit. And after the two games have parted (sync.c) a new one is worth nothing, but the PCs learn of that in different steps.
// The scripts must not notice. They ask three things (issavesuccessful 15B680, commitwouldbevalid 15B760, commitsave 15B6C0), and one PC
// whose script waits for ever while the other one's goes on is the end of the session. So the slot looks to them as if all had gone well,
// here on both PCs alike, and only the last step is left out: it never becomes the one that counts (see left_out).
static char fill_slot_hook(const char *request, int map_checksum, char *slot)
{
    const char ok = fill_slot(request, map_checksum, slot);
    Checkpoint *c = entry_of(slot);
    memset(c, 0, sizeof(*c)); // also when the player is alone: what we thought of this slot is over
    if (!checkpoints.works || !campaign_session()) return ok;
    const int level_start = !strcmp(request + REQUEST_TITLE, "Start Level Save"); // the text that comes with it, 26B5DB
    const int parted = level_start ? 0 : sync_differs_since(), size = number_at(slot, SLOT_USED);
    *c = (Checkpoint){slot, *level_time, ok && !parted && !level_start ? size : 0, level_number(), *state_hash, !ok || parted};
    if (!c->no_good) {
        log_printf("checkpoint: saved%s at %d ms, %d of 1024 KB, state %08x", level_start ? " (start of the level, not used)" : "", c->time, (size + 1023) / 1024, c->hash);
        return ok;
    }
    if (parted) log_printf("checkpoint: none at %d ms, the two games differ since %d ms; the last good one stays", c->time, parted);
    else log_printf("checkpoint: none at %d ms, the game could not write it on this PC (more than 1024 KB?); the last good one stays", c->time);
    memcpy(slot + SLOT_ID, request + REQUEST_ID, sizeof(int));
    *(int *)(slot + SLOT_STATE) = WRITTEN;
    slot[SLOT_OVERFLOW] = 0;
    return 1;
}

// A slot that is no good is to be committed. For the scripts that is done, but the two slots keep their places. "Empty" is as good as
// "committed" for the game's questions, and nothing writes an empty one to the disk (179560).
static int left_out(char *slot)
{
    const Checkpoint *c = entry_of(slot);
    if (c->slot != slot || !c->no_good || number_at(slot, SLOT_STATE) != WRITTEN) return 0;
    *(int *)(slot + SLOT_STATE) = EMPTY;
    return 1;
}

static char commit_later_hook(char *slot, int id) { return left_out(slot) ? 1 : commit_later(slot, id); } // the script's commitsave()

// The script's savegame(). The game's function first notes that such a one came in between, which commitwouldbevalid() looks at. The rest
// it only does for a slot that waits, and this one no longer does.
static char commit_at_once_hook(char *slot)
{
    const int out = left_out(slot);
    return commit_at_once(slot) || out;
}

// The one the game would load now, if it belongs to this level.
static const Checkpoint *own_checkpoint(void)
{
    const char *slot = checkpoints.works ? *committed_slot : NULL;
    for (int i = 0; slot && i < 2; i++)
        if (checkpoints.in[i].slot == slot && checkpoints.in[i].size > 0 && checkpoints.in[i].level_id == level_number()) return &checkpoints.in[i];
    return NULL;
}

static int player_here(int i) { return *coop_on ? *(const int *)(slots + i * SLOT_SIZE) != 0 : i == 0; }

static int is_agreed(const Checkpoint *c)
{
    return checkpoints.agreed.time && c->size > 0 && c->level_id == level_number() && c->time == checkpoints.agreed.time && c->hash == checkpoints.agreed.hash;
}

// The last one that both have, in the game's slot or in our copy. NULL when there is none.
static const Checkpoint *shared_checkpoint(void)
{
    const Checkpoint *c = own_checkpoint();
    if (c && is_agreed(c)) return c;
    return is_agreed(&checkpoints.copy) ? &checkpoints.copy : NULL;
}

// Both have reported a new one. The game writes over it as soon as it has a newer one, but that may turn out to be no good on the other
// PC. So this one is kept until the next one that both have.
static void keep_copy(void)
{
    checkpoints.copy.size = 0;
    for (int i = 0; i < 2; i++) {
        const Checkpoint *c = &checkpoints.in[i];
        const char *data = c->slot ? *(char *const *)(c->slot + SLOT_ROOM) : NULL;
        if (!data || !is_agreed(c) || c->size > ROOM || c->size != number_at(c->slot, SLOT_USED)) continue;
        memcpy(copy_about, c->slot, SLOT_ABOUT);
        memcpy(copy_data, data, (size_t)c->size);
        checkpoints.copy = *c;
        checkpoints.copy.slot = NULL;
        return;
    }
}

// Before a load: the game loads what is in its committed slot, so the copy has to go there. It takes the place of the one that did not
// count, and then the two change places as after any checkpoint.
static int put_in_place(const Checkpoint *c)
{
    if (c != &checkpoints.copy) return 1; // it is there
    char *slot = *current_slot, *data = slot ? *(char **)(slot + SLOT_ROOM) : NULL;
    if (!data || !*committed_slot) return 0;
    memcpy(slot, copy_about, SLOT_ABOUT);
    memcpy(data, copy_data, (size_t)c->size);
    *(int *)(slot + SLOT_STATE) = COMMITTED;
    slot[SLOT_OVERFLOW] = 0;
    Checkpoint *in = entry_of(slot);
    *in = *c;
    in->slot = slot;
    *current_slot = *committed_slot;
    *committed_slot = slot;
    log_printf("checkpoint: the newest one is not on both PCs, back to the one from %d ms", c->time);
    return 1;
}

// The one that both have and that is worth loading. The game's running number does not cover everything (health, random numbers),
// so two copies made after a difference can look equal and are not.
static const Checkpoint *good_checkpoint(void)
{
    const Checkpoint *c = shared_checkpoint();
    const int since = sync_differs_since();
    return c && since && c->time >= since ? NULL : c;
}

// Tell the partner about a new one, and about the old one again after each start or load.
static void report_checkpoint(void)
{
    const Checkpoint *c = own_checkpoint();
    char line[96];
    if (!c || (checkpoints.told.id == *server_id && checkpoints.told.time == c->time)) return;
    checkpoints.told.id = *server_id;
    checkpoints.told.time = c->time;
    sprintf_s(line, sizeof(line), "cmd cw3cp %d %d %u", *server_id, c->time, c->hash);
    con_exec(line);
}

static void on_report(int client, const char *text)
{
    int id, time;
    uint32_t hash;
    if ((unsigned)client >= PLAYERS || sscanf_s(text, "%d %d %u", &id, &time, &hash) != 3 || id != *server_id) return; // from before a restart
    checkpoints.said[client].id = id;
    checkpoints.said[client].time = time;
    checkpoints.said[client].hash = hash;
    int same_time = 1, same = 1;
    for (int i = 0; i < PLAYERS; i++) {
        if (!player_here(i)) continue;
        if (checkpoints.said[i].id != id || checkpoints.said[i].time != time) same_time = 0;
        if (checkpoints.said[i].hash != hash) same = 0;
    }
    if (!same_time || (same && checkpoints.agreed.time == time && checkpoints.agreed.hash == hash)) return;
    if (!same) {
        log_printf("checkpoint: the two PCs' checkpoints from %d ms differ (%08x, %08x), so this one does not count", time, checkpoints.said[0].hash, checkpoints.said[1].hash);
        return;
    }
    // Only what both have said decides, so this is the same on both PCs in the same step.
    checkpoints.agreed.time = time;
    checkpoints.agreed.hash = hash;
    keep_copy();
    log_printf("checkpoint: both PCs hold the one from %d ms", time);
    status_set("checkpoint", "%s at %d ms", current_map(), time);
}

// The seed in the coopRestart message says what to do. Even: from the start of the level. Odd: load the checkpoint of that
// step. Bits 24 and up only make each try different.
static uint32_t seed_for(const Checkpoint *c) { return (++checkpoints.turn & 0xFF) << 24 | ((uint32_t)c->time / 50 & 0x7FFFFF) << 1 | 1; }
static int seed_means(const Checkpoint *c) { return c && (*seed & 1) && (*seed >> 1 & 0x7FFFFF) == ((uint32_t)c->time / 50 & 0x7FFFFF); }

// The console command fast_restart: typed, from this file, or from the partner's coopRestart.
static void fast_restart_hook(void)
{
    if (!campaign_session() || !checkpoints.works) { fast_restart(); return; }
    const Checkpoint *c = shared_checkpoint(), *newest = own_checkpoint();
    const int asked = *asked_by_partner;
    if (asked && !seed_means(c) && seed_means(newest)) c = newest; // the host has heard that both hold it, this PC is a few steps behind
    const int load = (asked ? seed_means(c) : checkpoints.load && c) && put_in_place(c);
    checkpoints.load = 0;
    if (asked && (*seed & 1) && !load) {
        // Cannot happen after both have reported it. If it does: this PC starts the level again, and once more as the one who
        // asks, which takes the other PC along.
        log_printf("checkpoint: the partner loads one that this PC does not have, so both start the mission again");
        con_exec("fast_restart");
    }
    if (load) load_last_save(0, 1); // finds the memory slot by itself because saves stay in memory; the restart follows in this frame
    else fast_restart();
}

// The joiner takes a frame only when it is the next one after his newest, except in the first 250 ms of a level (266D84 to
// 266D99). With an empty list "newest" is one step before the level's time, so after a load at 9750 he waits for 9750 and throws
// the host's first one, 9800, and all later ones away: he never moves again (seen 2026-12-23). So the list starts with the
// step that has been loaded. Nothing plays that entry, and the host stops at the same place in his list with or without it.
static void expect_next_frame(void)
{
    frame_ring[*newest_frame].time = *level_time;
    frame_ring[*newest_frame].server_id = *server_id;
}

static void map_restart_hook(int from_save, int full)
{
    if (campaign_session() && checkpoints.works) {
        const Checkpoint *c = from_save ? own_checkpoint() : NULL;
        if (!*asked_by_partner) *seed = c ? seed_for(c) : *seed & ~1u; // sent to the partner first thing in map_restart
        if (c) {
            log_printf("checkpoint: loading the one from %d ms, %s", c->time, *asked_by_partner ? "as the partner does" : "both players");
            for (int i = 0; i < 2; i++) if (&checkpoints.in[i] != c) memset(&checkpoints.in[i], 0, sizeof(Checkpoint)); // it comes from a game that has not happened
        } else forget_checkpoints(), log_printf("mission: the level starts again%s", *asked_by_partner ? ", as the partner's" : "");
    }
    map_restart(from_save, full);
    if (from_save && campaign_session() && checkpoints.works && *coop_on && !*is_host) expect_next_frame();
}

// ---- 3. failing ---------------------------------------------------------------------------------

static void end_at(int delay, const char *why)
{
    if (level.fail_at || level.leaving) return;
    level.failed_at = *level_time;
    level.fail_at = *level_time + delay;
    log_printf("mission: %s at %d ms, back at %d ms", why, *level_time, level.fail_at);
    status_set("mission", "%s failed: %s", current_map(), why);
}

static void fail(const char *why) { end_at(FAIL_DELAY, why); }

// Time is up. The host decides between checkpoint and start, its message tells the partner.
static void go_back(int now)
{
    if (level.asked_at && now < level.asked_at + FAIL_RETRY) return;
    if (*coop_on && !*is_host) {
        if (!level.asked_at) log_printf("mission: waiting for the host at %d ms", now);
        level.asked_at = now;
        return;
    }
    const Checkpoint *c = good_checkpoint(), *newest = own_checkpoint();
    if (newest && !is_agreed(newest) && now < level.fail_at + AGREE_WAIT) return; // the partner's word about the newest one may be on its way
    if (c && c->time == checkpoints.loaded && level.failed_at - c->time < QUICK_FAIL) checkpoints.quick_fails += !level.by_hand; // a player who wants to go back again may
    else checkpoints.quick_fails = 0;
    if (c && checkpoints.quick_fails >= QUICK_FAILS) {
        log_printf("checkpoint: the one from %d ms led to a quick end %d times, starting the mission again", c->time, checkpoints.quick_fails);
        c = NULL;
    }
    level.asked_at = now;
    checkpoints.load = c != NULL;
    if (c) checkpoints.loaded = c->time;
    log_printf("mission: %s at %d ms", c ? "loading the last checkpoint" : "starting again", now);
    con_exec("fast_restart");
}

// sync.h: a player wants to start again together, on the host.
int saves_back_to_checkpoint(int before)
{
    const Checkpoint *c = campaign_session() && *is_host && checkpoints.works && !level.leaving ? good_checkpoint() : NULL;
    if (!c || c->time >= before) return 0;
    checkpoints.load = 1;
    checkpoints.loaded = c->time;
    log_printf("mission: loading the checkpoint from %d ms at %d ms, a player asked for it", c->time, *level_time);
    con_exec("fast_restart");
    return 1;
}

// The script function missionfailed(). The game would now start a timer on the PC's clock and load a save on this PC alone.
static void script_failed(void)
{
    if (campaign_session()) fail("the mission says so");
    else mission_failed_effects();
}

// A player is dead: called in every step while he is. With a living partner that is not the end.
static void player_dead(void)
{
    if (!campaign_session()) player_dead_effects();
}

// "Last checkpoint" from a menu: this PC alone would load. So it becomes a request that both get in the same step.
static void load_last_save_hook(int keep, int restart_if_none)
{
    if (!campaign_session()) load_last_save(keep, restart_if_none);
    else con_exec(client_command ? "cmd cw3back" : "fast_restart");
}

static int somebody_lives(void)
{
    for (int i = 0; i < PLAYERS; i++)
        if (player_here(i) && *(const int *)(health + i * ENTITY_SIZE) > 0) return 1;
    return 0;
}

// ---- 4. the next mission ------------------------------------------------------------------------

static struct { char map[64], start[64]; int id; uint32_t seed; ULONGLONG at; } host_left; // the host's message, for the joiner
static ULONGLONG left_at;

static int is_map_name(const char *s)
{
    const size_t n = strlen(s);
    return n && n < 40 && strspn(s, "abcdefghijklmnopqrstuvwxyz0123456789_") == n;
}

// Map and start point of the next mission can come from the partner. launch.c looks at them once more before anything starts; here the
// question is whether the mission that runs may end for them. The same answer on both PCs: it only depends on the text (and on dev).
static int may_follow(const char *map, const char *from) { return is_map_name(map) && is_start_text(from) && (mission_on(map, 0) || cfg_int("dev", 0)); }

static void go_to_next(void)
{
    char map[64];
    strncpy_s(map, sizeof(map), next_map, _TRUNCATE); // the level's memory goes away with the level
    *exit_time = 0;
    *exit_success = 0;
    level.leaving = 1;
    log_printf("mission: %s ended at %d ms, starting %s", current_map(), *level_time, map);
    status_set("mission", "%s over, starting %s", current_map(), map);
    dvar_set("coop_start", next_start); // empty: from the start of the next map. The launch part puts it into "start"
    dvar_set("start", "");
    dvar_set("coop_mapName", map);
    *next_start = 0;
    left_at = GetTickCount64();
    if (*coop_on && *is_host && send_launch) send_launch(); // see follow_host
    launch_map(0); // waits for both to load, then "map <coop_mapName>"
}

// Both PCs leave in the same step. But the host sends nothing more about its last step once it is gone, so if that one packet
// gets lost, the joiner would stand still in the old level until the game gives up. So the host also sends the game's own
// launch message, which is repeated until it arrives. In a level the game ignores it; here it is remembered.
static void on_launch_hook(int client, void *from, void *msg)
{
    if (*client_state == 0 && GetTickCount64() - left_at > 10000) { on_launch(client, from, msg); return; } // in the lobby, the normal case
    if (!campaign_session() || level.leaving || *client_state == 0) return;
    MSG_ReadByte(msg); // number of players
    MSG_ReadString(msg, host_left.map, sizeof(host_left.map));
    host_left.id = MSG_ReadLong(msg);
    MSG_ReadString(msg, host_left.start, sizeof(host_left.start));
    host_left.seed = (uint32_t)MSG_ReadLong(msg);
    host_left.at = may_follow(host_left.map, host_left.start) ? GetTickCount64() : 0;
}

static void follow_host(void)
{
    if (!host_left.at || GetTickCount64() - host_left.at < FOLLOW_AFTER) return;
    host_left.at = 0;
    if (!campaign_session() || level.leaving || *client_state == 0 || host_left.id != *server_id) return; // the normal case: already on the way
    log_printf("mission: the host has gone to %s without us, following", host_left.map);
    *seed = host_left.seed;
    strcpy_s(next_map, 64, host_left.map);
    strcpy_s(next_start, sizeof(next_start), host_left.start);
    go_to_next();
}

static int level_shown = -1; // level_number() of the level that ran last

// First thing in every game step, on both PCs with the same level_time.
static void check_exit_hook(void)
{
    if (!campaign_session()) { check_exit(); return; }
    const int now = *level_time;
    if (now < level.last_step || (server_id && *server_id != level.id)) { // a new level, a restart or a load
        memset(&level, 0, sizeof(level));
        if (server_id && level_number() != level_shown) forget_checkpoints(), level_shown = level_number();
        if (server_id) level.id = *server_id;
        status_set("mission", "%s", current_map());
    }
    level.last_step = now;
    if (level.leaving) return;
    *reload_time = 0; // the timer on the PC's clock
    report_checkpoint();

    if (somebody_lives()) level.seen_alive = 1;
    else if (level.seen_alive && !*exit_time) fail("nobody is alive");

    // After the credits of the last mission the game asks for the first one. For two that is no place to go: the session ends. "cw3_next 1" still goes there.
    if (!level.asked_next && *next_map && !strcmp(current_map(), "sp_dubai") && !strcmp(next_map, "sp_intro")) *next_map = 0;
    if (*exit_time && now > *exit_time) {
        if (*exit_failed) *exit_time = *exit_success = 0, fail("the mission says so");
        else {
            if (!level.asked_next) parts_over(current_map()); // (else somebody went to another mission in the middle of this one)
            if (*next_map) { go_to_next(); return; }
            *exit_success = 0; // after the last mission: no victory screen, the game ends the session for both
        }
    }
    if (level.fail_at) {
        *exit_failed = *exit_requested = 0;
        if (now >= level.fail_at) go_back(now);
        return;
    }
    // The game's own code fades out and sets the exit time, but does nothing at all in the mode "so".
    int *mode = &(*game_mode)->value.i;
    const int was = *mode;
    if (was == GAME_MODE_SO) *mode = GAME_MODE_SP;
    check_exit();
    if (was == GAME_MODE_SO && *mode == GAME_MODE_SP) *mode = was;
}

static void end_mission_for(int client, const char *text) // "<map> <start point>"
{
    char map[64];
    const size_t n = strcspn(text, " ");
    strncpy_s(map, sizeof(map), text, min(n, sizeof(map) - 1));
    const char *from = text[n] ? text + n + 1 : "";
    if (!may_follow(map, from) || strlen(from) >= sizeof(next_start) || level.fail_at || level.leaving) return;
    strcpy_s(next_start, sizeof(next_start), from);
    log_printf("mission: player %d asks for %s at %d ms", client + 1, text, *level_time);
    strcpy_s(next_map, 64, map);
    *exit_success = *exit_failed = 0;
    *exit_fade = 1000;
    *exit_requested = 1;
    level.asked_next = 1;
}

// A text command of a player: both PCs run it in the same step. In a campaign mission for two the game itself says three things here:
// "n <number>" (a key that a script waits for, 7FC33), "mr ..." (an answer from a menu) and "sl <object> <number>" (4C703). The last one's
// object is a place in a list of 2048, and the game does not check it (12B3C2). What else it would take is for tests of its makers (fog,
// corpses), or it answers with a line in the console. Both PCs have to decide the same, so only the text counts.
static int may_say(const char *text)
{
    if (!strncmp(text, "n ", 2) || !strncmp(text, "mr ", 3)) return 1;
    if (strncmp(text, "sl ", 3)) return 0;
    const size_t digits = strspn(text + 3, "0123456789");
    return digits && digits <= 4 && text[3 + digits] == ' ' && atoi(text + 3) < 2048;
}

static void client_command_hook(int client, const char *text)
{
    sync_note_text(client, text);
    if (strncmp(text, "cw3", 3)) {
        static int lines;
        if (!campaign_session() || may_say(text)) { client_command(client, text); return; }
        char clean[60];
        if (lines++ < 20) log_printf("mission: player %d says \"%s\", which the mission does not need: left out", client + 1, safe_text(clean, sizeof(clean), text));
        return;
    }
    if (!campaign_session()) return;
    text += 3;
    if (!strncmp(text, "cp ", 3)) on_report(client, text + 3);
    else if (!strncmp(text, "next ", 5)) end_mission_for(client, text + 5);
    else if (!strcmp(text, "fail")) fail("cw3_fail");
    else if (!strcmp(text, "back")) {
        if (!level.fail_at) level.by_hand = 1;
        end_at(0, "back to the last checkpoint");
    }
    else if (!cfg_int("dev", 0)) return; // the rest is for tests
    else if (!strcmp(text, "save") && add_pending_save) {
        const int id = add_pending_save("cw3_checkpoint", "", "", 1, 2, 1); // as the start of a level does it (2633A5)
        log_printf("checkpoint: asked for at %d ms: %d", *level_time, id);
    } else if (!strncmp(text, "god ", 4)) {
        dvar_set("cw3_god", atoi(text + 4) ? "1" : "0"); // maps/_cw3 reads it
        log_printf("mission: nobody dies: %s, from %d ms", dvar_get("cw3_god"), *level_time);
    }
}

static void next_command(void)
{
    char line[160];
    TypedMission t = {0};
    if (!campaign_session()) { log_printf("mission: cw3_next works in a campaign mission of a co-op session"); return; }
    if (con_argc() > 1) t = typed_mission();
    else if ((t.mission = mission_after(mission_on(current_map(), atoi(dvar_get("prologue_select"))))) != NULL) strcpy_s(t.map, sizeof(t.map), t.mission->map);
    if (!may_follow(t.map, t.start)) { log_printf("mission: cw3_next: no mission after %s, or not a mission, see cw3_missions", current_map()); return; }
    if (!have_map(t.map)) { log_printf("mission: cw3_next: there is no mission %s, see cw3_missions", t.map); return; } // the game would end with an error, on both PCs
    sprintf_s(line, sizeof(line), "cmd cw3next %s %s%s", t.map, t.mission && t.mission->prologue ? "prologue:" : "", t.start);
    con_exec(line);
}

static void fail_command(void) { con_exec("cmd cw3fail"); }
static void back_command(void) { con_exec("cmd cw3back"); }
static void checkpoint_command(void) { con_exec("cmd cw3save"); }

static void god_command(void)
{
    char line[32];
    sprintf_s(line, sizeof(line), "cmd cw3god %d", con_argc() > 1 ? atoi(con_argv(1)) != 0 : 1);
    con_exec(line);
}

// ---- the module ---------------------------------------------------------------------------------

static int hook(const char *name, uint32_t rva, const char *bytes, void *mine, void **original)
{
    void *target = game_at(name, rva, bytes);
    const HookResult r = target ? hook_install(name, target, mine, original) : HOOK_E_ADDRESS;
    if (r != HOOK_OK) log_printf("saves: %s is not hooked: %s", name, hook_result_text(r));
    return r == HOOK_OK;
}

static int hook_call(const char *name, uint32_t rva, const char *bytes, void *mine, void **original)
{
    void *site = game_at(name, rva, bytes);
    const HookResult r = site ? hook_call_site(name, site, mine, original) : HOOK_E_ADDRESS;
    if (r != HOOK_OK) log_printf("saves: %s is not redirected: %s", name, hook_result_text(r));
    return r == HOOK_OK;
}

// Without all of it a failed mission starts again, as before.
static void install_checkpoints(void)
{
    server_id = game_data_at("coop_serverId", 0x263306, "8B 05 B8 82 2C 02");
    seed = game_data_at("coop_randomSeed", 0x2683A7, "89 05 37 F6 3D 00");
    asked_by_partner = game_data_at("restart asked for", 0x26838A, "80 3D F8 AA 23 02 00");
    state_hash = game_data_at("coop_stateHash", 0x267E1F, "8B 15 67 B0 23 02");
    committed_slot = game_data_at("save_committedSlot", 0x179200, "48 8B 05 79 E5 23 01 C3");
    current_slot = game_data_at("save_currentSlot", 0x179224, "48 8B 05 5D E5 23 01 C3");
    // Where things are in a slot and in a request: the game's own instructions that use them.
    const int layout = game_at("a slot's number", 0x15B7B3, "3B 78 0C 0F 94 C1") && game_at("a slot's size", 0x1779D7, "89 87 4C 04 00 00") &&
        game_at("a slot's memory", 0x1779F0, "48 8D 81 80 04 00 00 C3") && game_at("a slot's overflow", 0x179410, "80 B9 B5 04 00 00 00 0F 94 C0 C3") &&
        game_at("a slot's state", 0x179420, "83 B9 C0 04 00 00 02 0F 94 C0 C3") && game_at("a request's number", 0x26B7FC, "89 8B 80 01 00 00") &&
        game_at("the size of a slot", 0x179248, "BA 00 00 10 00");
    *(void **)&add_pending_save = game_at("SV_AddPendingSave", 0x26B6E0, "48 89 6C 24 10 48 89 74 24 18 57 48 83 EC 20 48 8B 05 F2 C5 CE 00");
    frame_ring = game_data_at("Coop_frameRing", 0x266CCC, "48 8D 0D BD C1 23 02");
    newest_frame = game_data_at("Coop_frameRingIndex", 0x266CB2, "48 63 0D C7 C1 23 02");
    checkpoints.works = frame_ring && newest_frame && server_id && seed && asked_by_partner && state_hash && committed_slot && current_slot && layout && load_last_save && client_command && saves_stay_in_memory &&
        hook("SaveMemory_CommitSlot", 0x1790B0, "48 83 EC 28 83 B9 C0 04 00 00 02 48 8B D1 74 07", (void *)commit_later_hook, (void **)&commit_later) &&
        hook("SaveMemory_SwapAndCommit", 0x179190, "48 83 EC 28 C6 05 69 F0 23 01 01 48 8B D1 83 B9 C0 04 00 00 02 74 07", (void *)commit_at_once_hook, (void **)&commit_at_once) &&
        hook("G_FillSaveSlot", 0x1465A0, "48 8B C4 55 41 56 41 57 48 81 EC A0 02 00 00", (void *)fill_slot_hook, (void **)&fill_slot) &&
        hook("SV_MapRestart", 0x263250, "40 55 56 57 41 56 48 83 EC 38 8B FA 8B F1", (void *)map_restart_hook, (void **)&map_restart) &&
        hook("SV_FastRestart_f", 0x262F50, "48 83 EC 28 33 D2 0F 57 C0 E8 ?? ?? ?? ?? 48 8B 05 1B 88 C9 01 C7 05 E5 3A 21 02 01 00 00 00", (void *)fast_restart_hook, (void **)&fast_restart);
    // For maps/_cw3: scripts may make checkpoints. The same build on both PCs gives the same answer on both.
    dvar_set("cw3_checkpoints", checkpoints.works ? "1" : "0");
    status_set("checkpoints", checkpoints.works ? "ready" : "off, a failed mission starts again");
}

// The two PCs are on the way to the next mission: a lost packet must not leave the joiner behind.
static void install_following(void)
{
    *(void **)&MSG_ReadByte = game_at("MSG_ReadByte", 0x247D20, "4C 63 41 18 44 3B 41 14 7D 11");
    *(void **)&MSG_ReadLong = game_at("MSG_ReadLong", 0x247E90, "48 63 41 18 48 8B D1 44 8D 40 04");
    *(void **)&MSG_ReadString = game_at("MSG_ReadString", 0x247F40, "48 89 5C 24 08 48 8B DA 45 33 D2");
    void *send = game_at("Coop_SendLaunch", 0x265F20, "48 89 5C 24 08 48 89 74 24 10 57 48 83 EC 50 41 B8 01 40 01 00");
    if (MSG_ReadByte && MSG_ReadLong && MSG_ReadString && send && server_id && seed && client_state &&
        hook("Coop_OnLaunch", 0x263F00, "4C 8B DC 41 56 48 81 EC 20 01 00 00 80 3D 99 07 3E 00 00", (void *)on_launch_hook, (void **)&on_launch))
        *(void **)&send_launch = send;
}

static void install(void)
{
    pretend = cfg_int("dev", 0) && cfg_int("saves_test", 0);
    coop_on = game_data_at("coop_isActive", 0x134EF3, "40 38 3D B2 F7 50 00");
    profile = game_data_at("profiles", 0x8B00C, "48 8D 05 ED DD 67 00");
    stats = game_data_at("statistics", 0x2F2725, "48 8D 2D 54 52 C1 01");
    if (!coop_on) { status_set("saves", "NOT protected: the co-op flag was not found"); return; }

    const int files = hook("SV_SavesStayInMemory", 0x26C540, "48 83 EC 28 48 8B 05 65 E4 ED 00 48 85 C0", (void *)saves_stay_in_memory_hook, (void **)&saves_stay_in_memory)
                    + hook("SV_SetLastSaveName", 0x26C460, "40 57 48 83 EC 20 48 8B 05 43 E5 ED 00", (void *)set_last_save_name_hook, (void **)&set_last_save_name)
                    + hook("profile file", 0x8AF10, "40 53 B8 E0 4B 00 00 E8", (void *)write_profile_hook, (void **)&write_profile)
                    + hook("statistics file and cloud", 0x288310, "48 8B C4 48 89 50 10 89 48 08 53 56 57 41 55 48 81 EC 68 01 00 00", (void *)write_stats_hook, (void **)&write_stats)
                    + hook("achievements", 0x288920, "48 83 EC 28 80 3D 05 D3 36 02 00 48 8B D1 74 1E", (void *)unlock_achievement_hook, (void **)&unlock_achievement);
    status_set("saves", files == 5 && profile && stats ? "ready to protect" : "only partly protected, see the log");

    client_state = game_data_at("client state", 0x82B0B, "83 3D 46 FA 65 00 02");
    guest_profile = game_data_at("guest profile", 0x8976C, "48 8D 15 0D 39 67 00");
    *(void **)&guest_value = game_at("Profile_GetGuestValue", 0x89760, "40 53 48 83 EC 20 4C 8B C2 48 8B D9");
    hook_call("profile values for scripts", 0x154A31, "E8 FA 4C F3 FF", (void *)profile_value_hook, (void **)&profile_value);
    is_host = game_data_at("coop_isHost", 0x120496, "80 3D 36 A9 35 02 00");
    slots = game_data_at("coop_slots", 0x26542B, "48 8D 3D CE 25 3E 00");
    health = game_data_at("player 1's health", 0x134D88, "39 3D CE 30 E2 00");
    game_mode = game_data_at("gameMode", 0x134D64, "48 8B 05 35 68 37 02 83 78 10 02");
    map_name = game_data_at("mapname", 0x262D41, "48 8B 15 20 06 2D 02 48 8D 4D 40 48 8B 52 10");
    level_time = game_data_at("level_time", 0x134DB8, "8B 15 CA BE 00 01");
    exit_requested = game_data_at("g_exitRequested", 0x134D7C, "39 3D BE CA 00 01");
    exit_success = game_data_at("g_exitSuccess", 0x134E76, "39 3D C8 C9 00 01");
    exit_failed = game_data_at("g_exitFailed", 0x134ED3, "39 3D 6F C9 00 01");
    exit_time = game_data_at("g_exitTime", 0x134E5C, "8B 05 56 C9 00 01");
    exit_fade = game_data_at("g_exitFadeTime", 0x134DAA, "44 8B 05 9B CA 00 01");
    reload_time = game_data_at("g_failedReloadTime", 0x134F30, "39 3D 86 C8 00 01");
    next_map = game_data_at("g_nextMapName", 0x134EEA, "40 38 3D FF BC 00 01");
    *(void **)&fast_restart = game_at("SV_FastRestart_f", 0x262F50, "48 83 EC 28 33 D2 0F 57 C0 E8 ?? ?? ?? ?? 48 8B 05 1B 88 C9 01 C7 05 E5 3A 21 02 01 00 00 00");
    *(void **)&launch_map = game_at("Coop_LaunchMap", 0x265A50, "?? ?? ?? ?? ?? 48 89 74 24 10 57 48 83 EC 20 48 63 C1 BE 03 00 00 00"); // (another part may hook its start)
    if (!is_host || !slots || !health || !game_mode || !map_name || !level_time || !exit_requested || !exit_success || !exit_failed || !exit_time ||
        !exit_fade || !reload_time || !next_map || !fast_restart || !launch_map ||
        // This one drives everything below; without it the game keeps its own way.
        !hook("G_CheckExitLevel", 0x134D60, "48 83 EC 38 48 8B 05 35 68 37 02 83 78 10 02", (void *)check_exit_hook, (void **)&check_exit)) {
        status_set("missions", "off, see the log");
        return;
    }
    const int parts = hook_call("missionfailed()", 0x15BB54, "E8 57 77 FC FF C7 05 E5 5C FE 00 01 00 00 00", (void *)script_failed, (void **)&mission_failed_effects)
                    + hook_call("dead player", 0x1200AE, "E8 FD 31 00 00", (void *)player_dead, (void **)&player_dead_effects)
                    + hook("SV_LoadLastSave", 0x262F90, "48 89 5C 24 08 48 89 74 24 10 57 48 83 EC 20 8B FA 0F 57 C0 33 D2", (void *)load_last_save_hook, (void **)&load_last_save)
                    + hook("ClientCommand", 0x12B2A0, "40 53 48 81 EC 20 05 00 00 48 63 D9 48 8B CA", (void *)client_command_hook, (void **)&client_command);
    install_checkpoints();
    install_following();
    if (client_command) {
        con_command("cw3_next", next_command);
        con_command("cw3_fail", fail_command);
        con_command("cw3_back", back_command);
        if (cfg_int("dev", 0)) {
            con_command("cw3_checkpoint", checkpoint_command);
            con_command("cw3_god", god_command);
        }
    }
    status_set("missions", parts == 4 ? "ready" : "only partly on, see the log");
}

static void frame(void)
{
    if (!in_session()) {
        if (own.held) {
            put_own_back();
            // The number of a level comes from the host, so the next session can have the same one again. Its first step forgets what this
            // one had agreed on, or both would go back into the old session. (Not here: the level may still run, see left_out.)
            level_shown = -1;
            memset(&level, 0, sizeof(level));
        } else copy_own(); // every frame (37 KB), so that it is the state from just before a session: joining one already changes the profile
    } else if (!own.held) {
        if (!own.copied) copy_own();
        own.held = 1;
        status_set("saves", "in a session, nothing of your own is written");
    }
    if (own.held && in_session() && client_state && *client_state == 0) even_out_profiles(); // in the lobby, where the game fills the stand-in
    if (send_launch) follow_host();
}

const cw3_module mod_saves = { "saves", install, frame, NULL };
