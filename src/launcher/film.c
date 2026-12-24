#include "film.h"

#include <bcrypt.h>
#include <emmintrin.h>
#include <malloc.h>
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <wchar.h>

#pragma comment(lib, "bcrypt.lib")
#pragma comment(lib, "user32.lib")
#pragma comment(lib, "gdi32.lib")

// ---- which film, and which part of it -----------------------------------------------------------

// In seconds. Most films begin with an emblem on black, and all of them end in the dark: this is the part between.
static const struct { const char *map; int from, to; } film_parts[] = {
    {"prologue", 1, 38}, {"sp_ny_manhattan", 14, 53}, {"sp_ny_harbor", 10, 66}, {"sp_intro", 2, 49}, {"hijack", 5, 55}, {"sp_warlord", 10, 60},
    {"london", 9, 61}, {"innocent", 1, 30}, {"hamburg", 1, 55}, {"sp_payback", 10, 63}, {"sp_paris_a", 9, 50}, {"sp_paris_b", 6, 24}, {"paris_ac130", 9, 43},
    {"sp_prague", 9, 51}, {"prague_escape", 11, 49}, {"castle", 11, 79}, {"sp_berlin", 10, 55}, {"rescue_2", 9, 35}, {"sp_dubai", 1, 53},
};

static int film_part(const char *map) // 1 + its place in the list, or 0: we know no film for this map
{
    for (int i = 0; i < _countof(film_parts); i++) if (!_stricmp(film_parts[i].map, map)) return i + 1;
    return 0;
}

// main/video/<name>.bik, or in the folder of a language in there. The one of the prologue is called like the setting it is started with.
static HANDLE film_open_file(const wchar_t *folder, const char *map)
{
    wchar_t name[80], path[PATH_ROOM];
    WIN32_FIND_DATAW d;
    HANDLE file = INVALID_HANDLE_VALUE;
    if (_snwprintf_s(name, _countof(name), _TRUNCATE, L"%S_load.bik", _stricmp(map, "prologue") ? map : "prologue_select") < 0) return file;
    if (_snwprintf_s(path, _countof(path), _TRUNCATE, L"%s\\main\\video\\%s", folder, name) < 0) return file;
    file = CreateFileW(path, GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE, NULL, OPEN_EXISTING, 0, NULL);
    if (file != INVALID_HANDLE_VALUE || _snwprintf_s(path, _countof(path), _TRUNCATE, L"%s\\main\\video\\*", folder) < 0) return file;
    const HANDLE list = FindFirstFileW(path, &d);
    if (list == INVALID_HANDLE_VALUE) return file;
    do {
        if (!(d.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY) || d.cFileName[0] == L'.') continue;
        if (_snwprintf_s(path, _countof(path), _TRUNCATE, L"%s\\main\\video\\%s\\%s", folder, d.cFileName, name) < 0) continue;
        file = CreateFileW(path, GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE, NULL, OPEN_EXISTING, 0, NULL);
    } while (file == INVALID_HANDLE_VALUE && FindNextFileW(list, &d));
    FindClose(list);
    return file;
}

// The player believes whatever the file says about itself, so a damaged one never gets that far. The head: "BIKi", size of the rest,
// pictures, bytes of the largest one, pictures again, width, height, pictures per second as a fraction, flags (0 in all films of the game), sound tracks; 12 bytes for
// each of those; then where each picture begins, and the end of the last one. The lowest bit there marks a picture that needs no other.
typedef struct { char kind[4]; uint32_t rest, pictures, largest, again, wide, high, rate, div, flags, tracks; } FilmHead;

static int film_good(HANDLE file, FilmHead *h)
{
    LARGE_INTEGER size, back = {0};
    DWORD got;
    int good = 0;
    if (!GetFileSizeEx(file, &size) || !ReadFile(file, h, sizeof(*h), &got, NULL) || got != sizeof(*h)) return 0;
    if (memcmp(h->kind, "BIKi", 4) || (uint64_t)h->rest + 8 != (uint64_t)size.QuadPart || h->pictures < 2 || h->pictures > 50000 || h->pictures != h->again) return 0;
    if (h->wide < 64 || h->wide > 1920 || h->high < 64 || h->high > 1088 || h->wide % 16 || h->high % 16 || !h->rate || !h->div || h->rate / h->div > 120 || h->flags || h->tracks > 16) return 0;
    const DWORD bytes = (h->pictures + 1) * 4;
    uint32_t *begin = malloc(bytes), largest = 0;
    if (begin && SetFilePointerEx(file, (LARGE_INTEGER){.QuadPart = sizeof(*h) + h->tracks * 12}, NULL, FILE_BEGIN) && ReadFile(file, begin, bytes, &got, NULL) && got == bytes) {
        good = (begin[0] & ~1u) == sizeof(*h) + h->tracks * 12 + bytes && begin[0] & 1 && (begin[h->pictures] & ~1u) == size.QuadPart;
        for (uint32_t i = 0; good && i < h->pictures; i++) good = (begin[i] & ~1u) < (begin[i + 1] & ~1u), largest = max(largest, (begin[i + 1] & ~1u) - (begin[i] & ~1u));
        good = good && largest == h->largest;
    }
    free(begin);
    return good && SetFilePointerEx(file, back, NULL, FILE_BEGIN);
}

