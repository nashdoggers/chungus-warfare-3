// Tests of the core (mod.c) without the game: small stand-ins take the place of the game's functions.
#include "../mod.c"

static int failed, passed;
#define CHECK(c) do { if (c) passed++; else { failed++; printf("  FAILED line %d: %s\n", __LINE__, #c); } } while (0)

// ---- stand-ins for the game ---------------------------------------------------------------------

static char console[256];
static CommandBuffer buffer;
static void fake_add_text(int client, const char *text)
{
    CHECK(client == 0);
    strcat_s(console, sizeof(console), text);
    buffer.used += (int)strlen(text);
}

static const char *const choices[] = {"red", "green", NULL};
static dvar known[] = {
    {.name = "whole", .type = DVAR_INT, .current.i = 5},
    {.name = "choice", .type = DVAR_ENUM, .current.i = 1, .domain.e = {2, (const char **)choices}},
    {.name = "part", .type = DVAR_FLOAT, .current.f = 1.5f},
    {.name = "words", .type = DVAR_STRING, .current.s = "one two"},
    {.name = "yes", .type = DVAR_BOOL, .current.b = 1},
    {.name = "place", .type = DVAR_VEC3, .current.v = {1, 2.5f, -3}},
};
static dvar *fake_find(const char *name)
{
    for (int i = 0; i < ARRAYSIZE(known); i++)
        if (!_stricmp(known[i].name, name)) return &known[i];
    return NULL;
}
static void fake_set(const char *name, const char *text)
{
    dvar *d = fake_find(name);
    if (d && d->type == DVAR_INT) d->current.i = atoi(text);
    strcat_s(console, sizeof(console), name);
    strcat_s(console, sizeof(console), "=");
    strcat_s(console, sizeof(console), text);
    strcat_s(console, sizeof(console), ";");
}

static char error_text[256];
static int error_code;
static void fake_error(int code, const char *format, ...)
{
    va_list ap;
    va_start(ap, format);
    vsprintf_s(error_text, sizeof(error_text), format, ap);
    va_end(ap);
    error_code = code;
}

static void nothing(void) {}
static int installs, frame_calls, stops;
static void part_install(void) { installs++; }
static void part_frame(void) { frame_calls++; con_exec("from_part"); }
static void part_stop(void) { stops++; }
static const cw3_module mod_part = {"part", part_install, part_frame, part_stop}, mod_bare = {"bare", NULL, NULL, NULL};
const cw3_module *const cw3_modules[] = {&mod_part, &mod_bare, NULL};
void gates_stay_offline(void) {} // the real one is in gates.c

// ---- tests --------------------------------------------------------------------------------------

static void write_file(const wchar_t *name, const char *text)
{
    wchar_t path[MAX_PATH * 2];
    FILE *f = NULL;
    if (mod_path(path, ARRAYSIZE(path), name) && !_wfopen_s(&f, path, L"wb") && f) {
        fputs(text, f);
        fclose(f);
    }
}

static const char *read_file(const wchar_t *name)
{
    static char text[8192];
    wchar_t path[MAX_PATH * 2];
    FILE *f = NULL;
    text[0] = 0;
    if (mod_path(path, ARRAYSIZE(path), name) && !_wfopen_s(&f, path, L"rb") && f) {
        text[fread(text, 1, sizeof(text) - 1, f)] = 0;
        fclose(f);
    }
    return text;
}

static void test_settings(void)
{
    write_file(L"cw3.ini", "\xEF\xBB\xBFrole = host\r\n# port=1\r\n[part]\r\nport= 0x7121 \r\nmap=\r\nPeer =1.2.3.4:28960\r\nbad=12x\r\nno line end=1");
    SetEnvironmentVariableA("CW3_PLAYER_ID", "77");
    SetEnvironmentVariableA("CW3_ROLE", "join");
    read_ini();
    CHECK(!strcmp(cfg_str("role", "off"), "join")); // the environment wins
    CHECK(cfg_int("port", 1) == 0x7121);
    CHECK(!strcmp(cfg_str("peer", ""), "1.2.3.4:28960"));
    CHECK(!strcmp(cfg_str("map", "x"), ""));
    CHECK(cfg_int("player_id", 0) == 77);
    CHECK(cfg_int("bad", 9) == 9);
    CHECK(cfg_int("dev", 3) == 3 && !cfg_str("dev", NULL));
    CHECK(cfg_int("no line end", 0) == 1);
    const char *role = cfg_str("role", "off");
    SetEnvironmentVariableA("CW3_ROLE", "host");
    CHECK(cfg_str("ROLE", "off") == role && !strcmp(role, "join")); // stays as it was at the first look
    CHECK(wanted("all", "lan") && wanted("gates,lan", "lan") && wanted("gates, lan", "lan") && !wanted("none", "lan") && !wanted("lane,la", "lan"));
}

static void test_once(void)
{
    ini = NULL;
    write_file(L"cw3.ini", "role = host\r\n");
    read_ini();
    use_once();
    CHECK(strstr(read_file(L"cw3.ini"), "host")); // without once = 1 the file stays
    write_file(L"cw3.ini", "once = 1\r\nrole = join\r\n");
    read_ini();
    use_once();
    CHECK(!*read_file(L"cw3.ini") && strstr(read_file(L"cw3-last.ini"), "join"));
}

static __declspec(noinline) int target(void) { return buffer.size; }

