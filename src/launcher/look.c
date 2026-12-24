#include "look.h"

#include <commctrl.h>
#include <dwmapi.h>
#include <math.h>
#include <stdlib.h>
#include <uxtheme.h>
#include <wincodec.h>

#pragma comment(lib, "user32.lib")
#pragma comment(lib, "gdi32.lib")
#pragma comment(lib, "comctl32.lib")
#pragma comment(lib, "dwmapi.lib")
#pragma comment(lib, "uxtheme.lib")
#pragma comment(lib, "msimg32.lib")
#pragma comment(lib, "windowscodecs.lib")

// ---- scale, colours, fonts ----------------------------------------------------------------------

Colours colour;
static int scale = 96, contrast; // contrast: the user has the high-contrast mode of Windows on
static HFONT fonts[FONT_COUNT];
static TEXTMETRICW metrics[FONT_COUNT];

int px(int u) { return MulDiv(u, scale, 96); }
int units(int pixels) { return (pixels * 96 + scale - 1) / scale; }
HFONT look_font(Font f) { return fonts[f]; }
int look_ascent(Font f) { return metrics[f].tmAscent; }
int look_height(Font f) { return metrics[f].tmHeight; }

int look_contrast(void) { return contrast; }

void look_colours(void)
{
    HIGHCONTRASTW h = {.cbSize = sizeof(h)};
    contrast = SystemParametersInfoW(SPI_GETHIGHCONTRAST, sizeof(h), &h, 0) && h.dwFlags & HCF_HIGHCONTRASTON;
    if (contrast) {
        const COLORREF back = GetSysColor(COLOR_WINDOW), text = GetSysColor(COLOR_WINDOWTEXT), mark = GetSysColor(COLOR_HIGHLIGHT), on = GetSysColor(COLOR_HIGHLIGHTTEXT);
        colour = (Colours){.paper = back, .panel = back, .strip = back, .field = back, .note = back, .ink = text, .soft = text, .muted = text, .line = text, .accent = text, .partly = text, .warn = text,
            .chosen = mark, .chosen_end = mark, .on_chosen = on, .slate = back, .slate_hot = back, .slate_down = back, .next = mark, .next_hot = mark, .next_down = mark, .on_next = on};
        return;
    }
    colour = (Colours){
        .paper = RGB(0x0C, 0x0F, 0x0E), .panel = RGB(0x17, 0x1C, 0x1B), .strip = RGB(0x25, 0x2D, 0x2C), .field = RGB(0x0A, 0x0D, 0x0C), .note = RGB(0x3D, 0x46, 0x33),
        .ink = RGB(0xF0, 0xF1, 0xEB), .soft = RGB(0xC6, 0xCB, 0xBD), .muted = RGB(0x91, 0x99, 0x8D), .line = RGB(0x3B, 0x45, 0x42),
        .accent = RGB(0xA6, 0xCC, 0x52), .partly = RGB(0xE0, 0xB0, 0x50), .warn = RGB(0xF4, 0x6B, 0x55),
        .chosen = RGB(0x6B, 0x77, 0x62), .chosen_end = RGB(0x26, 0x2D, 0x29), .on_chosen = RGB(0xFF, 0xFF, 0xFF),
        .slate = RGB(0x33, 0x3D, 0x3B), .slate_hot = RGB(0x4A, 0x57, 0x53), .slate_down = RGB(0x22, 0x29, 0x28),
        .next = RGB(0x53, 0x72, 0x28), .next_hot = RGB(0x66, 0x8B, 0x33), .next_down = RGB(0x3F, 0x57, 0x1E), .on_next = RGB(0xFF, 0xFF, 0xFF),
    };
}

HBRUSH look_brush(COLORREF c)
{
    static struct { COLORREF c; HBRUSH b; } made[24];
    static int n;
    for (int i = 0; i < n; i++) if (made[i].c == c) return made[i].b;
    if (n == ARRAYSIZE(made)) { for (int i = 0; i < n; i++) DeleteObject(made[i].b); n = 0; } // (only after many changes of the system's colours)
    made[n].c = c;
    return made[n++].b = CreateSolidBrush(c);
}

// Bahnschrift comes with Windows 10 and 11, and the letters of the game's menu are much like it. Where it is missing, Segoe UI takes its place.
// wide: percent; soft: grey edges, for letters over a film.
static HFONT make_font(HDC dc, const wchar_t *face, const wchar_t *instead, int weight, int size, int wide, int soft)
{
    wchar_t got[LF_FACESIZE];
    TEXTMETRICW m;
    const DWORD quality = soft || size >= 24 ? ANTIALIASED_QUALITY : CLEARTYPE_QUALITY; // ClearType leaves the round parts of large letters jagged
    HFONT f = CreateFontW(-px(size), 0, 0, 0, FW_DONTCARE, 0, 0, 0, DEFAULT_CHARSET, OUT_TT_PRECIS, 0, quality, 0, face);
    HGDIOBJ old = SelectObject(dc, f);
    GetTextFaceW(dc, ARRAYSIZE(got), got);
    GetTextMetricsW(dc, &m);
    SelectObject(dc, old);
    const int there = !_wcsicmp(got, face);
    if (there && wide == 100) return f;
    DeleteObject(f);
    if (!there) return CreateFontW(-px(size * 7 / 8), 0, 0, 0, weight, 0, 0, 0, DEFAULT_CHARSET, OUT_TT_PRECIS, 0, quality, 0, instead);
    return CreateFontW(-px(size), MulDiv(m.tmAveCharWidth, wide, 100), 0, 0, FW_DONTCARE, 0, 0, 0, DEFAULT_CHARSET, OUT_TT_PRECIS, 0, quality, 0, face);
}