// ---- the game's own player, bink2w64.dll --------------------------------------------------------

// What we know of its data comes from the way the game uses it (R_Cinematic_Open, 1A2440), so it has to be exactly this file.
#define BINK_FILE "a2f189a03fd667c11e824a8525ee14832f857cd10ca7aa03d19b1c29a4971f63"
enum { BINK_OUR_MEMORY = 0x400, BINK_CHOSEN_SOUND = 0x4000, BINK_OPEN_FILE = 0x800000, BINK_NO_THREAD = 0x8000000 };

typedef struct { uint32_t wide, high, pictures, now, last, rate, div, read_error; } Bink; // how it begins; now: counted from 1
typedef struct { int32_t used; uint8_t *data; uint32_t row; } BinkPlane;
typedef struct { int32_t count; uint32_t wide, high, colour_wide, colour_high, newest; BinkPlane plane[2][4]; } BinkMemory; // brightness, red, blue, alpha
_Static_assert(offsetof(BinkMemory, plane) == 0x18 && sizeof(BinkPlane) == 0x18, "as the game has it");

typedef struct {
    HMODULE dll;
    void (*sound_track)(uint32_t count, const uint32_t *tracks);
    Bink *(*open)(const void *file, uint32_t flags);
    void (*memory_info)(Bink *b, BinkMemory *m);
    void (*memory_set)(Bink *b, BinkMemory *m);
    int (*decode)(Bink *b);
    void (*next)(Bink *b);
    void (*go_to)(Bink *b, uint32_t picture, int how);
    void (*close)(Bink *b);
    void (*free_all)(void);
    int used; // it has opened a film
} Player;

static int player_known(HANDLE file)
{
    char hex[65] = "";
    LARGE_INTEGER size;
    UCHAR sum[32];
    DWORD got;
    int same = 0;
    if (!GetFileSizeEx(file, &size) || size.QuadPart > 4 << 20) return 0;
    UCHAR *data = malloc((size_t)size.QuadPart + 1);
    if (data && ReadFile(file, data, size.LowPart, &got, NULL) && got == size.LowPart && BCryptHash(BCRYPT_SHA256_ALG_HANDLE, NULL, 0, data, got, sum, sizeof(sum)) >= 0) {
        for (int i = 0; i < 32; i++) sprintf_s(hex + i * 2, 3, "%02x", sum[i]);
        same = !strcmp(hex, BINK_FILE);
    }
    free(data);
    return same;
}

static int player_load(Player *p, const wchar_t *folder)
{
    const struct { const char *name; void *to; } want[] = {
        {"BinkSetSoundTrack", &p->sound_track}, {"BinkOpen", &p->open}, {"BinkGetFrameBuffersInfo", &p->memory_info}, {"BinkRegisterFrameBuffers", &p->memory_set},
        {"BinkDoFrame", &p->decode}, {"BinkNextFrame", &p->next}, {"BinkGoto", &p->go_to}, {"BinkClose", &p->close}, {"BinkFreeGlobals", &p->free_all},
    };
    wchar_t path[PATH_ROOM];
    if (_snwprintf_s(path, _countof(path), _TRUNCATE, L"%s\\bink2w64.dll", folder) < 0) return 0;
    const HANDLE file = CreateFileW(path, GENERIC_READ, FILE_SHARE_READ, NULL, OPEN_EXISTING, 0, NULL); // (open until it is loaded, so that nobody changes it between)
    if (file == INVALID_HANDLE_VALUE) return 0;
    if (player_known(file)) p->dll = LoadLibraryExW(path, NULL, LOAD_LIBRARY_SEARCH_SYSTEM32); // (what it needs comes from Windows, never from the folder of the game)
    CloseHandle(file);
    for (int i = 0; p->dll && i < _countof(want); i++) {
        const FARPROC f = GetProcAddress(p->dll, want[i].name);
        if (!f) { FreeLibrary(p->dll); p->dll = NULL; }
        memcpy(want[i].to, &f, sizeof(f));
    }
    return p->dll != NULL;
}

// ---- pictures -----------------------------------------------------------------------------------

typedef struct { int n, taps, *first; int16_t *weight; } Sieve; // for each pixel of a line: the pixels of the film's line it is made of; the weights add up to 256

static void sieve_free(Sieve *s) { free(s->first); free(s->weight); memset(s, 0, sizeof(*s)); }

