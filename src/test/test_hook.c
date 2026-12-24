// Tests of the hook engine, the instruction decoder, the crash log and the command file.
//   test_hook                     all tests; exit code 0 when they pass
//   test_hook --lengths <file>    compares the decoder with a `dumpbin /disasm` listing, instruction by instruction
//   test_hook --survey <exe>      how many functions of an exe could be hooked (nothing of it is run or changed)
#include <windows.h>
#include <share.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "../commands.h"
#include "../crash.h"
#include "../hook.h"
#include "../log.h"
#include "../x64len.h"

static int failed, passed;
#define CHECK(c) do { if (c) passed++; else { failed++; printf("  FAILED line %d: %s\n", __LINE__, #c); } } while (0)

// ---- targets ------------------------------------------------------------------------------------

typedef int(__cdecl *fn_t)(int, int);
int t_rip(int, int), t_rip_imm(int, int), t_jcc(int, int), t_loop(int, int), t_jrcxz(int, int), t_jmp_short(int, int), t_call(int, int),
    t_call_ind(int, int), t_tail(int, int), t_import(int, int), t_tiny(int, int), t_too_short(int, int), t_after_short(int, int),
    t_branch_in(int, int), t_loop_entry(int, int), t_get_rip(int, int), t_call_rax(int, int), t_call_site(int, int);

int target_value = 40;
static void *seen_return;
static int throw_now;

__declspec(noinline) int called_by_target(int a, int b)
{
    void *stack[2] = {0};
    (void)b;
    seen_return = CaptureStackBackTrace(1, 1, stack, NULL) ? stack[0] : NULL; // needs unwind data for the caller
    if (throw_now) RaiseException(0xE0001234, 0, 0, NULL);
    return a * 3;
}
fn_t call_pointer = called_by_target;

static __declspec(noinline) double plain_c(double a, int b, const char *c, double d, int e, int f)
{
    char text[64];
    sprintf_s(text, sizeof(text), "%.1f %d %s", a, b, c);
    return strlen(text) + d + e * f;
}

static volatile LONG hits;
static void *original;
static int replacement(int a, int b)
{
    InterlockedIncrement(&hits);
    return ((fn_t)original)(a, b) + 1000;
}

static void check_target(const char *name, fn_t f, const uint8_t *first, size_t n_first, const int *args, size_t n_args)
{
    int before[4] = {0};
    uint8_t bytes[16];
    CHECK(memcmp((void *)f, first, n_first) == 0); // the encoding this test is about
    memcpy(bytes, (void *)f, sizeof(bytes));
    for (size_t i = 0; i < n_args; i++) before[i] = f(args[i], 5) & 0xffff;
    hits = 0;
    const HookResult r = hook_install(name, (void *)f, (void *)replacement, &original);
    if (r != HOOK_OK) printf("  %s: %s\n", name, hook_result_text(r));
    CHECK(r == HOOK_OK);
    if (r != HOOK_OK) return;
    CHECK(((const uint8_t *)f)[0] == 0xe9);
    CHECK(hook_install(name, (void *)f, (void *)replacement, NULL) == HOOK_E_ALREADY);
    for (size_t i = 0; i < n_args; i++) {
        CHECK((f(args[i], 5) & 0xffff) == ((before[i] + 1000) & 0xffff));
        CHECK((((fn_t)original)(args[i], 5) & 0xffff) == before[i]);
    }
    CHECK(hits == (LONG)n_args);
    CHECK(hook_owner(original) && !strcmp(hook_owner(original), name));
    MEMORY_BASIC_INFORMATION m;
    CHECK(VirtualQuery(original, &m, sizeof(m)) && m.Protect == PAGE_EXECUTE_READ);
    CHECK(VirtualQuery((void *)f, &m, sizeof(m)) && m.Protect == PAGE_EXECUTE_READ);
    CHECK(hook_remove((void *)f) == HOOK_OK);
    CHECK(memcmp(bytes, (void *)f, sizeof(bytes)) == 0);
    CHECK((f(args[0], 5) & 0xffff) == before[0]);
}

