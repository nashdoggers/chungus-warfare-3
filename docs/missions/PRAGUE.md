# Eye of the Storm (sp_prague): two players

**Verdict: works with our script.** Seen with two test players on 24 December (run 2026-12-24-21-18-40): the boat and the water up to the planks under the pier, and the courtyard, no difference between the two games. Begun at the start point `church`, player one can only turn: the game's own opening holds him until the flag `fade_up`, which this start point does not raise (runs 2026-12-24-21-18-40 and 21-55-40). So nobody can go on there; whoever comes there from an earlier part is not concerned (DERIVED). Player two had another light and more fog than player one, because the mission colours only player one's picture; since 0.5.9 he gets the same (`same_light` in maps/_cw3). Not seen: two people, and the mission in one go. OBSERVED means read in the game's own files, STAND-IN means played offline with our real scripts in a small copy of the game, DERIVED means concluded from the code, GUESS is a guess.

Script: `content/src/maps/_cw3_prague.gsc`. It adds to `maps/_cw3` (see BLACK-TUESDAY.md), which gives player two his hands, guns, place and revive.

## How it goes

Yuri waits with Price and Soap in the canal, dives under the docks without a gun and is pulled out at a sewer. With silenced guns past patrols: alcove, alley, a convoy, a courtyard. On the square the resistance attacks; Yuri destroys an armored car with a rocket. Through apartments, where he needs a loud gun, a fight in them, a gallery, the church. Fade, next mission.

| Start point | Where |
|---|---|
| `default` = `new_intro` | the canal |
| `sewer_traverse`, `alcove`, `alley`, `convoy` | sneaking |
| `courtyard`, `plaza` | the attack on the square |
| `apartments`, `apartment_fight`, `gallery`, `church` | the way to the end |

Player starts: 9208 -14808 -104, 11802 -15332 -92, 2576 -13390 58. OBSERVED. The start point moves player one, `maps/_cw3` puts player two beside him.

## What player two gets

| | Name | Where |
|---|---|---|
| Body, head of player one | `body_price_europe_assault_cc`, `head_prague_civ_hero_male_a` | level file, OBSERVED |
| Body, head of player two | `body_hero_kamarov_lmg_a`, `head_prague_civ_hero_male_c` | level file, OBSERVED |
| Hands (hands in scenes) | `viewhands_yuri_europe` (`viewhands_player_yuri_europe`) | OBSERVED |
| Guns | `rsass_hybrid_silenced`, `usp_silencer`, frag and flash grenades | copied from player one |
| Pistol while down | `usp_silencer` (the usual one is not loaded) | OBSERVED |

The seam between these heads and bodies is a GUESS: the joints fit, nobody has looked at it.

## What is in the way, in order

| # | Problem | Our answer | |
|---|---|---|---|
| 1 | In the canal player one crouches without a gun, then swims: rocking view, no sprint, no jump. Player two would walk through the water with a rifle | all of it for player two too, from the same moment | STAND-IN |
| 2 | The scene at the sewer has its own hands, which `maps/_cw3` does not know | announced, player two sees the scene through the same eyes | STAND-IN |
| 3 | The mission takes player one's guns for the water and gives them back 3 seconds after the scene | player two waits for that and gets the same ones | STAND-IN |
| 4 | Only player one is part of the stealth system | started for player two as well | STAND-IN: no script error |
| 5 | Where the script or a hiding place makes the enemies overlook player one, they still see player two | he is overlooked together with player one, and in any hiding place he is in himself | STAND-IN |
| 6 | The apartments wait until player one holds a gun without a silencer | player two's gun counts too | STAND-IN |
| 7 | On the square only player one's rocket launcher is refilled | player two's as well, until the car is destroyed | STAND-IN |
| 8 | The gate in the sewer shuts behind the first player who reaches the exit, 1350 units further on. Whoever is still in the sewer is locked in | it opens again until both are through, then it shuts | STAND-IN |
| 9 | Soap orders the sniper on the roof to be shot, but only player one's aim counts. If player two shoots him, player one dies for it as "discovered", or the attack never begins | player two's aim counts after the same 0.6 seconds, and he shoots the man himself. The friend with the knife comes only when player one aims | STAND-IN |
| 10 | When the first player is at the gate Soap kicks open, the square behind him becomes deadly. One zone lies right before that gate: the second player has to cross it, and player one dies | the zones wait until both are in the house, far enough for the zone not to touch the second one any more (it ends at -12192 and a player is 30 wide) | STAND-IN |

Good to know, unchanged: when the group is discovered at the docks or runs into the danger zones the mission kills player one, and both start again. The checks how far one has run ahead look at player one only.

A hasty shot at the sniper, before anybody has aimed for 0.6 seconds, still counts as being discovered, for both as for one alone.

Offline: `content/tests/prague-gunship.js` (1 to 7) and `content/tests/play-prague.js` (8 to 10, with the mission's own functions). The checks of 8, 9 and 10 fail when that part is taken out.

## Only a run can show

- 8, 9 and 10: the test players always stay together, so `local/turns/prague-apart.gsc` puts them there (start points `sewer_traverse`, `courtyard`, `plaza`). Rehearsed offline, not played yet
- whether a bullet to the roof really sets off the zone before it (GUESS; if not, 9 only had the second half of the problem)
- the church street: a passing vehicle near player one hurts him again and again (70 a second). Alone he dies of it; with revive he might go down right after each time. Nobody has worked out whether one is still there when he comes
- the water: does player two float, is his view calm, can he pass the docks without being seen
- the way out: two cameras on one pair of hands
- whether two people can stay hidden; a second player doubles the noise
- the bodies' necks
- the change to `prague_escape` with both players