static int sieve_make(Sieve *s, int n, double from, double length, int size) // n pixels from this part of a line of `size`
{
    const double step = length / n, reach = max(1.0, step);
    sieve_free(s);
    s->n = n;
    s->taps = ((int)ceil(2 * reach) + 8) / 8 * 8;
    s->first = malloc(n * sizeof(*s->first));
    s->weight = calloc((size_t)n * s->taps, sizeof(*s->weight));
    if (!s->first || !s->weight) { sieve_free(s); return 0; }
    for (int i = 0; i < n; i++) {
        const double centre = from + (i + 0.5) * step;
        const int first = max(0, min(size - 1, (int)floor(centre - reach + 0.5)));
        int16_t *w = s->weight + (size_t)i * s->taps;
        double sum = 0;
        int rest = 256, best = 0;
        for (int k = 0; k < s->taps; k++) if (first + k < size) sum += max(0, 1 - fabs(first + k + 0.5 - centre) / reach);
        for (int k = 0; k < s->taps && sum > 0; k++) {
            if (first + k < size) w[k] = (int16_t)(max(0, 1 - fabs(first + k + 0.5 - centre) / reach) / sum * 256);
            rest -= w[k];
            if (w[k] > w[best]) best = k;
        }
        w[best] = (int16_t)(w[best] + rest);
        s->first[i] = first;
    }
    return 1;
}

enum { LINE = 2048, SPARE = 64 }; // pixels of a line of the film at most, and so many more bytes may be read behind one

static void shrink(const BinkPlane *from, const Sieve *across, const Sieve *down, uint8_t *to, int row)
{
    __declspec(align(16)) uint16_t sum[LINE + SPARE];
    __declspec(align(16)) uint8_t line[LINE + SPARE];
    const __m128i none = _mm_setzero_si128(), half = _mm_set1_epi16(128);
    const int left = across->first[0] & ~15, right = min(LINE, across->first[across->n - 1] + across->taps);
    memset(line, 0, sizeof(line));
    for (int y = 0; y < down->n; y++, to += row) {
        for (int x = left; x < right; x += 16) _mm_store_si128((__m128i *)(sum + x), half), _mm_store_si128((__m128i *)(sum + x + 8), half);
        for (int k = 0; k < down->taps; k++) {
            const int weight = down->weight[y * down->taps + k];
            if (!weight) continue;
            const uint8_t *p = from->data + (size_t)(down->first[y] + k) * from->row;
            const __m128i w = _mm_set1_epi16((short)weight);
            for (int x = left; x < right; x += 16) {
                const __m128i v = _mm_loadu_si128((const __m128i *)(p + x));
                __m128i *s = (__m128i *)(sum + x);
                _mm_store_si128(s, _mm_add_epi16(_mm_load_si128(s), _mm_mullo_epi16(_mm_unpacklo_epi8(v, none), w)));
                _mm_store_si128(s + 1, _mm_add_epi16(_mm_load_si128(s + 1), _mm_mullo_epi16(_mm_unpackhi_epi8(v, none), w)));
            }
        }
        for (int x = left; x < right; x += 16) _mm_store_si128((__m128i *)(line + x), _mm_packus_epi16(_mm_srli_epi16(_mm_load_si128((__m128i *)(sum + x)), 8), _mm_srli_epi16(_mm_load_si128((__m128i *)(sum + x + 8)), 8)));
        const int16_t *w = across->weight;
        for (int x = 0; x < across->n; x++) {
            const uint8_t *p = line + across->first[x];
            __m128i all = none;
            for (int k = 0; k < across->taps; k += 8, w += 8) all = _mm_add_epi32(all, _mm_madd_epi16(_mm_unpacklo_epi8(_mm_loadl_epi64((const __m128i *)(p + k)), none), _mm_loadu_si128((const __m128i *)w)));
            all = _mm_add_epi32(all, _mm_shuffle_epi32(all, 0x4E));
            all = _mm_add_epi32(all, _mm_shuffle_epi32(all, 0xB1));
            to[x] = (uint8_t)((_mm_cvtsi128_si32(all) + 128) >> 8);
        }
    }
}

// Brightness (16 to 235) and two colours (128 is none) of half the size, as in television, to blue, green, red, 0. n: a multiple of 8.
static void to_colours(const uint8_t *bright, const uint8_t *red, const uint8_t *blue, uint32_t *out, int n)
{
#define TIMES(c) _mm_set1_epi16((short)((c) * 8192 + 0.5)) // (<< 7, then this and >> 16: four bits behind the point are left)
    const __m128i none = _mm_setzero_si128(), low = _mm_set1_epi16(16), middle = _mm_set1_epi16(128), half = _mm_set1_epi16(8);
    for (int x = 0; x < n; x += 8) {
        const __m128i y = _mm_add_epi16(half, _mm_mulhi_epi16(_mm_slli_epi16(_mm_sub_epi16(_mm_unpacklo_epi8(_mm_loadl_epi64((const __m128i *)(bright + x)), none), low), 7), TIMES(1.164)));
        __m128i r = _mm_cvtsi32_si128(*(const int *)(red + x / 2)), b = _mm_cvtsi32_si128(*(const int *)(blue + x / 2));
        r = _mm_slli_epi16(_mm_sub_epi16(_mm_unpacklo_epi8(_mm_unpacklo_epi8(r, r), none), middle), 7);
        b = _mm_slli_epi16(_mm_sub_epi16(_mm_unpacklo_epi8(_mm_unpacklo_epi8(b, b), none), middle), 7);
        const __m128i R = _mm_srai_epi16(_mm_add_epi16(y, _mm_mulhi_epi16(r, TIMES(1.596))), 4), B = _mm_srai_epi16(_mm_add_epi16(y, _mm_mulhi_epi16(b, TIMES(2.018))), 4);
        const __m128i G = _mm_srai_epi16(_mm_sub_epi16(y, _mm_add_epi16(_mm_mulhi_epi16(r, TIMES(0.813)), _mm_mulhi_epi16(b, TIMES(0.391)))), 4);
        const __m128i bg = _mm_unpacklo_epi8(_mm_packus_epi16(B, B), _mm_packus_epi16(G, G)), r0 = _mm_unpacklo_epi8(_mm_packus_epi16(R, R), none);
        _mm_storeu_si128((__m128i *)(out + x), _mm_unpacklo_epi16(bg, r0));
        _mm_storeu_si128((__m128i *)(out + x + 4), _mm_unpackhi_epi16(bg, r0));
    }
#undef TIMES
}

