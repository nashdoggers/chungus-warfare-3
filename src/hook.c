// Inline hooks. One page per hook, within reach of the target, holds:
//   +0x00  relay:       jmp [slot 0]            -> the replacement
//   +0x10  trampoline:  the moved instructions, then jmp [slot n] -> the rest of the target
//   +0x200 slots:       64-bit addresses the code above jumps through
// The page is written once and then made read+execute; no page is ever writable and executable.
// The one-page-per-hook layout and the "store *original before patching" order follow mw2_enhanced's
// hook.c (MIT, see THIRD-PARTY.md); the instruction moving is ours.
#include "hook.h"

#include <windows.h>
#include <string.h>

#include "x64len.h"

#define PATCH_SIZE 5
#define PAGE_BYTES 0x1000
#define TRAMP_OFF 0x10
#define SLOTS_OFF 0x200
#define MAX_HOOKS 512
#define MAX_THREADS 1024
#define MAX_REACH 0x70000000ull // stay well inside +-2 GB, so data near the target is in reach as well

typedef struct {
    const char *name;
    uint8_t *target;
    uint8_t *page;
    uint8_t saved[PATCH_SIZE];
    int active;
} Hook;

typedef struct {
    X64Insn in;
    size_t old_off, new_off;
} Moved;

typedef struct {
    Moved insn[PATCH_SIZE];
    int count;
    size_t stolen; // bytes of the target that count as moved
    int falls_through;
} Plan;

static Hook hooks[MAX_HOOKS];
static int hook_count;
static SRWLOCK hook_lock = SRWLOCK_INIT;

const char *hook_result_text(HookResult r)
{
    static const char *const text[] = {
        "ok", "bad address", "already hooked", "hook table full", "unknown instruction at the start",
        "function too short", "an instruction at the start cannot be moved", "the function jumps back into its start",
        "no free memory near the target", "page protection refused", "no call at that address", "not hooked"};
    return (unsigned)r < sizeof(text) / sizeof(text[0]) ? text[r] : "?";
}

// How many bytes from p on can be read, up to `want`.
static size_t readable(const uint8_t *p, size_t want)
{
    size_t have = 0;
    while (have < want) {
        MEMORY_BASIC_INFORMATION m;
        if (!VirtualQuery(p + have, &m, sizeof(m)) || m.State != MEM_COMMIT || (m.Protect & (PAGE_NOACCESS | PAGE_GUARD)))
            break;
        have = (size_t)((const uint8_t *)m.BaseAddress + m.RegionSize - p);
    }
    return have < want ? have : want;
}

static int32_t read32(const uint8_t *p)
{
    int32_t v;
    memcpy(&v, p, 4);
    return v;
}

static const uint8_t *branch_target(const uint8_t *at, const X64Insn *in)
{
    const int64_t rel = in->rel_size == 1 ? (int8_t)at[in->imm_off] : read32(at + in->imm_off);
    return at + in->len + rel;
}

static int is_ff(const X64Insn *in, int reg) { return in->map == 0 && in->opcode == 0xff && ((in->modrm >> 3) & 7) == reg; }
static int is_call_rel(const X64Insn *in) { return in->map == 0 && in->opcode == 0xe8; }

// Nothing after it runs unless something else jumps there.
static int ends_flow(const X64Insn *in)
{
    if (in->map == 1) return in->opcode == 0x0b; // ud2
    if (in->map != 0) return 0;
    switch (in->opcode) {
    case 0xc2: case 0xc3: case 0xca: case 0xcb: case 0xcf: case 0xe9: case 0xeb: case 0xcc: return 1;
    case 0xff: return is_ff(in, 4) || is_ff(in, 5);
    default: return 0;
    }
}

