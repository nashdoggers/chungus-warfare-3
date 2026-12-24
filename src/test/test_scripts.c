// Tests src/scripts.c with src/delta.c without the game: which script a mission gets, whole ones and patches, and what the game may
// do to them. The stand-in for the game writes into every script it loads, as the real one does.
#include <windows.h>
#include <setjmp.h>
#include <stdint.h>
#include "../scripts.c"
#include "../delta.c"

static int failed, passed, talk;
#define CHECK(c) do { if (c) passed++; else { failed++; printf("  FAILED line %d: %s\n", __LINE__, #c); } } while (0)

// ---- the game -----------------------------------------------------------------------------------

typedef struct { ScriptFile file; uint8_t code[64], first_code[64]; } GameScript;
static GameScript game_script[4];
static uint8_t *pool, *pool_at, *program_at, coop;
static int high = POOL_SIZE, params, levels, main_runs, asked, emptied, closed;
static unsigned running_sum;
static Dvar dvars[] = {{"cw3_player2", 0}, {"start", 0}, {"g_gravity", 0x80}, {"name", 1}, {"a10_strike_controls", 1}, {"more_one", 1}, {"solo_play", 0x100}, {"", 0x100}}; // solo_play: the program's own, not a text (29DB52). The last one gets its name when somebody makes it
static Dvar *const colours = &dvars[ARRAYSIZE(dvars) - 1];
static char colours_now[32], colours_first[32]; // its value and its first one, which the game goes back to
static unsigned flags_inside;
static const char *extra_dvars = "";
static struct { Dvar d; char name[48], value[64], first[64]; } made[1200]; // the settings that scripts made. They stay for as long as the program runs
static int made_count;
static struct { char name[48], value[64]; } kept[1200]; // the settings in the checkpoint
static int kept_count;
static int setting_lines, back_lines; // in the log: what scripts read, what was put back

static void fake_pmem_init(void) { pool_at = program_at = pool; high = POOL_SIZE; }
static void *fake_find_asset(int type, const char *name, int create)
{
    (void)create;
    asked++;
    for (int i = 0; type == 0x27 && i < ARRAYSIZE(game_script); i++) if (game_script[i].file.name && !strcmp(game_script[i].file.name, name)) return &game_script[i].file;
    return NULL;
}
static int fake_is_default(int type, const char *name) { return fake_find_asset(type, name, 0) == NULL; }
static void fake_begin_load(void) { emptied++; }
static void fake_set_scripts(void *list) { (void)list; closed++; }
static void fake_load_level(void) { levels++; }
static int fake_handle(const char *file, int name) { return !strcmp(file, MAIN_SCRIPT) && name == NAME_MAIN ? 77 : 0; }
static unsigned short fake_exec(int handle, int n) { (void)n; main_runs += handle == 77; return 5; }
static void fake_free_thread(unsigned short thread) { (void)thread; }
static void fake_register(void *code, int type, int number) { (void)code, (void)type, (void)number; }
static int fake_params(void) { return params; }
static const char *fake_get_string(int i) { (void)i; return ""; }
static const char *fake_text(unsigned id) { (void)id; return "text"; }
static int made_at(const char *name) { for (int i = 0; i < made_count; i++) if (!_stricmp(made[i].name, name)) return i; return -1; }
static Dvar *fake_find_var(const char *name)
{
    for (int i = 0; i < ARRAYSIZE(dvars); i++) if (!_stricmp(dvars[i].name, name)) return &dvars[i];
    return made_at(name) < 0 ? NULL : &made[made_at(name)].d;
}
static Dvar *fake_set(const char *name, const char *text, int source) // 2C5990: a new one gets the flag 100h, and its first value for ever
{
    (void)source;
    if (!fake_find_var(name)) {
        strcpy_s(made[made_count].name, 48, name), strcpy_s(made[made_count].first, 64, text);
        made[made_count].d = (Dvar){made[made_count].name, 0x100, 7}, made_count++;
    }
    if (made_at(name) >= 0) strcpy_s(made[made_at(name)].value, 64, text);
    return fake_find_var(name);
}
static char order[8]; // while the game writes its settings into a checkpoint: b before, s the game itself, e after
static void note_order(char c) { const size_t n = strlen(order); if (n + 1 < sizeof(order)) order[n] = c, order[n + 1] = 0; }
void sync_checkpoint_settings(int begins) { note_order(begins ? 'b' : 'e'); }
static void fake_save(void *memory, unsigned flags) // 2C5140
{
    note_order('s');
    (void)memory, kept_count = 0;
    for (int i = 0; i < made_count; i++) if (made[i].d.flags & flags) strcpy_s(kept[kept_count].name, 48, made[i].name), strcpy_s(kept[kept_count++].value, 64, made[i].value);
}
static void fake_restore(void *memory) { (void)memory; for (int i = 0; i < kept_count; i++) fake_set(kept[i].name, kept[i].value, 0); } // 2C3DE0
static Dvar *fake_register_bool(const char *name, int value, unsigned flags, const char *text) { (void)name, (void)value, (void)flags, (void)text; return NULL; }
static const char *fake_getdvar(const char *name, const char *fallback) { const Dvar *d = fake_find_var(name); flags_inside = d ? d->flags : 0; return d && d->flags & VISIBLE ? d == colours ? colours_now : made_at(name) >= 0 ? made[made_at(name)].value : "its value" : fallback; }
static uint8_t *script_at; // where the running script is
static void script_sets(const char *value) // a script's setdvar (149E50): the first value is the one it goes back to
{
    if (!*colours->name) colours->name = COLOURS, strcpy_s(colours_first, 32, value);
    strcpy_s(colours_now, 32, value);
}
void dvar_set(const char *name, const char *value) { if (!strcmp(name, COLOURS)) script_sets(value); }
static int fake_load(const char *name);