#define TARGET(f, ...) do { static const uint8_t b[] = {__VA_ARGS__}; check_target(#f, f, b, sizeof(b), args, 4); } while (0)

static int in_function(const void *p, fn_t f) { return (const uint8_t *)p > (const uint8_t *)f && (const uint8_t *)p < (const uint8_t *)f + 32; }

static void test_targets(void)
{
    static const int args[4] = {0x21, 1, 2, 9}; // (none is 0: the loop would take 2^64 rounds)
    static const int with_zero[4] = {0, 1, 2, 9};
    TARGET(t_rip, 0x8b, 0x05);
    TARGET(t_rip_imm, 0x83, 0x3d);
    TARGET(t_loop, 0x33, 0xc0, 0x03, 0xc1, 0xe2, 0xfc);
    TARGET(t_jmp_short, 0xeb, 0x03, 0xcc);
    TARGET(t_call, 0x48, 0x83, 0xec, 0x28, 0xe8);
    TARGET(t_call_ind, 0x48, 0x83, 0xec, 0x28, 0xff, 0x15);
    TARGET(t_tail, 0xe9);
    TARGET(t_import, 0xff, 0x25);
    TARGET(t_tiny, 0xb0, 0x09, 0xc3, 0xcc);
    static const uint8_t jcc[] = {0x85, 0xc9, 0x74}, jrcxz[] = {0xe3};
    check_target("t_jcc", t_jcc, jcc, sizeof(jcc), with_zero, 4);
    check_target("t_jrcxz", t_jrcxz, jrcxz, sizeof(jrcxz), with_zero, 4);

    // what must be refused, with nothing changed
    static const struct { fn_t f; HookResult want; } no[] = {
        {t_too_short, HOOK_E_TOO_SHORT}, {t_branch_in, HOOK_E_BRANCH_IN}, {t_loop_entry, HOOK_E_BRANCH_IN},
        {t_get_rip, HOOK_E_UNSUPPORTED}, {t_call_rax, HOOK_E_UNSUPPORTED}, {(fn_t)(void *)&target_value, HOOK_E_ADDRESS}, {NULL, HOOK_E_ADDRESS}};
    for (size_t i = 0; i < ARRAYSIZE(no); i++) {
        const HookResult r = hook_install("refused", (void *)no[i].f, (void *)replacement, NULL);
        if (r != no[i].want) printf("  refusal %zu: %s\n", i, hook_result_text(r));
        CHECK(r == no[i].want);
    }
    CHECK(t_too_short(0, 0) % 256 == 9 && t_after_short(0, 0) == 3);
    CHECK(hook_remove((void *)t_rip) == HOOK_E_NOT_FOUND);
}

static void test_call_in_prologue(void)
{
    // Moved calls must still return into the original function, so that stack walks and exceptions get through.
    static const struct { fn_t f; int add; } t[] = {{t_call, 1}, {t_call_ind, 2}};
    for (int i = 0; i < 2; i++) {
        CHECK(hook_install("prologue call", (void *)t[i].f, (void *)replacement, &original) == HOOK_OK);
        CHECK(t[i].f(5, 0) == 15 + t[i].add + 1000);
        CHECK(in_function(seen_return, t[i].f));
        volatile int caught = 0;
        throw_now = 1;
        __try {
            t[i].f(5, 0);
        } __except (GetExceptionCode() == 0xE0001234 ? EXCEPTION_EXECUTE_HANDLER : EXCEPTION_CONTINUE_SEARCH) {
            caught = 1;
        }
        throw_now = 0;
        CHECK(caught);
        CHECK(hook_remove((void *)t[i].f) == HOOK_OK);
    }
}

static void test_call_site(void)
{
    CHECK(hook_call_site("site", (void *)t_call, (void *)replacement, NULL) == HOOK_E_NOT_A_CALL);
    CHECK(hook_call_site("site", (void *)t_call_site, (void *)replacement, &original) == HOOK_OK);
    CHECK(t_call(5, 0) == 15 + 1000 + 1);
    CHECK(called_by_target(5, 0) == 15); // the function itself is untouched
    CHECK(hook_remove((void *)t_call_site) == HOOK_OK);
    CHECK(t_call(5, 0) == 16);
}

