#include "delta.h"

#include <windows.h>
#include <bcrypt.h>
#include <stdlib.h>
#include <string.h>

#pragma comment(lib, "bcrypt.lib")

#define HEAD 88             // everything before the steps
#define BIGGEST 0x200000u   // the game's whole script memory: no script is bigger

// ---- zlib (RFC 1950 and 1951) -------------------------------------------------------------------

typedef struct { const uint8_t *in; size_t size, at; unsigned bits, count; int bad; } Bits;
typedef struct { uint16_t count[16], symbol[288]; } Codes;

static unsigned take(Bits *b, unsigned n)
{
    while (b->count < n) {
        if (b->at >= b->size) { b->bad = 1; return 0; }
        b->bits |= (unsigned)b->in[b->at++] << b->count;
        b->count += 8;
    }
    const unsigned v = b->bits & ((1u << n) - 1);
    b->bits >>= n;
    b->count -= n;
    return v;
}

static void make_codes(Codes *c, const uint8_t *length, int n)
{
    uint16_t next[16] = {0};
    memset(c, 0, sizeof(*c));
    for (int i = 0; i < n; i++) c->count[length[i]]++;
    c->count[0] = 0;
    for (int i = 1; i < 16; i++) next[i] = (uint16_t)(next[i - 1] + c->count[i - 1]);
    for (int i = 0; i < n; i++) if (length[i]) c->symbol[next[length[i]]++] = (uint16_t)i;
}

static int symbol(Bits *b, const Codes *c)
{
    int code = 0, first = 0, index = 0;
    for (int length = 1; length < 16; length++) {
        code |= (int)take(b, 1);
        const int n = c->count[length];
        if (code - first < n) return b->bad ? -1 : c->symbol[index + code - first];
        index += n;
        first = (first + n) << 1;
        code <<= 1;
    }
    return -1;
}

int zlib_unpack(const uint8_t *in, size_t size, uint8_t *out, size_t room)
{
    static const uint16_t length_base[] = {3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258},
                          back_base[] = {1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577};
    static const uint8_t length_more[] = {0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0},
                         back_more[] = {0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13},
                         order[] = {16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15};
    Bits b = {in, size, 2, 0, 0, 0};
    size_t n = 0;
    if (size < 6 || (in[0] & 15) != 8 || (in[1] & 32) || (in[0] << 8 | in[1]) % 31) return 0;
    for (int last = 0; !last;) {
        last = (int)take(&b, 1);
        const unsigned kind = take(&b, 2);
        if (b.bad || kind == 3) return 0;
        if (kind == 0) { // stored as it is
            b.bits = b.count = 0;
            if (b.at + 4 > size) return 0;
            const size_t count = in[b.at] | in[b.at + 1] << 8, check = in[b.at + 2] | in[b.at + 3] << 8;
            b.at += 4;
            if ((count ^ check) != 0xFFFF || count > size - b.at || count > room - n) return 0;
            memcpy(out + n, in + b.at, count);
            n += count;
            b.at += count;
            continue;
        }
        uint8_t length[320] = {0};
        Codes codes, back_codes;
        int literals = 288, backs = 30;
        if (kind == 1) {
            memset(length, 8, 144), memset(length + 144, 9, 112), memset(length + 256, 7, 24), memset(length + 280, 8, 8), memset(length + 288, 5, 30);
        } else {
            uint8_t code_length[19] = {0};
            literals = (int)take(&b, 5) + 257, backs = (int)take(&b, 5) + 1;
            const int code_lengths = (int)take(&b, 4) + 4;
            if (b.bad || literals > 286 || backs > 30) return 0;
            for (int i = 0; i < code_lengths; i++) code_length[order[i]] = (uint8_t)take(&b, 3);
            make_codes(&codes, code_length, 19);
            for (int i = 0; i < literals + backs;) {
                const int s = symbol(&b, &codes);
                if (s < 0) return 0;
                if (s < 16) { length[i++] = (uint8_t)s; continue; }
                if (s == 16 && !i) return 0;
                const uint8_t v = s == 16 ? length[i - 1] : 0;
                int times = s == 16 ? 3 + (int)take(&b, 2) : s == 17 ? 3 + (int)take(&b, 3) : 11 + (int)take(&b, 7);
                if (b.bad || i + times > literals + backs) return 0;
                while (times--) length[i++] = v;
            }
        }
        make_codes(&codes, length, literals);
        make_codes(&back_codes, length + literals, backs);
        for (;;) {
            const int s = symbol(&b, &codes);
            if (s == 256) break;
            if (s < 0 || s > 285) return 0;
            if (s < 256) {
                if (n >= room) return 0;
                out[n++] = (uint8_t)s;
                continue;
            }
            size_t count = length_base[s - 257] + take(&b, length_more[s - 257]);
            const int f = symbol(&b, &back_codes);
            if (f < 0 || f > 29) return 0;
            const size_t back = back_base[f] + take(&b, back_more[f]);
            if (b.bad || back > n || count > room - n) return 0;
            for (; count--; n++) out[n] = out[n - back];
        }
    }
    return !b.bad && n == room;
}

