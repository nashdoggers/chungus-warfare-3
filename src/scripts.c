// Our own mission scripts: cw3coop/scripts/<name>.gscbin takes the place of the game's script with that name, or adds
// a new one, while the game loads a mission in a LAN co-op session. Also: script errors in our log, and the settings
// that co-op hides from scripts. How the game does all this: docs/re/SCRIPT-VM.md. How to make a script: docs/SCRIPTS.md.
//
//   cw3coop/scripts/maps/sp_ny_manhattan.gscbin   the name the game asks for; some scripts have a number: 183.gscbin
//   cw3coop/scripts/maps/_cw3_main.gscbin         if it is there: loaded with every mission, its main() runs right after the mission's
//   cw3coop/scripts/224.cw3patch                  only our changes to the game's script: put into the player's own one here (delta.h)
// Settings: script_dvars = more settings scripts may see, "a,b*" (the same on both PCs!)
//           names = path of local/gsc-names.json: names instead of numbers in the log. Without it: cw3coop/gsc-names.json, if there
//           scripts_solo = 1 with dev = 1: swap scripts without co-op too, for tests in one copy
// In a script logprint( "text" ) writes to our log.
//
// All or nothing: a mission for two with some of our scripts missing would go wrong somewhere in the middle, and differently on the two PCs.
// So when a file is damaged or does not fit the player's game, the load ends and the player is told what to do.
// Spec Ops missions (so_..., only with dev = 1) come with some scripts of their own (228 in patch_specialops.ff): there a patch that does
// not fit is left out, on both PCs alike.
#include "mod.h"
#include "delta.h"
#include "session.h"
#include "sync.h"

#include <stdarg.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define POOL_SIZE 0x200000u  // the game's script memory. Scripts only work inside it: calls are 3-byte distances
#define OUR_POOL 0x40000u    // our piece of it, at the end
#define MAIN_SCRIPT "maps/_cw3_main"
#define COMMON_SCRIPT "maps/_cw3" // what every mission for two needs: without it the package is not complete
#define NAME_MAIN 0x672      // the number of the name "main"
#define LOG_FUNCTION 0x13F   // "logprint": the game knows the name but has no function for it here
#define VISIBLE 0x20C4u      // a setting with one of these flags can be read by a script in co-op (26A05A)
#define JUMP_BUFFERS 0x2100  // 33 of 100h bytes
#define SAVED 0x40u          // setsaveddvar only takes settings with this flag (15808C)
#define BY_SCRIPT 0x100u     // a script made this setting (2C59DE), or the console. Then it is a text (2C59EF): a few of the program's own have the flag, too
#define IS_TEXT 7
#define COLOURS "vision_set_current" // a setting of the game's scripts: the name of the colours the whole mission has
#define RULES "4"            // counts up when this file changes what scripts do or see: both PCs need the same

typedef struct { // asset type 27h, laid out as 25B7F0 reads it
    const char *name;
    int packed_size, text_size, code_size, pad;
    const void *packed;
    void *code;
} ScriptFile;
_Static_assert(sizeof(ScriptFile) == 0x28 && offsetof(ScriptFile, packed) == 0x18, "ScriptFile layout");

typedef struct {
    char name[128];
    uint8_t *file;
    const uint8_t *packed, *code;
    int packed_size, text_size, code_size, size, used, is_patch;
    uint64_t hash;
} OurScript;

typedef struct { const char *name; unsigned flags; uint8_t type; } Dvar; // (the start of it)
typedef struct { union { int number; unsigned id; float real; const float *vector; } u; int type; } Value; // on the script stack
_Static_assert(sizeof(Value) == 16 && offsetof(Value, type) == 8, "Value layout");

// ---- the game's side ----------------------------------------------------------------------------

static void (*pmem_init)(void);
static void *(*find_asset)(int type, const char *name, int create);
static int (*is_default)(int type, const char *name);
static void (*begin_load)(void);
static void (*set_scripts)(void *list);
static void (*load_level)(void);
static void (*function_seen)(int name, uint8_t *code);
static int (*text_name)(const char *text);
static void (*compile_error)(void *at, const char *format, ...);
static void (*game_longjmp)(uint8_t *buffer, int value);
static const char *(*getdvar_coop)(const char *name, const char *fallback);
static void (*Com_Error)(int code, const char *format, ...);

static Dvar *(*set_by_script)(const char *name, const char *text, int source);
static Dvar *(*find_before_init)(const char *name);
static void (*save_settings)(void *file, unsigned flags);
static void (*load_settings)(void *file);

static int (*Scr_LoadScript)(const char *name);
static int (*Scr_GetFunctionHandle)(const char *file, int name);
static unsigned short (*Scr_ExecThread)(int handle, int params);
static void (*Scr_FreeThread)(unsigned short thread);
static void (*Scr_RegisterFunction)(void *code, int type, int number);
static int (*Scr_GetNumParam)(void);
static const char *(*Scr_GetString)(int index);
static const char *(*SL_ConvertToString)(unsigned id);
static Dvar *(*Dvar_FindVar)(const char *name);
static Dvar *(*Dvar_RegisterBool)(const char *name, int value, unsigned flags, const char *description);

static uint8_t **pool_base, **program;       // where the script memory starts; the same address, set at each load
static volatile int *pool_high;              // how far the game may fill it
static const volatile uint8_t *coop_active;
static const unsigned *checksum;
static uint8_t **script_pos;                 // see my_longjmp
static const int *script_op, *script_params; // script_params: how many arguments the running builtin got
static Value **script_top;                   // the first argument; the second is one below it, and so on
static uint8_t *jump_buffers;

// ---- our files ----------------------------------------------------------------------------------

static OurScript *ours;
static int our_count, installed, swap_ready, swapping, solo; // installed: this part is not switched off (parts = ...)
static int own_settings; // scripts can read back what scripts wrote. 0: a place for it was not found
static uint8_t *arena;
static unsigned arena_used;
static int main_handle;
static char fingerprint[17] = "";
static char broken[128];             // the first file of ours that cannot be used
static char misfit[260];             // why the mission that loads now must not start

static uint64_t fnv(uint64_t h, const void *data, size_t n)
{
    for (const uint8_t *p = data; n--; p++) h = (h ^ *p) * 0x100000001B3u;
    return h;
}
#define FNV_START 0xCBF29CE484222325u