// The end of a load: the game leaves everything as it is and is back in the menu. (4611: setjmp and cleaning up, there is nothing to clean here)
#pragma warning(disable : 4611)
static jmp_buf menu;
static int stops, game_quits;
static char stop_text[600], failed_text[300], ended_text[600];
static void fake_error(int code, const char *format, ...)
{
    va_list ap;
    va_start(ap, format);
    vsprintf_s(stop_text, sizeof(stop_text), format, ap);
    va_end(ap);
    if (code != 1) { printf("  FAILED: error code %d does not lead back to the menu\n", code); failed++; }
    stops++;
    longjmp(menu, 1);
}
static void fake_compile_error(void *where_at, const char *format, ...) { (void)where_at, (void)format; game_quits++; }
void launch_failed(const char *why) { strcpy_s(failed_text, sizeof(failed_text), why); }
void lan_end(const char *text) { strcpy_s(ended_text, sizeof(ended_text), text); }
void log_flush(void) {}
void *game_raw(uint32_t rva) { return rva == 0x23C700 ? (void *)fake_error : NULL; }

static struct { const char *name; void *at, *mine; } sites[] = {
    {"Scr_LoadScript", (void *)fake_load}, {"Scr_GetFunctionHandle", (void *)fake_handle}, {"Scr_ExecThread", (void *)fake_exec}, {"Scr_FreeThread", (void *)fake_free_thread},
    {"Scr_RegisterFunction", (void *)fake_register}, {"Scr_GetNumParam", (void *)fake_params}, {"Scr_GetString", (void *)fake_get_string}, {"SL_ConvertToString", (void *)fake_text},
    {"Dvar_RegisterBool", (void *)fake_register_bool}, {"Dvar_FindVar", (void *)fake_find_var}, {"script lookup", (void *)fake_find_asset}, {"script missing check", (void *)fake_is_default},
    {"script memory", (void *)fake_pmem_init}, {"Scr_BeginLoadScripts", (void *)fake_begin_load}, {"GScr_SetScripts", (void *)fake_set_scripts}, {"Scr_LoadLevel", (void *)fake_load_level},
    {"setdvar", (void *)fake_set}, {"setdvarifuninitialized", (void *)fake_set}, {"setdvarifuninitialized, the look before", (void *)fake_find_var},
    {"settings into a checkpoint", (void *)fake_save}, {"settings out of a checkpoint", (void *)fake_restore}, {"scripts: Com_Error", (void *)fake_error}, {"getdvar in co-op", (void *)fake_getdvar}, {"pool_base", &pool_at}, {"pool_high", &high}, {"program", &program_at}, {"checksum", &running_sum}, {"coop_active", &coop}, {"script_pos", &script_at}};
static void *site(const char *name) { for (int i = 0; i < ARRAYSIZE(sites); i++) if (!strcmp(sites[i].name, name)) return &sites[i]; return NULL; }
static void *at(const char *name) { return site(name) ? *(void **)((char *)site(name) + sizeof(char *)) : NULL; }
static void *mine(const char *name) { return *(void **)((char *)site(name) + 2 * sizeof(char *)); }

void *game_at(const char *name, uint32_t rva, const char *bytes) { (void)rva, (void)bytes; return at(name); }
void *game_data_at(const char *name, uint32_t rva, const char *bytes) { (void)rva, (void)bytes; return at(name); }
HookResult hook_install(const char *name, void *target, void *replacement, void **original)
{
    *original = target;
    for (int i = 0; i < ARRAYSIZE(sites); i++) if (!strcmp(sites[i].name, name)) sites[i].mine = replacement;
    return HOOK_OK;
}
HookResult hook_call_site(const char *name, void *target, void *replacement, void **original) { return hook_install(name, target, replacement, original); }
const char *hook_result_text(HookResult r) { (void)r; return ""; }
const char *cfg_str(const char *key, const char *fallback) { return !strcmp(key, "script_dvars") ? extra_dvars : fallback; }
static int dev;
int cfg_int(const char *key, int fallback) { return !strcmp(key, "dev") ? dev : fallback; }
static const char *map_name = "sp_test";
const char *dvar_get(const char *name) { return !strcmp(name, "coop_mapName") ? map_name : made_at(name) >= 0 ? made[made_at(name)].value : ""; }
void con_command(const char *name, void (*run)(void)) { (void)name, (void)run; }
const char *con_argv(int i) { (void)i; return ""; }
static char patch_status[256], scripts_status[256];
void status_set(const char *key, const char *format, ...)
{
    va_list ap;
    va_start(ap, format);
    if (!strcmp(key, "script_patch")) vsprintf_s(patch_status, 256, format, ap);
    if (!strcmp(key, "scripts")) vsprintf_s(scripts_status, 256, format, ap);
    va_end(ap);
}
void log_printf(const char *format, ...)
{
    va_list ap;
    setting_lines += !strncmp(format, "scripts: setting", 16), back_lines += !strncmp(format, "scripts: somebody changed", 25);
    if (!talk) return;
    va_start(ap, format);
    printf("    "), vprintf(format, ap), printf("\n");
    va_end(ap);
}
int mod_path(wchar_t *out, size_t count, const wchar_t *name) { return _snwprintf_s(out, count, _TRUNCATE, L"build\\scripts-test\\%s", name) > 0; }

