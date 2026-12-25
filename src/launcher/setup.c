// Finds the game, installs and removes the mod, starts the game. Rules:
//   - Only the one build of iw5sp.exe the mod knows. The hash decides, not the date or the name.
//   - Everything of ours goes into <game>/cw3coop, and a list there says what we put in. Only files of that list, and the files
//     our DLL writes, are ever removed. Nothing else in the game's folder is opened for writing.
//   - winmm.dll, which Windows loads with the game, lies in cw3coop too. It goes next to the game for one co-op start, and the DLL
//     moves itself back as soon as it runs (mod.c, "once"). So the multiplayer game, which has VAC, does not find it there.
#include "launcher.h"

#include <bcrypt.h>
#include <shellapi.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <tlhelp32.h>

#include "../game.h"
#include "../mod.h"

#pragma comment(lib, "bcrypt.lib")
#pragma comment(lib, "shell32.lib")
#pragma comment(lib, "advapi32.lib")

#define APP L"42680"
#define LIST L"cw3coop\\installed.txt"
#define PARKED L"cw3coop\\winmm.dll"
#define ACTIVE L"winmm.dll"

const char *setup_build = GAME_SHA256;
LONGLONG setup_build_size = GAME_FILE_SIZE;

// ---- small helpers ------------------------------------------------------------------------------

static int tell(Say *say, int result, const wchar_t *format, ...)
{
    va_list ap;
    va_start(ap, format);
    if (say) _vsnwprintf_s(say->text, TEXT_ROOM, _TRUNCATE, format, ap);
    va_end(ap);
    return result;
}

static int join(wchar_t *out, const wchar_t *folder, const wchar_t *name) // out: PATH_ROOM
{
    const size_t n = wcslen(folder);
    const int bare = n && (folder[n - 1] == L'\\' || folder[n - 1] == L'/');
    if (_snwprintf_s(out, PATH_ROOM, _TRUNCATE, L"%s%s%s", folder, bare ? L"" : L"\\", name) < 0) { out[0] = 0; return 0; }
    return 1;
}

static DWORD attributes(const wchar_t *folder, const wchar_t *name)
{
    wchar_t path[PATH_ROOM];
    return join(path, folder, name) ? GetFileAttributesW(path) : INVALID_FILE_ATTRIBUTES;
}

static int is_file(const wchar_t *folder, const wchar_t *name)
{
    const DWORD a = attributes(folder, name);
    return a != INVALID_FILE_ATTRIBUTES && !(a & FILE_ATTRIBUTE_DIRECTORY);
}

// A whole small file, with a 0 behind it; free() it.
static char *read_file(const wchar_t *path, size_t *size)
{
    char *data = NULL;
    LARGE_INTEGER n;
    DWORD got = 0;
    HANDLE f = CreateFileW(path, GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE, NULL, OPEN_EXISTING, 0, NULL);
    if (f == INVALID_HANDLE_VALUE) return NULL;
    if (GetFileSizeEx(f, &n) && n.QuadPart < 0x2000000 && (data = malloc((size_t)n.QuadPart + 1)) != NULL) {
        if (ReadFile(f, data, n.LowPart, &got, NULL) && got == n.LowPart) data[got] = 0;
        else { free(data); data = NULL; }
    }
    CloseHandle(f);
    if (size) *size = got;
    return data;
}

// A virus scanner opens every file that was just written, for a moment, and so long nobody can replace or delete it. After a call that
// failed: 1 when it is worth another try. The error stays as it is otherwise.
static int once_more(ULONGLONG since)
{
    const DWORD error = GetLastError();
    if ((error != ERROR_SHARING_VIOLATION && error != ERROR_ACCESS_DENIED && error != ERROR_LOCK_VIOLATION && error != ERROR_USER_MAPPED_FILE) || GetTickCount64() - since > 1500) return 0;
    Sleep(50);
    return 1;
}

static int move_file(const wchar_t *from, const wchar_t *to, DWORD how)
{
    const ULONGLONG since = GetTickCount64();
    int ok;
    while (!(ok = MoveFileExW(from, to, how) != 0) && once_more(since)) {}
    return ok;
}

static int delete_file(const wchar_t *path)
{
    const ULONGLONG since = GetTickCount64();
    int ok;
    while (!(ok = DeleteFileW(path) != 0) && once_more(since)) {}
    return ok;
}

static int write_file(const wchar_t *path, const char *data, size_t size) // next to it first, so there is never half a file
{
    wchar_t fresh[PATH_ROOM];
    DWORD written = 0;
    const ULONGLONG since = GetTickCount64();
    if (_snwprintf_s(fresh, PATH_ROOM, _TRUNCATE, L"%s.new", path) < 0) return 0;
    HANDLE f;
    while ((f = CreateFileW(fresh, GENERIC_WRITE, 0, NULL, CREATE_ALWAYS, FILE_ATTRIBUTE_NORMAL, NULL)) == INVALID_HANDLE_VALUE && once_more(since)) {}
    if (f == INVALID_HANDLE_VALUE) return 0;
    const int ok = WriteFile(f, data, (DWORD)size, &written, NULL) && written == size;
    CloseHandle(f);
    if (ok && move_file(fresh, path, MOVEFILE_REPLACE_EXISTING)) return 1;
    const DWORD error = GetLastError();
    DeleteFileW(fresh);
    SetLastError(error);
    return 0;
}