static int add_script(const wchar_t *path, const char *name, int is_patch)
{
    FILE *f = NULL;
    OurScript s = {.is_patch = is_patch}, *grown;
    const char *ending = is_patch ? DELTA_ENDING : ".gscbin";
    char full[sizeof(broken)];
    _snprintf_s(full, sizeof(full), _TRUNCATE, "%s%s", name, ending);
    if (_wfopen_s(&f, path, L"rb") || !f) {
        log_printf("scripts: %s cannot be opened, not used", full);
        if (!*broken) strcpy_s(broken, sizeof(broken), full);
        return 0;
    }
    fseek(f, 0, SEEK_END);
    s.size = (int)ftell(f);
    rewind(f);
    if (s.size > 16 && s.size < 0x1000000) s.file = malloc(s.size);
    const int whole = s.file && fread(s.file, 1, s.size, f) == (size_t)s.size;
    fclose(f);
    // The file: name, 0, three sizes, packed text part, code.
    const char *bad = "it cannot be read";
    if (whole && is_patch) {
        s.code_size = delta_code_size(s.file, s.size);
        bad = s.code_size ? NULL : "it is damaged";
    } else if (whole) {
        const size_t n = strnlen((char *)s.file, s.size);
        bad = "it is not a .gscbin file, or damaged";
        if (n + 13 <= (size_t)s.size) {
            int sizes[3]; // packed text, text, code
            memcpy(sizes, s.file + n + 1, 12);
            s.packed_size = sizes[0], s.text_size = sizes[1], s.code_size = sizes[2];
            s.packed = s.file + n + 13;
            if (sizes[0] > 0 && sizes[1] > 0 && sizes[2] > 1 && (int64_t)n + 13 + sizes[0] + sizes[2] == s.size && !s.packed[sizes[0]]) bad = NULL;
            s.code = s.packed + (bad ? 0 : sizes[0]);
        }
    }
    grown = bad ? NULL : realloc(ours, (our_count + 1) * sizeof(*ours));
    if (!grown) {
        log_printf("scripts: %s is not used: %s", full, bad ? bad : "no memory");
        if (!*broken) strcpy_s(broken, sizeof(broken), full);
        free(s.file);
        return 0;
    }
    strcpy_s(s.name, sizeof(s.name), name);
    s.hash = fnv(FNV_START, s.file, s.size);
    ours = grown;
    ours[our_count++] = s;
    return 1;
}

static void scan(const wchar_t *folder, const char *prefix, int depth)
{
    wchar_t path[MAX_PATH * 2];
    WIN32_FIND_DATAW e;
    if (swprintf_s(path, ARRAYSIZE(path), L"%s\\*", folder) < 0) return;
    HANDLE h = FindFirstFileW(path, &e);
    if (h == INVALID_HANDLE_VALUE) return;
    do {
        char name[128];
        int i = 0;
        const int n = (int)strlen(prefix), is_folder = (e.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY) != 0;
        if (e.cFileName[0] == L'.' || n + wcslen(e.cFileName) + 2 > sizeof(name)) continue;
        strcpy_s(name, sizeof(name), prefix);
        for (; e.cFileName[i]; i++) name[n + i] = e.cFileName[i] < 128 ? (char)tolower(e.cFileName[i]) : '?';
        name[n + i] = 0;
        if (swprintf_s(path, ARRAYSIZE(path), L"%s\\%s", folder, e.cFileName) < 0) continue;
        if (is_folder) {
            strcat_s(name, sizeof(name), "/");
            if (depth < 6) scan(path, name, depth + 1);
        } else if (n + i > 7 && !strcmp(name + n + i - 7, ".gscbin")) {
            name[n + i - 7] = 0;
            add_script(path, name, 0);
        } else if (n + i > 9 && !strcmp(name + n + i - 9, DELTA_ENDING)) {
            name[n + i - 9] = 0;
            add_script(path, name, 1);
        }
    } while (FindNextFileW(h, &e));
    FindClose(h);
}

static int by_name(const void *a, const void *b) { return strcmp(((const OurScript *)a)->name, ((const OurScript *)b)->name); }

// Reads every file anew, so a changed script counts from the next mission load on.
static void read_scripts(void)
{
    wchar_t folder[MAX_PATH * 2];
    uint64_t h = FNV_START;
    unsigned code = 0;
    for (int i = 0; i < our_count; i++) free(ours[i].file);
    our_count = 0;
    *broken = 0;
    if (mod_path(folder, ARRAYSIZE(folder), L"scripts")) scan(folder, "", 0);
    if (our_count) qsort(ours, our_count, sizeof(*ours), by_name);
    for (int i = 0; i < our_count; i++) {
        h = fnv(h, ours[i].name, strlen(ours[i].name) + 1);
        h = fnv(h, &ours[i].hash, sizeof(ours[i].hash));
        code += (ours[i].code_size + 15) & ~15;
    }
    const char *more = cfg_str("script_dvars", "");
    h = fnv(h, more, strlen(more));
    h = fnv(h, RULES, strlen(RULES));
    if (!own_settings) h = fnv(h, "-", 1);
    sprintf_s(fingerprint, sizeof(fingerprint), "%016llx", h);
    if (code > OUR_POOL) log_printf("scripts: our scripts have %u bytes of code, only %u fit: the last ones will be left out", code, OUR_POOL);
}

// The same on both PCs = the same scripts and script settings. For the part that lets the friend in.
const char *scripts_fingerprint(void) { return fingerprint; }

// ---- names for the log --------------------------------------------------------------------------

static const char **names, **builtin_names; // by number; NULL without gsc-names.json

static void read_names(void)
{
    wchar_t path[MAX_PATH * 2];
    FILE *f = NULL;
    if (*cfg_str("names", "") && fopen_s(&f, cfg_str("names", ""), "rb")) f = NULL;
    if (!f && (!mod_path(path, ARRAYSIZE(path), L"gsc-names.json") || _wfopen_s(&f, path, L"rb") || !f)) return;
    fseek(f, 0, SEEK_END);
    const long size = ftell(f);
    rewind(f);
    char *text = size > 0 ? malloc((size_t)size + 1) : NULL; // (kept: the names stay in it)
    if (text && fread(text, 1, size, f) == (size_t)size) {
        text[size] = 0;
        names = calloc(0x10000, sizeof(*names));
        builtin_names = calloc(0x10000, sizeof(*builtin_names));
        const char **table = NULL;
        for (char *p = strchr(text, '"'); p && names && builtin_names; p = strchr(p, '"')) { // "key":"value" or "key":{
            char *key = ++p, *end = strchr(p, '"');
            if (!end) break;
            *end = 0;
            p = end + 1;
            p += strspn(p, " \r\n\t:");
            if (*p == '{') { table = !strcmp(key, "tokens") ? names : !strcmp(key, "funcs") || !strcmp(key, "meths") ? builtin_names : NULL; continue; }
            if (*p != '"') continue;
            char *value = ++p;
            for (; *p && *p != '"'; p++) if (*p == '\\' && p[1]) p++;
            if (!*p) break;
            *p++ = 0;
            const unsigned long id = strtoul(key, NULL, 10);
            if (table && id && id < 0x10000) table[id] = value;
        }
    }
    fclose(f);
}

