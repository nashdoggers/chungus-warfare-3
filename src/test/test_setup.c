// Tests of the launcher without its window, in empty folders below a new one in %TEMP%: no game, no Steam. No program is started
// here: these stand-ins take the orders, and they also say which program "runs".
#include "../launcher/launcher.h"
#include <shellapi.h>
#include <tlhelp32.h>
static const wchar_t *running; // L"iw5sp.exe", L"iw5mp.exe" or NULL
static wchar_t started[1100];  // what would have been started
static BOOL first_program(void *entry)
{
    PROCESSENTRY32W *e = entry;
    if (!running) return FALSE;
    e->th32ProcessID = 0xFFFFFFF0; // there is none with this number, and one that cannot be asked where it is counts as ours
    return !wcscpy_s(e->szExeFile, MAX_PATH, running);
}
static int order(const wchar_t *what) { return !wcscpy_s(started, ARRAYSIZE(started), what); }
#define Process32FirstW(list, e) first_program(e)
#define Process32NextW(list, e) FALSE
#define ShellExecuteW(w, verb, what, a, b, c) (HINSTANCE)(INT_PTR)(order(what) ? 33 : 2)
#define CreateProcessW(exe, line, a, b, c, d, e, f, s, p) (memset(p, 0, sizeof(*(p))), order(exe))
#include "../launcher/setup.c"
#include "../launcher/network.c"
#include "../launcher/missions.c"
#include "../launcher/words.c"
#include "../launcher/film.c"

static int failed, passed;
#define CHECK(c) do { if (c) passed++; else { failed++; printf("  FAILED line %d: %s\n", __LINE__, #c); } } while (0)

static wchar_t root[PATH_ROOM];

static const wchar_t *at(const wchar_t *format, ...)
{
    static wchar_t ring[8][PATH_ROOM];
    static int n;
    wchar_t *out = ring[n++ % 8], name[PATH_ROOM];
    va_list ap;
    va_start(ap, format);
    _vsnwprintf_s(name, PATH_ROOM, _TRUNCATE, format, ap);
    va_end(ap);
    join(out, root, name);
    return out;
}

static void put(const wchar_t *path, const char *text) // with all folders on the way
{
    wchar_t p[PATH_ROOM];
    wcscpy_s(p, PATH_ROOM, path);
    for (wchar_t *s = p + wcslen(root) + 1; *s; s++) if (*s == L'\\') { *s = 0; CreateDirectoryW(p, NULL); *s = L'\\'; }
    CHECK(write_file(path, text, strlen(text)));
}

static int same(const wchar_t *path, const char *text)
{
    char *is = read_file(path, NULL);
    const int ok = is ? text && !strcmp(is, text) : !text;
    free(is);
    return ok;
}

static void package(const wchar_t *name, const char *version, const char *const *files) // path, text, path, text, ..., NULL
{
    char list[2048], sum[65];
    int n = sprintf_s(list, sizeof(list), "cw3coop %s\r\n", version);
    for (; *files; files += 2) {
        wchar_t path[PATH_ROOM];
        swprintf_s(path, PATH_ROOM, L"%s\\%S", at(name), files[0]);
        slashes(path);
        put(path, files[1]);
        hash_data(files[1], strlen(files[1]), sum);
        n += sprintf_s(list + n, sizeof(list) - n, "%s %s\r\n", sum, files[0]);
    }
    put(at(L"%s\\files.txt", name), list);
}

static void test_find(void)
{
    wchar_t found[PATH_ROOM];
    Say say = {L""};
    put(at(L"steam\\steamapps\\libraryfolders.vdf"), "\"libraryfolders\"\n{\n\t\"0\"\n\t{\n\t\t\"path\"\t\t\"C:\\\\nothing here\"\n\t\t\"apps\"\n\t\t{\n\t\t\t\"42680\"\t\t\"5625400\"\n\t\t}\n\t}\n}\n");
    CHECK(!setup_find_game(at(L"steam"), found, PATH_ROOM, &say) && wcsstr(say.text, L"not found") && !*found);

    char list[2 * PATH_ROOM], narrow[PATH_ROOM], twice[PATH_ROOM * 2];
    WideCharToMultiByte(CP_UTF8, 0, at(L"library \u00e9"), -1, narrow, sizeof(narrow), NULL, NULL);
    char *o = twice;
    for (const char *p = narrow; (*o++ = *p) != 0; p++) if (*p == '\\') *o++ = '\\';
    sprintf_s(list, sizeof(list), "\"libraryfolders\"\n{\n\t\"contentstatsid\"\t\"-12\"\n\t\"0\"\n\t{\n\t\t\"path\"\t\t\"C:\\\\nothing here\"\n\t\t\"apps\"\n\t\t{\n\t\t}\n\t}\n\t\"1\"\n\t{\n\t\t\"path\"\t\t\"%s\"\n\t}\n}\n", twice);
    put(at(L"steam\\steamapps\\libraryfolders.vdf"), list);
    put(at(L"library \u00e9\\steamapps\\appmanifest_42680.acf"), "\"AppState\"\n{\n\t\"appid\"\t\t\"42680\"\n\t\"installdir\"\t\t\"Some Game\"\n}\n");
    CHECK(!setup_find_game(at(L"steam"), found, PATH_ROOM, &say)); // in the list, but no exe there
    put(at(L"library \u00e9\\steamapps\\common\\Some Game\\iw5sp.exe"), "x");
    CHECK(setup_find_game(at(L"steam"), found, PATH_ROOM, &say) && !wcscmp(found, at(L"library \u00e9\\steamapps\\common\\Some Game")));
    CHECK(setup_is_steam_install(found) && !setup_is_steam_install(at(L"game")));
    sprintf_s(list, sizeof(list), "\"LibraryFolders\"\n{\n\t\"TimeNextStatsReport\"\t\"1\"\n\t\"1\"\t\"%s\"\n}\n", twice); // as Steam wrote it years ago
    put(at(L"steam\\steamapps\\libraryfolders.vdf"), list);
    CHECK(setup_find_game(at(L"steam"), found, PATH_ROOM, &say));
    put(at(L"library \u00e9\\steamapps\\appmanifest_42680.acf"), "\"AppState\"\n{\n\t\"installdir\"\t\t\"..\\\\..\\\\elsewhere\"\n}\n");
    CHECK(!setup_find_game(at(L"steam"), found, PATH_ROOM, &say));
    put(at(L"library \u00e9\\steamapps\\appmanifest_42680.acf"), "\"AppState\"\n{\n\t\"installdir\"");
    CHECK(!setup_find_game(at(L"steam"), found, PATH_ROOM, &say));
    CHECK(!setup_find_game(at(L"no steam"), found, PATH_ROOM, &say));
}

