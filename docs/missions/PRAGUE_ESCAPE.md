# Blood Brothers (prague_escape): two players

**State on 24 December 2026: every known obstacle has an answer that was tested offline, part by part. Nothing of this mission has been seen in the running game yet.** The run planned for that day was stopped before this mission began. The new idea is that player two escorts player one while he carries Soap. OBSERVED means read in the game's own files, STAND-IN means played offline with our real scripts in a small copy of the game, DERIVED means concluded from the code, GUESS is a guess.

Script: `content/src/maps/_cw3_prague_escape.gsc`. It adds to `maps/_cw3` (see BLACK-TUESDAY.md), which gives player two his hands, guns, place and revive.

## How it goes

Yuri and Soap cover Price from a bell tower with one rifle on a stand. It is a trap: the tower explodes, both fall. Yuri carries Soap through the streets, puts him down behind a dumpster, fights through a shop, past a statue and a bank to a square and holds it. The resistance carries Soap into a bar, where he dies. Price beats Yuri down the cellar stairs. Then Yuri's memories: the sniper in the car, the walk before the explosion in the desert, the airport, where he crawls and limps after Makarov. Price lets him live. Fade, next mission.

| Start point | Where |
|---|---|
| `default` = `sniper` | the tower, 15196 12420 1214 |
| `scaffold`, `soap_carry` | the fall; 15504 11842 -52 |
| `dumpster`, `store`, `statue`, `bank` | 20270 14921 -34; 21344 14980 -34; 22310 14484 -12; 23242 14836 -68 |
| `defend`, `resistance_carry` | the square, 23146 17317 -60 |
| `medic`, `to_cellar` | the bar, 25952 19600 -8; 26568 19408 -8 |
| `flashback_sniper`, `flashback_nuke`, `flashback_airport` | the memories |
| `outro` | the cellar |

One player start: 15180 12398 1210. OBSERVED.

## What player two gets

| | Name | Where |
|---|---|---|
| Body, head of player one | `body_price_europe_assault_cc`, `head_prague_civ_hero_male_a` | level file, OBSERVED |
| Body, head of player two | `body_tf141_assault_a`, `head_prague_civ_hero_male_c` | level file, OBSERVED |
| Hands (hands in scenes) | `viewhands_yuri_europe`, at the airport `viewhands_yuri_airport` (`viewhands_player_...`) | OBSERVED |
| Gun in the tower | `rsass_hybrid_silenced` | OBSERVED |
| Guns in the streets | `m4m203_reflex`, `deserteagle`, frag and flash grenades | copied from player one; as escort without flash grenades |
| Gun at the airport | `p99_airport_flashback` | copied from player one |
| Pistol while down | `p99` (the usual one is not loaded) | OBSERVED |

## What is in the way, in order