// ---- files --------------------------------------------------------------------------------------

static uint8_t file[0x50000];
static size_t file_size;
static void add(const void *data, size_t n) { memcpy(file + file_size, data, n); file_size += n; }
static void add32(uint32_t v) { add(&v, 4); }
static void save(const char *name)
{
    char path[200];
    FILE *f = NULL;
    sprintf_s(path, sizeof(path), "build\\scripts-test\\scripts\\%s", name);
    if (fopen_s(&f, path, "wb") || !f) { printf("cannot write %s\n", path); exit(2); }
    fwrite(file, 1, file_size, f);
    fclose(f);
}
static void forget(const char *name) { char path[200]; sprintf_s(path, sizeof(path), "build\\scripts-test\\scripts\\%s", name); DeleteFileA(path); }

// (every script's code starts with a 0, scripts.c looks for it)
static void whole(const char *name, const char *file_name, const void *code, int code_size, const char *text, int text_size)
{
    int packed_size = 0;
    uint8_t *packed = zlib_store((const uint8_t *)text, text_size, &packed_size);
    file_size = 0;
    add(name, strlen(name) + 1), add32(packed_size), add32(text_size), add32(code_size + 1), add(packed, packed_size), add("", 1), add(code, code_size);
    free(packed);
    save(file_name);
}

// The patch that makes "code of ours!" out of "code of the game", and one text more.
static const char old_code[] = "code of the game", new_code[] = "code of ours!", old_text[] = "one\0two", new_text[] = "one\0two\0ours";
static void patch(const char *file_name)
{
    uint8_t sum[32];
    file_size = 0;
    add("CW3P\1\0\0\0", 8);
    hash_of(old_code, 16, old_text, 8, sum), add(sum, 32);
    hash_of(new_code, 13, new_text, 13, sum), add(sum, 32);
    add32(16), add32(13), add32(8), add32(13);
    add32(1), add32(8), add32(8), add32(5), add("ours!", 5);
    add32(1), add32(8), add32(0), add32(5), add("ours", 5);
    save(file_name);
}

static void game_has(int i, const char *name, const char *code, const char *text, int text_size)
{
    GameScript *s = &game_script[i];
    int packed_size = 0;
    memset(s, 0, sizeof(*s));
    memcpy(s->code, code, strlen(code)), memcpy(s->first_code, s->code, sizeof(s->code));
    const void *packed = zlib_store((const uint8_t *)text, text_size, &packed_size);
    s->file = (ScriptFile){name, packed_size, text_size, (int)strlen(code), 0, packed, s->code};
}

// ---- a mission load -----------------------------------------------------------------------------

static const ScriptFile *given[8];
static ScriptFile answers[8];
static uint8_t given_code[8][64]; // as it was before the game wrote into it
static char given_name[8][64];
static int missing[8], given_count;

static int fake_load(const char *name) // 25B7F0: asks, looks whether it is missing, then writes numbers of this session into the code
{
    const int n = given_count++;
    strcpy_s(given_name[n], 64, name);
    given[n] = ((void *(*)(int, const char *, int))mine("script lookup"))(0x27, name, 0);
    missing[n] = ((int (*)(int, const char *))mine("script missing check"))(0x27, name);
    if (!given[n]) return 0;
    answers[n] = *given[n]; // (the next answer is in the same place)
    memcpy(given_code[n], given[n]->code, min(given[n]->code_size, 64));
    memset(given[n]->code, 0xEE, 4);
    return 1;
}

static void game_starts_a_level(void) // 1354BC: at every start and restart
{
    if (colours->flags & 0x40) strcpy_s(colours_now, 32, colours_first);
    for (int i = 0; i < made_count; i++) if (made[i].d.flags & 0x40) strcpy_s(made[i].value, 64, made[i].first);
}

static int mission(int with_coop, const char *a, const char *b) // 0: it did not start
{
    coop = (uint8_t)with_coop;
    given_count = 0;
    *patch_status = *stop_text = *failed_text = *ended_text = 0;
    if (setjmp(menu)) return 0;
    game_starts_a_level();
    ((void (*)(void))mine("Scr_BeginLoadScripts"))();
    if (a) fake_load(a);
    if (b) fake_load(b);
    ((void (*)(void *))mine("GScr_SetScripts"))(NULL);
    ((void (*)(void))mine("Scr_LoadLevel"))();
    return 1;
}
// A mission for two that must not start: the load ends before the game has closed it, and player, launcher and log are told the same.
static int is_stopped(const char *a, const char *b, const char *what_to_do)
{
    const int stops_before = stops, closed_before = closed;
    const int ok = !mission(1, a, b) && stops == stops_before + 1 && closed == closed_before && *stop_text == '\x15' && strstr(stop_text, what_to_do) && strstr(failed_text, what_to_do) && strstr(ended_text, what_to_do);
    if (!ok) printf("    %d stops, \"%s\" \"%s\" \"%s\"\n", stops - stops_before, *stop_text ? stop_text + 1 : "", failed_text, ended_text);
    return ok;
}
static void next_mission_file(void) { for (int i = 0; i < 4; i++) memcpy(game_script[i].code, game_script[i].first_code, 64); } // the game reads its level file again