#define DLL "MZ... " CW3_DLL_MARK "9.9 ..."
static const char *const first[] = {"winmm.dll", DLL, "scripts/maps/a.gscbin", "script a", "scripts/224.cw3patch", "patch 224", "licences.txt", "words", NULL};
static const char *const second[] = {"winmm.dll", DLL "new", "scripts/maps/b.gscbin", "script b", "scripts/224.cw3patch", "patch 224 new", "licences.txt", "words", NULL};

// Another program has a file open, as a virus scanner has it for a moment.
typedef struct { HANDLE file; DWORD ms; } Held;
static DWORD WINAPI let_go_later(void *p) { Held *h = p; Sleep(h->ms); CloseHandle(h->file); return 0; }
static HANDLE hold(Held *h, const wchar_t *path, DWORD ms)
{
    *h = (Held){CreateFileW(path, GENERIC_READ, FILE_SHARE_READ, NULL, OPEN_EXISTING, 0, NULL), ms};
    CHECK(h->file != INVALID_HANDLE_VALUE);
    return CreateThread(NULL, 0, let_go_later, h, 0, NULL);
}

static void test_held_files(void)
{
    static char build[65];
    Say say = {L""};
    Held h;
    HANDLE t;
    Play p = {.host = 1, .map = "some_map"};
    wchar_t game[PATH_ROOM], one[PATH_ROOM];
    wcscpy_s(game, PATH_ROOM, at(L"held")), wcscpy_s(one, PATH_ROOM, at(L"held one"));
    package(L"held one", "1.0", first);
    put(at(L"held\\iw5sp.exe"), "the game");
    put(at(L"held\\zone\\english\\some_map.ff"), "level");
    hash_data("the game", 8, build);
    setup_build = build, setup_build_size = 8;
    CHECK(setup_install(game, one, &say));
    t = hold(&h, at(L"held\\cw3coop\\winmm.dll"), 400);
    CHECK(setup_install(game, one, &say) && same(at(L"held\\cw3coop\\winmm.dll"), DLL));
    WaitForSingleObject(t, INFINITE), CloseHandle(t);
    t = hold(&h, at(L"held\\cw3coop\\winmm.dll"), 400);
    CHECK(setup_arm(game, &p, &say) && setup_is_armed(game));
    WaitForSingleObject(t, INFINITE), CloseHandle(t);
    CHECK(setup_disarm(game));
    t = hold(&h, at(L"held\\cw3coop\\scripts\\maps\\a.gscbin"), 400);
    CHECK(setup_remove(game, &say) && !is_file(game, L"cw3coop\\scripts\\maps\\a.gscbin"));
    WaitForSingleObject(t, INFINITE), CloseHandle(t);
    CHECK(setup_install(game, one, &say));
    t = hold(&h, at(L"held\\cw3coop\\winmm.dll"), 3500); // for good: it says so, and does not hang
    const ULONGLONG since = GetTickCount64();
    CHECK(!setup_install(game, one, &say) && wcsstr(say.text, L"winmm.dll cannot be written") && GetTickCount64() - since < 3000);
    WaitForSingleObject(t, INFINITE), CloseHandle(t);
}

