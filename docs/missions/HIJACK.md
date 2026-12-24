# Turbulence (hijack): two players

**Verdict: works with our script.** The mission is a chain of tricks on player one's view and feet: a leaning plane, falls, zero gravity, a crash. Player two now goes through all of them. Seen in the game up to the crash and at the end, not between (below). OBSERVED means seen in a run or read in the game's own files, STAND-IN means played offline with our real scripts (`content/tests/play-hijack.js`, `content/tests/intro-harbor-hijack.js`), DERIVED means concluded from code, GUESS means not checked.

Script: `content/src/maps/_cw3_hijack.gsc`, in addition to `maps/_cw3`.

## Seen in the game

Run 2026-12-24-09-41-42, version 0.5.0, two test players who can't die, seven start points. No script error, both PCs equal in every step.

| Part | Seen |
|---|---|
| Opening, conference room, the door that is blown open, aisle (`airplane`, `debate`) | works. Player two was behind and was fetched into the room, both share the scene, both have their guns after it |
| Zero gravity (`airplane`, `debate`, `pre_zero_g`) | works: both on one path, 45 units apart, armed, on the floor again together |
| Lower deck, cargo room, last room, crash (`lower_level_combat`) | works up to the ten black seconds: both tied to the falling cabin and armed |
| Waking up | **not seen**, the run ended in the black |
| Way out of the wreck, airfield, fight (`crash`, `tarmac`) | **not seen**: the test players did not find the way. In the wreck both are unarmed and slow as they should be |
| Helicopter and end (`end_scene`) | works: both in the last scene, black, `sp_warlord` loads on both |

Everything in the list of changes from number 15 on came after this run and is STAND-IN only. So are numbers 10 and 14 as they are now: in this run player two still shared the last scene.

## How it goes

Two guards on the plane of the Russian president. A slow, unarmed walk to the conference room, then the hijackers blow the door open. A fight along the aisle, the plane falls and everybody floats and shoots, then the lower deck, the cargo room with the president's daughter, and the last room. The plane breaks up around the players. Black, a guard helps player one up, a slow walk out of the wreck, a fight on the airfield, and the door of a helicopter with the wrong man inside. The game goes on with `sp_warlord`.

| Start point | Where player one starts, direction |
|---|---|
| `airplane` (used when none is given) | -29765 12706 7282, 42 |
| `debate` | -28772 12692 7294, 38 |
| `pre_zero_g` | -27838 12760 7294, 0 |
| `lower_level_combat` | -27432 12748 7304, 0 |
| `crash` | -28855 12772 7127, 180 |
| `tarmac` | 9207 3816 141, 81 |
| `tarmac_2` | 8296 3284 93, 136 |
| `post_tarmac` | 8875 5180 93, 76 |
| `end_scene` | 11611 6980 61, 271 |

They move player one only; `_cw3` puts player two beside him. OBSERVED.

## What the players get

| | Name | Where |
|---|---|---|
| Player one: body, head | `body_fso_vest_a`, `head_fso_a` | `hijack.ff`, OBSERVED |
| Player two: body, head | `body_fso_vest_c`, `head_fso_c` | `hijack.ff`, OBSERVED |
| Hands | `viewhands_fso` | OBSERVED |
| Gun | `fnfiveseven`, also the pistol while down | OBSERVED, loaded here |

Everything else is picked up from the enemies.

## What is in the way, in order

