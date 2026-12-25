// The window of the launcher, and the same things from the command line:
//   ChungusWarfare3.exe [--folder <game folder>] [--package <folder with the mod's files>] and one of
//     --check | --install | --remove | --search | --host <map> [--skill 0..3] | --join <ip[:port]> | --disarm
//   with --host and --join also: [--port n] [--set "key = value"]... [--no-start]
// The command line writes what it did and ends with 0 (good) or 1. Without --no-start it waits until the game has taken the mod.
#include "launcher.h"

#include <commdlg.h>
#include <math.h>
#include <shellapi.h>
#include <shlobj.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <wchar.h>

#include "../mod_version.h"
#include "film.h"
#include "look.h"
#include "resource.h"

#pragma comment(lib, "user32.lib")
#pragma comment(lib, "gdi32.lib")
#pragma comment(lib, "ole32.lib")
#pragma comment(lib, "comctl32.lib")

#define INSTALL_HELP L"Your own files stay as they are. The mod gets a folder of its own, cw3coop, next to the game. Your saved games are not touched, and Remove takes the mod away again.\nYour friend does the same on his PC. Then one of you hosts and the other one joins."
#define PLAY_HELP L"One hosts, the other one joins. In the same home the address can stay empty. Different homes: see Firewall and other help.\nOnly play with a friend you trust."

#define AGAIN_HELP L"Press Install the mod again. If the file goes away once more, stop there: tell us the name of your virus scanner and what it said."

#define WM_FILM (WM_APP + 1) // there is a new picture of the film
enum { TIMER_TICK = 1, TIMER_LATE };
#define FILM_ALONE 20000     // ms: so long it plays on while another window is in front

static wchar_t folder[PATH_ROOM], package[PATH_ROOM], settings[PATH_ROOM], exe[PATH_ROOM + 16];
static HWND window;
static int game_there, game_good, mod_good; // there: iw5sp.exe, of whatever build
static ModState mod_state;
static int blocked;             // by the firewall
static int help_open;

typedef enum { IDLE, STARTING, PLAYING } Phase;
static Phase phase;
static int hosting;
static int friend_in;           // both are connected
static int sent_mission = -1;   // the one we started, or switched to
static int trouble;             // the text about what happens now tells of something that went wrong
static const wchar_t *stuck;    // the game runs, but the mod is not in it: a headline, else NULL
static int loading;             // a mission loads just now
static char here[64];           // the map both are on, or that loads
static char followed[64];       // the one the list has gone to
static int dll_gone;            // the mod is installed, but without its winmm.dll
static ULONGLONG copied_until;  // "Copied" stands on the button
static ULONGLONG since, seen;   // when this phase began, and when the game was first there while it starts
static Address nets[12];        // where a friend can reach this PC
static int net_count, net;      // net: the one whose address is shown
static SOCKET seeker = INVALID_SOCKET; // looking for games in the network
static uint64_t seek_number;
static ULONGLONG seek_until;
static Found found[8];
static int found_count;

static void remember(const wchar_t *key, const wchar_t *value) { setup_remember(settings, key, value); }

// ---- the window ---------------------------------------------------------------------------------

// What the player is busy with. It decides what stands over the film, which controls are there and which button is the loud one.
typedef enum { NO_GAME, NO_MOD, READY, WAITING, TOGETHER, GUEST, STUCK, HELP } View;

static View view(void)
{
    if (help_open) return HELP;
    if (phase == IDLE) return !game_good ? NO_GAME : !mod_good ? NO_MOD : READY;
    return stuck ? STUCK : !hosting ? GUEST : friend_in ? TOGETHER : WAITING;
}

static void set_text(int id, const wchar_t *text) // (no flicker when nothing is new)
{
    wchar_t old[TEXT_ROOM];
    GetDlgItemTextW(window, id, old, ARRAYSIZE(old));
    if (!wcscmp(old, text)) return;
    SetDlgItemTextW(window, id, text);
    InvalidateRect(GetDlgItem(window, id), NULL, FALSE);
}

static int chosen_mission(void) { return (int)SendDlgItemMessageW(window, IDC_MISSION, LB_GETCURSEL, 0, 0); }
static int is_here(void);
static const Offer *chosen(void) { const int i = chosen_mission(); return i >= 0 && i < offer_count ? &offers[i] : NULL; }

// Is the chosen mission on the map that runs? Then there is no Switch: the game would only restart the map, and the two PCs would no
// longer be the same (docs/re/SAVES-MISSIONS.md). Prologue and Persona Non Grata are one map.
static int is_at(const Offer *o, const char *map) // the Prologue is played on the map of Persona Non Grata
{
    return o && *map && !strcmp(strcmp(o->map, "prologue") ? o->map : "sp_intro", map);
}

static int is_here(void) { return is_at(chosen(), here); }

// ---- where everything stands
// As in the menus of the game: the missions at the left, the film of the chosen one as large as it can be, and below it panels with what to
// do next. The footer has what is needed rarely, and the logo stands in its corner. What cannot be used now is not shown.
// All numbers are units of 1/96 inch.

enum {
    WIDE = 1280, HIGH = 728, EDGE = 24,
    STATE_TOP = 98, LABEL = 146, LABEL_H = 26, LIST = LABEL + LABEL_H, LIST_W = 280, LIST_H = 512, GROUP_H = 32, // GROUP_H: a heading between the missions
    FILM_X = 312, FILM_H = 516, FILM_COMES = 130, FILM_SINKS = 200,       // up to the right edge; it comes out of the dark at the left and goes into it below
    HEAD_X = 336, HEAD_END = 1250, TITLE_LINE = 464, NOTE_LINE = 498, ABOUT_H = 26, // ..._LINE: where letters stand; ABOUT_H: what the mission is about takes so much above the note
    OWN = 378, OWN_H = 80, HELP_LINE = 74, HELP_TOP = 142, HELP_W = 1130,
    PANEL = 524, STRIP = 26, BODY = PANEL + STRIP, PANEL_FOOT = 684, PANEL_END = 1184, PAD = 12, GAP = 16, // the panels
    HOST_W = 288, JOIN_W = 264, STEP_W = 400,
    FOOT = 692, FOOT_LINE = 715, LOGO_H = 112,
};

static int row_high; // of one mission: less when there are many

static int opens_group(int i) { return i > 0 && offers[i].act != offers[i - 1].act; } // (the label above the list is the first heading)

static int rows_until(int end) // how high the list is up to this one
{
    int high = 0;
    for (int i = 0; i < end; i++) high += row_high + (opens_group(i) ? GROUP_H : 0);
    return high;
}

static void measure_rows(void)
{
    row_high = 0;
    row_high = min(30, (LIST_H - rows_until(offer_count)) / offer_count);
}

static HDWP moving;
static unsigned placed; // one bit for each control that has a place in this view
#define BIT(id) (1u << ((id) - IDC_FIRST))
_Static_assert(IDC_LAST - IDC_FIRST < 32, "a bit for each control");
static COLORREF base;                             // the colour of what the next controls stand on
static COLORREF behind[IDC_LAST - IDC_FIRST + 1]; // the same for each of them

static void put_px(int id, int x, int y, int w, int h)
{
    if (moving) moving = DeferWindowPos(moving, GetDlgItem(window, id), NULL, x, y, w, h, SWP_NOZORDER | SWP_NOACTIVATE | SWP_NOCOPYBITS | SWP_SHOWWINDOW);
    placed |= BIT(id);
    behind[id - IDC_FIRST] = base;
}

static void put(int id, int x, int y, int w, int h) { put_px(id, px(x), px(y), px(x + w) - px(x), px(y + h) - px(y)); }

static void use_font(int id, Font f)
{
    if ((HFONT)SendDlgItemMessageW(window, id, WM_GETFONT, 0, 0) == look_font(f)) return;
    SendDlgItemMessageW(window, id, WM_SETFONT, (WPARAM)look_font(f), TRUE);
    if (id == IDC_ADDRESS) SendDlgItemMessageW(window, id, EM_SETMARGINS, EC_LEFTMARGIN | EC_RIGHTMARGIN, 0); // (each font brings its own)
}

static int text_width(int id, Font f)
{
    wchar_t text[300], *mark;
    GetDlgItemTextW(window, id, text, ARRAYSIZE(text));
    if (SendDlgItemMessageW(window, id, WM_GETDLGCODE, 0, 0) & DLGC_BUTTON && (mark = wcschr(text, L'&')) != NULL) wmemmove(mark, mark + 1, wcslen(mark)); // (Alt+letter)
    return look_width(f, text);
}

static int put_line(int id, Font f, int x, int baseline, int w) // one line of text; w 0: as wide as it is. Returns where it ends.
{
    const int wide = w ? px(w) : text_width(id, f) + px(2);
    use_font(id, f);
    put_px(id, px(x), px(baseline) - look_ascent(f), wide, look_height(f));
    return x + units(wide);
}

static int put_link(int id, int x, int baseline) // a button that looks like text; its frame for the keyboard needs some room around it
{
    const int wide = text_width(id, FONT_SMALL);
    look_kind(GetDlgItem(window, id), BUTTON_LINK, FONT_SMALL, base);
    put_px(id, px(x) - px(5), px(baseline) - look_ascent(FONT_SMALL) - px(3), wide + 2 * px(5), look_height(FONT_SMALL) + 2 * px(3));
    return x + units(wide);
}

static void put_button(int id, Kind kind, Font f, int x, int y, int w, int h)
{
    look_kind(GetDlgItem(window, id), kind, f, base);
    put(id, x, y, w, h);
}