static void test_install(void)
{
    static char build[65];
    char version[32];
    Say say = {L""};
    const wchar_t *g = L"game";
    wchar_t game[PATH_ROOM], one[PATH_ROOM], two[PATH_ROOM];
    wcscpy_s(game, PATH_ROOM, at(g)), wcscpy_s(one, PATH_ROOM, at(L"one")), wcscpy_s(two, PATH_ROOM, at(L"two"));
    package(L"one", "1.0", first);
    package(L"two", "2.0", second);
    put(at(L"game\\players2\\savegame.svg"), "saved");
    CHECK(!setup_install(game, one, &say) && wcsstr(say.text, L"no iw5sp.exe"));
    put(at(L"game\\iw5sp.exe"), "the game");
    CHECK(!setup_install(game, one, &say) && wcsstr(say.text, L"another version")); // not the known build
    CHECK(attributes(game, L"cw3coop") == INVALID_FILE_ATTRIBUTES);
    hash_data("the game", 8, build);
    setup_build = build, setup_build_size = 8;
    CHECK(setup_check_game(game, &say) && setup_mod_state(game, one, version) == MOD_NOT_THERE);
    CHECK(!setup_install(game, at(L"nothing"), &say) && wcsstr(say.text, L"Unpack"));

    put(at(L"game\\winmm.dll"), "another mod");
    CHECK(!setup_install(game, one, &say) && wcsstr(say.text, L"another mod") && same(at(L"game\\winmm.dll"), "another mod"));
    CHECK(attributes(game, L"cw3coop") == INVALID_FILE_ATTRIBUTES);
    CHECK(setup_remove(game, &say) && same(at(L"game\\winmm.dll"), "another mod"));
    DeleteFileW(at(L"game\\winmm.dll"));

    put(at(L"one\\scripts\\maps\\a.gscbin"), "damaged");
    CHECK(!setup_install(game, one, &say) && wcsstr(say.text, L"a.gscbin") && attributes(game, L"cw3coop") == INVALID_FILE_ATTRIBUTES);
    put(at(L"one\\scripts\\maps\\a.gscbin"), "script a");

    put(at(L"game\\winmm.dll"), "older " CW3_DLL_MARK); // put there by hand once: goes
    CHECK(setup_install(game, one, &say));
    CHECK(!is_file(game, L"winmm.dll") && same(at(L"game\\cw3coop\\winmm.dll"), DLL) && same(at(L"game\\cw3coop\\scripts\\maps\\a.gscbin"), "script a"));
    CHECK(setup_mod_state(game, one, version) == MOD_READY && !strcmp(version, "1.0") && setup_mod_state(game, two, version) == MOD_OTHER_VERSION);
    CHECK(setup_mod_state(game, at(L"nothing"), version) == MOD_READY);
    put(at(L"game\\cw3coop\\scripts\\224.cw3patch"), "changed");
    CHECK(setup_mod_state(game, one, version) == MOD_OTHER_VERSION);

    put(at(L"game\\cw3coop\\scripts\\maps\\own.gscbin"), "a stranger");
    CHECK(setup_install(game, two, &say) && wcsstr(say.text, L"1 script files"));
    CHECK(same(at(L"game\\cw3coop\\scripts\\maps\\a.gscbin"), NULL) && same(at(L"game\\cw3coop\\scripts\\maps\\b.gscbin"), "script b"));
    CHECK(same(at(L"game\\cw3coop\\scripts\\maps\\own.gscbin"), NULL) && same(at(L"game\\cw3coop\\scripts\\maps\\own.gscbin.off"), "a stranger"));
    CHECK(setup_mod_state(game, two, version) == MOD_READY);

    // play
    Play p = {.host = 1, .map = "some_map", .skill = 2};
    CHECK(!setup_arm(game, &p, &say) && wcsstr(say.text, L"files of this mission") && !is_file(game, L"winmm.dll"));
    put(at(L"game\\zone\\german\\some_map.ff"), "level");
    put(at(L"game\\zone\\german\\sp_intro.ff"), "level");
    CHECK(setup_has_mission(at(L"game"), "prologue") && setup_has_mission(at(L"game"), "some_map") && !setup_has_mission(at(L"game"), "no_map"));
    CHECK(setup_arm(game, &p, &say) && setup_is_armed(game) && same(at(L"game\\winmm.dll"), DLL "new") && !is_file(game, L"cw3coop\\winmm.dll"));
    CHECK(setup_mod_state(game, two, version) == MOD_READY);
    char *ini = read_file(at(L"game\\cw3coop\\cw3.ini"), NULL);
    CHECK(ini && strstr(ini, "once = 1\r\n") && strstr(ini, "role = host\r\n") && strstr(ini, "map = some_map\r\n") && strstr(ini, "skill = 2\r\n") && !strstr(ini, "peer"));
    free(ini);
    CHECK(setup_disarm(game) && !setup_is_armed(game) && same(at(L"game\\cw3coop\\winmm.dll"), DLL "new") && !is_file(game, L"cw3coop\\cw3.ini"));

    // go on where they left off
    put(at(L"game\\zone\\german\\sp_dubai.ff"), "level");
    CHECK(!setup_part(game, "sp_dubai"));
    put(at(L"game\\cw3coop\\parts.ini"), "[parts]\r\nsp_dubai=elevator\r\nsp_ny_manhattan=15 broad\r\nhijack=nowhere\r\nlondon=docks_assault\nrole = join\r\ncastle=\xC3\xA4\xE2\x82\xAC\r\n");
    const Part *part = setup_part(game, "sp_dubai");
    CHECK(part && !strcmp(part->start, "elevator") && !strcmp(part->words, "the elevator"));
    CHECK((part = setup_part(game, "sp_ny_manhattan")) != NULL && !strcmp(part->start, "15 broad"));
    CHECK(!setup_part(game, "hijack") && !setup_part(game, "castle") && !setup_part(game, "sp_berlin") && !setup_part(game, "prologue") && !setup_part(game, "") && !setup_part(at(L"nothing"), "sp_dubai"));
    p = (Play){.host = 1, .map = "sp_dubai", .skill = 1, .start = "elevator"};
    CHECK(setup_arm(game, &p, &say));
    ini = read_file(at(L"game\\cw3coop\\cw3.ini"), NULL);
    CHECK(ini && strstr(ini, "map = sp_dubai\r\n") && strstr(ini, "start = elevator\r\n"));
    free(ini);
    p.start = "";
    CHECK(setup_arm(game, &p, &say));
    ini = read_file(at(L"game\\cw3coop\\cw3.ini"), NULL);
    CHECK(ini && !strstr(ini, "start =") && !strstr(ini, "peer"));
    free(ini);
    CHECK(setup_disarm(game));
    p.start = "elevator\r\nrole = join";
    CHECK(!setup_arm(game, &p, &say) && wcsstr(say.text, L"Start over") && !setup_is_armed(game));

    p = (Play){.host = 0, .peer = "1.2.3.4\nrole = host"};
    CHECK(!setup_arm(game, &p, &say));
    p.peer = "192.168.1.20:28960", p.port = 28970;
    CHECK(setup_arm(game, &p, &say) && setup_arm(game, &p, &say)); // a second time without a start in between
    ini = read_file(at(L"game\\cw3coop\\cw3.ini"), NULL);
    CHECK(ini && strstr(ini, "role = join\r\n") && strstr(ini, "peer = 192.168.1.20:28960\r\n") && strstr(ini, "port = 28970\r\n"));
    free(ini);
    put(at(L"game\\cw3coop\\status.json"), "{\n  \"pid\": \"7\",\n  \"lan\": \"joined \\\"2\\\"\"\n}\n");
    char value[40];
    setup_status(game, "lan", value, sizeof(value));
    CHECK(!strcmp(value, "joined \"2\""));
    setup_status(game, "none", value, sizeof(value));
    CHECK(!*value);

    // another mission while the game runs
    CHECK(!setup_switch(game, "some_map", &say) && wcsstr(say.text, L"still loading") && !is_file(game, L"cw3coop\\commands.txt")); // no word yet
    put(at(L"game\\cw3coop\\status.json"), "{\n  \"launch\": \"loading sp_intro\"\n}\n");
    CHECK(!setup_switch(game, "some_map", &say) && !is_file(game, L"cw3coop\\commands.txt"));
    put(at(L"game\\cw3coop\\status.json"), "{\n  \"launch\": \"inlevel sp_intro\"\n}\n");
    CHECK(!setup_switch(game, "no_map", &say) && wcsstr(say.text, L"files of this mission") && !setup_switch(game, "", &say) && !setup_switch(game, "some_map; quit", &say));
    CHECK(!is_file(game, L"cw3coop\\commands.txt") && setup_switch(game, "some_map", &say) && same(at(L"game\\cw3coop\\commands.txt"), "cw3_next some_map\r\n"));
    put(at(L"game\\cw3coop\\status.json"), "{\n  \"launch\": \"lobby 1 of 2 some_map\"\n}\n");
    CHECK(setup_switch(game, "prologue", &say) && same(at(L"game\\cw3coop\\commands.txt"), "cw3_next some_map\r\ncw3_host prologue\r\n")); // behind what is there

    // remove, while it is next to the game and with files that are not ours
    put(at(L"game\\cw3coop\\cw3coop.log"), "log");
    put(at(L"game\\cw3coop\\scripts\\maps\\b.gscbin"), "somebody changed it");
    CHECK(setup_remove(game, &say) && wcsstr(say.text, L"b.gscbin"));
    CHECK(!is_file(game, L"winmm.dll") && same(at(L"game\\cw3coop\\cw3coop.log"), NULL) && same(at(L"game\\cw3coop\\scripts\\maps\\b.gscbin"), "somebody changed it"));
    CHECK(same(at(L"game\\cw3coop\\scripts\\maps\\own.gscbin.off"), "a stranger"));
    DeleteFileW(at(L"game\\cw3coop\\scripts\\maps\\own.gscbin.off"));
    put(at(L"game\\cw3coop\\scripts\\maps\\b.gscbin"), "script b");
    CHECK(setup_remove(game, &say) && attributes(game, L"cw3coop") == INVALID_FILE_ATTRIBUTES);
    CHECK(setup_remove(game, &say) && wcsstr(say.text, L"not installed"));
    CHECK(same(at(L"game\\iw5sp.exe"), "the game") && same(at(L"game\\players2\\savegame.svg"), "saved") && same(at(L"game\\zone\\german\\some_map.ff"), "level"));

    // A second mod came later: Remove takes all of ours, and its winmm.dll stays.
    CHECK(setup_install(game, one, &say));
    put(at(L"game\\winmm.dll"), "another mod");
    CHECK(setup_remove(game, &say) && wcsstr(say.text, L"another mod") && same(at(L"game\\winmm.dll"), "another mod") && attributes(game, L"cw3coop") == INVALID_FILE_ATTRIBUTES);
    DeleteFileW(at(L"game\\winmm.dll"));

    // A list that somebody has changed must not lead out of our folder.
    CHECK(setup_install(game, one, &say));
    char sum[65], list[600];
    hash_data("saved", 5, sum);
    sprintf_s(list, sizeof(list), "cw3coop 1.0\r\n%s ../players2/savegame.svg\r\n%s /players2/savegame.svg\r\n%s scripts/../../players2/savegame.svg\r\n%s C:/x\r\n", sum, sum, sum, sum);
    put(at(L"game\\cw3coop\\installed.txt"), list);
    CHECK(setup_remove(game, &say) && same(at(L"game\\players2\\savegame.svg"), "saved") && same(at(L"game\\cw3coop\\scripts\\maps\\a.gscbin"), "script a"));
    // An installation that broke off has the old and the new files on its list.
    CHECK(setup_install(game, one, &say));
    List a, b;
    CHECK(read_list(two, L"files.txt", &a) && read_list(game, LIST, &b) && write_list(game, &a, &b));
    free_list(&a), free_list(&b);
    put(at(L"game\\cw3coop\\scripts\\maps\\b.gscbin"), "script b");
    CHECK(setup_remove(game, &say) && attributes(game, L"cw3coop") == INVALID_FILE_ATTRIBUTES);

    // Our folder must not be a link to somewhere else.
    put(at(L"elsewhere\\installed.txt"), "x");
    wchar_t line[PATH_ROOM * 2];
    swprintf_s(line, ARRAYSIZE(line), L"mklink /J \"%s\" \"%s\" >nul", at(L"game\\cw3coop"), at(L"elsewhere"));
    CHECK(!_wsystem(line));
    if (attributes(game, L"cw3coop") != INVALID_FILE_ATTRIBUTES) {
        CHECK(!setup_install(game, one, &say) && !setup_remove(game, &say) && same(at(L"elsewhere\\installed.txt"), "x"));
        RemoveDirectoryW(at(L"game\\cw3coop"));
    }
}