void look_scale(int dpi)
{
    static const struct { const wchar_t *face; int weight, size, wide, soft; } want[FONT_COUNT] = {
        [FONT_SMALL] = {L"Bahnschrift SemiCondensed", FW_NORMAL, 14, 100},
        [FONT_TEXT] = {L"Bahnschrift SemiCondensed", FW_NORMAL, 16, 100},
        [FONT_STRONG] = {L"Bahnschrift SemiBold SemiConden", FW_SEMIBOLD, 16, 100},
        [FONT_READ] = {L"Bahnschrift SemiCondensed", FW_NORMAL, 18, 100},
        [FONT_LEAD] = {L"Bahnschrift SemiBold Condensed", FW_SEMIBOLD, 22, 100},
        [FONT_BIG] = {L"Bahnschrift SemiBold Condensed", FW_SEMIBOLD, 28, 100},
        [FONT_HERO] = {L"Bahnschrift SemiBold Condensed", FW_SEMIBOLD, 64, 100},
        [FONT_NOTE] = {L"Bahnschrift SemiCondensed", FW_NORMAL, 19, 100, 1},
        [FONT_NOTE_LESS] = {L"Bahnschrift SemiCondensed", FW_NORMAL, 16, 100, 1},
        [FONT_TAG] = {L"Bahnschrift SemiCondensed", FW_NORMAL, 12, 100},
        [FONT_NAME] = {L"Bahnschrift Condensed", FW_NORMAL, 38, 128},
        [FONT_NAME_3] = {L"Bahnschrift SemiBold Condensed", FW_SEMIBOLD, 92, 112},
        [FONT_LABEL] = {L"Bahnschrift", FW_NORMAL, 15, 122, 1},
        [FONT_LABEL_LOW] = {L"Bahnschrift", FW_NORMAL, 12, 128, 1},
        [FONT_TITLE] = {L"Bahnschrift", FW_NORMAL, 56, 126},
        [FONT_TITLE_LOW] = {L"Bahnschrift", FW_NORMAL, 45, 130},
        [FONT_TITLE_LESS] = {L"Bahnschrift", FW_NORMAL, 44, 122},
        [FONT_TITLE_LESS_LOW] = {L"Bahnschrift", FW_NORMAL, 35, 126},
    };
    HDC dc = GetDC(NULL);
    scale = dpi;
    for (int i = 0; i < FONT_COUNT; i++) {
        if (fonts[i]) DeleteObject(fonts[i]);
        fonts[i] = make_font(dc, want[i].face, L"Segoe UI", want[i].weight, want[i].size, want[i].wide, want[i].soft);
        HGDIOBJ old = SelectObject(dc, fonts[i]);
        GetTextMetricsW(dc, &metrics[i]);
        SelectObject(dc, old);
    }
    ReleaseDC(NULL, dc);
}

int look_width(Font f, const wchar_t *text)
{
    SIZE s = {0};
    HDC dc = GetDC(NULL);
    HGDIOBJ old = SelectObject(dc, fonts[f]);
    GetTextExtentPoint32W(dc, text, (int)wcslen(text), &s);
    SelectObject(dc, old);
    ReleaseDC(NULL, dc);
    return s.cx;
}

void look_frame(HWND window) // the title bar goes on into the window. Older Windows knows only the dark one, or nothing of this.
{
    const BOOL dark = !contrast;
    const COLORREF back = contrast ? DWMWA_COLOR_DEFAULT : colour.paper, text = contrast ? DWMWA_COLOR_DEFAULT : colour.soft;
    DwmSetWindowAttribute(window, DWMWA_USE_IMMERSIVE_DARK_MODE, &dark, sizeof(dark));
    DwmSetWindowAttribute(window, DWMWA_CAPTION_COLOR, &back, sizeof(back));
    DwmSetWindowAttribute(window, DWMWA_BORDER_COLOR, &back, sizeof(back));
    DwmSetWindowAttribute(window, DWMWA_TEXT_COLOR, &text, sizeof(text));
}

// ---- drawing ------------------------------------------------------------------------------------

typedef struct { HDC to, dc; HBITMAP bitmap; HGDIOBJ old; RECT at; } Canvas; // draw here, then all of it appears at once

static HDC canvas_open(Canvas *c, HDC to, RECT at)
{
    c->to = to, c->at = at;
    c->dc = CreateCompatibleDC(to);
    c->bitmap = CreateCompatibleBitmap(to, max(1, at.right - at.left), max(1, at.bottom - at.top));
    c->old = SelectObject(c->dc, c->bitmap);
    SetViewportOrgEx(c->dc, -at.left, -at.top, NULL); // the same coordinates as in the window
    SetBkMode(c->dc, TRANSPARENT);
    return c->dc;
}

static void canvas_close(Canvas *c)
{
    BitBlt(c->to, c->at.left, c->at.top, c->at.right - c->at.left, c->at.bottom - c->at.top, c->dc, c->at.left, c->at.top, SRCCOPY);
    SelectObject(c->dc, c->old);
    DeleteObject(c->bitmap);
    DeleteDC(c->dc);
}

static void fill(HDC dc, RECT r, COLORREF c) { FillRect(dc, &r, look_brush(c)); }

static void frame(HDC dc, RECT r, int thick, COLORREF c) // inside of r
{
    fill(dc, (RECT){r.left, r.top, r.right, r.top + thick}, c);
    fill(dc, (RECT){r.left, r.bottom - thick, r.right, r.bottom}, c);
    fill(dc, (RECT){r.left, r.top, r.left + thick, r.bottom}, c);
    fill(dc, (RECT){r.right - thick, r.top, r.right, r.bottom}, c);
}

static void blend(HDC dc, RECT r, COLORREF from, COLORREF to, int down) // from the left to the right, or down
{
#define CORNER(x, y, c) {x, y, (COLOR16)(GetRValue(c) << 8), (COLOR16)(GetGValue(c) << 8), (COLOR16)(GetBValue(c) << 8), 0}
    TRIVERTEX ends[2] = {CORNER(r.left, r.top, from), CORNER(r.right, r.bottom, to)};
    GRADIENT_RECT all = {0, 1};
    if (from == to) fill(dc, r, from);
    else GradientFill(dc, ends, 2, &all, 1, down ? GRADIENT_FILL_RECT_V : GRADIENT_FILL_RECT_H);
#undef CORNER
}

static COLORREF between(COLORREF a, COLORREF b, int percent) // so much of b
{
#define PART(get) (BYTE)((get(a) * (100 - percent) + get(b) * percent) / 100)
    return RGB(PART(GetRValue), PART(GetGValue), PART(GetBValue));
#undef PART
}