static void hash_data(const void *data, size_t size, char hex[65])
{
    UCHAR sum[32];
    hex[0] = 0;
    if (BCryptHash(BCRYPT_SHA256_ALG_HANDLE, NULL, 0, (PUCHAR)data, (ULONG)size, sum, sizeof(sum)) < 0) return;
    for (int i = 0; i < 32; i++) sprintf_s(hex + i * 2, 3, "%02x", sum[i]);
}

static const wchar_t *reason(DWORD error) // for the player
{
    static wchar_t text[300];
    switch (error) {
    case ERROR_ACCESS_DENIED: return L"Windows does not allow it. Is the folder write-protected, or does a virus scanner hold the file back?";
    case ERROR_SHARING_VIOLATION: case ERROR_USER_MAPPED_FILE: return L"another program has the file open. Is the game still running?";
    case ERROR_DISK_FULL: case ERROR_HANDLE_DISK_FULL: return L"the disk is full.";
    case ERROR_FILE_NOT_FOUND: case ERROR_PATH_NOT_FOUND: return L"the file is not there.";
    case ERROR_FILENAME_EXCED_RANGE: return L"the path of the folder is too long for Windows.";
    }
    swprintf_s(text, ARRAYSIZE(text), L"Windows error %lu.", error);
    return text;
}

// ---- the game's folder --------------------------------------------------------------------------

// The next "text" of one of Steam's own files. NULL at the end.
static const char *next_text(const char *p, char *out, size_t room, int *block)
{
    size_t n = 0;
    for (*block = 0; *p && *p != '"'; p++) if (*p == '{' || *p == '}') *block = 1;
    if (!*p++) return NULL;
    for (; *p && *p != '"'; p++) {
        if (*p == '\\' && p[1]) p++;
        if (n + 1 < room) out[n++] = *p;
    }
    out[n] = 0;
    return *p ? p + 1 : NULL;
}

// The next "key" "value"; value is "" when a block { follows the key.
static const char *next_pair(const char *p, char *key, size_t key_room, char *value, size_t room)
{
    int block;
    value[0] = 0;
    if (!p || (p = next_text(p, key, key_room, &block)) == NULL) return NULL;
    const char *after = next_text(p, value, room, &block);
    if (after && !block) return after;
    value[0] = 0;
    return after ? p : NULL;
}

static int widen(const char *text, wchar_t *out, int room) { return MultiByteToWideChar(CP_UTF8, MB_ERR_INVALID_CHARS, text, -1, out, room) > 0; }

static void slashes(wchar_t *path) { for (; *path; path++) if (*path == L'/') *path = L'\\'; }

static int game_in_library(const wchar_t *library, wchar_t *folder, size_t room)
{
    wchar_t path[PATH_ROOM], name[260], in[PATH_ROOM];
    char key[128], value[260];
    int found = 0;
    if (!join(path, library, L"steamapps\\appmanifest_" APP L".acf")) return 0;
    char *text = read_file(path, NULL);
    for (const char *p = text; (p = next_pair(p, key, sizeof(key), value, sizeof(value))) != NULL;) {
        if (_stricmp(key, "installdir")) continue;
        if (*value && !strpbrk(value, "\\/:*?\"<>|") && strcmp(value, "..") && widen(value, name, ARRAYSIZE(name))) found = 1;
        break;
    }
    free(text);
    return found && _snwprintf_s(in, PATH_ROOM, _TRUNCATE, L"steamapps\\common\\%s", name) > 0 && join(path, library, in) && is_file(path, GAME_EXE_NAME) &&
           !wcscpy_s(folder, room, path);
}

int setup_find_game(const wchar_t *steam, wchar_t *folder, size_t room, Say *say)
{
    wchar_t root[PATH_ROOM] = L"", path[PATH_ROOM], library[PATH_ROOM];
    DWORD size = sizeof(root);
    folder[0] = 0;
    if (steam) wcscpy_s(root, PATH_ROOM, steam);
    else if (RegGetValueW(HKEY_CURRENT_USER, L"Software\\Valve\\Steam", L"SteamPath", RRF_RT_REG_SZ, NULL, root, &size)) {
        size = sizeof(root);
        if (RegGetValueW(HKEY_LOCAL_MACHINE, L"SOFTWARE\\Valve\\Steam", L"InstallPath", RRF_RT_REG_SZ | RRF_SUBKEY_WOW6432KEY, NULL, root, &size)) root[0] = 0;
    }
    if (!*root) return tell(say, 0, L"Steam was not found on this PC. The mod needs the Steam version of Modern Warfare 3 (2011).");
    slashes(root);
    if (game_in_library(root, folder, room)) return 1;
    // Steam's list of its libraries: "path" "D:\\Games", or in old versions "1" "D:\\Games".
    char key[128], value[PATH_ROOM];
    int found = 0;
    if (!join(path, root, L"steamapps\\libraryfolders.vdf")) return 0;
    char *text = read_file(path, NULL);
    for (const char *p = text; !found && (p = next_pair(p, key, sizeof(key), value, sizeof(value))) != NULL;) {
        if (_stricmp(key, "path") && strspn(key, "0123456789") != strlen(key)) continue;
        if (!strchr(value, ':') || !widen(value, library, PATH_ROOM)) continue;
        slashes(library);
        found = game_in_library(library, folder, room);
    }
    free(text);
    return found ? 1 : tell(say, 0, L"Modern Warfare 3 was not found in your Steam libraries. Install \"Call of Duty: Modern Warfare 3 (2011)\" in Steam first, or choose its folder yourself.");
}

