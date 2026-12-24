// The locks that wait for the online service (docs/re/ONLINE-GATES.md). With role = host or join the game stays
// offline for its whole run, and a session on the home network passes the places that would ask for that service.
// Steam's own checks (does it run, is the game owned) are not touched, and neither is anything about bans or cheats.
// With role = off nothing here is installed.
#include "mod.h"
#include "session.h"
#include <stdlib.h>
#include <string.h>

#define SLOTS 2
#define SLOT_SIZE 0x2670        // coop_slots: 2637CD, 2638CB
#define RECORD_SIZE 0x3E80      // svs_clients: 2638C4
#define SLOT_THIS_PC 2          // 26384B
#define STATS_READY 0x7F        // 263882
#define DVAR_VALUE 0x10         // 263831
#define ACCOUNT_INSTANCE 32     // a Steam ID: account number in the low 32 bits, then 20 bits "instance" (1 = desktop)

static const uint8_t *coop_active;       // 6446AC
static const uint8_t *coop_slots;        // 647A00
static const uint8_t *stats_ready;       // 252F469, one byte per player record
static uint8_t **specialops;             // 252B618, pointer to the setting
static const volatile int32_t *logon_step; // D705A0, 0 = never started, 8 = logged on
static const volatile int32_t *net_state;  // 4D14FC, the online address layer; 2 at the start, 3 and up = started

static int offline;                      // the log-on hook is in

// ---- 1. Never online

// DW_LogonFrame, AE070: the only way into the log-on (AE790 starts it, AE390 connects to both servers), called each frame.
static void logon_frame(int controller) { (void)controller; }

// dwNet_StartOrRestart, 229F40, one call per frame: would look up and ask the service's address servers.
static void net_start(uint8_t logged_on) { (void)logged_on; }

// ---- 2. What a session asks before and while it runs

// Live_CoOpSignInCheck, 2EB8F0. The game's own answer cannot be yes: we never log on.
static uint8_t sign_in_check(int controller, int *reason)
{
    (void)controller;
    if (reason) *reason = 0;
    log_printf("gates: sign-in check passed for a home-network session");
    return 1;
}

// Live_CoOpConnectionWatch, 1F3AB0: ends the session when the service is away for 30 s.
static void connection_watch(int controller) { (void)controller; }

// Steam_CreateOrUpdateLobby, 287BE0: only for invites. A lobby Steam refuses would end the party.
static void steam_lobby(int type, int members) { (void)type; (void)members; log_printf("gates: hosting without a Steam lobby"); }

// ---- 3. The stats wait

static void (*init_player_states)(void);

// SV_InitCoOpPlayerStates, 263790, at each level start. It copies this PC's own stats into its record and marks them ready
// only while specialops is on, and the host waits for that mark. The campaign needs specialops off, so it is on for this
// call alone: the level script starts later. The mark alone would leave zeros here and the real stats on the other PC.
static void player_states(void)
{
    uint8_t *value = *coop_active && *specialops ? *specialops + DVAR_VALUE : NULL;
    const uint8_t before = value ? *value : 0;
    if (value) *value = 1;
    init_player_states();
    if (!value) return;
    *value = before;
    for (int i = 0; i < SLOTS; i++) {
        if (*(const int32_t *)(coop_slots + i * SLOT_SIZE) != SLOT_THIS_PC) continue;
        const int ready = stats_ready[i * RECORD_SIZE] == STATS_READY;
        log_printf("gates: level start, own stats of player %d %s (specialops is %d)", i, ready ? "ready" : "NOT ready", before);
        status_set("stats_own", ready ? "ready" : "not ready");
    }
}

// ---- 4. Test only: another player ID for a second copy on the same Steam account

static void (*live_init)(void);
static uint64_t *live_xuids; // 2793358
static uint64_t other_id;    // small: added to the account's "instance"; else the ID itself

// Live_Init, 2EC450, stores the ID. It has to change there: 2EC3A0 and 2ECD30 ("is this me?") read the memory and do not
// ask the getter 2EC400. Steam and the ownership check keep using Steam's own value.
static void live_init_then_id(void)
{
    live_init();
    if (!*live_xuids) { log_printf("gates: no player ID to change"); return; }
    // Same account number, other instance: differs from the first copy and is nobody else's ID.
    *live_xuids = other_id <= 0xFF ? *live_xuids + (other_id << ACCOUNT_INSTANCE) : other_id;
    log_printf("gates: dev: this copy uses another player ID in co-op");
    status_set("player_id", "other");
}

// ---- Install

static int hook_whole(const char *name, uint32_t rva, const char *bytes, void *mine, void **original)
{
    void *at = game_at(name, rva, bytes);
    const HookResult r = at ? hook_install(name, at, mine, original) : HOOK_E_ADDRESS;
    if (r != HOOK_OK) log_printf("gates: %s is left as it was: %s", name, hook_result_text(r));
    return r == HOOK_OK;
}

static int hook_call(const char *name, uint32_t rva, const char *bytes, void *mine, void **original)
{
    void *at = game_at(name, rva, bytes);
    const HookResult r = at ? hook_call_site(name, at, mine, original) : HOOK_E_ADDRESS;
    if (r != HOOK_OK) log_printf("gates: %s is left as it was: %s", name, hook_result_text(r));
    return r == HOOK_OK;
}

