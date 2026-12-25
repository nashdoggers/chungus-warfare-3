// What every part of the mod builds on. Each part is src/<name>.c (more files: src/<name>_*.c) with one
// `const cw3_module mod_<name>`, listed in modules.c. mod.c provides everything declared here. How to use it: docs/LOADER.md.
#pragma once
#include <stdint.h>
#include <windows.h>
#include "hook.h"
#include "log.h"
#include "mod_version.h"

#define CW3_DLL_MARK "---- cw3coop " // starts the first line of the log; the launcher knows our winmm.dll by it

typedef struct cw3_module {
    const char *name;
    void (*install)(void); // once, on the game's main thread, before it looks for Steam or opens a window: install hooks here
    void (*frame)(void);   // every game frame, on the game's main thread; may be NULL
    void (*stop)(void);    // when the game ends normally; may be NULL
} cw3_module;

// With role = off no part is installed and the game runs as it is; only the log, the commands and the frame count work.
// Settings: the environment variable CW3_<KEY> first, then "key=value" in cw3coop/cw3.ini, else the default.
//   role = off | host | join      peer = ip:port of the host      port = own UDP port (default 28960)
//   map, start = what to launch   auto = 1 host/join by itself    dev = 1 test-only helpers    player_id = other id, dev only
//   skill = difficulty, 0 to 3 (default 1)                        god = 1 nobody dies, dev only
//   briefing = 1 each player sees the film before a mission to the end or skips it (default), 0 = the game cuts it (briefing.c)
//   once = 1 (only in cw3.ini, written by the launcher): these settings are for one start of the game, see docs/LOADER.md
//   parts = all | none | a list of parts ("gates,lan"), to find the one that causes something
// The text stays good for the whole run.
const char *cfg_str(const char *key, const char *fallback);
int cfg_int(const char *key, int fallback);

// An address in the running game. bytes: hex with "??" for any; compared first. NULL (and one log line) when they differ.
// A hook that is already there does not count as a difference. A function can be hooked once: mod.c has Com_Frame_Try,
// Com_Error, Com_Quit and the small start-up step 0x24A010.
void *game_at(const char *name, uint32_t rva, const char *bytes);
// What the instruction at rva points at ([rip + offset]); the same check. For data whose address the bytes prove.
void *game_data_at(const char *name, uint32_t rva, const char *bytes);
// Plain address without a check. Only for zero-filled data that no check can cover; say in a comment how it was proven.
void *game_raw(uint32_t rva);

void con_exec(const char *text);                              // runs a console command on the next frame; any thread, any time
void con_command(const char *name, void (*run)(void));        // adds a console command; main thread, so in install() or frame()
int con_argc(void); const char *con_argv(int i);              // inside a command
// Settings of the game, always as text ("0" and "1" for on/off, the word for a choice).
const char *dvar_get(const char *name);                       // "" when it does not exist; good for the next 7 calls
// On the main thread it works at once. In install() it waits until the game can take it, which is still before the game
// registers its own settings (they keep this value). From another thread it waits for the next frame.
void dvar_set(const char *name, const char *value);

// One fact per key, for the test tool: written to the log and to cw3coop/status.json ("lan": "joined", ...). Cheap to repeat.
void status_set(const char *key, const char *format, ...);

// Calls from one part to another. Without the part that has it, modules.c stands in. sync.h has two more.
const char *scripts_fingerprint(void); // scripts.c: the same text on both PCs = the same scripts and script settings
void gates_stay_offline(void);         // gates.c: blocks the log-on although role = off; for tests
void lan_stay_out(void);               // lan.c: the player at this PC left by himself, don't bring him back
void parts_over(const char *map);      // parts.c: the two have won this mission
void parts_begin(void);                // parts.c: a mission starts, nothing is reached in it yet
const char *parts_again(const char *map); // parts.c: where to start it again when the partner is back: a start point, "" when no part is reached, NULL when it is won
int launch_is_prologue(void);          // launch.c: the running mission is the Prologue. The game's own setting says so only until it is won
