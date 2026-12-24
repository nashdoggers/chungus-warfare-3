// The campaign in its order, from the game's own mission script (docs/re/SAVES-MISSIONS.md). Used by launch.c, saves.c and the launcher.
// sp_intro is played twice: first as the prologue (setting prologue_select on), then as Persona Non Grata after the harbor.
#pragma once
#include <ctype.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <windows.h>

// How far it was tried with two players, from the logs up to 2026-12-24. The launcher shows this, and its public version leaves the
// never-tried ones out. Change it only after a run that shows it.
//   WON_BY_TWO: two people on two PCs, to its end.   PLAYED_BY_TWO: the same two, part of it.
//   RAN_IN_TESTS: two copies of the game on one PC, a minute or more
//   (in "innocent" the home video ran to its end, 61 s; the station before it not yet with today's script).
typedef enum { NEVER_TRIED, RAN_IN_TESTS, PLAYED_BY_TWO, WON_BY_TWO } Tried;

typedef struct { const char *map, *title; int prologue; Tried tried; } Mission;

static const Mission missions[] = {
    {"sp_intro", "Prologue", 1, RAN_IN_TESTS},
    {"sp_ny_manhattan", "Black Tuesday", 0, PLAYED_BY_TWO},
    {"sp_ny_harbor", "Hunter Killer", 0, WON_BY_TWO},
    {"sp_intro", "Persona Non Grata", 0, WON_BY_TWO},
    {"hijack", "Turbulence", 0, WON_BY_TWO},
    {"sp_warlord", "Back on the Grid", 0, PLAYED_BY_TWO},
    {"london", "Mind the Gap", 0, RAN_IN_TESTS},
    {"innocent", "Davis Family Vacation", 0, RAN_IN_TESTS},
    {"hamburg", "Goalpost", 0, RAN_IN_TESTS},
    {"sp_payback", "Return to Sender", 0, RAN_IN_TESTS},
    {"sp_paris_a", "Bag and Drag", 0, RAN_IN_TESTS},
    {"sp_paris_b", "Bag and Drag part 2", 0, RAN_IN_TESTS},
    {"paris_ac130", "Iron Lady", 0, PLAYED_BY_TWO},
    {"sp_prague", "Eye of the Storm", 0, RAN_IN_TESTS},
    {"prague_escape", "Blood Brothers", 0, WON_BY_TWO},
    {"castle", "Stronghold", 0, PLAYED_BY_TWO},
    {"sp_berlin", "Scorched Earth", 0, RAN_IN_TESTS},
    {"rescue_2", "Down the Rabbit Hole", 0, RAN_IN_TESTS},
    {"sp_dubai", "Dust to Dust", 0, WON_BY_TWO},
};

// The mission on this map. prologue only matters for sp_intro.
static __inline const Mission *mission_on(const char *map, int prologue)
{
    for (int i = 0; i < _countof(missions); i++)
        if (!_stricmp(missions[i].map, map) && missions[i].prologue == (prologue && !_stricmp(map, "sp_intro"))) return &missions[i];
    return NULL;
}

static __inline const Mission *mission_after(const Mission *m) { return m && m + 1 < missions + _countof(missions) ? m + 1 : NULL; }

static __inline int same_words(const char *a, const char *b) // only letters and digits count
{
    for (;; a++, b++) {
        while (*a && !isalnum((unsigned char)*a)) a++;
        while (*b && !isalnum((unsigned char)*b)) b++;
        if (tolower((unsigned char)*a) != tolower((unsigned char)*b)) return 0;
        if (!*a) return 1;
    }
}

// What a player may type: the number from cw3_missions, the map with or without "sp_", or the title.
static __inline const Mission *mission_named(const char *text)
{
    char *end;
    const long number = strtol(text, &end, 10);
    if (end != text && !*end) return number >= 1 && number <= _countof(missions) ? &missions[number - 1] : NULL;
    const Mission *m = mission_on(text, 0);
    for (int i = 0; !m && i < _countof(missions); i++)
        if (same_words(text, missions[i].title) || (!missions[i].prologue && !_strnicmp(missions[i].map, "sp_", 3) && same_words(text, missions[i].map + 3))) m = &missions[i];
    return m;
}

// A map without its file ends the game with a message box, on both PCs (docs/re/LEVEL-LOAD.md).
static __inline int have_map(const char *name)
{
    char folder[MAX_PATH], path[2 * MAX_PATH];
    WIN32_FIND_DATAA found;
    const DWORD n = GetModuleFileNameA(NULL, folder, sizeof(folder));
    char *slash = n && n < sizeof(folder) ? strrchr(folder, '\\') : NULL;
    if (!slash) return 1; // then the game has to find out
    *slash = 0;
    _snprintf_s(path, sizeof(path), _TRUNCATE, "%s\\zone\\*", folder);
    const HANDLE list = FindFirstFileA(path, &found);
    if (list == INVALID_HANDLE_VALUE) return 1;
    int have = 0;
    do {
        if (!(found.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY)) continue;
        _snprintf_s(path, sizeof(path), _TRUNCATE, "%s\\zone\\%s\\%s.ff", folder, found.cFileName, name);
        have = GetFileAttributesA(path) != INVALID_FILE_ATTRIBUTES;
    } while (!have && FindNextFileA(list, &found));
    FindClose(list);
    return have;
}

typedef struct { const Mission *mission; char map[64], start[64]; int has_start; } TypedMission; // mission NULL: map is what was typed

// "<command> down the rabbit hole yard_one": the longest run of words that names a mission wins, the rest is the start point.
// So titles need no quotes. Only inside a console command with at least one word after it.
static __inline TypedMission typed_mission(void)
{
    TypedMission t = {0};
    const int n = con_argc();
    int end = n;
    for (; end > 1; end--) {
        char text[160] = "";
        for (int i = 1; i < end; i++) {
            if (i > 1) strncat_s(text, sizeof(text), " ", _TRUNCATE);
            strncat_s(text, sizeof(text), con_argv(i), _TRUNCATE);
        }
        t.mission = mission_named(text);
        if (t.mission) break;
    }
    if (!t.mission) end = 2;
    strncpy_s(t.map, sizeof(t.map), t.mission ? t.mission->map : con_argv(1), _TRUNCATE);
    for (int i = end; i < n; i++) {
        if (i > end) strncat_s(t.start, sizeof(t.start), " ", _TRUNCATE);
        strncat_s(t.start, sizeof(t.start), con_argv(i), _TRUNCATE);
    }
    t.has_start = end < n;
    return t;
}