static RECT inset(RECT r, int by) { InflateRect(&r, -by, -by); return r; }

static int print_at(HDC dc, const wchar_t *text, RECT r, Font f, COLORREF c, UINT how) // returns the height
{
    HGDIOBJ old = SelectObject(dc, fonts[f]);
    SetTextColor(dc, c);
    const int high = DrawTextW(dc, text, -1, &r, how);
    SelectObject(dc, old);
    return high;
}

void look_say(HDC dc, const wchar_t *text, int x, int baseline, Font f, COLORREF c)
{
    HGDIOBJ old = SelectObject(dc, fonts[f]);
    const int mode = SetBkMode(dc, TRANSPARENT);
    SetTextColor(dc, c);
    TextOutW(dc, x, baseline - metrics[f].tmAscent, text, (int)wcslen(text));
    SetBkMode(dc, mode);
    SelectObject(dc, old);
}

int look_caps(HDC to, const wchar_t *text, int x, int baseline, Font f, COLORREF c, int marks)
{
    HDC dc = to ? to : GetDC(NULL);
    const int begin = x, mode = SetBkMode(dc, TRANSPARENT);
    HGDIOBJ old = SelectObject(dc, fonts[f]);
    if (to) SetTextColor(dc, c);
    for (int mark = 0; *text; text++) {
        wchar_t letter = *text;
        SIZE s;
        if (letter == L'&' && text[1] && text[1] != L' ') { mark = 1; continue; }
        const Font size = (Font)(f + (IsCharLowerW(letter) != 0));
        CharUpperBuffW(&letter, 1);
        SelectObject(dc, fonts[size]);
        GetTextExtentPoint32W(dc, &letter, 1, &s);
        if (to) TextOutW(dc, x, baseline - metrics[size].tmAscent, &letter, 1);
        if (to && mark && marks) fill(dc, (RECT){x, baseline + px(2), x + s.cx, baseline + px(2) + max(1, px(1))}, c);
        x += s.cx, mark = 0;
    }
    SelectObject(dc, old);
    SetBkMode(dc, mode);
    if (!to) ReleaseDC(NULL, dc);
    return x - begin;
}

static int label_line(RECT r) { return (r.top + r.bottom + metrics[FONT_LABEL].tmAscent - metrics[FONT_LABEL].tmInternalLeading) / 2; } // where its letters stand

void look_draw_label(const DRAWITEMSTRUCT *d, COLORREF behind, int left)
{
    Canvas c;
    wchar_t text[128];
    HDC dc = canvas_open(&c, d->hDC, d->rcItem);
    GetWindowTextW(d->hwndItem, text, ARRAYSIZE(text));
    fill(dc, d->rcItem, behind);
    look_caps(dc, text, d->rcItem.left + left, label_line(d->rcItem), FONT_LABEL, colour.soft, !(d->itemState & ODS_NOACCEL));
    canvas_close(&c);
}

void look_panel(HDC dc, RECT all, int strip, const wchar_t *name, COLORREF back, int warn)
{
    const RECT top = {all.left, all.top, all.right, all.top + strip};
    fill(dc, all, back);
    fill(dc, top, colour.strip);
    if (name) look_caps(dc, name, all.left + px(12), label_line(top), FONT_LABEL, warn ? colour.warn : colour.soft, 0);
    if (contrast) frame(dc, all, 1, colour.line), fill(dc, (RECT){all.left, top.bottom - 1, all.right, top.bottom}, colour.line);
    else fill(dc, (RECT){all.left, all.top, all.right, all.top + max(1, px(1))}, warn ? colour.warn : colour.line);
}

// Thin lines as on a map of the general staff, hardly to be seen: the films of the game look at such maps too.
void look_backdrop(HDC dc, RECT at)
{
    if (contrast) return;
    const int step = px(43), thin = max(1, px(1)), x = (at.left * 2 + at.right * 3) / 5, y = (at.top * 3 + at.bottom * 2) / 5;
    const COLORREF line = between(colour.paper, colour.line, 22), strong = between(colour.paper, colour.line, 45);
    const int saved = SaveDC(dc);
    IntersectClipRect(dc, at.left, at.top, at.right, at.bottom);
    for (int i = -40; i <= 40; i++) {
        fill(dc, (RECT){x + i * step, at.top, x + i * step + thin, at.bottom}, i ? line : strong);
        fill(dc, (RECT){at.left, y + i * step, at.right, y + i * step + thin}, i ? line : strong);
    }
    SelectObject(dc, GetStockObject(NULL_BRUSH));
    HPEN pen = CreatePen(PS_SOLID, thin, strong);
    SelectObject(dc, pen);
    for (int i = 1; i <= 3; i++) Ellipse(dc, x - i * 2 * step, y - i * 2 * step, x + i * 2 * step + 1, y + i * 2 * step + 1);
    RestoreDC(dc, saved);
    DeleteObject(pen);
}

void look_name(HDC dc, int x, int y) // two lines, and the number as high as both of them
{
    const int line = y + px(34), next = line + px(36);
    const COLORREF steel = contrast ? colour.ink : between(colour.ink, colour.muted, 45);
    HGDIOBJ old = SelectObject(dc, fonts[FONT_NAME]);
    SIZE one, two;
    GetTextExtentPoint32W(dc, L"CHUNGUS", 7, &one);
    GetTextExtentPoint32W(dc, L"WARFARE", 7, &two);
    SelectObject(dc, old);
    look_say(dc, L"CHUNGUS", x, line, FONT_NAME, steel);
    look_say(dc, L"WARFARE", x, next, FONT_NAME, steel);
    look_say(dc, L"3", x + max(one.cx, two.cx) + px(8), next, FONT_NAME_3, colour.accent);
}

// ---- what the mouse is over ---------------------------------------------------------------------

static HWND hot;     // a button, a list or the box
static int hot_item; // of the list

