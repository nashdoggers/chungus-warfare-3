# Down the Rabbit Hole (rescue_2): two players

**Verdict: works with our script.** The door breach is the game's own breach for two. Seen in the running game: two test players from `cavern_top_rappel` (run 2026-12-23-21-03-08). Player two's turn on the rope began by itself, he was down by himself 14 seconds later, 64 units from player one, and both fought on in the cavern; no script error, no difference. And player two with the drone in the first yard (runs 2026-12-24-22-38-41 and 22-54-42, see "The drone"). Nothing else has been seen. OBSERVED means read in the game's own files or seen in one of these runs, READ means only read in its files, STAND-IN means played offline with our real scripts in a copy of the stand-in from `content/test.js`, DERIVED means concluded from code.

Script: `content/src/maps/_cw3_rescue_2.gsc`, in addition to `maps/_cw3` (see BLACK-TUESDAY.md) and, for the rope, `maps/_cw3_turn` (docs/SCRIPTS.md, "Own turn"). The map has no `sp_` in front.

## How it goes

Down a diamond mine in a lift that is shot down. A cave with enemies on ropes, a door that is sawn open, the hall with the vehicles, up the stairs and out into the snow. Two yards, with a drone to steer and helicopters. A blown door leads into the cavern: breach a door, chase the men with the president, down a rope, fight along the bottom, through a floor onto the president. Hold out, run to the helicopter, and a long end on rails: hit, dragged away, shooting from the ground, flying out.

| Start point | Where player one stands |
|---|---|
| `default`, `elevator_down` | 5357 -14699 -7384, in the lift |
| `zip_line_cave` | 5342 -12817 -8616 |
| `enter_bay` | 5942 -10152 -8683 |
| `exit_bay_doors_reveal` | 6021 -7881 -8233 |
| `yard_one`, `yard_two` | 6288 -6070 -8509, 7559 -1839 -8741 |
| `cavern_start`, `cavern_breach` | 7526 -1751 -8741, 8317 360 -8759 |
| `cavern_top_fight`, `cavern_top_rappel` | 6910 -470 -8835, 5553 -42 -9232 |
| `cavern_bottom_fight` | 5268 846 -12839 |
| `cavern_bottom_breach` | 7974 712 -12557 |
| `cavern_bottom_pres_defend` | 8044 760 -12556 |
| `cavern_bottom_pres_heli` | 7150 738 -12749 |
| `cavern_heli_fly_out` | 5508 771 -12841 |

Each place is for player one and the soldiers. `_cw3` puts player two beside player one. OBSERVED.

## What both get

| | Name | Where |
|---|---|---|
| Body, head of player one | `body_delta_elite_snow_assault_ab`, `head_delta_elite_b` | `rescue_2.ff`, OBSERVED |
| Body, head of player two | `body_delta_elite_snow_assault_aa`, `head_delta_elite_d` | `rescue_2.ff`, OBSERVED |
| Hands (hands in scenes) | `viewhands_yuri_europe` (`viewhands_player_yuri_europe`) | `rescue_2.ff`, OBSERVED |
| Guns | `g36c_reflex`, `m4_grunt_acog`, frag and flash grenades | copied from player one |
| Pistol while down | `usp`. The usual `fnfiveseven` is not loaded | `rescue_2.ff`, OBSERVED |
| Moves of the breach for two | `breach_coop_player_1`, `_2` and both seen from outside | `rescue_2.ff`, OBSERVED |

## What is in the way, in order

Line numbers are those of `maps/rescue_2_code` and, marked c, `maps/rescue_2_cavern_code`, decompiled.

