# Mind the Gap (london): two players

**Verdict: works with our script.** Seen with two test players on 24 December (run 2026-12-24-21-00-16), 2 minutes each from the start (the drone, the alley, the warehouse), from the docks and through the whole ride in the tunnel to the crash; the mission then went on into the next one by itself. No difference between the two games, no script error. Not seen: two people, and the last streets in one go. OBSERVED, STAND-IN and DERIVED are explained in WARLORD.md.

Script: `content/src/maps/_cw3_london.gsc`, in addition to `maps/_cw3`.

## How it goes

A drone looks down on the docks of London, then the picture falls onto player one. Silent through the alleys with the SAS, a warehouse that the others break open, then loud across the docks against a small helicopter. An ambush at a truck, the streets, the station. There everybody climbs onto a truck (within 15 seconds) and chases a train through the tunnels, standing in the truck's back, until the crash. The mission ends with it and the next one loads.

| Start point | Player one stands at |
|---|---|
| `start_of_level` (default) | the drone, then 81740 -2492 456 |
| `post_intro` | 81782 -2474 456 |
| `2nd_alley` | 80826 -2734 488 |
| `warehouse_breach` | 80262 -4002 456 |
| `warehouse_hallway` | 79042 -3750 600 |
| `docks_assault` | 79598 -3598 760 |
| `docks_assault_ambush` | 76384 -3712 480 |
| `docks_assault_streets` | 77542 -1014 464 |
| `train_start` | 73781 -1246 472 |
| `train_start_ride`, `train_start_first_bend`, `train_start_civilian_fly_by`, `train_start_outside`, `train_start_ghost_station` | on the truck |

OBSERVED. `train_crash_end` and the four `west_...` names are listed too, but there is nothing behind them. One player start in the map.

## What player two gets

| | Name | Where |
|---|---|---|
| Body, head of player one | `body_sas_urban_assault`, `head_sas_a` | `london.ff`, OBSERVED |
| Body, head of player two | `body_sas_urban_smg`, `head_sas_b` | `london.ff`, OBSERVED |
| Hands (hands in scenes) | `viewhands_sas` (`viewhands_player_sas`) | `london.ff`, OBSERVED |
| Guns | `mp5_silencer_eotech`, `usp_silencer`, frag and flash grenades | copied from player one; in `london.ff`, OBSERVED |
| Pistol while down | `fnfiveseven`, the usual one | `london.ff`, OBSERVED |

## What is in the way, in order

| # | Problem | Our answer | |
|---|---|---|---|
| 1 | The drone's picture and the fall are for player one. Player two would stand in the alley with everything moving on | he looks through the same drone, falls beside him and gets the same colours after it | STAND-IN |
| 2 | "Skip the disturbing scenes?" The menu opens or not, as player one's own profile says, and in co-op the game goes on behind it | closed at once. Nothing is skipped, and the profile changes nothing in the world | STAND-IN |
| 3 | In the quiet part only player one has no grenades, and only he is overlooked in the first seconds of the assault | the same for player two | STAND-IN |
| 4 | The truck's door, climbing onto the truck, the crash: arms with names of their own, not announced to `_cw3` | found by the names `player_rig`, `player_mount_truck`, `player_rig_tunnel_crash`; player two shares the camera | STAND-IN |
| 5 | On the truck only player one gets new ammunition, is harder to hit and turns with the truck | player two too. He rides at player one's place with his own gun | STAND-IN |
| 6 | Whoever goes down in the moving truck: the game's revive script kills who lies where a vehicle drives, and both lose (DERIVED; whether the truck counts as touched only a run can show). They stand on one spot, so nobody could help either | nobody can be hurt from the moment somebody climbs on to the end of the mission, as on the tank in Hamburg. The price: the ride is no danger | STAND-IN |
| 7 | Out of the warehouse there is one way, through the windows and down a roof. Who is shot down up there or in the alley can't be reached from the docks any more | after 3 seconds he lies beside the other one, still down; the other one is not moved. Until the truck's door is opened, which brings both together | STAND-IN |
| 8 | On that roof the game ties a player to an invisible thing and lets him slide. Player one's slide counted as a ride: player two was pulled out of his fight to him, and who was down got up for free | nobody is moved and nobody gets up. Each slides by himself. `_cw3` leaves player two alone on every slope, our script sees to those who are down | STAND-IN |
| 9 | Two invisible trucks start before the real ones, from the same spot. They would kill who lies shot down beside the waiting truck, by the same rule as in 6 | that rule does not count for these two | STAND-IN |
| 10 | The zone with the colours and the fog of the tunnel lies in front of the truck. Who is pulled onto it from the station kept those of the docks. Another zone on that way (y -832..-688) gives those of the docks as long as somebody is in it | both get them as soon as both are on the truck | STAND-IN |

Left as it is:

- The truck's door (76456..76520, -3482..-3466, 488..536) and the truck (72159..72280, -461..-318, 98..153) can be used by either player; player one is pulled in and player two follows. Who is late by 15 seconds fails for both.
- On the train only player one's hits make the enemies aim badly and forget him. Without meaning since nobody can be hurt there; player two's bullets do their normal damage.
- Who stays more than 3000 units behind is put beside the other one and has not come past the colours at the top of the warehouse stairs. He has them from the street on. Cosmetic, rare.
- Enemies who notice somebody close by, and the men in the pipes, look at player one only. Harmless.
- The last black picture is on player one's screen only. Cosmetic.

## Checked

- Compiles; every script and command it calls exists: `node content/build.js --check --only london`, both copies. OBSERVED.
- STAND-IN: rows 1 to 6 in `content/tests/warlord-london-hamburg.js`, rows 6 to 10 in `content/tests/play-london.js` (64 checks, with the game's own slide, revive and truck scripts; 13 of them fail with the mission script of 0.5.0, and more with its `_cw3`). No script error.
- One way out of the warehouse: a walk test over the walls and the ground of the level file, props not in it. DERIVED.

## Only a run can show

- the drone: whether player two's thermal picture, the fall and the colours after it are right
- where he stands on the truck, whether he sees past player one, whether his view turns with it
- whether player one can look and shoot on the truck: the mission takes his keys there and no line gives them back before the crash. The same as when playing alone
- rows 6 to 10: `local/turns/london-apart.gsc` plays them at `docks_assault` and `train_start` (its head has the command). It also says whether somebody in the truck counts as touching it
- the crash with a shared camera, and the change to the next mission
