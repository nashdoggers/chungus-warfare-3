// Tests src/parts.c without the game: what the script says goes into parts.ini, and it goes away when the mission is won. The clock is ours.
#include <windows.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static ULONGLONG clock_ms = 5000000;
#define GetTickCount64() clock_ms
#include "../parts.c"

static int failed, passed, no_folder;
#define CHECK(c) do { if (c) passed++; else { failed++; printf("  FAILED line %d: %s\n", __LINE__, #c); } } while (0)

static char part[200];
static int prologue; // launch.c knows it. The game's own setting is "0" as soon as the Prologue is won, so nobody may ask that one.
static wchar_t folder[MAX_PATH];
static int logged;
const char *dvar_get(const char *name) { return !strcmp(name, "cw3_part") ? part : !strcmp(name, "prologue_select") ? "0" : ""; }
int launch_is_prologue(void) { return prologue; }
void dvar_set(const char *name, const char *value) { if (!strcmp(name, "cw3_part")) strcpy_s(part, sizeof(part), value); }
void log_printf(const char *format, ...) { (void)format; logged++; }
int mod_path(wchar_t *out, size_t count, const wchar_t *name) { return !no_folder && _snwprintf_s(out, count, _TRUNCATE, L"%s\\%s", folder, name) > 0; }

static const char *there(const char *map) // what the launcher will find
{
    static char out[100];
    wchar_t path[MAX_PATH], key[64], value[100];
    if (!mod_path(path, MAX_PATH, PARTS_FILE)) return "";
    swprintf_s(key, 64, L"%S", map);
    GetPrivateProfileStringW(L"parts", key, L"", value, 100, path);
    sprintf_s(out, sizeof(out), "%S", value);
    return out;
}
static void says(const char *text) { strcpy_s(part, sizeof(part), text); clock_ms += 600; mod_parts.frame(); }

int main(void)
{
    wchar_t file[MAX_PATH];
    GetTempPathW(MAX_PATH - 40, folder);
    swprintf_s(folder + wcslen(folder), 40, L"cw3-parts-%lu", GetCurrentProcessId());
    CreateDirectoryW(folder, NULL);

    says("");
    CHECK(!logged && !*there("sp_dubai"));
    says("sp_dubai elevator");
    CHECK(!strcmp(there("sp_dubai"), "elevator") && logged == 1);
    says("sp_dubai elevator");
    CHECK(logged == 1); // once for each part
    strcpy_s(part, sizeof(part), "sp_dubai top_floor"), mod_parts.frame();
    CHECK(!strcmp(there("sp_dubai"), "elevator")); // not in every frame
    clock_ms += 600, mod_parts.frame();
    CHECK(!strcmp(there("sp_dubai"), "top_floor"));
    says("sp_ny_manhattan 15 broad"); // a start point with a space
    CHECK(!strcmp(there("sp_ny_manhattan"), "15 broad") && !strcmp(there("sp_dubai"), "top_floor")); // each mission by itself

    // nothing the launcher could not offer
    logged = 0;
    static const char *const strange[] = {"sp_dubai", "sp_dubai ", "sp_dubai nowhere", "nowhere elevator", " elevator", "hijack elevator", "a_map_with_a_name_that_is_much_longer_than_any_map_of_the_game_can_be_at_all elevator"};
    for (int i = 0; i < _countof(strange); i++) says(strange[i]);
    CHECK(!logged && !strcmp(there("sp_dubai"), "top_floor") && !*there("nowhere") && !*there("hijack"));
    char longest[200];
    memset(longest, 'x', 199), longest[199] = 0;
    says(longest);
    CHECK(!logged);

    // the prologue has the map of Persona Non Grata
    says("sp_intro courtyard");
    CHECK(!strcmp(there("sp_intro"), "courtyard"));
    prologue = 1;
    says("sp_intro slide");
    CHECK(!strcmp(there("sp_intro"), "courtyard"));
    parts_over("sp_intro");
    CHECK(!strcmp(there("sp_intro"), "courtyard") && !*part);
    prologue = 0;

    // won: from the beginning the next time, and the other missions stay
    says("sp_dubai finale_crash_site");
    parts_over("sp_dubai");
    clock_ms += 600, mod_parts.frame();
    CHECK(!*there("sp_dubai") && !strcmp(there("sp_ny_manhattan"), "15 broad"));
    says("sp_dubai lobby"); // played again
    CHECK(!strcmp(there("sp_dubai"), "lobby"));

    // won while the credits still roll: gone at once, whoever closes the game then. The end of the credits may come as well.
    logged = 0;
    says("sp_dubai won");
    CHECK(!*there("sp_dubai") && !strcmp(there("sp_ny_manhattan"), "15 broad") && logged == 1);
    says("sp_dubai won");
    CHECK(logged == 1);
    parts_over("sp_dubai");
    clock_ms += 600, mod_parts.frame();
    CHECK(!*there("sp_dubai"));
    says("sp_dubai elevator");
    CHECK(!strcmp(there("sp_dubai"), "elevator"));
    prologue = 1; // the prologue is won, Persona Non Grata keeps its part
    says("sp_intro won");
    CHECK(!strcmp(there("sp_intro"), "courtyard"));
    prologue = 0;

    // launch.c asks where to start the same mission again when the line has dropped
    parts_begin();
    CHECK(!*part && !*parts_again("sp_dubai")); // a new start: nothing reached
    says("sp_dubai elevator");
    says("sp_dubai restaurant_entrance");
    CHECK(!strcmp(parts_again("sp_dubai"), "restaurant_entrance") && !*parts_again("sp_berlin")); // where they were, and only for this mission
    parts_begin(), says("sp_dubai restaurant_entrance"); // begun there: the script says the same text again
    CHECK(!strcmp(parts_again("sp_dubai"), "restaurant_entrance"));
    says("sp_dubai won");
    CHECK(!parts_again("sp_dubai") && !*there("sp_dubai") && !*parts_again("sp_berlin"));
    parts_begin();
    CHECK(!*parts_again("sp_dubai") && !*there("sp_dubai")); // somebody plays it once more
    says("sp_dubai lobby"), parts_over("sp_dubai");
    CHECK(!parts_again("sp_dubai"));
    parts_begin(), prologue = 1, says("sp_intro won"); // the Prologue: won, and the part of Persona Non Grata stays
    CHECK(!parts_again("sp_intro") && !strcmp(there("sp_intro"), "courtyard"));
    parts_begin(), prologue = 0;

    no_folder = 1;
    logged = 0;
    says("sp_dubai elevator");
    CHECK(logged == 1); // it says so and goes on
    no_folder = 0;

    // the table: nothing twice, and every text fits where it goes
    for (int i = 0; i < _countof(parts); i++) {
        CHECK(is_map_text(parts[i].map) && is_start_text(parts[i].start) && part_named(parts[i].map, parts[i].start) == &parts[i]);
        CHECK(strlen(parts[i].map) + strlen(parts[i].start) + 2 < 64); // what a setting of the game takes in the tests of saves.c
    }

    mod_path(file, MAX_PATH, PARTS_FILE);
    WritePrivateProfileStringW(NULL, NULL, NULL, file);
    DeleteFileW(file);
    CHECK(RemoveDirectoryW(folder));
    printf("parts: %d checks passed, %d failed\n", passed, failed);
    return failed != 0;
}