// The game unpacks the text part itself, so ours has to be a zlib stream too: stored, not made smaller.
static uint8_t *zlib_store(const uint8_t *data, size_t size, int *packed_size)
{
    const size_t blocks = size ? (size + 65534) / 65535 : 1;
    uint8_t *out = malloc(size + blocks * 5 + 6), *p = out;
    uint32_t a = 1, b = 0;
    if (!out) return NULL;
    *p++ = 0x78, *p++ = 0x01;
    for (size_t i = 0, at = 0; i < blocks; i++) {
        const size_t n = min(size - at, 65535);
        *p++ = i + 1 == blocks;
        *p++ = (uint8_t)n, *p++ = (uint8_t)(n >> 8), *p++ = (uint8_t)~n, *p++ = (uint8_t)(~n >> 8);
        memcpy(p, data + at, n);
        p += n, at += n;
    }
    for (size_t i = 0; i < size; i++) a = (a + data[i]) % 65521, b = (b + a) % 65521;
    *p++ = (uint8_t)(b >> 8), *p++ = (uint8_t)b, *p++ = (uint8_t)(a >> 8), *p++ = (uint8_t)a;
    *packed_size = (int)(p - out);
    return out;
}

// ---- the patch ----------------------------------------------------------------------------------

typedef struct { const uint8_t *data; size_t size, at; } Reader;

static uint32_t number(Reader *r) // the caller has checked that four bytes are there
{
    uint32_t v;
    memcpy(&v, r->data + r->at, 4);
    r->at += 4;
    return v;
}

// Runs one list of steps; out NULL: only checks it. Returns 0 unless it uses up `before` bytes and makes `after`.
static int run_steps(Reader *r, const uint8_t *from, uint8_t *out, uint32_t before, uint32_t after)
{
    uint32_t read = 0, made = 0;
    if (r->size - r->at < 4) return 0;
    for (uint32_t steps = number(r); steps--;) {
        if (r->size - r->at < 12) return 0;
        const uint32_t keep = number(r), skip = number(r), add = number(r);
        if (keep > before - read || skip > before - read - keep || keep > after - made || add > after - made - keep || add > r->size - r->at) return 0;
        if (out) {
            memcpy(out + made, from + read, keep);
            memcpy(out + made + keep, r->data + r->at, add);
        }
        read += keep + skip;
        made += keep + add;
        r->at += add;
    }
    return read == before && made == after;
}

typedef struct { uint32_t code_before, code_after, text_before, text_after; } Sizes;

