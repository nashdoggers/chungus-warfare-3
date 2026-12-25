#include "launcher.h"
#include "../mod.h"
#include "../missions.h"

// The list of the launcher, made from the one list of the campaign (src/missions.h) and in its order. One thing is different here:
// cw3.ini gets a map, or "prologue", because the map sp_intro alone is Persona Non Grata.
// The public version (CW3_PUBLIC) leaves out what was never tried with two players.
Offer offers[_countof(missions)];
int offer_count;

static void load(int all)
{
    enum { ACT_2 = 9, ACT_3 = 16 }; // the first missions of these acts, as in the game: Goalpost and Stronghold
    offer_count = 0;
    for (int i = 0; i < _countof(missions); i++) {
        if (!all && missions[i].tried == NEVER_TRIED) continue;
        Offer *o = &offers[offer_count++];
        *o = (Offer){.map = missions[i].prologue ? "prologue" : missions[i].map, .number = i + 1, .tried = missions[i].tried};
        o->act = o->number >= ACT_3 ? 3 : o->number >= ACT_2 ? 2 : 1;
        o->good = o->tried == WON_BY_TWO ? 2 : o->tried == PLAYED_BY_TWO;
        swprintf_s(o->name, ARRAYSIZE(o->name), L"%S", missions[i].title);
    }
}

void missions_load(void)
{
#ifdef CW3_PUBLIC
    load(0);
#else
    load(1);
#endif
}

const wchar_t *missions_act(int act) { return act == 1 ? L"Act &1" : act == 2 ? L"Act 2" : L"Act 3"; }

const wchar_t *missions_tag(int tried) // what people have tried; missions_note says more
{
    return tried == WON_BY_TWO ? L"Fully working" : tried == PLAYED_BY_TWO ? L"Partially tested" : L"Not tested";
}

const wchar_t *missions_note(int tried)
{
    return tried == WON_BY_TWO ? L"Two people have played this mission to its end."
         : tried == PLAYED_BY_TWO ? L"Two people have played a part of this mission. Nobody has finished it with two yet."
         : tried == RAN_IN_TESTS ? L"An experiment: only our test players have been here, for a few minutes."
                                 : L"An experiment: nobody has tried this mission with two players yet.";
}

// Our own words, one line each (ABOUT_ROOM letters fit), and nothing that gives away how it ends.
static const struct { const char *map; const wchar_t *text; } about[] = {
    {"prologue", L"Northern India. Player one is Soap, badly wounded on a stretcher. Player two is Price at his side."},
    {"sp_ny_manhattan", L"New York under attack. Fight through Wall Street and take out the jammer on the roof of the exchange."},
    {"sp_ny_harbor", L"New York harbor. Dive to a Russian submarine, take its bridge and turn its missiles on its own fleet."},
    {"sp_intro", L"Northern India. Makarov's men have found the safe house. Get Soap out, with an armed robot in front."},
    {"hijack", L"On the plane of the Russian president. Hijackers strike in mid-air, and soon nobody has a floor to stand on."},
    {"sp_warlord", L"Sierra Leone. Sneak up the river with Price and Soap, and find out what Makarov is shipping."},
    {"london", L"London at night. Search the docks with the SAS, then chase a train through the Underground."},
    {"innocent", L"London. Fight your way out of the wrecked train. Then a disturbing home video, which cannot be skipped."},
    {"hamburg", L"Hamburg. Land on the beach between the tanks, man the big gun and find the vice president."},
    {"sp_payback", L"Somalia. Storm the compound of a warlord, and get out again while a sandstorm swallows the town."},
    {"sp_paris_a", L"Paris. Over the roofs and down into the streets, on the trail of the bomb maker Volk."},
    {"sp_paris_b", L"Through the catacombs of Paris, then a car chase through the streets before Volk gets away."},
    {"paris_ac130", L"Paris. Fight your way to the Eiffel Tower: now on the ground, now at the guns of an AC-130 above it."},
    {"sp_prague", L"Prague at night, full of patrols. Slip through canals and courtyards with Price and Soap."},
    {"prague_escape", L"Prague. The trap for Makarov turns out to be his own. Fight your way out through the streets."},
    {"castle", L"A castle near Prague. Drop in by parachute, listen in on Makarov's men and blow your way out."},
    {"sp_berlin", L"Berlin. Snipers on the roofs, tanks in the streets, and the Russian president's daughter to save."},
    {"rescue_2", L"Siberia. Both teams go down into a diamond mine to bring the Russian president out alive."},
    {"sp_dubai", L"Dubai. Two men in heavy armor walk into a hotel, for one last talk with Makarov."},
};

const wchar_t *missions_about(const char *map)
{
    for (int i = 0; i < _countof(about); i++)
        if (!_stricmp(about[i].map, map)) return about[i].text;
    return L"";
}

const wchar_t *missions_name(const char *map)
{
    static wchar_t name[40];
    const Mission *m = !_stricmp(map, "prologue") ? mission_on("sp_intro", 1) : mission_on(map, 0);
    swprintf_s(name, ARRAYSIZE(name), L"%S", m ? m->title : map);
    return name;
}
