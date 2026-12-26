# Return to Sender (sp_payback): two players

**Verdict: works with our script.** The rope jump cannot be finished without it. Seen in the running game: 86 seconds of two test players on the building site below the roof, from `s2_rappel`, no script error, no difference (run 2026-12-23-21-03-08); and the roof up to the moment when they may jump, for 4 minutes, no difference (run 2026-12-23-23-01-45, [below](#the-run-in-which-the-rope-did-not-catch-player-one)). And the rope itself: player one jumped and caught it, player two took his own turn, and both stood in the street after it, no difference (run 2026-12-24-02-41-21). Nothing else has been seen. OBSERVED means read in the game's own files or seen in that run, STAND-IN means played offline with the real scripts of ours in a copy of the stand-in from `content/test.js`, DERIVED means concluded from code.

Script: `content/src/maps/_cw3_payback.gsc`. It adds to `maps/_cw3` (see BLACK-TUESDAY.md), which gives player two his hands, guns, place and revive. The rope and the slope use `maps/_cw3_turn` (docs/SCRIPTS.md, "Own turn"). Tests: `content/tests/payback-paris.js` and `content/tests/turn-payback.js`.

## How it goes

Drive to the compound in a jeep, storm it, use a remote gun on a helicopter, breach the room of Waraabe, question him with gas. Then on foot through the town, up a building site while a sandstorm comes, a jump to a rope below a helicopter, blind through the storm, carry Nikolai from his wreck, slide down a slope and leave in a jeep.

| Start point | Where |
|---|---|
| `default` | the jeep, before the gate |
| `s1_outer_compound`, `s1_main_compound` | inside the walls |
| `s1_interrogation` | the room with the gas |
| `s2_city`, `s2_postambush` | the streets |
| `s2_construction`, `s2_rappel` | the building site, its roof |
| `s2_sandstorm` | the storm |
| `s3_rescue`, `s3_escape` | Nikolai, the slope and the jeeps |

The map has one player start (-9673 -6055 -11), so player two is always placed beside player one by `_cw3`. OBSERVED.

## What player two gets

| | Name | Where |
|---|---|---|
| Body, head of player one | `body_pmc_africa_assault_a`, `head_pmc_africa_a` | `payback.ff`, OBSERVED |
| Body, head of player two | the same body, `head_pmc_africa_c` | `payback.ff`, OBSERVED |
| Hands (hands in scenes) | `viewhands_yuri` (`viewhands_player_yuri`) | `sp_payback.ff`, OBSERVED |
| Guns | `m4m203_acog_payback`, `deserteagle`, frag and flash grenades | copied from player one |
| Pistol while down | `usp`; the usual `fnfiveseven` is not loaded here | `payback.ff`, OBSERVED |

## What is in the way, in order

| # | Problem | Our answer | |
|---|---|---|---|
| 1 | Many moments switch player one's death shield off. Revive needs it: from then on his next deadly hit is a real death and restarts both | switched on again 5 times a second while revive runs | STAND-IN |
| 2 | The jeep: `_cw3` takes it for a ride and would arm player two while the camera still falls from the sky | he shares player one's camera, has his gun only while player one has his, and can't be hurt until 3 s after both are out | STAND-IN |
| 3 | Leaving the compound (between -2054 3548 and -1391 3788) fails the mission, whoever goes; the warning is for player one only | player two is put back inside just before the zone (24 December, STAND-IN) | `compound_gate` |
| 4 | Remote gun: only player one has it, and he is tied to the helicopter meanwhile. Afterwards the mission writes back settings that it could not read in co-op (field of view, blur) | player two stays where he is; the two values are put right | STAND-IN |
| 4a | A start point where player one has the remote gun at once: player two gets a copy that does nothing. And when the helicopter is hit before player one ever used the gun, the mission gives him back a gun it never noted: a script error, also when he plays alone (DERIVED). In the whole mission he has used it before | taken from player two after 11 seconds; the mission finds the gun player one holds | STAND-IN |
| 5 | The gas hurts player one, whoever stands in it | each pays for himself: 30 a second, the strong part puts him down | STAND-IN |
| 6 | The wall on the building site kills player one, whoever runs under it | kills the one under it | STAND-IN |
| 7 | The way to the roof closes for good when player one, Price and Soap are up | player two is fetched at that moment | STAND-IN |
| 8 | Below the site a player goes down where nobody can reach him | a fall there is a real death and restarts both at once | STAND-IN |
| 8a | From the helicopter's hit until the rope the mission has switched its deadly holes off (OBSERVED), so 8 does not work then. Whoever falls into the street lies there and nobody gets up again | player one lying there: restart, as when he plays alone. Player two is helped up and put back on the roof | STAND-IN |
| 9 | **The rope jump can't succeed.** The test whether player one looks at the rope uses the field of view, which scripts read as nothing in co-op. Only stepping slowly off the edge would still work | our own test with angles, for player one. It also saves his sprint speed, which would have been set to 0 | STAND-IN |
| 10 | Whoever falls beside the rope before player one's jump fails the mission | player two is put back on the roof, already some seconds before that zone counts: whoever is falling through it when it begins to count fails the mission too. The third time within 10 seconds he is put into the middle of the roof and his keys do nothing for 3 seconds. After the jump he goes down himself, see below | STAND-IN |
| 10a | Whoever stands on the edge of the roof while player one looks at the rope starts player one's scene, from wherever he is | that trigger is switched off, the question is asked for player one alone, and only while he is on his feet | STAND-IN |
| 11 | Carrying Nikolai makes only player one tougher, and the game takes it away again as soon as anybody gets up | player two gets the same values, and both get them again after that (`keeps_running`) | STAND-IN |
| 12 | After the slide: whoever leaves the way gets player one shot | only player one's own steps count, also while player two still slides; player two is brought back | STAND-IN |
| 12a | Whoever touches the edge of the slope starts player one's slide, wherever player one is | the edge counts only while player one is within 300 units and on his feet: else he would slide down lying there, bleeding | STAND-IN |
| 12b | Between the slide and the jeep there is no time to help anybody up, and a player left behind bleeds out | player two can't be hurt from his slide on | STAND-IN |
| 13 | Scenes with their own hands (rope, Nikolai, slide, jeep) are not announced to `_cw3` | found by their names. Nikolai and the jeep: player two shares the camera; on the last jeep he can shoot again. Rope and slide: only if his own turn is not possible | STAND-IN |

Good to know, unchanged: any player can start the breach and pick up Nikolai (player one then carries him). The breach waits while either one reloads or throws. The time limits of the storm and of the jeeps fail both. Black pictures, fog and the hidden display during the remote gun are on both screens. Whoever touches the last jeep first puts player one into it (DERIVED). At the far end of the roof, where the helicopter comes in, is a zone that doubles the distance at which it kills player one, and it counts for anybody: with player two there player one has half a second to a second less for his jump (DERIVED).

## Mended on 24 December, tested offline only

None of this was seen in the running game. `content/tests/play-payback.js` plays it with the mission's own functions (STAND-IN); each check failed with the mend taken out.

| What went wrong with two | Now |
|---|---|
| Player two runs up to the second floor while player one is at the remote gun: the helicopter is deleted under him and he never gets his guns back | `remote_gun_ends`: he is back on his feet before that |
| The fight at the wreck is won while one is still in the storm, in the alley in the west or past the wreck: coming back he crosses a line that then loses Nikolai | `late_to_the_wreck`: the lines count when both have been on the right side. The north east end of the alley and the room with the window in the west are behind the lines too (walkable places read from the level file, OBSERVED) |
| Nikolai is picked up while player two comes running from the square: the lines in the north count from that moment, 0.6 seconds before the scene takes him in. The mission fails at once, or at his next wrong step | `late_to_the_pickup`: they count after the scene, and what they have noted until then is forgotten |
| Player two goes past the lines at the wreck or behind the squad after the pickup: the mission fails | `not_that_way`: at Price's question he is put beside player one. When player one stands within 111 units of a line himself, or is in the air, to a fixed place in the wreck: beside him could be on the line. There too when beside player one is in the question again: he was put back ten times a second and could not walk away. The same (without the last) at the gate of the compound |
| Somebody is on the ground at the pickup, in the street with Nikolai or at the jeep: no time to help, player one is shot | `keeps_running`, `last_jeep`: he gets up by himself, later than the pickup after one second. What the game gives back then is taken again: no gun while player one carries Nikolai, and nobody can hurt him in the scene at the pickup, on the slope (`safe_on_the_slope`) and on the jeep, as the mission has it |
| Player two runs ahead in the street with Nikolai (mended on 25 December). Whoever is in one of seven zones there before Price or Soap makes him leave out a scene: both are gone 1.5 to 2.5 seconds earlier (READ, the seconds are a sum from the animations), and player one, slow with Nikolai, is shot when both are more than 1000 units away | `counts_for_player_one`: only player one counts for these zones, for him it is as it was. The chasing truck still comes for whoever is ahead |

Open: the clock in the streets runs on while one helps the other up. Player two on the ground during the last helicopter ride can bleed out (60 to 120 seconds; the length of the ride was not measured).

The test for a run: `local/turns/payback-two.gsc` (rehearsed offline, not played yet). The remote gun can only be tried from `s1_outer_compound`: from `s1_main_compound` on the mission does not hand it out any more (OBSERVED in the scripts).

## The rope and the slope: player two does it himself

Built on 2026-12-23, played only offline (STAND-IN). Lengths, places and marks were read from the animations in `sp_payback.ff` (OBSERVED).

| | Rope | Slope |
|---|---|---|
| Player one | 3.87 s, 475 units down | 5.83 s, 408 units down: two seconds of running, then the slide |
| Player two begins | when he jumps at the rope as player one did, steps off the roof, or presses use there (the line on his screen says so). From 1 s behind player one on. Does he do nothing, he goes 10 s after player one has landed | by himself, 1 s after player one. No choice: 15 s after the slide the mission kills player one if he is not in the jeep |
| What he sees | hands of his own and a rope of his own that moves with him; player one's body ahead of him | his legs from the second second on, no arms: the mission never shows player one's either |
| What player one sees | a soldier with player two's body and head who slides down as Price does (`const_rappel_price`, from its first second on), on a rope that moves with him | the same soldier in the way of the first man of the other squad (`rescue_echo_1_slide`), with dust |
| Where he ends | in the street where player one landed, or beside him | on the ground before the jeeps, about 1.4 s after player one |
| Time to spare | the gate opens 18.7 s after player one's jump, player two is down after 18.2 s at the latest (measured offline) | player one needs about 1.6 s from the slide to the jeep (DERIVED: 285 units a second), the ride begins 1.5 s after that |

- Before his turn he is free, has his gun and can't be hurt. If he is down he gets up. If he is not on that roof any more he is put on the rope 1 s after player one, because there is no way up. The whole roof counts, also its far corner.
- He jumps too early or together with player one: back on the roof, the next jump counts.
- Player one is shot down in the street: player two is beside him at once and can help.
- Player one is in the jeep before player two has come down: he finishes the slide and then shares the jeep's scene. When the ride begins (1.5 s later, the length of `end_mount_player`, OBSERVED) he sits there in any case, without the scene's arms in front of him.
- The mission fails meanwhile: he hangs there until the screen is black. The start points `s2_rappel` and `s3_escape` play the scenes again; later ones are not touched.
- Player one's course is the same with and without all this: compared step by step offline with the mission's own scripts, 22 s from the rope on and 12 s from the slope on, with player two idle, quick, far away and down (STAND-IN).
- At the end player one sees the soldier change into player two, who stands about 100 units beside him after the rope and 60 after the slope. DERIVED from the last places of the animations.

## The run in which the rope did not catch player one

2026-12-23-23-01-45, start point `s2_rappel`, with `--god`. The test script threw player one at the rope five times and it never caught him. **The test script did that, not the mission and not our script.**

What has to be true at the rope, for player one (OBSERVED in the scripts):

| | The mission, alone | Ours, in co-op |
|---|---|---|
| Jump | in the zone in front of the rope (154 by 64 units, 934 to 1038 high), in the air, standing, 115 units a second or more, the rope or one of six points around it near the middle of his screen (needs the field of view, which it can't read in co-op) | the same zone and speed; the rope within 31 degrees of where he looks |
| Step off | his body touches a narrow zone just outside the edge, and he looks within 60 degrees of the rope | the same, asked for him alone |
| From when | Price's word, 1.5 s after he runs to the rope himself | the same |
| Until when | the falling helicopter comes to the edge and kills him if he is within 150 to 450 units of it. It falls half as fast while he looks away from it. In this run he did: 12.7 s after Price's word. If he looks at it all the time: about 4.5 s (DERIVED from its animation; the same sum gives 12.5 s for this run) | the same |

- What went wrong: a strip 5 units high and 8 wide runs along the edge of the roof (read from the level file). The test script put him 1 unit before it and gave him 221 units a second. The strip took nearly all of that before he was above it: 73 were left, all of it along the edge. Then he hit player two, whom `_cw3` had put 48 units beside him because the test script had moved him 312 units at once. He came down on the strip, 3 units before the place where stepping off counts.
- How sure: a body of 15 units around, thrown like that against the strip and player two, gives all 16 recorded points of the five jumps, to 1 unit in the air and 2.3 on the ground. DERIVED.
- A player who runs and jumps is above the strip in time: 63 ways to run at it (slow, normal, sprint; a jump anywhere or none) all get the rope, also from a standstill right before it (STAND-IN, `content/tests/turn-payback.js`, "the edge of the roof"). That the real game does the same still has to be seen.
- `_meth_82d6( undefined )` is `switchtoweapon` in the mission's own script: 4a above. It harmed nothing: his guns are taken down at that moment anyway and come back in the street.
- `_meth_804e()`, 17 times, is `level.player kill()`: the helicopter, 12.7 s after Price's word. With `--god` the game refuses to kill him (DERIVED). Without it the mission would have ended there, as when he plays alone. The mission kills Soap in the same moment, so nothing could have gone on in that run (DERIVED).
- The game stood still 17 times, 26 s in all, but not at the rope: the first time 88 seconds after Price's word, when nobody had moved for 75 seconds and the helicopter was long gone. Each time the host's copy was busy, and the joiner waited for it or stood still at the same moment. If the mission did it, both would stand still in the same steps each time; they did in ten of 17. Other work was going on on this PC in that minute (files of a build and of launcher tests carry its times). DERIVED: two copies and other work on one PC. On two PCs one that hangs still stops both.

## Settings

None have to be set by the players. In co-op a script can't read most settings: it gets an empty text or 0. OBSERVED in the code, and the reason for 4 and 9.

## Only a run can show

- the bodies: arms, lean, whether the head sits right
- the jeep at the start: does player two see the drive, and does he climb out with player one
- a save the mission makes at the start of the drive by itself, past our "no checkpoints"
- the rope jump: whether 115 units a second and the angle feel right
- player two on the rope: does his jump go over into the animation without a jerk, does his own rope hang where the mission's one does, does each player see one rope only
- the soldier that player one sees: his hands on the rope, the change into player two in the street
- does player two find the rope in the storm; is the line on his screen in the way
- the slope: legs without arms for player two, the dust, whether the soldier slides on the ground and not in it
- the checkpoint at the foot of the slope: the mission wants it when player one has come down, and player two still slides. It is made up for when both are on their feet, or in the jeep (STAND-IN, with the mission's own script); whether there is a quiet moment for it before the ride
- a fall off the roof before player one's jump: is player two up again at once, with his gun; does the mission end when player one lies in the street
- how far a player's body reaches when he touches the zone beside the rope (we count 16 units, DERIVED)
- shooting from the same seat: player two's bullets may hit player one
- player two waiting alone during the remote gun
- the last jeep when player two comes into it from the slope; the change to the next mission

Offline, `content/tests/turn-payback.js` plays the rope and the slope twice: with a short copy of the mission's course, and with the mission's own scripts and the map's triggers. There player two also jumps, falls, stands on edges and gets shot at any moment (60 times each by chance, always the same 120 games), the mission ends in the middle, and every start point has its turn. Vehicles, soldiers and the ground are simple stand-ins.

`s2_rappel` begins on the floor below the roof (-288 -1086 820). The way up ends at -713 -770. When player one, Price and Soap are on the roof the helicopter comes and is hit, Price goes to the rope, and 1.5 to 4 seconds later player one may jump (OBSERVED in the mission's script). In the first run of 2026-12-23 the test players stayed below for 1.2 minutes, so nothing of this happened. In the second a test script put them up there. The mission has no objective there that leads them.

To play: `s2_rappel` (up to the roof, jump, let player two jump), the same with player two doing nothing, `s3_escape` (Nikolai, the street, the slope, the jeep), then `s2_construction` in one go.
