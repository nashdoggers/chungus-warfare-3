# Bag and Drag, part 2 (sp_paris_b): two players

**Verdict: works with our script.** Seen with two test players on 24 December (run 2026-12-24-21-08-06): the catacombs, and the chase with both in the van, shooting, up to the last car. It has to be stopped by shooting; the test players shoot too badly, the mission failed with its own text and began again at the checkpoint for both. No difference between the two games. Not seen: two people, and the end after the car. The words OBSERVED, DERIVED and STAND-IN are explained in PAYBACK.md.

Script: `content/src/maps/_cw3_paris_b.gsc`, in addition to `maps/_cw3`.

## How it goes

Masks off, then through the catacombs, squeezing through a collapsed passage, up to the chamber where Volk throws a flash grenade and runs. A chase on foot against the clock to a van, then a long ride: streets, a canal, a tank, a man who climbs in, and the crash with Volk's car. The van ride has one seat for the player.

| Start point | Where |
|---|---|
| `default` = `catacombs_start` | the catacombs |
| `intro_cinematic` | the scene before |
| `catacombs_skull_chamber` | 784 -2408 72 |
| `chase` | -2784 -792 864, before the van |
| `chase_canal`, `chase_ending` | already in the van |

One player start (922 370 456): `_cw3` puts player two beside player one. OBSERVED.

## What player two gets

| | Name | Where |
|---|---|---|
| Body, head of player one | `body_delta_elite_assault_bb`, `head_hero_grinch_delta` | `paris_b.ff`, OBSERVED |
| Body, head of player two | `body_hero_sandman_delta`, `head_hero_sandman_noglasses` | `paris_b.ff`, OBSERVED |
| Hands (hands in scenes) | `viewhands_delta` (`viewhands_player_delta`) | `paris_b.ff`, OBSERVED |
| Guns | what player one brings from part 1, else `scar_h_acog`, `usp_no_knife` and grenades | copied from player one |
| Pistol while down | `fnfiveseven` | `paris_b.ff`, OBSERVED |

## What is in the way, in order

| # | Problem | Our answer | |
|---|---|---|---|
| 1 | The two games can drift apart after the mask scene, the squeeze, Volk's flash and the last scene (mouse speed, see PARIS_A.md) | the DLL gives both PCs the same answer | DERIVED |
| 2 | Mask scene, squeeze, Volk's flash, way into the van: only player one takes part, with hands of their own | found by name, player two shares the camera | STAND-IN |
| 3 | The squeeze waits until player one stands at its start; player two is taken along | left as it is | - |
| 4 | In the van both sit in one seat. Nobody could be revived there, and only player one is protected | nobody goes down in the van, player two is hit as rarely as player one, and looks out at the same height | STAND-IN |
| 5 | The man who climbs in only dies from player one's shots | player two's shots count | STAND-IN |
| 6 | Volk's car must be hit before the crash, else the mission fails; only player one's shots count | player two's shots count | STAND-IN |
| 7 | The last scene starts out of the van without a pause, `_cw3` can't notice | player two joins it, without a gun like player one | STAND-IN |
| 8 | Player one's death shield is switched off at the start and the end of the ride | switched on again 5 times a second | STAND-IN |
| 9 | The clocks of 50 and 45 seconds start together with a checkpoint that waits until both are well; at the first one (30 seconds) one from before may still wait. After a revive it came with seconds left, and every try from it failed | none later than 10 seconds into the first clock and 20 into the others. One that still waits is made when the next clock starts. From the van door until 4 seconds after the climber it keeps still, or it would stop or spoil the mission's own two (number 12) | STAND-IN |
| 10 | Player one opens the van while player two lies on the ground: he stayed behind and bled to death. The same in every scene that ties player one | whoever is down when player one gets tied gets up and comes along | STAND-IN |
| 11 | After the way into the van player two stayed frozen and without a gun until the van was 100 units away | he gets his seat and his gun when the scene is over | STAND-IN |
| 12 | The checkpoints in the van seat and after the climber are asked for once. The mission heals only player one before them; with player two hurt there was none | player two is healed too, and as safe as player one: 3 seconds in the seat, 4 after the climber. Player one, helped up at the van door (number 10), stays safe on the way in as the mission wants it | STAND-IN |
| 13 | After the last scene the screen goes black for 9 seconds and only player one loses his gun. A shot of player two into Volk would fail the finished mission | player two is held as well from the moment it is black | STAND-IN; that the shot fails it: DERIVED |

Numbers 9 to 13: `content/tests/play-paris_b.js`, with the mission's own functions and the game's own checkpoint script.

Good to know, unchanged: the clocks and Volk getting away fail both. Player one walks at 70 percent in the catacombs and at 85 during the chase on foot, player two at full speed. Whoever kills Volk fails the mission. Anyone can open the van; its door can't lock player two out, he is taken along.

## Only a run can show

- **shooting from one seat**: player two's bullets start inside player one. If they hit him, he needs a seat of his own beside it; that would be the next idea
- the view from the van for player two, and its limits (his is wider than player one's)
- the slow motion and the flash: both affect player one's screen first
- the end and the change to the next mission
- the guns brought over from part 1
- numbers 10, 11 and 13: `local/turns/paris-down.gsc` plays them (start points `chase` and `chase_ending`), rehearsed offline
