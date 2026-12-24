// The core every part of the mod builds on: settings, addresses, console, game settings, status, the frame. See mod.h.
#include "mod.h"

#include <intrin.h>
#include <stdarg.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "core.h"
#include "game.h"

// ---- our own settings ---------------------------------------------------------------------------

typedef struct setting { struct setting *next; const char *key, *value; } setting; // value NULL: set nowhere

static setting *ini, *asked; // what cw3.ini says; what was looked up already
static SRWLOCK settings_lock = SRWLOCK_INIT;

static const char *find_setting(const setting *s, const char *key, int *found)
{
    for (; s; s = s->next)
        if (!_stricmp(s->key, key)) { *found = 1; return s->value; }
    *found = 0;
    return NULL;
}

static void add_setting(setting **list, const char *key, const char *value)
{
    setting *s = malloc(sizeof(*s));
    if (!s) return;
    s->key = _strdup(key);
    s->value = value ? _strdup(value) : NULL;
    s->next = *list;
    if (s->key) *list = s;
}

static char *trim(char *s)
{
    while (*s == ' ' || *s == '\t') s++;
    size_t n = strlen(s);
    while (n && strchr(" \t\r\n", s[n - 1])) s[--n] = 0;
    return s;
}

static void read_ini(void)
{
    wchar_t path[MAX_PATH * 2];
    FILE *f = NULL;
    char line[1024];
    if (!mod_path(path, ARRAYSIZE(path), L"cw3.ini") || _wfopen_s(&f, path, L"r") || !f) return;
    for (int first = 1; fgets(line, sizeof(line), f); first = 0) {
        char *key = trim(line + (first && !strncmp(line, "\xEF\xBB\xBF", 3) ? 3 : 0)), *equals = strchr(key, '=');
        if (!equals || *key == '#' || *key == ';' || *key == '[') continue;
        *equals = 0;
        add_setting(&ini, trim(key), trim(equals + 1)); // (the last line with a key wins)
    }
    fclose(f);
}

// once = 1, from the launcher: its settings are for this one start. The file is put aside, and this DLL moves out of the game's
// folder (Windows lets a loaded DLL be renamed). So the next start is without the mod, and so is the multiplayer game.
static void use_once(void)
{
    wchar_t from[MAX_PATH * 2], to[MAX_PATH * 2];
    int found;
    const char *once = find_setting(ini, "once", &found);
    if (!found || atoi(once) != 1) return;
    int ok = mod_path(from, ARRAYSIZE(from), L"cw3.ini") && mod_path(to, ARRAYSIZE(to), L"cw3-last.ini") && MoveFileExW(from, to, MOVEFILE_REPLACE_EXISTING);
    log_printf(ok ? "core: cw3.ini counts for this start only" : "core: cw3.ini cannot be put aside (error %lu), it will count for the next start too", GetLastError());
    HMODULE self = NULL;
    const wchar_t *name = NULL;
    if (GetModuleHandleExW(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT, (const wchar_t *)(void *)use_once, &self)) {
        const DWORD n = GetModuleFileNameW(self, from, ARRAYSIZE(from));
        if (n && n < ARRAYSIZE(from)) name = wcsrchr(from, L'\\');
    }
    if (!name || _wcsicmp(name + 1, L"winmm.dll")) return;
    ok = mod_path(to, ARRAYSIZE(to), L"winmm.dll") && MoveFileExW(from, to, MOVEFILE_REPLACE_EXISTING);
    log_printf(ok ? "core: winmm.dll is back in cw3coop" : "core: winmm.dll cannot be moved away (error %lu), the launcher does it later", GetLastError());
}

// Looked up once; from then on the same text for the whole run, so the pointer stays good.
const char *cfg_str(const char *key, const char *fallback)
{
    int found;
    AcquireSRWLockExclusive(&settings_lock);
    const char *value = find_setting(asked, key, &found);
    if (!found) {
        char name[80], text[1024];
        _snprintf_s(name, sizeof(name), _TRUNCATE, "CW3_%s", key);
        _strupr_s(name, sizeof(name));
        const DWORD n = GetEnvironmentVariableA(name, text, sizeof(text));
        value = n && n < sizeof(text) ? text : find_setting(ini, key, &found);
        add_setting(&asked, key, value);
        value = find_setting(asked, key, &found);
    }
    ReleaseSRWLockExclusive(&settings_lock);
    return value ? value : fallback;
}

