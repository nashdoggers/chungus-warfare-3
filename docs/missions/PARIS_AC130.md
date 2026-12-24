# Iron Lady (paris_ac130): two players

**Verdict: works with our script.** The new idea is a second gunner in the gunship. Seen in the running game: two test players from the start for 164 seconds (run 2026-12-23-19-18-15): the first fight on foot, the flight up, and two minutes in the air with player two as the second gunner. Three checkpoints that both PCs held, no script error, no difference. Both landings, the courtyard and the bridge have not been seen. OBSERVED means read in the game's own files or seen in that run, STAND-IN means played offline with our real scripts in a small copy of the game, DERIVED means concluded from the code, GUESS is a guess.

Script: `content/src/maps/_cw3_paris_ac130.gsc`. It adds to `maps/_cw3` (see BLACK-TUESDAY.md), which gives player two his hands, guns, place and revive.

## How it goes

On foot to an Osprey, which crashes. The view flies up into an AC-130: the player guards the team from above. A hit on the yellow building brings him down into the courtyard: a machine gun nest, a tank, smoke markers. Up again for the chase through the streets. A hit on a tank brings him down to the bridge: two tanks to destroy with a Javelin, a last stand with smoke markers, a helicopter takes the team away. Fade, next mission.

| Start point | Where |
|---|---|
| `default` = `start_intro` | on foot, before the crash |
| `start_ac130`, `start_fdr`, `start_e3`, `start_street`, `start_rpg` | in the gunship |
| `start_courtyard` | in the gunship; the fall into the courtyard comes with the hit on the yellow building |
| `start_chase` | in the gunship |
| `start_bridge` | in the gunship; the fall to the bridge comes with the hit on a tank |
| `start_bridge_collapse` | a leftover for tests, don't use |

Player starts: 2507 44799 23 and 1920 44816 20. OBSERVED.

## What player two gets

| | Name | Where |
|---|---|---|
| Body, head of player one | `body_delta_elite_assault_aa`, `head_delta_elite_a` | level file, OBSERVED |
| Body, head of player two | `body_delta_elite_assault_bb`, `head_delta_elite_c` | level file, OBSERVED |
| Hands (hands in scenes) | `viewhands_delta` (`viewhands_player_delta`) | OBSERVED |
| Guns on foot | `m4m203_reflex`, `usp_no_knife`, frag and flash grenades | copied from player one |
| Guns in the air | `ac130_25mm_alt2`, `ac130_40mm_alt2`, `ac130_105mm_alt2` | OBSERVED |
| Pistol while down | `usp_no_knife` (the usual one is not loaded) | OBSERVED |

## What is in the way, in order