static int block_high(int id, Font f, int w) // text of several lines, in pixels
{
    wchar_t text[TEXT_ROOM];
    RECT r = {0, 0, px(w), 0};
    HDC dc = GetDC(window);
    HGDIOBJ old = SelectObject(dc, look_font(f));
    GetDlgItemTextW(window, id, text, ARRAYSIZE(text));
    if (*text) DrawTextW(dc, text, -1, &r, DT_CALCRECT | DT_WORDBREAK | DT_NOPREFIX);
    SelectObject(dc, old);
    ReleaseDC(window, dc);
    return r.bottom;
}

static int put_block(int id, Font f, int x, int y, int w, int end) // the same, unless there is no room for it up to there. Returns where it ends.
{
    const int high = block_high(id, f, w);
    if (!high || y + units(high) > end) return y;
    use_font(id, f);
    put_px(id, px(x), px(y), px(w), high);
    return y + units(high);
}

// ---- the panels

typedef struct { int x, y, w; COLORREF back; int warn; const wchar_t *name; } Panel; // name NULL: a control stands in its strip
static Panel panels[3];
static int panel_count;

static void panel(int x, int w, const wchar_t *name) // what is put afterwards stands on it
{
    panels[panel_count++] = (Panel){.x = x, .y = PANEL, .w = w, .back = colour.panel, .name = name};
    base = colour.panel;
}

static void panel_named_by(int id, int x, int w) // so that programs that read a window aloud, and Alt+letter, know what belongs together
{
    panel(x, w, NULL);
    base = colour.strip;
    put_px(id, px(x) + 1, px(PANEL) + max(1, px(1)), px(x + w) - px(x) - 2, px(BODY) - px(PANEL) - max(1, px(1)) - (look_contrast() ? 1 : 0));
    base = colour.panel;
}

static Tone tone; // of the text about what happens now

static int message_high(int w, int room) // in units; chooses the tone too: smaller letters when the text needs more room than this
{
    wchar_t text[TEXT_ROOM];
    const RECT r = {0, 0, px(w), 0};
    int high = 0;
    HDC dc = GetDC(window);
    GetDlgItemTextW(window, IDC_NOW, text, ARRAYSIZE(text));
    for (tone = phase == IDLE ? MESSAGE_PLAIN : MESSAGE_LARGE; ; tone = tone == MESSAGE_LARGE ? MESSAGE_PLAIN : MESSAGE_DENSE) {
        high = units(look_message(dc, text, r, tone, 0));
        if (high <= room || tone == MESSAGE_DENSE) break;
    }
    ReleaseDC(window, dc);
    return high;
}

static void put_message(int x, int state) // what happens now, as the game tells it; the panel grows up over the film when it is long. state: with the text about the game above it
{
    enum { AIR = 8, ROOM = PANEL_FOOT - BODY - 2 * AIR };
    const int w = PANEL_END - x, wide = w - 2 * PAD, before = state ? units(block_high(IDC_STATE, FONT_TEXT, wide)) + 6 : 0;
    const int high = before + message_high(wide, ROOM - before), top = max(60, min(PANEL, PANEL_FOOT - 2 * AIR - high - STRIP));
    const int warn = trouble || (state && blocked);
    panel(x, w, warn ? L"Attention" : phase == IDLE ? L"Briefing" : L"Status");
    Panel *p = &panels[panel_count - 1];
    p->y = top, p->warn = warn, p->back = base = colour.note;
    if (state) put_block(IDC_STATE, FONT_TEXT, x + PAD, top + STRIP + AIR, wide, FOOT);
    put(IDC_NOW, x + PAD, top + STRIP + AIR + before, wide, high - before);
}

enum { CHOICE = BODY + 9, CHOICE_H = 28, PLAY = CHOICE + CHOICE_H + 8, PLAY_H = 44, LESS = PLAY + PLAY_H + 19, LEAST = LESS + 19 }; // the lines in both panels

static void put_own_address(int x, int baseline, int below) // while it does not matter yet
{
    const int room = HOST_W - 2 * PAD - 6 - 10 - units(text_width(IDC_ADDRESS, FONT_STRONG) + text_width(IDC_COPY, FONT_SMALL)) - 2; // (a network can have a long name)
    const int next = put_line(IDC_OWN_LABEL, FONT_SMALL, x, baseline, min(room, units(text_width(IDC_OWN_LABEL, FONT_SMALL)) + 2)) + 6;
    put_link(IDC_COPY, put_line(IDC_ADDRESS, FONT_STRONG, next, baseline, 0) + 10, baseline);
    if (net_count > 1) put_link(IDC_NETWORK, x, below);
}

static const Part *got_to; // the part of the chosen mission where they can go on, or NULL

static void put_host(int x)
{
    enum { ROOM = HOST_W - 2 * PAD, HALF = (ROOM - 8) / 2 };
    panel_named_by(IDC_SKILL_LABEL, x, HOST_W);
    use_font(IDC_SKILL, FONT_TEXT);
    put_px(IDC_SKILL, px(x + PAD), px(CHOICE), px(HOST_W - 2 * PAD), px(CHOICE_H));
    if (got_to) {
        put_button(IDC_CONTINUE, BUTTON_NEXT, FONT_LEAD, x + PAD, PLAY, HALF, PLAY_H);
        put_button(IDC_HOST, BUTTON_SLATE, FONT_LEAD, x + PAD + ROOM - HALF, PLAY, HALF, PLAY_H);
    } else put_button(IDC_HOST, BUTTON_NEXT, FONT_BIG, x + PAD, PLAY, ROOM, PLAY_H);
    put_own_address(x + PAD, LESS, LEAST);
}

static void put_join(int x)
{
    panel_named_by(IDC_PEER_LABEL, x, JOIN_W);
    put(IDC_PEER, x + PAD, CHOICE, JOIN_W - 2 * PAD, CHOICE_H + 240); // (with the opened list)
    put_button(IDC_JOIN, BUTTON_SLATE, FONT_BIG, x + PAD, PLAY, JOIN_W - 2 * PAD, PLAY_H);
    put_link(IDC_FIND, x + PAD, LESS);
    put_line(IDC_FOUND, FONT_SMALL, x + PAD, LEAST, JOIN_W - 2 * PAD);
}

static void put_panels(View v)
{
    const int step = phase == STARTING ? IDC_CANCEL : IDC_HOST, in = HEAD_X + PAD, wide = STEP_W - 2 * PAD;
    const int can_switch = phase == PLAYING && hosting && (v == WAITING ? chosen_mission() != sent_mission : v == TOGETHER && !loading && !is_here());
    int y = BODY + 10;
    switch (v) {
    case NO_GAME: case NO_MOD:
        panel(HEAD_X, STEP_W, L"First step");
        put_button(v == NO_GAME ? IDC_CHOOSE : IDC_INSTALL, BUTTON_NEXT, v == NO_GAME ? FONT_LEAD : FONT_BIG, in, BODY + 38, wide, 56);
        put_message(HEAD_X + STEP_W + GAP, 1);
        break;
    case READY:
        put_host(HEAD_X);
        put_join(HEAD_X + HOST_W + GAP);
        put_message(HEAD_X + HOST_W + JOIN_W + 2 * GAP, blocked);
        break;
    case WAITING: case TOGETHER: case GUEST:
        if (v == GUEST && phase != STARTING && !block_high(IDC_OTHERS, FONT_SMALL, wide)) { put_message(HEAD_X, 0); break; }
        panel(HEAD_X, STEP_W, can_switch ? L"Another mission" : v == WAITING && phase != STARTING ? L"Your address" : L"Your game");
        if (phase == STARTING || can_switch) put_button(step, v == TOGETHER ? BUTTON_NEXT : BUTTON_SLATE, FONT_LEAD, in, y, wide, 36), y += 36;
        if (v == TOGETHER) put_own_address(in, y + 20, y + 39), y += net_count > 1 ? 45 : 26;
        y = put_block(IDC_OTHERS, FONT_SMALL, in, y + (y > BODY + 10 ? 6 : 0), wide, PANEL_FOOT - 4); // (empty with a friend in, unless the game runs in full screen)
        if (v == WAITING && net_count > 1 && y + 22 < PANEL_FOOT) put_link(IDC_NETWORK, in, y + 18);
        put_message(HEAD_X + STEP_W + GAP, 0);
        break;
    case STUCK: put_message(HEAD_X, 0); break;
    case HELP: break;
    }
}

// ---- what stands over the film
// Windows cannot draw a control over something that moves, so these words are part of the picture. The controls with the same texts are there too,
// out of sight, for programs that read the window aloud.

static struct { wchar_t number[8], title[120], about[160], note[200]; Font font; int line, box, own, end; } head; // box: so wide is the one with the address, 0 without it; own: and its top

static void put_head(View v) // after the panels: it makes room for a long text
{
    int up = 0;
    for (int i = 0; i < panel_count; i++) up = max(up, PANEL - panels[i].y);
    GetDlgItemTextW(window, IDC_ABOUT, head.about, ARRAYSIZE(head.about));
    if (*head.about) up += ABOUT_H;
    head.box = 0, head.line = v == HELP ? HELP_LINE : TITLE_LINE - up, head.own = OWN - up, head.font = FONT_TITLE;
    GetDlgItemTextW(window, IDC_NUMBER, head.number, ARRAYSIZE(head.number));
    GetDlgItemTextW(window, IDC_TITLE, head.title, ARRAYSIZE(head.title));
    GetDlgItemTextW(window, IDC_NOTE, head.note, ARRAYSIZE(head.note));
    if (v != READY && v != TOGETHER) head.number[0] = 0;
    if (look_caps(NULL, head.number, 0, 0, head.font, 0, 0) + px(22) + look_caps(NULL, head.title, 0, 0, head.font, 0, 0) > px(HEAD_END - HEAD_X)) head.font = FONT_TITLE_LESS;
    base = colour.paper;
    for (int i = 0; i < 4; i++) put_px((int[]){IDC_NUMBER, IDC_TITLE, IDC_ABOUT, IDC_NOTE}[i], 0, px(HIGH) + px(20) * (i + 1), px(20), px(20));
    if (v == WAITING) { // the address is what the friend waits for
        const Offer *o = sent_mission >= 0 && sent_mission < offer_count ? &offers[sent_mission] : NULL;
        swprintf_s(head.title, ARRAYSIZE(head.title), o ? L"%s: waiting for your friend" : L"%sWaiting for your friend", o ? o->name : L"");
        base = colour.field;
        head.box = units(text_width(IDC_ADDRESS, FONT_HERO)) + 2 + 2 * 22;
        use_font(IDC_ADDRESS, FONT_HERO);
        put_px(IDC_ADDRESS, px(HEAD_X + 22), px(head.own) + (px(OWN_H) - look_height(FONT_HERO)) / 2, text_width(IDC_ADDRESS, FONT_HERO) + px(2), look_height(FONT_HERO));
        put_button(IDC_COPY, BUTTON_NEXT, FONT_BIG, HEAD_X + head.box + 12, head.own, 140, OWN_H);
    } else if (v == HELP) put_button(IDC_FIREWALL, BUTTON_NEXT, FONT_LEAD, EDGE + HELP_W - 130, HELP_LINE - 38, 130, 42);
}