// One place in the window with all the pictures of its size. Every line has `row` pixels, a multiple of 16.
typedef struct {
    RECT at;
    COLORREF under;
    int wide, high, row;
    uint32_t *ground;
    uint16_t *open;            // 0 to 1028, for lay_over
    uint32_t *film, *before;   // the picture of the film, and what was there before it
    uint32_t *made, *shown;    // the one that is made now, and the finished one
    uint8_t *part[3];          // brightness, red, blue
    void *memory;
} Stage;

static Stage *stage_new(const FilmPlace *p)
{
    Stage *s = calloc(1, sizeof(*s));
    if (!s) return NULL;
    s->at = p->at, s->under = p->under;
    s->wide = p->at.right - p->at.left, s->high = p->at.bottom - p->at.top, s->row = (s->wide + 15) / 16 * 16;
    const size_t all = (size_t)s->row * (s->high + 1);
    uint32_t *m = s->memory = _aligned_malloc(all * 26, 16);
    if (!m) { free(s); return NULL; }
    memset(m, 0, all * 26);
    s->ground = m, s->film = m + all, s->before = m + 2 * all, s->made = m + 3 * all, s->shown = m + 4 * all;
    s->open = (uint16_t *)(m + 5 * all);
    s->part[0] = (uint8_t *)(s->open + all), s->part[1] = s->part[0] + all, s->part[2] = s->part[1] + all / 2;
    for (int y = 0; y < s->high; y++) for (int x = 0; x < s->wide; x++) {
        s->ground[y * s->row + x] = p->ground[y * s->wide + x];
        s->open[y * s->row + x] = (uint16_t)((p->open[y * s->wide + x] * 1028 + 127) / 255);
    }
    return s;
}

static void stage_free(Stage *s) { if (s) { _aligned_free(s->memory); free(s); } }

static int same_place(const Stage *a, const Stage *b) { return EqualRect(&a->at, &b->at) && a->under == b->under; }

static void stage_takes(Stage *s, const Stage *from) // only what stands over the film is new: another title
{
    const size_t all = (size_t)s->row * (s->high + 1);
    memcpy(s->ground, from->ground, all * sizeof(*s->ground)), memcpy(s->open, from->open, all * sizeof(*s->open));
}

// out = ground + open * (film - under), so that whatever stands in front of the film stays as it is. Two films at once while one of them goes.
static void lay_over(const Stage *s, uint32_t *out, int film, int before) // how much of each, 0 to 255, together not more than 255
{
    const __m128i none = _mm_setzero_si128(), a = _mm_set1_epi16((short)(film * 128)), b = _mm_set1_epi16((short)(before * 128));
    const __m128i under = _mm_unpacklo_epi8(_mm_set1_epi32(GetRValue(s->under) << 16 | GetGValue(s->under) << 8 | GetBValue(s->under)), none);
    for (int i = 0, n = s->row * s->high; i < n; i += 2) {
        __m128i open = _mm_cvtsi32_si128(*(const int *)(s->open + i));
        open = _mm_unpacklo_epi16(open, open), open = _mm_unpacklo_epi32(open, open);
        __m128i d = _mm_mulhi_epi16(_mm_slli_epi16(_mm_sub_epi16(_mm_unpacklo_epi8(_mm_loadl_epi64((const __m128i *)(s->film + i)), none), under), 7), a);
        if (before) d = _mm_add_epi16(d, _mm_mulhi_epi16(_mm_slli_epi16(_mm_sub_epi16(_mm_unpacklo_epi8(_mm_loadl_epi64((const __m128i *)(s->before + i)), none), under), 7), b));
        const __m128i ground = _mm_unpacklo_epi8(_mm_loadl_epi64((const __m128i *)(s->ground + i)), none);
        _mm_storel_epi64((__m128i *)(out + i), _mm_packus_epi16(_mm_add_epi16(ground, _mm_mulhi_epi16(d, open)), none));
    }
}

// ---- the thread ---------------------------------------------------------------------------------

typedef struct {
    HANDLE thread, wake;
    SRWLOCK lock;              // for all below
    HWND window;
    UINT message;
    int told;                  // the window has not fetched the last picture yet
    wchar_t folder[PATH_ROOM];
    char map[64];
    int order;                 // another number for each film that is asked for
    int still, hold, quit;
    Stage *next;               // a new place, for the thread to take
    Stage *stage;              // the thread's own; the window only draws `shown` of it
    int drawn;                 // there is a picture in it
    int plays;                 // and it is one of this map
    int late;                  // the thread waits for the disk and has not taken the new words in time: no picture with the old ones
    LONG gone;                 // the thread, or the window, is done with all this: the second one frees it
} Show;

