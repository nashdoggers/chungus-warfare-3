// What main.c needs from the core (mod.c). The parts of the mod use mod.h only.
#pragma once

void core_init(void);  // first, on the game's main thread: reads cw3coop/cw3.ini
void core_start(void); // after game_init: the core's hooks, then every part's install()