static void test_network(void)
{
    char out[32];
    CHECK(network_good_peer(L" 192.168.1.20 ", out) && !strcmp(out, "192.168.1.20"));
    CHECK(network_good_peer(L"10.0.0.1:28970", out) && !strcmp(out, "10.0.0.1:28970"));
    CHECK(network_good_peer(L"192.168.1.20:28970  (Quiet Falcon, Black Tuesday)", out) && !strcmp(out, "192.168.1.20:28970"));
    CHECK(!network_good_peer(L"", out) && !network_good_peer(L"192.168.1", out) && !network_good_peer(L"192.168.1.256", out) && !network_good_peer(L"1.2.3.4 5", out));
    CHECK(!network_good_peer(L"1.2.3.4:", out) && !network_good_peer(L"1.2.3.4:0", out) && !network_good_peer(L"1.2.3.4:70000", out) && !network_good_peer(L"0.0.0.0", out) && !network_good_peer(L"239.1.1.1", out));
    CHECK(is_inside(L"C:\\Games\\MW3", L"c:\\games\\mw3\\iw5sp.exe") && is_inside(L"C:\\Games\\MW3\\", L"C:\\Games\\MW3\\iw5sp.exe") && !is_inside(L"C:\\Games\\MW3", L"C:\\Games\\MW3 copy\\iw5sp.exe"));
    Address list[12];
    const int n = network_addresses(list, ARRAYSIZE(list));
    for (int i = 0; i < n; i++) CHECK(strchr(list[i].ip, '.') && strncmp(list[i].ip, "127.", 4));
}