typedef struct { // what only the thread knows
    Show *show;
    Player player;
    wchar_t folder[PATH_ROOM]; // where the player is from, or could not be loaded from
    HANDLE file;
    Bink *bink;
    BinkMemory memory;
    uint8_t *planes;
    Sieve across, down, colour_across, colour_down;
    Stage *stage;
    uint32_t from, to, at;     // the part that plays, and the picture that was decoded last, counted from 1
    double began;              // when the picture `from` was due, in ms
    int plays;                 // it has come to `from`
    int again;                 // this is the same film from its beginning
    int film, before;          // how much is seen of each, 0 to 255
    double film_since, before_since;
} Reel;

enum { GOES = 220, COMES = 380, QUIET = 160, AT_ONCE = 10 }; // ms: a film fades out, fades in; a pause in the choosing; work between two looks at the orders
#define PICTURE (1000 / 24.0) // ms each one stays. The films were made for 30 a second: a little slower is calmer next to a list, and costs less.

static double clock_ms(void)
{
    static LARGE_INTEGER per_second;
    LARGE_INTEGER now;
    if (!per_second.QuadPart) QueryPerformanceFrequency(&per_second);
    QueryPerformanceCounter(&now);
    return now.QuadPart * 1000.0 / per_second.QuadPart;
}

static void reel_close(Reel *r)
{
    if (r->bink) r->player.close(r->bink);
    r->bink = NULL;
    if (r->file) CloseHandle(r->file);
    r->file = NULL;
    _aligned_free(r->planes);
    r->planes = NULL;
    r->plays = r->again = 0;
}

static void player_drop(Reel *r)
{
    if (r->player.used) r->player.free_all(); // (it crashes when there was no film)
    if (r->player.dll) FreeLibrary(r->player.dll);
    memset(&r->player, 0, sizeof(r->player));
    r->folder[0] = 0;
}

static int reel_sieves(Reel *r) // so much of the film that it fills the place, a little above the middle: there are the faces
{
    const Stage *s = r->stage;
    const double by = max((double)s->wide / r->bink->wide, (double)s->high / r->bink->high), w = s->wide / by, h = s->high / by, x = (r->bink->wide - w) / 2, y = (r->bink->high - h) * 0.42;
    const int cw = (s->wide + 1) / 2, ch = (s->high + 1) / 2;
    return sieve_make(&r->across, s->wide, x, w, r->bink->wide) && sieve_make(&r->down, s->high, y, h, r->bink->high)
        && sieve_make(&r->colour_across, cw, x / 2, w / 2 * cw * 2 / s->wide, r->bink->wide / 2) && sieve_make(&r->colour_down, ch, y / 2, h / 2 * ch * 2 / s->high, r->bink->high / 2);
}

static int reel_open(Reel *r, const wchar_t *folder, const char *map)
{
    enum { GUARD = 1 << 16 }; // around each part of a picture, for a file that is broken in a way we do not see
    FilmHead h;
    const int part = film_part(map) - 1;
    if (part < 0) return 0;
    if (wcscmp(folder, r->folder)) {
        player_drop(r);
        wcscpy_s(r->folder, _countof(r->folder), folder);
        player_load(&r->player, folder);
    }
    if (!r->player.dll) return 0;
    r->file = film_open_file(folder, map);
    if (r->file == INVALID_HANDLE_VALUE) r->file = NULL;
    if (!r->file || !film_good(r->file, &h)) { reel_close(r); return 0; }
    r->player.sound_track(0, NULL);
    r->bink = r->player.open(r->file, BINK_OUR_MEMORY | BINK_CHOSEN_SOUND | BINK_OPEN_FILE | BINK_NO_THREAD);
    if (r->bink) r->player.used = 1;
    if (!r->bink || r->bink->wide != h.wide || r->bink->high != h.high || r->bink->pictures != h.pictures) { reel_close(r); return 0; }
    BinkMemory *m = &r->memory;
    memset(m, 0, sizeof(*m));
    r->player.memory_info(r->bink, m);
    if (m->count < 1 || m->count > 2 || m->wide < h.wide || m->wide > LINE || m->high < h.high || m->high > LINE || m->colour_wide < h.wide / 2 || m->colour_wide > LINE / 2 || m->colour_high < h.high / 2 || m->colour_high > LINE / 2) { reel_close(r); return 0; }
    const size_t one = (size_t)m->wide * m->high + GUARD, colour = (size_t)m->colour_wide * m->colour_high + GUARD, both = one + 2 * colour;
    uint8_t *p = r->planes = _aligned_malloc(2 * both + GUARD, 128);
    if (!p) { reel_close(r); return 0; }
    memset(p, 0, 2 * both + GUARD);
    p += GUARD;
    for (int i = 0; i < 2; i++) for (int k = 0; k < 3; k++) {
        m->plane[i][k] = (BinkPlane){1, p, k ? m->colour_wide : m->wide};
        p += k ? colour : one;
    }
    r->player.memory_set(r->bink, m);
    const uint32_t last = h.pictures - 1, from = (uint32_t)((uint64_t)film_parts[part].from * h.rate / h.div) + 1, to = (uint32_t)((uint64_t)film_parts[part].to * h.rate / h.div);
    const int fits = from < last; // (another cut of the film: then all of it)
    r->from = fits ? from : 1, r->to = fits ? min(to, last) : last, r->at = 0;
    if (!reel_sieves(r)) { reel_close(r); return 0; }
    return 1;
}