static int block_logon(void)
{
    offline = hook_whole("DW_LogonFrame", 0xAE070, "40 53 48 83 EC 20 8B D9 E8 ?? ?? ?? ?? 85 C0 75 61", (void *)logon_frame, NULL);
    status_set("offline", offline ? "yes" : "NO, log-on not blocked");
    return offline;
}

// For our tests of role = off (dev = 1, stay_offline = 1): everything as without the mod, but no log-on either.
void gates_stay_offline(void)
{
    if (!block_logon()) return;
    hook_whole("dwNet_StartOrRestart", 0x229F40, "88 4C 24 08 55 41 54 48 8D AC 24 A8 FE FF FF", (void *)net_start, NULL);
}

static void install(void)
{
    const char *role = cfg_str("role", "off");
    const int host = _stricmp(role, "host") == 0, join = _stricmp(role, "join") == 0;
    if (!host && !join) { status_set("gates", "off"); return; }

    logon_step = game_data_at("dw_logonState", 0xAE369, "8B 0D ?? ?? ?? ?? 85 C9 74 0B 33 C0 83 F9 08");
    net_state = game_data_at("dwNet_state", 0x2EC944, "8B 05 ?? ?? ?? ?? 83 C0 FC A9 FD FF FF FF");
    coop_active = game_data_at("coop_isActive", 0x269E2D, "44 0F B6 0D ?? ?? ?? ?? 48 8D 15");
    stats_ready = game_data_at("coop_statsPieces", 0x269E35, "48 8D 15 ?? ?? ?? ?? 44 8B 15");
    coop_slots = game_data_at("coop_slots", 0x2637CD, "48 8D 2D ?? ?? ?? ?? 48 8D 35");
    specialops = game_data_at("specialops", 0x263820, "48 8B 05 ?? ?? ?? ?? C7 86 D0 E5 FF FF 04 00 00 00 80 78 10 00");

    // The two that keep the game offline come first. Without the first one the rest stays out: a game that may log on must not
    // also skip that service's checks.
    if (!block_logon()) { status_set("gates", "failed"); return; }
    int good = hook_whole("dwNet_StartOrRestart", 0x229F40, "88 4C 24 08 55 41 54 48 8D AC 24 A8 FE FF FF", (void *)net_start, NULL);

    good += hook_call("sign-in check (host)", 0x82B1F, "E8 CC 8D 26 00 84 C0 75 20", (void *)sign_in_check, NULL);
    good += hook_call("sign-in check (join)", 0x7FF13, "E8 D8 B9 26 00 84 C0 75 19", (void *)sign_in_check, NULL);
    good += hook_call("connection watch", 0x2EBE3A, "E8 71 7C F0 FF", (void *)connection_watch, NULL);
    good += hook_call("Steam lobby", 0x88472, "E8 69 F7 1F 00 48 8B 5C 24 40", (void *)steam_lobby, NULL);
    if (coop_active && stats_ready && coop_slots && specialops)
        good += hook_call("SV_InitCoOpPlayerStates", 0x26A8C7, "E8 C4 8E FF FF", (void *)player_states, (void **)&init_player_states);

    // The game takes nobody with the host's own ID, so two copies with one account need another one for the second. session.h says when:
    // with dev = 1, and then lan.c only knows partners on this PC.
    other_id = test_player_id();
    if (!other_id && strtoull(cfg_str("player_id", "0"), NULL, 0)) log_printf("gates: player_id is not used: it needs dev = 1, and a joiner also peer = 127.0.0.1");
    if (other_id) {
        live_xuids = game_data_at("live_xuids", 0x2EC403, "48 8D 0D ?? ?? ?? ?? 48 6B C0 68 48 8B 04 08 C3");
        if (live_xuids)
            hook_call("Live_Init", 0x23E1A6, "E8 A5 E2 0A 00", (void *)live_init_then_id, (void **)&live_init);
    }
    log_printf("gates: role %s, %d of 6 locks open, no log-on to the online service", role, good);
    status_set("gates", good == 6 ? "open" : "%d of 6 open", good);
}

// Every 5 s: is the game still offline, and has the other player's data arrived?
static void frame(void)
{
    static ULONGLONG next;
    static int partner = -1;
    const ULONGLONG now = GetTickCount64();
    if (!offline || now < next) return;
    next = now + 5000;
    if (logon_step && *logon_step != 0) {
        log_printf("gates: the log-on moved to step %ld although it is blocked", (long)*logon_step);
        status_set("offline", "NO, log-on step %ld", (long)*logon_step);
    } else if (logon_step) {
        status_set("offline", net_state && *net_state > 2 ? "yes, but the address layer started" : "yes");
    }
    if (!coop_active || !stats_ready || !coop_slots || !*coop_active) return;
    for (int i = 0; i < SLOTS; i++) {
        const int32_t state = *(const int32_t *)(coop_slots + i * SLOT_SIZE);
        if (state == 0 || state == SLOT_THIS_PC || stats_ready[i * RECORD_SIZE] == partner) continue;
        partner = stats_ready[i * RECORD_SIZE];
        status_set("stats_partner", partner == STATS_READY ? "ready" : "pieces 0x%02x of 0x7f", partner);
    }
}

const cw3_module mod_gates = { "gates", install, frame, NULL };