static void paint_head(HDC dc, int mask) // mask: all of it white, to see where the film must not be
{
    const COLORREF white = RGB(255, 255, 255);
    int x = px(HEAD_X);
    if (head.box) {
        const RECT box = {x, px(head.own), px(HEAD_X + head.box), px(head.own + OWN_H)};
        look_caps(dc, head.title, x, px(head.own - 16), FONT_LABEL, mask ? white : colour.accent, 0);
        FillRect(dc, &box, look_brush(mask ? white : colour.line));
        if (!mask) FillRect(dc, &(RECT){box.left + max(1, px(1)), box.top + max(1, px(1)), box.right - max(1, px(1)), box.bottom - max(1, px(1))}, look_brush(colour.field));
        FillRect(dc, &(RECT){px(HEAD_X + head.box + 12), px(head.own), px(HEAD_X + head.box + 12 + 140), px(head.own + OWN_H)}, look_brush(mask ? white : colour.paper)); // (a button)
    } else {
        if (*head.number) x += look_caps(dc, head.number, x, px(head.line), head.font, mask ? white : colour.accent, 0) + px(22);
        x += look_caps(dc, head.title, x, px(head.line), head.font, mask ? white : colour.ink, 0);
        head.end = x;
    }
    const int below = head.line + NOTE_LINE - TITLE_LINE;
    if (*head.about) look_say(dc, head.about, px(HEAD_X), px(below), FONT_NOTE, mask ? white : colour.ink);
    look_say(dc, head.note, px(HEAD_X), px(*head.about ? below + ABOUT_H : below), *head.about ? FONT_NOTE_LESS : FONT_NOTE, mask ? white : *head.about ? colour.muted : colour.soft);
}

static void put_footer(View v)
{
    int x = EDGE + min(270, units(text_width(IDC_FOLDER, FONT_SMALL)) + 2); // (a long path is shortened in the middle: the names of the people need the room)
    base = colour.paper;
    put_line(IDC_FOLDER, FONT_SMALL, EDGE, FOOT_LINE, x - EDGE);
    if (v == READY || v == NO_MOD) x = put_link(IDC_CHOOSE, x + 20, FOOT_LINE);
    if (IsWindowEnabled(GetDlgItem(window, IDC_REMOVE)) && v != HELP) x = put_link(IDC_REMOVE, x + 20, FOOT_LINE);
    if (v != HELP) put_link(IDC_FIREWALL, x + 20, FOOT_LINE);
    const int wide = units(text_width(IDC_CREDIT, FONT_TEXT)) + 2;
    put_line(IDC_CREDIT, FONT_TEXT, PANEL_END - wide, FOOT_LINE, wide);
}

static void arrange(void)
{
    static View last = NO_GAME;
    static Panel last_panels[ARRAYSIZE(panels)];
    const View v = view();
    placed = 0, panel_count = 0;
    memset(panels, 0, sizeof(panels));
    moving = BeginDeferWindowPos(32);
    base = colour.paper;
    if (v == HELP) put(IDC_HELP_TEXT, EDGE, HELP_TOP, HELP_W, PANEL_FOOT - HELP_TOP);
    else {
        put(IDC_MISSION_LABEL, EDGE - 8, LABEL, LIST_W + 16, LABEL_H);
        use_font(IDC_MISSION, FONT_STRONG);
        put_px(IDC_MISSION, px(EDGE - 8), px(LIST), px(LIST_W + 16), px(LIST + rows_until(offer_count)) - px(LIST));
        if (v == READY && !blocked) put_block(IDC_STATE, FONT_SMALL, EDGE, STATE_TOP, LIST_W, LABEL + 2);
        put_panels(v);
    }
    put_head(v);
    put_footer(v);
    for (int id = IDC_FIRST; id <= IDC_LAST; id++)
        if (moving && !(placed & BIT(id))) moving = DeferWindowPos(moving, GetDlgItem(window, id), NULL, 0, 0, 0, 0, SWP_NOZORDER | SWP_NOACTIVATE | SWP_NOMOVE | SWP_NOSIZE | SWP_HIDEWINDOW);
    if (moving) EndDeferWindowPos(moving);
    if (v != last || memcmp(panels, last_panels, sizeof(panels))) RedrawWindow(window, NULL, NULL, RDW_INVALIDATE | RDW_ERASE | RDW_ALLCHILDREN);
    last = v;
    memcpy(last_panels, panels, sizeof(panels));
}

// ---- painting, and the film of the chosen mission

static RECT film_at;
static ULONGLONG in_front; // when this window was the last time
static int game_seen;      // the game runs, although it was not started here

static void paint_ground(HDC dc, int film) // everything but the film; film: this is what the film is laid over
{
    const View v = view();
    const RECT all = {0, 0, px(WIDE), px(HIGH)};
    FillRect(dc, &all, look_brush(colour.paper));
    if (!film && v != HELP) look_backdrop(dc, (RECT){px(FILM_X), 0, px(WIDE), px(FILM_H)});
    for (int i = 0; i < panel_count; i++) look_panel(dc, (RECT){px(panels[i].x), px(panels[i].y), px(panels[i].x + panels[i].w), px(PANEL_FOOT)}, px(STRIP), panels[i].name, panels[i].back, panels[i].warn);
    if (look_contrast()) FillRect(dc, &(RECT){px(EDGE), px(FOOT), px(PANEL_END), px(FOOT) + 1}, look_brush(colour.ink));
    look_name(dc, px(EDGE), px(9));
    look_draw_picture(dc, px(WIDE) - px(10), px(HIGH) - px(6));
    paint_head(dc, 0);
}

static void draw_ground(HDC to)
{
    RECT all;
    const View v = view();
    GetClientRect(window, &all);
    HDC dc = CreateCompatibleDC(to);
    HBITMAP bitmap = CreateCompatibleBitmap(to, all.right, all.bottom);
    HGDIOBJ old = SelectObject(dc, bitmap);
    paint_ground(dc, 0);
    if (!film_draw(dc) && (v == WAITING || v == TOGETHER || v == GUEST) && chosen() && !look_contrast()) film_rest(dc, chosen()->map);
    BitBlt(to, 0, 0, all.right, all.bottom, dc, 0, 0, SRCCOPY);
    SelectObject(dc, old);
    DeleteObject(bitmap);
    DeleteDC(dc);
}

static HBITMAP open_picture(HDC dc, int wide, int high, uint32_t **bits) // drawing there is as drawing in the window
{
    const BITMAPINFO how = {.bmiHeader = {.biSize = sizeof(BITMAPINFOHEADER), .biWidth = wide, .biHeight = -high, .biPlanes = 1, .biBitCount = 32}};
    HBITMAP b = CreateDIBSection(NULL, &how, DIB_RGB_COLORS, (void **)bits, NULL, 0);
    if (b) SelectObject(dc, b), SetViewportOrgEx(dc, -film_at.left, -film_at.top, NULL);
    return b;
}

static int soft_step(int at, int whole) // 0 to 256, without corners
{
    const double t = max(0.0, min(1.0, (double)at / whole));
    return (int)(t * t * (3 - 2 * t) * 256 + 0.5);
}

enum { VEIL = 190, VEIL_H = 100, VEIL_COMES = 60, VEIL_ENDS = 260 }; // of 256: how much of the film is taken away behind the title; from so much above its line
static void place_film(void) // after the size, the colours or the words over it have changed
{
    film_at = (RECT){px(FILM_X), 0, px(WIDE), px(FILM_H)};
    const int wide = film_at.right - film_at.left, high = film_at.bottom - film_at.top;
    uint32_t *ground, *letters;
    uint8_t *open = malloc((size_t)wide * high);
    int *side = malloc(wide * sizeof(*side)), *veil = malloc(wide * sizeof(*veil));
    HDC dc = CreateCompatibleDC(NULL), over = CreateCompatibleDC(NULL);
    HBITMAP one = open_picture(dc, wide, high, &ground), two = open_picture(over, wide, high, &letters);
    if (one && two && open && side && veil) {
        paint_ground(dc, 1);
        paint_head(over, 1);
        for (int i = 0; i < panel_count; i++) FillRect(over, &(RECT){px(panels[i].x), px(panels[i].y), px(panels[i].x + panels[i].w), px(PANEL_FOOT)}, look_brush(RGB(255, 255, 255)));
        GdiFlush();
        for (int x = 0; x < wide; x++) {
            side[x] = soft_step(x, px(FILM_COMES));
            veil[x] = head.box ? 0 : 256 - soft_step(film_at.left + x - head.end, px(VEIL_ENDS)); // darker behind the title: some films have large words there
        }
        for (int y = 0; y < high; y++) {
            const int soft = soft_step(high - y, px(FILM_SINKS)), down = (int)(soft * sqrt(soft / 256.0)), veiled = soft_step(y - px(head.line - VEIL_H), px(VEIL_COMES)) * VEIL >> 8;
            for (int x = 0; x < wide; x++) open[y * wide + x] = (uint8_t)((side[x] * down >> 8) * (256 - (veil[x] * veiled >> 8)) * (255 - (letters[y * wide + x] >> 8 & 255)) >> 16);
        }
        if (film_place(&(FilmPlace){.at = film_at, .under = colour.paper, .ground = ground, .open = open})) {
            InvalidateRect(window, &film_at, TRUE);
            SetTimer(window, TIMER_LATE, 150, NULL); // (the film draws the words over it too: when the disk is slow, they come without it)
        }
    }
    DeleteDC(dc), DeleteDC(over);
    if (one) DeleteObject(one);
    if (two) DeleteObject(two);
    free(open), free(side), free(veil);
}