static void item_changed(HWND w, int item) // redraws a button, or one item of a list
{
    RECT r;
    wchar_t class[16];
    GetClassNameW(w, class, ARRAYSIZE(class));
    if (_wcsicmp(class, L"ListBox")) InvalidateRect(w, NULL, FALSE);
    else if (item >= 0 && SendMessageW(w, LB_GETITEMRECT, item, (LPARAM)&r) != LB_ERR) InvalidateRect(w, &r, FALSE);
}

static void mouse_is_over(HWND w, int item)
{
    if (hot == w && hot_item == item) return;
    if (hot) item_changed(hot, hot_item);
    hot = w, hot_item = item;
    if (!w) return;
    item_changed(w, item);
    TrackMouseEvent(&(TRACKMOUSEEVENT){.cbSize = sizeof(TRACKMOUSEEVENT), .dwFlags = TME_LEAVE, .hwndTrack = w});
}

// ---- buttons ------------------------------------------------------------------------------------

static LRESULT CALLBACK button_proc(HWND w, UINT message, WPARAM wp, LPARAM lp, UINT_PTR id, DWORD_PTR data)
{
    (void)id, (void)data;
    switch (message) {
    case WM_GETDLGCODE: return DLGC_BUTTON | (GetFocus() == w ? DLGC_DEFPUSHBUTTON : DLGC_UNDEFPUSHBUTTON); // Enter presses the button that has the focus
    case BM_SETSTYLE: return 0; // the dialog would take BS_OWNERDRAW away
    case WM_ERASEBKGND: return 1;
    case WM_MOUSEMOVE: mouse_is_over(w, 0); break;
    case WM_MOUSELEAVE: if (hot == w) mouse_is_over(NULL, 0); break;
    case WM_SETCURSOR:
        if ((GetWindowLongPtrW(w, GWLP_USERDATA) & 0xFF) != BUTTON_LINK) break;
        SetCursor(LoadCursorW(NULL, IDC_HAND));
        return TRUE;
    }
    return DefSubclassProc(w, message, wp, lp);
}

void look_button(HWND button) { SetWindowSubclass(button, button_proc, 1, 0); }

void look_kind(HWND button, Kind kind, Font font, COLORREF behind)
{
    const LONG_PTR now = kind | (LONG_PTR)font << 8 | (LONG_PTR)behind << 16;
    if (GetWindowLongPtrW(button, GWLP_USERDATA) == now) return;
    SetWindowLongPtrW(button, GWLP_USERDATA, now);
    InvalidateRect(button, NULL, FALSE);
}

static void draw_link(HDC dc, const DRAWITEMSTRUCT *d, const wchar_t *text, Font f, UINT how, COLORREF behind)
{
    RECT r = d->rcItem;
    const int off = d->itemState & ODS_DISABLED, over = hot == d->hwndItem && !off;
    const COLORREF front = off ? colour.muted : over ? colour.ink : behind == colour.note ? colour.soft : colour.muted;
    fill(dc, r, behind);
    if (d->itemState & ODS_FOCUS && !(d->itemState & ODS_NOFOCUSRECT)) frame(dc, r, max(1, px(2)), colour.accent);
    InflateRect(&r, -px(5), -px(3));
    print_at(dc, text, r, f, front, how | DT_SINGLELINE);
    if (off) return;
    const int y = r.top + metrics[f].tmAscent + px(2);
    fill(dc, (RECT){r.left, y, r.right, y + px(1)}, front);
}

void look_draw_button(const DRAWITEMSTRUCT *d)
{
    Canvas c;
    wchar_t text[128];
    const LONG_PTR data = GetWindowLongPtrW(d->hwndItem, GWLP_USERDATA);
    const Kind kind = (Kind)(data & 0xFF);
    const Font f = (Font)(data >> 8 & 0xFF);
    const COLORREF behind = (COLORREF)(data >> 16 & 0xFFFFFF);
    const int off = d->itemState & ODS_DISABLED, down = d->itemState & ODS_SELECTED, over = hot == d->hwndItem, next = kind == BUTTON_NEXT;
    const UINT how = d->itemState & ODS_NOACCEL ? DT_HIDEPREFIX : 0;
    HDC dc = canvas_open(&c, d->hDC, d->rcItem);
    GetWindowTextW(d->hwndItem, text, ARRAYSIZE(text));
    if (kind == BUTTON_LINK) { draw_link(dc, d, text, f, how, behind); canvas_close(&c); return; }
    CharUpperW(text); // as in the menus of the game
    const COLORREF back = off ? behind : next ? down ? colour.next_down : over ? colour.next_hot : colour.next : down ? colour.slate_down : over ? colour.slate_hot : colour.slate;
    const COLORREF front = off ? colour.muted : next ? colour.on_next : colour.ink, edge = off || contrast ? colour.line : between(back, colour.ink, next ? 30 : 20);
    if (off || contrast) fill(dc, d->rcItem, back);
    else blend(dc, d->rcItem, between(back, RGB(255, 255, 255), down ? 0 : 7), back, 1);
    frame(dc, d->rcItem, max(1, px(contrast && over ? 3 : 1)), edge);
    print_at(dc, text, d->rcItem, f, front, how | DT_CENTER | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS);
    if (d->itemState & ODS_FOCUS && !(d->itemState & ODS_NOFOCUSRECT)) frame(dc, inset(d->rcItem, px(4)), max(1, px(2)), contrast ? front : between(back, colour.ink, 65));
    canvas_close(&c);
}

// ---- lists --------------------------------------------------------------------------------------

static LRESULT CALLBACK list_proc(HWND w, UINT message, WPARAM wp, LPARAM lp, UINT_PTR id, DWORD_PTR data)
{
    (void)id, (void)data;
    if (message == WM_MOUSEMOVE) {
        const LRESULT at = SendMessageW(w, LB_ITEMFROMPOINT, 0, lp);
        mouse_is_over(w, HIWORD(at) ? -1 : LOWORD(at));
    } else if (message == WM_MOUSELEAVE && hot == w) mouse_is_over(NULL, 0);
    return DefSubclassProc(w, message, wp, lp);
}

void look_list(HWND list) { SetWindowSubclass(list, list_proc, 1, 0); }