int cfg_int(const char *key, int fallback)
{
    const char *s = cfg_str(key, NULL);
    char *end;
    if (!s) return fallback;
    const long v = strtol(s, &end, 0);
    if (end != s && !*trim(end)) return (int)v;
    log_printf("settings: %s = \"%s\" is not a number, using %d", key, s, fallback);
    return fallback;
}

// ---- addresses ----------------------------------------------------------------------------------

void *game_at(const char *name, uint32_t rva, const char *bytes)
{
    if (game_bytes_match(rva, bytes)) return (uint8_t *)GetModuleHandleW(NULL) + rva;
    log_printf("game: %s at 0x%x does not look as expected, not used", name, rva);
    return NULL;
}

void *game_data_at(const char *name, uint32_t rva, const char *bytes)
{
    void *insn = game_at(name, rva, bytes), *data = insn ? game_points_at(rva) : NULL;
    if (insn && !data) log_printf("game: %s: the instruction at 0x%x names no data in the game", name, rva);
    return data;
}

void *game_raw(uint32_t rva) { return (uint8_t *)GetModuleHandleW(NULL) + rva; }

// ---- the game's structures (docs/re/COMMANDS-DVARS.md) ------------------------------------------

typedef struct { char *data; int size, used; } CommandBuffer; // size is 0 until the game starts its console
typedef struct { void *next; const char *name; void (*run)(void); } CommandNode;
typedef struct { int nesting, client[8], controller[8], argc[8]; const char **argv[8]; } CommandArgs;
typedef union { unsigned char b; int i; float f; float v[4]; const char *s; unsigned char color[4]; } DvarValue;
typedef struct dvar {
    const char *name;
    unsigned flags;
    unsigned char type, modified;
    DvarValue current, latched, reset;
    union { struct { int min, max; } i; struct { int count; const char **list; } e; } domain;
    void *check;
    struct dvar *hash_next;
} dvar;
_Static_assert(sizeof(dvar) == 0x60 && offsetof(dvar, current) == 0x10 && offsetof(dvar, domain) == 0x40, "dvar");
_Static_assert(offsetof(CommandArgs, argc) == 0x44 && offsetof(CommandArgs, argv) == 0x68 && sizeof(CommandNode) == 0x18, "commands");

enum { DVAR_BOOL, DVAR_FLOAT, DVAR_VEC2, DVAR_VEC3, DVAR_VEC4, DVAR_INT, DVAR_ENUM, DVAR_STRING, DVAR_COLOR, DVAR_VEC3_COLOR };

static void (*Cbuf_AddText)(int client, const char *text);
static const volatile CommandBuffer *command_buffer;
static void (*Cmd_AddCommand)(const char *name, void (*run)(void), CommandNode *node);
static const CommandArgs *command_args;
static dvar *(*Dvar_FindVar)(const char *name);
static dvar *(*Dvar_RegisterInt)(const char *name, int value, int min, int max, unsigned flags, const char *description);
static void (*Dvar_SetFromStringByName)(const char *name, const char *text);
static void (*Com_Error)(int code, const char *format, ...);
static const volatile int *fully_initialized;

static DWORD main_thread;
static int early_done;           // the game's console and text store are up
static volatile LONG frames;

// ---- work that waits for the main thread --------------------------------------------------------

typedef struct job { struct job *next; const char *value; char text[1]; } job; // value: text is a setting's name; NULL: text is for the console

static job *jobs, **jobs_end = &jobs;
static SRWLOCK jobs_lock = SRWLOCK_INIT;

static void add_job(const char *text, const char *value)
{
    const size_t n = strlen(text) + 1, m = value ? strlen(value) + 1 : 0;
    job *j = malloc(sizeof(*j) + n + m);
    if (!j) return;
    memcpy(j->text, text, n);
    j->value = value ? memcpy(j->text + n, value, m) : NULL;
    j->next = NULL;
    AcquireSRWLockExclusive(&jobs_lock);
    *jobs_end = j;
    jobs_end = &j->next;
    ReleaseSRWLockExclusive(&jobs_lock);
}

static void set_now(const char *name, const char *value);

