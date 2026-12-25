// What the player reads: about his game while it does not run, about how the co-op game goes (from cw3coop/status.json), and the help.
// Only looks into the game's folder, changes nothing. The first sentence of a text is its headline in the window.
#include "launcher.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "../mod_version.h"

static void more(Say *say, const wchar_t *format, ...) // one more paragraph
{
    const size_t n = wcslen(say->text);
    va_list ap;
    va_start(ap, format);
    if (n + 2 < TEXT_ROOM) {
        if (n) wcscat_s(say->text, TEXT_ROOM, L"\n");
        const size_t at = wcslen(say->text);
        _vsnwprintf_s(say->text + at, TEXT_ROOM - at, _TRUNCATE, format, ap);
    }
    va_end(ap);
}

static int begins(const char *text, const char *with) { return !strncmp(text, with, strlen(with)); }

// ---- the game does not run ----------------------------------------------------------------------

void words_idle(const wchar_t *folder, const wchar_t *package, int *good, ModState *mod, Say *say)
{
    char version[32];
    *say = (Say){L""};
    *good = setup_check_game(folder, say);
    *mod = setup_mod_state(folder, package, version);
    if (!*good) {
        if (*mod != MOD_NOT_THERE) more(say, L"The mod is still in this folder. It does nothing in this version of the game. \"Remove the mod\" takes it away.");
        return;
    }
    *say = (Say){L""};
    if (*mod == MOD_NOT_THERE) more(say, L"This is the right version of the game. The mod is not installed yet.");
    else if (setup_dll_gone(folder)) more(say, TAKEN_AWAY);
    else if (*mod == MOD_READY) more(say, L"Ready, version %S. Your friend needs the same version.", version);
    else if (!strcmp(version, CW3_VERSION)) more(say, L"The installed mod is not the same as in this package, although both are called %S. Both PCs need the same files.", version);
    else more(say, L"Version %S of the mod is installed, this package has %S. Both PCs need the same.", version, CW3_VERSION);
}

// ---- the game runs ------------------------------------------------------------------------------

typedef struct { char role[16], offline[120], lan[64], detail[200], launch[120], film[60], script[200], fatal[200], sync[120], error[256]; } Status;

static void read_status(const wchar_t *folder, Status *s)
{
    const struct { const char *key; char *to; size_t room; } want[] = {
        {"role", s->role, sizeof(s->role)}, {"offline", s->offline, sizeof(s->offline)}, {"lan", s->lan, sizeof(s->lan)}, {"lan_detail", s->detail, sizeof(s->detail)},
        {"launch", s->launch, sizeof(s->launch)}, {"briefing", s->film, sizeof(s->film)}, {"script_patch", s->script, sizeof(s->script)},
        {"script_fatal", s->fatal, sizeof(s->fatal)}, {"sync", s->sync, sizeof(s->sync)}, {"game_error", s->error, sizeof(s->error)},
    };
    for (int i = 0; i < ARRAYSIZE(want); i++) setup_status(folder, want[i].key, want[i].to, want[i].room);
}

static const wchar_t *loading(const char *film) // src/briefing.c: each player sees the film before the mission to its end, or skips it for himself
{
    if (!strcmp(film, "playing")) return L"The film before the mission is playing. Space skips it, only for you. The mission starts when both of you are done.";
    if (!strcmp(film, "waiting for partner")) return L"Your friend is not done yet. His PC is still loading, or he still sees his film. The mission starts by itself.";
    if (!strcmp(film, "loading")) return L"The mission is loading on both PCs. The slower PC decides: this can take two minutes. If a film plays meanwhile, Space skips it, only for you.";
    return L"The mission is loading on both PCs. The slower PC decides: this can take two minutes.";
}

static const wchar_t *playing(const char *map)
{
    static wchar_t text[80];
    if (!*map || !strcmp(map, "sp_intro")) return L"You are playing together."; // (two missions are on that map)
    swprintf_s(text, ARRAYSIZE(text), L"You are playing %.40s together.", missions_name(map));
    return text;
}

static const wchar_t *headline(const Status *s, int hosting)
{
    const int joined = !strcmp(s->lan, "joined"), waits = !strcmp(s->lan, "listening") || !strcmp(s->lan, "connecting");
    const int won = begins(s->launch, "lobby") && strstr(s->launch, " won"); // src/launch.c. A guest who has started his game anew since then does not know it
    if (begins(s->launch, "failed")) return L"The mission could not be started.";
    if (begins(s->launch, "loading")) return loading(s->film);
    if (joined && begins(s->launch, "inlevel")) return playing(s->launch + 7 + strspn(s->launch + 7, " "));
    if (joined && won) return hosting ? L"You have won this mission. Pick the next one in the list and press Switch." : L"You have won this mission. Your friend picks the next one.";
    if (joined) return hosting ? L"You are connected. The mission starts by itself." : L"You are connected. The mission starts by itself, or when your friend has picked one.";
    if (!strcmp(s->lan, "lost")) return L"The connection to your friend is gone.";
    if (hosting && waits && won) return
        L"You have won this mission. Your friend has left: he starts this program and presses Join.\n"
        L"Pick the next mission in the list and press Switch. It starts when he is in.";
    if (hosting && waits) return
        L"Your game is open. Your friend starts this program and presses Join. In the same home he can leave the address empty, else he types in yours.\n"
        L"The mission starts by itself when he is in. Until then you can still pick another one in the list.";
    if (!strcmp(s->lan, "connecting")) return L"Looking for your friend's game. He has to start his first.";
    return L"The game is starting.";
}

