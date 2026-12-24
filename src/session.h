// Who may be in a session, what a partner may send, and what happens when a session must not go on. docs/re/COOP-SESSION.md, "What a
// partner can reach". Used by launch.c, lan.c, gates.c, saves.c and scripts.c.
#pragma once
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "mod.h"

// lan.c: ends the link with the partner, and nobody calls him or lets him in again by itself. text: for the player at this PC, in the
// game's own message box; NULL when somebody else shows it.
void lan_end(const char *text);
// launch.c: no mission runs because of this. Stays in status "launch" until the next one starts.
void launch_failed(const char *why);
// scripts.c: why no mission may start with our scripts as they are, or NULL. Reads the files again.
const char *scripts_problem(void);

#define SIGNS "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_"
enum { MAP_MAX = 64, START_MAX = 80 };

// The name of a map goes into the console and into file names, so nothing else may be in it. May be empty.
static __inline int is_map_text(const char *s) { const size_t n = strlen(s); return n < MAP_MAX && strspn(s, SIGNS) == n; }
// A start point, or what the setting "start" has: words. ":" is for "prologue:". May be empty.
static __inline int is_start_text(const char *s) { const size_t n = strlen(s); return n < START_MAX && strspn(s, SIGNS " -.:") == n; }

// Text from the other PC for the log or for a player: a line end or a sign with a meaning would let him write what he likes there.
static __inline const char *safe_text(char *out, size_t room, const char *text)
{
    size_t n = 0;
    for (; *text && n < room - 1; text++) out[n++] = strchr(SIGNS " -.:", *text) ? *text : '?';
    out[n] = 0;
    return out;
}

static __inline int is_this_pc(const char *peer) // "127.0.0.1:28960"
{
    const size_t n = strcspn(peer, ":");
    return n == 9 && !strncmp(peer, "127.0.0.1", 9);
}

// dev = 1 and player_id: this copy says it is somebody else, so that two copies can play with one account. That is only for one PC: a
// host then lets nobody in from another one (lan.c), and a joiner who calls another one keeps his own ID. 0 = keep it.
static __inline uint64_t test_player_id(void)
{
    if (cfg_int("dev", 0) != 1) return 0;
    const uint64_t id = _strtoui64(cfg_str("player_id", "0"), NULL, 0);
    return id && (!_stricmp(cfg_str("role", "off"), "host") || is_this_pc(cfg_str("peer", ""))) ? id : 0;
}

// lan_guard.c: looks at one packet before the game does. The game trusts a partner; this does not.
typedef enum {
    PACKET_GOOD,
    PACKET_UNKNOWN, // nothing this mod needs: the game never sees it
    PACKET_BAD,     // no game sends this; the game would run a command, write outside its lists or never come back from reading it
} PacketVerdict;
typedef struct { char message[24], partner[33]; const char *why; } PacketNote; // partner: the name in it, when it has one
PacketVerdict guard_packet(uint8_t *data, int size, int we_host, PacketNote *note);