static int reel_decode(Reel *r) // the next picture
{
    if (r->at) r->player.next(r->bink);
    r->player.decode(r->bink);
    r->at++;
    return !r->bink->read_error && r->memory.newest < 2;
}

static void reel_picture(Reel *r) // what was decoded last, in the size of the place
{
    const Stage *s = r->stage;
    const BinkPlane *p = r->memory.plane[r->memory.newest & 1];
    shrink(&p[0], &r->across, &r->down, s->part[0], s->row);
    shrink(&p[1], &r->colour_across, &r->colour_down, s->part[1], s->row / 2);
    shrink(&p[2], &r->colour_across, &r->colour_down, s->part[2], s->row / 2);
    for (int y = 0; y < s->high; y++) to_colours(s->part[0] + y * s->row, s->part[1] + y / 2 * (s->row / 2), s->part[2] + y / 2 * (s->row / 2), s->film + y * s->row, s->row);
}

static void reel_keep(Reel *r) // what is seen now becomes what was there before
{
    const Stage *s = r->stage;
    if (s && r->film + r->before) {
        const uint32_t under = GetRValue(s->under) << 16 | GetGValue(s->under) << 8 | GetBValue(s->under);
        for (int i = 0, n = s->row * s->high; i < n; i++) {
            uint32_t out = 0;
            for (int k = 0; k < 24; k += 8) {
                const int u = under >> k & 255, a = (int)(s->film[i] >> k & 255) - u, b = (int)(s->before[i] >> k & 255) - u;
                out |= (uint32_t)(u + (a * r->film + b * r->before) / 255) << k;
            }
            s->before[i] = out;
        }
        r->before = 255;
    }
    r->film = 0;
}

static void reel_show(Reel *r) // makes the picture for the window and tells it
{
    Show *s = r->show;
    lay_over(r->stage, r->stage->made, r->film, r->before);
    AcquireSRWLockExclusive(&s->lock);
    uint32_t *made = r->stage->made;
    r->stage->made = r->stage->shown, r->stage->shown = made;
    s->drawn = r->film + r->before > 0 && (!s->next || (!s->late && same_place(s->next, r->stage))); // (else the window has another size already)
    s->plays = r->plays && r->film > 0;
    const int tell = !s->told && !s->quit;
    if (tell) s->told = 1;
    ReleaseSRWLockExclusive(&s->lock);
    if (tell) PostMessageW(s->window, s->message, 0, 0);
}

static int level(double since, double now, int ms) { return now <= since ? 0 : now >= since + ms ? 255 : (int)((now - since) * 255 / ms); }

