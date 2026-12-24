#include "x64len.h"

#include <string.h>

// What follows an opcode byte.
enum { NONE, M, M_I8, M_IZ, I8, IZ, I16, ENTER_, REL8, REL32, IV, MOFFS, GRP_F6, GRP_F7, BAD };

static int one_byte(uint8_t op)
{
    if (op < 0x40) {
        switch (op & 7) {
        case 4: return I8;
        case 5: return IZ;
        case 6: case 7: return BAD; // push/pop of segments, daa and friends: gone in 64-bit mode (prefixes and 0F never get here)
        default: return M;
        }
    }
    if (op >= 0x50 && op < 0x60) return NONE;
    if (op >= 0x70 && op < 0x80) return REL8;
    if (op >= 0x90 && op < 0xa0) return op == 0x9a ? BAD : NONE;
    if (op >= 0xb0 && op < 0xb8) return I8;
    if (op >= 0xb8 && op < 0xc0) return IV;
    if (op >= 0xd8 && op < 0xe0) return M;
    switch (op) {
    case 0x63: return M;
    case 0x68: return IZ;
    case 0x69: return M_IZ;
    case 0x6a: return I8;
    case 0x6b: return M_I8;
    case 0x6c: case 0x6d: case 0x6e: case 0x6f: return NONE;
    case 0x80: case 0x83: return M_I8;
    case 0x81: return M_IZ;
    case 0x84: case 0x85: case 0x86: case 0x87: case 0x88: case 0x89: case 0x8a: case 0x8b:
    case 0x8c: case 0x8d: case 0x8e: case 0x8f: return M;
    case 0xa0: case 0xa1: case 0xa2: case 0xa3: return MOFFS;
    case 0xa8: return I8;
    case 0xa9: return IZ;
    case 0xa4: case 0xa5: case 0xa6: case 0xa7: case 0xaa: case 0xab: case 0xac: case 0xad: case 0xae: case 0xaf: return NONE;
    case 0xc0: case 0xc1: case 0xc6: return M_I8;
    case 0xc7: return M_IZ;
    case 0xc2: case 0xca: return I16;
    case 0xc3: case 0xc9: case 0xcb: case 0xcc: case 0xcf: return NONE;
    case 0xc8: return ENTER_;
    case 0xcd: return I8;
    case 0xd0: case 0xd1: case 0xd2: case 0xd3: return M;
    case 0xd7: return NONE;
    case 0xe0: case 0xe1: case 0xe2: case 0xe3: case 0xeb: return REL8;
    case 0xe4: case 0xe5: case 0xe6: case 0xe7: return I8;
    case 0xe8: case 0xe9: return REL32;
    case 0xec: case 0xed: case 0xee: case 0xef: return NONE;
    case 0xf1: case 0xf4: case 0xf5: return NONE;
    case 0xf6: return GRP_F6;
    case 0xf7: return GRP_F7;
    case 0xf8: case 0xf9: case 0xfa: case 0xfb: case 0xfc: case 0xfd: return NONE;
    case 0xfe: case 0xff: return M;
    default: return BAD;
    }
}

static int two_byte(uint8_t op)
{
    if (op >= 0x80 && op < 0x90) return REL32;
    if (op >= 0xc8 && op < 0xd0) return NONE; // bswap
    if (op >= 0x70 && op < 0x74) return M_I8;
    switch (op) {
    case 0x05: case 0x06: case 0x07: case 0x08: case 0x09: case 0x0b: case 0x0e:
    case 0x30: case 0x31: case 0x32: case 0x33: case 0x34: case 0x35: case 0x37:
    case 0x77: case 0xa0: case 0xa1: case 0xa2: case 0xa8: case 0xa9: case 0xaa: return NONE;
    case 0x0f: // 3DNow!: its real opcode is the byte after the operand
    case 0xa4: case 0xac: case 0xba: case 0xc2: case 0xc4: case 0xc5: case 0xc6: return M_I8;
    case 0x04: case 0x0a: case 0x0c: case 0x24: case 0x25: case 0x26: case 0x27: case 0x36: case 0x39:
    case 0x3b: case 0x3c: case 0x3d: case 0x3e: case 0x3f: case 0x7a: case 0x7b: return BAD;
    default: return M;
    }
}