int setup_is_steam_install(const wchar_t *folder)
{
    wchar_t full[PATH_ROOM];
    const DWORD n = GetFullPathNameW(folder, PATH_ROOM, full, NULL);
    if (!n || n >= PATH_ROOM) return 0;
    _wcslwr_s(full, PATH_ROOM);
    return wcsstr(full, L"\\steamapps\\common\\") != NULL;
}

int setup_check_game(const wchar_t *folder, Say *say)
{
    wchar_t path[PATH_ROOM];
    WIN32_FILE_ATTRIBUTE_DATA info;
    if (!is_file(folder, GAME_EXE_NAME) || !join(path, folder, GAME_EXE_NAME)) return tell(say, 0, L"This folder has no iw5sp.exe. Choose the folder of Modern Warfare 3 (2011), the campaign part.");
    char hex[65] = "";
    const LONGLONG size = GetFileAttributesExW(path, GetFileExInfoStandard, &info) ? (LONGLONG)info.nFileSizeHigh << 32 | info.nFileSizeLow : -1;
    if (size == setup_build_size) {
        size_t n;
        char *data = read_file(path, &n);
        if (!data) return tell(say, 0, L"iw5sp.exe cannot be read: %s", reason(GetLastError()));
        hash_data(data, n, hex);
        free(data);
    }
    if (strcmp(hex, setup_build)) return tell(say, 0, L"This is another version of the game than the one the mod was made for. Perhaps Steam has updated it, or a file was changed. Look for a newer version of the mod. Nothing was changed.");
    return 1;
}

int setup_has_mission(const wchar_t *folder, const char *map)
{
    if (!_stricmp(map, "prologue")) map = "sp_intro"; // see missions.c
    wchar_t path[PATH_ROOM], pattern[PATH_ROOM];
    WIN32_FIND_DATAW e;
    int found = 0;
    if (!join(pattern, folder, L"zone\\*")) return 0;
    HANDLE h = FindFirstFileW(pattern, &e);
    if (h == INVALID_HANDLE_VALUE) return 0;
    do {
        if (e.cFileName[0] != L'.' && e.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY && _snwprintf_s(path, PATH_ROOM, _TRUNCATE, L"zone\\%s\\%S.ff", e.cFileName, map) > 0) found = is_file(folder, path);
    } while (!found && FindNextFileW(h, &e));
    FindClose(h);
    return found;
}

static int is_inside(const wchar_t *folder, const wchar_t *path)
{
    size_t n = wcslen(folder);
    while (n && (folder[n - 1] == L'\\' || folder[n - 1] == L'/')) n--;
    return n && !_wcsnicmp(folder, path, n) && path[n] == L'\\';
}

int setup_game_runs(const wchar_t *folder)
{
    wchar_t want[PATH_ROOM] = L"", is[PATH_ROOM] = L"";
    PROCESSENTRY32W e = {.dwSize = sizeof(e)};
    int runs = 0;
    HANDLE list = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
    if (list == INVALID_HANDLE_VALUE) return 0;
    GetFullPathNameW(folder, PATH_ROOM, want, NULL);
    for (BOOL more = Process32FirstW(list, &e); more; more = Process32NextW(list, &e)) {
        const int kind = !_wcsicmp(e.szExeFile, GAME_EXE_NAME) ? 1 : !_wcsicmp(e.szExeFile, L"iw5mp.exe") ? 2 : 0;
        if (!kind) continue;
        DWORD n = PATH_ROOM;
        HANDLE p = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, FALSE, e.th32ProcessID);
        const int known = p && QueryFullProcessImageNameW(p, 0, is, &n);
        if (p) CloseHandle(p);
        // One we may not look at counts as ours: better to wait than to touch files of a running game.
        if (known && !is_inside(want, is)) continue;
        runs = max(runs, kind);
    }
    CloseHandle(list);
    return runs;
}

static int not_while_running(const wchar_t *folder, Say *say)
{
    switch (setup_game_runs(folder)) {
    case 1: return tell(say, 0, L"Modern Warfare 3 is running. Close it first.");
    case 2: return tell(say, 0, L"The multiplayer game is running. Close it first: the mod must never be there together with it.");
    }
    return 1;
}

// ---- lists of files -----------------------------------------------------------------------------
// One line per file: SHA-256, a space, the path with / in it. The first line: "cw3coop <version>".

typedef struct { char sum[65], path[200]; } Entry;
typedef struct { char version[32]; Entry *file; int count; } List;

// Paths come from a file that anybody could have changed, so only plain names below our own folder are taken.
static int good_path(const char *path)
{
    if (!*path || strspn(path, "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-./") != strlen(path) || *path == '/' || strstr(path, "..") || strstr(path, "//")) return 0;
    return path[strlen(path) - 1] != '/' && path[strlen(path) - 1] != '.';
}