static void film_work(Reel *r)
{
    Show *s = r->show;
    wchar_t folder[PATH_ROOM] = L"";
    char map[64] = "";
    int order = 0, still = 0, wanted = 0;
    double asked = -1e9, open_at = 0;
    HANDLE wait[2] = {s->wake, CreateWaitableTimerExW(NULL, NULL, CREATE_WAITABLE_TIMER_HIGH_RESOLUTION, TIMER_ALL_ACCESS)}; // the usual ones are up to 16 ms late
    if (!wait[1]) wait[1] = CreateWaitableTimerW(NULL, FALSE, NULL); // (Windows before 2018)
    for (;;) {
        double now = clock_ms();
        int fresh = 0; // there is something new to show
        AcquireSRWLockExclusive(&s->lock);
        const int quit = s->quit, hold = s->hold, other = s->order != order;
        Stage *old = NULL, *words = NULL;
        if (s->next && r->stage && same_place(s->next, r->stage)) words = s->next, s->next = NULL, fresh = 1;
        else if (s->next) old = r->stage, r->stage = s->stage = s->next, s->next = NULL, s->drawn = 0, fresh = 1;
        if (!s->next) s->late = 0;
        if (other) order = s->order, still = s->still, wcscpy_s(folder, _countof(folder), s->folder), strcpy_s(map, sizeof(map), s->map);
        ReleaseSRWLockExclusive(&s->lock);
        if (words) stage_takes(r->stage, words), stage_free(words);
        if (old) {
            stage_free(old);
            r->before = 0;
            if (r->again) r->again = 0, r->film = 0;
            if (r->bink && !reel_sieves(r)) reel_close(r);
            if (r->bink && r->plays) reel_picture(r);
        }
        if (quit) break;
        if (other) {
            reel_keep(r);
            reel_close(r);
            r->before_since = now;
            wanted = 1, open_at = now - asked < 2 * QUIET ? now + QUIET : now; // the arrow key held down: only the last one is opened
            asked = now;
        }
        if (wanted && now >= open_at) {
            if (fresh && r->stage) reel_show(r), fresh = 0; // (the disk can take long: first the new words)
            wanted = 0, reel_open(r, folder, map);
        }
        if (r->bink && !r->plays) { // to the place where it begins, without showing anything
            int good = 1;
            while (good && r->at < r->from && clock_ms() - now < AT_ONCE) good = reel_decode(r);
            if (!good) reel_close(r);
            else if (r->at >= r->from) {
                reel_picture(r);
                r->plays = fresh = 1, r->began = r->film_since = now = clock_ms();
            }
        } else if (r->bink && !still) {
            const uint32_t due = r->from + (uint32_t)((now - r->began) / PICTURE);
            int good = 1;
            const uint32_t was = r->at;
            for (int n = 0; good && r->at < due && r->at < r->to && n < 3; n++) good = reel_decode(r);
            if (r->at + 3 < due && r->at < r->to) r->began = now - (r->at - r->from) * PICTURE; // this PC has other things to do: go on from here
            if (!good) reel_keep(r), reel_close(r), r->before_since = now, fresh = 1; // the disk or the file is broken
            else if (r->at != was) reel_picture(r), fresh = 1;
            if (r->bink && r->at >= r->to) { // the last picture stays until the first one is there again
                reel_keep(r);
                r->player.go_to(r->bink, 1, 1);
                r->at = 0, r->plays = 0, r->again = 1;
            }
        }
        const int film = r->plays ? still ? 255 : level(r->film_since, now, COMES) : 0;
        const int before = !r->before || still ? 0 : r->again ? 255 - film : 255 - level(r->before_since, now, GOES);
        if (film != r->film || before != r->before) r->film = min(film, 255 - before), r->before = before, fresh = 1;
        if (fresh && r->stage) reel_show(r);

        const int fades = r->before || (r->plays && r->film < 255);
        double next = 1e18; // when there is something to do again
        if (r->bink && !r->plays) next = now;
        else if (r->bink && !still && !hold) next = r->began + (r->at + 1 - r->from) * PICTURE;
        if (fades) next = min(next, now + 33);
        if (wanted) next = min(next, max(open_at, now + 1));
        if (next > 1e17) WaitForSingleObject(s->wake, INFINITE);
        else if (next > (now = clock_ms())) {
            const LARGE_INTEGER in = {.QuadPart = -(LONGLONG)((next - now) * 10000) - 1};
            if (wait[1] && SetWaitableTimer(wait[1], &in, 0, NULL, NULL, FALSE)) WaitForMultipleObjects(2, wait, FALSE, 1000);
            else WaitForSingleObject(s->wake, (DWORD)(next - now) + 1);
        }
        if (hold && r->plays) r->began = clock_ms() - (r->at - r->from) * PICTURE; // it goes on where it stood
    }
    if (wait[1]) CloseHandle(wait[1]);
}

static volatile LONG film_crashed; // then there are no films until the program is started again
static SRWLOCK one_at_a_time = SRWLOCK_INIT; // for a thread that uses the player

static void show_free(Show *s)
{
    if (s->wake) CloseHandle(s->wake);
    stage_free(s->next);
    stage_free(s->stage);
    free(s);
}

static DWORD WINAPI film_thread(void *data)
{
    Show *s = data;
    Reel r = {.show = s};
    SetThreadPriority(GetCurrentThread(), THREAD_PRIORITY_BELOW_NORMAL);
    while (!TryAcquireSRWLockExclusive(&one_at_a_time)) { // the last one still waits for a slow disk
        WaitForSingleObject(s->wake, 20);
        AcquireSRWLockExclusive(&s->lock);
        const int quit = s->quit;
        ReleaseSRWLockExclusive(&s->lock);
        if (!quit) continue;
        if (InterlockedIncrement(&s->gone) == 2) show_free(s);
        return 0;
    }
    __try {
        if (!film_crashed) film_work(&r);
        reel_close(&r);
        player_drop(&r);
    } __except (EXCEPTION_EXECUTE_HANDLER) { // in the player: nothing of it is touched again, only the file is let go
        InterlockedExchange(&film_crashed, 1);
        if (r.file) CloseHandle(r.file);
        AcquireSRWLockExclusive(&s->lock);
        s->drawn = 0;
        ReleaseSRWLockExclusive(&s->lock);
        PostMessageW(s->window, s->message, 0, 0);
    }
    ReleaseSRWLockExclusive(&one_at_a_time);
    sieve_free(&r.across), sieve_free(&r.down), sieve_free(&r.colour_across), sieve_free(&r.colour_down);
    if (InterlockedIncrement(&s->gone) == 2) show_free(s);
    return 0;
}

// ---- for the window -----------------------------------------------------------------------------

static Show *show;
static FilmPlace spot; // the pictures in it are ours

enum { REST = 120 };      // of 255: how bright the last picture stays
static Stage *rest;       // with the last picture of the film that was closed
static char rest_map[64];

static void rest_free(void) { stage_free(rest), rest = NULL; }