static int is_hot(const DRAWITEMSTRUCT *d) { return hot == d->hwndItem && hot_item == (int)d->itemID; }
static int shows_focus(const DRAWITEMSTRUCT *d) { return d->itemState & ODS_FOCUS && !(d->itemState & ODS_NOFOCUSRECT); }

static void draw_chosen(HDC dc, RECT r, int on, int over, COLORREF back) // the ground of what can be picked
{
    if (on) blend(dc, r, colour.chosen, colour.chosen_end, 0);
    else fill(dc, r, over && !contrast ? colour.strip : back);
    if (contrast && over) frame(dc, r, 1, colour.ink);
}

void look_draw_row(const DRAWITEMSTRUCT *d, const wchar_t *number, const wchar_t *name, const wchar_t *tag, int good, const wchar_t *heading, int room)
{
    Canvas c;
    wchar_t text[64];
    const int on = d->itemState & ODS_SELECTED;
    const UINT how = DT_SINGLELINE | DT_VCENTER | DT_NOPREFIX;
    RECT r = d->rcItem;
    HDC dc = canvas_open(&c, d->hDC, r);
    if (heading) { // it belongs to the first row of its group, so that the arrow keys never stop on it
        RECT h = {r.left, r.top, r.right, r.top + room};
        fill(dc, h, colour.paper);
        h.top += px(6);
        look_caps(dc, heading, h.left + px(8), label_line(h), FONT_LABEL, colour.soft, 0);
        r.top += room;
    }
    draw_chosen(dc, r, on, is_hot(d), colour.paper);
    if (on) fill(dc, (RECT){r.left, r.top, r.left + px(4), r.bottom}, contrast ? colour.on_chosen : colour.accent);
    if (shows_focus(d)) frame(dc, r, max(1, px(1)), on ? colour.on_chosen : colour.ink);
    r.left += px(12), r.right -= px(8);
    print_at(dc, number, r, FONT_TEXT, on ? colour.on_chosen : colour.muted, how);
    r.left += px(30);
    wcsncpy_s(text, ARRAYSIZE(text), name, _TRUNCATE);
    CharUpperW(text);
    wchar_t label[32];
    wcsncpy_s(label, ARRAYSIZE(label), tag, _TRUNCATE);
    CharUpperW(label);
    SIZE s;
    HGDIOBJ old = SelectObject(dc, fonts[FONT_TAG]);
    GetTextExtentPoint32W(dc, label, (int)wcslen(label), &s);
    SelectObject(dc, old);
    const COLORREF ink = on ? colour.on_chosen : good == 2 ? colour.accent : good == 1 ? colour.partly : colour.muted;
    RECT box = {r.right - s.cx - 2 * px(5), r.top + px(4), r.right, r.bottom - px(4)};
    frame(dc, box, max(1, px(1)), contrast ? ink : between(on ? colour.chosen_end : colour.paper, ink, 45));
    print_at(dc, label, box, FONT_TAG, ink, how | DT_CENTER);
    r.right = box.left - px(4);
    print_at(dc, text, r, FONT_STRONG, on ? colour.on_chosen : good ? colour.ink : colour.soft, how | DT_END_ELLIPSIS);
    canvas_close(&c);
}

void look_draw_choice(const DRAWITEMSTRUCT *d)
{
    Canvas c;
    wchar_t text[64] = L"";
    const int on = d->itemState & ODS_SELECTED;
    HDC dc = canvas_open(&c, d->hDC, d->rcItem);
    if (SendMessageW(d->hwndItem, LB_GETTEXTLEN, d->itemID, 0) < ARRAYSIZE(text)) SendMessageW(d->hwndItem, LB_GETTEXT, d->itemID, (LPARAM)text);
    CharUpperW(text);
    if (on) blend(dc, d->rcItem, colour.chosen, contrast ? colour.chosen : between(colour.chosen, colour.chosen_end, 60), 1);
    else fill(dc, d->rcItem, is_hot(d) && !contrast ? colour.strip : colour.field);
    RECT edge = d->rcItem;
    if (d->itemID) edge.left -= max(1, px(1)); // neighbours share a line
    frame(dc, edge, max(1, px(1)), contrast && is_hot(d) ? colour.ink : colour.line);
    if (on) fill(dc, (RECT){d->rcItem.left, d->rcItem.bottom - px(3), d->rcItem.right, d->rcItem.bottom}, contrast ? colour.on_chosen : colour.accent);
    print_at(dc, text, d->rcItem, FONT_SMALL, on ? colour.on_chosen : colour.soft, DT_CENTER | DT_VCENTER | DT_SINGLELINE | DT_NOPREFIX);
    if (shows_focus(d)) frame(dc, inset(d->rcItem, px(3)), max(1, px(1)), on ? colour.on_chosen : colour.ink);
    canvas_close(&c);
}

void look_draw_found(const DRAWITEMSTRUCT *d)
{
    Canvas c;
    wchar_t text[200] = L"";
    const int on = d->itemState & ODS_SELECTED;
    RECT r = d->rcItem;
    HDC dc = canvas_open(&c, d->hDC, r);
    if ((int)d->itemID >= 0 && SendMessageW(d->hwndItem, CB_GETLBTEXTLEN, d->itemID, 0) < ARRAYSIZE(text)) SendMessageW(d->hwndItem, CB_GETLBTEXT, d->itemID, (LPARAM)text);
    fill(dc, r, on ? colour.chosen : colour.panel);
    r.left += px(10), r.right -= px(10);
    print_at(dc, text, r, FONT_TEXT, on ? colour.on_chosen : colour.ink, DT_SINGLELINE | DT_VCENTER | DT_NOPREFIX | DT_END_ELLIPSIS);
    canvas_close(&c);
}

// ---- the box with an edit field and a list ------------------------------------------------------

static RECT box_button(const RECT *all) { return (RECT){all->right - px(32), all->top, all->right, all->bottom}; }

static void place_edit(HWND w) // Windows puts the text at the top of a tall box
{
    COMBOBOXINFO info = {.cbSize = sizeof(info)};
    RECT r;
    GetClientRect(w, &r);
    if (!GetComboBoxInfo(w, &info) || !info.hwndItem) return;
    const int high = metrics[FONT_TEXT].tmHeight, y = (r.bottom - high) / 2;
    SendMessageW(info.hwndItem, EM_SETMARGINS, EC_LEFTMARGIN | EC_RIGHTMARGIN, 0); // (each font brings its own)
    SetWindowPos(info.hwndItem, NULL, px(10), y, box_button(&r).left - px(12), high, SWP_NOZORDER | SWP_NOACTIVATE);
}

