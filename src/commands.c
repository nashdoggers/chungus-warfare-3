// Polling, the restart when the file shrinks, and the line assembly follow mw2_enhanced's control.c (MIT, see THIRD-PARTY.md).
#include "commands.h"

#include <windows.h>

#include "log.h"

#define POLL_MS 200

static CommandSink volatile sink;
static wchar_t path[MAX_PATH * 2];
static LONGLONG start_at;

void commands_set_sink(CommandSink s) { sink = s; }

static void run(char *line, int n)
{
    while (n && (line[n - 1] == '\r' || line[n - 1] == ' ' || line[n - 1] == '\t')) n--;
    line[n] = 0;
    if (!n) return;
    CommandSink s = sink;
    log_printf(s ? "command: %s" : "command not run, the game's console is not connected yet: %s", line);
    if (s) s(line);
}

static HANDLE open_file(void)
{
    return CreateFileW(path, GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE, NULL, OPEN_EXISTING, 0, NULL);
}

static DWORD WINAPI watch(LPVOID unused)
{
    (void)unused;
    static char line[1024], buf[4096];
    LONGLONG at = start_at;
    int n = 0, too_long = 0;
    for (;; Sleep(POLL_MS)) {
        // Opened only when there is something new, so that a program which wants the file for itself gets it.
        WIN32_FILE_ATTRIBUTE_DATA info;
        LARGE_INTEGER size = {0}, pos;
        if (GetFileAttributesExW(path, GetFileExInfoStandard, &info)) {
            size.LowPart = info.nFileSizeLow;
            size.HighPart = (LONG)info.nFileSizeHigh;
        }
        if (size.QuadPart < at) { // gone, emptied, or replaced by a shorter one: read the next one from its start
            at = 0;
            n = too_long = 0;
        }
        if (size.QuadPart == at) continue;
        HANDLE f = open_file();
        if (f == INVALID_HANDLE_VALUE) continue; // being written: next time
        pos.QuadPart = at;
        DWORD got;
        SetFilePointerEx(f, pos, NULL, FILE_BEGIN);
        while (ReadFile(f, buf, sizeof(buf), &got, NULL) && got) {
            at += got;
            for (DWORD i = 0; i < got; i++) {
                if (buf[i] == '\n') {
                    if (too_long) log_printf("command skipped: longer than %d characters", (int)sizeof(line) - 1);
                    else run(line, n);
                    n = too_long = 0;
                } else if (n < (int)sizeof(line) - 1) {
                    line[n++] = buf[i];
                } else {
                    too_long = 1; // half a command is worse than none
                }
            }
        }
        CloseHandle(f);
    }
}

void commands_start(void)
{
    if (!mod_path(path, ARRAYSIZE(path), L"commands.txt")) return;
    HANDLE f = open_file();
    if (f != INVALID_HANDLE_VALUE) {
        LARGE_INTEGER size = {0};
        GetFileSizeEx(f, &size);
        start_at = size.QuadPart;
        CloseHandle(f);
    }
    HANDLE t = CreateThread(NULL, 0, watch, NULL, 0, NULL);
    if (t) CloseHandle(t);
    log_printf("commands: watching commands.txt%s", t ? "" : " failed, no thread");
}