static int is_code(int n, const char *code) { return given[n] && answers[n].code_size == (int)strlen(code) && !memcmp(given_code[n], code, strlen(code)); }
static int is_whole(int n, const char *code) { return given[n] && answers[n].code_size == (int)strlen(code) + 1 && !memcmp(given_code[n] + 1, code, strlen(code)); }
static int is_text(int n, const char *text, int size)
{
    uint8_t out[64];
    return given[n] && answers[n].text_size == size && zlib_unpack(answers[n].packed, answers[n].packed_size, out, size) && !memcmp(out, text, size);
}
static int in_our_room(int n) { const uint8_t *p = answers[n].code; return p >= pool + POOL_SIZE - OUR_POOL && p < pool + POOL_SIZE && !((p - pool) & 15); }

// What scripts do with settings.
static const char *reads_as(const char *name, const char *fallback) { return ((const char *(*)(const char *, const char *))mine("getdvar in co-op"))(name, fallback); }
static void sets(const char *name, const char *value) { ((Dvar *(*)(const char *, const char *, int))mine("setdvar"))(name, value, 2); }
static void sets_if_new(const char *name, const char *value) // 149F60: only a setting without a value gets one
{
    const Dvar *d = ((Dvar *(*)(const char *))mine("setdvarifuninitialized, the look before"))(name);
    if (!d || !*dvar_get(name)) ((Dvar *(*)(const char *, const char *, int))mine("setdvarifuninitialized"))(name, value, 2);
}
static void restart(void) { game_starts_a_level(), ((void (*)(void))mine("Scr_LoadLevel"))(); } // the scripts stay loaded, their main runs again
static void checkpoint(void) { ((void (*)(void *, unsigned))mine("settings into a checkpoint"))(NULL, 0x40); }
static void back_to_checkpoint(void) { game_starts_a_level(), ((void (*)(void *))mine("settings out of a checkpoint"))(NULL); } // no main runs
static unsigned flags_of(const char *name) { return fake_find_var(name)->flags; }
static void typed(const char *name, const char *value) { fake_set(name, value, 1); } // into the console of this PC, or a line in its commands.txt
static void resume_alone(void) // "Resume Game" from the menu: the scripts are loaded, a save is read, no main runs (26A90F)
{
    coop = 0;
    game_starts_a_level();
    ((void (*)(void))mine("Scr_BeginLoadScripts"))(), fake_load("224"), ((void (*)(void *))mine("GScr_SetScripts"))(NULL);
    ((void (*)(void *))mine("settings out of a checkpoint"))(NULL);
}