static void test_search(void)
{
    WSADATA wsa;
    CHECK(!WSAStartup(MAKEWORD(2, 2), &wsa));
    SOCKET host = socket(AF_INET, SOCK_DGRAM, IPPROTO_UDP), s = network_seek_open();
    struct sockaddr_in at = {.sin_family = AF_INET, .sin_addr.s_addr = htonl(INADDR_LOOPBACK)}, from;
    int size = sizeof(at);
    CHECK(!bind(host, (struct sockaddr *)&at, size) && !getsockname(host, (struct sockaddr *)&at, &size));
    ask(s, 77, htonl(INADDR_LOOPBACK), ntohs(at.sin_port));
    Notice p;
    Found f;
    size = sizeof(from);
    CHECK(recvfrom(host, (char *)&p, sizeof(p), 0, (struct sockaddr *)&from, &size) == sizeof(p) && p.h.type == SEEK && p.h.size == 100 && p.nonce == 77);
    CHECK(!network_heard(s, 77, &f)); // nothing yet, and it does not wait
    p.h.type = HERE, p.id = 5;
    memset(p.name, 'n', sizeof(p.name)); // no 0 at the end
    strcpy_s(p.map, sizeof(p.map), "sp_\n%s\xff");
    strcpy_s(p.make.version, sizeof(p.make.version), "9.9");
    p.nonce = 78;
    sendto(host, (char *)&p, sizeof(p), 0, (struct sockaddr *)&from, size); // the answer to somebody else's question
    p.nonce = 77;
    sendto(host, (char *)&p, sizeof(p) - 1, 0, (struct sockaddr *)&from, size); // cut off
    sendto(host, (char *)&p, sizeof(p), 0, (struct sockaddr *)&from, size);
    Sleep(50);
    char peer[32];
    sprintf_s(peer, sizeof(peer), "127.0.0.1:%d", ntohs(at.sin_port));
    CHECK(network_heard(s, 77, &f) && f.id == 5 && !strcmp(f.peer, peer) && strlen(f.name) == 24 && !strcmp(f.map, "sp_?%s?") && !strcmp(f.version, "9.9"));
    CHECK(!network_heard(s, 77, &f));
    closesocket(host), closesocket(s);
}

// ---- what the audit before the first release found

static void status(const char *text) // "key": "value" pairs
{
    char all[600];
    sprintf_s(all, sizeof(all), "{\n  %s\n}\n", text);
    put(at(L"play\\cw3coop\\status.json"), all);
}

static void test_start(void) // from Host to the first sign of the mod, and everything that can come between
{
    static char build[65];
    wchar_t game[PATH_ROOM], one[PATH_ROOM];
    Say say = {L""};
    const Play join_it = {.host = 0, .peer = "search"};
    wcscpy_s(game, PATH_ROOM, at(L"play")), wcscpy_s(one, PATH_ROOM, at(L"one"));
    package(L"one", "1.0", first);
    put(at(L"play\\iw5sp.exe"), "the game");
    hash_data("the game", 8, build);
    setup_build = build, setup_build_size = 8;
    CHECK(!setup_dll_gone(game)); // nothing is installed
    CHECK(setup_install(game, one, &say) && !setup_dll_gone(game));

    // the game takes the mod
    CHECK(setup_arm(game, &join_it, &say) && !setup_dll_gone(game));
    CHECK(setup_start(game, 0, 1000, 0) == START_WAIT && setup_start(game, 1, 1000, 500) == START_WAIT);
    CHECK(MoveFileExW(at(L"play\\winmm.dll"), at(L"play\\cw3coop\\winmm.dll"), 0) && setup_start(game, 1, 3000, 1500) == START_PLAYS && !setup_dll_gone(game));
    // it never comes, or it comes without the mod
    CHECK(setup_arm(game, &join_it, &say) && setup_start(game, 0, START_LIMIT - 1, 0) == START_WAIT && setup_start(game, 0, START_LIMIT + 1, 0) == START_NEVER);
    CHECK(setup_start(game, 1, 200000, 60000) == START_WAIT && setup_start(game, 1, START_LIMIT * 9, 100000) == START_SILENT);
    // Steam has updated it meanwhile
    put(at(L"play\\iw5sp.exe"), "the GAME");
    CHECK(setup_start(game, 1, 20000, 10000) == START_WAIT && setup_start(game, 1, 60000, 40000) == START_UPDATED);
    CHECK(setup_disarm(game) && !is_file(game, ACTIVE) && is_file(game, PARKED)); // also from a build we do not know
    // multiplayer instead: there the mod goes at once, but nothing is touched while the campaign runs
    put(at(L"play\\iw5sp.exe"), "the game");
    CHECK(setup_arm(game, &join_it, &say));
    running = L"iw5sp.exe";
    CHECK(setup_game_runs(game) == 1 && !setup_disarm(game) && is_file(game, ACTIVE));
    running = L"iw5mp.exe";
    CHECK(setup_game_runs(game) == 2 && setup_start(game, 2, 1000, 0) == START_MULTIPLAYER && setup_disarm(game) && !is_file(game, ACTIVE) && is_file(game, PARKED));
    CHECK(!setup_arm(game, &join_it, &say) && wcsstr(say.text, L"multiplayer") && !setup_remove(game, &say));
    running = NULL;
    // a virus scanner takes the file
    CHECK(setup_arm(game, &join_it, &say) && DeleteFileW(at(L"play\\winmm.dll")) && setup_dll_gone(game) && setup_start(game, 0, 1000, 0) == START_TAKEN);
    CHECK(!setup_arm(game, &join_it, &say) && wcsstr(say.text, L"virus scanner"));
    CHECK(setup_install(game, one, &say) && !setup_dll_gone(game) && setup_arm(game, &join_it, &say) && setup_disarm(game));

    // who starts it: Steam in its own library, else the exe
    CHECK(setup_start_game(game, &say) && !wcscmp(started, at(L"play\\iw5sp.exe")));
    CHECK(setup_start_game(at(L"library \u00e9\\steamapps\\common\\Some Game"), &say) && !wcscmp(started, L"steam://rungameid/42680"));

    // Remove in a game that was updated, with half a file of an installation that broke off
    put(at(L"play\\cw3coop\\scripts\\maps\\a.gscbin.new"), "scr");
    put(at(L"play\\cw3coop\\sync-settings.csv"), "x");
    put(at(L"play\\iw5sp.exe"), "the GAME");
    CHECK(setup_remove(game, &say) && attributes(game, L"cw3coop") == INVALID_FILE_ATTRIBUTES);
    put(at(L"play\\iw5sp.exe"), "the game");
    CHECK(make_folders(at(L"not there"), "x") == ERROR_PATH_NOT_FOUND && !make_folders(game, "x") && RemoveDirectoryW(at(L"play\\cw3coop"))); // the real reason, for the player

    // the notes of the window keep every letter
    wchar_t back[60];
    setup_remember(at(L"launcher.ini"), L"folder", L"C:\\\u0418\u0433\u0440\u044b\\MW3");
    setup_remember(at(L"launcher.ini"), L"mission", L"sp_dubai");
    GetPrivateProfileStringW(L"launcher", L"folder", L"", back, ARRAYSIZE(back), at(L"launcher.ini"));
    CHECK(!wcscmp(back, L"C:\\\u0418\u0433\u0440\u044b\\MW3") && GetPrivateProfileStringW(L"launcher", L"mission", L"", back, ARRAYSIZE(back), at(L"launcher.ini")) == 8);
}

