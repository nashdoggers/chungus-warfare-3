// A player's input arrives on both PCs to the last bit.
//
// The joiner's commands are run from two lists: on the host from the one he received, on the joiner from the one he sent himself.
// Both are filled from packets, and each packet holds the last commands again, each as the change since the one before (248A00).
// For the five numbers that say where the gun points, the game rounds that change (248900: 1/127 of a degree) and forgets the
// error. So the same command unpacks to other angles, depending on where in its packet it stood. After one lost packet the host
// has it from another packet than the joiner, the shot goes elsewhere, and from then on the two games are different ones.
// Here each of these numbers is sent whole. The game can read that already (2483E0, the last of its four ways).
//
// And six bytes of a command are never sent: the reader (2484A0) leaves there what was in memory before. Here they become 0.
#include "mod.h"

static void (*write_bits)(void *msg, int value, int bits);
static void (*write_long)(void *msg, int32_t value);
static void (*read_command)(void *msg, const void *before, uint8_t *command);
static void (*write_number)(void *msg, float before, float number); // the game's own, not used any more

enum { NEVER_SENT_1 = 0x22, NEVER_SENT_2 = 0x3B, GUN = 0x24, GUN_NUMBERS = 5 };

static void my_write_number(void *msg, float before, float number)
{
    int32_t bits;
    if (number != number) number = 0; // not a number: the reader could take it for the end of the message
    if (before == number) { write_bits(msg, 0, 2); return; } // the reader has exactly this one, because nothing is rounded
    memcpy(&bits, &number, 4);
    write_bits(msg, 3, 2);
    write_long(msg, bits);
}

static void my_read_command(void *msg, const void *before, uint8_t *command)
{
    read_command(msg, before, command);
    memset(command + NEVER_SENT_1, 0, 2);
    memset(command + NEVER_SENT_2, 0, 3);
    for (int i = 0; i < GUN_NUMBERS; i++) { // 0 and -0 are "no change" for the game, so which one arrives is chance
        float *number = (float *)(command + GUN) + i;
        if (*number == 0) *number = 0;
    }
}

static void install(void)
{
    if (_stricmp(cfg_str("role", "off"), "off") == 0) return;
    *(void **)&write_bits = game_at("MSG_WriteBits", 0x2480B0, "48 89 5C 24 08 48 89 74 24 10 48 89 7C 24 18 4C 63 51 14");
    *(void **)&write_long = game_at("MSG_WriteLong", 0x248320, "48 63 41 14 44 8D 48 04 44 3B 49 10");
    void *writer = game_at("the writer of a gun angle", 0x248900, "40 53 48 83 EC 40 F3 0F 10 05 C2 34 1B 00 48 8B D9");
    void *reader = game_at("the reader of a command", 0x2484A0, "48 89 5C 24 10 48 89 74 24 18 57 48 83 EC 20 48 8B D9 49 8B F8");
    HookResult r = HOOK_E_ADDRESS;
    int on = 0;
    if (write_bits && write_long && writer && reader) {
        r = hook_install("the writer of a gun angle", writer, (void *)my_write_number, (void **)&write_number);
        on = r == HOOK_OK;
        if (on) r = hook_install("the reader of a command", reader, (void *)my_read_command, (void **)&read_command);
    }
    if (r != HOOK_OK) log_printf("input: %s; shots may go elsewhere on the other PC", hook_result_text(r));
    status_set("input", r == HOOK_OK ? "sent whole" : on ? "only partly on" : "off");
}

const cw3_module mod_input = {"input", install, NULL, NULL};