static int check(const uint8_t *file, size_t size, Sizes *s)
{
    if (size < HEAD || size > 0x1000000 || memcmp(file, "CW3P\1\0\0\0", 8)) return 0;
    memcpy(s, file + 72, sizeof(*s));
    if (s->code_before > BIGGEST || s->code_after > BIGGEST || s->text_before > BIGGEST || s->text_after > BIGGEST || !s->code_after) return 0;
    Reader r = {file, size, HEAD};
    return run_steps(&r, NULL, NULL, s->code_before, s->code_after) && run_steps(&r, NULL, NULL, s->text_before, s->text_after) && r.at == size;
}

int delta_code_size(const uint8_t *file, size_t size)
{
    Sizes s;
    return check(file, size, &s) ? (int)s.code_after : 0;
}

static int hash_of(const void *a, size_t a_size, const void *b, size_t b_size, uint8_t out[32])
{
    BCRYPT_HASH_HANDLE h = NULL;
    const int ok = BCryptCreateHash(BCRYPT_SHA256_ALG_HANDLE, &h, NULL, 0, NULL, 0, 0) >= 0 && BCryptHashData(h, (PUCHAR)a, (ULONG)a_size, 0) >= 0 &&
                   BCryptHashData(h, (PUCHAR)b, (ULONG)b_size, 0) >= 0 && BCryptFinishHash(h, out, 32, 0) >= 0;
    if (h) BCryptDestroyHash(h);
    return ok;
}

typedef struct Made { struct Made *next; uint8_t key[32]; ScriptParts parts; char name[1]; } Made;

const char *delta_apply(const char *name, const uint8_t *file, size_t size, const ScriptParts *o, ScriptParts *out)
{
    static Made *all; // (only the thread that loads scripts comes here)
    Sizes s;
    uint8_t key[32], sum[32];
    if (!check(file, size, &s)) return "the patch file is damaged";
    if (!o || !o->packed || !o->code || o->packed_size <= 0 || o->code_size < 0 || o->text_size < 0) return "the game does not have this script";
    // The game writes into the code of a script while it loads it, so a second look at the same script is answered from here.
    // The text part stays as it is: it tells whether it is the same script.
    if (!hash_of(file, size, o->packed, o->packed_size, key)) return "Windows cannot make a checksum";
    for (const Made *m = all; m; m = m->next)
        if (!memcmp(m->key, key, 32) && !strcmp(m->name, name)) { *out = m->parts; return NULL; }

    if ((uint32_t)o->code_size != s.code_before || (uint32_t)o->text_size != s.text_before) return "the game's script has another size than the one the patch was made for";
    const char *why = "no memory";
    uint8_t *text = malloc(s.text_before + 1), *new_text = malloc(s.text_after + 1), *code = malloc(s.code_after), *packed = NULL;
    Made *m = malloc(sizeof(*m) + strlen(name));
    if (text && new_text && code && m) {
        Reader r = {file, size, HEAD};
        if (!zlib_unpack(o->packed, o->packed_size, text, s.text_before)) why = "the text of the game's script cannot be unpacked";
        else if (!hash_of(o->code, s.code_before, text, s.text_before, sum) || memcmp(sum, file + 8, 32)) why = "the game's script is not the one the patch was made for";
        else if (!run_steps(&r, o->code, code, s.code_before, s.code_after) || !run_steps(&r, text, new_text, s.text_before, s.text_after) ||
                 !hash_of(code, s.code_after, new_text, s.text_after, sum) || memcmp(sum, file + 40, 32)) why = "the result is not what it should be";
        else if ((packed = zlib_store(new_text, s.text_after, &m->parts.packed_size)) != NULL) why = NULL;
    }
    free(text);
    free(new_text);
    if (why) { free(code); free(m); return why; }
    m->parts.packed = packed, m->parts.code = code;
    m->parts.text_size = (int)s.text_after, m->parts.code_size = (int)s.code_after;
    memcpy(m->key, key, 32);
    strcpy_s(m->name, strlen(name) + 1, name);
    m->next = all, all = m;
    *out = m->parts;
    return NULL;
}