static HookResult make_plan(const uint8_t *target, Plan *plan)
{
    memset(plan, 0, sizeof(*plan));
    const size_t avail = readable(target, PATCH_SIZE + 15);
    if (avail < PATCH_SIZE) return HOOK_E_ADDRESS;
    size_t off = 0;
    int ended = 0;
    while (off < PATCH_SIZE && !ended) {
        Moved *m = &plan->insn[plan->count];
        const uint8_t *at = target + off;
        if (!x64_decode(at, avail - off, &m->in)) return HOOK_E_DECODE;
        const X64Insn *in = &m->in;
        m->old_off = off;
        off += in->len;
        if (in->rip_rel && in->addr32) return HOOK_E_UNSUPPORTED;
        if (in->rel_size && in->opsize) return HOOK_E_UNSUPPORTED;
        if (in->map == 0 && in->opcode == 0xc7 && in->modrm == 0xf8) return HOOK_E_UNSUPPORTED; // xbegin
        if (is_ff(in, 3) || is_ff(in, 5)) return HOOK_E_UNSUPPORTED;                              // far call, far jump
        if (is_call_rel(in) && branch_target(at, in) == at + in->len) return HOOK_E_UNSUPPORTED;  // call to read rip
        if (is_ff(in, 2)) {
            // The return address must stay in the target (see emit), so the call has to end behind the patch.
            // One that reads its target from the stack would read the wrong place after the push.
            if (off < PATCH_SIZE || (in->has_sib && (in->sib & 7) == 4 && !(in->rex & 1)) || in->modrm == 0xd4)
                return HOOK_E_UNSUPPORTED;
        }
        ended = ends_flow(in) || is_call_rel(in) || is_ff(in, 2);
        plan->count++;
    }
    plan->falls_through = !ended;
    if (off < PATCH_SIZE) { // it ended early: only padding may be overwritten
        const uint8_t pad = target[off];
        if (pad != 0xcc && pad != 0x90) return HOOK_E_TOO_SHORT;
        for (size_t i = off; i < PATCH_SIZE; i++)
            if (target[i] != pad) return HOOK_E_TOO_SHORT;
        off = PATCH_SIZE;
    }
    plan->stolen = off;

    // A branch elsewhere in the function to bytes 1..4 would land inside the new jump, and one to byte 0 (a loop
    // that starts at the entry) would enter the replacement with registers in any state. A recursive call is fine.
    DWORD64 base = 0;
    const RUNTIME_FUNCTION *f = RtlLookupFunctionEntry((DWORD64)(uintptr_t)target, &base, NULL);
    if (f && base + f->BeginAddress == (DWORD64)(uintptr_t)target) {
        const size_t size = readable(target, f->EndAddress - f->BeginAddress);
        for (size_t at = plan->insn[plan->count - 1].old_off + plan->insn[plan->count - 1].in.len; at < size;) {
            X64Insn in;
            if (!x64_decode(target + at, size - at, &in)) break; // data between the code (a switch table)
            if (in.rel_size) {
                const uint8_t *to = branch_target(target + at, &in);
                if (to >= target + (is_call_rel(&in) ? 1 : 0) && to < target + PATCH_SIZE) return HOOK_E_BRANCH_IN;
            }
            at += in.len;
        }
    }
    return HOOK_OK;
}

HookResult hook_check(const void *target, size_t *stolen)
{
    Plan plan = {0};
    const HookResult r = target ? make_plan(target, &plan) : HOOK_E_ADDRESS;
    if (stolen) *stolen = r == HOOK_OK ? plan.stolen : 0;
    return r;
}

// ---- near memory --------------------------------------------------------------------------------

static uint8_t *region_next, *region_end; // the rest of the last 64 KB block; a hook takes one page of it

static int in_reach(const uint8_t *a, const uint8_t *b)
{
    const uint64_t d = a > b ? (uint64_t)(a - b) : (uint64_t)(b - a);
    return d < MAX_REACH;
}

// A fresh read-write page near `where`, or NULL.
static uint8_t *near_page(const uint8_t *where)
{
    if (!(region_next && region_next < region_end && in_reach(region_next, where))) {
        const uintptr_t center = (uintptr_t)where & ~(uintptr_t)0xffff;
        uint8_t *block = NULL;
        for (uint64_t d = 0x10000; d < MAX_REACH - 0x10000 && !block; d += 0x10000) {
            if (center > d + 0x10000) block = VirtualAlloc((void *)(center - d), 0x10000, MEM_RESERVE, PAGE_NOACCESS);
            if (!block) block = VirtualAlloc((void *)(center + d), 0x10000, MEM_RESERVE, PAGE_NOACCESS);
        }
        if (!block) return NULL;
        region_next = block;
        region_end = block + 0x10000;
    }
    uint8_t *page = VirtualAlloc(region_next, PAGE_BYTES, MEM_COMMIT, PAGE_READWRITE);
    if (page) region_next += PAGE_BYTES;
    return page;
}

