// Writes down which part of a mission the two reached last, so that the launcher can offer to go on there the next time: a checkpoint is
// gone when the game closes. On both PCs, because the other one may host then. The mission's script says where they are (follow_parts in
// content/src/maps/_cw3.gsc, the setting cw3_part: "<map> <start point>", and "<map> won"), saves.c when the mission is over. A mission that is
// begun again from its start keeps what stood there until the first part is reached.
#include "mod.h"
#include "parts.h"
#include "session.h"
#include <stdlib.h>

static char seen[MAP_MAX + START_MAX]; // the last text of the script
static const Part *reached;            // since the mission was started; saves.c and launch.c ask for it in the same run of the game
static char won[MAP_MAX];

static int put(const char *map, const char *start) // start NULL: nothing to go on with
{
    wchar_t path[MAX_PATH], key[MAP_MAX], value[START_MAX];
    if (!mod_path(path, MAX_PATH, PARTS_FILE)) return 0;
    swprintf_s(key, MAP_MAX, L"%S", map);
    swprintf_s(value, START_MAX, L"%S", start ? start : "");
    return WritePrivateProfileStringW(L"parts", key, start ? value : NULL, path);
}

static void frame(void)
{
    static ULONGLONG next;
    const ULONGLONG now = GetTickCount64();
    if (now < next) return;
    next = now + 500;
    const char *text = dvar_get("cw3_part");
    if (!strcmp(text, seen)) return;
    strncpy_s(seen, sizeof(seen), text, _TRUNCATE);
    char map[MAP_MAX];
    const size_t n = strcspn(seen, " ");
    if (!seen[n] || strncpy_s(map, sizeof(map), seen, min(n, sizeof(map) - 1))) return;
    if (!strcmp(seen + n + 1, "won")) { // and the credits still roll: the one who closes the game now has won as well
        strcpy_s(won, sizeof(won), map);
        if (!launch_is_prologue() && put(map, NULL)) log_printf("parts: %s is won, the next time it begins at its start", map);
        return;
    }
    const Part *part = part_named(map, seen + n + 1);
    if (!part || launch_is_prologue()) return; // (the prologue has the map of Persona Non Grata. The game's own setting is 0 again when it is won)
    reached = part;
    const int good = put(part->map, part->start);
    log_printf("parts: %s, they got to %s (%s)%s", part->map, part->words, part->start, good ? "" : ", which cannot be written down");
}

void parts_over(const char *map) // the mission is won: the next time it begins at its start
{
    dvar_set("cw3_part", "");
    *seen = 0;
    strncpy_s(won, sizeof(won), map, _TRUNCATE);
    if (!launch_is_prologue()) put(map, NULL);
}

void parts_begin(void) // on both PCs, before the scripts of the mission run: what they say then is new, even when it is the same as before
{
    dvar_set("cw3_part", "");
    *seen = *won = 0;
    reached = NULL;
}

const char *parts_again(const char *map)
{
    if (!_stricmp(won, map)) return NULL;
    return reached && !_stricmp(reached->map, map) ? reached->start : "";
}

const cw3_module mod_parts = { "parts", NULL, frame, NULL };
