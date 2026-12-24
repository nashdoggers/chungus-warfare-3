# Back on the Grid (sp_warlord): two players

**Verdict: should work with our script, not yet seen in the game.** The one run (2026-12-24-10-00-36) was stopped by hand after 2 seconds of the mission, see below. OBSERVED means read in the game's own files, STAND-IN means played offline with our real scripts in a copy of the stand-in from `content/test.js`, DERIVED means concluded from the mission's scripts.

Script: `content/src/maps/_cw3_warlord.gsc`. It adds to `maps/_cw3` (see BLACK-TUESDAY.md), which gives player two his hands, guns, place and revive.

## How it goes

Up a river with Price and Soap, unseen: out of the water, past two trucks, along a log, past a burning, through high grass and under a bridge. A tower with a sleeping guard, cover for Price from there, a factory. Then loud: through the shanties, take a truck with a gun (about a minute at it) until a mortar shell ends that. A run through mortar fire against the clock, through a roof, then player one fires a mortar himself. Through a pipe into the compound, to the church, and the last door with a hyena behind it. The next mission loads by itself.

| Start point | Player one stands at |
|---|---|
| `start_stealth_intro` (default) | 1073 -3570 -106, in the water |
| `start_log_encounter` | 1712 -1720 -12 |
| `start_burn_encounter` | 1056 -80 -8 |
| `start_river_big_moment` | 686 869 -11 |
| `start_infiltration` | 3520 3000 -74 |
| `start_advance` | 6188 2912 -140 |
| `start_technical` | 6208 4874 100 |
| `start_mortar_run` | 7644 5728 279 |
| `start_player_mortar` | 6480 7151 662 |
| `start_assault` | 6644 8156 529 |
| `start_super_technical` | 6262 8073 704 |
| `start_confrontation` | 3276 8684 948 |

OBSERVED. One player start in the map, and the start points move player one only: `_cw3` puts player two beside him.

## What player two gets

| | Name | Where |
|---|---|---|
| Body of both, head included | `fullbody_soap_africa_assault_a` | `sp_warlord.ff`, OBSERVED. Yuri has no body here. `fullbody_price_africa_assault_a` is the only other whole one |
| Hands (hands in scenes) | `viewhands_yuri` (`viewhands_player_yuri`) | `sp_warlord.ff`, OBSERVED |
| Guns | `m14ebr_scoped_silenced_warlord`, `ak47_silencer_reflex`, frag and flash grenades | copied from player one; in `warlord.ff`, OBSERVED |
| Pistol while down | `fnfiveseven`, the usual one | `warlord.ff`, OBSERVED |

## What is in the way, in order