static void test_words(void)
{
    wchar_t game[PATH_ROOM], one[PATH_ROOM];
    Say say = {L""};
    int good;
    ModState mod;
    wcscpy_s(game, PATH_ROOM, at(L"play")), wcscpy_s(one, PATH_ROOM, at(L"one"));
    #define SAYS(part) (wcsstr(say.text, part) != NULL)
    words_idle(game, one, &good, &mod, &say);
    CHECK(good && mod == MOD_NOT_THERE && SAYS(L"not installed yet"));
    CHECK(setup_install(game, one, &say));
    words_idle(game, one, &good, &mod, &say);
    CHECK(good && mod == MOD_READY && SAYS(L"Ready, version 1.0"));
    put(at(L"play\\iw5sp.exe"), "the GAME");
    words_idle(game, one, &good, &mod, &say);
    CHECK(!good && mod != MOD_NOT_THERE && SAYS(L"another version") && SAYS(L"Remove the mod")); // so Remove is not greyed out
    put(at(L"play\\iw5sp.exe"), "the game");

    Going host = {.hosting = 1, .ran = 1000}, guest = {.hosting = 0, .ran = 1000};
    CHECK(!words_going(game, &host, &say) && SAYS(L"starting"));
    host.ran = 90000;
    CHECK(words_going(game, &host, &say) && SAYS(L"says nothing")); // the endless wait
    status("\"role\": \"host\", \"lan\": \"listening\", \"launch\": \"lobby 1 of 2 sp_dubai\"");
    CHECK(!words_going(game, &host, &say) && SAYS(L"Your game is open") && !SAYS(L"Alt+Tab"));
    host.wall = WALL_NOT_ASKED;
    CHECK(!words_going(game, &host, &say) && SAYS(L"Your game is open") && SAYS(L"Alt+Tab"));
    host.wall = WALL_BLOCKED;
    CHECK(words_going(game, &host, &say) && !wcsncmp(say.text, L"Windows blocks the game", 23));
    host.wall = WALL_OPEN;
    CHECK(!words_going(game, &host, &say) && !SAYS(L"Windows"));
    // the film before the mission
    status("\"role\": \"host\", \"lan\": \"joined\", \"launch\": \"loading sp_dubai\", \"briefing\": \"playing\"");
    CHECK(!words_going(game, &host, &say) && SAYS(L"film") && SAYS(L"Space skips it"));
    status("\"role\": \"host\", \"lan\": \"joined\", \"launch\": \"loading sp_dubai\", \"briefing\": \"waiting for partner\"");
    CHECK(!words_going(game, &host, &say) && SAYS(L"Your friend is not done yet") && !SAYS(L"Space"));
    status("\"role\": \"host\", \"lan\": \"joined\", \"launch\": \"loading sp_dubai\", \"briefing\": \"off\"");
    CHECK(!words_going(game, &host, &say) && !SAYS(L"film") && SAYS(L"loading on both"));
    // both are back in the lobby: the mission is won, or it begins again
    status("\"role\": \"host\", \"lan\": \"joined\", \"launch\": \"lobby 2 of 2 sp_dubai won\"");
    CHECK(!words_going(game, &host, &say) && SAYS(L"You have won") && SAYS(L"press Switch") && !SAYS(L"by itself"));
    status("\"role\": \"join\", \"lan\": \"joined\", \"launch\": \"lobby 2 of 2 sp_dubai won\"");
    CHECK(!words_going(game, &guest, &say) && SAYS(L"You have won") && SAYS(L"Your friend picks"));
    status("\"role\": \"join\", \"lan\": \"joined\", \"launch\": \"lobby 2 of 2 sp_dubai\"");
    CHECK(!words_going(game, &guest, &say) && SAYS(L"starts by itself") && SAYS(L"your friend has picked one")); // his game may be a new one that knows of no win
    status("\"role\": \"host\", \"lan\": \"listening\", \"launch\": \"lobby 1 of 2 sp_dubai won\""); // the friend left in the credits
    CHECK(!words_going(game, &host, &say) && SAYS(L"You have won") && SAYS(L"press Switch") && SAYS(L"presses Join") && !SAYS(L"by itself"));
    // a harmless difference is none for the player
    status("\"role\": \"join\", \"lan\": \"joined\", \"launch\": \"inlevel sp_dubai\", \"sync\": \"first-diff 9 script, nothing else differs\"");
    CHECK(!words_going(game, &guest, &say) && !wcscmp(say.text, L"You are playing Dust to Dust together."));
    status("\"role\": \"join\", \"lan\": \"joined\", \"launch\": \"inlevel sp_dubai\", \"sync\": \"first-diff 9 entities\"");
    CHECK(words_going(game, &guest, &say) && SAYS(L"F9") && !SAYS(L"You are playing"));
    status("\"role\": \"join\", \"lan\": \"connecting\", \"lan_detail\": \"refused: other version\"");
    CHECK(words_going(game, &guest, &say) && SAYS(L"do not fit together") && SAYS(L"other version") && !SAYS(L"start his first"));
    status("\"role\": \"join\", \"lan\": \"joined\", \"launch\": \"inlevel sp_dubai\", \"script_patch\": \"maps/a differs\"");
    CHECK(words_going(game, &guest, &say) && SAYS(L"another language than English") && SAYS(L"maps/a differs"));
    status("\"role\": \"host\", \"offline\": \"NO gate 3\", \"lan\": \"joined\"");
    CHECK(words_going(game, &host, &say) && SAYS(L"Close the game now"));
    status("\"role\": \"host\", \"lan\": \"joined\", \"launch\": \"inlevel sp_dubai\"");
    CHECK(DeleteFileW(at(L"play\\cw3coop\\winmm.dll")) && words_going(game, &host, &say) && SAYS(L"virus scanner"));
    words_idle(game, one, &good, &mod, &say);
    CHECK(good && mod == MOD_OTHER_VERSION && SAYS(L"virus scanner"));

    int port = 0, trust = 0;
    for (int i = 0; i < words_help_count; i++) port |= wcsstr(words_help[i].text, L"Do not open a port") != NULL, trust |= wcsstr(words_help[i].title, L"friend you trust") != NULL;
    CHECK(port && trust);
}