static double (*plain_original)(double, int, const char *, double, int, int);
static double plain_replacement(double a, int b, const char *c, double d, int e, int f) { return plain_original(a, b, c, d, e, f) + 0.5; }
static HANDLE(WINAPI *event_original)(LPSECURITY_ATTRIBUTES, BOOL, BOOL, LPCWSTR);
static HANDLE WINAPI event_replacement(LPSECURITY_ATTRIBUTES a, BOOL b, BOOL c, LPCWSTR d) { hits++; return event_original(a, b, c, d); }

static void test_compiled_code(void)
{
    double(*volatile call)(double, int, const char *, double, int, int) = plain_c;
    const double want = call(1.5, -3, "text", 0.25, 6, 7);
    CHECK(hook_install("plain_c", (void *)plain_c, (void *)plain_replacement, (void **)&plain_original) == HOOK_OK);
    CHECK(call(1.5, -3, "text", 0.25, 6, 7) == want + 0.5);
    CHECK(hook_remove((void *)plain_c) == HOOK_OK);

    void *system = (void *)GetProcAddress(GetModuleHandleW(L"kernelbase.dll"), "CreateEventW");
    hits = 0;
    CHECK(hook_install("CreateEventW", system, (void *)event_replacement, (void **)&event_original) == HOOK_OK);
    HANDLE e = CreateEventW(NULL, TRUE, TRUE, NULL);
    CHECK(hits == 1 && WaitForSingleObject(e, 0) == WAIT_OBJECT_0);
    CloseHandle(e);
    CHECK(hook_remove(system) == HOOK_OK);
}

// ---- hooking while other threads run the code ---------------------------------------------------

static volatile LONG stop, wrong;
static volatile LONG64 rounds;
static DWORD WINAPI hammer(LPVOID unused)
{
    (void)unused;
    while (!stop) {
        const int a = t_loop(9, 0), b = t_jcc(1, 0);
        if ((a != 45 && a != 1045) || (b != 101 && b != 1101)) InterlockedIncrement(&wrong);
        InterlockedIncrement64(&rounds);
    }
    return 0;
}

static void *loop_original, *jcc_original;
static int loop_replacement(int a, int b) { return ((fn_t)loop_original)(a, b) + 1000; }
static int jcc_replacement(int a, int b) { return ((fn_t)jcc_original)(a, b) + 1000; }

static void test_threads(void)
{
    HANDLE t[3];
    for (int i = 0; i < 3; i++) t[i] = CreateThread(NULL, 0, hammer, NULL, 0, NULL);
    int bad = 0;
    const ULONGLONG begin = GetTickCount64();
    for (int i = 0; i < 100; i++) {
        bad += hook_install("t_loop", (void *)t_loop, (void *)loop_replacement, &loop_original) != HOOK_OK;
        bad += hook_install("t_jcc", (void *)t_jcc, (void *)jcc_replacement, &jcc_original) != HOOK_OK;
        bad += hook_remove((void *)t_jcc) != HOOK_OK;
        bad += hook_remove((void *)t_loop) != HOOK_OK;
    }
    const ULONGLONG ms = GetTickCount64() - begin;
    stop = 1;
    WaitForMultipleObjects(3, t, TRUE, INFINITE);
    CHECK(!bad && !wrong && rounds > 1000);
    printf("  200 hooks put in and taken out in %llu ms, under %lld concurrent calls\n", ms, rounds);
}

// ---- decoder ------------------------------------------------------------------------------------

