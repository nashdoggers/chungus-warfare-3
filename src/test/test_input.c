// Tests src/input.c: a command unpacks to the same bits from every packet it is in. The messages here work like the game's
// (2480B0, 247C40), and so does the packing of a whole command, as far as the gun goes (248A00, 2484A0).
#include <windows.h>
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "../mod.h"

static const char *role = "host", *missing = "";
static char status[64];
const char *cfg_str(const char *key, const char *fallback) { return strcmp(key, "role") ? fallback : role; }
void status_set(const char *key, const char *format, ...) { va_list ap; va_start(ap, format); if (!strcmp(key, "input")) vsprintf_s(status, sizeof(status), format, ap); va_end(ap); }
void log_printf(const char *format, ...) { (void)format; }
const char *hook_result_text(HookResult r) { (void)r; return ""; }
#include "../input.c"

typedef struct { int over; uint8_t *data; int size, length, read, bit; } Message;
static void put_bits(void *msg, int value, int bits)
{
    Message *m = msg;
    for (int i = 0; i < bits; i++, m->bit++) {
        if (!(m->bit & 7)) { m->bit = m->length * 8; m->data[m->length++] = 0; }
        m->data[m->bit >> 3] |= (uint8_t)((value >> i & 1) << (m->bit & 7));
    }
}
static void put_bytes(Message *m, const void *data, int n) { memcpy(m->data + m->length, data, (size_t)n); m->length += n; }
static void put_long(void *msg, int32_t value) { put_bytes(msg, &value, 4); }
static int get_bits(Message *m, int bits)
{
    int value = 0;
    for (int i = 0; i < bits; i++, m->bit++) {
        if (!(m->bit & 7)) m->bit = m->read++ * 8;
        value |= (m->data[m->bit >> 3] >> (m->bit & 7) & 1) << i;
    }
    return value;
}
static void get_bytes(Message *m, void *out, int n) { memcpy(out, m->data + m->read, (size_t)n); m->read += n; }

static void game_write_number(void *msg, float before, float number) // 248900
{
    const float change = number - before, size = fabsf(change);
    if (size < 1.f / 127) put_bits(msg, 0, 2);
    else if (size <= 1) { const int8_t n = (int8_t)(change * 127); put_bits(msg, 1, 2); put_bytes(msg, &n, 1); }
    else if (size <= 256) { const int16_t n = (int16_t)(change * 127.9961f); put_bits(msg, 2, 2); put_bytes(msg, &n, 2); }
    else { put_bits(msg, 3, 2); put_bytes(msg, &number, 4); }
}
static float read_number(Message *m, float before) // 2483E0
{
    int8_t tiny; int16_t middle; float whole;
    switch (get_bits(m, 2)) {
    case 1: get_bytes(m, &tiny, 1); return tiny / 127.f + before;
    case 2: get_bytes(m, &middle, 2); return middle / 127.9961f + before;
    case 3: get_bytes(m, &whole, 4); return whole;
    }
    return before;
}
static void game_read_command(void *msg, const void *before, uint8_t *command)
{
    const int same = get_bits(msg, 1);
    for (int i = 0; i < GUN_NUMBERS; i++) {
        const float was = ((const float *)((const uint8_t *)before + GUN))[i];
        ((float *)(command + GUN))[i] = same ? was : read_number(msg, was);
    }
}

void *game_at(const char *name, uint32_t rva, const char *bytes)
{
    (void)rva, (void)bytes;
    if (!strcmp(name, missing)) return NULL;
    return !strcmp(name, "MSG_WriteBits") ? (void *)put_bits : !strcmp(name, "MSG_WriteLong") ? (void *)put_long
         : !strcmp(name, "the reader of a command") ? (void *)game_read_command : (void *)game_write_number;
}
static void (*hooked_writer)(void *, float, float);
static void (*hooked_reader)(void *, const void *, uint8_t *);
HookResult hook_install(const char *name, void *target, void *mine, void **original)
{
    *original = target;
    if (!strcmp(name, "the reader of a command")) *(void **)&hooked_reader = mine; else *(void **)&hooked_writer = mine;
    return HOOK_OK;
}

enum { COUNT = 4000, IN_PACKET = 32 };
typedef struct { uint8_t b[0x40]; } Command;
static Command made[COUNT];
#define GUN_OF(c) ((float *)((c).b + GUN))

