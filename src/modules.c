// The parts of the mod, in install order. A part without a file is left out: build.cmd then defines CW3_NO_<NAME>.
#include "mod.h"
#include "session.h"

#define PARTS(X) X(gates) X(lan) X(launch) X(briefing) X(films) X(scripts) X(sight) X(bodies) X(sync) X(input) X(saves) X(parts) X(pilot)
#define X(name) extern const cw3_module mod_##name;
PARTS(X)
#undef X

const cw3_module *const cw3_modules[] = {
#ifndef CW3_NO_GATES
    &mod_gates,
#endif
#ifndef CW3_NO_LAN
    &mod_lan,
#endif
#ifndef CW3_NO_LAUNCH
    &mod_launch,
#endif
#ifndef CW3_NO_BRIEFING
    &mod_briefing,
#endif
#ifndef CW3_NO_FILMS
    &mod_films,
#endif
#ifndef CW3_NO_SCRIPTS
    &mod_scripts,
#endif
#ifndef CW3_NO_SIGHT
    &mod_sight,
#endif
#ifndef CW3_NO_BODIES
    &mod_bodies,
#endif
#ifndef CW3_NO_SYNC
    &mod_sync,
#endif
#ifndef CW3_NO_INPUT
    &mod_input,
#endif
#ifndef CW3_NO_SAVES
    &mod_saves,
#endif
#ifndef CW3_NO_PARTS
    &mod_parts,
#endif
#ifndef CW3_NO_PILOT
    &mod_pilot,
#endif
    NULL,
};

// Calls from one part to another (mod.h, sync.h). When the other part is missing or does not have the function yet, the linker
// takes these instead: nobody to send to, nobody who listens.
int none_lan_send_side(const void *data, int size) { (void)data, (void)size; return 0; }
void none_sync_on_side(const void *data, int size) { (void)data, (void)size; }
const char *none_scripts_fingerprint(void) { return ""; }
void none_lan_stay_out(void) {}
void none_parts_over(const char *map) { (void)map; }
void none_parts_begin(void) {}
const char *none_parts_again(const char *map) { (void)map; return ""; }
int none_launch_is_prologue(void) { return 0; }
void none_lan_end(const char *text) { if (text) log_printf("%s", text); }
void none_launch_failed(const char *why) { status_set("launch", "failed: %s", why); }
const char *none_scripts_problem(void) { return cfg_int("dev", 0) ? NULL : "the mod's part for scripts is missing"; }
void none_gates_stay_offline(void) { status_set("offline", "NO, the part gates is missing"); }
#pragma comment(linker, "/alternatename:gates_stay_offline=none_gates_stay_offline")
#pragma comment(linker, "/alternatename:lan_send_side=none_lan_send_side")
#pragma comment(linker, "/alternatename:scripts_fingerprint=none_scripts_fingerprint")
#pragma comment(linker, "/alternatename:lan_stay_out=none_lan_stay_out")
#pragma comment(linker, "/alternatename:parts_over=none_parts_over")
#pragma comment(linker, "/alternatename:parts_begin=none_parts_begin")
#pragma comment(linker, "/alternatename:parts_again=none_parts_again")
#pragma comment(linker, "/alternatename:launch_is_prologue=none_launch_is_prologue")
#pragma comment(linker, "/alternatename:lan_end=none_lan_end")
#pragma comment(linker, "/alternatename:launch_failed=none_launch_failed")
#pragma comment(linker, "/alternatename:scripts_problem=none_scripts_problem")
#pragma comment(linker, "/alternatename:sync_on_side=none_sync_on_side")
