// The idea of a jump table filled from the real winmm.dll follows mw2_enhanced's proxy.c (MIT, see THIRD-PARTY.md).
// Here each entry is looked up on its first call, so nothing is loaded while Windows holds the loader lock.
#include "proxy.h"

#include <windows.h>
#include <intrin.h>
#include <stdint.h>
#include <string.h>

#include "winmm_names.h"

extern void *volatile winmm_slots[WINMM_EXPORT_COUNT]; // winmm_stubs.asm

static HMODULE volatile real_winmm;

static UINT_PTR WINAPI not_there(void) { return MMSYSERR_NOTSUPPORTED; }

static void *real_function(unsigned index)
{
    HMODULE real = real_winmm;
    if (!real) {
        wchar_t path[MAX_PATH];
        const UINT n = GetSystemDirectoryW(path, MAX_PATH);
        if (n && n < MAX_PATH - 11 && !wcscpy_s(path + n, MAX_PATH - n, L"\\winmm.dll")) real = LoadLibraryW(path);
        real_winmm = real;
    }
    const char *name = winmm_exports[index].name;
    void *f = real ? (void *)GetProcAddress(real, name ? name : MAKEINTRESOURCEA(winmm_exports[index].ordinal)) : NULL;
    return f ? f : (void *)not_there;
}

// Called by winmm_lazy (winmm_stubs.asm) on the first call of an export.
void *winmm_resolve(unsigned index)
{
    const DWORD error = GetLastError();
    void *f = real_function(index);
    winmm_slots[index] = f;
    SetLastError(error);
    return f;
}

static const unsigned gated[3] = {WINMM_timeBeginPeriod, WINMM_timeEndPeriod, WINMM_timeGetTime};
static const uint8_t *text_start, *text_end;
static void (*on_game_code)(const void *);

static void seen(const void *caller)
{
    static volatile LONG once;
    if ((const uint8_t *)caller < text_start || (const uint8_t *)caller >= text_end || InterlockedExchange(&once, 1)) return;
    for (int i = 0; i < 3; i++) winmm_slots[gated[i]] = real_function(gated[i]); // from now on no detour
    on_game_code(caller);
}

typedef MMRESULT(WINAPI *period_t)(UINT);
typedef DWORD(WINAPI *time_t_)(void);

static MMRESULT WINAPI gate_begin(UINT ms)
{
    seen(_ReturnAddress());
    return ((period_t)real_function(WINMM_timeBeginPeriod))(ms);
}

static MMRESULT WINAPI gate_end(UINT ms)
{
    seen(_ReturnAddress());
    return ((period_t)real_function(WINMM_timeEndPeriod))(ms);
}

static DWORD WINAPI gate_time(void)
{
    seen(_ReturnAddress());
    return ((time_t_)real_function(WINMM_timeGetTime))();
}

void proxy_on_game_code(void (*callback)(const void *caller))
{
    const uint8_t *exe = (const uint8_t *)GetModuleHandleW(NULL);
    const IMAGE_NT_HEADERS64 *nt = (const IMAGE_NT_HEADERS64 *)(exe + ((const IMAGE_DOS_HEADER *)exe)->e_lfanew);
    const IMAGE_SECTION_HEADER *s = IMAGE_FIRST_SECTION(nt);
    for (int i = 0; i < nt->FileHeader.NumberOfSections; i++)
        if (!memcmp(s[i].Name, ".text", 6)) {
            text_start = exe + s[i].VirtualAddress;
            text_end = text_start + s[i].Misc.VirtualSize;
        }
    if (!text_start) return;
    on_game_code = callback;
    winmm_slots[WINMM_timeBeginPeriod] = (void *)gate_begin;
    winmm_slots[WINMM_timeEndPeriod] = (void *)gate_end;
    winmm_slots[WINMM_timeGetTime] = (void *)gate_time;
}
