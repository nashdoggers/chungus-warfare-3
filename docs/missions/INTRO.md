# Persona non Grata (sp_intro): two players

**Verdict: works with our script.** This is about the part the co-op game plays: from Yuri waking up in the hospital to the river. Only player one can steer the robot; player two fights beside it on foot. Seen in the running game by two test players on 2026-12-24 (run 04-30-44): from Yuri waking up to the fight on the way down, and from the start point `Slide` through the slide and the river to the end and on into Turbulence. No script error, no difference. **Not seen: the robot**, from its shed to the moment it is destroyed. OBSERVED means read in the game's own files, STAND-IN means played offline with our real scripts in a copy of the stand-in from `content/test.js`, DERIVED means concluded from code, GUESS means not checked.

Numbers 9 to 12 below came on 2026-12-24 after that run: the last street failed the mission when the two did not walk side by side, and player two could be shut out of the whole robot part. They are tested offline only.

Script: `content/src/maps/_cw3_intro.gsc`, in addition to `maps/_cw3`. Tests: `content/tests/intro-harbor-hijack.js`, `content/tests/play-intro.js`.

## How it goes

The map holds two missions. The first one, "Prologue" in the mission list, is the opening with Soap on the stretcher. It runs only when the setting `prologue_select` is on, and `src/launch.c` sets that on both PCs. It is one film of about 70 seconds: Soap on the stretcher, four flashbacks, and the game's opening; nobody walks or shoots in it. OBSERVED in run 2026-12-25-19-20-36, with the build that became the one after 0.6.1: start point `intro`, the six films end in the same step on both PCs, 1405 steps without a difference, 0 script errors, and Black Tuesday begins by itself.

Player one is Soap. Player two sees the five shots between the films with the eyes of Price, who is beside the stretcher in all of them (`the_prologue` in maps/_cw3_intro, the way it is done with Yuri in Dust to Dust). His picture begins on Soap's face and he can look around, 60 degrees to each side. The body on the stretcher is Soap's own model (`body_hero_soap_wounded`), but without a head, because nobody but Soap was meant to see it: it gets `head_hero_soap`, which only player two sees, and he does not see the hands that hang before player one's eyes.

Until 0.6.1 "Prologue" in our list really started Persona Non Grata from its beginning: `src/sync.c` put `prologue_select` back to its usual value at the start of the level, as it does with every setting that has to be equal on both PCs, and without it the map has no start point `intro`. It is in `left_alone` now, because the launch writes it on both PCs. What run 2026-12-24-22-43-52 showed was therefore Persona Non Grata: three and a half minutes from its beginning, the shattered room, Soap's operation and the way down into the courtyard, two rifles, no error, no difference. Everything below is about the second one, which comes after the harbor.

Yuri wakes up while the hospital is attacked. Down into the courtyard, through the streets with the wounded Soap (player one gives him an injection), to a shed. There a robot with a machine gun and grenades is steered from a desk. After that a run through rockets, a building tips over with the players in it, they slide down the floor and fall into the river. The game goes on with `hijack`.

| Start point | Where player one starts, direction |
|---|---|
| `Intro` | the prologue |
| `Intro transition` (used when none is given) | -1488 -192 552, 90 |
| `Courtyard` | on the way down |
| `Escort` | -1496 -232 552, 315 |
| `Regroup` | -1527 1184 328, 115 |
| `MAARS Shed` | -4393 3628 -260, 165 |
| `MAARS Control` | -5512 3708 -512, 180 |
| `Slide` | -5554 3782 -520, 195 |

They move player one only; `_cw3` puts player two beside him. OBSERVED.

## What the players get

| | Name | Where |
|---|---|---|
| Player one: body, head | `body_sp_russian_loyalist_d`, `head_sp_loyalist_tom_hat_body_d` | `intro.ff`, OBSERVED. The mission's own Yuri wears this pair |
| Player two: body, head | `body_pmc_africa_assault_a`, `head_pmc_africa_c` | `intro.ff`, OBSERVED. One of the loyalists |
| Hands | `viewhands_yuri` | OBSERVED |
| Guns | `ak47_reflex`, `deserteagle`, `fraggrenade`, `flash_grenade` | copied from player one |
| Pistol while down | `deserteagle` (`fnfiveseven` is not loaded) | OBSERVED |

