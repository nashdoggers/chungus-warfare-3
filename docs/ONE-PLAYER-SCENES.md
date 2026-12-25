# Scenes made for one player

What player two does while the game takes player one by the hand. Scouted on 2026-12-23 from the scripts and animations of all campaign missions.

The game has 198 animations of player one's hands, fail versions and waiting loops included. 147 last 10 seconds or less, 31 last more than 15 (OBSERVED: frame count and speed in the level files). So most scenes are too short to matter. This page is about the others.

## The three answers

1. **Own turn.** Ropes, climbs, slides, jumps: player two does the same thing a few seconds later with his own hands, like the ice climb in the MW2 mod.
2. **A role.** Where a teammate has a part in the scene, player two plays that part.
3. **Watch.** Both look through player one's eyes. Only for story scenes, and as short as possible.

A scene without work of its own is a 3. It is the safety net: nobody is left behind, and the mission goes on. It is not the goal.

## What the MW2 mod does

SOURCE: its changes to the game's scripts, version 1.7.5.

- **Ice climb:** everything exists twice. Each player has his own hands, keys, slip and catch by Soap. The other one sees a body that climbs as Soap does, not the floating hands.
- **Snowmobile:** a second one for player two.
- **The last fight with Shepherd:** whoever strikes first plays the scene. The other one goes down and watches, comes to for the knife and gets up when the helicopter comes.
- **Way out of the gulag:** each player hooks himself to the rope.

## The end with Makarov (`sp_dubai`)

From the jump to the helicopter to the credits it is about three minutes. Built on 2026-12-23: **player two is Yuri from the split in the restaurant to his death**, then both see Price's last fight, and some of player two's keys count. How it goes: docs/missions/DUBAI.md. The plan was this:

| Part | Seconds | Idea for player two |
|---|---|---|
| Jump to the helicopter, fight in it | 19 and the steering | watch |
| Waking up, crawling to the gun | 39 | black at first, then watch |
| **Yuri comes in and shoots at Makarov, Makarov shoots him** | 7.5 | **he is Yuri:** walks in with the pistol, fires, is hit and falls |
| Price tackles Makarov and beats him | 20 | the picture fades over to Price's eyes, and **the keys of both count** for the punches |
| Through the glass, Makarov on the rope, the cigar | 84 | watch |

Why it can work: Yuri is a soldier with a full body and his own animation for this scene, and the mission counts key presses in script variables that our script can add to. Two test players played it to the credits on 2026-12-23 (OBSERVED).

Why not lie on the floor and watch the fight from there: from outside Price is only a pair of hands in this fight. His body exists only from the fall through the glass on. OBSERVED in the scripts.

## All missions

"Now" is what our scripts do. Seen in the game: the ropes in Down the Rabbit Hole and Scorched Earth, player two's climb in Stronghold, his key in Hunter Killer, the second gunner in Iron Lady, Yuri at the end of Dust to Dust, the drone in Down the Rabbit Hole, the plane in Scorched Earth. The rest only without the game (STAND-IN).

| Mission | Scene for one (seconds) | Now | Better |
|---|---|---|---|
| Prologue | the whole opening on the stretcher (65) | player one is Soap, player two sees it as Price beside him and can look round (seen in the game) | fine |
| Black Tuesday | waking up in the Humvee (46) | sits in the driver's seat and looks round, both can skip it (0.5.9, seen in the game) | fine |
| | the helicopter's gun at the end | sits with him, own gun | fine |
| Hunter Killer | **diving sled (34 and the ride, minutes)** | the tunnel: watch; the ride: own sled behind him | fine |
| | climbing the submarine, down the hatch (5 each) | watch | own turn |
| | the two missile keys (10) | **turns the second key himself** | fine |
| | boat | sits behind him and shoots | fine |
| Persona Non Grata | Soap's injection (6) | watch | fine |
| | the robot | free, guards the desk | fine |
| | falling building (20), river (41) | watch | own turn for the slide, watch the river |
| Turbulence | no gravity, the crash | flies along, own gun | fine |
| | helped up (18), the end (40) | watch | fine |
| Back on the Grid | out of the water (21) | watch | fine |
| | truck gun, mortar | rides along and shoots; free | fine |
| | through the roof (3), last door (12) | watch | fine |
| Mind the Gap | drone, truck | same drone; rides along and shoots | fine |
| Davis Family Vacation | the way out of the wreck, then a home video | fights along in the station; in the video a camera of his own, from the explosion on the same picture | fine |
| Goalpost | tank gun | sits with him, own gun | fine |
| | out of the wreck (8) | watch, his key counts too | fine |
| Return to Sender | **jump to the rope (4)** | own turn; who falls is put back | fine |
| | slide down the slope (5), jeep (6) | own turn for the slide; jeep: watch | fine |
| Bag and Drag | ledge, manhole (3) | rides along; watch | own turn |
| | masks off (25), squeezing through (7) | watch | watch; own turn |
| | van | same seat, own gun, his shots count | fine |
| Iron Lady | gunship | second gunner | fine |
| | flights up and down, behind the Humvee (6) | watch, the very same picture | fine |
| Eye of the Storm | swimming (30), out of the sewer (5) | swims himself; watch | fine |
| Blood Brothers | tower with one rifle | own rifle | fine |
| | the fall (18), scaffold (17), Soap's death (25) | watch | fine |
| | carrying Soap | free, guards both | fine, that is a role already |
| | **the memories: car (19, 19), desert (37), airport (41 and a long crawl)** | watch, walks where player one walks | walk and crawl himself, watch the rest |
| Stronghold | parachute (12 and the flight) | watch | later: own parachute |
| | **between the walls (44)** | own turn | fine |
| | jump to the bridge (2) | own turn | fine |
| | truck off the cliff (18, 13) | same seat, own gun; watch | fine |
| Scorched Earth | **rope down the building (12)** | own turn | fine |
| | falling tower (16, 15) | watch | fine |
| | last door (6, 9) | same place, own pistol, his shots count | fine |
| Down the Rabbit Hole | **rope into the mine (5, 9)** | own turn, 4 s after player one | fine |
| | breach for two, through the floor | own place; falls with him, own gun | fine |
| | drone | free | fine |
| | the end | watch, then own gun | fine |
| Dust to Dust | lift jump (6) | watch | role: Yuri jumps too |
| | falling floor (29) | watch until the split | fine |
| | the end | **he is Yuri**, then watch, his keys count | see above |

## Two holes found on the way

- **Davis Family Vacation** had no script of its own: player two could walk off, and the explosion could hurt him. It has one now. The home video ran to its end with player two walking along; the station has not run with it yet, see docs/missions/INNOCENT.md.
- **Iron Lady:** the camera flights hang on invisible helpers instead of hands, so the general script took them for a ride and gave player two a free view. Now he gets the same picture.

The own turns (ropes, walls, slides) share one piece of script, `maps/_cw3_turn` (docs/SCRIPTS.md).