static void no_film(void) { if (film_close()) InvalidateRect(window, &film_at, TRUE); }

static void show_film(void) // the one that belongs to what the window shows now, or none
{
    const View v = view();
    const Offer *o = chosen();
    BOOL moves = TRUE; // Windows can be told to leave out all animations: then it is one picture of the film
    if ((v != READY && v != NO_MOD) || !o || game_seen || look_contrast()) { no_film(); return; }
    SystemParametersInfoW(SPI_GETCLIENTAREAANIMATION, 0, &moves, 0);
    film_play(window, WM_FILM, folder, o->map, !moves);
}

static void draw_film(void) // there is a new picture
{
    HDC dc = GetDC(window);
    if (!film_draw(dc)) InvalidateRect(window, &film_at, TRUE); // it has gone
    ReleaseDC(window, dc);
}

static void rest_film(void) // while nobody looks at it
{
    const ULONGLONG now = GetTickCount64();
    if (!in_front || GetAncestor(GetForegroundWindow(), GA_ROOTOWNER) == window) in_front = now;
    film_hold(IsIconic(window) || now - in_front > FILM_ALONE);
}

static HBRUSH text_colours(HDC dc, int id)
{
    const COLORREF back = id >= IDC_FIRST && id <= IDC_LAST ? behind[id - IDC_FIRST] : colour.paper;
    const int soft = id == IDC_CREDIT || id == IDC_OTHERS, less = id == IDC_FOLDER || id == IDC_FOUND || id == IDC_OWN_LABEL || (id == IDC_STATE && back == colour.paper);
    SetTextColor(dc, soft ? colour.soft : less ? colour.muted : colour.ink);
    SetBkColor(dc, back);
    return look_brush(back);
}

static void draw_item(const DRAWITEMSTRUCT *d)
{
    if (d->CtlType == ODT_BUTTON) look_draw_button(d);
    else if (d->CtlID == IDC_NOW) look_draw_message(d, tone);
    else if (d->CtlID == IDC_HELP_TEXT) look_draw_help(d, words_help, words_help_count);
    else if (d->CtlID == IDC_PEER) look_draw_found(d);
    else if (d->CtlID == IDC_SKILL) look_draw_choice(d);
    else if (d->CtlID == IDC_MISSION_LABEL) look_draw_label(d, colour.paper, px(8));
    else if (d->CtlID == IDC_SKILL_LABEL || d->CtlID == IDC_PEER_LABEL) look_draw_label(d, colour.strip, px(PAD) - 1);
    else if (d->CtlID == IDC_MISSION && d->itemID < (UINT)offer_count) {
        const Offer *o = &offers[d->itemID];
        wchar_t number[8];
        swprintf_s(number, ARRAYSIZE(number), L"%02d", o->number);
        look_draw_row(d, number, o->name, missions_tag(o->tried), o->good, opens_group(d->itemID) ? missions_act(o->act) : NULL, px(GROUP_H));
    }
}

static void scale_window(int scale, const RECT *at) // at: where Windows wants it after a change of the screen, or NULL for the middle
{
    RECT r, all, edge = {0};
    MONITORINFO m = {.cbSize = sizeof(m)};
    const DWORD style = (DWORD)GetWindowLongPtrW(window, GWL_STYLE), more = (DWORD)GetWindowLongPtrW(window, GWL_EXSTYLE);
    GetMonitorInfoW(at ? MonitorFromRect(at, MONITOR_DEFAULTTONEAREST) : MonitorFromWindow(window, MONITOR_DEFAULTTONEAREST), &m);
    const int dpi = (int)GetDpiForWindow(window);
    AdjustWindowRectExForDpi(&edge, style, FALSE, more, dpi); // (title bar and frame keep the size of the screen's scaling)
    scale = min(scale, (m.rcWork.right - m.rcWork.left - (edge.right - edge.left)) * 96 / WIDE); // a small screen: everything a little smaller
    scale = min(scale, (m.rcWork.bottom - m.rcWork.top - (edge.bottom - edge.top)) * 96 / HIGH);
    for (int id = IDC_FIRST; id <= IDC_LAST; id++) SendDlgItemMessageW(window, id, WM_SETFONT, 0, 0); // the old ones go away
    look_scale(scale);
    look_picture(GetModuleHandleW(NULL), PNG_LOGO, px(LOGO_H));
    r = (RECT){0, 0, px(WIDE), px(HIGH)};
    AdjustWindowRectExForDpi(&r, style, FALSE, more, dpi);
    const int w = r.right - r.left, h = r.bottom - r.top;
    SetWindowPos(window, NULL, at ? at->left : (m.rcWork.left + m.rcWork.right - w) / 2, at ? at->top : (m.rcWork.top + m.rcWork.bottom - h) / 2, w, h, SWP_NOZORDER | SWP_NOACTIVATE);
    GetClientRect(window, &all); // some themes have a thicker frame than Windows says, and then the footer would be cut
    if (all.right != px(WIDE) || all.bottom != px(HIGH)) SetWindowPos(window, NULL, 0, 0, w + px(WIDE) - all.right, h + px(HIGH) - all.bottom, SWP_NOMOVE | SWP_NOZORDER | SWP_NOACTIVATE);
    SendMessageW(window, WM_SETICON, ICON_SMALL, (LPARAM)LoadImageW(GetModuleHandleW(NULL), MAKEINTRESOURCEW(1), IMAGE_ICON, GetSystemMetricsForDpi(SM_CXSMICON, dpi), GetSystemMetricsForDpi(SM_CYSMICON, dpi), LR_SHARED));
    SendMessageW(window, WM_SETICON, ICON_BIG, (LPARAM)LoadImageW(GetModuleHandleW(NULL), MAKEINTRESOURCEW(1), IMAGE_ICON, GetSystemMetricsForDpi(SM_CXICON, dpi), GetSystemMetricsForDpi(SM_CYICON, dpi), LR_SHARED));

    for (int i = 0; i < offer_count; i++) SendDlgItemMessageW(window, IDC_MISSION, LB_SETITEMHEIGHT, i, px(LIST + rows_until(i + 1)) - px(LIST + rows_until(i)));
    SendDlgItemMessageW(window, IDC_SKILL, LB_SETITEMHEIGHT, 0, px(CHOICE_H));
    SendDlgItemMessageW(window, IDC_SKILL, LB_SETCOLUMNWIDTH, px(HOST_W - 2 * PAD) / 4, 0);
    HWND peer = GetDlgItem(window, IDC_PEER);
    RECT box;
    SendMessageW(peer, WM_SETFONT, (WPARAM)look_font(FONT_TEXT), 0);
    GetWindowRect(peer, &box);
    const int border = box.bottom - box.top - (int)SendMessageW(peer, CB_GETITEMHEIGHT, (WPARAM)-1, 0);
    SendMessageW(peer, CB_SETITEMHEIGHT, (WPARAM)-1, px(CHOICE_H) - border);
    SendMessageW(peer, CB_SETITEMHEIGHT, 0, px(28));
    SendMessageW(peer, CB_SETDROPPEDWIDTH, px(STEP_W), 0);
}

// ---- what it says

static int next_step(void) // the button for the next thing to do
{
    switch (view()) {
    case NO_GAME: return IDC_CHOOSE;
    case NO_MOD: return IDC_INSTALL;
    case WAITING: return IDC_COPY;
    case GUEST: return phase == STARTING ? IDC_CANCEL : IDC_FIREWALL;
    case TOGETHER: return loading || is_here() ? IDC_MISSION : IDC_HOST;
    case STUCK: case HELP: return IDC_FIREWALL; // (it says "Back" in the help)
    default: return got_to ? IDC_CONTINUE : IDC_HOST;
    }
}

static void keep_focus(void) // the control with the focus may have gone: the keyboard needs another one
{
    HWND f = GetFocus();
    if (GetActiveWindow() != window || (f && f != window && IsWindowVisible(f) && IsWindowEnabled(f))) return;
    SendMessageW(window, WM_NEXTDLGCTL, (WPARAM)GetDlgItem(window, next_step()), TRUE);
}

static const wchar_t *net_name(int i) // at most so much that it fits
{
    static wchar_t name[2][28];
    static int n;
    wchar_t *out = name[n++ & 1];
    if (nets[i].main) return L"at home";
    if (wcsncpy_s(out, ARRAYSIZE(name[0]), nets[i].name, 24) == 0 && wcslen(nets[i].name) > 24) wcscat_s(out, ARRAYSIZE(name[0]), L"...");
    return out;
}

static int told_full; // the sentence about full screen stands there