// ---- writing the page ---------------------------------------------------------------------------

typedef struct {
    uint8_t *page;
    size_t code;  // offset of the next code byte
    int slots;
} Writer;

static void put(Writer *w, const void *bytes, size_t n)
{
    memcpy(w->page + w->code, bytes, n);
    w->code += n;
}

static void put8(Writer *w, uint8_t b) { put(w, &b, 1); }

// FF /4 (jmp) or FF /6 (push) on a new slot that holds `address`.
static void put_slot_op(Writer *w, uint8_t modrm, const void *address)
{
    const size_t slot = SLOTS_OFF + (size_t)w->slots++ * 8;
    const uint64_t v = (uint64_t)(uintptr_t)address;
    memcpy(w->page + slot, &v, 8);
    const int32_t disp = (int32_t)(slot - (w->code + 6));
    put8(w, 0xff);
    put8(w, modrm);
    put(w, &disp, 4);
}

static void put_jmp(Writer *w, const void *to) { put_slot_op(w, 0x25, to); }
static void put_push(Writer *w, const void *value) { put_slot_op(w, 0x35, value); }

static size_t moved_size(const X64Insn *in)
{
    if (is_call_rel(in)) return 12;                                    // push, jmp
    if (is_ff(in, 2)) return 6u + in->len;                             // push, jmp through the same operand
    if (!in->rel_size) return in->len;
    if (in->map == 0 && (in->opcode == 0xe9 || in->opcode == 0xeb)) return 6;
    if (in->map == 0 && in->opcode >= 0xe0 && in->opcode <= 0xe3) return 2u + (in->op_off) + 2 + 6; // loop, jrcxz
    return 8;                                                          // jcc
}

static HookResult emit(Writer *w, const uint8_t *target, const Plan *plan, const Moved *m)
{
    const X64Insn *in = &m->in;
    const uint8_t *at = target + m->old_off;
    if (is_call_rel(in) || is_ff(in, 2)) {
        // The call pushes its own return address into the target, where the bytes behind it are untouched.
        // A return address in the trampoline would have no unwind data: exceptions and stack walks stop there.
        put_push(w, at + in->len);
        if (is_call_rel(in)) {
            put_jmp(w, branch_target(at, in));
            return HOOK_OK;
        }
    } else if (in->rel_size) {
        const uint8_t *to = branch_target(at, in);
        for (int i = 0; i < plan->count; i++) // a branch to another moved instruction goes to its new place
            if (to == target + plan->insn[i].old_off) to = w->page + plan->insn[i].new_off;
        if (to > target && to < target + PATCH_SIZE) return HOOK_E_BRANCH_IN;
        if (in->map == 0 && in->opcode >= 0xe0 && in->opcode <= 0xe3) {
            put(w, at, in->op_off + 1u); // the same loop, to the jump two bytes on
            put8(w, 2);
            put8(w, 0xeb);
            put8(w, 6);
        } else if (in->map == 1 || (in->opcode & 0xf0) == 0x70) {
            put8(w, (uint8_t)(0x70 | ((in->opcode & 0x0f) ^ 1))); // the opposite condition skips the jump
            put8(w, 6);
        }
        put_jmp(w, to);
        return HOOK_OK;
    }
    const size_t here = w->code;
    put(w, at, in->len);
    if (is_ff(in, 2)) w->page[here + in->op_off + 1] = (uint8_t)((in->modrm & ~0x38) | 0x20); // call -> jmp
    if (in->rip_rel) {
        const int64_t disp = (int64_t)read32(at + in->disp_off) + (at - (w->page + here));
        if (disp > INT32_MAX || disp < INT32_MIN) return HOOK_E_RANGE;
        const int32_t d = (int32_t)disp;
        memcpy(w->page + here + in->disp_off, &d, 4);
    }
    return HOOK_OK;
}