static void test_decoder(void)
{
    static const struct { const char *hex; int len, rip, rel; } t[] = {
        {"4883EC28", 4, 0, 0}, {"488B05C8E74A02", 7, 1, 0}, {"C6053AC34A0200", 7, 1, 0}, {"66C705112233440100", 9, 1, 0},
        {"48B88877665544332211", 10, 0, 0}, {"66B83412", 4, 0, 0}, {"B878563412", 5, 0, 0}, {"48C7C001000000", 7, 0, 0},
        {"F6C101", 3, 0, 0}, {"F6D9", 2, 0, 0}, {"F7C101000000", 6, 0, 0}, {"66F7C10100", 5, 0, 0}, {"F7D9", 2, 0, 0},
        {"0F8401000000", 6, 0, 4}, {"7405", 2, 0, 1}, {"E801000000", 5, 0, 4}, {"FF1531220F00", 6, 1, 0}, {"48FF2549150F00", 7, 1, 0},
        {"F20F104C2410", 6, 0, 0}, {"0F1F840000000000", 8, 0, 0}, {"660F1F440000", 6, 0, 0}, {"C5F877", 3, 0, 0}, {"C5FC1005AABBCCDD", 8, 1, 0},
        {"C4E37D1905AABBCCDD01", 10, 1, 0}, {"62F17C48100DAABBCCDD", 10, 1, 0}, {"660F3A0FC108", 6, 0, 0}, {"660F381C05AABBCCDD", 9, 1, 0},
        {"A1112233445566778899", 9, 0, 0}, {"67A111223344", 6, 0, 0}, {"C8200000", 4, 0, 0}, {"C20800", 3, 0, 0}, {"0F20C0", 3, 0, 0}, {"0F2205", 3, 0, 0},
        {"42FF24C5AABBCCDD", 8, 0, 0}, {"F0480FB10DAABBCCDD", 9, 1, 0}, {"64488B042530000000", 9, 0, 0}, {"CC", 1, 0, 0}, {"0F0B", 2, 0, 0},
        {"06", 0, 0, 0}, {"9A", 0, 0, 0}, {"0F04", 0, 0, 0}, {"48", 0, 0, 0}, {"E80100", 0, 0, 0}, {"66C5F877", 0, 0, 0}};
    for (size_t i = 0; i < ARRAYSIZE(t); i++) {
        uint8_t b[16];
        const size_t n = strlen(t[i].hex) / 2;
        for (size_t k = 0; k < n; k++) {
            unsigned v = 0;
            (void)sscanf_s(t[i].hex + k * 2, "%2x", &v);
            b[k] = (uint8_t)v;
        }
        X64Insn in;
        const int len = x64_decode(b, n, &in);
        if (len != t[i].len || (len && (in.rip_rel != t[i].rip || in.rel_size != t[i].rel))) {
            printf("  %s: length %d (want %d), rip %d, rel %d\n", t[i].hex, len, t[i].len, in.rip_rel, in.rel_size);
            failed++;
        } else {
            passed++;
        }
    }
}

// Lines look like "  0000000140001000: 48 83 EC 28        sub  rsp,28h"; long instructions continue on a line without an address.
static int compare_lengths(const char *file)
{
    FILE *f;
    if (fopen_s(&f, file, "r")) return 2;
    static char line[512];
    static uint8_t bytes[2][64];
    char text[2][96] = {"", ""};
    int n = 0, unknown = 0;
    long long total = 0, differ = 0, skipped = 0;
    for (int more = 1; more;) {
        more = fgets(line, sizeof(line), f) != NULL;
        const char *colon = more ? strchr(line, ':') : NULL;
        const int head = colon && colon - line == 18 && line[0] == ' ';
        const int tail = more && !head && n && !strncmp(line, "                    ", 20);
        if (!tail && n) { // the instruction is complete
            X64Insn in;
            bytes[0][n] = 0;
            const int len = x64_decode(bytes[0], (size_t)n, &in);
            if (unknown) skipped++;
            else if (len != n) {
                if (differ++ < 40) printf("  differs: we say %d, dumpbin %d: %s", len, n, text[0]);
            }
            total++;
            n = 0;
        }
        if (head || tail) {
            const char *p = head ? colon + 1 : line;
            while (*p == ' ') p++;
            for (unsigned v; n < 60 && isxdigit((unsigned char)p[0]) && isxdigit((unsigned char)p[1]) && (p[2] == ' ' || p[2] == '\n' || !p[2]); p += 3) {
                (void)sscanf_s(p, "%2x", &v);
                bytes[0][n++] = (uint8_t)v;
                if (p[2] != ' ') {
                    p += 2;
                    break;
                }
            }
            if (head) {
                while (*p == ' ') p++;
                unknown = (*p == '\n' || !*p) && n == 1; // a byte with no instruction next to it: data between the code
                strncpy_s(text[0], sizeof(text[0]), line, _TRUNCATE);
            }
        }
    }
    fclose(f);
    printf("%lld instructions compared, %lld differ, %lld unknown to dumpbin\n", total, differ, skipped);
    return differ != 0;
}