static void test_home(void) // which address the friend gets
{
    const Way cable = {1, IF_TYPE_ETHERNET_CSMACD, 1, {192, 168, 1, 20}}, wifi = {2, IF_TYPE_IEEE80211, 1, {10, 0, 0, 7}}, tunnel = {3, IF_TYPE_PROP_VIRTUAL, 1, {10, 8, 0, 2}},
              radmin = {4, IF_TYPE_ETHERNET_CSMACD, 0, {26, 1, 2, 3}}, provider = {5, IF_TYPE_ETHERNET_CSMACD, 1, {84, 1, 2, 3}};
    CHECK(home_network((Way[]){radmin, cable, wifi}, 3, 2) == 2); // the one to the internet
    CHECK(home_network((Way[]){tunnel, radmin, cable}, 3, 3) == 1); // a VPN has taken the way to the internet
    CHECK(home_network((Way[]){tunnel, radmin}, 2, 3) == 3 && home_network((Way[]){provider, radmin}, 2, 5) == 5 && home_network(NULL, 0, 0) == 0); // no home to see: what Windows takes
    CHECK(network_inside_pc(&(Address){.name = L"vEthernet (WSL)"}) && network_inside_pc(&(Address){.name = L"VirtualBox Host-Only Network"}) && network_inside_pc(&(Address){.name = L"VMware Network Adapter VMnet8"}));
    CHECK(!network_inside_pc(&(Address){.name = L"vEthernet (outside)", .main = 1}) && !network_inside_pc(&(Address){.name = L"Radmin VPN"}) && !network_inside_pc(&(Address){.name = L"Ethernet"}));
}

static void test_display(void) // does the game run in true full screen? Read from the player's own file, whatever is in it
{
    enum { BIG = 3 << 20 };
    static const struct { int full; const char *text; } files[] = {
        {1, "// generated by Infinity Ward, do not modify\nunbindall\nbind TAB \"+scores\"\nseta r_displayMode \"fullscreen\"\nseta r_mode \"1280x720\"\n"},
        {0, "seta r_displayMode \"windowed (no border)\"\n"}, {0, "seta r_displayMode \"windowed\"\n"},
        {1, "seta r_mode \"1280x720\"\r\n  seta\tR_DisplayMode   \"FullScreen\"\r\n"}, {1, "seta r_displayMode \"fullscreen\""},
        {0, "seta r_displayMode \"fullscreen\"\nseta r_displayMode \"windowed\"\n"}, {1, "seta r_displayMode \"windowed\"\nseta r_displayMode \"fullscreen\"\n"},
        {0, "seta r_displayModes \"fullscreen\"\nseta x_displayMode \"fullscreen\"\n"}, {0, "// seta r_displayMode \"fullscreen\"\n"}, {0, "bind F \"seta r_displayMode fullscreen\"\n"}, {0, "bind r_displayMode \"fullscreen\"\n"},
        {0, "seta r_displayMode\n\"fullscreen\"\n"}, {0, "seta r_displayMode \"\"\n"}, {0, "seta r_displayMode"}, {0, "seta"}, {0, ""}, {0, "\n\n\n"},
        {0, "seta r_displayMode \"fullscreenfullscreenfullscreenfullscreenfullscreenfullscreen\"\n"},
        {0, "seta r_displayModer_displayModer_displayModer_displayModer_displayMode \"fullscreen\"\n"}};
    const wchar_t *game = at(L"display");
    const wchar_t *file = at(L"display\\players2\\config.cfg");
    CHECK(!setup_is_fullscreen(game) && !setup_is_fullscreen(L"") && !setup_is_fullscreen(L"Z:\\no such folder"));
    for (int i = 0; i < ARRAYSIZE(files); i++) {
        put(file, files[i].text);
        const int full = setup_is_fullscreen(game);
        if (full != files[i].full) printf("  file %d\n", i);
        CHECK(full == files[i].full && same(file, files[i].text));
    }
    static const char zeros[] = "bind A\0\0\"x\nseta r_displayMode \"fullscreen\"\n\0\xFF\xFE";
    CHECK(write_file(file, zeros, sizeof(zeros) - 1) && setup_is_fullscreen(game));
    char *big = malloc(BIG);
    CHECK(big != NULL);
    if (big) {
        static const char full[] = "\nseta r_displayMode \"fullscreen\"\n", window[] = "\nseta r_displayMode \"windowed\"\n";
        memset(big, 'x', BIG); // one endless line
        CHECK(write_file(file, big, BIG) && !setup_is_fullscreen(game));
        memcpy(big, full, sizeof(full) - 1), memcpy(big + BIG - sizeof(window), window, sizeof(window) - 1);
        CHECK(write_file(file, big, BIG) && setup_is_fullscreen(game)); // the end of such a file is not read
        free(big);
    }
    SetFileAttributesW(file, FILE_ATTRIBUTE_READONLY);
    CHECK(setup_is_fullscreen(game)); // nothing is written, so this is no obstacle
    SetFileAttributesW(file, FILE_ATTRIBUTE_NORMAL);
    CHECK(DeleteFileW(file) && !setup_is_fullscreen(game) && CreateDirectoryW(file, NULL) && !setup_is_fullscreen(game)); // a folder of that name
}