#define APART L"The two games no longer show the same. One of you presses F9: you start again together."

int words_going(const wchar_t *folder, const Going *g, Say *say)
{
    Status s;
    int bad = 0;
    read_status(folder, &s);
    *say = (Say){L""};
    if (begins(s.offline, "NO")) { // docs/LOADER.md: a co-op game must never log on
        more(say, L"Close the game now: the mod cannot keep it offline (%S). Send the file cw3coop.log from the folder cw3coop to the people who make the mod.", s.offline);
        return 1;
    }
    if (setup_dll_gone(folder)) {
        more(say, TAKEN_AWAY);
        more(say, L"Close the game. Without this file it is a normal game for one.");
        return 1;
    }
    if (!*s.role && g->ran > 60000) {
        more(say, L"The mod says nothing. The game runs, but the mod may be off in it. Close the game and start it again from here.");
        return 1;
    }
    const int different = begins(s.sync, "first-diff") && !strstr(s.sync, "nothing else differs"); // (then only something harmless does)
    const int alone = g->hosting && (!strcmp(s.lan, "listening") || !strcmp(s.lan, "connecting")) && !begins(s.launch, "failed");
    if (alone && g->wall == WALL_BLOCKED) {
        more(say, L"Windows blocks the game on this PC. Your friend cannot reach you.\nOpen Windows Security, Firewall & network protection, Allow an app through firewall, Change settings, and tick iw5sp.exe. "
                  L"Your game can stay open meanwhile.");
        bad = 1;
    } else if (begins(s.detail, "refused: ")) more(say, L"The two PCs do not fit together. Install from the same zip file on both.\n(%S)", s.detail + 9), bad = 1;
    else if (different && begins(s.launch, "inlevel")) more(say, L"%s", APART);
    else more(say, L"%s", headline(&s, g->hosting));
    if (alone && g->wall == WALL_NOT_ASKED) more(say, L"Nobody has come yet. Windows may be asking behind the game whether iw5sp.exe may use the network: press Alt+Tab and allow it.");

    if (begins(s.launch, "failed: ")) more(say, L"(%S)", s.launch + 8);
    if (begins(s.launch, "failed") || !strcmp(s.lan, "lost")) bad = 1;
    if (*s.detail && !begins(s.detail, "refused: ") && strcmp(s.lan, "joined")) more(say, L"(%S)", s.detail);
    if (*s.script || *s.fatal) {
        more(say, L"A script of this mission is not the one the mod knows. Has your game another language than English? Please report it with the file cw3coop.log. (%S)", *s.script ? s.script : s.fatal);
        bad = 1;
    }
    if (different) {
        if (!begins(s.launch, "inlevel")) more(say, L"%s", APART);
        bad = 1;
    }
    if (*s.error) more(say, L"The game said: %S", s.error), bad = 1;
    return bad;
}

// ---- help ---------------------------------------------------------------------------------------

const Help words_help[] = {
    {L"Windows asks about the network",
        L"iw5sp.exe is Modern Warfare 3. Allow it on both PCs, for private networks, and with a VPN for public ones too. The question can hide behind the game: press Alt+Tab.\n"
        L"You pressed Cancel? Open Windows Security, Firewall & network protection, Allow an app through firewall, Change settings, and tick iw5sp.exe. This program changes no setting of Windows."},
    {L"Your friend is in another home",
        L"Your address at home does not work from there. Both of you need the same VPN program, one that joins two PCs into a private network. We used Radmin VPN. "
        L"Make a network in it with a good password. The one who hosts presses \"Other networks\" here and reads out that address.\n"
        L"Do not open a port in your router for this: anybody could come in."},
    {L"Play only with a friend you trust",
        L"Your two games are directly connected, with network code from 2011, and the connection is not encrypted. Never play with strangers or in a public network."},
    {L"Multiplayer",
        L"Never start multiplayer while this program waits for the game. The mod is for the campaign only and lies next to the game only while a co-op game starts. A start from Steam is without it."},
    {L"winmm.dll disappears",
        L"It is a file of the mod, and some virus scanners do not like the name. Do not switch the scanner off. Tell us its name and its message."},
    {L"How far you can come",
        L"Two people have finished the missions marked \"fully working\". After one the next should start by itself, even one that nobody has tried. Switch takes you both to another."},
};
const int words_help_count = ARRAYSIZE(words_help);
