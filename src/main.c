// Chungus Warfare 3 Co-op Mod: the loader. Windows loads this DLL with iw5sp.exe because it is called winmm.dll
// and lies next to it. See docs/LOADER.md.
#include <windows.h>
#include <stdio.h>
#include <string.h>

#include "commands.h"
#include "core.h"
#include "crash.h"
#include "game.h"
#include "log.h"
#include "mod.h"
#include "proxy.h"

static ULONGLONG attached_at;
static volatile LONG started;

static int host_is(const wchar_t *name)
{
    wchar_t path[MAX_PATH * 2];
    const DWORD n = GetModuleFileNameW(NULL, path, ARRAYSIZE(path));
    if (!n || n >= ARRAYSIZE(path)) return 0;
    const wchar_t *slash = wcsrchr(path, L'\\');
    return _wcsicmp(slash ? slash + 1 : path, name) == 0;
}

// Back into cw3coop, where the game does not look (Windows lets a loaded DLL be renamed).
static void step_aside(HINSTANCE self)
{
    wchar_t from[MAX_PATH * 2], to[MAX_PATH * 2];
    const DWORD n = GetModuleFileNameW(self, from, ARRAYSIZE(from));
    const wchar_t *slash = n && n < ARRAYSIZE(from) ? wcsrchr(from, L'\\') : NULL;
    if (slash && _snwprintf_s(to, ARRAYSIZE(to), _TRUNCATE, L"%.*s\\cw3coop\\winmm.dll", (int)(slash - from), from) > 0) MoveFileExW(from, to, MOVEFILE_REPLACE_EXISTING);
}

// Runs once on the game's main thread, inside its first timer call: its code is unpacked and its CRT is up, but it is
// still early in its start-up (before it looks for Steam or opens a window). core_start puts the hooks in.
static void game_code_runs(const void *caller)
{
    char why[160];
    InterlockedExchange(&started, 1);
    log_open();
    log_printf(CW3_DLL_MARK CW3_VERSION " (built " __DATE__ " " __TIME__ "), process %lu; the game's own code runs (0x%llx), %llu ms after this DLL was loaded", GetCurrentProcessId(),
               (ULONGLONG)((const char *)caller - (const char *)GetModuleHandleW(NULL)), GetTickCount64() - attached_at);
    if (!game_check_build(why, sizeof(why))) {
        log_printf("main: this iw5sp.exe is not the build the mod knows (%s). The mod stays off.", why);
        log_flush();
        return;
    }
    log_printf("main: known game build");
    crash_install();
    core_init();
    game_init();
    commands_set_sink(con_exec);
    core_start();
    commands_start();
    log_printf("main: ready");
    log_flush();
}

BOOL WINAPI DllMain(HINSTANCE self, DWORD reason, LPVOID process_ends)
{
    // (no DisableThreadLibraryCalls: the C runtime is linked in and wants to hear of threads)
    if (reason == DLL_PROCESS_ATTACH) {
        // Multiplayer is watched by VAC, and nothing of ours may be in it. The launcher keeps this DLL out of its way, but if it was
        // cut off halfway: this one start ends here, before any code of the program has run, and the next one is without us.
        if (host_is(L"iw5mp.exe")) { step_aside(self); return FALSE; }
        if (host_is(GAME_EXE_NAME)) { // in any other program: a plain winmm.dll, nothing else
            attached_at = GetTickCount64();
            proxy_on_game_code(game_code_runs);
        }
    } else if (reason == DLL_PROCESS_DETACH && process_ends && attached_at) {
        if (!started) log_open(); // the wrapper ended the process (Steam restarts the game this way), or it never called a timer
        log_printf(started ? "main: the game ends after %llu ms" : "main: the process ended after %llu ms, before the game's own code ran",
                   GetTickCount64() - attached_at);
        log_flush();
    }
    return TRUE;
}