static HookResult seal(uint8_t *page)
{
    DWORD old;
    if (!VirtualProtect(page, PAGE_BYTES, PAGE_EXECUTE_READ, &old)) return HOOK_E_PROTECT;
    FlushInstructionCache(GetCurrentProcess(), page, PAGE_BYTES);
    return HOOK_OK;
}

// ---- changing the target ------------------------------------------------------------------------

static HANDLE frozen[MAX_THREADS];

// Stops every other thread of the process. No heap use and no lock from here to thaw(): a stopped thread may hold it.
// NtGetNextThread walks the threads of this process only. The documented way (a Toolhelp snapshot) lists every thread
// of the PC, which took 60 to 90 ms per hook on a busy one. It also misses a thread that starts meanwhile.
static int freeze(void)
{
    typedef LONG(NTAPI * next_thread_t)(HANDLE process, HANDLE thread, ACCESS_MASK access, ULONG attributes, ULONG flags, HANDLE *next);
    static next_thread_t next_thread;
    if (!next_thread) next_thread = (next_thread_t)(void *)GetProcAddress(GetModuleHandleW(L"ntdll.dll"), "NtGetNextThread");
    const DWORD access = THREAD_SUSPEND_RESUME | THREAD_GET_CONTEXT | THREAD_SET_CONTEXT | THREAD_QUERY_LIMITED_INFORMATION;
    int n = 0;
    HANDLE at = NULL, next, skipped = NULL; // (a handle is needed until the step after it; those in `frozen` stay open anyway)
    while (next_thread && n < MAX_THREADS && next_thread(GetCurrentProcess(), at, access, 0, 0, &next) >= 0) {
        if (skipped) CloseHandle(skipped);
        skipped = NULL;
        at = next;
        if (GetThreadId(next) != GetCurrentThreadId() && SuspendThread(next) != (DWORD)-1) frozen[n++] = next;
        else skipped = next;
    }
    if (skipped) CloseHandle(skipped);
    return n;
}

static void thaw(int n)
{
    for (int i = 0; i < n; i++) {
        ResumeThread(frozen[i]);
        CloseHandle(frozen[i]);
    }
}

// Writes `size` bytes of code with the other threads stopped. A thread that stands on an instruction inside
// the changed bytes continues at the same instruction in the trampoline.
static HookResult write_code(uint8_t *at, const uint8_t *bytes, size_t size, const Plan *plan, const uint8_t *page)
{
    DWORD old, unused;
    if (!VirtualProtect(at, size, PAGE_EXECUTE_READWRITE, &old)) return HOOK_E_PROTECT;
    const int n = freeze();
    for (int i = 0; plan && i < n; i++) {
        CONTEXT c;
        c.ContextFlags = CONTEXT_CONTROL;
        if (!GetThreadContext(frozen[i], &c)) continue; // (this also waits until the thread has really stopped)
        for (int k = 1; k < plan->count; k++)
            if (plan->insn[k].old_off < PATCH_SIZE && c.Rip == (DWORD64)(uintptr_t)(at + plan->insn[k].old_off)) {
                c.Rip = (DWORD64)(uintptr_t)(page + plan->insn[k].new_off);
                SetThreadContext(frozen[i], &c);
                break;
            }
    }
    memcpy(at, bytes, size);
    FlushInstructionCache(GetCurrentProcess(), at, size);
    thaw(n);
    VirtualProtect(at, size, old, &unused);
    return HOOK_OK;
}

static Hook *find_hook(const uint8_t *target)
{
    for (int i = 0; i < hook_count; i++)
        if (hooks[i].active && hooks[i].target == target) return &hooks[i];
    return NULL;
}

static int executable(const void *p)
{
    MEMORY_BASIC_INFORMATION m;
    return VirtualQuery(p, &m, sizeof(m)) && m.State == MEM_COMMIT &&
           (m.Protect & (PAGE_EXECUTE | PAGE_EXECUTE_READ | PAGE_EXECUTE_READWRITE | PAGE_EXECUTE_WRITECOPY));
}

