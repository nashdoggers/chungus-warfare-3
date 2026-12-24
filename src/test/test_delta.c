// Tests of delta.c. Without arguments: small cases of our own.
//   test_delta <original.gscbin> <patch> <wanted.gscbin>    the real thing, used by tools/release.js for every patch it makes
//   test_delta --unpack <file>                              zlib streams against the wanted bytes, made by a script: size, size, stream, bytes ...
#include "../delta.c"
#include <stdio.h>

static int failed, passed;
#define CHECK(c) do { if (c) passed++; else { failed++; printf("  FAILED line %d: %s\n", __LINE__, #c); } } while (0)

static const uint8_t dynamic_stream[] = {120,218,125,211,219,9,2,49,20,69,209,86,82,130,121,39,88,207,8,194,48,3,26,209,242,197,2,92,223,135,157,143,187,200,126,63,182,112,9,231,45,156,175,71,56,223,71,88,219,115,133,181,125,214,53,236,191,177,37,173,169,107,29,83,107,45,90,35,219,17,181,150,198,151,217,246,172,53,15,174,60,100,101,74,132,73,132,74,132,196,118,16,161,16,33,178,237,68,40,68,96,218,108,64,132,73,132,70,132,196,118,16,161,18,33,178,237,68,40,68,96,218,105,144,253,137,120,71,26,36,250,77,26,84,26,36,182,131,6,133,6,145,109,167,65,182,31,15,73,131,76,132,73,132,74,132,196,118,16,161,18,33,178,237,68,40,70,224,33,255,25,124,1,241,172,97,255};
static const uint8_t fixed_stream[] = {120,1,203,201,204,75,85,48,80,200,79,83,200,47,45,82,200,47,207,83,40,73,45,46,81,40,73,173,40,177,86,200,1,73,154,25,225,147,53,50,199,39,107,97,137,79,214,212,4,159,172,33,94,189,22,134,168,178,0,182,224,67,249};

static size_t put(uint8_t *p, const void *data, size_t n) { memcpy(p, data, n); return n; }
static size_t put32(uint8_t *p, uint32_t v) { return put(p, &v, 4); }

static void test_unpack(void)
{
    char want[4096] = "";
    static uint8_t out[70000], big[70000];
    for (int i = 0; i < 60; i++) sprintf_s(want + strlen(want), sizeof(want) - strlen(want), "line %d of our own test text; ", i * 7919 % 97);
    const size_t n = strlen(want);
    CHECK(zlib_unpack(dynamic_stream, sizeof(dynamic_stream), out, n) && !memcmp(out, want, n));
    CHECK(zlib_unpack(fixed_stream, sizeof(fixed_stream), out, 200) && !memcmp(out, want, 200));
    CHECK(!zlib_unpack(dynamic_stream, sizeof(dynamic_stream), out, n - 1)); // no room
    CHECK(!zlib_unpack(dynamic_stream, sizeof(dynamic_stream), out, n + 1)); // too short
    int survived = 0;
    for (size_t i = 0; i < sizeof(dynamic_stream) - 5; i++) survived += zlib_unpack(dynamic_stream, i, out, n);
    CHECK(survived == 0); // cut off anywhere
    uint8_t broken[sizeof(dynamic_stream)];
    for (size_t i = 0; i < sizeof(broken) * 8; i++) { // one wrong bit anywhere: must come back, and stay inside its room
        memcpy(broken, dynamic_stream, sizeof(broken));
        broken[i / 8] ^= 1 << i % 8;
        out[n] = 0xA5;
        zlib_unpack(broken, sizeof(broken), out, n);
        if (out[n] != 0xA5) { CHECK(!"wrote too far"); break; }
    }
    for (int i = 0; i < sizeof(big); i++) big[i] = (uint8_t)(i * 31 >> 3);
    const size_t sizes[] = {0, 1, 65534, 65535, 65536, sizeof(big)};
    for (int i = 0; i < ARRAYSIZE(sizes); i++) {
        int packed_size = 0;
        uint8_t *packed = zlib_store(big, sizes[i], &packed_size);
        memset(out, 0, sizeof(out));
        CHECK(packed && zlib_unpack(packed, packed_size, out, sizes[i]) && !memcmp(out, big, sizes[i]));
        free(packed);
    }
}