// ---- what is loaded, for the error report -------------------------------------------------------

typedef struct { unsigned start, end, checksum; int ours; char name[80]; } Loaded; // checksum: before this script
typedef struct { unsigned start; int name; const char *text; } Function;

static Loaded *loaded;
static Function *functions;
static int loaded_count, loaded_room, function_count, function_room;
static const char *pending_text;

static void forget_loaded(void)
{
    for (int i = 0; i < function_count; i++) free((void *)functions[i].text);
    loaded_count = function_count = 0;
    pending_text = NULL;
}

static void note_script(const char *name, const uint8_t *code, int size, int is_ours)
{
    if (loaded_count == loaded_room) {
        Loaded *more = realloc(loaded, (loaded_room + 512) * sizeof(*more));
        if (!more) return;
        loaded = more, loaded_room += 512;
    }
    Loaded *l = &loaded[loaded_count++];
    l->start = (unsigned)(code - *program), l->end = l->start + size, l->ours = is_ours, l->checksum = *checksum;
    const unsigned long number = strspn(name, "0123456789") == strlen(name) ? strtoul(name, NULL, 10) : 0;
    if (number && number < 0x10000 && names && names[number]) _snprintf_s(l->name, sizeof(l->name), _TRUNCATE, "%s (%s)", name, names[number]);
    else strncpy_s(l->name, sizeof(l->name), name, _TRUNCATE);
}

static int my_text_name(const char *text) // only for functions whose name is stored as text
{
    pending_text = _strdup(text);
    return text_name(text);
}

static void my_function_seen(int name, uint8_t *code)
{
    if (function_count == function_room) {
        Function *more = realloc(functions, (function_room + 8192) * sizeof(*more));
        if (more) functions = more, function_room += 8192;
    }
    if (function_count < function_room) functions[function_count++] = (Function){(unsigned)(code - *program), name, pending_text};
    pending_text = NULL;
    function_seen(name, code);
}

// "maps/_cw3_main::later +0x12"
static void where(unsigned offset, char *out, size_t size)
{
    const Loaded *l = NULL;
    const Function *f = NULL;
    for (int i = 0; i < loaded_count; i++)
        if (offset >= loaded[i].start && offset < loaded[i].end) l = &loaded[i];
    for (int i = 0; l && i < function_count; i++)
        if (functions[i].start >= l->start && functions[i].start <= offset && (!f || functions[i].start > f->start)) f = &functions[i];
    if (!l || !f) { _snprintf_s(out, size, _TRUNCATE, "an unknown place (offset 0x%x)", offset); return; }
    char number[32];
    sprintf_s(number, sizeof(number), "_id_%04x", f->name);
    const char *word = f->text ? f->text : names && f->name >= 0 && f->name < 0x10000 ? names[f->name] : NULL;
    if (!word) word = f->name == NAME_MAIN ? "main" : number;
    _snprintf_s(out, size, _TRUNCATE, "%s::%s +0x%x%s", l->name, word, offset - f->start, l->ours ? " (our file)" : "");
}

// ---- loading ------------------------------------------------------------------------------------

static void my_pmem_init(void)
{
    pmem_init();
    // Now and not later: freeing a level file would put the mark back to what it was when that file was loaded.
    if (*pool_high != POOL_SIZE) { log_printf("scripts: the script memory is not as expected (0x%x), our scripts stay out", *pool_high); return; }
    arena = VirtualAlloc(*pool_base + POOL_SIZE - OUR_POOL, OUR_POOL, MEM_COMMIT, PAGE_READWRITE);
    if (!arena) { log_printf("scripts: no script memory (error %lu), our scripts stay out", GetLastError()); return; }
    *pool_high = POOL_SIZE - OUR_POOL;
    log_printf("scripts: %u KB of the game's script memory are kept for ours", OUR_POOL / 1024);
}

static int answered; // the running lookup got our own script

static OurScript *find_ours(const char *name) // a whole script before a patch for it
{
    OurScript *s = NULL;
    for (int i = 0; i < our_count && (!s || s->is_patch); i++)
        if (!_stricmp(ours[i].name, name)) s = &ours[i];
    return s;
}

// session.h: what can be known in the menu already. Whether a patch fits shows only when the game has the mission's files in memory.
const char *scripts_problem(void)
{
    static char text[200];
    if (!installed) return cfg_int("dev", 0) ? NULL : "the mod's part for scripts is switched off in cw3.ini";
    if (!swap_ready) return "this build of the game is another one than the mod was made for";
    if (!arena) return "the mod found no room for its scripts. Start the game again";
    read_scripts();
    if (*broken) _snprintf_s(text, sizeof(text), _TRUNCATE, "the mod's file %s is damaged. Install the mod again", broken);
    else if (!find_ours(COMMON_SCRIPT) && !cfg_int("dev", 0)) strcpy_s(text, sizeof(text), "the mod's scripts are missing. Install the mod again");
    else return NULL;
    return text;
}

// The first reason counts. The load goes on with the game's own script until stop_load.
static void does_not_fit(const char *format, ...)
{
    va_list ap;
    if (*misfit) return;
    va_start(ap, format);
    _vsnprintf_s(misfit, sizeof(misfit), _TRUNCATE, format, ap);
    va_end(ap);
}

// Which languages are installed: a script with another content than ours mostly means another edition of the game.
static void log_languages(void)
{
    wchar_t path[MAX_PATH * 2];
    char list[200] = "";
    WIN32_FIND_DATAW e;
    const DWORD n = GetModuleFileNameW(NULL, path, ARRAYSIZE(path));
    wchar_t *slash = n && n < ARRAYSIZE(path) ? wcsrchr(path, L'\\') : NULL;
    if (!slash) return;
    *slash = 0;
    if (wcscat_s(path, ARRAYSIZE(path), L"\\zone\\*")) return;
    const HANDLE h = FindFirstFileW(path, &e);
    if (h == INVALID_HANDLE_VALUE) return;
    do {
        char name[40];
        if (!(e.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY) || e.cFileName[0] == L'.') continue;
        _snprintf_s(name, sizeof(name), _TRUNCATE, " %.30ls", e.cFileName);
        strncat_s(list, sizeof(list), name, _TRUNCATE);
    } while (FindNextFileW(h, &e));
    FindClose(h);
    log_printf("scripts: folders in zone:%s", list);
}

