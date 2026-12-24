// winmm.dll stand-in: passes every call on to the real one in the Windows system folder.
#pragma once

// Has `callback` called once, on the game's own thread, the first time the exe's own code (its .text section)
// calls timeBeginPeriod, timeEndPeriod or timeGetTime. By then a wrapper around the exe has finished its work.
// `caller` is where in the exe that call came from.
void proxy_on_game_code(void (*callback)(const void *caller));