static void say_address(View v) // which address this is, and the way to the others
{
    wchar_t text[300], other[100] = L"Other &networks";
    const int home = !net_count || nets[net].main, next = net_count ? (net + 1) % net_count : 0;
    if (home) wcscpy_s(text, ARRAYSIZE(text), L"Your address at home");
    else swprintf_s(text, ARRAYSIZE(text), L"Address in %s", net_name(net));
    set_text(IDC_OWN_LABEL, text);
    if (home && net_count < 2) wcscpy_s(text, ARRAYSIZE(text), L"Is your friend in another home? Then this address does not work for him. Both of you need the same VPN program first, see Firewall and other help.");
    else if (home) wcscpy_s(text, ARRAYSIZE(text), L"Is your friend in another home? Then this address does not work for him. He needs the one of the VPN program that both of you use.");
    else swprintf_s(text, ARRAYSIZE(text), L"This address works only for a friend who is in the same VPN as you, %s.", net_name(net));
    // In true full screen the game loses its picture for a moment when he goes to this window and back, and the friend's game waits for it.
    const int plays = v == TOGETHER || v == GUEST;
    told_full = plays && setup_is_fullscreen(folder);
    if (plays) wcscpy_s(text, ARRAYSIZE(text), told_full ? L"Your game runs in full screen. In its video settings, \"Windowed (no border)\" avoids pauses for your friend when you switch with Alt+Tab." : L"");
    set_text(IDC_OTHERS, text);
    if (v == WAITING && net_count > 1) swprintf_s(other, ARRAYSIZE(other), L"Other &networks: show %S (%s)", nets[next].ip, net_name(next));
    set_text(IDC_NETWORK, other);
}

static void refresh(void) // after anything has changed
{
    wchar_t text[128], waiting[200];
    const Offer *o = chosen();
    const View v = view();
    got_to = v == READY && o ? setup_part(folder, o->map) : NULL;
    const wchar_t *title = o ? o->name : L"Choose a mission", *note = L"", *about = o && (v == READY || v == TOGETHER) ? missions_about(o->map) : L"";
    switch (v) {
    case NO_GAME:
        title = game_there ? L"The mod does not fit this game" : L"Where is your game?";
        note = L"Chungus Warfare 3 is made for the campaign of Modern Warfare 3 (2011).";
        break;
    case NO_MOD:
        title = dll_gone ? L"A file of the mod is missing" : mod_state == MOD_OTHER_VERSION ? L"Update the mod first" : L"Install the mod first";
        note = dll_gone ? L"Install brings it back. Your friend has nothing to do." : L"You and your friend both need it, in the same version.";
        break;
    case READY:
        if (got_to) swprintf_s(waiting, ARRAYSIZE(waiting), L"Last time you got to %S. One of you presses Continue, the other one Join.", got_to->words), note = waiting;
        else if (o) note = missions_note(o->tried);
        break;
    case WAITING:
        if (!net_count) note = L"This PC is in no network: your friend cannot reach it.";
        else {
            swprintf_s(waiting, ARRAYSIZE(waiting), L"This is your address %s%s. Your friend types it in and presses Join.", nets[net].main ? L"at home" : L"in ", nets[net].main ? L"" : net_name(net));
            note = waiting;
        }
        break;
    case TOGETHER:
        if (loading) note = is_here() && o ? missions_note(o->tried) : L"Switch takes both of you there, as soon as the mission that loads now has begun.";
        else note = is_here() ? L"Pick another mission in the list, and you can switch to it together." : L"Switch takes both of you to this mission. The difficulty stays as it is.";
        break;
    case STUCK: title = stuck, note = L"Close the game. This window then goes back to the start by itself."; break;
    case GUEST:
        title = L"Your friend's game";
        note = L"Your friend chooses the mission and the difficulty.";
        break;
    case HELP:
        title = L"Help";
        note = L"More is in READ ME FIRST.txt, next to this program.";
        break;
    }
    set_text(IDC_TITLE, title);
    set_text(IDC_ABOUT, about);
    set_text(IDC_NOTE, note);
    swprintf_s(text, ARRAYSIZE(text), o ? L"%02d" : L"", o ? o->number : 0);
    set_text(IDC_NUMBER, text);
    set_text(IDC_INSTALL, dll_gone ? L"&Install the mod again" : mod_state == MOD_OTHER_VERSION ? L"&Update the mod" : L"&Install the mod");
    set_text(IDC_CHOOSE, v == NO_GAME ? L"&Choose the folder of the game" : L"&Choose another folder");
    set_text(IDC_FIREWALL, v == HELP ? L"&Back" : L"Fire&wall and other help");
    if (phase == PLAYING && hosting) swprintf_s(text, ARRAYSIZE(text), L"&Switch to %s", o ? o->name : L"this mission");
    set_text(IDC_HOST, phase == PLAYING && hosting ? text : got_to ? L"Start o&ver" : L"&Host this mission");
    say_address(v);
    arrange();
    place_film();
    show_film();
    keep_focus();
}

static void say_as(const wchar_t *text, int bad)
{
    wchar_t old[TEXT_ROOM];
    GetDlgItemTextW(window, IDC_NOW, old, ARRAYSIZE(old));
    if (!wcscmp(old, text) && trouble == bad) return;
    if (bad) help_open = 0; // it has to be seen
    trouble = bad;
    set_text(IDC_NOW, text);
    InvalidateRect(GetDlgItem(window, IDC_NOW), NULL, FALSE);
    refresh();
}

static void say_now(const wchar_t *text) { say_as(text, 0); }
static void say_trouble(const wchar_t *text) { say_as(text, 1); }

static void enable(int id, int on) { EnableWindow(GetDlgItem(window, id), on); }

static void show_buttons(void)
{
    const int idle = phase == IDLE;
    enable(IDC_CHOOSE, idle);
    enable(IDC_INSTALL, idle && game_good && !mod_good);
    enable(IDC_REMOVE, idle && mod_state != MOD_NOT_THERE); // also in a game that has been updated
    enable(IDC_HOST, (idle && mod_good) || (phase == PLAYING && hosting));
    enable(IDC_CONTINUE, idle && mod_good);
    enable(IDC_JOIN, idle && mod_good);
    refresh();
}

static void look_at_game(void)
{
    Say say = {L""};
    if (!*folder) setup_find_game(NULL, folder, PATH_ROOM, &say);
    set_text(IDC_FOLDER, *folder ? folder : L"(no game found)");
    swprintf_s(exe, ARRAYSIZE(exe), L"%s\\iw5sp.exe", folder);
    game_there = *folder && GetFileAttributesW(exe) != INVALID_FILE_ATTRIBUTES;
    game_good = 0, mod_state = MOD_NOT_THERE;
    if (*folder) {
        setup_disarm(folder); // a start that never happened, whatever build of the game is there now
        words_idle(folder, package, &game_good, &mod_state, &say);
    }
    mod_good = game_good && mod_state == MOD_READY;
    dll_gone = game_good && !mod_good && setup_dll_gone(folder);
    blocked = mod_good && network_firewall(exe) == WALL_BLOCKED;
    if (blocked) wcscpy_s(say.text, TEXT_ROOM, L"The firewall of Windows blocks the game: your friend cannot reach you. See Firewall and other help."); // (more important than "ready", and there is no room for both)
    set_text(IDC_STATE, say.text);
    show_buttons();
}

static const wchar_t *idle_help(void) // what to do next, as long as nothing has happened
{
    if (mod_good) return PLAY_HELP;
    if (game_good) return dll_gone ? AGAIN_HELP : INSTALL_HELP;
    if (game_there) return L"Do you have the game twice? Then choose the other folder. Nothing is changed there before you press Install.";
    return L"Look for the folder with iw5sp.exe in it. Nothing is changed there before you press Install.";
}

static void show_addresses(void) // where a friend can reach us
{
    Address all[ARRAYSIZE(nets)], now[ARRAYSIZE(nets)];
    wchar_t wanted[64], text[32] = L"no network";
    int count = 0;
    memset(all, 0, sizeof(all)), memset(now, 0, sizeof(now));
    const int n = network_addresses(all, ARRAYSIZE(all));
    for (int i = 0; i < n; i++) if (!network_inside_pc(&all[i])) now[count++] = all[i];
    if (count == net_count && !memcmp(now, nets, sizeof(nets)) && GetWindowTextLengthW(GetDlgItem(window, IDC_ADDRESS))) return;
    memcpy(nets, now, sizeof(nets));
    net_count = count, net = 0;
    GetPrivateProfileStringW(L"launcher", L"network", L"", wanted, ARRAYSIZE(wanted), settings); // the one shown last time
    for (int i = 0; i < count; i++) if (!wcscmp(nets[i].name, wanted)) { net = i; break; }
    if (count) swprintf_s(text, ARRAYSIZE(text), L"%S", nets[net].ip);
    set_text(IDC_ADDRESS, text);
    refresh();
}

static void next_network(void)
{
    wchar_t text[32];
    if (net_count < 2) return;
    net = (net + 1) % net_count;
    remember(L"network", nets[net].main ? NULL : nets[net].name);
    swprintf_s(text, ARRAYSIZE(text), L"%S", nets[net].ip);
    set_text(IDC_ADDRESS, text);
    refresh();
}

static void choose_folder(void)
{
    wchar_t path[PATH_ROOM];
    BROWSEINFOW b = {.hwndOwner = window, .lpszTitle = L"The folder of Modern Warfare 3 (2011), where iw5sp.exe is", .ulFlags = BIF_RETURNONLYFSDIRS | BIF_NEWDIALOGSTYLE | BIF_NONEWFOLDERBUTTON};
    PIDLIST_ABSOLUTE id = SHBrowseForFolderW(&b);
    if (!id) return;
    if (SHGetPathFromIDListEx(id, path, PATH_ROOM, GPFIDL_DEFAULT)) {
        no_film();
        wcscpy_s(folder, PATH_ROOM, path);
        remember(L"folder", folder);
        look_at_game();
        say_now(idle_help());
    }
    CoTaskMemFree(id);
}

