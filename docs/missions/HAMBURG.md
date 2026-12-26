# Goalpost (hamburg): two players

**Verdict: should be playable with our script to the end. Seen in the running game in parts** (24 December, two copies, players who cannot die, runs 20-52-37 and 22-27-13): the ride on the tank, the garage, the crash, and player two at the big gun, with no difference between the two games. Not seen as one run from start to end. OBSERVED, STAND-IN and DERIVED are explained in WARLORD.md.

Script: `content/src/maps/_cw3_hamburg.gsc`, in addition to `maps/_cw3`.

## How it goes

By helicopter over the landing fleet, onto the beach between tanks, through the first houses. At a bridge the gunner of a tank is shot and player one takes his gun. Rockets knock the tank out for a moment (player one wakes up inside), then it fights through a car park until a ramp breaks and it falls. Out of the wreck, on foot over ramps, streets and roofs to the convoy, and through the last door in slow motion to the vice president.

| Start point | |
|---|---|
| `ride_in` (default) | the helicopter; player one leaves it at 1608 -4347 -140 |
| `beach_landing` | the beach, 1672 -4318 -120 |
| `hot_buildings` | behind the beach |
| `tank_path_pre_bridge`, `tank_path_bridge` | before the tank |
| `tank_path_blackout`, `hamburg_garage`, `hamburg_garage_post_entrance`, `hamburg_garage_pre_ramp`, `hamburg_garage_ramp` | on the tank |
| `hamburg_end_ramp` | after the crash, -7568 13184 -336 |
| `hamburg_end_street`, `hamburg_end_streetcorner` | the streets |
| `hamburg_end_nest` | -3364 19502 -114 |
| `hamburg_end_ambush` | -634 19473 -66 |
| `hamburg_end` | 246 17897 -66 |

OBSERVED. `next_level` is listed too, with nothing behind it. One player start in the map, far out at sea.

## What player two gets

| | Name | Where |
|---|---|---|
| Body, head of player one | `body_rangers_bdu_assault_a`, `head_rangers_a` | `hamburg.ff`, OBSERVED |
| Body, head of player two | the same body, `head_rangers_b` | `hamburg.ff`, OBSERVED |
| Hands (hands in scenes and at the last door) | `viewhands_delta` (`viewhands_player_delta`) | `hamburg.ff`, OBSERVED |
| Guns | `m4m203_acog_payback`, `smaw_nolock`, frag and flash grenades | copied from player one; in `hamburg.ff`, OBSERVED |
| Pistol while down | `usp`; the usual `fnfiveseven` is not loaded here | `hamburg.ff`, OBSERVED |

## What is in the way, in order

| # | Problem | Our answer | |
|---|---|---|---|
| 1 | The helicopter holds player one | a ride as in Black Tuesday, no change needed | STAND-IN |
| 2 | On the beach there is a zone between the tanks: whoever enters it, the enemies aim at player one | player two does not count there | STAND-IN: only that it is set |
| 3 | The tank has one gun for a player, and player one stays on it for a long part. Whoever goes down on it can't be reached | player two sits with him and fires the big gun, see below; nobody can be hurt on the tank. That takes the danger out of this part | STAND-IN |
| 4 | The rockets: player one is let go for a moment and then tied to arms inside the tank | player two waits these moments out, then shares the camera and the daze | STAND-IN |
| 5 | The fall: the arms are the ones that held the gun before (`m1a1_player_hands`) | they count as a scene only from the fall on | STAND-IN |
| 6 | Out of the wreck: the mission waits for player one's use key | player two's use key counts as well, once | STAND-IN |
| 7 | The last door | the game's own breach is made for two. We only keep our hands off player two until it is over | STAND-IN |
| 8 | In the helicopter player one has no gun until they are over the ships. Player two had his: a burst into Sandman beside him fails the mission for both | he gets his together with player one | STAND-IN |
| 9 | A shell of a tank does 710 to 1400 damage within 500 units. The mission spares player one, whoever fires; player two beside him went down | he is spared in the same way, also from the T90 that fires at player one in the street | STAND-IN |
| 10 | On the tank player two only has the ammunition he brought, and player one alone gets a new set after the crash. With empty guns the game makes no checkpoint | his gun is filled up on the tank (not the rockets), everything when they climb out | STAND-IN |
| 11 | The barrage in the street falls on player one after four shells, also when he lies there: whoever helps him goes down too, and both down is the end | while one of the two is down the shells fall on their marks and hurt neither | STAND-IN |
| 12 | In the street whoever is in the shops and whoever is outside don't fight each other. The general script gave player two the side of player one four times a second | he has his own side. The two triggers are lines 8 and 5 units thick, 48 to 64 apart from middle to middle (OBSERVED in the map): the last one he touched counts | STAND-IN |
| 13 | When the rockets hit (half a second) and when the tank has come down (two steps) the mission lets player one go. The general script then took player two out of the ride one step later: about a second beside the tank in the middle of the scene. In the wreck always, at the rockets every other time | our script says so in the same step, and he stays | STAND-IN |
| 14 | Whether player one is in the shops the mission only knows from his feet on the lines of row 12, and the jump key (use and melee) takes him over them without a step. In the barrage he then stood under the roof beside player two, the shells went on falling on him, and the mission waited for him outside for good (READ in the scripts) | after a jump he counts as being where player two is, with the mission's own functions. In a door the free spot behind the other one is on the other side of the lines: so our script follows the straight way between the two with a point and asks what it touches. The same for player two when he is put beside player one | OBSERVED (run 2026-12-26-11-20-33): player one jumped from the street into the shops and counted as inside, and out again and counted as outside. The doors: STAND-IN |
| 15 | Who lies shot down dies at once when a moving vehicle touches him, and one dead is the end for both. Our own tanks drive where the two fight: on the beach, in the alley, down the last street up to player one (READ in the scripts) | vehicles of our own side get the game's mark for "crushes nobody", twice a second. Who stands in their way goes down and can be revived. The enemy's tanks are as deadly as before | STAND-IN |