// Ends the load of this mission, back to the menu. Only from GScr_SetScripts, where the game itself ends a load in the same way when a
// script of a mission has no main (15F2E1), or in place of the game's own end in Scr_CompileError. Does not come back.
static void stop_load(void)
{
    char text[400], why[sizeof(misfit)];
    strcpy_s(why, sizeof(why), misfit);
    *misfit = 0;
    swapping = main_handle = 0;
    _snprintf_s(text, sizeof(text), _TRUNCATE, "The mission was not started: %s.", why);
    log_printf("scripts: THE MISSION ENDS HERE: %s", why);
    status_set("scripts", "stopped: %s", why);
    launch_failed(why);
    lan_end(text);
    log_flush();
    if (Com_Error) Com_Error(1, "\x15%s", text); // 1: back to the menu
}

// The game's own script with our changes in it. The game writes into a script while it loads it, so delta.c has to see each
// one before its first mission, and keeps the result.
static int change_script(const OurScript *s, const ScriptFile *f, ScriptParts *out)
{
    ScriptParts original = {0};
    if (f) original = (ScriptParts){f->packed, f->code, f->packed_size, f->text_size, f->code_size};
    const char *why = delta_apply(s->name, s->file, s->size, &original, out);
    if (!why) return 1;
    log_printf("scripts: %s" DELTA_ENDING " is not used: %s", s->name, why);
    if (f) log_printf("scripts:   the game's %s here: packed %d, text %d, code %d, number of its text %016llx", s->name, f->packed_size, f->text_size, f->code_size, fnv(FNV_START, f->packed, f->packed_size));
    log_languages();
    status_set("script_patch", "%s: %s", s->name, why);
    if (!_strnicmp(dvar_get("coop_mapName"), "so_", 3)) return 0;
    if (swapping && strstr(why, "the game")) does_not_fit("script %s of the game on this PC is not the one the mod was made for. In Steam: Modern Warfare 3, Properties, Installed Files, Verify integrity. If this comes again, the mod does not know this edition yet", s->name);
    else if (swapping) does_not_fit("the mod's file %s" DELTA_ENDING " cannot be used (%s). Install the mod again", s->name, why);
    return 0;
}

static ScriptFile *our_file(int type, const char *name, int create)
{
    static ScriptFile file;
    OurScript *s = find_ours(name);
    if (!s) return NULL;
    ScriptParts p = {s->packed, s->code, s->packed_size, s->text_size, s->code_size};
    if (s->is_patch && !change_script(s, find_asset(type, name, create), &p)) return NULL;
    const unsigned room = (s->code_size + 15) & ~15;
    if (arena_used + room > OUR_POOL) {
        log_printf("scripts: no room for our %s (%d bytes)", name, s->code_size);
        does_not_fit("there is no room for the mod's script %s. Install the mod again", name);
        return NULL;
    }
    file = (ScriptFile){s->name, p.packed_size, p.text_size, p.code_size, 0, p.packed, arena + arena_used};
    memcpy(file.code, p.code, p.code_size); // fresh each time: the game writes into it
    arena_used += room;
    s->used = 1;
    // (Not asked: does the game have this script too? A6430 never gives its lock back for a name it does not know (A6503),
    // and then the next lookup that needs the lock for itself waits for ever.)
    log_printf("scripts: ours: %s, %d bytes%s, hash %016llx", name, s->size, s->is_patch ? " of changes to the game's script" : "", s->hash);
    return &file;
}

static void *my_find_asset(int type, const char *name, int create)
{
    ScriptFile *f = swapping ? our_file(type, name, create) : NULL;
    answered = f != NULL;
    if (!f) f = find_asset(type, name, create);
    if (!swapping && f) { // a mission without co-op: remember the script as it still is
        const OurScript *s = find_ours(name);
        ScriptParts unused;
        if (s && s->is_patch) change_script(s, f, &unused);
    }
    if (f && f->code && f->code_size > 0) note_script(name, f->code, f->code_size, answered);
    return f;
}

static int my_is_default(int type, const char *name) { return answered ? 0 : is_default(type, name); }

static void script_says(void)
{
    static int lines;
    const int n = Scr_GetNumParam();
    char text[1024] = "";
    for (int i = 0; i < n; i++) strncat_s(text, sizeof(text), Scr_GetString(i), _TRUNCATE); // (a wrong type is a script error and does not come back)
    if (++lines <= 5000) log_printf("script: %s", text);
}

// Script errors of this mission, one row per place.
static int reporting, errors_total, kinds, total_told, kinds_told;
static struct { unsigned at; int count; char what[480]; } seen[256];

// Each place is in the log once, when it first fails. Here is how often it was, if anything failed more than once.
static void sum_up_errors(void)
{
    int listed = 0;
    if (errors_total == kinds) return;
    log_printf("scripts: %d script errors in %d places in this mission:", errors_total, kinds);
    for (int i = 0; i < kinds; i++) {
        log_printf("scripts: %6d x %s", seen[i].count, seen[i].what);
        listed += seen[i].count;
    }
    if (listed < errors_total) log_printf("scripts: %6d x in more places than fit into this list", errors_total - listed);
}

static void forget_settings(void);
static void forget_written(void);

// maps/_load gives a value to "ufoHitsTriggers", a setting of the developers' free camera. This program does not have the camera
// nor the setting, so setsaveddvar fails in every mission of the game. In co-op we add the setting: nothing reads it, and the call
// works. Only in co-op: settings with this flag go into saved games, and those of the campaign stay as the game makes them.
static void missing_setting(void)
{
    static Dvar *d;
    if (!d && *coop_active && Dvar_RegisterBool) d = Dvar_RegisterBool("ufoHitsTriggers", 0, SAVED, "Not used by this program. maps/_load sets it.");
    if (d) d->flags = *coop_active ? d->flags | SAVED : d->flags & ~SAVED;
}

// A mission that flashes the screen or takes a player into a drone goes back to the colours whose name it reads from COLOURS. Only scripts
// write it. As the game has it, it stays from one mission to the next, so it could differ between the PCs, and no checkpoint has it. With the
// flag the game itself puts it back to its first value at every start and restart (1354BC), and keeps it in checkpoints (145A4E, 2C3DE0). So
// the first value has to be the empty one: it is made here, before any script runs. The flag comes too late for the first mission in co-op after
// one alone, so it is emptied here as well; a checkpoint is read after this. Alone it stays without the flag.
static int spec_ops; // the game made those missions with an empty name, and with nothing in the settings of their scripts