static void set_phase(Phase p)
{
    phase = p;
    since = GetTickCount64();
    seen = 0, friend_in = 0, loading = 0, here[0] = 0, followed[0] = 0;
    stuck = NULL;
    help_open = 0;
    show_buttons();
}

static void play(int host, const Part *part) // part: go on there, NULL: from the beginning
{
    wchar_t text[128];
    char peer[32] = "";
    Say say = {L""};
    const Offer *o = chosen();
    const int skill = (int)SendDlgItemMessageW(window, IDC_SKILL, LB_GETCURSEL, 0, 0);
    if (!host) {
        GetDlgItemTextW(window, IDC_PEER, text, ARRAYSIZE(text));
        if (!text[wcsspn(text, L" ")]) strcpy_s(peer, sizeof(peer), "search"); // the mod looks for the game in the home network itself
        else if (!network_good_peer(text, peer)) {
            say_trouble(L"This is not an address. Type the one your friend sees in this program, for example 192.168.1.20. Or leave it empty: then the game looks in your home network.");
            SetFocus(GetDlgItem(window, IDC_PEER));
            return;
        }
        remember(L"friend", text);
    } else {
        swprintf_s(text, ARRAYSIZE(text), L"%S", o ? o->map : "");
        remember(L"mission", text);
        swprintf_s(text, ARRAYSIZE(text), L"%d", skill);
        remember(L"difficulty", text);
    }
    const Play p = {.host = host, .map = o ? o->map : "", .skill = max(0, skill), .start = part ? part->start : NULL, .peer = peer};
    no_film(); // the game wants its files, and the PC, for itself
    if (!setup_arm(folder, &p, &say) || !setup_start_game(folder, &say)) { setup_disarm(folder); look_at_game(); say_trouble(say.text); return; }
    hosting = host;
    sent_mission = chosen_mission();
    set_phase(STARTING);
    say_now(L"The game is starting. Steam may ask something first.\nIf Windows asks whether iw5sp.exe may use the network, allow it. The question can hide behind the game: press Alt+Tab.");
}

static wchar_t notice[200];     // shown for some seconds instead of how the game is going
static ULONGLONG notice_until;

static void switch_mission(void) // the game is running and we are its host
{
    const Offer *o = chosen();
    Say say = {L""};
    if (!o) return;
    const int good = setup_switch(folder, o->map, &say);
    if (good) {
        wchar_t map[40];
        swprintf_s(map, ARRAYSIZE(map), L"%S", o->map);
        remember(L"mission", map);
        if (friend_in) swprintf_s(notice, ARRAYSIZE(notice), L"Both of you are going to %s. The difficulty stays as it is.", o->name);
        else swprintf_s(notice, ARRAYSIZE(notice), L"%s starts when your friend is in. The difficulty stays as it is.", o->name);
        sent_mission = chosen_mission();
    } else wcsncpy_s(notice, ARRAYSIZE(notice), say.text, _TRUNCATE);
    notice_until = GetTickCount64() + 6000;
    say_as(notice, !good);
    refresh();
}

static void stop_seeking(void)
{
    if (seeker != INVALID_SOCKET) closesocket(seeker);
    seeker = INVALID_SOCKET;
    enable(IDC_FIND, 1);
}

static void run_find(void)
{
    stop_seeking();
    found_count = 0;
    SendDlgItemMessageW(window, IDC_PEER, CB_RESETCONTENT, 0, 0);
    if ((seeker = network_seek_open()) == INVALID_SOCKET) { SetDlgItemTextW(window, IDC_FOUND, L"no network"); return; }
    seek_number = GetTickCount64() * 2654435761u ^ GetCurrentProcessId();
    seek_until = GetTickCount64() + 5000;
    if (GetFocus() == GetDlgItem(window, IDC_FIND)) SetFocus(GetDlgItem(window, IDC_PEER)); // what it finds appears there
    enable(IDC_FIND, 0);
    SetDlgItemTextW(window, IDC_FOUND, L"looking...");
}

static void seek_more(void)
{
    wchar_t text[200];
    Found f;
    if (seeker == INVALID_SOCKET) return;
    while (network_heard(seeker, seek_number, &f)) {
        int known = 0;
        for (int i = 0; i < found_count; i++) known |= found[i].id == f.id;
        if (known || found_count == ARRAYSIZE(found)) continue;
        found[found_count++] = f;
        const int same = !strcmp(f.version, CW3_VERSION);
        swprintf_s(text, ARRAYSIZE(text), L"%S  (%S, %s%s)", f.peer, f.name, *f.map ? missions_name(f.map) : L"no mission yet", same ? L"" : L", OTHER VERSION");
        SendDlgItemMessageW(window, IDC_PEER, CB_ADDSTRING, 0, (LPARAM)text);
        if (found_count == 1) SendDlgItemMessageW(window, IDC_PEER, CB_SETCURSEL, 0, 0);
        else SendDlgItemMessageW(window, IDC_PEER, CB_SHOWDROPDOWN, TRUE, 0);
    }
    if (found_count) { swprintf_s(text, ARRAYSIZE(text), found_count == 1 ? L"1 game found" : L"%d games found", found_count); set_text(IDC_FOUND, text); }
    if (GetTickCount64() < seek_until) { network_seek(seeker, seek_number, 28960); return; }
    if (!found_count) SetDlgItemTextW(window, IDC_FOUND, L"none found");
    stop_seeking();
}

static int to_clipboard(const wchar_t *text)
{
    const size_t size = (wcslen(text) + 1) * sizeof(*text);
    if (!OpenClipboard(window)) return 0; // another program has it just now
    HGLOBAL h = GlobalAlloc(GMEM_MOVEABLE, size);
    void *p = h ? GlobalLock(h) : NULL;
    if (p) { memcpy(p, text, size); GlobalUnlock(h); }
    const int ok = p && EmptyClipboard() && SetClipboardData(CF_UNICODETEXT, h) != NULL;
    if (!ok && h) GlobalFree(h);
    CloseClipboard();
    return ok;
}

static void copy_address(void)
{
    wchar_t text[64];
    GetDlgItemTextW(window, IDC_ADDRESS, text, ARRAYSIZE(text));
    set_text(IDC_COPY, net_count && to_clipboard(text) ? L"Copied" : L"Not copied");
    copied_until = GetTickCount64() + 2000;
    refresh();
}

static void while_starting(int runs)
{
    const ULONGLONG now = GetTickCount64();
    Say say = {L""};
    if (runs && !seen) seen = now;
    switch (setup_start(folder, runs, now - since, seen ? now - seen : 0)) {
    case START_PLAYS: set_phase(PLAYING); return;
    case START_WAIT:
        if (!stuck || runs) return;
        // it has been closed: goes on below
    case START_NEVER:
        wcscpy_s(say.text, TEXT_ROOM, stuck ? L"The mod was not in the game. It is out of the way again. Try once more. If that does not help, send the file cw3coop.log from the folder cw3coop to the people who make the mod."
                                            : L"The game did not start within five minutes. The mod is out of its way again. Try once more.");
        break;
    case START_UPDATED:
        stuck = L"The game has been updated";
        if (now >= notice_until) say_trouble(L"The mod is off. Steam has brought a version of the game that it does not know yet. Look for a newer version of the mod.\nYou can still play the game alone, as always.");
        return;
    case START_SILENT:
        stuck = L"The mod is not in the game";
        if (now >= notice_until) say_trouble(L"The game runs without the mod. Close it and try once more.\nIf it happens again, send the file cw3coop.log from the folder cw3coop to the people who make the mod.");
        return;
    case START_MULTIPLAYER: wcscpy_s(say.text, TEXT_ROOM, L"Multiplayer was started, not the campaign. The mod never runs with it. Close it, then start again from here."); break;
    case START_TAKEN: wcscpy_s(say.text, TEXT_ROOM, AGAIN_HELP); break;
    }
    if (!setup_disarm(folder)) wcscat_s(say.text, TEXT_ROOM, L"\nBut winmm.dll of the mod is still next to the game, something holds it. Close the game, then close this window and open it again.");
    set_phase(IDLE);
    look_at_game();
    if (game_good) say_trouble(say.text);
    else say_now(idle_help()); // it has been updated: what to do stands above it
}

static int wall_now(void) // while nobody comes: does Windows let him in? The answer changes when the player has seen its question.
{
    static ULONGLONG alone_since, asked;
    static int wall;
    const ULONGLONG now = GetTickCount64();
    if (!hosting || friend_in) { alone_since = 0; return 0; }
    if (!alone_since || alone_since < since) alone_since = now, asked = 0, wall = 0;
    if (now - alone_since > 20000 && now - asked > 10000) asked = now, wall = network_firewall(exe);
    return wall;
}

static void follow(void) // the list goes along when another mission begins, unless the host has picked one to switch to
{
    const Offer *o = chosen();
    if (!*here || !strcmp(here, followed)) return;
    const int along = !hosting || is_at(o, followed);
    strcpy_s(followed, sizeof(followed), here);
    wchar_t played[64];
    swprintf_s(played, ARRAYSIZE(played), L"%S", is_here() ? o->map : here);
    remember(L"mission", played); // the next time the window opens with it, and with what Continue would go on with
    if (along && !is_here()) for (int i = 0; i < offer_count; i++) if (!strcmp(offers[i].map, here)) SendDlgItemMessageW(window, IDC_MISSION, LB_SETCURSEL, i, 0);
}