| # | Problem | Our answer | |
|---|---|---|---|
| 1 | Hiding is set up for player one only: how far a lying, crouching or standing man is seen. Player two would be seen as in any loud mission | the mission's own set-up runs for him too | STAND-IN |
| 2 | **The two games can drift apart** at the hints "crouch" and "lie down": the script asks for the keys of player one, which only his PC knows, and shows another hint or none | both hints are left out on both PCs | STAND-IN |
| 3 | Onto the truck, off the truck, through the roof: the arms that hold player one are not announced to `_cw3` | found by their name `player_rig`, player two shares the camera | STAND-IN |
| 4 | Stabbing the sleeping guard: one man's work | player two stays on his feet | STAND-IN |
| 5 | The truck has one gun, and `_cw3` ties player two to player one there. Whoever goes down on it can't be reached | he rides along and shoots his own gun; nobody can be hurt from getting on until 6 s after it is gone. That takes the danger out of this minute | STAND-IN |
| 6 | The shell that wrecks the truck protects player one only | covered by 5 | STAND-IN |
| 7 | The mortar has one seat. Whoever presses use, player one is put on it | player two stays free and keeps the attackers away; player one can't be hurt there | STAND-IN |
| 8 | The mission makes player one mortal the hard way after some scenes (death instead of going down) | revive is switched on again after each | STAND-IN |
| 9 | **The door of the house with the burning** shuts for good behind the first player, 700 units further on, and there is no other way (OBSERVED in the level's walls and path nodes). The other one is locked in; a player two who is ahead is even fetched back to him | when somebody is still behind it, it opens again and stays open | STAND-IN |
| 10 | The door of the sniper house before the tower: it shuts too, but only when one stays 3,000 units behind. The soldiers' path nodes know no other way (OBSERVED); whether a player can climb over the roof is open | the same | STAND-IN |
| 11 | **The end of the shanties** has two zones, one behind the other. The first counts for player one only and brings the truck; the second counts for both and ends the first. A ladder and a balcony lie between them. Player two through the second before player one is in the first, a few seconds ahead: no truck, no way on, no failure (DERIVED) | the truck comes when he was first, as soon as the squad is out of the factory | STAND-IN |
| 12 | Player one can't leave the mortar until the attack is over. A player two who goes down meanwhile, or lay there before, can't be helped until then, and after 60 to 120 seconds he is dead and both fail | he gets up by himself after 5 seconds | STAND-IN |
| 13 | Out of the water (21 s and more) and the last door (9 to 19 s) are scenes of player one alone; player two only looked through his eyes | player two walks about in them, and player one sees him, see below | STAND-IN |

## Player two walks about in two scenes

Both the same way (`walks_about`): his gun, grenades and knife are away, no enemy looks at him, nobody can hurt him, a line tells him that he can walk around. The loose hands of player one and what they hold are hidden from him alone. No checkpoint is made meanwhile. When he goes too far he stops as at a wall. When player one is on his own feet he stays where he is and has his guns back. For player one every step is the same as without our file (STAND-IN).

**Out of the water**, the very beginning. The mission holds player one at 1082 -3574 -168 all the time (DERIVED from the animation).

- Player two is put beside him within the first half second, while the screens are still black. The line comes after 5 seconds, when they are half clear.
- The river bed there is flat, at -168, and the water ends at -122: 46 deep, to the chest. Rocks and banks close it on three sides. OBSERVED in the level's walls. Lying or crouching his eyes would be under water, so he can't, just as the mission has it for player one.
- He gets 250 units away. Two zones in there count for either player: 1120..1160 x -3736..-3456 breaks off how Price and Soap get up, 1208..1288 x -3832..-3336 sends them on (OBSERVED in the map). Both are off until player one is free.
- The first enemies come beyond x 2000 (DERIVED from the zones that call them).
- It ends when the mission lets player one go. That is not the end of the animation: he stands there without hands until Price has spoken.

**The last door.** From the use of the door until player one is let go.

- Player two stays where he was, or is brought beside player one if he was more than 300 units away. Whoever is down gets up. When the scene is over the enemies see him again, also if he lay on the ground when it began (STAND-IN).
- He gets 300 units away from player one. The door opens away from him into a yard, and everything he can reach on both sides lies between 920 and 1002 high: nobody falls. OBSERVED in the level's walls.
- The two soldiers with one point of health appear 320 and 400 units away. When they die the mission takes the scene for won, so his gun and his knife are away from the first step on.
- Only player one's melee counts, as before.

Left as it is:

- Mortar run: a clock kills player one when it runs out, and both restart. The zones that give more time count for either player.
- Zone 7756..7981, 4982..5224, 236..492 beside the truck's way: whoever enters it, player one dies.
- The roof (8720..9189, 7522..8010, 428..520) breaks under either player and pulls both through, as does the last door (use at 3139..3314, 8571..8736, 920..1026).
- In the last scene only player one's melee press counts, within 10 seconds. Player two may stand in his picture meanwhile.
- Deep water asks only player one to stand up, and the tower's special hiding values are his alone. Cosmetic.

## Checked

- Compiles; every script and command it calls exists: `node content/build.js --check --only warlord`, both copies. OBSERVED.
- STAND-IN: rows 1 to 8, a player who is down when a scene begins, and no script error (`content/tests/warlord-london-hamburg.js`). Rows 9 to 12 with the mission's own functions and the zones and doors of the map (`content/tests/play-warlord.js`, 41 checks; 12 of them fail with the script of 0.5.0). Row 13 with the mission's own functions for both scenes (`content/tests/walk-warlord-berlin.js`; every part of ours was taken out once, and a check failed each time).
- Run 2026-12-24-10-00-36 with 0.5.0, when the opening was still a shared scene, `start_stealth_intro`, the first 2 seconds of the mission: player two hides like player one, has 2 guns and the hands `viewhands_yuri`, joins the opening scene; no script error, no difference between the two PCs. OBSERVED. It has no picture. The other eight start points of the queue were not played.
- Models made during play are found by their class: `getentarray` (164FA0) walks all living objects and compares the class name, and `spawn` (14C010) sets it. DERIVED from the code, not run.
- The settings that this mission reads and writes back (`cg_fov`, `bg_viewKick*`, `sm_sun*`, `player_damageMultiplier`) all have a flag that co-op lets scripts read. OBSERVED.

## Only a run can show

- rows 9 to 12. The test script `warlord-ahead` (in `local/turns`, not in the repository) puts one player ahead at `start_burn_encounter`, `start_infiltration` and `start_advance`, brings player two down at `start_player_mortar`, and says `TEST AHEAD good` or what was wrong. Played offline only
- two men with Soap's body beside Soap: is it confusing
- whether the enemies on the river really overlook player two as they do player one
- how sharing the camera looks, above all through the roof
- the opening: is player two's picture right while both PCs are still loading, how the water looks to him, whether Price and Soap push him or he them
- the last door: the hyena and Price move by their animations, whatever stands there (GUESS). Whether player two can stand in their way
- how player one's body looks to player two while his hands do the work: it stands upright beside them
- player two on the truck: does his gun shoot past player one, does he stand in his view
- the last door: the 10 seconds end with the script killing player one, who is protected then. If the protection wins, there is no failure and no hurry, but also no way to lose. GUESS
- both on the mortar run: time enough
- revive in all of this