// Takes one job off the list before it runs: a call into the game may end in Com_Error and never come back here.
// Console text stays in the list while the game's buffer has no room, because the game would drop it without a word.
static int run_job(int settings_only)
{
    int text_waits = settings_only || !Cbuf_AddText || !command_buffer || !command_buffer->size;
    job **at, *j = NULL;
    AcquireSRWLockExclusive(&jobs_lock);
    for (at = &jobs; *at; at = &(*at)->next) {
        if ((*at)->value) break;
        const int n = (int)strlen((*at)->text) + 1;
        if (!text_waits && (n >= command_buffer->size || command_buffer->used + n < command_buffer->size)) break;
        text_waits = 1; // later text must not overtake this one
    }
    if (*at) {
        j = *at;
        *at = j->next;
        if (!*at) jobs_end = at;
    }
    ReleaseSRWLockExclusive(&jobs_lock);
    if (!j) return 0;
    if (j->value) set_now(j->text, j->value);
    else if ((int)strlen(j->text) + 1 >= command_buffer->size) log_printf("console: text of %zu characters is too long for the game, dropped", strlen(j->text));
    else Cbuf_AddText(0, j->text);
    free(j);
    return 1;
}

// ---- console ------------------------------------------------------------------------------------

void con_exec(const char *text)
{
    const size_t n = strlen(text);
    char *line = malloc(n + 2);
    if (!line) return;
    memcpy(line, text, n);
    strcpy_s(line + n, 2, n && text[n - 1] == '\n' ? "" : "\n");
    add_job(line, NULL);
    free(line);
}

void con_command(const char *name, void (*run)(void))
{
    CommandNode *node = calloc(1, sizeof(*node)); // the game keeps the node and the name for good
    char *copy = _strdup(name);
    if (!Cmd_AddCommand || !node || !copy || GetCurrentThreadId() != main_thread) {
        log_printf("console: command %s not added%s", name, Cmd_AddCommand ? " (only the main thread may)" : "");
        return;
    }
    Cmd_AddCommand(copy, run, node);
    if (node->run != run) log_printf("console: command %s not added, the game has one with that name", name);
}

int con_argc(void)
{
    const int n = command_args ? command_args->nesting : -1;
    return n >= 0 && n < 8 ? command_args->argc[n] : 0;
}

const char *con_argv(int i) { return i >= 0 && i < con_argc() ? command_args->argv[command_args->nesting][i] : ""; }

// ---- the game's settings ------------------------------------------------------------------------

const char *dvar_get(const char *name)
{
    static __declspec(thread) char ring[8][1024]; // eight answers per thread stay good
    static __declspec(thread) unsigned at;
    const dvar *d = Dvar_FindVar ? Dvar_FindVar(name) : NULL;
    if (!d) return "";
    char *out = ring[at++ % ARRAYSIZE(ring)];
    const DvarValue *v = &d->current;
    const size_t size = sizeof(ring[0]);
    switch (d->type) {
    case DVAR_BOOL: strcpy_s(out, size, v->b ? "1" : "0"); break;
    case DVAR_INT: _snprintf_s(out, size, _TRUNCATE, "%d", v->i); break;
    case DVAR_FLOAT: _snprintf_s(out, size, _TRUNCATE, "%g", v->f); break;
    case DVAR_VEC2: _snprintf_s(out, size, _TRUNCATE, "%g %g", v->v[0], v->v[1]); break;
    case DVAR_VEC3:
    case DVAR_VEC3_COLOR: _snprintf_s(out, size, _TRUNCATE, "%g %g %g", v->v[0], v->v[1], v->v[2]); break;
    case DVAR_VEC4: _snprintf_s(out, size, _TRUNCATE, "%g %g %g %g", v->v[0], v->v[1], v->v[2], v->v[3]); break;
    case DVAR_COLOR: _snprintf_s(out, size, _TRUNCATE, "%d %d %d %d", v->color[0], v->color[1], v->color[2], v->color[3]); break;
    case DVAR_ENUM: strncpy_s(out, size, v->i >= 0 && v->i < d->domain.e.count ? d->domain.e.list[v->i] : "", _TRUNCATE); break;
    case DVAR_STRING: strncpy_s(out, size, v->s ? v->s : "", _TRUNCATE); break;
    default: *out = 0;
    }
    return out;
}