## What is in the way, in order

| # | Problem | Our answer | |
|---|---|---|---|
| 1 | The opening ties player one to hands that only the scene knows, behind a black screen of his own | the hands are found by name; player two shares the camera and the black | STAND-IN |
| 2 | Helping Soap: either of them can press use, player one is pulled in | the same scene for both. Who is down gets up when a scene starts | STAND-IN |
| 3 | After some moments the mission switches off player one's protection that revive needs; from then on he would die at once | it is switched on again five times a second | STAND-IN |
| 4 | **The robot has one seat.** Player one is tied to its gun, far away from the desk; the general script would take player two along | player two steps back from the desk and stays free. Bullets can't bring either of them down until player one is back, because nobody could come to revive | STAND-IN |
| 5 | Player one's body would stand on the robot | hidden for that time | STAND-IN |
| 6 | The building: the first one inside starts it, player one is pulled in from wherever he is | player two is taken along | STAND-IN |
| 7 | **In the middle of the slide player one leaves the scene** and slides between pipes, about 6 seconds. A pipe stops him | player two is tied to player one for that time, then both go back into the scene | STAND-IN |
| 8 | The white end is on player one's screen only | player two gets the same white | STAND-IN |
| 9 | **The last street before the shed.** A helicopter kills player one if he is not in the street a second after it came, and also as soon as anybody walks in behind it. So the mission failed when player two ran ahead, and when he came some seconds later, again after every checkpoint | the way in no longer counts, and the helicopter opens fire only when player one is in the street too | STAND-IN, with the mission's own kill rule |
| 10 | **The shed's door shuts for good as soon as somebody sits down at the desk.** Whoever is outside has no way to the field (DERIVED from the level's walls), and nothing fetched him, because player one counts as flying | player two is put beside the desk in that moment, unless he is in the shed. Also when he pressed use himself: then he stands where player one is about to sit | STAND-IN |
| 11 | **The robot is lost:** player one is back at the desk, player two about 5000 units ahead at the helicopter, and on his way back the zone that brings the building down is live | player two is put beside the desk in the same moment. Both make the run | STAND-IN |
| 12 | The soldiers on the field drop no guns, and there are none in the shed | player two's guns are filled up when the robot starts | STAND-IN |

The robot with two, OBSERVED in the scripts: either of the two can press use, player one always gets the controls. The zones on the way react to player two as well, his kills count, and he can go ahead to the helicopter. If the robot is destroyed before that, the mission fails and starts again at its checkpoint, with player one in the robot and player two in the shed.

Checked and no problem (OBSERVED in the scripts): the other zones react to any player. During the run rockets fall around player one when the group is too slow. Each stretch counts as done as soon as either of them is there.

## Only a run can show

- numbers 9 to 12: `local/turns/intro-two.gsc`, stops `maars shed` and `maars control`
- whether player two finds enough to do while the robot shoots (GUESS: the enemies go for the robot), and whether the robot can run over him or be stopped by him
- how the field looks to him: the colours of that part count for both, and the mission hides the ammo counter on both PCs until the robot is lost (OBSERVED in the script)
- the picture while sliding: both cameras in one place
- slow motion in the opening and when the building falls: does the time stay equal on both PCs
- the change to `hijack` with both players

Best first test: `MAARS Shed` (robot), then `Slide`, then the default start.

## Two people at the robot (2026-12-24)

OBSERVED by two people with version 0.5.2, player one in the robot, player two beside it. Mended in 0.5.5, STAND-IN (`content/tests/play-intro.js`), not yet seen in the game:

| What they saw | Why | Now |
|---|---|---|
| player two had the robot's whole picture over his own gun | `maps/intro_maars` draws it for everybody | `content/patches/intro_maars.json` draws it for player one only; the boxes around enemies are hidden from player two by `does_not_see_the_targets()`, and he keeps his ammunition counter |
| no enemy looked at player two | each one is ordered to shoot at the robot | the three nearest to him, up to 1500 units away, fight him |
| the mission failed again and again | every hit on player one is taken from the robot's health, player two's bullets too | what player two does is given back |
| often no word why | the game's own screen after a failed mission is not shown to two | `maps/_cw3` writes on both screens, in every mission, whether it was friendly fire, who died, or only that the mission failed; also into the log |
