// Inline hooks on 64-bit code.
#pragma once
#include <stddef.h>
#include <stdint.h>

typedef enum {
    HOOK_OK = 0,
    HOOK_E_ADDRESS,     // target or replacement is NULL, or target is not readable code
    HOOK_E_ALREADY,     // this target is hooked already
    HOOK_E_FULL,        // no room in the hook table
    HOOK_E_DECODE,      // bytes at the start that are not a known instruction
    HOOK_E_TOO_SHORT,   // the function ends before the jump would fit, and no padding follows
    HOOK_E_UNSUPPORTED, // an instruction at the start that cannot be moved safely
    HOOK_E_BRANCH_IN,   // the function jumps back into the bytes the jump would overwrite
    HOOK_E_RANGE,       // no free memory near enough
    HOOK_E_PROTECT,     // Windows refused to change the page protection
    HOOK_E_NOT_A_CALL,  // hook_call_site: no call or jump rel32 at that address
    HOOK_E_NOT_FOUND,   // hook_remove: nothing hooked there
} HookResult;

const char *hook_result_text(HookResult r);

// Makes the function at `target` jump to `replacement`. *original (may be NULL) receives a pointer that runs
// the unhooked function; it is written before the jump goes in. `name` is for the log and the crash report
// and must stay valid. Only the first 5 bytes of the target are changed. The instructions they belong to
// run from a trampoline near the target, with rip-relative operands, short branches and calls corrected.
// All other threads are stopped for the moment of the change.
HookResult hook_install(const char *name, void *target, void *replacement, void **original);

// Puts the target's own bytes back. The trampoline stays in memory: a thread may still be in it.
HookResult hook_remove(void *target);

// Redirects one `call rel32` (or `jmp rel32`) at `site`. *original receives where it went before.
HookResult hook_call_site(const char *name, void *site, void *replacement, void **original);

// Which hook the address belongs to when it lies in memory of this engine (for the crash report), else NULL.
const char *hook_owner(const void *address);

// The checks of hook_install without changing anything: *stolen receives how many bytes would move.
HookResult hook_check(const void *target, size_t *stolen);