static int survey(const char *file)
{
    HMODULE m = LoadLibraryExA(file, NULL, LOAD_LIBRARY_AS_IMAGE_RESOURCE);
    if (!m) return 2;
    const uint8_t *base = (const uint8_t *)((uintptr_t)m & ~(uintptr_t)3);
    const IMAGE_NT_HEADERS64 *nt = (const IMAGE_NT_HEADERS64 *)(base + ((const IMAGE_DOS_HEADER *)base)->e_lfanew);
    const IMAGE_DATA_DIRECTORY *d = &nt->OptionalHeader.DataDirectory[IMAGE_DIRECTORY_ENTRY_EXCEPTION];
    const RUNTIME_FUNCTION *f = (const RUNTIME_FUNCTION *)(base + d->VirtualAddress);
    int count[16] = {0}, total = 0;
    for (size_t i = 0; i < d->Size / sizeof(*f) && f[i].BeginAddress; i++) {
        const uint8_t *unwind = base + (f[i].UnwindData & ~1u);
        if (unwind[0] >> 3 & UNW_FLAG_CHAININFO) continue; // a later piece of a function, not a start
        size_t stolen;
        const HookResult r = hook_check(base + f[i].BeginAddress, &stolen);
        count[r]++;
        total++;
        if (r != HOOK_OK && count[r] <= 5) printf("  rva 0x%lx: %s\n", f[i].BeginAddress, hook_result_text(r));
    }
    for (int r = 0; r < 12; r++)
        if (count[r]) printf("%6d of %d functions: %s\n", count[r], total, hook_result_text((HookResult)r));
    return 0;
}

// ---- crash log and command file -----------------------------------------------------------------

static __declspec(noinline) void crash_here(volatile int *where) { *where = 1; }
#pragma warning(push)
#pragma warning(disable : 4717) // recursive on all paths: that is the test
static __declspec(noinline) int no_end(volatile char *p)
{
    volatile char block[512];
    block[0] = p[0];
    return no_end(block) + block[0];
}
#pragma warning(pop)

static int child(const char *mode)
{
    log_open();
    crash_install();
    SetErrorMode(SEM_NOGPFAULTERRORBOX);
    if (!strcmp(mode, "--crash")) crash_here((volatile int *)(uintptr_t)0x1234);
    if (!strcmp(mode, "--overflow")) return no_end("x");
    if (!strcmp(mode, "--handled")) {
        __try {
            crash_here((volatile int *)(uintptr_t)0x5678);
        } __except (EXCEPTION_EXECUTE_HANDLER) {
            log_printf("handled and going on");
        }
    }
    return 0;
}

static char *read_log(void)
{
    static char text[65536];
    wchar_t path[MAX_PATH * 2];
    FILE *f;
    text[0] = 0;
    if (mod_path(path, ARRAYSIZE(path), L"cw3coop.log") && (f = _wfsopen(path, L"rb", _SH_DENYNO)) != NULL) {
        text[fread(text, 1, sizeof(text) - 1, f)] = 0;
        fclose(f);
    }
    return text;
}

