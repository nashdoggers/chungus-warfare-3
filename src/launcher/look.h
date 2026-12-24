// How the window looks: scale, fonts, colours, the group's logo or our own sign, and how each kind of control is drawn.
// Nothing in here knows what the launcher does. Sizes are in units of 1/96 inch; px() makes pixels of them.
#pragma once
#include "launcher.h"

typedef struct {
    COLORREF paper, panel, strip;           // the window; a panel on it; the strip with the panel's name
    COLORREF field, note;                   // a place to type in; the panel that tells him something, as in the game's own messages
    COLORREF ink, soft, muted, line;        // text, text of less weight in two steps, thin lines
    COLORREF accent, partly, warn;                  // numbers and what is picked; something is wrong
    COLORREF chosen, chosen_end, on_chosen; // what is picked: the mission, the difficulty. It goes from one colour to the other.
    COLORREF slate, slate_hot, slate_down;  // a button
    COLORREF next, next_hot, next_down, on_next; // the next step, one thing at a time
} Colours;
extern Colours colour;

// Those with a _LOW behind them come in pairs, for look_caps.
typedef enum { FONT_SMALL, FONT_TEXT, FONT_STRONG, FONT_READ, FONT_LEAD, FONT_BIG, FONT_HERO, FONT_NOTE, FONT_NOTE_LESS, FONT_TAG, FONT_NAME, FONT_NAME_3,
    FONT_LABEL, FONT_LABEL_LOW, FONT_TITLE, FONT_TITLE_LOW, FONT_TITLE_LESS, FONT_TITLE_LESS_LOW, FONT_COUNT } Font;
typedef enum { BUTTON_SLATE, BUTTON_NEXT, BUTTON_LINK } Kind; // how loud a button is
typedef enum { MESSAGE_PLAIN, MESSAGE_LARGE, MESSAGE_DENSE } Tone; // dense: a long text in little room

void look_colours(void);                       // again when Windows changes its colours
int look_contrast(void);                       // the player wants the few strong colours of Windows: no film, no patterns
void look_scale(int dpi);                      // makes the fonts; everything else follows px()
void look_end(void);
int px(int units);
int units(int pixels);                         // rounded up
HFONT look_font(Font f);
int look_ascent(Font f);                       // pixels from the top of a line to its baseline
int look_height(Font f);
int look_width(Font f, const wchar_t *text);   // pixels
HBRUSH look_brush(COLORREF c);                 // one of the colours above; do not delete it
void look_frame(HWND window);                  // title bar

void look_button(HWND button);                 // for a BS_OWNERDRAW button: hover, Enter, no flicker
void look_kind(HWND button, Kind kind, Font font, COLORREF behind);
void look_list(HWND list);                     // for an owner-drawn list: hover
void look_combo(HWND combo);                   // for a CBS_DROPDOWN box with CBS_OWNERDRAWFIXED

void look_draw_button(const DRAWITEMSTRUCT *d);
void look_draw_row(const DRAWITEMSTRUCT *d, const wchar_t *number, const wchar_t *name, const wchar_t *tag, int good, const wchar_t *heading, int room); // of the missions; good: 0 to 2, the colour of the tag; heading NULL or above it, so high
void look_draw_choice(const DRAWITEMSTRUCT *d); // one of a few, side by side
void look_draw_found(const DRAWITEMSTRUCT *d);  // a line of the opened box

// A text for the player: the first sentence is the headline, the rest stands below. Returns the height in pixels; only draws when asked to.
int look_message(HDC dc, const wchar_t *text, RECT at, Tone tone, int draw);
void look_draw_message(const DRAWITEMSTRUCT *d, Tone tone);

void look_draw_help(const DRAWITEMSTRUCT *d, const Help *h, int n);

// As the titles in the game: all capitals, the small letters as lower ones, and wide. The font is one with a _LOW behind it. Returns the width
// in pixels; dc NULL: only that. marks: a line under the letter behind an &.
int look_caps(HDC dc, const wchar_t *text, int x, int baseline, Font f, COLORREF c, int marks);
void look_say(HDC dc, const wchar_t *text, int x, int baseline, Font f, COLORREF c); // one line as it is
void look_draw_label(const DRAWITEMSTRUCT *d, COLORREF behind, int left);            // a control with such a title in it, so many pixels from its left end
void look_panel(HDC dc, RECT all, int strip, const wchar_t *name, COLORREF back, int warn); // name NULL: a control stands in its strip
void look_backdrop(HDC dc, RECT at);           // where no film is
void look_name(HDC dc, int x, int y);          // of this program

// The logo of the group: a PNG in the resources, small, with a thin light border all around it. With CW3_PUBLIC the program has no picture, and
// a flag with our own two stripes takes its place.
void look_picture(HMODULE module, int id, int height); // pixels
void look_draw_picture(HDC dc, int right, int bottom);