int film_place(const FilmPlace *place)
{
    const size_t n = (size_t)(place->at.right - place->at.left) * (place->at.bottom - place->at.top);
    if (spot.ground && EqualRect(&spot.at, &place->at) && spot.under == place->under && !memcmp(spot.ground, place->ground, n * sizeof(*spot.ground)) && !memcmp(spot.open, place->open, n)) return 0; // (Windows often says that settings have changed: the film goes on)
    uint32_t *ground = malloc(n * sizeof(*ground));
    uint8_t *open = malloc(n);
    free((void *)spot.ground), free((void *)spot.open);
    spot = *place, spot.ground = ground, spot.open = open;
    if (!ground || !open) { free(ground), free(open), spot.ground = NULL, spot.open = NULL; film_close(); rest_free(); return 1; }
    memcpy(ground, place->ground, n * sizeof(*ground)), memcpy(open, place->open, n);
    if (!show && !rest) return 1;
    Stage *stage = stage_new(&spot);
    if (rest && stage && same_place(rest, stage)) stage_takes(rest, stage), lay_over(rest, rest->shown, REST, 0);
    else rest_free();
    if (!show) { stage_free(stage); return 1; }
    AcquireSRWLockExclusive(&show->lock);
    Stage *unused = show->next;
    show->next = stage;
    if (!stage || !show->stage || !same_place(stage, show->stage)) show->drawn = 0;
    ReleaseSRWLockExclusive(&show->lock);
    stage_free(unused);
    SetEvent(show->wake);
    return 1;
}

void film_play(HWND window, UINT message, const wchar_t *folder, const char *map, int still)
{
    if (film_crashed || !spot.ground) return;
    if (show && !strcmp(show->map, map) && !wcscmp(show->folder, folder) && show->still == still) return;
    rest_free();
    if (!show) {
        if ((show = calloc(1, sizeof(*show))) == NULL) return;
        InitializeSRWLock(&show->lock);
        show->window = window, show->message = message;
        show->next = stage_new(&spot);
        show->wake = CreateEventW(NULL, FALSE, FALSE, NULL);
    }
    AcquireSRWLockExclusive(&show->lock);
    wcscpy_s(show->folder, _countof(show->folder), folder);
    strcpy_s(show->map, sizeof(show->map), map);
    show->still = still;
    show->order++;
    ReleaseSRWLockExclusive(&show->lock);
    if (!show->thread && show->next && show->wake) show->thread = CreateThread(NULL, 0, film_thread, show, 0, NULL);
    if (show->thread) SetEvent(show->wake);
    else film_close();
}

void film_hold(int on)
{
    if (!show || show->hold == on) return;
    AcquireSRWLockExclusive(&show->lock);
    show->hold = on;
    ReleaseSRWLockExclusive(&show->lock);
    SetEvent(show->wake);
}

int film_close(void)
{
    Show *s = show;
    if (!s) return 0;
    show = NULL;
    AcquireSRWLockExclusive(&s->lock);
    s->quit = 1;
    ReleaseSRWLockExclusive(&s->lock);
    if (s->thread) {
        SetEvent(s->wake);
        const DWORD ended = WaitForSingleObject(s->thread, 700); // it looks at its orders every few ms
        CloseHandle(s->thread);
        if (ended != WAIT_OBJECT_0 && InterlockedIncrement(&s->gone) < 2) return 1; // a disk that does not answer: the thread ends when it does, and tidies up
        if (ended == WAIT_OBJECT_0 && s->drawn && s->plays && s->stage) {
            rest_free();
            rest = s->stage, s->stage = NULL;
            strcpy_s(rest_map, sizeof(rest_map), s->map);
            lay_over(rest, rest->shown, REST, 0);
        }
    }
    show_free(s);
    return 1;
}

static void stage_draw(const Stage *s, HDC dc)
{
    const BITMAPINFO how = {.bmiHeader = {.biSize = sizeof(BITMAPINFOHEADER), .biWidth = s->row, .biHeight = -s->high, .biPlanes = 1, .biBitCount = 32}};
    SetDIBitsToDevice(dc, s->at.left, s->at.top, s->wide, s->high, 0, 0, 0, s->high, s->shown, &how, DIB_RGB_COLORS);
}

int film_late(void)
{
    if (!show) return 0;
    AcquireSRWLockExclusive(&show->lock);
    const int late = show->next && show->drawn;
    if (late) show->late = 1, show->drawn = 0;
    ReleaseSRWLockExclusive(&show->lock);
    return late;
}

int film_draw(HDC dc)
{
    if (!show) return 0;
    AcquireSRWLockExclusive(&show->lock);
    const int drawn = show->drawn;
    show->told = 0;
    if (drawn) stage_draw(show->stage, dc);
    ReleaseSRWLockExclusive(&show->lock);
    return drawn;
}

int film_rest(HDC dc, const char *map)
{
    if (show || !rest || strcmp(rest_map, map)) return 0;
    stage_draw(rest, dc);
    return 1;
}

void film_end(void)
{
    film_close();
    rest_free();
    free((void *)spot.ground), free((void *)spot.open);
    memset(&spot, 0, sizeof(spot));
}
