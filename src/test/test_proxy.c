// Runs next to our winmm.dll, once under the name other.exe and once as iw5sp.exe (a build the mod does not know).
// Every winmm function must work as usual, and the mod must stay off: no trace at all in other.exe, one log line in iw5sp.exe.
#include <windows.h>
#include <winternl.h>
#include <share.h>
#include <stdio.h>
#include <string.h>

#include "../winmm_names.h"

#ifndef STATUS_DLL_INIT_FAILED
#define STATUS_DLL_INIT_FAILED 0xC0000142L
#endif

static int failed;
#define CHECK(c) do { if (!(c)) { failed++; printf("  FAILED line %d: %s\n", __LINE__, #c); } } while (0)

static volatile LONG ticks;
static DWORD_PTR ticks_user;
static void CALLBACK on_tick(UINT id, UINT msg, DWORD_PTR user, DWORD_PTR a, DWORD_PTR b)
{
    (void)id; (void)msg; (void)a; (void)b;
    ticks_user = user;
    InterlockedIncrement(&ticks);
}

// A stand-in with the name of the multiplayer program (it is this test itself): it must not start, and our DLL must be out of its way.
static void test_multiplayer(const char *dir)
{
    char from[MAX_PATH], exe[MAX_PATH], dll[MAX_PATH], aside[MAX_PATH], folder[MAX_PATH];
    STARTUPINFOA s = {.cb = sizeof(s)};
    PROCESS_INFORMATION p;
    DWORD code = 0;
    sprintf_s(folder, sizeof(folder), "%smp", dir);
    CreateDirectoryA(folder, NULL);
    sprintf_s(aside, sizeof(aside), "%smp\\cw3coop", dir);
    CreateDirectoryA(aside, NULL);
    strcat_s(aside, sizeof(aside), "\\winmm.dll");
    sprintf_s(from, sizeof(from), "%sother.exe", dir), sprintf_s(exe, sizeof(exe), "%smp\\iw5mp.exe", dir);
    CHECK(CopyFileA(from, exe, FALSE));
    sprintf_s(from, sizeof(from), "%swinmm.dll", dir), sprintf_s(dll, sizeof(dll), "%smp\\winmm.dll", dir);
    CHECK(CopyFileA(from, dll, FALSE));
    SetErrorMode(SEM_FAILCRITICALERRORS | SEM_NOGPFAULTERRORBOX); // the stand-in inherits it: no message box
    if (!CreateProcessA(exe, NULL, NULL, NULL, FALSE, CREATE_NO_WINDOW, NULL, folder, &s, &p)) { CHECK(!"the stand-in starts"); return; }
    CHECK(WaitForSingleObject(p.hProcess, 20000) == WAIT_OBJECT_0 && GetExitCodeProcess(p.hProcess, &code) && code == (DWORD)STATUS_DLL_INIT_FAILED);
    TerminateProcess(p.hProcess, 1); // (only when it still runs)
    CloseHandle(p.hThread);
    CloseHandle(p.hProcess);
    CHECK(GetFileAttributesA(dll) == INVALID_FILE_ATTRIBUTES && GetFileAttributesA(aside) != INVALID_FILE_ATTRIBUTES);
}

int main(void)
{
    char dir[MAX_PATH], path[MAX_PATH];
    GetModuleFileNameA(NULL, dir, MAX_PATH);
    char *name = strrchr(dir, '\\') + 1;
    const int as_game = !_stricmp(name, "iw5sp.exe");
    printf("winmm stand-in, as %s\n", name);
    *name = 0;

    HMODULE ours = GetModuleHandleW(L"winmm.dll");
    GetModuleFileNameA(ours, path, MAX_PATH);
    CHECK(!_strnicmp(path, dir, strlen(dir))); // not the system's

    for (int i = 0; i < WINMM_EXPORT_COUNT; i++) {
        void *by_ordinal = (void *)GetProcAddress(ours, MAKEINTRESOURCEA(winmm_exports[i].ordinal));
        CHECK(by_ordinal && (!winmm_exports[i].name || (void *)GetProcAddress(ours, winmm_exports[i].name) == by_ordinal));
    }

    CHECK(timeBeginPeriod(1) == TIMERR_NOERROR);
    char system[MAX_PATH];
    GetSystemDirectoryA(system, MAX_PATH);
    strcat_s(system, sizeof(system), "\\winmm.dll");
    HMODULE real = GetModuleHandleA(system);
    CHECK(real && real != ours);
    DWORD(WINAPI *real_time)(void) = (DWORD(WINAPI *)(void))(void *)GetProcAddress(real, "timeGetTime");
    for (int i = 0; i < 3; i++) CHECK(real_time && timeGetTime() - real_time() + 50 < 100);
    CHECK(mmioStringToFOURCCA("RIFF", 0) == MAKEFOURCC('R', 'I', 'F', 'F'));
    TIMECAPS caps = {0};
    CHECK(timeGetDevCaps(&caps, sizeof(caps)) == TIMERR_NOERROR && caps.wPeriodMin == 1);
    char error[128] = "";
    CHECK(waveOutGetErrorTextA(MMSYSERR_NOMEM, error, sizeof(error)) == 0 && error[0]);
    const MMRESULT id = timeSetEvent(5, 1, on_tick, 0x1122334455667788, TIME_PERIODIC | TIME_KILL_SYNCHRONOUS); // five arguments: one on the stack
    Sleep(100);
    CHECK(id && timeKillEvent(id) == TIMERR_NOERROR && ticks > 2 && ticks_user == 0x1122334455667788);
    CHECK(timeEndPeriod(1) == TIMERR_NOERROR);

    char log[4096] = "";
    FILE *f;
    strcpy_s(path, sizeof(path), dir);
    strcat_s(path, sizeof(path), "cw3coop\\cw3coop.log");
    if ((f = _fsopen(path, "rb", _SH_DENYNO)) != NULL) { // (the log is open for writing)
        log[fread(log, 1, sizeof(log) - 1, f)] = 0;
        fclose(f);
    }
    strcpy_s(path, sizeof(path), dir);
    strcat_s(path, sizeof(path), "cw3coop");
    if (as_game) CHECK(strstr(log, "The mod stays off.") && !strstr(log, "ready"));
    else CHECK(GetFileAttributesA(path) == INVALID_FILE_ATTRIBUTES);
    if (!as_game) test_multiplayer(dir);
    puts(failed ? "  failed" : "  ok");
    return failed != 0;
}