| # | Problem | Our answer | |
|---|---|---|---|
| 1 | Lift (322, 861): it jumps 3000 units up in the dark and falls at the end; only player one is held and safe | player two is held as long, can't jump out, is fetched back, both safe in the fall | STAND-IN |
| 2 | Small door to the hall (1430) shuts 7 s after a runner is seen, big doors (2076) 13 s after the fight begins; one player can be locked out | he is fetched back | STAND-IN |
| 3 | In some scenes the enemies ignore player one only (2164) | player two as well | STAND-IN |
| 4 | Night goggles are taken from player one only (1951) | from both | STAND-IN |
| 5 | The drone comes after exactly 3 of player one's hits (2966) | player two's count, never past 3 | STAND-IN for the limit, DERIVED for the hits |
| 6 | Door breach (c 60): each player gets his own place, `_cw3` would tie them together | `_cw3` keeps away until it is over. Both have to stand at the door | STAND-IN |
| 7 | Rope (c 768): player one goes down alone | player two goes down himself, four seconds later, see "The rope" | STAND-IN |
| 8 | Through the floor (c 870) | player two falls with him, with his own gun and eyes | STAND-IN |
| 9 | Mounted gun: whoever uses it, player one is put behind it | the gun is off. No step waits for it and the mission takes it away itself later | STAND-IN |
| 10 | Zones before the president's cover (c 2825, c 2840) hurt or kill player one, whoever stands there | they act on the one who is in them; too far means back beside the other | STAND-IN |
| 11 | The room above (c 1322) kills player one when it is given up | back beside the other | STAND-IN |
| 12 | The end (c 1389 to 1646, c 227 to 371): all for one player | a downed player gets up, both safe, same picture; from the shooting on player two has the same gun and his own eyes | STAND-IN |
| 13 | The colours are read back at the start from a setting that co-op hid, so they were lost | scripts can read it now (`src/scripts.c`); ours sets the last ones again only if they are lost all the same | STAND-IN |
| 14 | The drone in the yard (3830) is given to player one alone | both have it on the key, one at a time, see "The drone" | STAND-IN |

## Mended on 24 December, tested offline only

None of this was seen in the running game. `content/tests/play-rescue_2.js` plays it with the mission's own clock, distance rule and checkpoint script (STAND-IN); each check failed with the mend taken out.

| What went wrong with two | Now |
|---|---|
| A checkpoint in the hunt waits until both are well and is then made with seconds left on the clock (c 490 to 516): every restart fails | `checkpoints`: none in the second half of a clock. Also none within 800 units of the cavern door before it is blown up, and none while player one is too far from the president. The game asks 1.3 s after it has written a checkpoint down, so the answer is no until 1.4 s after the reason has gone: else one with the old clock in it would count |
| Somebody is on the ground when the charge on the floor goes off (c 870 to 978): player one falls lying down, player two stays upstairs | `floor_breach`: both are up and fall together |
| The floor is blown in the second half of the last clock (45 s, c 500): the mission asks for its last two checkpoints (c 1065, c 1207) only while `lots_of_time` is set, and nothing sets it any more. Who dies in the defence is back before the floor breach. The same alone, but two lose more time | `floor_breach` sets `lots_of_time` again: no clock runs after the breach |
| Player one is far from the president because he, or player two, is on the ground: the president dies after some 16 seconds (c 2443 to 2490) | `close_enough`: the count ends when one of them is down. The mission begins a new one only after player one was back within 350 units of the president or a soldier once, so until then he may stay away also when both are up again. Nothing waits for it |
| One is on the ground above the drop into the cavern, the other one is below and can't get back up | `no_way_back`: he gets up and is put beside the other one. At the hole above and below are told apart by the height: the rim runs around it, and the floor below reaches under it. The yard left and right of the cavern door is as low as the floor below; it is told apart by how far it is to the side. Three places of 16 units beside the hole (9272 to 9288, -836 to -820) still count as below (DERIVED from the level's brushes) |
| One is on the ground on the balcony above the first yard, or behind it in the corridor, on the stairs or in the hall, and the other one has gone down a slide. A slide can't be walked up. READ in the level's walls: in the east one can walk up beside the slide onto the containers, and from there it is another 44 to 75 units up to the balcony, where a jump makes 39. Whether that can be climbed nobody has tried | `balcony` (25 December): when the other one has been down there for 30 seconds, or has gone down and only 10 seconds are left to bleed out, the one on the ground gets up and is put beside him. While the other one steers the drone, slides or is in the air he only gets up and goes down himself. A safety net: whoever finds the way up is there long before. Not while the other one is still in the hall. OBSERVED (run 2026-12-26-11-44-15): player one lay up there, player two stood in the yard; after 30 seconds player one got up and stood beside him with his gun |
| Who went too far in the last stand was struck down when his partner was in the air just then | `turn_back`: he is brought back as soon as the partner stands |

Open: the clocks run on while one helps the other up. The president has 1 health in the floor breach, any stray shot fails the mission, as alone.

The fall was played with the mission's own function (c 870 to 978), by either player with the other one on the ground (STAND-IN). The test for a run: `local/turns/rescue_2-two.gsc` (rehearsed offline, not played yet). The start point `cavern_bottom_pres_defend` can't show the distance rule: the president comes only out of the fall (OBSERVED in the scripts).