| # | Problem | Our answer | |
|---|---|---|---|
| 1 | The gunship has one seat, one crosshair, one set of guns, all for player one | a second seat behind his, see below | STAND-IN |
| 2 | In the air player one has no guns, on the ground he gets new ones; player two would stand there with empty hands | he gets the same ones a moment later, each time | STAND-IN |
| 3 | The two tanks on the bridge die only from player one's Javelin | from player two's as well | STAND-IN |
| 4 | In co-op the mission hides player one's body in the air and never shows it again | `maps/_cw3` already does | STAND-IN |
| 5 | Up to the gunship and down again the camera flies, for player one alone | player two is tied to the very same moving model from the first moment: same picture, no gun, safe; also the colours | STAND-IN |
| 6 | On the way down the model falls some hundred units per step, and the gunship has four more invisible models nearby. The one nearest to player one is the wrong one | we watch for one step which of them moves farthest. The gunship's sound and the two revive places hang on player one and don't count | STAND-IN |
| 7 | Who is down when the camera flies up or the last helicopter comes can't be reached any more: he would bleed to death | both are helped up at once, and both are safe until player one is let go. A revive makes a player mortal again after one second, so this is done with every step. The game also gives him his gun back in the step in which he gets up, but after our script: player two is tied to his seat in the gunship 0.2 seconds later then | STAND-IN |
| 8 | Climbing to the machine gun, player one is tied to it for two seconds. `maps/_cw3` would take that for a scene and fetch player two out of his fight | it leaves him alone there | STAND-IN |
| 9 | On the bridge the mission takes away the car's shell until player one is 130 units off, then puts it back. Player two could be stuck in it | if he is still at the car then, he goes beside player one, once | STAND-IN |
| 10 | The mission gives a tank its health back with every hit that doesn't count, also with player two's Javelin | our hit counts after that | STAND-IN |
| 11 | At the bridge the first hit near one of three tanks brings the crew down, but player one's gun is stopped only 0.15 s later. In that time the other gunner could hit a second tank: two falls at once, one tank left instead of two, and the mission waited for ever. The checkpoint of the fall was made in that state | after the first hit both guns are silent | STAND-IN |
| 12 | A shell from before the tanks could be hurt may land after and destroy one. Then one tank or none is left on the ground: the mission waits for ever. Or the next hit is on the wreck: they fall, and 45 s after the crash the mission fails, again and again. That a late shell can do it is DERIVED, how often is not known | the one that is left becomes the target of the Javelin; with none left, or after a hit on a wreck, the mission moves on | STAND-IN |
| 13 | The tanks (T72) and armoured cars (BTR) die only when the mission hears where a shell has landed (`projectile_impact` on player one), the blast alone does nothing to them. OBSERVED in the scripts. The engine lands all shells of a step before any script runs, OBSERVED in the exe, and of several signals only the first is heard, DERIVED. The 25 mm gun has a shell in nearly every step while it fires: it swallows 40 and 105 mm hits of the other gunner, and a tank that was hit stands there as before. Offline up to 17 of 29 hits. Trucks and the men with rockets feel the blast too: a truck then crashes farther along its way instead of blowing up at once, DERIVED | each big shell is followed by its own signal (`explode`, same place, same step); a hit that went unheard is told again, one per step | STAND-IN |

How a flight is told from the machine gun: the mission takes all of player one's guns whenever it carries him away, and leaves them to him at the machine gun. OBSERVED. That player one's place is one step behind the falling model when our script looks is DERIVED from the order in which the game does a step.

Good to know, unchanged:

- Only player one gets the smoke markers and can use the DShK.
- Whoever steps into the last helicopter, player one is the one who is pulled in; player two rides along.
- Shots at the own team fail the mission for both, whoever fired. In the air the mission also fails if nobody hits the yellow building, later a tank, within 45 seconds. OBSERVED. Player two's shells count. STAND-IN for the signal they give.
- The black picture at the start is on player one's screen only. After a landing player one is slow for a moment, player two is not.
- Both Javelins share one lock in the game's script. If both aim at the same time, one may lose his. DERIVED.

## The second gunner

The mission already has parts of an old co-op version: the aircraft's model with its muzzles, and the flashes. OBSERVED. We use them.

- **Seat:** 120 units behind player one. In the same spot each would hit the other one's body when he aims.
- **Guns:** he starts with the 40 mm, player one with the 105. Changing them, zooming and the heat picture use the same keys as for player one, but each has his own. Own magazines: 105 mm 1 shell in 6 s, 40 mm 12 shells then 3.5 s, 25 mm 75 then 2.5 s.
- **Shells are fired in player one's name.** Kills, orders and the two hits that bring the crew down count only for him.
- He fires, changes guns and turns only when the mission allows player one to.
- He falls to the ground together with player one, is blinded by the light like him and gets the colors of the courtyard or the bridge.