static void colours_setting(void)
{
    spec_ops = !_strnicmp(dvar_get("coop_mapName"), "so_", 3);
    if (!Dvar_FindVar) return;
    if (*coop_active || !Dvar_FindVar(COLOURS)) dvar_set(COLOURS, "");
    Dvar *d = Dvar_FindVar(COLOURS);
    if (d) d->flags = *coop_active ? d->flags | SAVED : d->flags & ~SAVED;
}

static void my_begin_load(void)
{
    begin_load();
    sum_up_errors();
    forget_loaded();
    forget_settings();
    errors_total = kinds = total_told = kinds_told = 0;
    arena_used = 0;
    main_handle = 0;
    swapping = 0;
    *misfit = 0;
    if (!swap_ready) return; // (then launch.c starts nothing)
    if (arena) missing_setting(), colours_setting();
    if (!*coop_active && !solo) return;
    const char *why = scripts_problem(); // reads the files
    if (!why && (*pool_high > (int)(POOL_SIZE - OUR_POOL) || *pool_base != *program)) why = "the game's memory for scripts is not as expected. Start the game again";
    if (why) { does_not_fit("%s", why); return; }
    swapping = 1;
    Scr_RegisterFunction((void *)script_says, 0, LOG_FUNCTION); // the game has just emptied and refilled the list
    log_printf("scripts: %s, %d files of ours, fingerprint %s", *coop_active ? "co-op mission loads" : "mission loads (test without co-op)", our_count, fingerprint);
}

// Test helper (dev = 1): the game's running check number before each script. Two PCs that load the same scripts must have
// the same list; the line before the first difference names the script that made it.
static void write_checksums(unsigned loading_ends)
{
    wchar_t path[MAX_PATH * 2];
    FILE *f = NULL;
    if (!cfg_int("dev", 0) || !mod_path(path, ARRAYSIZE(path), L"script-checksums.txt") || _wfopen_s(&f, path, L"w") || !f) return;
    for (int i = 0; i < loaded_count; i++) fprintf(f, "%08x %s\n", loaded[i].checksum, loaded[i].name);
    fprintf(f, "%08x (all scripts loaded)\n%08x (loading closed)\n", loading_ends, *checksum);
    fclose(f);
}

static void my_set_scripts(void *list)
{
    int n = 0;
    if (*misfit) { stop_load(); return; }
    for (int i = 0; swapping && i < our_count; i++)
        if (!strcmp(ours[i].name, MAIN_SCRIPT)) {
            Scr_LoadScript(MAIN_SCRIPT);
            main_handle = Scr_GetFunctionHandle(MAIN_SCRIPT, NAME_MAIN);
            if (!main_handle) log_printf("scripts: %s has no main()", MAIN_SCRIPT);
        }
    if (*misfit) { stop_load(); return; } // it brings others with it
    const unsigned loading_ends = *checksum;
    set_scripts(list); // closes loading
    write_checksums(loading_ends);
    for (int i = 0; swapping && i < our_count; i++) {
        if (ours[i].used) n++;
        else log_printf("scripts: %s was not needed by this mission", ours[i].name);
        ours[i].used = 0;
    }
    log_printf("scripts: %d scripts loaded, %d of them ours, checksum %08x", loaded_count, n, *checksum);
    if (swapping) status_set("scripts", "%d ours of %d, fingerprint %s, checksum %08x", n, loaded_count, fingerprint, *checksum);
    else status_set("scripts", "the game's own");
    if (reporting) status_set("script_errors", "none");
}

static void my_load_level(void) // at every start and restart (a restart does not load the scripts again), not when a checkpoint is read
{
    forget_written();
    load_level();
    if (!main_handle) return;
    Scr_FreeThread(Scr_ExecThread(main_handle, 0));
    log_printf("scripts: %s::main started", MAIN_SCRIPT);
}

// ---- errors -------------------------------------------------------------------------------------

// What a builtin was called with: ( "fnfiveseven", 3 ). The values are still on the script stack while the error is on its way.
// One of the wrong type has become undefined by then (258C38).
static void arguments(char *out, size_t size)
{
    const int n = *script_params;
    strcpy_s(out, size, "(");
    for (int i = 0; i < n && i < 8; i++) {
        const Value *v = *script_top - i;
        const char *text;
        char one[80];
        switch (v->type) {
        case 0: strcpy_s(one, sizeof(one), "undefined"); break;
        case 1: strcpy_s(one, sizeof(one), "an object"); break;
        case 2: case 3:
            text = SL_ConvertToString(v->u.id);
            _snprintf_s(one, sizeof(one), _TRUNCATE, "%s\"%.60s\"", v->type == 3 ? "&" : "", text ? text : "");
            break;
        case 4: sprintf_s(one, sizeof(one), "( %g, %g, %g )", v->u.vector[0], v->u.vector[1], v->u.vector[2]); break;
        case 5: sprintf_s(one, sizeof(one), "%g", v->u.real); break;
        case 6: sprintf_s(one, sizeof(one), "%d", v->u.number); break;
        default: sprintf_s(one, sizeof(one), "type %d", v->type);
        }
        for (char *c = one; *c; c++) if ((unsigned char)*c < 32) *c = ' ';
        strncat_s(out, size, i ? ", " : " ", _TRUNCATE);
        strncat_s(out, size, one, _TRUNCATE);
    }
    strncat_s(out, size, n > 8 ? ", ... )" : n > 0 ? " )" : ")", _TRUNCATE);
}

// The game gives no text for these. We know the instruction, and for a builtin its number and what it was called with.
static void script_error(const uint8_t *p)
{
    const unsigned at = (unsigned)(p - *program);
    int i;
    errors_total++;
    for (i = 0; i < kinds && seen[i].at != at; i++) {}
    if (i < kinds) { seen[i].count++; return; }
    if (kinds == ARRAYSIZE(seen) || at < 4 || at >= POOL_SIZE - 4) return; // only in the total
    char place[160], what[320], values[256] = "";
    // Inside a builtin the position is behind the whole call, whose last two bytes are the number (25FF82).
    // Anywhere else it is behind the first byte of the instruction (25EA2B).
    const int op = *script_op, builtin = op >= 0x84 && op <= 0x91, many = op == 0x8A || op == 0x91, size = 3 + many, inside = builtin && p[-size] == op;
    if (builtin) {
        uint16_t number;
        memcpy(&number, inside ? p - 2 : p + many, 2);
        if (op >= 0x8B) number |= 0x8000;
        if (inside && script_params && script_top && SL_ConvertToString) arguments(values, sizeof(values));
        if (builtin_names && builtin_names[number]) _snprintf_s(what, sizeof(what), _TRUNCATE, "%s%s", builtin_names[number], *values ? values : "()");
        else _snprintf_s(what, sizeof(what), _TRUNCATE, "%s_%04x%s", op >= 0x8B ? "_meth" : "_func", number, *values ? values : "()");
    } else sprintf_s(what, sizeof(what), "instruction 0x%02x", op);
    where(at - (inside ? size : 1), place, sizeof(place));
    seen[kinds].at = at, seen[kinds].count = 1;
    _snprintf_s(seen[kinds].what, sizeof(seen[0].what), _TRUNCATE, "%s in %s", what, place);
    log_printf("script error: %s", seen[kinds++].what);
}