// Packs `n` commands from `first` on, as the game does, and unpacks them again. `garbage` is what the memory held before.
static int through(int first, int n, Command *out, void (*writer)(void *, float, float), void (*reader)(void *, const void *, uint8_t *), int garbage)
{
    static uint8_t data[8192];
    static const Command nothing = {{0}};
    Message m = {0, data, sizeof(data), 0, 0, 0};
    const Command *before = &nothing;
    for (int i = 0; i < n; before = &made[first + i++]) {
        const float *was = GUN_OF(*(Command *)before), *now = GUN_OF(made[first + i]);
        int same = 1;
        for (int k = 0; k < GUN_NUMBERS; k++) same &= was[k] == now[k];
        put_bits(&m, same, 1);
        for (int k = 0; !same && k < GUN_NUMBERS; k++) writer(&m, was[k], now[k]);
    }
    m.bit = 0;
    before = &nothing;
    for (int i = 0; i < n; before = &out[i++]) { memset(&out[i], garbage, sizeof(Command)); reader(&m, before, out[i].b); }
    return m.read == m.length ? m.length : -1;
}

static float part(void) { return (float)rand() / RAND_MAX; }

int main(void)
{
    int passed = 0, failed = 0;
#define CHECK(c) do { if (c) passed++; else { failed++; printf("  FAILED line %d: %s\n", __LINE__, #c); } } while (0)
    float pitch = 0, yaw = 95;
    srand(5);
    for (int i = 0; i < COUNT; i++) { // a player who aims: small moves, quick turns, now and then no move at all
        const int what = rand() % 10;
        if (what) { const float most = what == 9 ? 60.f : what > 5 ? 2.f : 0.05f; pitch += (part() - .5f) * most; yaw += (part() - .5f) * most; }
        pitch = fmodf(pitch + 360, 360); yaw = fmodf(yaw + 360, 360);
        float *gun = GUN_OF(made[i]);
        gun[0] = pitch; gun[1] = yaw; gun[2] = what == 3 ? -0.f : 0; gun[3] = what == 4 ? part() * 3 : 0; gun[4] = i % 700 == 5 ? NAN : 0;
    }

    role = "off"; install();
    CHECK(!hooked_writer && !hooked_reader && !*status);
    role = "host"; missing = "MSG_WriteLong"; install();
    CHECK(!hooked_writer && !hooked_reader && !strcmp(status, "off"));
    missing = ""; install();
    CHECK(hooked_writer && hooked_reader && !strcmp(status, "sent whole"));

    Command a[IN_PACKET], b[IN_PACKET];
    int other_bits = 0, not_as_made = 0, game_differs = 0, compared = 0, bad = 0, most = 0, game_most = 0;
    for (int run = 0; run < 3000; run++) { // the same commands from two packets that begin at different ones
        const int first = rand() % (COUNT - 2 * IN_PACKET), later = 1 + rand() % (IN_PACKET - 1), shared = IN_PACKET - later;
        const int size = through(first, IN_PACKET, a, hooked_writer, hooked_reader, 0xCC);
        bad += size < 0 || through(first + later, IN_PACKET, b, hooked_writer, hooked_reader, 0x55) < 0;
        most = max(most, size);
        for (int i = 0; i < shared; i++) {
            other_bits += memcmp(a[later + i].b + 0x22, b[i].b + 0x22, 0x38 - 0x22) || memcmp(a[later + i].b + 0x3B, b[i].b + 0x3B, 3);
            for (int k = 0; k < GUN_NUMBERS; k++) {
                const float was = GUN_OF(made[first + later + i])[k];
                not_as_made += GUN_OF(b[i])[k] != (was == was ? was : 0);
            }
            compared++;
        }
        const int game_size = through(first, IN_PACKET, a, game_write_number, game_read_command, 0);
        bad += game_size < 0 || through(first + later, IN_PACKET, b, game_write_number, game_read_command, 0) < 0;
        game_most = max(game_most, game_size);
        for (int i = 0; i < shared; i++) game_differs += memcmp(a[later + i].b + GUN, b[i].b + GUN, 8) != 0;
    }
    CHECK(!bad);
    CHECK(compared > 10000 && !other_bits);
    CHECK(!not_as_made);
    CHECK(game_differs > compared / 10); // else this test would not notice the mistake it is for
    CHECK(most < 700); // of 4000 bytes that a packet may have
    printf("input: %d commands compared: %d differ, with the game's own way %d. A full packet of gun angles: %d bytes, before %d\n", compared, other_bits, game_differs, most, game_most);
    printf("input: %d checks passed, %d failed\n", passed, failed);
    return failed != 0;
}