## Player two has the big gun

From the moment player one has the minigun until the ramp breaks, the tank's big gun is player two's. It turns to where he looks, his fire key sends a shell there, his aim key zooms in. A cross in the middle of his screen is green when the shell will go off, dim while it loads or turns, red when it may not. One line tells him the key, until he has fired three shells. His own guns are away for that time, and player one's minigun and hands are hidden from him, because both share one seat. `level.cw3_big_gun = 0;` at the top of the script switches all of it off; then he has his own gun there, as before.

- **Until he presses fire, and when he has not for 10 seconds, the mission's own gunner aims and fires as without us.** All that gunner does hangs on a switch of the tank, `script_turret`. The mission starts him anew in many places (mounting, after the rockets, the car park), and none of them touches the switch once it is set (DERIVED). One shot he already had in mind can still come: our script swallows it.
- **As fast as the mission's gunner**: a shell every 4.5 to 5.5 seconds, whoever fired the last one. The gun turns 30 degrees a second, 30 up and 15 down (OBSERVED in `hamburg.ff`). One press counts for four seconds, until the gun has turned.
- **The mission's rule for its own shells holds**: none lands within 500 units of our soldiers, none on something of our own side. The place where the barrel really points is asked, not only the one he looks at. The crew sits in the tank and counts as well, so nothing within 500 units of it can be hit. That is so for the mission's gunner too (DERIVED).
- **The shell is the mission's own**: `shoot_explode` only waits until the gun fires, and does the picture, the sound and the damage. A T90 it hits is gone (DERIVED).
- **The tank waits for him nowhere.** At 12 places a tank of ours stops until a certain T90 is gone, two of them after the rockets (OBSERVED in the map). A player two who only shoots at windows would keep it there. So when it has not moved for 25 seconds while he has the gun, and an enemy tank is there, the crew gets it for 15.
- When the rockets hit and from `prep_garage_ramp` on the mission turns the gun itself. There he has nothing, and gets his guns, his view and his own picture back.

All of it STAND-IN, except where it says something else.

Good to know about the last door. Both have to stand in 579..899, 18877..19196, 194..282, one of them presses use at 662..703, 19070..19111, 198..280; with the partner down or elsewhere the door does nothing. The man with the knife goes for the nearest player. A bullet into the vice president fails the mission for both. Two settings of the breach are not readable for scripts in co-op: the team need not be in position, and shooting the vice president still fails. DERIVED.

Left as it is: groups of friends that move up when player one passes a mark wait for him; the last black picture is on his screen only.

## Checked

- Compiles; every script and command it calls exists: `node content/build.js --check --only hamburg`, both copies. OBSERVED.
- STAND-IN: rows 1 to 7 in `content/tests/warlord-london-hamburg.js`, rows 8 to 13 and the big gun in `content/tests/play-hamburg.js` with the mission's own functions for the shells, the gunner of the tanks, the barrage and the sides. With the script of 0.5.0 every one of rows 8 to 13 fails there.
- STAND-IN: rows 14 and 15 in `play-hamburg.js` with the mission's own watch over the lines, its shells, and the game's own watch over who lies shot down. The wait of the mission for player one is copied there. For row 14 the two stand beside each other at every place in and around a door, from both sides and turned both ways, with the lines as they are in the map: 48 and 64 apart, and 56 where they run aslant (OBSERVED in `hamburg.ff`).
- STAND-IN: 33 single parts of the big gun taken out of a copy of the script, one after the other: each time a check of `play-hamburg.js` fails. The gunner there is the mission's (`maps/hamburg_tank_ai`); how the gun turns, what a trace hits and who sees what are our own copies of the engine.
- `play-hamburg.js` wakes the threads of a script in the game's order: of all that wake in one step the newest first (OBSERVED in the exe and in the logs of two runs). The stand-in for the other tests takes the oldest first. That matters for row 9: a script that waits for the gun of the T90 as the mission does is woken after its shell has hit. So its shells do their damage from our script, with the mission's functions.

## Only a run can show

- rows 8 to 13: `local/turns/hamburg-two.gsc` brings both to these places and says for each whether it was as it should be. Tried offline only
- the big gun: does player two see past the hatch, does the minigun vanish from his picture alone, does the barrel come to rest where he looks, does the aim key zoom while his guns are away. If the cross never turns green, the barrel points elsewhere than `has_turned()` thinks
- the big gun: player one's minigun hangs on the turret. It turns with it when the mission's gunner aims, and so it does now when player two looks around. Is that too much for player one?
- row 14: does a point that a script moves touch these lines as it does in the stand-in? The mission's own scripts count on it for other zones (READ). If it never does, player one still counts as being where player two is
- row 15: can the partner reach somebody a tank of ours has rolled over, or stands on? The tank in the last street stops when it is level with player one, so if he lies in its lane it may stop over him
- a checkpoint loaded while player two has the gun. All we keep are variables of the script, so it should go on as it was (DERIVED)
- both on the tank: how does that part feel without danger. Once revive on a seat is tested, `on_the_gun()` can go
- the blackout and the fall with a shared camera: no jump to the outside in between
- player two's use key while he is tied: does it arrive
- the last door with two: places, hands, the man with the knife, and what comes after it
- the long way on foot after the crash: whether the team waits for player two anywhere