static void test_patch(void)
{
    static const char code[] = "ABCDEFGHIJ", text[] = "one\0two", new_code[] = "ABxyCDEGHIJ", new_text[] = "one\0our\0two";
    uint8_t patch[256], *p = patch, game_code[10], bad[256];
    int packed_size = 0;
    uint8_t *packed = zlib_store((const uint8_t *)text, 8, &packed_size);
    p += put(p, "CW3P\1\0\0\0", 8);
    hash_of(code, 10, text, 8, p), p += 32;
    hash_of(new_code, 11, new_text, 12, p), p += 32;
    p += put32(p, 10), p += put32(p, 11), p += put32(p, 8), p += put32(p, 12);
    p += put32(p, 3);
    p += put32(p, 2), p += put32(p, 0), p += put32(p, 2), p += put(p, "xy", 2);
    p += put32(p, 3), p += put32(p, 1), p += put32(p, 0);
    p += put32(p, 4), p += put32(p, 0), p += put32(p, 0);
    p += put32(p, 2);
    p += put32(p, 4), p += put32(p, 0), p += put32(p, 4), p += put(p, "our\0", 4);
    p += put32(p, 4), p += put32(p, 0), p += put32(p, 0);
    const size_t size = (size_t)(p - patch);

    memcpy(game_code, code, 10);
    ScriptParts game = {packed, game_code, packed_size, 8, 10}, out = {0};
    uint8_t got[12];
    CHECK(delta_code_size(patch, size) == 11);
    game_code[3] = 'x';
    CHECK(delta_apply("a", patch, size, &game, &out) != NULL && !out.code); // not the original
    game_code[3] = 'D';
    CHECK(!delta_apply("a", patch, size, &game, &out));
    CHECK(out.code_size == 11 && !memcmp(out.code, new_code, 11) && out.text_size == 12 && zlib_unpack(out.packed, out.packed_size, got, 12) && !memcmp(got, new_text, 12));
    const void *first = out.code;
    memset(game_code, 0, 10); // the game has written into it
    CHECK(!delta_apply("a", patch, size, &game, &out) && out.code == first);
    CHECK(delta_apply("b", patch, size, &game, &out) != NULL); // another script with the same text part is looked at anew
    memcpy(game_code, code, 10);
    game.code_size = 9;
    CHECK(delta_apply("b", patch, size, &game, &out) != NULL);
    CHECK(delta_apply("b", patch, size, NULL, &out) != NULL);

    int survived = 0;
    for (size_t i = 0; i < size; i++) survived += delta_code_size(patch, i) != 0;
    CHECK(!survived && !delta_code_size(patch, size + 1));
    game.code_size = 10;
    for (size_t i = 0; i < size * 8; i++) { // one wrong bit anywhere: never accepted
        memcpy(bad, patch, size);
        bad[i / 8] ^= 1 << i % 8;
        survived += !delta_apply("c", bad, size, &game, &out);
    }
    CHECK(!survived);
    free(packed);
}

static uint8_t *read_all(const char *path, size_t *size)
{
    FILE *f = NULL;
    if (fopen_s(&f, path, "rb") || !f) { printf("cannot open %s\n", path); exit(2); }
    fseek(f, 0, SEEK_END);
    *size = (size_t)ftell(f);
    rewind(f);
    uint8_t *data = malloc(*size + 1);
    if (!data || fread(data, 1, *size, f) != *size) exit(2);
    data[*size] = 0;
    fclose(f);
    return data;
}

static ScriptParts parts_of(const uint8_t *file, size_t size)
{
    const size_t n = strlen((const char *)file) + 1;
    int s[3];
    memcpy(s, file + n, 12);
    if (n + 12 + s[0] + s[2] != size) { printf("not a .gscbin\n"); exit(2); }
    return (ScriptParts){file + n + 12, file + n + 12 + s[0], s[0], s[1], s[2]};
}

int main(int argc, char **argv)
{
    size_t size, patch_size;
    if (argc == 3 && !strcmp(argv[1], "--unpack")) {
        const uint8_t *data = read_all(argv[2], &size);
        int n = 0;
        for (size_t at = 0; at < size; n++) {
            uint32_t packed, plain;
            memcpy(&packed, data + at, 4), memcpy(&plain, data + at + 4, 4);
            uint8_t *out = malloc(plain + 1);
            if (!out || !zlib_unpack(data + at + 8, packed, out, plain) || memcmp(out, data + at + 8 + packed, plain)) { printf("stream %d is wrong\n", n); return 1; }
            free(out);
            at += 8 + (size_t)packed + plain;
        }
        printf("%d streams are right\n", n);
        return 0;
    }
    if (argc == 4) {
        const uint8_t *original = read_all(argv[1], &size);
        const ScriptParts from = parts_of(original, size);
        const uint8_t *patch = read_all(argv[2], &patch_size), *wanted = read_all(argv[3], &size);
        const ScriptParts want = parts_of(wanted, size);
        ScriptParts out;
        const char *why = delta_apply("test", patch, patch_size, &from, &out);
        if (why) { printf("%s\n", why); return 1; }
        uint8_t *a = malloc(want.text_size + 1), *b = malloc(want.text_size + 1);
        const int same = a && b && out.code_size == want.code_size && out.text_size == want.text_size && !memcmp(out.code, want.code, want.code_size) &&
                         zlib_unpack(out.packed, out.packed_size, a, out.text_size) && zlib_unpack(want.packed, want.packed_size, b, want.text_size) && !memcmp(a, b, want.text_size);
        printf(same ? "same\n" : "the result differs\n");
        return !same;
    }
    printf("script patches\n");
    test_unpack();
    test_patch();
    printf("%d checks passed, %d failed\n", passed, failed);
    return failed != 0;
}
