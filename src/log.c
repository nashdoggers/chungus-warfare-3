// The set-aside of a big log and the line format follow mw2_enhanced's log.c (MIT, see THIRD-PARTY.md).
#include "log.h"

#include <windows.h>
#include <stdarg.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define LOG_MAX_BYTES (5u * 1024 * 1024)

static HANDLE log_file = INVALID_HANDLE_VALUE;

// Lines wait here for a thread that writes them. On a busy hard disk one write took over 2 s, and when that happens on the
// game's main thread both players stand still.
static char waiting[256 * 1024];
static size_t waiting_size;
static SRWLOCK waiting_lock = SRWLOCK_INIT, writing_lock = SRWLOCK_INIT; // writing first when both are held
static CONDITION_VARIABLE lines_come = CONDITION_VARIABLE_INIT;
static HANDLE writer_thread;

// Never waits for good: the owner of a lock may be gone when the process crashes or ends.
static int take(SRWLOCK *lock, int ms)
{
    for (; !TryAcquireSRWLockExclusive(lock); ms -= 5) {
        if (ms <= 0) return 0;
        Sleep(5);
    }
    return 1;
}

static void write_waiting(void) // under writing_lock, so that the lines stay in order
{
    static char now[sizeof(waiting)];
    DWORD written;
    if (!take(&waiting_lock, 500)) return;
    const size_t n = waiting_size;
    memcpy(now, waiting, n);
    waiting_size = 0;
    ReleaseSRWLockExclusive(&waiting_lock);
    if (n) WriteFile(log_file, now, (DWORD)n, &written, NULL);
}

static DWORD WINAPI writer(LPVOID unused)
{
    (void)unused;
    for (;;) {
        AcquireSRWLockExclusive(&waiting_lock);
        while (!waiting_size) SleepConditionVariableSRW(&lines_come, &waiting_lock, INFINITE, 0);
        ReleaseSRWLockExclusive(&waiting_lock);
        AcquireSRWLockExclusive(&writing_lock);
        write_waiting();
        ReleaseSRWLockExclusive(&writing_lock);
    }
}

static void write_all(int ms)
{
    if (!take(&writing_lock, ms)) return;
    write_waiting();
    ReleaseSRWLockExclusive(&writing_lock);
}

static void write_rest(void) { write_all(1000); }

int mod_path(wchar_t *out, size_t count, const wchar_t *name)
{
    wchar_t dir[MAX_PATH * 2];
    DWORD n = GetModuleFileNameW(NULL, dir, ARRAYSIZE(dir));
    if (!n || n >= ARRAYSIZE(dir)) return 0;
    while (n && dir[n - 1] != L'\\') n--;
    dir[n] = 0;
    return _snwprintf_s(out, count, _TRUNCATE, L"%scw3coop%s%s", dir, *name ? L"\\" : L"", name) > 0;
}

void log_open(void)
{
    wchar_t dir[MAX_PATH * 2], path[MAX_PATH * 2], old[MAX_PATH * 2];
    if (log_file != INVALID_HANDLE_VALUE || !mod_path(dir, ARRAYSIZE(dir), L"") || !mod_path(path, ARRAYSIZE(path), L"cw3coop.log") ||
        !mod_path(old, ARRAYSIZE(old), L"cw3coop.log.old"))
        return;
    CreateDirectoryW(dir, NULL);
    WIN32_FILE_ATTRIBUTE_DATA info;
    if (GetFileAttributesExW(path, GetFileExInfoStandard, &info) && (info.nFileSizeHigh || info.nFileSizeLow > LOG_MAX_BYTES))
        MoveFileExW(path, old, MOVEFILE_REPLACE_EXISTING);
    // FILE_APPEND_DATA without FILE_WRITE_DATA: every write goes to the end as one piece, whichever thread or process it is from
    log_file = CreateFileW(path, FILE_APPEND_DATA | SYNCHRONIZE, FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE, NULL, OPEN_ALWAYS,
                           FILE_ATTRIBUTE_NORMAL, NULL);
    if (log_file != INVALID_HANDLE_VALUE) atexit(write_rest);
}

void log_printf(const char *fmt, ...)
{
    if (log_file == INVALID_HANDLE_VALUE) return;
    char line[1600];
    SYSTEMTIME t;
    GetLocalTime(&t);
    int n = _snprintf_s(line, sizeof(line), _TRUNCATE, "%04d-%02d-%02d %02d:%02d:%02d.%03d [%5lu] ", t.wYear, t.wMonth, t.wDay, t.wHour,
                        t.wMinute, t.wSecond, t.wMilliseconds, GetCurrentThreadId());
    if (n < 0) return;
    va_list ap;
    va_start(ap, fmt);
    const int m = _vsnprintf_s(line + n, sizeof(line) - (size_t)n - 2, _TRUNCATE, fmt, ap);
    va_end(ap);
    n = m < 0 ? (int)strlen(line) : n + m;
    line[n++] = '\r';
    line[n++] = '\n';
    if (!writer_thread) { // not in log_open: that can run while the process ends
        static volatile LONG once;
        if (!InterlockedExchange(&once, 1)) writer_thread = CreateThread(NULL, 0, writer, NULL, 0, NULL);
    }
    for (int tries = 0; tries < 3; tries++) {
        if (!take(&waiting_lock, 500)) break;
        const int fits = waiting_size + (size_t)n <= sizeof(waiting);
        if (fits) memcpy(waiting + waiting_size, line, (size_t)n), waiting_size += (size_t)n;
        ReleaseSRWLockExclusive(&waiting_lock);
        if (fits) {
            WakeConditionVariable(&lines_come);
            return;
        }
        write_all(5000);
    }
    DWORD written; // rather out of order than lost
    WriteFile(log_file, line, (DWORD)n, &written, NULL);
}

void log_flush(void)
{
    if (log_file == INVALID_HANDLE_VALUE) return;
    write_all(5000);
    FlushFileBuffers(log_file);
}