static int read_list(const wchar_t *folder, const wchar_t *name, List *list)
{
    wchar_t path[PATH_ROOM];
    memset(list, 0, sizeof(*list));
    char *text = join(path, folder, name) ? read_file(path, NULL) : NULL, *next = NULL;
    if (!text) return 0;
    for (char *line = strtok_s(text, "\r\n", &next); line; line = strtok_s(NULL, "\r\n", &next)) {
        if (!strncmp(line, "cw3coop ", 8)) { strncpy_s(list->version, sizeof(list->version), line + 8, _TRUNCATE); continue; }
        Entry e;
        if (strlen(line) < 66 || line[64] != ' ' || strlen(line + 65) >= sizeof(e.path) || !good_path(line + 65)) continue;
        strncpy_s(e.sum, sizeof(e.sum), line, 64);
        strcpy_s(e.path, sizeof(e.path), line + 65);
        Entry *more = realloc(list->file, (list->count + 1) * sizeof(e));
        if (!more) break;
        list->file = more;
        list->file[list->count++] = e;
    }
    free(text);
    return *list->version != 0;
}

static void free_list(List *list) { free(list->file); memset(list, 0, sizeof(*list)); }

static int write_list(const wchar_t *folder, const List *a, const List *b) // b: what an older version left; may be NULL
{
    wchar_t path[PATH_ROOM];
    const size_t room = 64 + (size_t)(a->count + (b ? b->count : 0)) * sizeof(Entry);
    char *text = malloc(room);
    if (!text || !join(path, folder, LIST)) { free(text); return 0; }
    int n = sprintf_s(text, room, "cw3coop %s\r\n", a->version);
    for (int i = 0; i < a->count; i++) n += sprintf_s(text + n, room - n, "%s %s\r\n", a->file[i].sum, a->file[i].path);
    for (int i = 0; b && i < b->count; i++) n += sprintf_s(text + n, room - n, "%s %s\r\n", b->file[i].sum, b->file[i].path);
    const int ok = write_file(path, text, n);
    free(text);
    return ok;
}

static int place(wchar_t *out, const wchar_t *folder, const char *path) // where a file of the list goes
{
    wchar_t name[260];
    if (_snwprintf_s(name, ARRAYSIZE(name), _TRUNCATE, L"cw3coop\\%S", path) < 0) return 0;
    slashes(name);
    return join(out, folder, name);
}

static int file_sum(const wchar_t *path, char hex[65])
{
    size_t n;
    char *data = read_file(path, &n);
    hex[0] = 0;
    if (!data) return 0;
    hash_data(data, n, hex);
    free(data);
    return 1;
}

static int is_our_dll(const wchar_t *path) // the first line of its log is in it
{
    size_t n;
    char *data = read_file(path, &n);
    int ours = 0;
    const size_t m = strlen(CW3_DLL_MARK);
    for (size_t i = 0; data && !ours && i + m <= n; i++) ours = data[i] == CW3_DLL_MARK[0] && !memcmp(data + i, CW3_DLL_MARK, m);
    free(data);
    return ours;
}

// ---- install and remove -------------------------------------------------------------------------

ModState setup_mod_state(const wchar_t *folder, const wchar_t *package, char version[32])
{
    List is, want;
    wchar_t path[PATH_ROOM];
    ModState state = MOD_NOT_THERE;
    version[0] = 0;
    if (!read_list(folder, LIST, &is)) return state;
    strcpy_s(version, 32, is.version);
    state = MOD_READY;
    if (!read_list(package, L"files.txt", &want)) memset(&want, 0, sizeof(want)); // (then only what is there counts)
    else if (want.count != is.count || strcmp(want.version, is.version)) state = MOD_OTHER_VERSION;
    for (int i = 0; state == MOD_READY && i < is.count; i++) {
        char sum[65];
        if (want.count && (strcmp(want.file[i].path, is.file[i].path) || strcmp(want.file[i].sum, is.file[i].sum))) state = MOD_OTHER_VERSION;
        // The DLL may be next to the game just now.
        else if (!strcmp(is.file[i].path, "winmm.dll") && !is_file(folder, PARKED) && join(path, folder, ACTIVE) && is_our_dll(path)) continue;
        else if (!place(path, folder, is.file[i].path) || !file_sum(path, sum) || strcmp(sum, is.file[i].sum)) state = MOD_OTHER_VERSION; // damaged: install again
    }
    free_list(&is);
    free_list(&want);
    return state;
}

int setup_dll_gone(const wchar_t *folder)
{
    List is;
    int listed = 0;
    if (read_list(folder, LIST, &is)) for (int i = 0; i < is.count; i++) listed |= !strcmp(is.file[i].path, "winmm.dll");
    free_list(&is);
    // In this order: the mod moves the file from the first place to the second one in one step.
    return listed && !is_file(folder, ACTIVE) && !is_file(folder, PARKED);
}