- **Screen and crew (0.5.7):** OBSERVED by two people with 0.5.2: player two had a cross-hair and nothing else, and heard nobody speak. Now the mission's own `hud_init()` draws the names of the guns, ammunition, zoom, corners and bars for him too; the frames around men and vehicles, which the mission shows to player one only, are shown to him as his own view (bright or heat) wants them; and `content/patches/23806.json` passes each voice of the crew on to him. OBSERVED in the running game (2026-12-24, two test copies, `start_ac130`): the whole screen with a red frame on player two's PC, eleven voices told to the script. Whether they can be heard, nobody has listened to yet.
- **Back to a checkpoint (0.5.8):** each PC wrote the number of its own zoom into its checkpoint, so after the way back the two copies differed and the mission began again from its first second. OBSERVED by two people and again in a run with 0.5.7 (host 30, joiner 20); with 0.5.8 the same run came back twice without a difference. `src/sync.c`, `sync_checkpoint_settings()`; it concerns every mission with a zoom.
- **Shells on houses (after 0.5.8):** houses that must not be hit have a count: a third of the limit for a 105 mm shell, a seventh for a 40 mm one, less for each enemy who dies, nothing after six seconds without a change. At the limit the mission fails. OBSERVED in the scripts. It was one count for both gunners, so they reached the limit twice as fast as one. Now each has a count of his own by the same rules (`shells_on_houses`): our script ends the mission's count and gives what it would have counted in a step to the gunner whose big shell came down last. If both came down in the same step, each gets half. A dead enemy helps both, because nobody knows whose shot it was. The mission's own scripts are as they were. STAND-IN: `content/tests/play-paris_ac130.js`, with the mission's own functions. The log says `player1 hit too many houses` (`player0` is player one), and both read "Too many shells hit the houses."
- **Every hit counts (0.5.7):** of the shells that land in one step the mission hears only the first; a big shell that went unheard is told again. STAND-IN.

What he lacks: the short white flicker when the picture changes.

Offline: compiled, all calls exist in both test copies. `content/tests/prague-gunship.js` plays both ways up, both falls, the last ride and the starts at `start_ac130`, `start_courtyard`, `start_chase` and `start_bridge`, also with one player down and with player two far away. No failure. `content/tests/play-paris_ac130.js` plays the hits on the three tanks with the mission's own scripts, up to the last tank: each gunner first, 0 to 4 steps apart; without our change 42 of 60 of these cases end in a mission that waits for ever. It also fires the 25 mm gun beside the other one's 40 and 105 mm guns at one of the mission's tanks and counts: each hit once, whoever has which gun, also when both 40 mm guns hit the same spot in the same step. The stand-in moves the models as we believe the game does; that part is DERIVED.

## Open

- A checkpoint in the air waits for player one's shells, not for player two's. If one of his is on its way to the own team at that moment, the mission fails after each load. After three quick failures our mod starts the mission again. DERIVED.
- When a direct hit on a truck has to be told again, its small explosion shows inside the big one: the truck has felt the blast before. It counts once. STAND-IN for the GAZ, DERIVED for the BM21. Left as it is.
- With one tank left instead of two the line with the task is the old one. Only the radio says what to do. DERIVED.

## Only a run can show

- both gunners at two different tanks at the bridge (`start_bridge`): one fall, two tanks left. And whether hits get lost beside a 25 mm gun: the log says "a hit went unheard, told again". `local/turns/paris_ac130-two.gsc` (not in the repository) tries both: "TEST PARIS HITS as it should be", "TEST PARIS BRIDGE as it should be"
- whether a house feels a shell in the step in which it explodes (DERIVED): three 105 mm shells of one gunner on a house within a few seconds have to fail the mission, two of each gunner must not. The log names the gunner
- two players on moving seats: is the picture calm, does the second one see past the aircraft
- what the 25 mm shells do right in front of the first seat, and whether they come from the aircraft
- the zoom: player one's zoom also changes a setting (`cg_fov`) for the whole game. We set player two's again each time; whether that flickers is open
- the crosshairs' places, the heat picture on the second screen
- the falls to the courtyard and to the bridge: is it the same picture on both screens from the first moment
- whether player two's keys for the next gun and the heat picture reach the script
- a revive on the way up, and both players on the last ride
- the car's shell on the bridge with player two next to it
- how much harder it is for the enemies when two shoot; if it is too easy, longer pauses are one number each