static void while_playing(int runs)
{
    static int gone;
    char value[256];
    Say say;
    if (runs == 1) {
        const int before = friend_in * 2 + loading;
        char was[sizeof(here)];
        strcpy_s(was, sizeof(was), here);
        gone = 0;
        setup_status(folder, "lan", value, sizeof(value));
        friend_in = !strcmp(value, "joined");
        setup_status(folder, "launch", value, sizeof(value));
        loading = !strncmp(value, "loading", 7);
        here[0] = 0;
        if (loading || !strncmp(value, "inlevel", 7)) strncpy_s(here, sizeof(here), value + 7 + strspn(value + 7, " "), _TRUNCATE);
        const Going g = {.hosting = hosting, .ran = GetTickCount64() - since, .wall = wall_now()};
        if (GetTickCount64() >= notice_until) say_as(say.text, words_going(folder, &g, &say));
        follow();
        if (friend_in * 2 + loading != before || strcmp(was, here)) refresh();
        return;
    }
    if (++gone < 6) return; // three seconds
    gone = 0;
    setup_status(folder, "game_error", value, sizeof(value));
    if (*value) swprintf_s(say.text, TEXT_ROOM, L"The game has ended. It said: %S", value);
    else swprintf_s(say.text, TEXT_ROOM, L"The game has ended. The next start from Steam is without the mod.");
    set_phase(IDLE);
    look_at_game();
    say_as(say.text, *value != 0);
}

static void tick(void)
{
    static int slow;
    if (copied_until && GetTickCount64() > copied_until) { copied_until = 0; set_text(IDC_COPY, L"Cop&y"); refresh(); }
    if (slow++ % 10 == 0) {
        show_addresses();
        if ((view() == TOGETHER || view() == GUEST) && setup_is_fullscreen(folder) != told_full) refresh(); // he has changed it in the game
        if (phase == IDLE && mod_good && setup_dll_gone(folder)) { look_at_game(); say_trouble(AGAIN_HELP); }
        const int seen_now = phase == IDLE && setup_game_runs(folder) != 0;
        if (seen_now != game_seen) game_seen = seen_now, show_film();
    }
    rest_film();
    seek_more();
    if (phase == IDLE) return;
    const int runs = setup_game_runs(folder);
    if (phase == STARTING) while_starting(runs);
    else while_playing(runs);
}

static int let_go(void) // closing the window: 1 when nothing of ours is left next to the game
{
    if (phase != STARTING || setup_disarm(folder)) return 1;
    notice_until = GetTickCount64() + 6000;
    say_now(stuck ? L"Close the game first. Then this window can close too: the mod has to be put aside." : L"The game is just starting. Wait a moment, then close this window.");
    return 0;
}

static void fill_lists(void)
{
    wchar_t text[128], map[40];
    missions_load();
    measure_rows();
    SetDlgItemTextW(window, IDC_MISSION_LABEL, missions_act(offers[0].act));
    int first = -1; // that two people have finished: the one to begin with
    for (int i = 0; i < offer_count; i++) {
        swprintf_s(text, ARRAYSIZE(text), L"%s, %s", offers[i].name, missions_tag(offers[i].tried)); // (for programs that read a window aloud)
        SendDlgItemMessageW(window, IDC_MISSION, LB_ADDSTRING, 0, (LPARAM)text);
        if (first < 0 && offers[i].good == 2) first = i;
    }
    static const wchar_t *const skills[] = {L"Recruit", L"Regular", L"Hardened", L"Veteran"};
    for (int i = 0; i < 4; i++) SendDlgItemMessageW(window, IDC_SKILL, LB_ADDSTRING, 0, (LPARAM)skills[i]);
    SendDlgItemMessageW(window, IDC_SKILL, LB_SETCURSEL, GetPrivateProfileIntW(L"launcher", L"difficulty", 1, settings), 0);
    GetPrivateProfileStringW(L"launcher", L"mission", L"", text, ARRAYSIZE(text), settings);
    SendDlgItemMessageW(window, IDC_MISSION, LB_SETCURSEL, max(0, first), 0);
    for (int i = 0; i < offer_count; i++) {
        swprintf_s(map, ARRAYSIZE(map), L"%S", offers[i].map);
        if (!_wcsicmp(map, text)) SendDlgItemMessageW(window, IDC_MISSION, LB_SETCURSEL, i, 0);
    }
    GetPrivateProfileStringW(L"launcher", L"friend", L"", text, ARRAYSIZE(text), settings);
    SetDlgItemTextW(window, IDC_PEER, text);
    SendDlgItemMessageW(window, IDC_PEER, CB_SETCUEBANNER, 0, (LPARAM)L"empty: in my home network");
}

static void fill_help(void) // (the text itself is for programs that read a window aloud)
{
    static wchar_t text[4000];
    for (int i = 0; i < words_help_count; i++) wcscat_s(text, ARRAYSIZE(text), words_help[i].title), wcscat_s(text, ARRAYSIZE(text), L".\n"), wcscat_s(text, ARRAYSIZE(text), words_help[i].text), wcscat_s(text, ARRAYSIZE(text), L"\n");
    SetDlgItemTextW(window, IDC_HELP_TEXT, text);
}

static void dress_controls(void)
{
    static const int buttons[] = {IDC_CHOOSE, IDC_INSTALL, IDC_REMOVE, IDC_HOST, IDC_CONTINUE, IDC_COPY, IDC_JOIN, IDC_FIND, IDC_CANCEL, IDC_FIREWALL, IDC_NETWORK};
    for (int i = 0; i < ARRAYSIZE(buttons); i++) look_button(GetDlgItem(window, buttons[i]));
    look_list(GetDlgItem(window, IDC_MISSION));
    look_list(GetDlgItem(window, IDC_SKILL));
    look_combo(GetDlgItem(window, IDC_PEER));
    SendDlgItemMessageW(window, IDC_ADDRESS, EM_SETMARGINS, EC_LEFTMARGIN | EC_RIGHTMARGIN, 0);
}

static void open_window(void)
{
    wchar_t text[64];
    swprintf_s(text, ARRAYSIZE(text), L"Chungus Warfare 3   %S", CW3_VERSION);
    SetWindowTextW(window, text);
    SetDialogDpiChangeBehavior(window, DDC_DISABLE_ALL, DDC_DISABLE_ALL); // scale_window does it
    look_colours();
    look_frame(window);
    dress_controls();
    fill_lists();
    fill_help();
    scale_window(GetDpiForWindow(window), NULL);
    look_at_game();
    say_now(idle_help());
    tick();
    SetTimer(window, TIMER_TICK, 500, NULL);
}

static void show_help(int open)
{
    help_open = open;
    refresh();
    keep_focus();
}

static void press(int id) // a button, or Enter somewhere else (IDOK)
{
    Say say = {L""};
    int good;
    switch (id) {
    case IDC_CHOOSE: choose_folder(); break;
    case IDC_INSTALL: no_film(); good = setup_install(folder, package, &say); look_at_game(); say_as(say.text, !good); break;
    case IDC_REMOVE: no_film(); good = setup_remove(folder, &say); look_at_game(); say_as(say.text, !good); break;
    case IDC_HOST: if (phase == PLAYING) switch_mission(); else play(1, NULL); break;
    case IDC_CONTINUE: play(1, got_to); break;
    case IDC_JOIN: play(0, NULL); break;
    case IDC_FIND: run_find(); break;
    case IDC_COPY: copy_address(); break;
    case IDC_NETWORK: next_network(); break;
    case IDC_FIREWALL: show_help(!help_open); break;
    case IDC_CANCEL:
        if (setup_disarm(folder)) { set_phase(IDLE); look_at_game(); say_now(L"Stopped waiting. The mod is out of the game's way again. If the game still comes, it is the normal one."); }
        else say_now(L"The game is just starting. Wait a moment.");
        break;
    case IDOK: // in the lists and the address field; with the game running nothing should happen by accident
        if (view() == READY) press(IsChild(GetDlgItem(window, IDC_PEER), GetFocus()) ? IDC_JOIN : got_to ? IDC_CONTINUE : IDC_HOST);
        break;
    }
}

// A double click, or Enter held down, where one press is enough: the first press may have put another button under the mouse, or given
// another one the focus. (A double click on Install pressed Host too, and the game started.) 1: this message is the rest of it.
static int too_much(const MSG *m)
{
    static DWORD last;
    static View was;
    if (m->message == WM_KEYDOWN && m->wParam == VK_RETURN) return m->lParam >> 30 & 1;
    if (m->message != WM_LBUTTONDOWN) return 0;
    const View now = view();
    if (now != was && m->time - last < GetDoubleClickTime()) return 1;
    last = m->time, was = now;
    return 0;
}