static DWORD run_child(const char *mode)
{
    char exe[MAX_PATH], command[MAX_PATH + 32];
    wchar_t log[MAX_PATH * 2];
    STARTUPINFOA si = {sizeof(si)};
    PROCESS_INFORMATION pi;
    DWORD code = 0;
    if (mod_path(log, ARRAYSIZE(log), L"cw3coop.log")) DeleteFileW(log);
    GetModuleFileNameA(NULL, exe, sizeof(exe));
    sprintf_s(command, sizeof(command), "\"%s\" %s", exe, mode);
    if (!CreateProcessA(exe, command, NULL, NULL, FALSE, 0, NULL, NULL, &si, &pi)) return 0;
    WaitForSingleObject(pi.hProcess, 20000);
    GetExitCodeProcess(pi.hProcess, &code);
    CloseHandle(pi.hThread);
    CloseHandle(pi.hProcess);
    return code;
}

static void test_crash_log(void)
{
    CHECK(run_child("--crash") == EXCEPTION_ACCESS_VIOLATION);
    char *log = read_log();
    CHECK(strstr(log, "access violation 0xc0000005 writing 0x1234 at test_hook.exe+0x"));
    CHECK(strstr(log, "nobody handled it"));
    CHECK(strstr(log, "CRASH: rax ") && strstr(log, "rip "));
    const char *calls = strstr(log, "CRASH: calls: test_hook.exe+0x");
    CHECK(calls && strstr(calls, "ntdll.dll+0x")); // down to where the thread started
    CHECK(run_child("--overflow") == EXCEPTION_STACK_OVERFLOW);
    log = read_log();
    CHECK(strstr(log, "CRASH: stack overflow 0xc00000fd at test_hook.exe+0x"));
    calls = strstr(log, "CRASH: calls:");
    CHECK(calls && strstr(calls, " (x") && strstr(calls, "ntdll.dll+0x")); // the recursion counted, and what started it
    CHECK(run_child("--handled") == 0);
    log = read_log();
    CHECK(strstr(log, "writing 0x5678") && strstr(log, "handled and going on") && !strstr(log, "nobody handled it"));
}

static char got[256];
static void sink(const char *line) { strcat_s(got, sizeof(got), line); strcat_s(got, sizeof(got), "|"); }

static void append(const char *text)
{
    wchar_t path[MAX_PATH * 2];
    FILE *f;
    if (!mod_path(path, ARRAYSIZE(path), L"commands.txt") || (f = _wfsopen(path, L"ab", _SH_DENYNO)) == NULL) return;
    fputs(text, f);
    fclose(f);
    Sleep(500);
}

static void test_commands(void)
{
    wchar_t path[MAX_PATH * 2];
    log_open();
    if (!mod_path(path, ARRAYSIZE(path), L"commands.txt")) return;
    DeleteFileW(path);
    append("old line\n");
    commands_start();
    append("no console yet\n");
    commands_set_sink(sink);
    append("map one\r\nsecond ");
    append("half\n\n");
    CHECK(!strcmp(got, "map one|second half|"));
    DeleteFileW(path);
    append("new file\n");
    CHECK(!strcmp(got, "map one|second half|new file|"));
    CHECK(strstr(read_log(), "not connected yet: no console yet") && !strstr(read_log(), "old line"));
    DeleteFileW(path);
}

int main(int argc, char **argv)
{
    if (argc == 3 && !strcmp(argv[1], "--lengths")) return compare_lengths(argv[2]);
    if (argc == 3 && !strcmp(argv[1], "--survey")) return survey(argv[2]);
    if (argc == 2) return child(argv[1]);
    static const struct { const char *name; void (*run)(void); } tests[] = {
        {"decoder", test_decoder}, {"awkward function starts", test_targets}, {"calls in the prologue", test_call_in_prologue},
        {"call sites", test_call_site}, {"compiled and Windows code", test_compiled_code}, {"hooking under load", test_threads},
        {"crash log", test_crash_log}, {"command file", test_commands}};
    for (size_t i = 0; i < ARRAYSIZE(tests); i++) {
        printf("%s\n", tests[i].name);
        fflush(stdout);
        tests[i].run();
    }
    printf("%d checks passed, %d failed\n", passed, failed);
    return failed != 0;
}