static void draw_box(HWND w, HDC to)
{
    Canvas c;
    RECT r;
    COMBOBOXINFO info = {.cbSize = sizeof(info)};
    GetClientRect(w, &r);
    if (GetComboBoxInfo(w, &info) && info.hwndItem) {
        RECT e;
        GetWindowRect(info.hwndItem, &e);
        MapWindowPoints(NULL, w, (POINT *)&e, 2);
        ExcludeClipRect(to, e.left, e.top, e.right, e.bottom);
    }
    const int focus = GetFocus() == info.hwndItem || GetFocus() == w, open = (int)SendMessageW(w, CB_GETDROPPEDSTATE, 0, 0);
    HDC dc = canvas_open(&c, to, r);
    fill(dc, r, colour.field);
    frame(dc, r, max(1, px(focus ? 2 : 1)), focus ? colour.accent : hot == w ? colour.muted : colour.line);
    const RECT b = box_button(&r);
    const int x = (b.left + b.right) / 2 - px(2), y = (b.top + b.bottom) / 2, s = px(5), thick = max(1, px(2));
    HGDIOBJ old = SelectObject(dc, CreatePen(PS_SOLID, thick, open || hot == w ? colour.ink : colour.muted));
    MoveToEx(dc, x - s, y - s / 2, NULL), LineTo(dc, x, y - s / 2 + s), LineTo(dc, x + s + 1, y - s / 2 - 1);
    DeleteObject(SelectObject(dc, old));
    canvas_close(&c);
}

static LRESULT CALLBACK combo_proc(HWND w, UINT message, WPARAM wp, LPARAM lp, UINT_PTR id, DWORD_PTR data)
{
    (void)id, (void)data;
    switch (message) {
    case WM_ERASEBKGND: return 1;
    case WM_PAINT: {
        PAINTSTRUCT p;
        draw_box(w, BeginPaint(w, &p));
        EndPaint(w, &p);
        return 0;
    }
    case WM_CTLCOLOREDIT: case WM_CTLCOLORLISTBOX: case WM_CTLCOLORSTATIC:
        SetTextColor((HDC)wp, colour.ink);
        SetBkColor((HDC)wp, colour.field);
        return (LRESULT)look_brush(colour.field);
    }
    const LRESULT r = DefSubclassProc(w, message, wp, lp);
    if ((message == WM_SIZE || message == CB_SETCURSEL || message == CB_SHOWDROPDOWN) && !IsChild(w, GetFocus())) DefSubclassProc(w, CB_SETEDITSEL, 0, 0); // else all of its text stands there marked
    switch (message) {
    case WM_SIZE: case WM_SETFONT: case CB_SETITEMHEIGHT: place_edit(w); break;
    case WM_MOUSEMOVE: mouse_is_over(w, 0); break;
    case WM_MOUSELEAVE: if (hot == w) mouse_is_over(NULL, 0); break;
    case WM_LBUTTONDOWN: case WM_LBUTTONUP: case WM_CAPTURECHANGED: case WM_COMMAND: case WM_ENABLE: InvalidateRect(w, NULL, FALSE); break; // (WM_COMMAND: its edit field got or lost the focus)
    }
    return r;
}

void look_combo(HWND combo)
{
    SetWindowTheme(combo, L"", L""); // else Windows fades its own button in when the mouse comes
    SetWindowSubclass(combo, combo_proc, 1, 0);
}

// ---- texts for the player -----------------------------------------------------------------------

static size_t headline(const wchar_t *text) // how much of it is the first sentence; 0 when that is too long for a headline
{
    size_t n = 0;
    while (text[n] && text[n] != L'\n' && !(wcschr(L".:!?", text[n]) && text[n + 1] == L' ')) n++;
    if (text[n] && text[n] != L'\n') n++;
    return n <= 90 ? n : 0;
}

int look_message(HDC dc, const wchar_t *text, RECT at, Tone tone, int draw)
{
    wchar_t first[96], part[TEXT_ROOM];
    const UINT how = DT_WORDBREAK | DT_NOPREFIX | DT_EDITCONTROL | (draw ? 0 : DT_CALCRECT);
    const int large = tone == MESSAGE_LARGE, dense = tone == MESSAGE_DENSE, top = at.top;
    const size_t n = headline(text);
    if (n) {
        wcsncpy_s(first, ARRAYSIZE(first), text, n);
        at.top += print_at(dc, first, at, dense ? FONT_STRONG : large ? FONT_BIG : FONT_LEAD, colour.ink, how) + px(dense ? 2 : large ? 6 : 4);
        text += n;
        while (*text == L' ' || *text == L'\n') text++;
    }
    for (size_t length; *text; text += length + (text[length] == L'\n')) { // each line of it is a paragraph
        length = wcscspn(text, L"\n");
        wcsncpy_s(part, ARRAYSIZE(part), text, length);
        at.top += print_at(dc, part, at, dense ? FONT_SMALL : large ? FONT_READ : FONT_TEXT, n ? colour.soft : colour.ink, how) + px(text[length] ? dense ? 3 : 6 : 0);
    }
    return at.top - top;
}

void look_draw_message(const DRAWITEMSTRUCT *d, Tone tone)
{
    Canvas c;
    wchar_t text[TEXT_ROOM];
    HDC dc = canvas_open(&c, d->hDC, d->rcItem);
    GetWindowTextW(d->hwndItem, text, ARRAYSIZE(text));
    fill(dc, d->rcItem, colour.note);
    look_message(dc, text, d->rcItem, tone, 1);
    canvas_close(&c);
}