static void my_longjmp(uint8_t *buffer, int value)
{
    if (value == -1 && buffer >= jump_buffers && buffer < jump_buffers + JUMP_BUFFERS && *program) script_error(*script_pos);
    game_longjmp(buffer, value);
}

// A script that does not fit the others: the game shows a message box and ends. When one of ours did not fit before, that is the reason, and
// the player gets back to the menu.
static void my_compile_error(void *at, const char *format, ...)
{
    char text[1024] = "", place[160] = "";
    va_list ap;
    va_start(ap, format);
    _vsnprintf_s(text, sizeof(text), _TRUNCATE, format, ap);
    va_end(ap);
    const uint8_t *base = *program;
    if (base && (uint8_t *)at >= base && (uint8_t *)at < base + POOL_SIZE) where((unsigned)((uint8_t *)at - base), place, sizeof(place));
    if (*misfit) {
        log_printf("scripts: %s%s%s", text, *place ? ", in " : "", place);
        stop_load();
    }
    log_printf("scripts: THE GAME STOPS: %s%s%s", text, *place ? ", in " : "", place);
    status_set("script_fatal", "%s", text);
    compile_error(at, "%s", text);
}

// ---- settings scripts can read ------------------------------------------------------------------

static struct { char name[48]; uint64_t value; int told; } reads[256];
static int read_count;

static void forget_settings(void) { read_count = 0; }

static int in_list(const char *list, const char *name)
{
    for (const char *p = list; *p; p += strcspn(p, ", "), p += strspn(p, ", ")) {
        const size_t n = strcspn(p, ", ");
        if (n && p[n - 1] == '*' ? !_strnicmp(p, name, n - 1) : n == strlen(name) && !_strnicmp(p, name, n)) return 1;
    }
    return 0;
}

// Is the running command called by this script of the game? Inside a command the position is behind the call (25FF82).
static int is_called_by(const char *script)
{
    const unsigned at = script_pos && *program ? (unsigned)(*script_pos - *program) : 0;
    const size_t n = strlen(script);
    for (int i = loaded_count - 1; i >= 0; i--)
        if (at > loaded[i].start && at <= loaded[i].end) return !strncmp(loaded[i].name, script, n) && (!loaded[i].name[n] || loaded[i].name[n] == ' '); // "65" or "65 (maps/_utility)"
    return 0;
}

// One reader must go on getting nothing: vision_set_changes in maps/_utility (65), for a player who walks into a zone with colours of its own.
// It takes the name for the colours he has. But he may have those of another zone: then it does nothing when he comes back into a zone with the
// colours of the mission, and he keeps the wrong ones, and their fog. With an empty name every zone counts, as in the game's own missions for two.
static int stays_empty(const char *name) { return !_stricmp(name, COLOURS) && (spec_ops || !script_pos || is_called_by("65")); }

// The settings that scripts make themselves. As the game has it, a script in co-op gets nothing for them, not even for what it wrote a line
// before: the lift in Dust to Dust writes its speed "0.2", reads it back to get a number, and never moves. So here a setting is there for
// scripts from the moment a script of this mission has written it. Both PCs run the same scripts, so both know the same ones, with the same
// value. Before that it is empty as ever: what an earlier mission left behind, or a game alone on one of the PCs, is not seen.
// Only settings that the program does not know: made by a script, and a text. Its own ones can differ between the PCs, so they stay as the game has them.
// These stay empty, it is better for two:
//   breach_requires_friendlies_in_position   empty, the squad is brought to the door, as in Spec Ops. "1": only who stands there takes part
//   pip_enabled   the small picture in the gunship is made for player one. Player two would see its frame and name with nothing in it
//   scr_zodiac_test   left on by the makers of Hunter Killer. With it nobody is told how to drive the boat and shoot from it
//   aa_*          the game's statistics of each hit and second. Nothing depends on them, and they would fill the log
#define UNSEEN "breach_requires_friendlies_in_position,pip_enabled,scr_zodiac_test,aa_*"
#define NOT_IN_IT "\x01" // no script writes this

static struct { Dvar *d; char *text; int there, lent; } written[1024]; // text: as the scripts wrote it
static int written_count, written_full, put_back;

static void forget_written(void) { written_count = written_full = put_back = 0; }

static int is_listed(const char *name) // there whoever wrote them
{
    return in_list("coop,specialops,start,cw3_*,a10_strike_controls,vision_set_current", name) || in_list(cfg_str("script_dvars", ""), name);
}
static int is_for_scripts(const Dvar *d) { return own_settings && *coop_active && !spec_ops && d->flags & BY_SCRIPT && d->type == IS_TEXT && !is_listed(d->name) && !in_list(UNSEEN, d->name); }

static void keep_text(int i)
{
    const char *now = dvar_get(written[i].d->name);
    if (written[i].text && !strcmp(written[i].text, now)) return;
    free(written[i].text);
    written[i].text = _strdup(now);
}

// What is typed into the console of one PC (or a line in its commands.txt) the partner does not have. The scripts' own value comes back
// before anybody reads the setting and before a checkpoint is written.
static int is_written(const Dvar *d)
{
    for (int i = 0; i < written_count; i++) {
        if (written[i].d != d) continue;
        if (written[i].there && written[i].text && strcmp(dvar_get(d->name), written[i].text)) {
            if (put_back++ < 20) log_printf("scripts: somebody changed the setting %s to \"%s\" on this PC only: it is \"%s\" again", d->name, dvar_get(d->name), written[i].text);
            set_by_script(d->name, written[i].text, 0);
        }
        return written[i].there;
    }
    return 0;
}