static void set_now(const char *name, const char *value)
{
    if (!Dvar_SetFromStringByName) return;
    const dvar *d = Dvar_FindVar ? Dvar_FindVar(name) : NULL;
    // A name the game does not know yet becomes a text setting. When the game registers it later, it takes this value over.
    // The game keeps the pointer to the name, so it gets a copy that stays.
    const char *keep = d ? name : _strdup(name);
    if (!keep) return;
    Dvar_SetFromStringByName(keep, value);
    if (d && (d->type == DVAR_BOOL || d->type == DVAR_INT) ? atoi(dvar_get(name)) != atoi(value)
           : d && d->type == DVAR_ENUM ? _stricmp(dvar_get(name), value) && !strspn(value, "0123456789") : 0)
        log_printf("settings: the game refused %s = \"%s\", it stays \"%s\"", name, value, dvar_get(name));
}

void dvar_set(const char *name, const char *value)
{
    // The game ignores most changes from other threads, and before its start-up it has nowhere to keep a text.
    if (GetCurrentThreadId() == main_thread && early_done) set_now(name, value);
    else add_job(name, value);
}

// ---- status -------------------------------------------------------------------------------------

typedef struct { char key[32], value[256]; double credit; ULONGLONG at; int silent; } StatusRow;

static StatusRow rows[64];
static int row_count;
static volatile LONG status_changed;
static SRWLOCK status_lock = SRWLOCK_INIT;

void status_set(const char *key, const char *format, ...)
{
    char value[sizeof(rows[0].value)];
    va_list ap;
    va_start(ap, format);
    if (_vsnprintf_s(value, sizeof(value), _TRUNCATE, format, ap) < 0 && !*value) strcpy_s(value, sizeof(value), "?");
    va_end(ap);
    int say = 0, i;
    AcquireSRWLockExclusive(&status_lock);
    for (i = 0; i < row_count && strcmp(rows[i].key, key); i++) {}
    if (i < ARRAYSIZE(rows)) {
        StatusRow *r = &rows[i];
        const ULONGLONG now = GetTickCount64();
        if (i == row_count) {
            strncpy_s(r->key, sizeof(r->key), key, _TRUNCATE);
            r->credit = 20;
            r->at = now;
            row_count++;
            r->value[0] = 0;
            say = 1;
        }
        if (strcmp(r->value, value)) say = 1;
        if (say) {
            strcpy_s(r->value, sizeof(r->value), value);
            InterlockedExchange(&status_changed, 1);
            // A value that changes all the time does not flood the log: 20 lines at once, then one per second.
            r->credit = min(20.0, r->credit + (double)(now - r->at) / 1000.0);
            r->at = now;
            if (r->credit >= 1) { r->credit -= 1; r->silent = 0; }
            else if (!r->silent) r->silent = 1; // the first one says so
            else say = 0;
        }
    }
    const int silent = i < ARRAYSIZE(rows) && rows[i].silent;
    ReleaseSRWLockExclusive(&status_lock);
    if (i >= ARRAYSIZE(rows)) log_printf("status: no room for %s: %s", key, value);
    else if (say) log_printf("status: %s = %s%s", key, value, silent ? "   (changes fast, not every value is written here)" : "");
}

static int json_text(char *out, size_t size, const char *s)
{
    int n = 0;
#define PUT(c) do { if ((size_t)n + 1 < size) out[n++] = (char)(c); } while (0)
    PUT('"');
    for (; *s; s++) {
        const unsigned char c = (unsigned char)*s;
        if (c == '"' || c == '\\') { PUT('\\'); PUT(c); }
        else if (c < 32 || c > 126) PUT(c == '\n' || c == '\t' ? ' ' : '?'); // the game's own texts are in an old code page
        else PUT(c);
    }
    PUT('"');
#undef PUT
    out[n] = 0;
    return n;
}

