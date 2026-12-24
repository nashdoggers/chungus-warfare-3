// The choice of exceptions, the skipping of kernel32's own pointer probes and the raw stack scan follow
// mw2_enhanced's crash.c (MIT, see THIRD-PARTY.md). The report is written by a thread that waits from the start:
// the crashing thread may have no stack left, and may hold any lock.
#include "crash.h"

#include <windows.h>
#include <psapi.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>

#include "hook.h"
#include "log.h"

#define MAX_REPORTS 6 // an engine that catches its own faults must not fill the log

static HANDLE wake, done;
static volatile LONG reports, busy;
static struct {
    EXCEPTION_RECORD record;
    CONTEXT context;
    const uint64_t *stack_base;
    DWORD thread;
    int unhandled;
} crash;
static LPTOP_LEVEL_EXCEPTION_FILTER next_filter;

static const char *code_name(DWORD code)
{
    switch (code) {
    case EXCEPTION_ACCESS_VIOLATION: return "access violation";
    case EXCEPTION_IN_PAGE_ERROR: return "page could not be read from disk";
    case EXCEPTION_ILLEGAL_INSTRUCTION: return "illegal instruction";
    case EXCEPTION_PRIV_INSTRUCTION: return "privileged instruction";
    case EXCEPTION_INT_DIVIDE_BY_ZERO: return "division by zero";
    case EXCEPTION_STACK_OVERFLOW: return "stack overflow";
    default: return NULL;
    }
}

// "module+offset" of an address in a loaded program or DLL, "hook <name>" in our trampolines; 0 for anything else.
// GetMappedFileName asks the kernel and takes no loader lock.
static int place(uint64_t address, int code_only, char *out, size_t size)
{
    const char *hook = hook_owner((const void *)(uintptr_t)address);
    if (hook) return _snprintf_s(out, size, _TRUNCATE, "hook:%s", hook);
    MEMORY_BASIC_INFORMATION m;
    const DWORD exec = PAGE_EXECUTE | PAGE_EXECUTE_READ | PAGE_EXECUTE_READWRITE | PAGE_EXECUTE_WRITECOPY;
    if (address < 0x10000 || !VirtualQuery((const void *)(uintptr_t)address, &m, sizeof(m)) || m.State != MEM_COMMIT || m.Type != MEM_IMAGE ||
        (code_only && !(m.Protect & exec)))
        return 0;
    static char path[MAX_PATH]; // (only the report thread comes here)
    if (!K32GetMappedFileNameA(GetCurrentProcess(), m.AllocationBase, path, sizeof(path))) strcpy_s(path, sizeof(path), "?");
    const char *slash = strrchr(path, '\\');
    return _snprintf_s(out, size, _TRUNCATE, "%s+0x%llx", slash ? slash + 1 : path, address - (uint64_t)(uintptr_t)m.AllocationBase);
}

// A list of places for one log line. The same place several times in a row (a recursion) takes one entry, with a count.
typedef struct {
    char line[1200], last[MAX_PATH + 32];
    int entries, repeats;
} List;

static void add(List *l, const char *text)
{
    if (!strcmp(text, l->last)) {
        l->repeats++;
        return;
    }
    if (l->repeats) {
        char times[24];
        _snprintf_s(times, sizeof(times), _TRUNCATE, " (x%d)", l->repeats + 1);
        strncat_s(l->line, sizeof(l->line), times, _TRUNCATE);
    }
    strncat_s(l->line, sizeof(l->line), " ", _TRUNCATE);
    strncat_s(l->line, sizeof(l->line), text, _TRUNCATE);
    strcpy_s(l->last, sizeof(l->last), text);
    l->entries++;
    l->repeats = 0;
}

static void start_list(List *l, const char *title)
{
    memset(l, 0, sizeof(*l));
    strcpy_s(l->line, sizeof(l->line), title);
}

static void walk_stack(CONTEXT *c)
{
    static List list;
    char one[MAX_PATH + 32];
    start_list(&list, "CRASH: calls:");
    __try {
        for (int i = 0; i < 20000 && list.entries < 40 && c->Rip; i++) { // (a stack overflow can be thousands of frames deep)
            if (place(c->Rip, 0, one, sizeof(one)) <= 0) _snprintf_s(one, sizeof(one), _TRUNCATE, "0x%llx", c->Rip);
            add(&list, one);
            DWORD64 base = 0, frame = 0;
            void *data = NULL;
            RUNTIME_FUNCTION *f = RtlLookupFunctionEntry(c->Rip, &base, NULL);
            if (f) {
                RtlVirtualUnwind(UNW_FLAG_NHANDLER, base, c->Rip, f, c, &data, &frame, NULL);
            } else { // a function without a frame, or a jump to nowhere: the return address is on top
                c->Rip = *(const DWORD64 *)(uintptr_t)c->Rsp;
                c->Rsp += 8;
            }
        }
    } __except (EXCEPTION_EXECUTE_HANDLER) {
        add(&list, "(the stack is damaged from here)");
    }
    add(&list, "(end)");
    log_printf("%s", list.line);
}

