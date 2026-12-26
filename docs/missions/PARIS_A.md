# Bag and Drag (sp_paris_a): two players

**Verdict: works with our script.** Seen with two test players on 24 December (run 2026-12-24-21-08-06), 1.5 to 2 minutes each from the roofs and from the restaurant: masks, gas, fights, no difference between the two games. A fall from the roofs into the street kills (the test players could not die there, that gave 2042 script errors in the log). Not seen: two people. The words OBSERVED, DERIVED and STAND-IN are explained in PAYBACK.md.

Script: `content/src/maps/_cw3_paris_a.gsc`, in addition to `maps/_cw3`.

## How it goes

A small helicopter drops the team on the roofs of Paris. Across the roofs and a narrow ledge, down through a stairwell and a book shop, through a restaurant to an open square. There smoke markers call an AC-130 onto the armor. A second yard, then down a manhole: end, and the game goes on with `sp_paris_b`.

| Start point | Where |
|---|---|
| `default` = `rooftops` | the helicopter |
| `stairwell` | 6440 1264 1384 |
| `restaurant_approach` | 4464 1096 920 |
| `ac_moment` | 3264 -2336 904 |
| `sewer_entrance` | 1128 32 712 |

One player start (8919 2295 1570): `_cw3` puts player two beside player one. No door or wall closes behind the players. OBSERVED.

## What player two gets

| | Name | Where |
|---|---|---|
| Body, head of player one | `body_delta_elite_shotgun_a`, `head_hero_grinch_gasmask_delta` | `paris_a.ff`, OBSERVED |
| Body, head of player two | `body_hero_sandman_delta`, `head_hero_sandman_gasmask` | `paris_a.ff`, OBSERVED |
| Hands (hands in scenes) | `viewhands_delta` (`viewhands_player_delta`) | `sp_paris_a.ff`, OBSERVED |
| Guns | `scar_h_acog`, `usp_no_knife`, frag and stun grenades | copied from player one |
| Pistol while down | `fnfiveseven`, the usual one | `paris_a.ff`, OBSERVED |
| Smoke markers | `air_support_strobe` | `paris_a.ff`, OBSERVED |

## What is in the way, in order

| # | Problem | Our answer | |
|---|---|---|---|
| 1 | **The two games can drift apart** when player one leaves the helicopter: the script asks for his mouse speed (`viewSensitivity`) and waits accordingly. His PC knows it, the other one gets 0 and takes 1 | the DLL gives both PCs the same answer, see below | DERIVED |
| 2 | Player two would hold a gun in the helicopter, player one does not | no gun until 1.5 s after landing, the same walking speed on the roofs | STAND-IN |
| 3 | The Russians on the roofs ignore everybody until player one shoots | player two's hits count too | STAND-IN |
| 4 | The ledge guides only player one | player two rides along and stands beside him at the end. If he walks it alone and falls he dies and both restart | - |
| 5 | Only player one gets the smoke markers | player two gets his own, with his own waiting time, and loses them after the second yard as player one does | STAND-IN |
| 6 | The gas mask's edge is on player one's screen only | drawn for player two as well (the sound of the breath stays player one's) | STAND-IN: no script error |
| 7 | Scenes with their own hands (ledge, manhole) are not announced to `_cw3` | found by name, player two shares the camera | STAND-IN |
| 8 | Player one's death shield is switched off after scenes, revive needs it | switched on again 5 times a second | STAND-IN |
| 9 | The manhole takes player one from anywhere. If player two lies on the ground then, nobody can revive him, and he may bleed to death in the last scene | he gets up and comes along | STAND-IN, `content/tests/play-paris_a.js` |
| 10 | The mission ends the guide of the ledge as soon as somebody gets to the stairs behind the roofs. With player one just on the ledge (the first 0.6 seconds, later player two is fetched) nothing let him go any more: tied for good, without a gun, and then player two with him. The jump key refuses both (READ in the scripts) | he is let go in the same step and put beside player two at the stairs | OBSERVED (run 2026-12-26-11-43-59): tied to the guide, let go at the mission's word (the test said it), beside player two with his gun, and he could walk. STAND-IN, `content/tests/play-paris_a.js` with the mission's own guide |

Good to know with row 10: as soon as anybody has jumped over the gap behind the ledge, the mission switches off the zone in the street that kills who falls (READ). Who falls after that may lie shot down in the street, where nobody can reach him; then both restart when he has bled to death. If he can still stand there, the jump key takes him up again.

Good to know, unchanged: anyone can open the manhole, player one is pulled in. The mission stores player one's guns for the next part; there player two copies him in the first 10 seconds. The BTR and a few enemies who vanish "unseen" look at player one only. On the roofs Sandman moves the debris away only when player one looks at him; until then player two waits at it too.

## The same answer on both PCs

`getlocalplayerprofiledata` (154950) reads the real profile for the player at this PC and a stand-in (6FD080) for the other one. The stand-in is filled when the joiner is accepted (263D90, 264160 through 89120), but only with a few fields. `viewSensitivity` (offset 4) is not among them and stays 0. OBSERVED in the code. The script takes 1 instead of 0, so alone the PCs would agree only if the host's own value is 1. Now `src/saves.c` answers this question from the stand-in on both PCs, for every player, in a co-op campaign mission. It concerns this mission once and `sp_paris_b` four times. Not seen in the game.

## Only a run can show

- the bodies with the gas masks, and the masks' edge on the second screen
- the flight and stepping out: does player two stand safely on the roof
- the ledge with two
- two sets of smoke markers: how the AC-130 behaves with two calls at once
- the change to `sp_paris_b` with both players
- number 9: `local/turns/paris-down.gsc` plays it (start point `sewer_entrance`), rehearsed offline