static void write_status(void)
{
    static char text[64 * (32 + 256) * 2 + 512];
    static wchar_t path[MAX_PATH * 2], fresh[MAX_PATH * 2];
    static SRWLOCK lock = SRWLOCK_INIT;
    if (!TryAcquireSRWLockExclusive(&lock)) return; // (never waits: also called when the process ends)
    if (mod_path(path, ARRAYSIZE(path), L"status.json") && mod_path(fresh, ARRAYSIZE(fresh), L"status.json.new") && TryAcquireSRWLockShared(&status_lock)) {
        int n = sprintf_s(text, sizeof(text), "{\n  \"pid\": \"%lu\",\n  \"frames\": \"%ld\"", GetCurrentProcessId(), frames);
        for (int i = 0; i < row_count; i++) {
            n += sprintf_s(text + n, sizeof(text) - n, ",\n  ");
            n += json_text(text + n, sizeof(text) - n, rows[i].key);
            n += sprintf_s(text + n, sizeof(text) - n, ": ");
            n += json_text(text + n, sizeof(text) - n, rows[i].value);
        }
        ReleaseSRWLockShared(&status_lock);
        n += sprintf_s(text + n, sizeof(text) - n, "\n}\n");
        // Written next to it and then swapped in, so a reader never sees half a file.
        HANDLE f = CreateFileW(fresh, GENERIC_WRITE, 0, NULL, CREATE_ALWAYS, FILE_ATTRIBUTE_NORMAL, NULL);
        DWORD written = 0;
        if (f != INVALID_HANDLE_VALUE) {
            WriteFile(f, text, (DWORD)n, &written, NULL);
            CloseHandle(f);
            if (written != (DWORD)n || !MoveFileExW(fresh, path, MOVEFILE_REPLACE_EXISTING)) InterlockedExchange(&status_changed, 1); // being read: next time
        }
    }
    ReleaseSRWLockExclusive(&lock);
}

// A thread of its own, so that the file stays up to date while the main thread loads a level.
static DWORD WINAPI status_writer(LPVOID unused)
{
    (void)unused;
    LONG frames_written = -1;
    for (int tick = 0;; tick++, Sleep(200)) {
        if (!InterlockedExchange(&status_changed, 0) && (tick % 5 || frames_written == frames)) continue;
        frames_written = frames;
        write_status();
    }
}

// ---- the parts and the frame --------------------------------------------------------------------

extern const cw3_module *const cw3_modules[];
static const cw3_module *active[16];
static int active_count, stopped;

static void (*early_original)(void), (*frame_original)(void), (*quit_original)(void);

// A small step of Com_Init: the game's console is up, its own settings are not registered yet.
static void early(void)
{
    early_done = 1;
    while (run_job(1)) {}
    early_original();
}

static void frame(void)
{
    if (InterlockedIncrement(&frames) == 1) {
        early_done = 1; // (when the hook above could not go in)
        log_printf("core: first frame, the game's start-up is %s", !fully_initialized || *fully_initialized ? "done" : "still going on");
        status_set("game", "running");
    }
    for (int i = 0; i < active_count; i++)
        if (active[i]->frame) active[i]->frame();
    while (run_job(0)) {}
    frame_original();
}

static void quit(void)
{
    log_printf("core: the game quits after %ld frames", frames);
    if (!stopped++)
        for (int i = active_count; i-- > 0;)
            if (active[i]->stop) active[i]->stop();
    status_set("game", "quit");
    write_status();
    quit_original();
}

// Writes the game's errors to the log. The text goes on already formatted: the game puts it through the same formatter.
static void com_error(int code, const char *format, ...)
{
    static char last[256];
    static int repeats;
    char text[4096];
    const char *say;
    va_list ap;
    va_start(ap, format);
    if (_vsnprintf_s(text, sizeof(text), _TRUNCATE, format, ap) < 0 && !*text) strcpy_s(text, sizeof(text), "(unreadable)");
    va_end(ap);
    for (say = text; *say && (unsigned char)*say < 32; say++) {} // a leading \x15 only means "not a translation key"
    repeats = strncmp(last, say, sizeof(last) - 1) ? 0 : repeats + 1;
    if (!repeats || repeats == 10 || repeats == 100 || repeats % 1000 == 0) {
        log_printf("game error, code %d%s, from 0x%llx: %s", code, repeats ? " (again)" : "",
                   (ULONGLONG)((const char *)_ReturnAddress() - (const char *)GetModuleHandleW(NULL)), say);
        status_set("game_error", "%d: %s", code, say);
    }
    strncpy_s(last, sizeof(last), say, _TRUNCATE);
    Com_Error(code, "%s", text);
}