// setdvar and setdvarifuninitialized, where they set it (149F48, 149FFA)
static Dvar *my_set_by_script(const char *name, const char *text, int source)
{
    int i;
    Dvar *d = set_by_script(name, text, source);
    if (!d || !is_for_scripts(d)) return d;
    for (i = 0; i < written_count && written[i].d != d; i++) {}
    if (i == ARRAYSIZE(written)) { // the same one on both PCs
        if (!written_full++) log_printf("scripts: more than %d settings of scripts: %s and later ones stay hidden", i, name);
        return d;
    }
    if (i == written_count) written[written_count++].d = d;
    written[i].there = 1;
    keep_text(i);
    return d;
}

// setdvarifuninitialized first looks whether the setting has a value (149F89). One that no script of this mission wrote is none: with it, one PC
// would keep the old value and the other take the new one. In Goalpost "hostage_missionfail" becomes 1, and Down the Rabbit Hole wants a 0.
static Dvar *my_find_before_init(const char *name)
{
    Dvar *d = find_before_init(name);
    return d && is_for_scripts(d) && !is_written(d) ? NULL : d;
}

// A checkpoint has the settings with the flag SAVED, by name (145A4E). It is lent to ours while one is written: with a lasting one the game
// would also put them back to the first value they ever had, which can differ between the PCs.
static void my_save_settings(void *file, unsigned flags)
{
    for (int i = 0; i < written_count; i++) {
        written[i].lent = is_written(written[i].d) && !(written[i].d->flags & SAVED);
        if (written[i].lent) written[i].d->flags |= SAVED;
    }
    sync_checkpoint_settings(1);
    save_settings(file, flags);
    sync_checkpoint_settings(0);
    for (int i = 0; i < written_count; i++) if (written[i].lent) written[i].d->flags &= ~SAVED;
}

// Back to what they were at the checkpoint. The two PCs may have played a different number of steps since then, so what was written
// after it counts as not written. Which ones are in the checkpoint shows in their values.
// "Resume Game" alone, after a mission for two, comes here as well, without my_load_level (26A90F): then the list is of no use any more, and
// what the game has must stay. An empty "mission_fail_enabled" is a 0 there, not the default of the call.
static void my_load_settings(void *file)
{
    if (!*coop_active) forget_written();
    for (int i = 0; i < written_count; i++) set_by_script(written[i].d->name, NOT_IN_IT, 0);
    load_settings(file);
    for (int i = 0; i < written_count; i++) {
        written[i].there = strcmp(dvar_get(written[i].d->name), NOT_IN_IT) != 0;
        if (!written[i].there) set_by_script(written[i].d->name, "", 0);
        keep_text(i);
    }
}

// In co-op the game only lets scripts see settings with certain flags. The names decide, not when a setting got a flag,
// so both PCs always agree. The flag is lent for this one call: a lasting 80h would put our settings into saved games.
static const char *my_getdvar_coop(const char *name, const char *fallback)
{
    Dvar *d = Dvar_FindVar(name);
    const int always = is_listed(name), listed = always || (d && is_for_scripts(d) && is_written(d));
    const int empty = stays_empty(name), shown = listed && !empty, lend = d && shown && !(d->flags & VISIBLE);
    const unsigned taken = d && empty ? d->flags & VISIBLE : 0; // (the game itself has to answer: what it answers goes into the check number)
    if (lend) d->flags |= 0x80;
    if (taken) d->flags &= ~taken;
    const char *value = getdvar_coop(name, fallback);
    if (lend) d->flags &= ~0x80u;
    if (taken) d->flags |= taken;

    // Both PCs must read the same. The log shows each value once, so two logs can be compared.
    const int hidden = d && !listed && !(d->flags & VISIBLE);
    if (shown || hidden) {
        const uint64_t h = fnv(FNV_START, value, strlen(value));
        int i;
        for (i = 0; i < read_count && _stricmp(reads[i].name, name); i++) {}
        if (i == read_count && read_count < ARRAYSIZE(reads)) strncpy_s(reads[read_count++].name, sizeof(reads[0].name), name, _TRUNCATE), reads[i].value = ~h, reads[i].told = 0;
        if (i < read_count && reads[i].value != h && (always || reads[i].told < 5)) { // (some count something all the time)
            reads[i].value = h;
            reads[i].told++;
            log_printf(hidden ? "scripts: a script asked for the setting %s, co-op hides it, it got \"%s\"%s" : "scripts: setting %s = \"%s\" for scripts%s", name, value, !always && reads[i].told == 5 ? " (it changes often: no more lines about it)" : "");
        }
    }
    return value;
}

// Test helper (dev = 1): cw3_script_dvar <name> logs what a script would read in co-op.
static void show_setting(void)
{
    const char *none = "(nothing)";
    if (*coop_active) log_printf("scripts: cw3_script_dvar only works outside co-op, it would bring the two PCs out of step");
    else if (!Dvar_FindVar("coop_dvarWarnings")) log_printf("scripts: cw3_script_dvar works from the first mission on"); // 26A085 reads it, 1354D4 makes it
    else log_printf("scripts: in co-op a script would read %s = \"%s\"", con_argv(1), my_getdvar_coop(con_argv(1), none));
}

// ---- install ------------------------------------------------------------------------------------

static int put(const char *name, void *target, void *mine, void **original, int site)
{
    const HookResult r = !target ? HOOK_E_ADDRESS : site ? hook_call_site(name, target, mine, original) : hook_install(name, target, mine, original);
    if (r != HOOK_OK) log_printf("scripts: %s is not hooked: %s", name, hook_result_text(r));
    return r == HOOK_OK;
}
#define HOOK(name, rva, bytes, mine, original) put(name, game_at(name, rva, bytes), (void *)(mine), (void **)&(original), 0)
#define SITE(name, rva, bytes, mine, original) put(name, game_at(name, rva, bytes), (void *)(mine), (void **)&(original), 1)
#define NEED(pointer, rva, bytes) ((*(void **)&(pointer) = game_at(#pointer, rva, bytes)) != NULL)
#define DATA(pointer, rva, bytes) ((*(void **)&(pointer) = game_data_at(#pointer, rva, bytes)) != NULL)