static INT_PTR CALLBACK dialog(HWND w, UINT message, WPARAM wp, LPARAM lp)
{
    switch (message) {
    case WM_INITDIALOG:
        window = w;
        open_window();
        if (view() != READY) { SetFocus(GetDlgItem(w, next_step())); return FALSE; } // else the list of the missions has it
        return TRUE;
    case WM_TIMER:
        if (wp != TIMER_LATE) { tick(); return TRUE; }
        KillTimer(w, TIMER_LATE);
        if (film_late()) InvalidateRect(w, &film_at, TRUE);
        return TRUE;
    case WM_CLOSE: if (let_go()) DestroyWindow(w); return TRUE;
    case WM_COMMAND:
        if (LOWORD(wp) == IDC_MISSION) { if (HIWORD(wp) == LBN_SELCHANGE) refresh(); }
        else if (LOWORD(wp) == IDCANCEL) { if (help_open) show_help(0); else SendMessageW(w, WM_CLOSE, 0, 0); } // (Esc)
        else if (HIWORD(wp) == BN_CLICKED && (!lp || IsWindowVisible((HWND)lp))) press(LOWORD(wp)); // (Alt+letter also finds hidden buttons; a second click soon after says BN_DOUBLECLICKED)
        return TRUE;
    case WM_ERASEBKGND: draw_ground((HDC)wp); SetWindowLongPtrW(w, DWLP_MSGRESULT, 1); return TRUE;
    case WM_CTLCOLORSTATIC: return (INT_PTR)text_colours((HDC)wp, GetDlgCtrlID((HWND)lp));
    case WM_CTLCOLORDLG: case WM_CTLCOLORLISTBOX: return (INT_PTR)look_brush(colour.paper);
    case WM_MEASUREITEM: ((MEASUREITEMSTRUCT *)lp)->itemHeight = 20; return TRUE; // (scale_window says it exactly)
    case WM_DRAWITEM: draw_item((const DRAWITEMSTRUCT *)lp); return TRUE;
    case WM_DPICHANGED: // moved to a screen with other scaling
        scale_window(HIWORD(wp), (const RECT *)lp);
        refresh();
        RedrawWindow(w, NULL, NULL, RDW_INVALIDATE | RDW_ERASE | RDW_ALLCHILDREN); // (else pieces of the old size stay)
        return TRUE;
    case WM_ACTIVATE:
        if (LOWORD(wp) != WA_INACTIVE) rest_film(), PostMessageW(w, WM_APP, 0, 0);
        return FALSE;
    case WM_APP: keep_focus(); return TRUE;
    case WM_FILM: draw_film(); return TRUE;
    case WM_SYSCOLORCHANGE: case WM_THEMECHANGED: case WM_SETTINGCHANGE: // high contrast on or off, perhaps
        look_colours();
        look_frame(w);
        refresh();
        RedrawWindow(w, NULL, NULL, RDW_INVALIDATE | RDW_ERASE | RDW_ALLCHILDREN);
        return FALSE;
    case WM_QUERYENDSESSION: let_go(); SetWindowLongPtrW(w, DWLP_MSGRESULT, TRUE); return TRUE;
    case WM_DESTROY: film_end(); stop_seeking(); look_end(); PostQuitMessage(0); return TRUE;
    }
    return FALSE;
}

// ---- command line -------------------------------------------------------------------------------

static void print(const wchar_t *format, ...)
{
    wchar_t wide[TEXT_ROOM + 200];
    char text[(TEXT_ROOM + 200) * 3];
    DWORD written;
    va_list ap;
    va_start(ap, format);
    _vsnwprintf_s(wide, ARRAYSIZE(wide) - 1, _TRUNCATE, format, ap);
    va_end(ap);
    wcscat_s(wide, ARRAYSIZE(wide), L"\n");
    const int n = WideCharToMultiByte(CP_UTF8, 0, wide, -1, text, sizeof(text), NULL, NULL);
    HANDLE out = GetStdHandle(STD_OUTPUT_HANDLE);
    if (n > 1 && out && out != INVALID_HANDLE_VALUE) WriteFile(out, text, (DWORD)n - 1, &written, NULL);
}

static int finish(int ok, const Say *say) { print(L"%s%s", ok ? L"" : L"NO: ", *say->text ? say->text : L"done"); return !ok; }

static int command(int argc, wchar_t **argv)
{
    enum { NOTHING, CHECK, INSTALL, REMOVE, SEARCH, HOST, JOIN, DISARM } what = NOTHING;
    char map[64] = "", peer[32] = "", extra[1024] = "", version[32];
    Say say = {L""};
    Play p = {.skill = 1};
    int start = 1;
    for (int i = 1; i < argc; i++) {
        const wchar_t *a = argv[i], *v = i + 1 < argc ? argv[i + 1] : NULL;
        if (!wcscmp(a, L"--check")) what = CHECK;
        else if (!wcscmp(a, L"--install")) what = INSTALL;
        else if (!wcscmp(a, L"--remove")) what = REMOVE;
        else if (!wcscmp(a, L"--search")) what = SEARCH;
        else if (!wcscmp(a, L"--disarm")) what = DISARM;
        else if (!wcscmp(a, L"--no-start")) start = 0;
        else if (!v) { print(L"NO: %s is unknown or needs something behind it", a); return 1; }
        else if (i++, !wcscmp(a, L"--folder") || !wcscmp(a, L"--package")) {} // (read in wWinMain)
        else if (!wcscmp(a, L"--host")) { what = HOST; _snprintf_s(map, sizeof(map), _TRUNCATE, "%S", v); }
        else if (!wcscmp(a, L"--join")) { what = JOIN; if (!wcscmp(v, L"search")) strcpy_s(peer, sizeof(peer), "search"); else if (!network_good_peer(v, peer)) { print(L"NO: %s is not an address", v); return 1; } }
        else if (!wcscmp(a, L"--skill")) p.skill = _wtoi(v);
        else if (!wcscmp(a, L"--port")) p.port = _wtoi(v);
        else if (!wcscmp(a, L"--set")) { const size_t n = strlen(extra); _snprintf_s(extra + n, sizeof(extra) - n, _TRUNCATE, "%S\r\n", v); }
        else { print(L"NO: %s is unknown", a); return 1; }
    }
    if (what == SEARCH) {
        Found f;
        int n = 0;
        SOCKET s = network_seek_open();
        for (int i = 0; i < 12 && s != INVALID_SOCKET; i++, Sleep(250)) {
            if (i % 4 == 0) network_seek(s, 4711, p.port ? p.port : 28960);
            for (; network_heard(s, 4711, &f); n++) print(L"game: %S  %S  %S  %S", f.peer, f.name, f.map, f.version);
        }
        return !n;
    }
    if (!*folder && !setup_find_game(NULL, folder, PATH_ROOM, &say)) return finish(0, &say);
    switch (what) {
    case CHECK: {
        print(L"folder: %s%s", folder, setup_is_steam_install(folder) ? L" (Steam)" : L"");
        const int good = setup_check_game(folder, &say);
        print(L"game: %s", good ? L"the right version" : say.text);
        const ModState s = setup_mod_state(folder, package, version);
        print(L"mod: %s %S%s", s == MOD_NOT_THERE ? L"not installed" : s == MOD_READY ? L"installed" : L"another version or damaged", version, setup_is_armed(folder) ? L", next to the game now" : L"");
        Address list[12];
        const int n = network_addresses(list, ARRAYSIZE(list));
        static const wchar_t *const walls[] = {L"not known", L"off", L"no rule yet, Windows will ask", L"the game is allowed", L"BLOCKS the game"};
        CoInitializeEx(NULL, COINIT_APARTMENTTHREADED);
        swprintf_s(exe, ARRAYSIZE(exe), L"%s\\iw5sp.exe", folder);
        print(L"firewall: %s", walls[network_firewall(exe)]);
        for (int i = 0; i < n; i++) print(L"address: %S%s", list[i].ip, list[i].main ? L" (home network)" : L"");
        return !good;
    }
    case INSTALL: return finish(setup_install(folder, package, &say), &say);
    case REMOVE: return finish(setup_remove(folder, &say), &say);
    case DISARM: return finish(setup_disarm(folder), &say);
    case HOST: case JOIN: {
        p.host = what == HOST, p.map = map, p.peer = peer, p.extra = *extra ? extra : NULL;
        if (!setup_arm(folder, &p, &say) || !start) return finish(!*say.text, &say);
        int ok = setup_start_game(folder, &say);
        for (int i = 0; ok && setup_is_armed(folder); i++, Sleep(500))
            if (i > START_LIMIT / 500) { swprintf_s(say.text, TEXT_ROOM, L"the game did not start"); ok = 0; }
        if (!ok) setup_disarm(folder);
        return finish(ok, &say);
    }
    default: print(L"NO: nothing to do"); return 1;
    }
}

int WINAPI wWinMain(HINSTANCE instance, HINSTANCE unused, PWSTR line, int show)
{
    int argc = 0, window_wanted = 1;
    wchar_t own[PATH_ROOM] = L"";
    WSADATA wsa;
    (void)unused, (void)line, (void)show;
    SetDefaultDllDirectories(LOAD_LIBRARY_SEARCH_SYSTEM32); // this program often lies in the downloads folder: load nothing from there
    GetModuleFileNameW(NULL, own, PATH_ROOM);
    wchar_t *slash = wcsrchr(own, L'\\');
    if (slash) *slash = 0;
    swprintf_s(package, PATH_ROOM, L"%s\\mod", own);
    swprintf_s(settings, PATH_ROOM, L"%s\\launcher.ini", own);
    wchar_t **argv = CommandLineToArgvW(GetCommandLineW(), &argc);
    for (int i = 1; argv && i < argc; i++) {
        wchar_t *to = !wcscmp(argv[i], L"--folder") ? folder : !wcscmp(argv[i], L"--package") ? package : NULL;
        if (!to) { window_wanted = 0; continue; }
        if (++i < argc && (!GetFullPathNameW(argv[i], PATH_ROOM, to, NULL) || !*to)) return 1;
    }
    WSAStartup(MAKEWORD(2, 2), &wsa);
    if (!window_wanted) return command(argc, argv);

    CoInitializeEx(NULL, COINIT_APARTMENTTHREADED);
    Say say;
    if (!*folder) {
        CreateMutexW(NULL, FALSE, L"ChungusWarfare3-launcher");
        if (GetLastError() == ERROR_ALREADY_EXISTS) { // two of them would take the mod away from each other
            MessageBoxW(NULL, L"This program is already open, perhaps an older version of it. Look at the taskbar and close that one first.", L"Chungus Warfare 3", MB_OK);
            return 0;
        }
        GetPrivateProfileStringW(L"launcher", L"folder", L"", folder, PATH_ROOM, settings);
        if (!*folder || !setup_check_game(folder, NULL)) setup_find_game(NULL, folder, PATH_ROOM, &say);
    }
    HWND w = CreateDialogParamW(instance, MAKEINTRESOURCEW(DLG_MAIN), NULL, dialog, 0);
    if (!w) return 1;
    ShowWindow(w, SW_SHOW);
    MSG m;
    while (GetMessageW(&m, NULL, 0, 0) > 0)
        if (!too_much(&m) && !IsDialogMessageW(w, &m)) { TranslateMessage(&m); DispatchMessageW(&m); }
    return 0;
}