## The drone

In the yard both have the drone and its missiles on the same key (`+actionslot 4`), one at a time, in the way that was seen working for both in Black Tuesday (run 2026-12-24-04-22-46, OBSERVED there). Here it was played offline only, with the game's own scripts for the drone, its picture, checkpoints and going down (STAND-IN, `content/tests/drone-rescue_2.js`; each check failed with its part taken out). **Seen in this mission with player two** (two test copies, start point `yard_one`): he called it, steered it and left it (run 2026-12-24-22-38-41); he fired a missile (run 2026-12-24-22-54-42). Both times he had his gun back afterwards, and no difference between the two PCs was found.

The idea: one steers a missile into the cars and the helicopter, the other one keeps the enemies off him, because any hit throws him out of the picture. Then they swap: there are 12 seconds between two missiles, and whoever presses first has the next one.

- **When.** `yard_one`: about 23 seconds after three enemies were hit (2966). `yard_two`: 3 seconds after the start. Until the last cars come and the drone is shot down (3336). All of it is the mission's own clock, nothing waits for either player. OBSERVED in the scripts.
- **Words, on each screen alone:** which key calls it (8 seconds the first time, 3 later), how to fire and how to leave while he looks through it, and for the other one that his partner steers and needs cover. Nothing is written over the flight of the missile. The key names are written as the game writes them in its own hints (OBSERVED in `rescue_2.ff`).
- **Afterwards** he has his gun, hands, view, colours and keys back and can be hurt. He stands where he stood; if player one went on by more than 300 units meanwhile, he is put beside player one (`maps/_cw3`). Thrown out of a flying missile he can kneel and lie down only when it has gone off: the game's own rule, for player one as well.
- **Both press in the same moment:** the first one, or player one, steers. The other one is let go at once with everything back.
- **His key again too early:** for half a second after he has left the drone it is still in his hands. Pressed in that moment, the key kept it there: no gun, and no drone either, however often he pressed, because the mission waits for a change of weapons. Now he has his gun back one second later. STAND-IN, for both players. The running game may let him out of it with his weapon keys (GUESS). Black Tuesday has the same drone and not this mend (DERIVED).
- **His key comes back late:** the mission gives it back to the one who fired when its voice on the radio has counted his hits, and other voices can hold that up until the partner steers. Pressed then, it took his gun for a second and switched the partner's ammunition and compass on over the drone's picture (STAND-IN, seen before the mend). Now it stays shut until the partner is back.
- **Shot down while he steers:** he lies there with his pistol. The game remembers what he had in his hands and gives it back on his feet: that was the drone, so he would have steered it again at once. He gets his gun. On the ground nobody has the key.
- **No checkpoint while somebody steers**, and none that was written down while somebody did. The mission's request stays and is met as soon as he is back.
- **After a minute without a missile** he is let go, so nobody keeps the drone, or a checkpoint, from the other one.
- **The mission is quicker** than the drone, begins further on, or the drone is shot down while he steers: he has everything back, or nothing begins.

`level.cw3_both_fly = 0` at the top of the script switches it off: then only player one has it, as before.

Two things looked as if they were in the way and are not (DERIVED). `reaper_player_model` (4013) has a body that would stand where player one stands, whoever steers. `predator_shoot_hint` (3853) looks at player one's fire key. Both wait for the flag `uav_in_use`, and the two functions that set it are never called (3839 by nobody, 4001 only by `setup_uav`, 3985, which nobody calls). So the body is never shown and the hint never comes, also when playing alone. The test looks at both. The mission's file still has the text for the hint; ours says the same.

## The rope

Player one or two presses use at the rail. Player one goes at once, as in the campaign. Four seconds later player two hooks himself in and goes down the same way with hands, legs, hook and rope of his own. The mission does not wait for him.

What the scene is made of. OBSERVED, seconds and heights measured in the animations of `rescue_2.ff`:

| Seconds after use | Player one | Player two |
|---|---|---|
| 0 | hooks in, climbs over the rail (5.4) | walks around with his gun but without grenades, can't be hurt |
| 4 | is climbing over the rail | gun away, the same 5.4 seconds |
| 5.4 | hangs there for 0.6; all enemies are removed, the president appears below | |
| 6 | falls (8.9, of which the mission uses 86.5 %) | |
| 9.6 | falls through the zone that starts the fight below: new enemies, they can hit him | can't be hurt |
| 9.8 | about 1000 units further down | falls, can look around as far as player one |
| 13.7 | let go 90 units above the ground, has his gun | |
| 17.9 | | on the ground (z -12847), has his gun |