static void install(void)
{
    installed = own_settings = 1;
    solo = cfg_int("dev", 0) && cfg_int("scripts_solo", 0);
    read_names();
    read_scripts();
    log_printf("scripts: %d files in cw3coop/scripts, fingerprint %s%s", our_count, fingerprint, solo ? ", also used without co-op (test)" : "");

    // Data and functions first: their bytes are compared before any hook changes them.
    int ok = DATA(pool_base, 0x2C91C4, "48 89 05 45 EF 44 02") & DATA(pool_high, 0x2C91BA, "C7 05 70 F1 44 02 00 00 20 00") &
             DATA(program, 0x252520, "48 89 05 C9 FD F0 01") & DATA(checksum, 0x25B8D8, "44 89 05 FD 69 F0 01") &
             DATA(coop_active, 0x14A04C, "80 3D 59 A6 4F 00 00");
    const int can_add = NEED(Scr_LoadScript, 0x252910, "48 89 5C 24 20 55 56 41 57 48 83 EC 70 48 8B D9") &
                        NEED(Scr_GetFunctionHandle, 0x2527A0, "48 89 5C 24 08 48 89 74 24 10 57 48 83 EC 30 8B FA E8") &
                        NEED(Scr_ExecThread, 0x25C730, "44 8B C2 8B 15 77 5B F0 01 E9 02 00 00 00") &
                        NEED(Scr_FreeThread, 0x25C7D0, "0F B7 C9 E9 38 B8 FF FF") &
                        NEED(Scr_RegisterFunction, 0x2521A0, "41 8D 40 FF 48 8D 15 55 DE DA FF 3D C7 01 00 00") &
                        NEED(Scr_GetNumParam, 0x25D140, "8B 05 06 D2 20 02 C3") & NEED(Scr_GetString, 0x25D3F0, "48 83 EC 28 E8 17 F8 FF FF 8B C8 48 83 C4 28 E9");
    const int can_report = DATA(script_pos, 0x25EA2B, "4C 89 25 D6 7F 21 02") & DATA(script_op, 0x25EA1F, "44 89 3D 1A 80 21 02") &
                           DATA(jump_buffers, 0x25C6DB, "48 8D 05 FE 61 21 02");
    if (!(DATA(script_params, 0x25D140, "8B 05 06 D2 20 02 C3") & DATA(script_top, 0x25CC1E, "48 8B 1D 1B D7 20 02") &
          NEED(SL_ConvertToString, 0x255A60, "85 C9 74 12 48 8B 05 9D A4 DC 01 48 83 C0 04"))) script_top = NULL; // errors are reported without the values
    NEED(Dvar_RegisterBool, 0x2C43F0, "48 83 EC 58 C7 44 24 30 00 00 00 00 48 8D 44 24 40 88 54 24 30");
    // mod.c has a hook on the first bytes of Com_Error, so the ones behind them are compared.
    if (game_at("scripts: Com_Error", 0x23C714, "8B D9 E8 35 DB 00 00 84 C0 74 15")) *(void **)&Com_Error = game_raw(0x23C700);
    ok = ok && Com_Error;
    const int can_show = NEED(Dvar_FindVar, 0x2C3890, "48 89 5C 24 18 57 48 83 EC 20 48 89 6C 24 30 48 8B F9");

    // Without the first two nothing is swapped. The others can fail one by one.
    ok = ok && can_add && SITE("script lookup", 0x25B807, "E8 14 A2 E4 FF", my_find_asset, find_asset);
    ok = ok && SITE("script missing check", 0x25B817, "E8 14 AC E4 FF", my_is_default, is_default);
    ok = ok && HOOK("script memory", 0x2C9130, "40 53 48 83 EC 20 BA 00 00 C0 12", my_pmem_init, pmem_init);
    ok = ok && HOOK("Scr_BeginLoadScripts", 0x2524D0, "40 53 48 83 EC 20 E8 F5 BD 06 00", my_begin_load, begin_load);
    ok = ok && HOOK("GScr_SetScripts", 0x15F280, "48 89 5C 24 08 48 89 74 24 10 57 48 83 EC 60 48 8B D9 E8", my_set_scripts, set_scripts);
    ok = ok && HOOK("Scr_LoadLevel", 0x1572A0, "48 83 EC 28 8B 0D E6 5D 05 01 85 C9 74 13", my_load_level, load_level);
    swap_ready = ok;
    if (ok && can_report) {
        SITE("function names", 0x25B930, "E8 9B 68 FF FF", my_function_seen, function_seen);
        SITE("function names as text", 0x25B913, "E8 48 6A FF FF", my_text_name, text_name);
        reporting = HOOK("longjmp", 0x391824, "48 89 5C 24 08 57 48 83 EC 20 8B DA 48 8B F9 E8", my_longjmp, game_longjmp);
        HOOK("Scr_CompileError", 0x2536A0, "48 8B C4 48 89 50 10 4C 89 40 18 4C 89 48 20 53 57", my_compile_error, compile_error);
    }
    // All of these or none: the fingerprint tells the partner which.
    const int can_read = can_show && HOOK("getdvar in co-op", 0x26A040, "48 89 5C 24 08 57 48 83 EC 20 48 8B DA 48 8B F9 E8", my_getdvar_coop, getdvar_coop);
    if (can_read && coop_active && cfg_int("dev", 0)) con_command("cw3_script_dvar", show_setting);
    own_settings = can_read && SITE("setdvar", 0x149F48, "E8 43 BA 17 00", my_set_by_script, set_by_script) &&
                   SITE("setdvarifuninitialized", 0x149FFA, "E8 91 B9 17 00", my_set_by_script, set_by_script) &&
                   SITE("setdvarifuninitialized, the look before", 0x149F89, "E8 F2 99 17 00", my_find_before_init, find_before_init) &&
                   SITE("settings into a checkpoint", 0x145A4E, "E8 ED F6 17 00", my_save_settings, save_settings) &&
                   SITE("settings out of a checkpoint", 0x144633, "E8 98 F7 17 00", my_load_settings, load_settings);
    if (!own_settings) {
        log_printf("scripts: settings that scripts make stay hidden from them in co-op: Dust to Dust will not get past the lift");
        read_scripts(); // for the fingerprint
    }
    status_set("scripts", ok ? "ready, %d files, fingerprint %s" : "off, %d files not used (%s)", our_count, ok ? fingerprint : "the game's code is not as expected");
}

static void frame(void)
{
    // A new place is told at once. A place that fails all the time: when the number has doubled, or after a minute.
    static ULONGLONG when;
    if (errors_total == total_told || (kinds == kinds_told && errors_total < 2 * total_told && GetTickCount64() - when < 60000)) return;
    total_told = errors_total, kinds_told = kinds, when = GetTickCount64();
    char list[256] = "";
    for (int i = 0; i < kinds && strlen(list) + 2 < sizeof(list); i++) {
        const size_t n = strlen(list);
        _snprintf_s(list + n, sizeof(list) - n, _TRUNCATE, "%s%d x %s", i ? "; " : "", seen[i].count, seen[i].what);
    }
    status_set("script_errors", "%d in %d places: %s", errors_total, kinds, list);
}

const cw3_module mod_scripts = {"scripts", install, frame, sum_up_errors};