static void test_missions(void)
{
    int places = 0, never = 0, prologue = 0;
    load(1);
    const int all = offer_count;
    CHECK(all == ARRAYSIZE(missions) && offers[0].act == 1 && offers[8].act == 2 && !strcmp(offers[8].map, "hamburg") && offers[15].act == 3 && !strcmp(offers[15].map, "castle"));
    for (int i = 0; i < all; i++) {
        if (i) CHECK(offers[i].number > offers[i - 1].number && offers[i].act >= offers[i - 1].act);
        CHECK(offers[i].number >= 1 && offers[i].number <= ARRAYSIZE(missions) && !(places & 1 << offers[i].number));
        places |= 1 << offers[i].number;
        never += offers[i].tried == NEVER_TRIED;
        prologue += !strcmp(offers[i].map, "prologue");
    }
    CHECK(prologue == 1); // never is 0 since 24 December: every mission ran with two
    load(0); // what everybody gets
    CHECK(offer_count == all - never);
    for (int i = 0; i < offer_count; i++) CHECK(offers[i].tried != NEVER_TRIED);
    for (int i = 0; i < offer_count; i++) CHECK(wcslen(missions_about(offers[i].map)) > 40 && wcslen(missions_about(offers[i].map)) < 112); // a line for each one, and it fits
    CHECK(!*missions_about("sp_other"));
    CHECK(!wcscmp(missions_name("sp_dubai"), L"Dust to Dust") && !wcscmp(missions_name("prologue"), L"Prologue") && !wcscmp(missions_name("sp_other"), L"sp_other"));
}

static int film_there(const char *map) // is there one for this map, and would we give it to the player?
{
    FilmHead h;
    const HANDLE file = film_open_file(at(L"films"), map);
    if (file == INVALID_HANDLE_VALUE) return 0;
    const int good = film_good(file, &h);
    CloseHandle(file);
    return 1 + good;
}

static void test_films(void) // which film belongs to a mission, and what is no film. (Playing one needs the game.)
{
    enum { PICTURES = 3, BEGIN = sizeof(FilmHead) + 12, FIRST = BEGIN + (PICTURES + 1) * 4 }; // one sound track
    wchar_t file[PATH_ROOM];
    uint32_t film[(FIRST + 60) / 4] = {0};
    join(file, root, L"films\\main\\video\\sp_dubai_load.bik");
    load(1);
    CHECK(offer_count == ARRAYSIZE(film_parts));
    for (int i = 0; i < offer_count; i++) {
        const int part = film_part(offers[i].map) - 1;
        CHECK(part >= 0 && film_parts[part].from >= 0 && film_parts[part].from + 10 < film_parts[part].to);
    }
    CHECK(!film_part("sp_other") && !film_part("") && film_there("sp_dubai") == 0 && film_there("prologue") == 0);

    const FilmHead h = {{'B', 'I', 'K', 'i'}, sizeof(film) - 8, PICTURES, 30, PICTURES, 1280, 720, 30, 1, 0, 1};
    memcpy(film, &h, sizeof(h));
    film[BEGIN / 4] = FIRST | 1, film[BEGIN / 4 + 1] = FIRST + 20, film[BEGIN / 4 + 2] = FIRST + 50, film[BEGIN / 4 + 3] = FIRST + 60;
    put(at(L"films\\main\\video\\readme.txt"), "");
    CHECK(write_file(file, (const char *)film, sizeof(film)) && film_there("sp_dubai") == 2 && film_there("SP_Dubai") == 2 && film_there("castle") == 0);
    CHECK(write_file(file, (const char *)film, sizeof(film) - 4) && film_there("sp_dubai") == 1); // cut off
    CHECK(write_file(file, (const char *)film, 20) && film_there("sp_dubai") == 1 && write_file(file, "", 0) && film_there("sp_dubai") == 1);
    for (int i = 0; i < FIRST / 4; i++) { // each number of the head and the list of the pictures, a little and very wrong
        if (i >= sizeof(h) / 4 && i < BEGIN / 4) continue; // (about the sound, which is never used)
        if (i == 5 || i == 6 || i == 7 || i == 8) continue; // (other sizes and speeds can be right, too)
        for (int k = 0; k < 2; k++) {
            const uint32_t was = film[i];
            film[i] = k ? 0xFFFFFFFF : was + 2;
            CHECK(write_file(file, (const char *)film, sizeof(film)) && film_there("sp_dubai") == 1);
            film[i] = was;
        }
    }
    for (int i = 5; i < 9; i++) {
        const uint32_t was = film[i];
        film[i] = 0;
        CHECK(write_file(file, (const char *)film, sizeof(film)) && film_there("sp_dubai") == 1);
        film[i] = was;
    }
    CHECK(DeleteFileW(file) && CreateDirectoryW(file, NULL) && film_there("sp_dubai") == 0); // a folder of that name
    put(at(L"films\\main\\video\\german\\prologue_select_load.bik"), "");
    CHECK(film_there("prologue") == 1); // in the folder of a language, and called like the start of the prologue

    Player p = {0};
    CHECK(!player_load(&p, at(L"films")) && !p.dll); // no player
    put(at(L"films\\bink2w64.dll"), "MZ, but another build");
    CHECK(!player_load(&p, at(L"films")) && !p.dll);
}

int wmain(void)
{
    printf("launcher\n");
    wchar_t temp[MAX_PATH], line[PATH_ROOM];
    if (!GetTempPathW(ARRAYSIZE(temp), temp)) return 2;
    swprintf_s(root, PATH_ROOM, L"%scw3-setup-test-%lu", temp, GetCurrentProcessId());
    if (!CreateDirectoryW(root, NULL)) { printf("no folder for the test\n"); return 2; }
    test_find();
    test_install();
    test_held_files();
    test_network();
    test_search();
    test_start();
    test_words();
    test_home();
    test_missions();
    test_films();
    test_display();
    swprintf_s(line, ARRAYSIZE(line), L"rd /s /q \"%s\"", root); // (made above, only for this)
    CHECK(!_wsystem(line));
    printf("%d checks passed, %d failed\n", passed, failed);
    return failed != 0;
}