static HookResult install_locked(const char *name, uint8_t *target, void *replacement, void **original)
{
    if (!executable(target)) return HOOK_E_ADDRESS;
    if (find_hook(target)) return HOOK_E_ALREADY;
    if (hook_count == MAX_HOOKS) return HOOK_E_FULL;
    Plan plan = {0};
    HookResult r = make_plan(target, &plan);
    if (r != HOOK_OK) return r;

    Writer w = {near_page(target), 0, 0};
    if (!w.page) return HOOK_E_RANGE;
    put_jmp(&w, replacement);
    memset(w.page + w.code, 0xcc, SLOTS_OFF - w.code);
    w.code = TRAMP_OFF;
    size_t next = TRAMP_OFF;
    for (int i = 0; i < plan.count; i++) {
        plan.insn[i].new_off = next;
        next += moved_size(&plan.insn[i].in);
    }
    for (int i = 0; i < plan.count && r == HOOK_OK; i++) r = emit(&w, target, &plan, &plan.insn[i]);
    if (r == HOOK_OK && w.code != next) r = HOOK_E_UNSUPPORTED; // moved_size and emit disagree
    if (r == HOOK_OK && plan.falls_through) put_jmp(&w, target + plan.stolen);
    if (r == HOOK_OK) r = seal(w.page);
    if (r != HOOK_OK) return r;

    Hook *h = &hooks[hook_count];
    h->name = name;
    h->target = target;
    h->page = w.page;
    memcpy(h->saved, target, PATCH_SIZE);
    if (original) *original = w.page + TRAMP_OFF;
    uint8_t patch[PATCH_SIZE] = {0xe9};
    const int32_t rel = (int32_t)(w.page - (target + PATCH_SIZE));
    memcpy(patch + 1, &rel, 4);
    r = write_code(target, patch, PATCH_SIZE, &plan, w.page);
    if (r != HOOK_OK) return r;
    h->active = 1;
    hook_count++;
    return HOOK_OK;
}

HookResult hook_install(const char *name, void *target, void *replacement, void **original)
{
    if (!target || !replacement) return HOOK_E_ADDRESS;
    AcquireSRWLockExclusive(&hook_lock);
    const HookResult r = install_locked(name, target, replacement, original);
    ReleaseSRWLockExclusive(&hook_lock);
    return r;
}

HookResult hook_remove(void *target)
{
    AcquireSRWLockExclusive(&hook_lock);
    Hook *h = find_hook(target);
    HookResult r = HOOK_E_NOT_FOUND;
    if (h) {
        r = write_code(h->target, h->saved, PATCH_SIZE, NULL, NULL);
        if (r == HOOK_OK) h->active = 0;
    }
    ReleaseSRWLockExclusive(&hook_lock);
    return r;
}

HookResult hook_call_site(const char *name, void *site, void *replacement, void **original)
{
    uint8_t *at = site;
    if (!at || !replacement || !executable(at) || readable(at, PATCH_SIZE) < PATCH_SIZE) return HOOK_E_ADDRESS;
    if (at[0] != 0xe8 && at[0] != 0xe9) return HOOK_E_NOT_A_CALL;
    HookResult r = HOOK_E_FULL;
    AcquireSRWLockExclusive(&hook_lock);
    if (find_hook(at)) {
        r = HOOK_E_ALREADY;
    } else if (hook_count < MAX_HOOKS) {
        Writer w = {near_page(at), 0, 0};
        r = HOOK_E_RANGE;
        if (w.page) {
            put_jmp(&w, replacement);
            r = seal(w.page);
        }
        if (r == HOOK_OK) {
            Hook *h = &hooks[hook_count];
            h->name = name;
            h->target = at;
            h->page = w.page;
            memcpy(h->saved, at, PATCH_SIZE);
            if (original) *original = at + PATCH_SIZE + read32(at + 1);
            uint8_t patch[PATCH_SIZE] = {at[0]};
            const int32_t rel = (int32_t)(w.page - (at + PATCH_SIZE));
            memcpy(patch + 1, &rel, 4);
            r = write_code(at, patch, PATCH_SIZE, NULL, NULL);
            if (r == HOOK_OK) {
                h->active = 1;
                hook_count++;
            }
        }
    }
    ReleaseSRWLockExclusive(&hook_lock);
    return r;
}

const char *hook_owner(const void *address)
{
    const uint8_t *a = address;
    for (int i = 0; i < hook_count; i++)
        if (a >= hooks[i].page && a < hooks[i].page + PAGE_BYTES) return hooks[i].name;
    return NULL;
}