static int our_folder_is_plain(const wchar_t *folder, Say *say) // no link to somewhere else
{
    const DWORD a = attributes(folder, L"cw3coop");
    if (a != INVALID_FILE_ATTRIBUTES && (!(a & FILE_ATTRIBUTE_DIRECTORY) || a & FILE_ATTRIBUTE_REPARSE_POINT)) return tell(say, 0, L"\"cw3coop\" in the game's folder is not a normal folder. Remove it by hand first.");
    return 1;
}

static DWORD make_folders(const wchar_t *folder, const char *path) // every folder on the way to cw3coop/<path>; 0 or why not
{
    wchar_t full[PATH_ROOM];
    if (!place(full, folder, path)) return ERROR_FILENAME_EXCED_RANGE;
    for (wchar_t *p = full + wcslen(folder) + 1; *p; p++) {
        if (*p != L'\\') continue;
        *p = 0;
        const DWORD error = CreateDirectoryW(full, NULL) ? 0 : GetLastError();
        if (error && error != ERROR_ALREADY_EXISTS) return error;
        *p = L'\\';
    }
    return 0;
}

// A script that is not on our list would be used too, and then the two PCs no longer run the same.
static int set_aside_strangers(const wchar_t *folder, const wchar_t *sub, const List *want)
{
    wchar_t path[PATH_ROOM], name[PATH_ROOM], aside[PATH_ROOM], listed[PATH_ROOM];
    WIN32_FIND_DATAW e;
    int n = 0;
    if (_snwprintf_s(name, PATH_ROOM, _TRUNCATE, L"%s\\*", sub) < 0 || !join(path, folder, name)) return 0;
    HANDLE h = FindFirstFileW(path, &e);
    if (h == INVALID_HANDLE_VALUE) return 0;
    do {
        if (e.cFileName[0] == L'.' || _snwprintf_s(name, PATH_ROOM, _TRUNCATE, L"%s\\%s", sub, e.cFileName) < 0 || !join(path, folder, name)) continue;
        if (e.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY) { if (!(e.dwFileAttributes & FILE_ATTRIBUTE_REPARSE_POINT)) n += set_aside_strangers(folder, name, want); continue; }
        const wchar_t *ending = wcsrchr(e.cFileName, L'.');
        if (!ending || (_wcsicmp(ending, L".gscbin") && _wcsicmp(ending, L".cw3patch"))) continue;
        int known = 0;
        for (int i = 0; i < want->count && !known; i++) known = place(listed, folder, want->file[i].path) && !_wcsicmp(listed, path);
        if (!known && _snwprintf_s(aside, PATH_ROOM, _TRUNCATE, L"%s.off", path) > 0) n += MoveFileExW(path, aside, MOVEFILE_REPLACE_EXISTING) != 0;
    } while (FindNextFileW(h, &e));
    FindClose(h);
    return n;
}

int setup_install(const wchar_t *folder, const wchar_t *package, Say *say)
{
    List want, was;
    wchar_t from[PATH_ROOM], to[PATH_ROOM], name[260];
    int ok = 0;
    if (!setup_check_game(folder, say) || !not_while_running(folder, say) || !our_folder_is_plain(folder, say)) return 0;
    if (is_file(folder, ACTIVE) && (!join(to, folder, ACTIVE) || !is_our_dll(to)))
        return tell(say, 0, L"There is a winmm.dll from another mod in the game's folder. Both cannot work at once. Remove that mod first. Nothing was changed.");
    if (!read_list(package, L"files.txt", &want) || !want.count) return tell(say, 0, L"The files of the mod are missing next to this program. Unpack the whole zip file into a folder first, then start the program from there.");

    // Everything is read and checked before the first file is written.
    char **data = calloc(want.count, sizeof(*data));
    size_t *size = calloc(want.count, sizeof(*size));
    int whole = data && size;
    for (int i = 0; whole && i < want.count; i++) {
        char sum[65] = "";
        swprintf_s(name, ARRAYSIZE(name), L"%S", want.file[i].path);
        slashes(name);
        if (join(from, package, name) && (data[i] = read_file(from, &size[i])) != NULL) hash_data(data[i], size[i], sum);
        if (strcmp(sum, want.file[i].sum)) { tell(say, 0, L"The file %S of the mod is missing or damaged. Unpack the zip file again. Nothing was changed.", want.file[i].path); whole = 0; }
    }
    read_list(folder, LIST, &was);
    if (whole) {
        ok = 1;
        DWORD error = make_folders(folder, "x");
        // The list goes first, with the old files too: an installation that breaks off can still be removed.
        if (!error && !write_list(folder, &want, &was)) error = GetLastError();
        if (error) ok = tell(say, 0, L"The game's folder cannot be written to: %s", reason(error));
        if (ok && is_file(folder, ACTIVE) && join(to, folder, ACTIVE) && !delete_file(to)) ok = tell(say, 0, L"The old winmm.dll of the mod cannot be removed: %s", reason(GetLastError()));
        for (int i = 0; ok && i < want.count; i++) {
            error = make_folders(folder, want.file[i].path);
            if (!error && (!place(to, folder, want.file[i].path) || !write_file(to, data[i], size[i]))) error = GetLastError();
            if (error) ok = tell(say, 0, L"%S cannot be written: %s", want.file[i].path, reason(error));
        }
        for (int i = 0; ok && i < was.count; i++) { // what this version no longer has
            int still = 0;
            char sum[65];
            for (int k = 0; k < want.count && !still; k++) still = !_stricmp(want.file[k].path, was.file[i].path);
            if (!still && place(to, folder, was.file[i].path) && file_sum(to, sum) && !strcmp(sum, was.file[i].sum)) DeleteFileW(to);
        }
        if (ok) {
            const int strangers = set_aside_strangers(folder, L"cw3coop\\scripts", &want);
            write_list(folder, &want, NULL);
            tell(say, 1, strangers ? L"Version %S is installed. %d script files that do not belong to it now end in .off." : L"Version %S is installed. Your own files and saved games were not touched.", want.version, strangers);
        }
    }
    for (int i = 0; data && i < want.count; i++) free(data[i]);
    free(data);
    free(size);
    free_list(&want);
    free_list(&was);
    return ok;
}

