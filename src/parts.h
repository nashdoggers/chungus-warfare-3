// The parts of a mission where two can go on the next time. Our mod writes down which one they reached last (parts.c), and the launcher
// offers it (setup_part). Only start points of the game that two copies have really played on from are in here: for a minute or more, or to
// the end of the mission. The script of each mission has the same list with the sign by which it knows that they are there (can_begin_at in
// content/src/maps/_cw3_<map>.gsc); content/tests/parts.js compares the two.
#pragma once
#include <stdlib.h>
#include <string.h>

#define PARTS_FILE L"parts.ini" // in cw3coop: [parts] <map>=<start point>

typedef struct { const char *map, *start, *words; } Part; // words: "You got to ..."

static const Part parts[] = {
    {"sp_ny_manhattan", "15 broad", "the offices on Broad Street"},
    {"sp_ny_manhattan", "stock exchange", "the stock exchange"},
    {"sp_ny_manhattan", "jammer", "the roof with the jammer"},
    {"sp_ny_manhattan", "hind ride", "the helicopter"},
    {"sp_ny_harbor", "plant_mine_on_sub", "the dive to the submarine"},
    {"sp_ny_harbor", "capture_sub", "the deck of the submarine"},
    {"sp_ny_harbor", "bridge_breach", "the bridge of the submarine"},
    {"sp_ny_harbor", "escape_on_zodiacs", "the escape by boat"},
    {"sp_intro", "courtyard", "the courtyard"},
    {"sp_intro", "regroup", "the gate to the streets"},
    {"sp_intro", "maars shed", "the way to the robot"},
    {"sp_intro", "maars control", "the robot"},
    {"sp_intro", "slide", "the way out of the town"},
    {"hijack", "pre_zero_g", "the hallway of the plane"},
    {"hijack", "lower_level_combat", "the lower deck"},
    {"hijack", "crash", "the cargo hold"},
    {"hijack", "post_tarmac", "the airfield"},
    {"hijack", "end_scene", "the last helicopter"},
    {"sp_warlord", "start_infiltration", "the way into the town"},
    {"sp_warlord", "start_advance", "the fight in the town"},
    {"sp_warlord", "start_player_mortar", "the mortar"},
    {"sp_warlord", "start_confrontation", "the church"},
    {"london", "docks_assault", "the docks"},
    {"london", "train_start_ride", "the chase after the train"},
    {"innocent", "west_ending", "the way out of the station"},
    {"innocent", "innocent", "the home video"},
    {"hamburg", "hamburg_garage", "the garage"},
    {"hamburg", "hamburg_garage_pre_ramp", "the end of the garage"},
    {"sp_payback", "s2_rappel", "the ropes before the sandstorm"},
    {"sp_paris_a", "restaurant_approach", "the restaurant"},
    {"sp_paris_b", "chase", "the car chase"},
    {"paris_ac130", "start_ac130", "the gunship"},
    {"sp_prague", "courtyard", "the courtyard"},
    {"prague_escape", "medic", "the hideout"},
    {"castle", "into_wet_wall", "the climb inside the wall"},
    {"castle", "courtyard_battle", "the fight in the courtyard"},
    {"sp_berlin", "sniper", "the roof with the snipers"},
    {"sp_berlin", "rappel", "the ropes"},
    {"sp_berlin", "clear_bridge", "the tanks in the street"},
    {"sp_berlin", "last_stand", "the hotel"},
    {"rescue_2", "yard_one", "the yard of the mine"},
    {"rescue_2", "cavern_breach", "the cavern"},
    {"sp_dubai", "lobby", "the lobby"},
    {"sp_dubai", "elevator", "the elevator"},
    {"sp_dubai", "top_floor", "the top floor"},
    {"sp_dubai", "restaurant_entrance", "the restaurant"},
    {"sp_dubai", "restaurant_destruction", "the falling restaurant"},
    {"sp_dubai", "finale_crash_site", "the last scene"},
};

static __inline const Part *part_named(const char *map, const char *start)
{
    for (int i = 0; i < _countof(parts); i++)
        if (!_stricmp(parts[i].map, map) && !_stricmp(parts[i].start, start)) return &parts[i];
    return NULL;
}