// Two columns. The ones on the left are as many as fit there.
static int help_column(HDC dc, const Help *h, int n, RECT at, Font f, int draw) // Returns the height.
{
    const int top = at.top;
    for (int i = 0; i < n; i++) {
        const UINT how = DT_WORDBREAK | DT_NOPREFIX | (draw ? 0 : DT_CALCRECT);
        if (i) at.top += px(f == FONT_READ ? 22 : 14);
        at.top += print_at(dc, h[i].title, at, FONT_LEAD, colour.accent, how) + px(3);
        for (const wchar_t *text = h[i].text; *text;) { // each line of it is a paragraph
            wchar_t part[800];
            const size_t length = wcscspn(text, L"\n");
            wcsncpy_s(part, ARRAYSIZE(part), text, min(length, ARRAYSIZE(part) - 1));
            at.top += print_at(dc, part, at, f, colour.soft, how) + px(text[length] ? 5 : 0);
            text += length + (text[length] == L'\n');
        }
    }
    return at.top - top;
}

void look_draw_help(const DRAWITEMSTRUCT *d, const Help *h, int n)
{
    Canvas c;
    const RECT all = d->rcItem;
    const int wide = (all.right - all.left - px(56)) / 2, high = all.bottom - all.top;
    const RECT left = {all.left, all.top, all.left + wide, all.bottom}, right = {all.right - wide, all.top, all.right, all.bottom};
    HDC dc = canvas_open(&c, d->hDC, all);
    fill(dc, all, colour.paper);
    static const Font sizes[] = {FONT_READ, FONT_TEXT, FONT_SMALL};
    Font f = FONT_READ;
    int first = n;
    for (int i = 0; i < ARRAYSIZE(sizes); i++) {
        f = sizes[i];
        for (first = n; first > 1 && help_column(dc, h, first, left, f, 0) > high; first--) {}
        if (f == FONT_SMALL || help_column(dc, h + first, n - first, right, f, 0) <= high) break;
    }
    help_column(dc, h, first, left, f, 1);
    help_column(dc, h + first, n - first, right, f, 1);
    canvas_close(&c);
}

// ---- the small picture in the corner ------------------------------------------------------------

static HBITMAP patch;
static SIZE patch_size;

static HBITMAP make_bitmap(int w, int h, uint32_t **bits)
{
    const BITMAPINFO i = {.bmiHeader = {.biSize = sizeof(BITMAPINFOHEADER), .biWidth = w, .biHeight = -h, .biPlanes = 1, .biBitCount = 32}};
    return CreateDIBSection(NULL, &i, DIB_RGB_COLORS, (void **)bits, NULL, 0);
}

#ifndef CW3_PUBLIC
// The logo of the group. The rabbit is a patch: his own black outline, and a light border around it that holds on every ground. The outline is drawn anew
// under the picture, because the picture's own one has gaps where its old background was cut away.
#define BORDER 2.4f // in units, with the outline
#define OUTLINE 0.8f

static uint32_t *decode(const void *png, DWORD size, int *w, int h) // at this height, colours multiplied with alpha; free() it
{
    IWICImagingFactory *f = NULL;
    IWICStream *s = NULL;
    IWICBitmapDecoder *d = NULL;
    IWICBitmapFrameDecode *frame0 = NULL;
    IWICFormatConverter *c = NULL;
    IWICBitmapScaler *z = NULL;
    UINT iw, ih;
    uint32_t *out = NULL;
    if (SUCCEEDED(CoCreateInstance(&CLSID_WICImagingFactory, NULL, CLSCTX_INPROC_SERVER, &IID_IWICImagingFactory, (void **)&f)) &&
        SUCCEEDED(IWICImagingFactory_CreateStream(f, &s)) && SUCCEEDED(IWICStream_InitializeFromMemory(s, (BYTE *)png, size)) &&
        SUCCEEDED(IWICImagingFactory_CreateDecoderFromStream(f, (IStream *)s, NULL, WICDecodeMetadataCacheOnDemand, &d)) &&
        SUCCEEDED(IWICBitmapDecoder_GetFrame(d, 0, &frame0)) && SUCCEEDED(IWICImagingFactory_CreateFormatConverter(f, &c)) &&
        SUCCEEDED(IWICFormatConverter_Initialize(c, (IWICBitmapSource *)frame0, &GUID_WICPixelFormat32bppPBGRA, WICBitmapDitherTypeNone, NULL, 0, WICBitmapPaletteTypeCustom)) &&
        SUCCEEDED(IWICFormatConverter_GetSize(c, &iw, &ih)) && ih && SUCCEEDED(IWICImagingFactory_CreateBitmapScaler(f, &z))) {
        *w = max(1, MulDiv(iw, h, ih));
        const UINT row = (UINT)*w * 4;
        out = malloc((size_t)row * h);
        if (out && (FAILED(IWICBitmapScaler_Initialize(z, (IWICBitmapSource *)c, *w, h, WICBitmapInterpolationModeHighQualityCubic)) ||
            FAILED(IWICBitmapScaler_CopyPixels(z, NULL, row, row * h, (BYTE *)out)))) { free(out); out = NULL; }
    }
    if (z) IWICBitmapScaler_Release(z);
    if (c) IWICFormatConverter_Release(c);
    if (frame0) IWICBitmapFrameDecode_Release(frame0);
    if (d) IWICBitmapDecoder_Release(d);
    if (s) IWICStream_Release(s);
    if (f) IWICImagingFactory_Release(f);
    return out;
}

// How much of each pixel a line around the picture covers: a round brush goes along its edge.
static void draw_around(uint8_t *cover, int w, int h, const uint32_t *picture, int pw, int ph, int pad, float radius)
{
    const int reach = (int)radius + 1;
#define SOLID(x, y) ((x) >= 0 && (y) >= 0 && (x) < pw && (y) < ph && picture[(y) * pw + (x)] >> 24 >= 128)
    for (int y = 0; y < ph; y++) for (int x = 0; x < pw; x++) {
        if (!SOLID(x, y)) continue;
        cover[(y + pad) * w + x + pad] = 255;
        if (SOLID(x - 1, y) && SOLID(x + 1, y) && SOLID(x, y - 1) && SOLID(x, y + 1)) continue;
        for (int j = -reach; j <= reach; j++) for (int i = -reach; i <= reach; i++) {
            const int X = x + pad + i, Y = y + pad + j;
            const float c = (radius + 0.5f - sqrtf((float)(i * i + j * j))) * 255;
            if (X < 0 || Y < 0 || X >= w || Y >= h || c <= cover[Y * w + X]) continue;
            cover[Y * w + X] = (uint8_t)min(c, 255.0f);
        }
    }
#undef SOLID
}