static void settings_of_scripts(void)
{
    // the lift in Dust to Dust: it writes its speed and reads it back
    CHECK(mission(1, "224", NULL) && !strcmp(reads_as("scr_elevator_accel", ""), ""));
    sets("scr_elevator_accel", "0.2");
    CHECK(!strcmp(reads_as("scr_elevator_accel", ""), "0.2") && !strcmp(reads_as("SCR_elevator_accel", ""), "0.2") && flags_inside & VISIBLE && flags_of("scr_elevator_accel") == 0x100);
    sets("more_one", "x"); // the program's own setting: it can differ between the PCs
    CHECK(!strcmp(reads_as("more_one", "no"), "no") && !strcmp(reads_as("never_written", "no"), "no"));
    sets("solo_play", "1"), sets_if_new("solo_play", "1"); // the program's own as well, though it has the flag of those that scripts make
    CHECK(!strcmp(reads_as("solo_play", "no"), "no"));

    // what an earlier mission left behind does not count, for no way to write one
    sets_if_new("hostage_missionfail", "0"), sets("hostage_missionfail", "1");
    sets_if_new("hostage_missionfail", "0");
    CHECK(!strcmp(reads_as("hostage_missionfail", ""), "1"));
    CHECK(mission(1, "224", NULL) && !strcmp(reads_as("hostage_missionfail", ""), "") && !strcmp(reads_as("scr_elevator_accel", "no"), "no"));
    sets_if_new("hostage_missionfail", "0");
    CHECK(!strcmp(reads_as("hostage_missionfail", ""), "0"));
    CHECK(mission(0, "224", NULL)); // alone, on this PC only: the game's own ways
    sets("only_here", "7"), sets_if_new("only_here", "8");
    *order = 0;
    checkpoint();
    CHECK(!strcmp(order, "bse")); // the number of the zoom is the shared one while the game writes the settings
    CHECK(!strcmp(dvar_get("only_here"), "7") && !kept_count);
    CHECK(mission(1, "224", NULL) && !strcmp(reads_as("only_here", ""), ""));
    sets_if_new("only_here", "8");
    CHECK(!strcmp(reads_as("only_here", ""), "8"));

    // a restart begins with nothing as well, though no script is loaded again
    restart();
    CHECK(!strcmp(reads_as("only_here", ""), ""));
    sets_if_new("only_here", "9");
    CHECK(!strcmp(reads_as("only_here", ""), "9"));

    // a checkpoint: all as it was when it was made, also when this PC was a few steps ahead of the other one
    sets("zoom", "0"), sets("zoom", "1"), sets("cw3_word", "early"), sets("other", "");
    fake_find_var("other")->flags |= 0x40; // has it for a reason of its own
    checkpoint();
    CHECK(kept_count == 3 && flags_of("zoom") == 0x100 && flags_of("other") == 0x140); // only_here, zoom, other
    sets("zoom", "2"), sets("too_late", "3"), sets("cw3_word", "late");
    CHECK(!strcmp(reads_as("too_late", ""), "3"));
    for (int i = 0; i < 2; i++) { // twice the same one
        back_to_checkpoint();
        CHECK(!strcmp(reads_as("zoom", ""), "1") && !strcmp(reads_as("only_here", ""), "9") && !strcmp(reads_as("too_late", "no"), "no") && !*dvar_get("too_late"));
        CHECK(!strcmp(reads_as("other", "no"), "") && !strcmp(reads_as("cw3_word", ""), "late") && flags_of("zoom") == 0x100);
        sets_if_new("too_late", "4");
        CHECK(!strcmp(reads_as("too_late", ""), "4"));
    }
    checkpoint(); // one that is made after a load
    CHECK(kept_count == 4);
    CHECK(mission(1, "224", NULL));
    checkpoint();
    CHECK(kept_count == 1); // of an earlier mission nothing (the one is "other": its flag is not ours to take)

    // typed on this PC only: the partner's scripts read what they wrote, so ours do, too, and so does the checkpoint
    back_lines = 0;
    sets("scr_elevator_speed", "96"), typed("scr_elevator_speed", "400");
    CHECK(!strcmp(reads_as("scr_elevator_speed", ""), "96") && !strcmp(dvar_get("scr_elevator_speed"), "96") && back_lines == 1);
    typed("scr_elevator_speed", ""), sets_if_new("scr_elevator_speed", "50");
    CHECK(!strcmp(reads_as("scr_elevator_speed", ""), "96"));
    typed("scr_elevator_speed", "400"), checkpoint(), back_to_checkpoint();
    CHECK(!strcmp(reads_as("scr_elevator_speed", ""), "96"));
    sets("scr_elevator_speed", "97"), back_to_checkpoint();
    CHECK(!strcmp(reads_as("scr_elevator_speed", ""), "96") && back_lines == 3); // going back is no change by somebody
    for (int i = 0; i < 50; i++) typed("scr_elevator_speed", "400"), reads_as("scr_elevator_speed", "");
    CHECK(back_lines == 20);
    typed("too_soon", "1");
    CHECK(!strcmp(reads_as("too_soon", "no"), "no"));

    // "Resume Game" alone, after a mission for two: what that one wrote is not in the save. It stays as the game has it: alone an empty one
    // is no default of the call but a 0, and with "mission_fail_enabled" on 0 no mistake ends the mission
    kept_count = 0;
    CHECK(mission(1, "224", NULL));
    sets("mission_fail_enabled", "1"), resume_alone();
    CHECK(!strcmp(dvar_get("mission_fail_enabled"), "1") && !written_count);

    // left empty on purpose, whatever scripts write
    CHECK(mission(1, "224", NULL));
    sets_if_new("breach_requires_friendlies_in_position", "1"), sets("pip_enabled", "1"), sets("aa_deaths", "1"), sets("scr_zodiac_test", "1");
    CHECK(!strcmp(reads_as("scr_zodiac_test", ""), ""));
    CHECK(!strcmp(reads_as("breach_requires_friendlies_in_position", ""), "") && !strcmp(reads_as("pip_enabled", "0"), "0") && !strcmp(reads_as("aa_deaths", ""), ""));

    // the log: each value of one that changes now and then, a few of one that counts
    setting_lines = 0;
    sets("slow", "1"), reads_as("slow", ""), reads_as("slow", ""), sets("slow", "2"), reads_as("slow", "");
    CHECK(setting_lines == 2);
    for (int i = 0; i < 50; i++) { char n[8]; sprintf_s(n, 8, "%d", i), sets("fast", n), reads_as("fast", ""); }
    CHECK(setting_lines == 7 && !strcmp(reads_as("fast", ""), "49"));

    map_name = "so_test"; // Spec Ops: as the game made it
    CHECK(mission(1, "224", NULL));
    sets("zoom", "5"), sets_if_new("only_here", "10");
    CHECK(!strcmp(reads_as("zoom", "no"), "no") && !strcmp(dvar_get("only_here"), "9"));
    map_name = "sp_test";

    // more than the list holds: the rest stays hidden, nothing breaks
    CHECK(mission(1, "224", NULL));
    for (int i = 0; i < 1030; i++) { char n[16]; sprintf_s(n, 16, "many_%d", i), sets(n, "1"); }
    CHECK(!strcmp(reads_as("many_1023", "no"), "1") && !strcmp(reads_as("many_1024", "no"), "no"));
    checkpoint(), back_to_checkpoint();
    CHECK(!strcmp(reads_as("many_1023", "no"), "1") && !strcmp(reads_as("many_1024", "no"), "no"));

    // a place in the program is not as expected: hidden as before, and the partner's mod sees that this PC is another one
    static const char *const places[] = {"getdvar in co-op", "setdvar", "setdvarifuninitialized", "setdvarifuninitialized, the look before", "settings into a checkpoint", "settings out of a checkpoint"};
    char before[17];
    strcpy_s(before, 17, scripts_fingerprint());
    for (int i = 0; i < ARRAYSIZE(places); i++) {
        void **place = (void **)((char *)site(places[i]) + sizeof(char *)), *was = *place;
        *place = NULL;
        mod_scripts.install();
        CHECK(strcmp(scripts_fingerprint(), before) && mission(1, "224", NULL));
        sets("zoom", "6");
        CHECK(!strcmp(reads_as("zoom", "no"), "no"));
        *place = was;
    }
    mod_scripts.install();
    CHECK(!strcmp(scripts_fingerprint(), before) && mission(1, "224", NULL));
    sets("zoom", "6");
    CHECK(!strcmp(reads_as("zoom", "no"), "6"));
}

