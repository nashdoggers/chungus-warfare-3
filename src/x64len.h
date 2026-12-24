// Length and layout of one x64 instruction: what the hook engine needs to move code safely.
#pragma once
#include <stddef.h>
#include <stdint.h>

typedef struct {
    uint8_t len;       // whole instruction
    uint8_t map;       // 0: one-byte opcode, 1: 0F, 2: 0F 38, 3: 0F 3A (also for VEX/EVEX), 8..10: XOP
    uint8_t op_off;    // where the opcode byte is
    uint8_t opcode;
    uint8_t rex;       // 0 when there is none
    uint8_t opsize;    // a 66 prefix is present
    uint8_t addr32;    // a 67 prefix is present
    uint8_t has_modrm;
    uint8_t modrm;
    uint8_t sib;       // valid when has_sib
    uint8_t has_sib;
    uint8_t disp_off;  // 0 when there is no displacement
    uint8_t disp_size;
    uint8_t imm_off;   // 0 when there is no immediate; the displacement of a relative branch counts as one
    uint8_t imm_size;
    uint8_t rip_rel;   // the memory operand is [rip + disp32]
    uint8_t rel_size;  // 1 or 4: a relative branch, its displacement at imm_off
} X64Insn;

// Decodes the instruction at p, reading at most `avail` bytes. Returns its length, or 0 when the bytes
// are not a valid 64-bit instruction (or run past avail).
int x64_decode(const uint8_t *p, size_t avail, X64Insn *out);