Player two's times are STAND-IN, player one's too where they come from the mission's own function, which the test plays.

Why it is like this:
- **Four seconds.** Earlier the eyes of the two come closer than 30 units at the rail and the one sees the other from inside. Later than 5.4 player two would still have his gun when the president appears below. He counts as an ally there, so killing him fails the mission. DERIVED from the animations and the scripts.
- **No grenades from the use key until he is down.** The gun alone is not enough: a frag that he throws from the rail 2 to 4 seconds after the use key reaches the ground in about 3 seconds and goes off after 3.5, when the president has just come out about 260 units from the foot of the rope. It does 50 to 200 damage within 256 units, he has 150 health. OBSERVED: these numbers, in the weapon, the actor and the level. DERIVED: the fall and the result.
- **He stays tied to 90 % of the way down**, not to 86.5 % as player one. Player one falls the last 90 units. The shared script would put player two down that far in one step, and with a little more than 95 units it would take him for lost. The hands touch the ground at 88.4 %. DERIVED.
- **What player one sees:** player two himself at the rail, then a soldier with his body who slides down with the squad's own animation. It is moved so that he hangs behind the rope as the squad does and lands where player two lands. DERIVED, STAND-IN.
- **The checkpoint at the landing** (c 825) waits until both are down. The mission's script asks for it when player one lands; none is made while player two has his own turn (Checkpoints in `docs/SCRIPTS.md`). OBSERVED in the scripts, STAND-IN.
- **Player one on the rope.** His way down is the same as without our script, step by step (STAND-IN, compared). One thing is added: if he is shot down there, he gets up at once. Nobody could help him, and the game gives a downed player a pistol, with the president in front of it. The same when he was down before and player two pressed use. The mission gives him his gun back at the bottom as always.

When it does not go as planned, all STAND-IN: player two is far away: he is put at the rail when it is his turn. He falls into the shaft before it: back up. He is shot down in the moment it begins: he gets up. He does nothing at all: he goes down all the same. Player one is shot down at the bottom meanwhile: player two is put beside him and can help. Player one has run up to 2000 units ahead: player two still lands at the rope. The mission fails: all of ours is removed, one restart for both. The hands or the animation are missing: both look through player one's eyes, as before.

Good to know, unchanged:
- Who steers the drone stays where he is and can be hurt. The snipers and the helicopter of the yard aim at player one (3245, 3097), also when player two steers.
- The blown door (3464) kills player one within 650 units, not player two.
- The president has 1 health: any shot at him, by anyone, fails the mission. So does a too slow chase (c 490).
- Only player one's distance counts when the squad says to stay close (c 2443). Not when one of the two is on the ground, see above.

## Settings

Co-op hides one of them from scripts, and hid `vision_set_current` too (row 13). `breach_requires_friendlies_in_position`: the squad is brought to the door instead of waited for, as in Spec Ops (DERIVED). The rest has flags or good defaults.

## Only a run can show

- the lift: does player two stay in it on the way down and in the crash
- the balcony above the first yard: can one get back up over the containers in the east (6424 -7160 to 6424 -7544); can somebody who is down crawl to a slide
- the rope: how the two ropes in one place look, whether the soldier hangs well on it, whether his grenades are really off until then, whether player one gets up on the rope without a wrong picture, the checkpoint after it on both PCs
- the breach: start for both, slow motion on both PCs, and that `_cw3` lets both go afterwards
- shooting from one seat, through the floor and in the last fight: player two's bullets start inside player one
- the drone: player two has called, steered and fired it, but what his missile hits, and the cars and the helicopter blowing up on both PCs, was not looked at; nor player one with it in this mission; whether the enemies leave him in peace long enough; whether the words can be read over the drone's picture
- the long end and the change to the next mission

Offline: `node content/test.js --only turn-rescue_2` (the rope), `--only drone-rescue_2` (the drone), `--only dubai-rescue` (the rest), `node content/tests/play-rescue_2.js` (one ahead, behind or on the ground).

In the game, next: `yard_two` (the drone 3 seconds after the start), `cavern_breach`, then `default`, `enter_bay`, `yard_one`, `cavern_top_rappel`, `cavern_bottom_breach`, `cavern_bottom_pres_heli`, `cavern_heli_fly_out`.