static void test_addresses(void)
{
    const uint8_t *exe = (const uint8_t *)GetModuleHandleW(NULL), *code = (const uint8_t *)(void *)target;
    const uint32_t rva = (uint32_t)(code - exe);
    char bytes[32];
    sprintf_s(bytes, sizeof(bytes), "%02X ?? %02x", code[0], code[2]);
    CHECK(target() == 0);
    CHECK(game_at("target", rva, bytes) == code);
    sprintf_s(bytes, sizeof(bytes), "%02X %02X", code[0], (uint8_t)~code[1]);
    CHECK(!game_at("wrong bytes", rva, bytes));
    CHECK(!game_at("no bytes", rva, "") && !game_at("no bytes", rva, NULL) && !game_at("zero", 0, "4D") && !game_at("far away", 0xFFFFFFF0u, "00"));
    CHECK(game_data_at("buffer.size", rva, "8B 05") == (void *)&buffer.size); // mov eax,[rip+..]
    game_init(); // none of the game's addresses is in this program, but the clean copy of the code is taken here
    void *out;
    CHECK(hook_install("target", (void *)target, (void *)nothing, &out) == HOOK_OK && code[0] == 0xE9);
    CHECK(game_data_at("hooked", rva, "8B 05") == (void *)&buffer.size);
    CHECK(hook_remove((void *)target) == HOOK_OK);
}

static void test_game_settings(void)
{
    CHECK(!strcmp(dvar_get("whole"), "")); // not connected
    Dvar_FindVar = fake_find;
    Dvar_SetFromStringByName = fake_set;
    CHECK(!strcmp(dvar_get("Whole"), "5") && !strcmp(dvar_get("choice"), "green") && !strcmp(dvar_get("part"), "1.5"));
    CHECK(!strcmp(dvar_get("words"), "one two") && !strcmp(dvar_get("yes"), "1") && !strcmp(dvar_get("place"), "1 2.5 -3") && !strcmp(dvar_get("none"), ""));
    const char *a = dvar_get("whole"), *b = dvar_get("part");
    CHECK(!strcmp(a, "5") && !strcmp(b, "1.5"));
}

static DWORD WINAPI set_elsewhere(LPVOID unused) { (void)unused; dvar_set("whole", "8"); return 0; }

static void test_jobs(void)
{
    Cbuf_AddText = fake_add_text;
    command_buffer = &buffer;
    early_original = frame_original = nothing;
    con_exec("first");
    dvar_set("whole", "6");
    con_exec("second\n");
    dvar_set("new", "a b");
    CHECK(!*console);
    early();
    CHECK(!strcmp(console, "whole=6;new=a b;")); // settings early, console text not yet
    dvar_set("whole", "7"); // now at once
    CHECK(!strcmp(dvar_get("whole"), "7"));
    console[0] = 0;
    frame();
    CHECK(!*console && frames == 1); // the console is not there
    buffer.size = 16;
    frame();
    CHECK(!strcmp(console, "first\nsecond\n")); // a full buffer would lose the rest
    con_exec("third");
    frame();
    CHECK(!strcmp(console, "first\nsecond\n"));
    HANDLE t = CreateThread(NULL, 0, set_elsewhere, NULL, 0, NULL);
    if (t) { WaitForSingleObject(t, INFINITE); CloseHandle(t); }
    CHECK(!strcmp(dvar_get("whole"), "7"));
    buffer.used = 0;
    con_exec("a text that never fits in this buffer");
    con_exec("last");
    console[0] = 0;
    frame();
    CHECK(!strcmp(console, "third\nwhole=8;last\n") && frames == 4);
}

static void test_errors(void)
{
    Com_Error = fake_error;
    com_error(1, "\x15" "100%% of %s, %d %.1f", "it", 42, 1.5);
    CHECK(error_code == 1 && !strcmp(error_text, "\x15" "100% of it, 42 1.5"));
    com_error(2, "%s", "50% off %s %n"); // a text with % signs in it goes through as it is
    CHECK(error_code == 2 && !strcmp(error_text, "50% off %s %n"));
}

static void test_status(void)
{
    status_set("lan", "%s", "waiting");
    status_set("lan", "joined \"%d\"\\", 2);
    for (int i = 0; i < 1000; i++) status_set("noisy", "%d", i);
    write_status();
    const char *s = read_file(L"status.json");
    CHECK(strstr(s, "\"lan\": \"joined \\\"2\\\"\\\\\"") && strstr(s, "\"noisy\": \"999\"") && strstr(s, "\"frames\": \"4\"") && strstr(s, "\"game_error\": \"2: 50% off %s %n\""));
    CHECK(s[0] == '{' && !strcmp(s + strlen(s) - 3, "\n}\n") && !strstr(s, "waiting"));
}

static void test_start(void)
{
    // In a program that is not the game no hook goes in: the core must say so and install no part.
    core_start();
    CHECK(installs == 0 && active_count == 0);
    active[active_count++] = &mod_part;
    active[active_count++] = &mod_bare;
    Cbuf_AddText = fake_add_text;
    command_buffer = &buffer;
    frame_original = quit_original = nothing;
    buffer.used = 0;
    buffer.size = 256;
    console[0] = 0;
    frame();
    CHECK(frame_calls == 1 && !strcmp(console, "from_part\n")); // text from a part's frame runs in the same frame
    quit();
    quit();
    CHECK(stops == 1);
    CHECK(strstr(read_file(L"status.json"), "\"game\": \"quit\"") != NULL);
}

int main(void)
{
    printf("core\n");
    log_open();
    main_thread = GetCurrentThreadId();
    test_settings();
    test_once();
    test_addresses();
    test_game_settings();
    test_jobs();
    test_errors();
    test_status();
    test_start();
    printf("%d checks passed, %d failed\n", passed, failed);
    return failed != 0;
}
