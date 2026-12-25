// The program the player uses: install, remove, host, join. setup.c does the work, network.c knows the network, words.c has what the
// player reads about his game, main.c the window and the command line, look.c how the window is drawn. docs/INSTALL.md is the guide.
#pragma once
#define COBJMACROS // C names for the calls of Windows objects
#include <winsock2.h>
#include <windows.h>
#include <stdint.h>
#include "../parts.h"

#define PATH_ROOM 1024
#define TEXT_ROOM 1600

// Everything below that can fail returns 1 or 0 and writes into `say` what the player should read.
typedef struct { wchar_t text[TEXT_ROOM]; } Say;

// ---- setup.c

extern const char *setup_build;              // SHA-256 of the one iw5sp.exe we accept; only tests change it
extern LONGLONG setup_build_size;

typedef enum { MOD_NOT_THERE, MOD_OTHER_VERSION, MOD_READY } ModState;

int setup_find_game(const wchar_t *steam, wchar_t *folder, size_t room, Say *say); // steam NULL: where Windows says Steam is
int setup_is_steam_install(const wchar_t *folder);           // inside a Steam library: Steam starts it
int setup_check_game(const wchar_t *folder, Say *say);       // is this the one build of the game we know?
int setup_game_runs(const wchar_t *folder);                  // 0 no, 1 the campaign game, 2 the multiplayer game
ModState setup_mod_state(const wchar_t *folder, const wchar_t *package, char version[32]); // version: what is installed
int setup_dll_gone(const wchar_t *folder);                   // installed, but winmm.dll is nowhere: somebody took it, most likely a virus scanner

int setup_install(const wchar_t *folder, const wchar_t *package, Say *say);
int setup_remove(const wchar_t *folder, Say *say);

typedef struct {
    int host;            // else join
    const char *map;     // host
    int skill;           // host, 0 to 3
    const char *start;   // host, the start point to go on at; NULL or "" for the beginning
    const char *peer;    // join, ip or ip:port
    int port;            // our own UDP port, 0 = the usual one
    const char *extra;   // more lines for cw3.ini, for tests; may be NULL
} Play;

int setup_has_mission(const wchar_t *folder, const char *map);
const Part *setup_part(const wchar_t *folder, const char *map); // how far the two got there the last time, NULL: go on at the beginning
int setup_arm(const wchar_t *folder, const Play *play, Say *say); // writes cw3.ini and puts the DLL next to the game
int setup_is_armed(const wchar_t *folder);                        // the DLL is still next to the game
int setup_switch(const wchar_t *folder, const char *map, Say *say); // the running game takes both players to this mission
int setup_disarm(const wchar_t *folder);                          // takes it away again; 0 while it is in use
int setup_start_game(const wchar_t *folder, Say *say);

// How the start of the game goes. runs: what setup_game_runs says; waited: ms since Host or Join; ran: ms since the game was first seen.
#define START_LIMIT (5 * 60 * 1000) // Steam may want to update or ask something first
typedef enum {
    START_WAIT,
    START_PLAYS,       // the game has taken the mod
    START_MULTIPLAYER, // the other program was started: the mod must go
    START_UPDATED,     // the game runs, but it is not the build we know, so the mod does nothing in it
    START_SILENT,      // it is the right build and still did not take the mod
    START_TAKEN,       // winmm.dll has disappeared before the game was there
    START_NEVER,       // no game within START_LIMIT
} Start;
Start setup_start(const wchar_t *folder, int runs, ULONGLONG waited, ULONGLONG ran);

// Reads one value of cw3coop/status.json, "" when it is not there.
void setup_status(const wchar_t *folder, const char *key, char *out, size_t room);
int setup_is_fullscreen(const wchar_t *folder); // the player's own setting in players2/config.cfg: 1 only when it says so
void setup_remember(const wchar_t *file, const wchar_t *key, const wchar_t *value); // in launcher.ini, with the letters of every language

// ---- words.c

#define TAKEN_AWAY L"winmm.dll has disappeared. It is a file of the mod. Most likely your virus scanner took it away: look at its messages. Do not switch it off for the mod."

// The game does not run. good: it is the right build; mod: what is installed, whatever build it is.
void words_idle(const wchar_t *folder, const wchar_t *package, int *good, ModState *mod, Say *say);

typedef struct {
    int hosting;
    ULONGLONG ran;     // ms since the game took the mod
    int wall;          // what the firewall says (Wall below), asked when nobody has come for a while; 0 = not asked
} Going;
int words_going(const wchar_t *folder, const Going *g, Say *say); // the game runs: how is it going? 1: something is wrong

typedef struct { const wchar_t *title, *text; } Help;
extern const Help words_help[];
extern const int words_help_count;

// ---- network.c

typedef struct { char ip[16]; wchar_t name[64]; int main, bits; } Address; // bits: of the network's part; main: the network at home
int network_addresses(Address *list, int room);                      // the main one first
int network_inside_pc(const Address *a);                             // one that Windows has only for programs on this PC: no friend is there
int network_good_peer(const wchar_t *text, char out[32]);            // "192.168.1.20" or "192.168.1.20:28960"; more words may follow

// What the firewall of Windows says about a program that waits for others. Only looks, never changes anything.
typedef enum { WALL_UNKNOWN, WALL_OFF, WALL_NOT_ASKED, WALL_OPEN, WALL_BLOCKED } Wall;
Wall network_firewall(const wchar_t *exe);

// Who hosts in this home network? The mod answers that while it waits for a partner (SEEK and HERE in lan.c).
typedef struct { uint64_t id; char peer[32], name[25], map[33], version[17]; } Found;
SOCKET network_seek_open(void);
void network_seek(SOCKET s, uint64_t number, int port);              // asks everybody once; the number comes back in the answers
int network_heard(SOCKET s, uint64_t number, Found *out);            // one answer, if there is one; never waits

// ---- missions.c

typedef struct {
    const char *map;       // what cw3.ini gets
    wchar_t name[40];
    int act;               // 1 to 3
    int good;              // 2: people have finished it, 1: played a part, 0: neither
    int number;            // its place in the campaign, the same as in cw3_missions
    int tried;             // Tried in src/missions.h
} Offer;
extern Offer offers[];     // in the order of the campaign
extern int offer_count;
void missions_load(void);
const wchar_t *missions_act(int act);     // the heading above its missions
const wchar_t *missions_tag(int tried);   // two words behind the name: how far it was tried
const wchar_t *missions_note(int tried);  // the same as a sentence about one mission
const wchar_t *missions_about(const char *map); // what one does there, in one line; "" for a map that is not offered
const wchar_t *missions_name(const char *map); // also of one that is not offered