int x64_decode(const uint8_t *p, size_t avail, X64Insn *out)
{
    memset(out, 0, sizeof(*out));
    if (avail > 15) avail = 15; // no instruction is longer
    size_t i = 0;
    int rep = 0, legacy = 0;
#define NEED(n) do { if (i + (n) > avail) return 0; } while (0)
    for (;; i++) { // prefixes; a REX counts only right before the opcode
        NEED(1);
        const uint8_t b = p[i];
        if ((b & 0xf0) == 0x40) { out->rex = b; continue; }
        if (b == 0x66) out->opsize = 1;
        else if (b == 0x67) out->addr32 = 1;
        else if (b == 0xf2 || b == 0xf3) rep = b;
        else if (b != 0xf0 && b != 0x2e && b != 0x36 && b != 0x3e && b != 0x26 && b != 0x64 && b != 0x65) break;
        if (b != 0x2e && b != 0x36 && b != 0x3e && b != 0x26 && b != 0x64 && b != 0x65 && b != 0x67) legacy = 1;
        out->rex = 0;
    }

    int kind;
    uint8_t op = p[i];
    if (op == 0xc5 || op == 0xc4 || op == 0x62) { // VEX and EVEX; none of 66/F2/F3/F0/REX may stand before them
        const size_t head = op == 0xc5 ? 2 : op == 0xc4 ? 3 : 4;
        if (legacy || out->rex) return 0;
        NEED(head + 1);
        const int evex = op == 0x62;
        out->map = op == 0xc5 ? 1 : (uint8_t)(p[i + 1] & (evex ? 7 : 0x1f));
        i += head;
        op = p[i];
        if (out->map == 1) {
            kind = two_byte(op);
            if (evex || (kind != M_I8 && op != 0x77)) kind = kind == M_I8 ? M_I8 : M;
        } else if (out->map == 2 || (evex && (out->map == 5 || out->map == 6))) {
            kind = M;
        } else if (out->map == 3) {
            kind = M_I8;
        } else {
            return 0;
        }
    } else if (op == 0x8f && i + 1 < avail && (p[i + 1] & 0x1f) >= 8) { // XOP (AMD)
        NEED(4);
        out->map = p[i + 1] & 0x1f;
        if (legacy || out->rex || out->map > 10) return 0;
        i += 3;
        op = p[i];
        kind = out->map == 8 ? M_I8 : out->map == 9 ? M : M_IZ;
    } else if (op == 0x0f) {
        i++;
        NEED(1);
        op = p[i];
        out->map = 1;
        if (op == 0x38 || op == 0x3a) {
            out->map = op == 0x38 ? 2 : 3;
            i++;
            NEED(1);
            op = p[i];
            kind = out->map == 2 ? M : M_I8;
        } else {
            kind = two_byte(op);
        }
    } else {
        kind = one_byte(op);
    }
    if (kind == BAD) return 0;
    out->opcode = op;
    out->op_off = (uint8_t)i;
    i++;

    const size_t iz = out->opsize && !(out->rex & 8) ? 2 : 4;
    size_t imm = 0;
    if (kind == M || kind == M_I8 || kind == M_IZ || kind == GRP_F6 || kind == GRP_F7) {
        NEED(1);
        const uint8_t modrm = p[i++], rm = modrm & 7;
        uint8_t mod = modrm >> 6;
        out->has_modrm = 1;
        out->modrm = modrm;
        if (out->map == 1 && op >= 0x20 && op <= 0x23) mod = 3; // moves to and from control registers ignore it
        size_t disp = mod == 1 ? 1 : mod == 2 ? 4 : 0;
        if (mod != 3 && rm == 4) {
            NEED(1);
            out->has_sib = 1;
            out->sib = p[i++];
            if (mod == 0 && (out->sib & 7) == 5) disp = 4;
        } else if (mod == 0 && rm == 5) {
            disp = 4;
            out->rip_rel = 1;
        }
        if (disp) {
            out->disp_off = (uint8_t)i;
            out->disp_size = (uint8_t)disp;
            i += disp;
        }
        const int reg = (modrm >> 3) & 7;
        if (kind == M_I8 || (kind == GRP_F6 && reg < 2)) imm = 1;
        else if (kind == M_IZ || (kind == GRP_F7 && reg < 2)) imm = out->map == 10 ? 4 : iz;
        else if (out->map == 1 && op == 0x78 && (out->opsize || rep == 0xf2)) imm = 2; // extrq / insertq with two bytes
    } else {
        switch (kind) {
        case I8: imm = 1; break;
        case IZ: imm = iz; break;
        case I16: imm = 2; break;
        case ENTER_: imm = 3; break;
        case REL8: imm = 1; out->rel_size = 1; break;
        case REL32: imm = 4; out->rel_size = 4; break;
        case IV: imm = out->rex & 8 ? 8 : out->opsize ? 2 : 4; break;
        case MOFFS: imm = out->addr32 ? 4 : 8; break;
        default: break;
        }
    }
    if (imm) {
        out->imm_off = (uint8_t)i;
        out->imm_size = (uint8_t)imm;
        i += imm;
    }
    if (i > avail) return 0;
    out->len = (uint8_t)i;
    return (int)i;
#undef NEED
}
