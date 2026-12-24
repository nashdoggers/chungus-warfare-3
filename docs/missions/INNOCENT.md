# Davis Family Vacation (innocent): two players

**Verdict: the home video works in the game with two test players, the station has not run with today's script.** One change to the video (6a below) came after its run and is tested offline only. OBSERVED means read in the game's own files or seen in a run, STAND-IN means played offline with our real scripts in a small copy of the game, DERIVED means concluded from the code.

| Run | What happened |
|---|---|
| 2026-12-23 23:25, start `innocent`, 61 s to its own end | Player two was let go after 6.9 s, 37 units behind player one, and walked along behind the family whenever his test player walked. Empty hands, unhurt. When the truck exploded he stood 86 units from player one, a quarter of a second later both saw the fallen camera. Then Hamburg began. No script error, no difference. OBSERVED. What it also showed: [the picture](#what-the-run-showed) |
| 2026-12-23 19:18, start `train_crash_end`, 157 s | Player two stood in the station at 6312 3209 -1016 with nothing in his hands. That was the script of that package: it knew only the video, so from the first second on it took his guns and held him still, waiting for a title that never comes in the station. OBSERVED in the script of that package. Today's does this only in the video; `content/tests/innocent.js` fails when it is put back |

Script: `content/src/maps/_cw3_innocent.gsc`, in addition to `maps/_cw3` (see BLACK-TUESDAY.md). Test: `content/tests/innocent.js`.

## How it goes

The level is two things, and the name says only the second. OBSERVED.

1. **The end of Mind the Gap.** Player one wakes up in the wrecked train on a black screen, limps for at least 15 seconds, then fights his way through Westminster station with the SAS leader, up to the street where the truck crashes into the police cars.
2. **The home video.** About a minute (61 s in the run), seen through a camera. Nobody fights. The truck explodes, the camera falls and films on, next mission.

Alone, a player who asked the game to skip disturbing scenes does not get the video: the truck explodes in the street in front of the station and the mission ends there (`do_truck_explosion` in `london_west_code`, OBSERVED). For two the video always plays, because co-op hides that setting (`ui_skip_graphic_material`) from scripts (DERIVED). Both PCs stay equal that way, but nobody can skip the scene.

| Start point | Where |
|---|---|
| `train_crash_end` | in the wreck. The first of the list, so the level starts here when nothing else is asked for |
| `west_station` | in the station |
| `west_ending`, `west_ending_stairs` | at the way out of the station |
| `innocent` | the home video only |

## What player two gets

| | Name | |
|---|---|---|
| Bodies in the fight | `body_sas_urban_assault` + `head_sas_a`, `body_sas_urban_smg` + `head_sas_b`, as in Mind the Gap | in `innocent.ff`, OBSERVED |
| Bodies in the video | `body_london_male_b` + `head_london_male_a`, `body_london_male_c` + `head_london_male_b` | in `innocent.ff`, OBSERVED |
| Hands (hands in scenes) | `viewhands_sas` (`viewhands_player_sas`) | OBSERVED |
| Guns | `mp5_silencer_eotech`, `usp_silencer`, frag and flash grenades | copied from player one |
| Pistol while down | `fnfiveseven`, the usual one | in `innocent.ff`, OBSERVED |

## What is in the way, in order

| # | Problem | Our answer | |
|---|---|---|---|
| 1 | In the wreck only player one is tied to the arms, and only his screen is black | player two sees the same with the same black; `maps/_cw3` is told which arms they are | STAND-IN |
| 2 | Only player one limps, and only he is slowed down in the street | player two gets the same speed, and no running or jumping while player one limps. After 40 seconds he is free of it, also if player one stands still. His gun stays in his hands, his view does not sway | STAND-IN |
| 3 | The video begins while somebody lies on the ground, or while player two is far away | both are helped up; player two is brought along behind the black | STAND-IN |
| 4 | Only player one is unarmed, held still and safe in the video, and his screen is black under the title | the same for player two. It is done again and again: a revive gives back weapons and mortality one second later | STAND-IN |
| 5 | Soldiers in a home video | both change clothes behind the black | STAND-IN |
| 6 | Only player one has a camera | player two walks along with a camera of his own: the same shaky hand, his own zoom on the aim key. Not before the video: the limp uses the same variable | walks: OBSERVED, the rest STAND-IN |
| 6a | It is a film of three people, and a body without a gun stands as if it held one | neither player is in the other's picture, the sign that points at the partner is off, and the two walk through each other. The mission makes player one like that only after the family's first stop; until then he would be an invisible wall 37 units straight ahead of player two when the title ends (places of the run; that living players are in each other's way: DERIVED, 122328, 122338, 26D5C0) | STAND-IN |
| 7 | The walking speed is one setting for both (`g_speed`) and depends on where player one is; it is 0 when he stands close to his wife | the setting stays at a quarter, each player gets his own share. Player one walks as fast as without us | STAND-IN |
| 8 | At the explosion only player one's camera falls and films on | from then on both see that picture | STAND-IN |
| 9 | In the ticket hall the police hold three soldiers. Only player one's bullets can kill them | player two's hits count as well (2026-12-24, after the runs) | STAND-IN, `content/tests/play-innocent.js` |

Player two's camera hangs on the invisible model nearest to player one, 24 units at most. The two revive places are such models too, 28 units above each player. Played with the mission's own fall: the right model is 14 units away in the first step and 30 at most later (48 are allowed), player one's revive place always 28. Player two's own could only be nearer if he stood 14 to 42 units below player one in the same spot, and the street is flat. So nothing was changed there. STAND-IN.

Nothing in the fight asks for player one: the places that move it on count for either of the two. OBSERVED. Read again from the first second to the last on 2026-12-24: no door that shuts one of them out, no zone that fails the mission. The gate over the rails comes down where nobody gets, the barricade keeps both off the road until the truck stands (DERIVED from the level's walls). If player one never moves after the crash he has no gun, and in the video the family waits for him alone: player two can't move it on. Player two is fetched when he is more than 3000 units away for 8 seconds, as everywhere.

## What the run showed

- **The zoom did not stay.** The video is filmed at 55 degrees and at 35 with the aim key. At the end of a zoom the game writes that number into `cg_fov`, on this player's PC only, and `src/sync.c` put it back to 65 at the next step, for both players. It is so in every mission that zooms this way. OBSERVED in both logs and in the program (68B6F). The answer belongs into `src/sync.c`.
- **The partner's body** stood there in the pose of a man with a gun, without one. OBSERVED on the pictures of the first run, which had the same clothes. So the bodies are gone now (6a).
- **His name** is drawn over him by the program as long as he is near, also over a hidden body. DERIVED (3B5E0). No script can switch it off; the answer belongs into the DLL.

Why not one camera for both, as in the films elsewhere: walking is all there is to do here, and it works. After the explosion both do share it.

## Only a run can show

- **the wreck: whether player two can walk away from the spot where he is put, and has his gun** (test script: `local/turns/innocent-two.gsc`; from his place in the run of 19:18 the level's walls leave the way to the station free, the wreck's own models not counted: DERIVED); whether he sees through player one's eyes from the first picture on
- the change from the street into the video: clothes, guns, and nobody left behind. A test script for it: `local/turns/innocent.gsc`
- the video without bodies: whether anything of the partner is left in the picture
- whether a passer-by walks through a player's camera before the family stops for the first time. After that the mission allows it for player one too
- the shaky picture on the second PC
