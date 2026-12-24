// The mod's log: <game folder>/cw3coop/cw3coop.log
#pragma once
#include <sal.h>
#include <wchar.h>

// Creates the cw3coop folder and opens the log. A log over 5 MB is set aside as cw3coop.log.old first.
void log_open(void);

// One line with date, time and thread number. A thread of its own writes it a moment later, so nobody waits for the disk.
// The crash handler and the end of the game write what is left; only a game that is shot from outside can lose its last lines.
// Safe from any thread.
void log_printf(_Printf_format_string_ const char *fmt, ...);

// Waits until the disk has everything (slow; for crashes and the end of start-up).
void log_flush(void);

// <game folder>\cw3coop\<name>. Returns 0 when it does not fit.
int mod_path(wchar_t *out, size_t count, const wchar_t *name);