// maps/_cw3 reads there why a mission failed. Only scripts make this setting; the program just looks it up, for its own screen. It is not
// on the list on purpose: that would show scripts what this PC alone has in it.
static void why_a_mission_failed(void)
{
    static const char quote[] = "ui_deadquote";
    CHECK(!is_listed(quote) && !stays_empty(quote));
    typed(quote, "@LEFT_ON_THIS_PC"); // by a mission played alone, or typed into the console
    CHECK(mission(1, "224", NULL) && !strcmp(reads_as(quote, ""), ""));
    typed(quote, "@TYPED_NOW");
    CHECK(!strcmp(reads_as(quote, ""), ""));
    sets(quote, "@A_QUOTE"), sets(quote, "NY_HARBOR_SUB_FAIL");
    CHECK(!strcmp(reads_as(quote, ""), "NY_HARBOR_SUB_FAIL"));
    typed(quote, "@TYPED_NOW"); // after the mission wrote it, on one PC only
    CHECK(!strcmp(reads_as(quote, ""), "NY_HARBOR_SUB_FAIL"));
    restart(); // the next try has not failed yet
    CHECK(!strcmp(reads_as(quote, ""), ""));
    checkpoint();
    sets(quote, "NY_HARBOR_SUB_FAIL");
    back_to_checkpoint();
    CHECK(!strcmp(reads_as(quote, ""), ""));
    fake_find_var(quote)->flags &= ~0x100u; // if the program had made it itself
    sets(quote, "NY_HARBOR_SUB_FAIL");
    CHECK(!strcmp(reads_as(quote, ""), ""));
    fake_find_var(quote)->flags |= 0x100;
}

