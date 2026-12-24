// The film of the chosen mission, silent and in a loop. The game has one for each mission and its own player for them; both are only
// read from the player's own installed game, while the window is open. A thread does all of it, the window never waits for a picture.
// When anything is missing or odd there is no film, and the window looks as it does without one. Nobody gets a message about it.
#pragma once
#include "launcher.h"

// Where it plays. The picture is laid over what the window shows there without it.
typedef struct {
    RECT at;                  // in the window, pixels
    COLORREF under;           // the colour the film is seen in front of
    const uint32_t *ground;   // what the window shows there without a film, as in a bitmap of 32 bits, from the top
    const uint8_t *open;      // how much of the film is seen at each pixel, 0 to 255
} FilmPlace;

int film_place(const FilmPlace *place);   // before the first film and again when anything about it changes; copies it. 1: something about it is new
void film_play(HWND window, UINT message, const wchar_t *folder, const char *map, int still); // another film, or the same one: goes on. still: only one picture of it. The window gets the message when there is something new to draw.
void film_hold(int on);                   // it stands still and costs nothing
int film_close(void);                     // no film. Lets go of the file and of the game's player before it returns; 1 when there was one.
int film_late(void);                      // some time after film_place: 1 when the film has not come along yet. Then there is no picture until it has, so that no old words stay.
int film_draw(HDC dc);                    // the newest picture at its place; 0 when there is none
int film_rest(HDC dc, const char *map);   // after film_close: the last picture there was of this map, darker; 0 when there is none
void film_end(void);                      // the program ends
