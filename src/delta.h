// Our changes to the game's own scripts. They are shipped as data (<name>.cw3patch, made by tools/release.js) and applied in
// memory to the script the player's own game has just loaded. So we ship nothing of the game, and the player needs no tools.
//
// The file, all numbers 32 bits, lowest byte first:
//   "CW3P", version 1
//   SHA-256 of the original (code, then unpacked text), SHA-256 of the result
//   code size before, after; text size before, after
//   the steps for the code, then those for the text. Each list: how many, then per step
//     keep (copy so many bytes of the original), skip (leave so many out), add (so many bytes follow here)
#pragma once
#include <stddef.h>
#include <stdint.h>

#define DELTA_ENDING ".cw3patch"

typedef struct { // a script as the game keeps it: the text part is a zlib stream
    const void *packed, *code;
    int packed_size, text_size, code_size;
} ScriptParts;

// Is this a whole patch file? Says how big the code gets, 0 when the file is no good. Trusts nothing in it.
int delta_code_size(const uint8_t *file, size_t size);

// original: what the game loaded, before the game has written into its code. out: ours, good until the program ends.
// The same question again gives the same answer from memory, so the game may have changed the original since.
// Returns NULL when all is well, else why not.
const char *delta_apply(const char *name, const uint8_t *file, size_t size, const ScriptParts *original, ScriptParts *out);

// Unpacks a zlib stream into exactly `room` bytes. 1 = all well.
int zlib_unpack(const uint8_t *in, size_t size, uint8_t *out, size_t room);