int setup_remove(const wchar_t *folder, Say *say)
{
    // What our DLL writes while the game runs (docs/LOADER.md), and this program.
    static const wchar_t *const written[] = {L"cw3coop.log", L"cw3coop.log.old", L"status.json", L"status.json.new", L"cw3.ini", L"cw3.ini.new", L"cw3-last.ini",
                                             L"commands.txt", L"script-checksums.txt", PARTS_FILE, L"sync-steps.csv", L"sync-objects.csv", L"sync-changes.csv", L"sync-settings.csv", L"sync-state.bin", L"pilot.csv", L"installed.txt.new"};
    List was;
    wchar_t path[PATH_ROOM], half[PATH_ROOM], name[260], left[600] = L"";
    int count = 0, other = 0; // ours that have to stay; a winmm.dll of another mod
    if (!not_while_running(folder, say) || !our_folder_is_plain(folder, say)) return 0;
    if (attributes(folder, L"cw3coop") == INVALID_FILE_ATTRIBUTES && !is_file(folder, ACTIVE)) return tell(say, 1, L"The mod is not installed there.");
    if (is_file(folder, ACTIVE) && join(path, folder, ACTIVE)) {
        if (!is_our_dll(path)) other = 1;
        else if (!delete_file(path)) return tell(say, 0, L"winmm.dll cannot be removed: %s", reason(GetLastError()));
    }
    const int listed = read_list(folder, LIST, &was);
    for (int i = 0; i < was.count; i++) {
        char sum[65];
        if (!place(path, folder, was.file[i].path)) continue;
        if (_snwprintf_s(half, PATH_ROOM, _TRUNCATE, L"%s.new", path) > 0) DeleteFileW(half); // half a file of an installation that was cut off
        if (!file_sum(path, sum)) continue; // already gone
        int same = 0; // (a broken-off update has two lines for one file)
        for (int k = 0; k < was.count && !same; k++) same = !_stricmp(was.file[k].path, was.file[i].path) && !strcmp(was.file[k].sum, sum);
        if (same && delete_file(path)) continue;
        count++;
        if (wcslen(left) < 450) { swprintf_s(name, ARRAYSIZE(name), same ? L"\n%S (in use)" : L"\n%S (somebody changed it)", was.file[i].path); wcscat_s(left, ARRAYSIZE(left), name); }
    }
    if (join(path, folder, PARKED) && is_file(folder, PARKED) && is_our_dll(path)) DeleteFileW(path); // from an installation without a list
    for (int i = 0; i < ARRAYSIZE(written); i++) {
        swprintf_s(name, ARRAYSIZE(name), L"cw3coop\\%s", written[i]);
        if (join(path, folder, name)) DeleteFileW(path);
    }
    // Folders go only when they are empty.
    for (int i = 0; i < was.count; i++) {
        char at[200];
        strcpy_s(at, sizeof(at), was.file[i].path);
        for (char *slash; (slash = strrchr(at, '/')) != NULL;) { *slash = 0; if (place(path, folder, at)) RemoveDirectoryW(path); }
    }
    free_list(&was);
    if (!count && listed && join(path, folder, LIST)) DeleteFileW(path);
    if (join(path, folder, L"cw3coop")) RemoveDirectoryW(path);
    if (attributes(folder, L"cw3coop") != INVALID_FILE_ATTRIBUTES && !count) return tell(say, 1, L"The mod is removed. The folder cw3coop stays because there are files in it that are not from this program.");
    if (count) return tell(say, 1, L"The mod is removed, except for:%s", left);
    if (other) return tell(say, 1, L"The mod is removed. The winmm.dll next to the game belongs to another mod and stays.");
    return tell(say, 1, L"The mod is removed. The game is as it was before.");
}

// ---- play ---------------------------------------------------------------------------------------

int setup_is_armed(const wchar_t *folder)
{
    wchar_t path[PATH_ROOM];
    return is_file(folder, ACTIVE) && join(path, folder, ACTIVE) && is_our_dll(path);
}

int setup_disarm(const wchar_t *folder)
{
    wchar_t active[PATH_ROOM], parked[PATH_ROOM], ini[PATH_ROOM];
    if (!setup_is_armed(folder)) return 1;
    // The campaign may be about to take it. Multiplayer never does: there it has to go at once (there the DLL also steps aside itself).
    if (setup_game_runs(folder) == 1 || !join(active, folder, ACTIVE) || !join(parked, folder, PARKED) || !join(ini, folder, L"cw3coop\\cw3.ini")) return 0;
    DeleteFileW(ini); // else the next start would be a co-op start again
    return MoveFileExW(active, parked, MOVEFILE_REPLACE_EXISTING) || !setup_is_armed(folder);
}

