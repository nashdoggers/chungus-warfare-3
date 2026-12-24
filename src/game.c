#include "game.h"

#include <windows.h>
#include <bcrypt.h>
#include <stdio.h>
#include <string.h>

#include "log.h"
#include "x64len.h"

static const struct {
    const char *name;
    uint32_t rva;
    const char *bytes;
} table[GAME_ADDRESS_COUNT] = {
#define X(name, rva, bytes, note) {#name, rva, bytes},
    GAME_ADDRESSES(X)
#undef X
};
static void *resolved[GAME_ADDRESS_COUNT];

static int file_sha256(const wchar_t *path, char hex[65], LONGLONG *size)
{
    typedef LONG(WINAPI * hash_t)(BCRYPT_ALG_HANDLE, PUCHAR, ULONG, PUCHAR, ULONG, PUCHAR, ULONG);
    int ok = 0;
    HANDLE f = CreateFileW(path, GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE, NULL, OPEN_EXISTING, 0, NULL);
    if (f == INVALID_HANDLE_VALUE) return 0;
    LARGE_INTEGER n = {0};
    GetFileSizeEx(f, &n);
    *size = n.QuadPart;
    HANDLE map = n.QuadPart > 0 && n.QuadPart < 0x10000000 ? CreateFileMappingW(f, NULL, PAGE_READONLY, 0, 0, NULL) : NULL;
    void *data = map ? MapViewOfFile(map, FILE_MAP_READ, 0, 0, 0) : NULL;
    HMODULE lib = LoadLibraryExW(L"bcrypt.dll", NULL, LOAD_LIBRARY_SEARCH_SYSTEM32);
    hash_t hash = lib ? (hash_t)(void *)GetProcAddress(lib, "BCryptHash") : NULL;
    UCHAR digest[32];
    if (data && hash && hash(BCRYPT_SHA256_ALG_HANDLE, NULL, 0, data, (ULONG)n.QuadPart, digest, sizeof(digest)) == 0) {
        for (int i = 0; i < 32; i++) sprintf_s(hex + i * 2, 3, "%02x", digest[i]);
        ok = 1;
    }
    if (lib) FreeLibrary(lib);
    if (data) UnmapViewOfFile(data);
    if (map) CloseHandle(map);
    CloseHandle(f);
    return ok;
}

int game_check_build(char *why, size_t why_size)
{
    const uint8_t *exe = (const uint8_t *)GetModuleHandleW(NULL);
    const IMAGE_NT_HEADERS64 *nt = (const IMAGE_NT_HEADERS64 *)(exe + ((const IMAGE_DOS_HEADER *)exe)->e_lfanew);
    if (nt->FileHeader.TimeDateStamp != GAME_TIMESTAMP || nt->OptionalHeader.SizeOfImage != GAME_IMAGE_SIZE) {
        _snprintf_s(why, why_size, _TRUNCATE, "header timestamp 0x%08lx, image size 0x%lx", nt->FileHeader.TimeDateStamp,
                    nt->OptionalHeader.SizeOfImage);
        return 0;
    }
    wchar_t path[MAX_PATH * 2];
    const DWORD n = GetModuleFileNameW(NULL, path, ARRAYSIZE(path));
    char hex[65] = "unreadable";
    LONGLONG size = 0;
    if (!n || n >= ARRAYSIZE(path) || !file_sha256(path, hex, &size) || size != GAME_FILE_SIZE || strcmp(hex, GAME_SHA256) != 0) {
        _snprintf_s(why, why_size, _TRUNCATE, "file size %lld, SHA-256 %s", size, hex);
        return 0;
    }
    return 1;
}

// The game's code as it was before our hooks, so an address can still be checked after a part has hooked it.
static const uint8_t *clean_code;
static uint32_t code_start, code_end;

static void keep_clean_code(const uint8_t *exe)
{
    const IMAGE_NT_HEADERS64 *nt = (const IMAGE_NT_HEADERS64 *)(exe + ((const IMAGE_DOS_HEADER *)exe)->e_lfanew);
    const IMAGE_SECTION_HEADER *s = IMAGE_FIRST_SECTION(nt);
    for (int i = 0; i < nt->FileHeader.NumberOfSections; i++, s++) {
        if (memcmp(s->Name, ".text", 6) != 0) continue;
        uint8_t *copy = VirtualAlloc(NULL, s->Misc.VirtualSize, MEM_COMMIT | MEM_RESERVE, PAGE_READWRITE);
        if (!copy) return;
        memcpy(copy, exe + s->VirtualAddress, s->Misc.VirtualSize);
        code_start = s->VirtualAddress;
        code_end = s->VirtualAddress + s->Misc.VirtualSize;
        clean_code = copy;
        return;
    }
}

// Where to read n bytes at rva: the clean copy for code, the running game for the rest. NULL outside of the exe.
static const uint8_t *readable(uint32_t rva, size_t n)
{
    const uint8_t *exe = (const uint8_t *)GetModuleHandleW(NULL);
    const IMAGE_NT_HEADERS64 *nt = (const IMAGE_NT_HEADERS64 *)(exe + ((const IMAGE_DOS_HEADER *)exe)->e_lfanew);
    if (!rva || (uint64_t)rva + n > nt->OptionalHeader.SizeOfImage) return NULL;
    return clean_code && rva >= code_start && rva + n <= code_end ? clean_code + (rva - code_start) : exe + rva;
}

int game_bytes_match(uint32_t rva, const char *pattern)
{
    if (!pattern || !*pattern) return 0; // an address without bytes to compare cannot be checked
    const uint8_t *p = readable(rva, strlen(pattern) / 3 + 1);
    if (!p) return 0;
    while (*pattern) {
        unsigned v;
        if (*pattern == ' ') { pattern++; continue; }
        if (!pattern[1]) return 0;
        if (pattern[0] == '?') v = *p;
        else if (sscanf_s(pattern, "%2x", &v) != 1) return 0;
        if (*p++ != v) return 0;
        pattern += 2;
    }
    return 1;
}

void *game_points_at(uint32_t rva)
{
    uint8_t *exe = (uint8_t *)GetModuleHandleW(NULL);
    const uint8_t *p = readable(rva, 15);
    X64Insn in;
    int32_t offset;
    if (!p || !x64_decode(p, 15, &in) || !in.rip_rel) return NULL;
    memcpy(&offset, p + in.disp_off, 4);
    const int64_t to = (int64_t)rva + in.len + offset;
    return to > 0 && to < 0xFFFFFFFF && readable((uint32_t)to, 1) ? exe + to : NULL;
}

void game_init(void)
{
    uint8_t *exe = (uint8_t *)GetModuleHandleW(NULL);
    int good = 0;
    keep_clean_code(exe);
    for (int i = 0; i < GAME_ADDRESS_COUNT; i++) {
        if (game_bytes_match(table[i].rva, table[i].bytes)) {
            resolved[i] = exe + table[i].rva;
            good++;
        } else {
            log_printf("game: %s at 0x%x does not look as expected, not used", table[i].name, table[i].rva);
        }
    }
    log_printf("game: %d of %d addresses confirmed", good, GAME_ADDRESS_COUNT);
}

void *game_address(int id) { return id >= 0 && id < GAME_ADDRESS_COUNT ? resolved[id] : NULL; }

void *game_data(int id) { return game_address(id) ? game_points_at(table[id].rva) : NULL; }