int main(int argc, char **argv)
{
    talk = argc > 1 && !strcmp(argv[1], "--log");
    CreateDirectoryA("build\\scripts-test", NULL), CreateDirectoryA("build\\scripts-test\\scripts", NULL), CreateDirectoryA("build\\scripts-test\\scripts\\maps", NULL);
    static const char *const all[] = {"224.gscbin", "224.cw3patch", "225.gscbin", "225.cw3patch", "big.gscbin", "maps\\_cw3_main.gscbin", "maps\\_cw3.gscbin", "maps\\damaged.gscbin"};
    for (int i = 0; i < ARRAYSIZE(all); i++) forget(all[i]);
    pool = VirtualAlloc(NULL, POOL_SIZE, MEM_RESERVE | MEM_COMMIT, PAGE_READWRITE);
    pool_at = program_at = pool;
    game_has(0, "224", old_code, old_text, 8);
    game_has(1, "225", "another of the game", "x", 2);
    game_has(2, "maps/sp_test", "the mission", "y", 2);
    patch("224.cw3patch");
    whole("maps/_cw3", "maps\\_cw3.gscbin", "player two", 10, "p2", 3);
    file_size = 0, add("rubbish that is no script at all", 32), save("maps\\damaged.gscbin");

    CHECK(strstr(scripts_problem(), "switched off") != NULL); // parts = gates,lan,launch: only for tests
    dev = 1;
    CHECK(!scripts_problem());
    dev = 0;
    mod_scripts.install();
    ((void (*)(void))mine("script memory"))();
    CHECK(!strncmp(scripts_status, "ready, 2 files", 14) && high == POOL_SIZE - OUR_POOL); // the damaged one does not count
    char print[17], again[17];
    strcpy_s(print, 17, scripts_fingerprint());

    // the game has a script with other code than the patch was made for: the mission does not start. (Only before the patch has
    // worked once: from then on delta.c knows the script by its text alone, because the game writes into the code.)
    game_has(0, "224", "code of the Game", old_text, 8);
    CHECK(strstr(scripts_problem(), "maps/damaged.gscbin is damaged. Install the mod again") != NULL); // launch.c asks before it opens a lobby
    CHECK(is_stopped("224", NULL, "maps/damaged.gscbin is damaged. Install the mod again")); // and whoever starts a mission in another way
    forget("maps\\damaged.gscbin");
    CHECK(!scripts_problem());
    CHECK(is_stopped("224", "maps/_cw3", "script 224 of the game on this PC is not the one") && strstr(ended_text, "Verify integrity") && strstr(patch_status, "224: "));
    CHECK(is_stopped("maps/_cw3", "224", "script 224 of the game")); // again, and with ours first
    next_mission_file();
    CHECK(mission(0, "224", NULL) && is_code(0, "code of the Game") && given[0] == &game_script[0].file); // alone nothing of ours is needed
    next_mission_file();
    map_name = "so_test"; // Spec Ops has some scripts of its own: such a mission runs with them
    CHECK(mission(1, "224", "maps/_cw3") && is_code(0, "code of the Game") && given[0] == &game_script[0].file && is_whole(1, "player two") && *patch_status);
    map_name = "sp_test";
    next_mission_file();
    CHECK(is_stopped("224", NULL, "script 224 of the game"));
    game_has(0, "224", old_code, old_text, 8);

    // the campaign alone: nothing of ours
    mission(0, "224", "maps/_cw3");
    CHECK(given[0] == &game_script[0].file && !given[1] && missing[1] && !missing[0] && !main_runs);

    // co-op, after that mission, with the game's code still written over: the patch was remembered from before
    CHECK(game_script[0].code[0] == 0xEE);
    mission(1, "224", "maps/_cw3");
    CHECK(is_code(0, new_code) && is_text(0, new_text, 13) && in_our_room(0) && !missing[0] && !*patch_status);
    CHECK(is_whole(1, "player two") && is_text(1, "p2", 3) && in_our_room(1) && !missing[1]);
    CHECK(!strcmp(answers[0].name, "224") && !strncmp(scripts_status, "2 ours of 2,", 12));
    CHECK(!memcmp(game_script[0].code + 4, old_code + 4, 12)); // the game's own copy is not touched

    // again and again, with fresh code each time
    for (int i = 0; i < 3; i++) {
        if (i == 1) next_mission_file();
        mission(1, "maps/sp_test", "224");
        CHECK(given[0] == &game_script[2].file && is_code(1, new_code) && is_text(1, new_text, 13));
    }
    strcpy_s(again, 17, scripts_fingerprint());
    CHECK(!strcmp(print, again));

    // the text is another one, or there is no such script
    game_has(0, "224", old_code, "one\0twO", 8);
    CHECK(is_stopped("224", NULL, "script 224 of the game on this PC") && *patch_status); // only the text differs
    game_script[0].file.name = NULL;
    CHECK(is_stopped("224", NULL, "script 224 of the game on this PC") && *patch_status); // not there at all
    game_has(0, "224", old_code, old_text, 8);
    mission(1, "224", NULL);
    CHECK(is_code(0, new_code) && !*patch_status);

    // a whole script wins over a patch, whichever name comes first; another file is another fingerprint
    whole("224", "224.gscbin", "whole", 5, "w", 2);
    mission(1, "224", NULL);
    CHECK(is_whole(0, "whole") && strcmp(scripts_fingerprint(), print));
    forget("224.gscbin");
    mission(1, "224", NULL);
    CHECK(is_code(0, new_code) && !strcmp(scripts_fingerprint(), print));

    // a damaged patch
    patch("224.cw3patch");
    file[file_size - 1] ^= 1, save("224.cw3patch"); // the last letter: seen by the checksum of the result
    next_mission_file();
    CHECK(!scripts_problem() && is_stopped("224", NULL, "224.cw3patch cannot be used") && strstr(ended_text, "Install the mod again") && *patch_status);
    file_size -= 3, save("224.cw3patch"); // cut off: known before anything starts
    next_mission_file();
    CHECK(strstr(scripts_problem(), "224.cw3patch is damaged") && is_stopped("maps/_cw3", NULL, "224.cw3patch is damaged. Install the mod again"));
    CHECK(mission(0, "224", NULL) && is_code(0, old_code)); // alone: the game's own
    patch("224.cw3patch");
    forget("maps\\_cw3.gscbin"); // not all files of the package are there
    CHECK(strstr(scripts_problem(), "scripts are missing. Install the mod again") && is_stopped("224", NULL, "scripts are missing"));
    whole("maps/_cw3", "maps\\_cw3.gscbin", "player two", 10, "p2", 3);
    CHECK(!scripts_problem() && mission(1, "224", "maps/_cw3") && !strncmp(scripts_status, "2 ours of 2,", 12));

    // no room: no mission instead of a crash
    static uint8_t big[OUR_POOL + 64];
    memset(big, 'b', sizeof(big));
    game_has(3, "big", "small", "z", 2);
    whole("big", "big.gscbin", big, OUR_POOL - 17, "b", 2);
    mission(1, "big", "224");
    CHECK(answers[0].code_size == OUR_POOL - 16 && in_our_room(0) && is_code(1, new_code)); // just fits, 224 has the last 16 bytes
    whole("big", "big.gscbin", big, OUR_POOL - 1, "b", 2);
    CHECK(is_stopped("224", "big", "no room for the mod's script big") && is_code(0, new_code));
    forget("big.gscbin");

    // a script of ours calls something in one that did not fit: the game would end the whole program there. Without a misfit it still does.
    compile_error = fake_compile_error;
    game_has(1, "225", "another of the game", "x", 2);
    patch("225.cw3patch"); // for another script
    coop = 1, given_count = 0;
    if (!setjmp(menu)) {
        ((void (*)(void))mine("Scr_BeginLoadScripts"))();
        fake_load("225");
        my_compile_error(NULL, "%s", "unknown function");
        CHECK(!"it goes on after an error");
    }
    CHECK(!game_quits && strstr(stop_text, "script 225 of the game on this PC") && strstr(failed_text, "225"));
    forget("225.cw3patch");
    CHECK(mission(1, "224", NULL)); // the next one starts, nothing is left of that
    my_compile_error(NULL, "%s", "unknown function");
    CHECK(game_quits == 1);

    // the main script of ours: loaded and started with every mission in co-op
    main_runs = 0;
    whole(MAIN_SCRIPT, "maps\\_cw3_main.gscbin", "our main", 8, "m", 2);
    mission(1, "224", NULL);
    CHECK(main_runs == 1 && given_count == 2 && is_whole(1, "our main"));
    mission(0, "224", NULL);
    CHECK(main_runs == 1 && given_count == 1 && !strcmp(scripts_status, "the game's own"));
    CHECK(levels == emptied - stops && levels == closed && stops > 8);

    // settings that scripts may read in co-op
    const char *(*read)(const char *, const char *) = (const char *(*)(const char *, const char *))mine("getdvar in co-op");
    CHECK(!strcmp(read("cw3_player2", ""), "its value") && flags_inside & VISIBLE && dvars[0].flags == 0); // lent for the one call
    CHECK(!strcmp(read("start", ""), "its value") && !strcmp(read("a10_strike_controls", ""), "its value") && dvars[4].flags == 1);
    CHECK(!strcmp(read("name", "no"), "no") && !strcmp(read("more_one", "no"), "no") && !strcmp(read("g_gravity", ""), "its value"));
    extra_dvars = "other,more_*";
    CHECK(!strcmp(read("more_one", "no"), "its value") && !strcmp(read("name", "no"), "no"));
    mission(1, "224", NULL);
    CHECK(strcmp(scripts_fingerprint(), print)); // both PCs need the same list
    extra_dvars = "";

    // the name of the colours: scripts can read it in co-op, and it is empty whenever a mission starts, whatever was played before
    game_has(3, "65", "maps/_utility", "z", 2);
    colours->name = "", colours->flags = 0x100; // the game was just started, and the first mission is one alone
    CHECK(mission(0, "65", "224") && !strcmp(colours->name, COLOURS) && !*colours_first && !(colours->flags & VISIBLE)); // alone: not in saved games
    script_sets("dubai"); // on this PC only
    CHECK(mission(1, "65", "224") && !*colours_now && colours->flags & 0x40);
    const uint8_t *utility = answers[0].code, *other = answers[1].code; // where these two are now
    script_at = (uint8_t *)other + 9;
    script_sets("ny_manhattan");
    CHECK(!strcmp(read("vision_set_current", ""), "ny_manhattan") && !strcmp(read("Vision_Set_Current", ""), "ny_manhattan") && colours->flags == 0x140);
    script_at = (uint8_t *)utility + 9; // a player walks into a zone: maps/_utility goes on getting nothing, from the game itself, for the check number
    CHECK(!strcmp(read("vision_set_current", ""), "") && !(flags_inside & VISIBLE) && colours->flags == 0x140);
    script_at = (uint8_t *)utility + answers[0].code_size; // the call is the last thing in it
    CHECK(!strcmp(read("vision_set_current", ""), ""));
    script_at = (uint8_t *)utility; // before it
    CHECK(!strcmp(read("vision_set_current", ""), "ny_manhattan"));
    CHECK(!strcmp(read("start", ""), "its value")); // for that script too
    game_starts_a_level(); // a restart: the scripts are not loaded again
    CHECK(!*colours_now);
    CHECK(mission(1, "65", "224"));
    strcpy_s(colours_now, 32, "ny_manhattan_hind"); // a checkpoint is read after the scripts are loaded
    script_at = (uint8_t *)answers[1].code + 9;
    CHECK(!strcmp(read("vision_set_current", ""), "ny_manhattan_hind"));
    map_name = "so_test"; // Spec Ops: as the game made it
    CHECK(mission(1, "65", "224"));
    script_sets("so_colours"), script_at = (uint8_t *)answers[1].code + 9;
    CHECK(!strcmp(read("vision_set_current", ""), "") && !(flags_inside & VISIBLE));
    map_name = "sp_test";
    CHECK(mission(0, "65", "224") && !(colours->flags & VISIBLE) && colours->flags == 0x100);
    names = calloc(0x10000, sizeof(*names)), names[65] = "maps/_utility"; // with the table of names the log calls it "65 (maps/_utility)"
    CHECK(mission(1, "65", "224"));
    script_sets("ny_manhattan"), script_at = (uint8_t *)answers[0].code + 9;
    CHECK(!strcmp(loaded[0].name, "65 (maps/_utility)") && !strcmp(read("vision_set_current", ""), ""));
    script_at = (uint8_t *)answers[1].code + 9;
    CHECK(!strcmp(read("vision_set_current", ""), "ny_manhattan"));

    settings_of_scripts();
    why_a_mission_failed();

    // the script memory is not ours to use: everything stays the game's
    high = POOL_SIZE - OUR_POOL / 2;
    CHECK(is_stopped("maps/_cw3", "224", "memory for scripts is not as expected") && !given[0] && given[1] == &game_script[0].file);
    CHECK(mission(0, "maps/_cw3", "224"));
    high = POOL_SIZE - OUR_POOL;
    CHECK(mission(1, "maps/_cw3", "224"));
    swap_ready = 0;
    CHECK(strstr(scripts_problem(), "another one than the mod was made for") != NULL);
    swap_ready = 1, arena = NULL;
    CHECK(strstr(scripts_problem(), "Start the game again") && is_stopped("224", NULL, "Start the game again"));
    printf("scripts: %d checks passed, %d failed\n", passed, failed);
    return failed != 0;
}