static uint32_t over(uint32_t top, uint32_t under) // both multiplied with their alpha
{
    const uint32_t rest = 255 - (top >> 24);
    uint32_t out = 0;
    for (int s = 0; s < 32; s += 8) out |= min(255u, (top >> s & 255) + ((under >> s & 255) * rest + 127) / 255) << s;
    return out;
}

static uint32_t tint(COLORREF c, uint32_t alpha)
{
    return alpha << 24 | (GetRValue(c) * alpha / 255) << 16 | (GetGValue(c) * alpha / 255) << 8 | GetBValue(c) * alpha / 255;
}

void look_picture(HMODULE module, int id, int height)
{
    HRSRC found = FindResourceW(module, MAKEINTRESOURCEW(id), RT_RCDATA);
    HGLOBAL loaded = found ? LoadResource(module, found) : NULL;
    const int pad = px(3) + 2, ph = height - 2 * pad;
    int pw = 0;
    uint32_t *bits, *picture = loaded ? decode(LockResource(loaded), SizeofResource(module, found), &pw, ph) : NULL;
    if (patch) DeleteObject(patch);
    patch = NULL;
    if (!picture) return;
    patch_size = (SIZE){pw + 2 * pad, height};
    const size_t all = (size_t)patch_size.cx * height;
    uint8_t *border = calloc(all, 1), *outline = calloc(all, 1);
    if (border && outline && (patch = make_bitmap(patch_size.cx, height, &bits)) != NULL) {
        draw_around(border, patch_size.cx, height, picture, pw, ph, pad, BORDER * scale / 96.0f);
        draw_around(outline, patch_size.cx, height, picture, pw, ph, pad, OUTLINE * scale / 96.0f);
        for (int y = 0; y < height; y++) for (int x = 0; x < patch_size.cx; x++) {
            const int i = y * patch_size.cx + x, inside = x >= pad && y >= pad && x < pad + pw && y < pad + ph;
            bits[i] = over(inside ? picture[(y - pad) * pw + x - pad] : 0, over(tint(RGB(0, 0, 0), outline[i]), tint(RGB(0xF9, 0xF7, 0xF0), border[i])));
        }
    }
    free(border);
    free(outline);
    free(picture);
}

#else
// The public version has no picture. A small flag of our own hangs there, with two stripes, one for each player; mark.ico has the same two. All of
// it is drawn here. Numbers in units.
enum { FLAG_W = 58, FLAG_H = 92, NOTCH = 12, HEM = 2, STRIPE = 8, MIDDLE = FLAG_W / 2 };

typedef enum { AIR, HEM_LIGHT, CLOTH, STRIPE_ONE, STRIPE_TWO, PLACES } Place;

static Place place_at(float x, float y)
{
    const float side = fabsf(x - MIDDLE), end = FLAG_H - NOTCH + NOTCH * side / MIDDLE; // the lower edge is a swallow's tail
    if (x < 0 || x >= FLAG_W || y >= end) return AIR;
    if (x < HEM || x >= FLAG_W - HEM || y < HEM || y >= end - HEM - 1) return HEM_LIGHT;
    const float down = y - side * 0.55f; // along a stripe this stays the same
    if (side < 18 && down >= 22 && down < 22 + STRIPE) return STRIPE_ONE;
    if (side < 18 && down >= 37 && down < 37 + STRIPE) return STRIPE_TWO;
    return CLOTH;
}

void look_picture(HMODULE module, int id, int height)
{
    static const COLORREF paint[PLACES] = {0, RGB(0x91, 0x99, 0x8D), RGB(0x25, 0x2D, 0x2C), RGB(0xF0, 0xF1, 0xEB), RGB(0xA6, 0xCC, 0x52)};
    enum { FINE = 4 }; // so many looks per pixel in each direction, for smooth edges
    uint32_t *bits;
    (void)module, (void)id, (void)height;
    if (patch) DeleteObject(patch);
    patch_size = (SIZE){px(FLAG_W), px(FLAG_H)};
    const size_t all = (size_t)patch_size.cx * patch_size.cy;
    if ((patch = make_bitmap(patch_size.cx, patch_size.cy, &bits)) == NULL) return;
    for (size_t i = 0; i < all; i++) {
        int n = 0, red = 0, green = 0, blue = 0;
        for (int k = 0; k < FINE * FINE; k++) {
            const float x = (i % patch_size.cx + (k % FINE + 0.5f) / FINE) * 96 / scale, y = (i / patch_size.cx + (k / FINE + 0.5f) / FINE) * 96 / scale;
            const Place p = place_at(x, y);
            if (p != AIR) n++, red += GetRValue(paint[p]), green += GetGValue(paint[p]), blue += GetBValue(paint[p]);
        }
        bits[i] = (uint32_t)(n * 255 / (FINE * FINE)) << 24 | (red / (FINE * FINE)) << 16 | (green / (FINE * FINE)) << 8 | blue / (FINE * FINE); // (multiplied with the first one, as AlphaBlend wants it)
    }
}
#endif

void look_draw_picture(HDC dc, int right, int bottom)
{
    if (!patch) return;
    HDC from = CreateCompatibleDC(dc);
    HGDIOBJ old = SelectObject(from, patch);
    AlphaBlend(dc, right - patch_size.cx, bottom - patch_size.cy, patch_size.cx, patch_size.cy, from, 0, 0, patch_size.cx, patch_size.cy, (BLENDFUNCTION){AC_SRC_OVER, 0, 255, AC_SRC_ALPHA});
    SelectObject(from, old);
    DeleteDC(from);
}

void look_end(void)
{
    for (int i = 0; i < FONT_COUNT; i++) if (fonts[i]) { DeleteObject(fonts[i]); fonts[i] = NULL; }
    if (patch) DeleteObject(patch);
    patch = NULL;
}