| # | Problem | Our answer | |
|---|---|---|---|
| 1 | At the start only player one is slow and unarmed | player two too, until the commander draws his gun | OBSERVED |
| 2 | **The conference room:** the first one inside closes the door | the other one is put next to him, in both directions | OBSERVED for player two behind; player one behind: STAND-IN |
| 3 | Only player one's view leans with the plane | player two leans with the plane, with the zero gravity path, with the cabin in the crash, and sways in the wreck | STAND-IN |
| 4 | The lurches throw player one across the floor | player two falls the same way from where he stands | STAND-IN |
| 5 | The door that is blown open: a scene with hands only the mission knows | found by name, shared. Who is down gets up | OBSERVED; getting up: STAND-IN |
| 6 | **Zero gravity: player one flies along a fixed path** | player two flies the same path, up to 45 units before or behind player one along the cabin, on the side with more room; both look around and shoot freely, and their bullets fly through each other (also in the falling cabin of the crash). At the very same place each shot the other one in the back (OBSERVED by two people, 2026-12-24, version 0.5.2). Bullets can't bring anybody down | the flight: OBSERVED; the distance and the bullets: STAND-IN |
| 7 | After that the mission switches off player one's protection that revive needs | it is switched on again five times a second | STAND-IN |
| 8 | **The last room:** the first one inside closes the door | the one behind is put next to him | OBSERVED for player two behind; player one behind: STAND-IN |
| 9 | **The crash ties player one to the falling cabin** | player two is tied to the same place, can look and shoot. Nobody could revive here, so bullets can't bring anybody down | OBSERVED; the bullets: STAND-IN |
| 10 | Ten black seconds, then 18 seconds in which a guard helps player one up | the same black for player two. While it is still black he is put into the wreck, 150 units from player one, and walks about there: no gun, nothing can hurt him, speed 0.4. Player one sees him. He does not see player one's loose hands. Farther than 250 units for 3 s, or 375 at once: back to his first place. When player one stands, he goes on from where he is, as in number 11 | STAND-IN |
| 10a | The zones on the way out of the wreck count for either player, the first one begins 50 units from player one | seven of them are off until player one stands, then on again. The mission does the same with the zone of the engine | STAND-IN |
| 11 | The walk out of the wreck: speed 0.2, rising in steps, unarmed for a while | the same speeds, the gun comes back at the same time | STAND-IN |
| 12 | Two zones on the airfield fail the mission as soon as player one is past them; the second player may still have to come through | they no longer count; the edges of the airfield still do | STAND-IN |
| 13 | Only player one gets slots for grenades | player two too, empty as his | STAND-IN |
| 14 | The end: opening the door of the helicopter starts a scene of 40 seconds for player one, then the mission is over | player two walks about in it, his gun down to the end, nothing can hurt him, and player one sees him. If he is more than 560 units away when it begins, he is put beside player one. Farther than 700 units for 3 s, or 1050 at once: back to where he was. He gets the same black | STAND-IN; the black: OBSERVED |
| 15 | The first two enemies before the stairs can't be hurt until player one has hit one of them | player two's hits count as well | STAND-IN |
| 16 | The two rooms: who was put beside the first one could stand in the doorway, inside the closing door | then he is put into the same spot as the first one. The zone of the conference room begins in the doorway: when the first one is still in it himself, the other one is put one step further in | STAND-IN |
| 17 | In the fight player two can be more than 3000 units ahead; `_cw3` then fetched him back to the wreck | he stays. When he is the one behind he is fetched. Use and melee (jump to the partner) works as everywhere | STAND-IN |
| 18 | The engine that blows up on the airfield throws and stuns only player one | player two is thrown as in number 4, and stunned too | STAND-IN |
| 19 | Started after zero gravity, somebody walks back up the stairs: player two stood still for good (OBSERVED, 156 seconds) | our part of zero gravity does not wait there any more | STAND-IN |

Why both scenes are safe for a player who walks about:

- The mission waits only for the animation of player one's hands, in both (DERIVED). No checkpoint is made in them (DERIVED).
- The end: player one ends up at about 10617 5084 (OBSERVED). The nearest zone that fails the mission is 1900 units from there, the nearest one that brings enemies 1400 (OBSERVED in the level file). Player two can't get to either. The guards at the helicopter don't shoot, all others are in the scene (DERIVED).
- The wreck: player one lies at 9200 3805, 180 units from the mark of the scene, and 38 units below the floor (OBSERVED in the animation). So the usual place beside him would be under the floor, and player two gets a fixed one: 9240 3950. Player two has stood there in a run (OBSERVED). The guard walks by time, player two can't stop him (DERIVED).

Known and left as it is:

- In two of the lurches (conference room, aisle) the mission turns player one's view with a helper that only it knows. Player two leans less there.
- Player one can move a little inside the falling cabin; player two goes with him. If player one falls out, both start again.
- In zero gravity player one's guns are swapped for special ones; player two keeps his. GUESS: only the look differs.
- In zero gravity only player one's picture is blurred. In the last scene player two sees no blood on his screen and gets the black a moment later (OBSERVED). Its slow motion is for both (DERIVED).
- The engine that blows up leaves player one with 1 health for a moment, player two is not hurt.
- The mission has a second explosion for the tail that would stun player one (`tail_final_explosion`), but nothing starts it (OBSERVED in the compiled script). So player two is not stunned there either.
- In the fight player one is not fetched when he is the one behind: he can jump with use and melee.
- As alone: 300 seconds for the fight on the airfield, and the president and his daughter must not be shot.

## Only a run can show

- waking up, the way out of the wreck and the fight: does player two get stuck in a seat, the wall or the wreck, and do the slow motions there keep both PCs equal
- whether the leaning and the falls feel right for player two on his own PC. The pictures can't tell
- flying objects that both PCs move by themselves: does one of them ever block a player on one PC only
- the two scenes in which player two walks about (10 and 14): does player one see him, does the guard walk through him or push him, does his gun stay down in the slow motion
- numbers 15 to 19 above, and everything with somebody down: the test players could not die

Best next test: `crash`, then `tarmac`, then `post_tarmac` to the helicopter, then `debate`.