const Part *setup_part(const wchar_t *folder, const char *map)
{
    wchar_t path[PATH_ROOM], key[64], value[80];
    char start[80] = "";
    if (!join(path, folder, L"cw3coop\\" PARTS_FILE)) return NULL;
    swprintf_s(key, ARRAYSIZE(key), L"%.40S", map);
    GetPrivateProfileStringW(L"parts", key, L"", value, ARRAYSIZE(value), path);
    for (int i = 0; value[i]; i++) start[i] = value[i] < 128 ? (char)value[i] : '?', start[i + 1] = 0;
    return part_named(map, start);
}

static int plain(const char *s, const char *allowed) { return *s && strspn(s, allowed) == strlen(s); } // nothing that could start a new line in cw3.ini

int setup_arm(const wchar_t *folder, const Play *play, Say *say)
{
    wchar_t active[PATH_ROOM], parked[PATH_ROOM], path[PATH_ROOM];
    char ini[2048];
    if (!setup_check_game(folder, say) || !not_while_running(folder, say) || !our_folder_is_plain(folder, say)) return 0;
    if (is_file(folder, ACTIVE) && !setup_is_armed(folder)) return tell(say, 0, L"There is a winmm.dll from another mod in the game's folder. Remove that mod first.");
    if (!setup_disarm(folder)) return tell(say, 0, L"The game's folder cannot be changed: %s", reason(GetLastError()));
    if (setup_dll_gone(folder)) return tell(say, 0, TAKEN_AWAY);
    if (!is_file(folder, PARKED)) return tell(say, 0, L"The mod is not installed yet.");
    if (play->host && !plain(play->map, "abcdefghijklmnopqrstuvwxyz0123456789_")) return tell(say, 0, L"Choose a mission first.");
    if (play->host && play->start && *play->start && !part_named(play->map, play->start)) return tell(say, 0, L"This mission cannot go on there. Start over instead.");
    if (play->host && !setup_has_mission(folder, play->map)) return tell(say, 0, L"Your game does not have the files of this mission. In Steam, right-click the game, Properties, Installed Files, and let Steam verify them.");
    if (!play->host && strcmp(play->peer, "search") && !plain(play->peer, "0123456789.:")) return tell(say, 0, L"Type the address your friend sees in this program, for example 192.168.1.20.");
    int n = sprintf_s(ini, sizeof(ini), "# Written by the launcher for one start of the game. The mod renames this file to cw3-last.ini when it uses it.\r\nonce = 1\r\nauto = 1\r\nrole = %s\r\n", play->host ? "host" : "join");
    if (play->host) n += sprintf_s(ini + n, sizeof(ini) - n, "map = %s\r\nskill = %d\r\n", play->map, play->skill & 3);
    else n += sprintf_s(ini + n, sizeof(ini) - n, "peer = %s\r\n", play->peer);
    if (play->host && play->start && *play->start) n += sprintf_s(ini + n, sizeof(ini) - n, "start = %s\r\n", play->start);
    if (play->port) n += sprintf_s(ini + n, sizeof(ini) - n, "port = %d\r\n", play->port);
    if (play->extra) n += _snprintf_s(ini + n, sizeof(ini) - n, _TRUNCATE, "%s\r\n", play->extra);
    if (n < 0) return tell(say, 0, L"The settings are too long.");
    // What an earlier game left would be shown as the state of the new one.
    if (join(path, folder, L"cw3coop\\status.json")) DeleteFileW(path);
    if (!join(path, folder, L"cw3coop\\cw3.ini") || !write_file(path, ini, n)) return tell(say, 0, L"cw3.ini cannot be written: %s", reason(GetLastError()));
    if (!join(active, folder, ACTIVE) || !join(parked, folder, PARKED) || !move_file(parked, active, 0)) return tell(say, 0, L"The mod's winmm.dll cannot be put next to the game: %s", reason(GetLastError()));
    return 1;
}

// The mod runs every line that is added to commands.txt (docs/LOADER.md). In a mission cw3_next takes both players along, in the
// same step on both PCs; in the lobby or the menu cw3_host sets what is played next.
int setup_switch(const wchar_t *folder, const char *map, Say *say)
{
    char launch[120], line[80];
    wchar_t path[PATH_ROOM];
    if (!plain(map, "abcdefghijklmnopqrstuvwxyz0123456789_")) return tell(say, 0, L"Choose a mission first.");
    if (!setup_has_mission(folder, map)) return tell(say, 0, L"Your game does not have the files of this mission.");
    setup_status(folder, "launch", launch, sizeof(launch));
    if (!*launch || !strncmp(launch, "loading", 7)) return tell(say, 0, L"The game is still loading. Press Switch again when you can walk.");
    const int n = sprintf_s(line, sizeof(line), "%s %s\r\n", strncmp(launch, "inlevel", 7) ? "cw3_host" : "cw3_next", map);
    if (!join(path, folder, L"cw3coop\\commands.txt")) return 0;
    const HANDLE f = CreateFileW(path, FILE_APPEND_DATA, FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE, NULL, OPEN_ALWAYS, FILE_ATTRIBUTE_NORMAL, NULL);
    DWORD done = 0;
    const int ok = f != INVALID_HANDLE_VALUE && WriteFile(f, line, n, &done, NULL) && (int)done == n;
    const DWORD error = GetLastError();
    if (f != INVALID_HANDLE_VALUE) CloseHandle(f);
    return ok ? 1 : tell(say, 0, L"The game cannot be told: %s", reason(error));
}