// Every value on the stack that points behind a call instruction: rougher than the walk, but it survives a broken frame.
static void scan_stack(const uint64_t *sp, const uint64_t *base)
{
    static List list;
    char one[MAX_PATH + 32];
    start_list(&list, "CRASH: stack:");
    __try {
        for (int i = 0; i < 2048 && sp + i < base && list.entries < 28; i++) {
            if (place(sp[i], 1, one, sizeof(one)) <= 0) continue;
            const uint8_t *p = (const uint8_t *)(uintptr_t)sp[i];
            if (p[-5] == 0xe8 || p[-6] == 0xff || p[-2] == 0xff || p[-3] == 0xff || p[-4] == 0xff || p[-7] == 0xff)
                add(&list, one);
        }
    } __except (EXCEPTION_EXECUTE_HANDLER) {
        add(&list, "(unreadable from here)");
    }
    add(&list, "(end)");
    log_printf("%s", list.line);
}

static void report(void)
{
    static DWORD64 last_rip, last_rsp;
    const EXCEPTION_RECORD *e = &crash.record;
    CONTEXT *c = &crash.context;
    char where[MAX_PATH + 32], what[80] = "";
    if (place(c->Rip, 0, where, sizeof(where)) <= 0) _snprintf_s(where, sizeof(where), _TRUNCATE, "0x%llx (no module)", c->Rip);
    if ((e->ExceptionCode == EXCEPTION_ACCESS_VIOLATION || e->ExceptionCode == EXCEPTION_IN_PAGE_ERROR) && e->NumberParameters >= 2)
        _snprintf_s(what, sizeof(what), _TRUNCATE, " %s 0x%llx",
                    e->ExceptionInformation[0] == 1 ? "writing" : e->ExceptionInformation[0] == 8 ? "executing" : "reading",
                    (uint64_t)e->ExceptionInformation[1]);
    const char *name = code_name(e->ExceptionCode);
    log_printf("CRASH: %s 0x%08lx%s at %s, thread %lu (%s)", name ? name : "exception", e->ExceptionCode, what, where, crash.thread,
               crash.unhandled ? "nobody handled it: the game ends here" : "first look: the game may still handle it");
    if (crash.unhandled && c->Rip == last_rip && c->Rsp == last_rsp) { // written in full a moment ago, at the first look
        log_flush();
        return;
    }
    last_rip = c->Rip;
    last_rsp = c->Rsp;
    log_printf("CRASH: rax %016llx rbx %016llx rcx %016llx rdx %016llx rsi %016llx rdi %016llx rbp %016llx rsp %016llx", c->Rax, c->Rbx, c->Rcx,
               c->Rdx, c->Rsi, c->Rdi, c->Rbp, c->Rsp);
    log_printf("CRASH: r8 %016llx r9 %016llx r10 %016llx r11 %016llx r12 %016llx r13 %016llx r14 %016llx r15 %016llx rip %016llx flags %08lx", c->R8,
               c->R9, c->R10, c->R11, c->R12, c->R13, c->R14, c->R15, c->Rip, c->EFlags);
    const uint64_t *sp = (const uint64_t *)(uintptr_t)(c->Rsp & ~7ull);
    walk_stack(c);
    scan_stack(sp, crash.stack_base);
    log_flush();
}

static DWORD WINAPI reporter(LPVOID unused)
{
    (void)unused;
    for (;;) {
        WaitForSingleObject(wake, INFINITE);
        report();
        SetEvent(done);
    }
}

static void hand_over(const EXCEPTION_POINTERS *info, int unhandled)
{
    if (InterlockedCompareExchange(&busy, 1, 0)) return; // another thread's crash is being written, or the reporter itself failed
    crash.record = *info->ExceptionRecord;
    crash.context = *info->ContextRecord;
    crash.stack_base = (const uint64_t *)((const NT_TIB *)NtCurrentTeb())->StackBase;
    crash.thread = GetCurrentThreadId();
    crash.unhandled = unhandled;
    SetEvent(wake);
    if (WaitForSingleObject(done, 5000) == WAIT_OBJECT_0) InterlockedExchange(&busy, 0); // (no answer: never use it again)
}

static LONG CALLBACK on_exception(EXCEPTION_POINTERS *info)
{
    static HMODULE probes[2];
    if (!code_name(info->ExceptionRecord->ExceptionCode) || reports >= MAX_REPORTS) return EXCEPTION_CONTINUE_SEARCH;
    if (!probes[0]) {
        probes[1] = GetModuleHandleW(L"kernelbase.dll");
        probes[0] = GetModuleHandleW(L"kernel32.dll");
    }
    MEMORY_BASIC_INFORMATION m; // IsBadReadPtr and lstrcpy fault on purpose and catch it themselves
    if (VirtualQuery((const void *)(uintptr_t)info->ContextRecord->Rip, &m, sizeof(m)) && m.Type == MEM_IMAGE &&
        (m.AllocationBase == probes[0] || m.AllocationBase == probes[1]))
        return EXCEPTION_CONTINUE_SEARCH;
    if (InterlockedIncrement(&reports) <= MAX_REPORTS) hand_over(info, 0);
    return EXCEPTION_CONTINUE_SEARCH;
}

static LONG WINAPI on_unhandled(EXCEPTION_POINTERS *info)
{
    hand_over(info, 1);
    return next_filter ? next_filter(info) : EXCEPTION_CONTINUE_SEARCH;
}

void crash_install(void)
{
    wake = CreateEventW(NULL, FALSE, FALSE, NULL);
    done = CreateEventW(NULL, FALSE, FALSE, NULL);
    HANDLE t = wake && done ? CreateThread(NULL, 0, reporter, NULL, 0, NULL) : NULL;
    if (!t) {
        log_printf("crash: could not start, crashes will not be written to this log");
        return;
    }
    CloseHandle(t);
    AddVectoredExceptionHandler(1, on_exception);
    next_filter = SetUnhandledExceptionFilter(on_unhandled);
}