// For tests: cw3_get <setting>... writes them to the log. cw3_set <setting> <value> (dev = 1) also changes what the console may not.
static void get_command(void)
{
    for (int i = 1; i < con_argc(); i++) log_printf("setting %s = \"%s\"%s", con_argv(i), dvar_get(con_argv(i)), Dvar_FindVar && Dvar_FindVar(con_argv(i)) ? "" : " (does not exist)");
}

static void set_command(void)
{
    if (con_argc() == 3) dvar_set(con_argv(1), con_argv(2));
    else log_printf("use: cw3_set <setting> <value>");
}

static int hook(const char *name, void *target, void *mine, void **original)
{
    const HookResult r = target ? hook_install(name, target, mine, original) : HOOK_E_ADDRESS;
    if (r != HOOK_OK) log_printf("core: %s is not hooked: %s", name, hook_result_text(r));
    return r == HOOK_OK;
}

// parts = all | none | a list like "gates,lan": to find out which part causes something.
static int wanted(const char *parts, const char *name)
{
    if (!_stricmp(parts, "all")) return 1;
    const size_t n = strlen(name);
    for (const char *p = parts; *p; p += strcspn(p, ", "), p += strspn(p, ", "))
        if (strcspn(p, ", ") == n && !_strnicmp(p, name, n)) return 1;
    return 0;
}

void core_init(void)
{
    main_thread = GetCurrentThreadId();
    read_ini();
    use_once();
}

void core_start(void)
{
    *(void **)&Cbuf_AddText = GAME(Cbuf_AddText);
    command_buffer = GAME_DATA(Cbuf_buffers);
    *(void **)&Cmd_AddCommand = GAME(Cmd_AddCommand);
    command_args = GAME_DATA(cmd_args);
    *(void **)&Dvar_FindVar = GAME(Dvar_FindVar);
    *(void **)&Dvar_RegisterInt = GAME(Dvar_RegisterInt);
    *(void **)&Dvar_SetFromStringByName = GAME(Dvar_SetFromStringByName);
    fully_initialized = GAME_DATA(com_fullyInitialized);

    const char *role = cfg_str("role", "off");
    int on = !_stricmp(role, "host") || !_stricmp(role, "join");
    if (!on && _stricmp(role, "off")) log_printf("core: role = \"%s\" is not off, host or join: the mod stays off", role);
    status_set("role", "%s", on ? role : "off");
    status_set("game", "starting");

    // These only watch, so they are there with role = off too.
    hook("Com_Error", GAME(Com_Error), (void *)com_error, (void **)&Com_Error);
    hook("Com_Init step", GAME(Com_Init_step), (void *)early, (void **)&early_original);
    hook("Com_Quit", GAME(Com_Quit), (void *)quit, (void **)&quit_original);
    if (!hook("Com_Frame_Try", GAME(Com_Frame_Try), (void *)frame, (void **)&frame_original)) on = 0; // no frames: nothing would work

    con_command("cw3_get", get_command);
    if (cfg_int("dev", 0)) con_command("cw3_set", set_command);

    char names[256] = "";
    const char *parts = cfg_str("parts", "all");
    if (on && Dvar_RegisterInt) {
        // The game drops net_port from its start line and from config.cfg. Registered here first, its own registration keeps our value.
        const int port = cfg_int("port", 28960);
        Dvar_RegisterInt("net_port", port, 0, 65535, 2, "UDP port");
        log_printf("core: UDP port %d", port);
    }
    for (int i = 0; cw3_modules[i]; i++) {
        const cw3_module *m = cw3_modules[i];
        if (!on || !wanted(parts, m->name) || active_count == ARRAYSIZE(active)) {
            if (on) log_printf("core: part %s is switched off", m->name);
            continue;
        }
        log_printf("core: installing part %s", m->name);
        if (m->install) m->install();
        active[active_count++] = m;
        strcat_s(names, sizeof(names), *names ? " " : "");
        strcat_s(names, sizeof(names), m->name);
    }
    if (!on && cfg_int("dev", 0) && cfg_int("stay_offline", 0)) gates_stay_offline();
    status_set("parts", "%s", *names ? names : "none");

    HANDLE t = CreateThread(NULL, 0, status_writer, NULL, 0, NULL);
    if (t) CloseHandle(t);
}