int setup_start_game(const wchar_t *folder, Say *say)
{
    if (setup_is_steam_install(folder)) { // the way a desktop shortcut of Steam does it; Steam checks as always that the player owns the game
        const INT_PTR r = (INT_PTR)ShellExecuteW(NULL, L"open", L"steam://rungameid/" APP, NULL, NULL, SW_SHOWNORMAL);
        return r > 32 ? 1 : tell(say, 0, L"Steam did not take the order to start the game. Start Steam yourself and try again.");
    }
    // A copy outside of Steam's library: started directly. Steam still has to run and to say that the player owns the game.
    wchar_t exe[PATH_ROOM], line[PATH_ROOM + 2];
    STARTUPINFOW s = {.cb = sizeof(s)};
    PROCESS_INFORMATION p;
    if (!join(exe, folder, GAME_EXE_NAME)) return 0;
    swprintf_s(line, ARRAYSIZE(line), L"\"%s\"", exe);
    SetEnvironmentVariableW(L"SteamAppId", APP);
    SetEnvironmentVariableW(L"SteamGameId", APP);
    if (!CreateProcessW(exe, line, NULL, NULL, FALSE, 0, NULL, folder, &s, &p)) return tell(say, 0, L"The game cannot be started: %s", reason(GetLastError()));
    CloseHandle(p.hThread);
    CloseHandle(p.hProcess);
    return 1;
}

Start setup_start(const wchar_t *folder, int runs, ULONGLONG waited, ULONGLONG ran)
{
    enum { TAKES = 30000, SILENT = 90000 }; // the mod is taken within a second or two after the program is there
    if (runs == 2) return START_MULTIPLAYER;
    if (!setup_is_armed(folder)) return runs ? START_PLAYS : setup_dll_gone(folder) ? START_TAKEN : waited > START_LIMIT ? START_NEVER : START_WAIT;
    if (!runs) return waited > START_LIMIT ? START_NEVER : START_WAIT;
    if (ran > TAKES && !setup_check_game(folder, NULL)) return START_UPDATED;
    return ran > SILENT ? START_SILENT : START_WAIT;
}

void setup_status(const wchar_t *folder, const char *key, char *out, size_t room)
{
    wchar_t path[PATH_ROOM];
    char is[64], value[600];
    out[0] = 0;
    char *text = join(path, folder, L"cw3coop\\status.json") ? read_file(path, NULL) : NULL;
    for (const char *p = text; (p = next_pair(p, is, sizeof(is), value, sizeof(value))) != NULL;)
        if (!strcmp(is, key)) { strncpy_s(out, room, value, _TRUNCATE); break; }
    free(text);
}

// The game writes the player's settings into this file whenever he changes one: seta r_displayMode "fullscreen". It is his: only read, and
// only as much as is ever in it (7 KB) many times over. The last such line counts, as for the game.
int setup_is_fullscreen(const wchar_t *folder)
{
    enum { MOST = 256 << 10 };
    wchar_t path[PATH_ROOM];
    DWORD got = 0;
    int full = 0;
    if (!join(path, folder, L"players2\\config.cfg")) return 0;
    const HANDLE f = CreateFileW(path, GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE, NULL, OPEN_EXISTING, 0, NULL);
    if (f == INVALID_HANDLE_VALUE) return 0;
    char *text = malloc(MOST + 1), *rest = NULL;
    if (text && !ReadFile(f, text, MOST, &got, NULL)) got = 0;
    CloseHandle(f);
    if (!text) return 0;
    for (DWORD i = 0; i < got; i++) if (!text[i]) text[i] = '\n'; // whatever a broken file has in it
    text[got] = 0;
    for (const char *line = strtok_s(text, "\r\n", &rest); line; line = strtok_s(NULL, "\r\n", &rest)) {
        char name[32], value[32];
        if (sscanf_s(line, " seta %31s \"%31[^\"]\"", name, (unsigned)sizeof(name), value, (unsigned)sizeof(value)) == 2 && !_stricmp(name, "r_displayMode"))
            full = !_stricmp(value, "fullscreen");
    }
    free(text);
    return full;
}

void setup_remember(const wchar_t *file, const wchar_t *key, const wchar_t *value)
{
    DWORD done;
    const HANDLE f = CreateFileW(file, GENERIC_WRITE, 0, NULL, CREATE_NEW, FILE_ATTRIBUTE_NORMAL, NULL);
    if (f != INVALID_HANDLE_VALUE) { // Windows keeps every letter only in a file that begins like this
        WriteFile(f, "\xFF\xFE", 2, &done, NULL);
        CloseHandle(f);
    }
    WritePrivateProfileStringW(L"launcher", key, value, file);
}
