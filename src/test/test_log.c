// Tests src/log.c: nothing gets lost or out of order, also when lines come faster than the disk takes them.
#include <windows.h>
#include <share.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "../log.c"

#define THREADS 6
#define LINES 6000 // about 3 MB in all, far more than the room for waiting lines

static DWORD WINAPI many(LPVOID number)
{
    for (int i = 0; i < LINES; i++) log_printf("thread %d line %d %s", (int)(INT_PTR)number, i, "some more text to make it as long as a usual line of ours is");
    return 0;
}

static char *whole_file(size_t *size)
{
    wchar_t path[MAX_PATH * 2];
    FILE *f = NULL;
    if (!mod_path(path, ARRAYSIZE(path), L"cw3coop.log") || (f = _wfsopen(path, L"rb", _SH_DENYNO)) == NULL) return NULL; // (fopen_s shares with nobody)
    fseek(f, 0, SEEK_END);
    *size = (size_t)ftell(f);
    rewind(f);
    char *text = calloc(1, *size + 1);
    if (text) *size = fread(text, 1, *size, f);
    fclose(f);
    return text;
}

int main(int argc, char **argv)
{
    int passed = 0, failed = 0;
    size_t size = 0;
#define CHECK(c) do { if (c) passed++; else { failed++; printf("  FAILED line %d: %s\n", __LINE__, #c); } } while (0)
    if (argc > 1 && !strcmp(argv[1], "--end")) { // the second start: ends right after its last line
        log_open();
        for (int i = 0; i < 500; i++) log_printf("end %d.", i);
        return 0;
    }
    wchar_t path[MAX_PATH * 2];
    log_printf("before log_open: goes nowhere");
    if (mod_path(path, ARRAYSIZE(path), L"cw3coop.log")) DeleteFileW(path);
    log_open();
    HANDLE thread[THREADS];
    for (int i = 0; i < THREADS; i++) thread[i] = CreateThread(NULL, 0, many, (LPVOID)(INT_PTR)i, 0, NULL);
    WaitForMultipleObjects(THREADS, thread, TRUE, 60000);
    log_printf("the last one, %s", "with words");
    log_flush();
    char *text = whole_file(&size), *at = text;
    int next[THREADS] = {0}, lines = 0, wrong = 0;
    for (char *end; at && (end = strstr(at, "\r\n")) != NULL; at = end + 2, lines++) {
        int t = -1, n = -1;
        const char *word = strstr(at, "] ");
        if (word && word < end && sscanf_s(word, "] thread %d line %d", &t, &n) == 2 && t >= 0 && t < THREADS) wrong += n != next[t]++;
    }
    CHECK(text && lines == THREADS * LINES + 1);
    CHECK(!wrong);
    for (int i = 0; i < THREADS; i++) CHECK(next[i] == LINES);
    CHECK(text && size > 40 && strstr(text + size - 40, "the last one, with words\r\n") != NULL);
    CHECK(text && !strstr(text, "goes nowhere"));
    free(text);

    log_printf("one line");
    Sleep(300);
    text = whole_file(&size);
    CHECK(text && strstr(text, "one line\r\n")); // without a flush, a moment later
    free(text);

    wchar_t me[MAX_PATH], command[MAX_PATH + 20];
    STARTUPINFOW si = {.cb = sizeof(si)};
    PROCESS_INFORMATION pi = {0};
    GetModuleFileNameW(NULL, me, MAX_PATH);
    swprintf_s(command, ARRAYSIZE(command), L"\"%s\" --end", me);
    const int started = CreateProcessW(me, command, NULL, NULL, FALSE, CREATE_NO_WINDOW, NULL, NULL, &si, &pi);
    if (started) WaitForSingleObject(pi.hProcess, 20000);
    text = whole_file(&size);
    CHECK(started && text && strstr(text, "end 0.") && strstr(text, "end 499."));
    free(text);
    printf("log: %d checks passed, %d failed\n", passed, failed);
    return failed != 0;
}
