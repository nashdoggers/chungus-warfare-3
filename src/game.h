// The one build of iw5sp.exe this mod knows, and the addresses in it.
#pragma once
#include <stdint.h>

// Steam, 64-bit, app 42680 build 24615914
#define GAME_EXE_NAME L"iw5sp.exe"
#define GAME_TIMESTAMP 0x6A743A58u   // PE header
#define GAME_IMAGE_SIZE 0x44BE000u   // PE header, SizeOfImage
#define GAME_FILE_SIZE 5625400u
#define GAME_SHA256 "a97d2bbc7e495e4cf1a3b7e9a021e25b2c7b461d63f2b88d3cfe8782e8dc1023"

// The addresses the core itself uses; the parts of the mod check their own with game_at (mod.h).
// X(name, rva, first bytes, what it is)
//   first bytes  hex, "??" for any byte; compared with the running game before the address is used
//   For data, give an instruction that uses it, not the data itself: see game_data.
// Evidence for each: docs/re/COMMANDS-DVARS.md and docs/LOADER.md. Use it as:   type *f = (type *)GAME(name);  if (f) ...
#define GAME_ADDRESSES(X) \
    X(Cbuf_AddText, 0x22F680, "48 89 5C 24 08 57 48 83 EC 20 8B F9 48 8B DA B9 1F 00 00 00 E8", "void (int client, const char *text); locks critical section 0x1F") \
    X(Cbuf_buffers, 0x22F6CF, "48 8D 0D 02 1A CC 01 49 C1 E2 04", "in Cbuf_AddText: lea rcx,[buffers]; use with GAME_DATA") \
    X(Cmd_AddCommand, 0x22FB70, "48 89 5C 24 08 4C 8B 15 ?? ?? ?? ?? 48 8B DA 4C 8B D9", "void (const char *name, void (*fn)(void), void *node); node is 0x18 bytes and stays alive") \
    X(cmd_args, 0x23C3A7, "48 8D 15 72 EB CA 01 3B 4C 82 44 7D 0D 48 8B 44 C2 68", "in Cmd_Argv: lea rdx,[cmd_args]; use with GAME_DATA") \
    X(Dvar_FindVar, 0x2C3890, "48 89 5C 24 18 57 48 83 EC 20 48 89 6C 24 30 48 8B F9", "dvar *(const char *name)") \
    X(Dvar_RegisterInt, 0x2C46D0, "48 83 EC 58 48 8B 84 24 88 00 00 00 89 54 24 40 B2 05", "dvar *(name, int def, int min, int max, unsigned flags, description)") \
    X(Dvar_SetFromStringByName, 0x2C5900, "48 89 5C 24 08 57 48 83 EC 50 48 8B DA 48 8B F9 E8 ?? ?? ?? ??", "void (name, text); value from code; a new name becomes a text setting with flag 0x100") \
    X(Com_Error, 0x23C700, "48 89 54 24 10 4C 89 44 24 18 4C 89 4C 24 20 53 48 83 EC 40", "void (int code, const char *fmt, ...); 1 = drop, does not come back") \
    X(Com_Init_step, 0x24A010, "48 83 EC 28 45 33 C9 45 33 C0 33 C9 41 8D 51 01 FF 15", "void (void); makes an event; called once in Com_Init, after the console and before the Steam check") \
    X(Com_Frame_Try, 0x23CF20, "48 89 5C 24 08 48 89 6C 24 10 48 89 74 24 18 57 48 81 EC 80 00 00 00", "void (void); one frame, main thread") \
    X(com_fullyInitialized, 0x23CF37, "8B 05 77 EF CB 01", "in Com_Frame_Try: mov eax,[com_fullyInitialized]; use with GAME_DATA") \
    X(Com_Quit, 0x23E490, "48 83 EC 28 E8 ?? ?? ?? ?? E8 ?? ?? ?? ?? E8 ?? ?? ?? ?? E8 ?? ?? ?? ?? E8 ?? ?? ?? ?? E8 ?? ?? ?? ?? 83 3D ?? ?? ?? ?? 00", "void (void); shuts the game down and ends it")

enum {
#define X(name, rva, bytes, note) GAME_##name,
    GAME_ADDRESSES(X)
#undef X
    GAME_ADDRESS_COUNT
};

// 1 when the running exe is the build above; `why` receives a short reason otherwise. The header is checked
// first, then the size and SHA-256 of the file. The file on disk is what is hashed, not the memory.
int game_check_build(char *why, size_t why_size);

// Checks every known address against the running game and logs the result. Call after game_check_build.
void game_init(void);

// The address in memory, or NULL when its bytes are not the expected ones.
void *game_address(int id);
#define GAME(name) game_address(GAME_##name)

// For data: the entry is an instruction that names the data ([rip + offset]), so checking its bytes proves the
// address. Returns what the instruction points at, or NULL.
void *game_data(int id);
#define GAME_DATA(name) game_data(GAME_##name)

// The same for any address: does the game have these bytes there? Our own hooks do not count as a difference.
int game_bytes_match(uint32_t rva, const char *bytes);
// What the instruction at rva points at ([rip + offset]), or NULL.
void *game_points_at(uint32_t rva);
