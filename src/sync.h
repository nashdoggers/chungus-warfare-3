// The watcher that checks both copies play the same game, and the small messages it needs.
#pragma once

#define SYNC_SIDE_MAX 1000 // no message is longer than this many bytes

// lan.c provides this one: hands one small message to the other player's copy. It may get lost, sync.c sends again.
// Returns 1 when it went out, 0 when there is nobody to send to. Called on the game's main thread, about twice a second.
int lan_send_side(const void *data, int size);

// lan.c provides this one: for how many ms nothing at all has come from the other PC, -1 without a link. In *longest (may be NULL) the
// longest such time since the last call that asked for it. It differs from PC to PC: for the log and this PC's screen only.
int lan_silence(int *longest);

// sync.c provides this one: lan.c calls it for every message the other copy sent with lan_send_side, on the game's
// main thread. The content comes from the network: it is checked here.
void sync_on_side(const void *data, int size);

// saves.c may provide this one: takes both PCs back to the last checkpoint and returns 1, or returns 0 when there is none that
// was made before this level time (ms). Before a difference both checkpoints are equal, after it they are not. Called on the
// host, on the game's main thread, when a player asks to start again together. Without it both start the mission again.
int saves_back_to_checkpoint(int before_level_time);

// Level time (ms) since when the two PCs play different games in this level, 0 while they don't. A checkpoint made at or after that
// time is not worth loading: it holds two different games, even when the check numbers are equal again. A single jump of the check
// number while all else stays equal is no such difference: checkpoints made after it are good (sync.c, "when do the players hear of it").
int sync_differs_since(void);

// sync.c provides this one: saves.c, which has the hook, calls it for every text command of a player before the game runs it. It only
// goes into the diary (sync-changes.csv).
void sync_note_text(int client, const char *text);

// sync.c provides this one: scripts.c, which has the hook, calls it with 1 right before the game writes its settings into a checkpoint and with 0
// right after it.
void sync_checkpoint_settings(int begins);