| # | Problem | Our answer | |
|---|---|---|---|
| 1 | One rifle in the tower, bound to player one | player two gets a rifle in his hands and keeps player one's place, looks and shoots from there and can't be hurt. He can fire after player one's first shot, because the mission waits for that shot. Beside player one he would stand behind a wall and at the edge of a shaft 400 deep (DERIVED from the level file) | STAND-IN |
| 2 | Many scenes, most with new hands that `maps/_cw3` does not know | found by the model and because player one hangs on them; player two sees them through the same eyes | STAND-IN |
| 3 | **While player one carries Soap he hangs on hands the whole way**, for minutes. Player two would see all that as a scene without a gun | he walks free beside him with a rifle. If he is more than 700 units away for 3 s he is put back beside player one | STAND-IN |
| 3a | **At Soap's cough the mission takes the guns of both players** (`enableplayerweapons`, soap_carry 669) and gives them back only when Soap lies behind the dumpster (881). Player two would be an escort without a gun for the rest of the way | he gets his back at once. Player one stays without one while he carries Soap, also after somebody has helped him up | STAND-IN |
| 3b | In the tower and beside Soap `maps/_cw3` leaves player two alone, so nobody mended it when his PC undid the switch to his new gun | the mission's script looks after it there | STAND-IN |
| 4 | Zones beside that way shoot at player one, whoever enters them, also the one behind the smoke | they answer to player one only | STAND-IN |
| 4a | **Player two ahead starts player one's cough scene and the hole in the wall, and at the end of the way the house shuts in front of player one**, who then stands outside for good | these three places are off until player one is there himself | STAND-IN |
| 4b | The hands player one hangs on would float beside his body for player two | hidden from player two while he is the escort, also the other pair the mission takes for the cough | STAND-IN |
| 5 | Player one can't revive anybody while he carries Soap | player two gets up by himself after 5 s | STAND-IN |
| 5a | **Player one lies on the ground while Soap is taken to the bar**: the mission fails when he is far from Soap for about 17 s, or not in the bar 20 s after Soap is on the table | the first clock stands still while he is down. From the moment Soap is taken away he gets up by himself after 5 s. No checkpoint is made while one of the clocks runs out; once the mission has stopped a clock, checkpoints are made again | STAND-IN |
| 6 | After Soap's cough the mission takes away player one's protection from sudden death, on which our revive hangs | given back twice a second | STAND-IN |
| 7 | From Soap's death on the scenes hurt player one with more than he has. With revive on he would lie down in the middle of the story | revive is off from there, both are protected from death | STAND-IN |
| 7a | **Soap dies, and Price hits player one behind the door**: player two hung on player one's hands, with an arm in front of his face (OBSERVED by the owner as player two, 2026-12-24) | he walks about in the bar in both scenes, his gun down, and player one sees him. Farther than 700 units for 3 s: back to where he was. After it he is with player one in the memory | STAND-IN |
| 7b | **Makarov shoots player one in the airport garage**, 41 s: player two hung on player one's hands | he walks about beside him, without a gun and safe, and player one sees him. It begins when player one really is in the garage: the mission sets its flag first and brings him there from the desert after it. It ends with the mission's own flag (`FLAG_betray_me_scene_finished`), because in that very step player one hangs on the next hands; half a second later player two has his seat in the crawl to the lift. Farther than 700 units for 3 s: back to where he began | STAND-IN |
| 7c | **Player one lies under the scaffold**, Soap is hurt, Price comes, 22 s: the same | the same, but he has to stay within 250 units (1 s): a tank drives past 650 units away. Whoever is down is helped up first. Player one does not stand up after this scene: he hangs on the same hands until Soap is on his shoulder. So it ends there, player two stays where he is and gets his guns as the escort | STAND-IN |
| 7d | **Price holds the pistol to player one's head**, the last scene, 14 s, in the cellar (26353 18699 -227), not in the bar | the same, within 400 units (1 s), until the mission ends. His gun stays down, also when player one has the airport pistol | STAND-IN |
| 8 | In the memories player one has no gun, then a pistol | the same for player two | STAND-IN |
| 8a | The black screens in the airport are on player one's screen only | the same for player two while he is in the scene | STAND-IN |
| 9 | Where the enemies overlook player one, they still see player two | he is overlooked together with player one | STAND-IN |

Good to know, unchanged:

- Soap has to be picked up within about 8 seconds. Player one carries him, and only his pace counts for the time limits. The use key of player two at Soap starts it as well, since he walks about there (DERIVED: the mission asks for any player). That does no harm, so it stays.
- Between the bank and the square lies a zone (21581 17133 to 24735 18524) that fails the mission as long as the bank is not cleared, whoever runs ahead.
- The danger zone at the bar's door kills only player one.
- The haze over the memories is on player one's screen only.
- The hint how to crawl names the keys of the own PC. It is only text.

- `soap_carry_rpg_fired` and the places that bring enemies on the way are set off by Price, not by players. The three at the scaffold (entities 3617, 3754, 3923) have the marks 2 and 8: 2 lets friends in, 8 keeps players out (OBSERVED in the exe, 168AB0 and 1200C0). So player two may walk through them, and they must not be switched off.
- The floor of the garage, of the street at the scaffold and of the cellar has no hole within reach, and the place behind player one is free in all three (DERIVED from the level file).
- The triggers above the garage begin higher than a player there can reach (DERIVED). The zones beside the way with Soap that shoot are row 4: player two may stand in them.

Offline: `content/tests/play-prague_escape.js` (rows 1, 3a, 3b, 4, 4a, 4b, 5a, 7a to 7d, 8a; its checks fail without the changes) and `content/tests/prague-gunship.js` (the rest).

## Open: only a run can show

- the tower: does player two see the hotel through his own rifle from player one's place. The rifle on its stand should not hang in his picture: the mission hides it at the start and never shows it again (DERIVED)
- the fall through one pair of eyes
- player two in the garage, under the scaffold and in the cellar: what player one's body looks like to him, as only the hands are made for these scenes and the body may stick in the floor; does he stand in player one's picture; is there something in the garage he can climb out over; does the change to the crawl show him the garage for a moment
- the escort: does he stand in the way of Soap and player one, is 700 units a good length, what does player one's body look like to him, has he his gun in his hands after the cough
- player one going down while he carries Soap: player two can help him up, but the hands may let go of him
- the pictures and the end of the carry with player two ahead; player one down when Soap is taken away
- the walks through the memories with two, in a car with one seat for the eyes
- the change to the next mission with both players
