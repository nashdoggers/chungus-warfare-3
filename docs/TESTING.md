# Tests

## Without the game
These need no Steam, no window and little memory. Run them after every change.

| Command | What | Time |
|---|---|---|
| `build.cmd` | builds everything and runs the C tests below | 35 s |
| `node content/test.js [--only <name>] [--log]` | all mission scripts, played in a stand-in for the game (`content/standin.js`, tests in `content/tests`) | 6 s; the first time 1 min |
| `node tools/gsc/test.js` | the script compiler | 1 s |
| `node tools/settings-diff.js test` | the comparison of two `sync-settings.csv` | 1 s |
| `node tools/test.js` | the test tools: which folders they may touch, and the verdict about a tour | 3 s |
| `node tools/checkpoint-run.js --self-test` | the checkpoint test (below) and `tools/when-idle.js`, on recorded texts. It needs `local/game.json`: it checks its test script against the game's scripts in copy A | 20 s |
| `node tools/public-copy.js --self-test` | the search for private words, dead links and game files, on a folder with planted mistakes | 1 s |

| Test | Plays |
|---|---|
| `src/test/test_lan.c` | both copies of the network code over a line that loses, doubles, delays and swaps packets; refusals, breaks, restarts, a new address, a stranger, rubbish |
| `src/test/test_saves.c` | both copies of the saves part: the player's own files, checkpoints, dying, the next mission, a lost last packet, orders with nonsense in them |
| `src/test/test_sync.c` | both copies of the watcher: which differences the players are told about and which not (single jumps of the check number, a jump in every step, random numbers), which checkpoints stay good, the settings in `sync-settings.csv`, a line that loses 70 of 100 messages |
| `src/test/test_change.c` | text commands over many changes of missions, both PCs with the game's own numbering copied by hand: with and without a film that one waits for, late packets, restarts in between, more than 128 texts; and what happens without our part |
| `src/test/test_briefing.c` | both copies of the film before a mission: watched, skipped by one or both, before and after loading, no film, a broken one, one that hangs, a slow partner, one who leaves, restart, checkpoint, next mission |
| `src/test/test_films.c` | both copies of the films inside a mission: slow, missing or hanging on one PC, repeated, held, replaced, checkpoint and restart, 3000 random missions. With a game folder as argument it compares the list of lengths with the film files |
| `src/test/test_scripts.c` | which script a mission gets: whole ones, patches, damaged ones, no room, the wrong game version; a game that writes into every script it loads |
| `src/test/test_delta.c` | the patches themselves |
| `src/test/test_log.c` | 36,000 lines from six threads at once: none lost, none out of order, also when the program ends right after |
| `src/test/test_parts.c` | how far the two got: written down once for each part, taken out when the mission is won, nothing the launcher could not offer |
| `src/test/test_setup.c` | the launcher's install, update and remove in a throwaway folder |
| `src/test/test_launch.c` | the way from the menu into a mission, once as the host and once as the joiner; a typed name; the partner gone and back |
| `content/tests/rules.js` | rules for all scripts: no question that only one PC can answer, every mission has its script |
| `content/tests/colours.js` | mission scripts can read the name of the colours in use: the flash, the drone of Black Tuesday, and the one reader that still gets nothing |
| `content/tests/strict.js` | the stand-in refuses what the game refuses (`docs/SCRIPTS.md`, "What the game refuses") and goes on afterwards as the game does |
| `content/tests/types.js` | reads all our scripts without running them and finds the same mistakes, also in lines that no test reaches |
| `content/tests/names.js` | every body, head and weapon our scripts name is loaded with that mission |
| `content/tests/parts.js` | the parts where two can go on: the same in the scripts, the launcher and the game, and said at the right moment |
| the other files in `content/tests` | the missions, scene by scene |

The tests of the scripts need the table of script names: make a folder `local`, then once `node tools/gsc/make-names.js`. `content/test.js` also reads the game's own scripts, from copy A in `local/game.json` ([Settings](#settings)) or from a folder of the game that you name behind it.

They prove our logic, not the game's. What only the game can show stands in `docs/PROGRESS.md`.

# Running the game for tests
Folders and settings of your PC, recorded runs, routes and test scripts for single runs lie in `local/`, which is not in the repository. You start with two copies of the game's folder and a file `local/game.json` that names them ([Settings](#settings)). The runs named below (`run 2026-12-23-...`) lie on the PC of the makers; what they showed stands in [PROGRESS.md](PROGRESS.md).

## Both copies by themselves
    node tools/pair.js M4 --install --watch

One command: copy A hosts, copy B joins it on 127.0.0.1, both load the mission, and it stops at the milestone or at the first failure.

| Goal | Reached when | Time allowed for the step |
|---|---|---|
| M1 | copy A is at the menu, says `offline: yes` and has opened a lobby (one copy only) | 120 s |
| M2 | the launch part has said "lobby 2 of 2", copy B is offline too | 120 s |
| M3 | both are in the same mission in co-op, for 15 s of mission time, and at least 20 compared moments are equal (default `so_ied_berlin`, else `--map`) | 300 s |
| M4 | the same in `sp_ny_manhattan` or the mission given with `--map`, and both PCs say both players are alive | 360 s |
| M5 | 180 s (or `--minutes N`) compared without a difference, and on both PCs both players have walked 200 units and fired 5 shots | 420 s |

- `--install` puts `build/winmm.dll` and the mission scripts (`content/build.js --install`) in the copies once it is our turn and before the game starts. Script files that are not from this build are named in the runner's log. Without it, the test says so when a copy has another build. `--dll <file>` takes another build of the DLL.
- `--package build/ChungusWarfare3-<version>.zip` instead of `--install` plays with exactly what a player gets: the DLL and scripts of the package, and patches in place of whole scripts.
- `--pilot play` lets both test players play the mission (below), `--god` (`CW3_GOD=1`, read by `maps/_cw3`) keeps them alive so that a run gets further. `--map` and `--start` choose the mission and start point.
- Failure is: a crash, a copy that ends, an error or message box, 90 s without a picture (while a mission loads: 240 s, or 600 s as long as the copy still reads files), a step that takes too long, or more than 8 compared moments that differ.
- `local/runs/<time>/` gets `verdict.txt` (the last status of every part), both logs of this run only, both `pilot.csv`, every status change with its time (`timeline.jsonl`), the runner's log and pictures at each milestone and at the end.
- `LOOK` lines stand above the verdict: no failure, but somebody has to look. A picture that was not taken, what the runner noticed (also when the real install changed), and in a tour more (below).
- Player two goes round in circles: the same `script: player two: ...` line 6 times within 10 s is a failure, in every kind of run, and 6 times within a minute is a `LOOK`. Numbers in the line may differ.
- `--expect "text"`: this text has to be in the host's log, else the verdict is `NOT REACHED`. The `status:` lines do not count.
- When both copies wrote `sync-settings.csv`, the end of the report has what `tools/settings-diff.js` says about them (40 lines at most).
- Exit code 0 passed, 1 failed or not reached, 2 wrong use or a refused folder, 3 busy (nothing started), 4 the game would not find Steam (see below).
- Settings go in as variables: `--set CW3_KEY=v` for both, `--enva` or `--envb` for one. Copy B gets `CW3_PLAYER_ID=1`: the same account with another instance number, so it is nobody else's number.
- The films before a mission are off in these runs. `--set CW3_BRIEFING=1` turns them on; `cw3_briefing skip` in the console of a copy skips one.
- It ends with its caller: the game closes when pair.js dies, when the time is up, or when the guard dies.
- "Each sees the other" is not measured. The last picture of each copy is taken while both test players look at each other, so the other one should stand at the crosshair.

- `A.sync-changes.csv`, `B.sync-changes.csv` and the other `sync-*.csv` files are there too when the games differed, and the report then names the step where the objects part. For two files from anywhere: `node tools/pair.js parted <A file> <B file>`.
- `sync = first-diff at frame N (check number), nothing else differs` is no failed game: the check number jumped once, nobody is told, checkpoints stay good. But it has a cause: `node tools/settings-diff.js <host's sync-settings.csv> <joiner's sync-settings.csv>` names the settings that scripts read or wrote on one PC only, and says whether they are all of it. From two real PCs: both logs and all `sync-*.csv` of both.
- On purpose, in a running pair (`--keep`): `node tools/game.js cmd B "cw3_sync_test check"` (one jump, nobody may be told) and `"cw3_sync_test drift"` (a jump in every step, both must be told within 2 s).
- With `--set CW3_SYNC_STATE=1` each copy keeps the last 20 steps with everything in them (both players, all soldiers, the level, all objects) and writes them to `sync-state.bin` at the first difference. `node tools/states.js <A.sync-state.bin> <B.sync-state.bin>` then names the first numbers that differ. This found the gun angles.

### The tour: many missions or start points in one session
    node tools/pair.js tour "sp_ny_manhattan: jammer" "sp_ny_manhattan: hind ride" sp_warlord --god --minutes 1
    node tools/pair.js tour "sp_ny_manhattan:*"                    every start point of the mission
    node tools/pair.js starts sp_paris_a                           their names, from your own script files in local/scripts (tools/ff puts them there)

The names come from the mission's own script. `"map:*"` takes them all.
The host stays in the menu with an open lobby (`auto = 0`), the joiner comes by itself. At each stop: `cw3_host <map> <start point>`, wait until both are in the mission (600 s at most; a game that hangs ends it before), a picture, the minutes of play (`--pilot play`), a picture, `cw3_leave`, wait for the menu.
A failure at one stop does not end the tour. A crash, a closed game or a session that does not get back to the menu does, and the stop where it happened is `FAILED`, also when both were only leaving it. The time limit follows from the number of stops; `--seconds` sets another one.
**Minutes.** `"sp_ny_manhattan: jammer @2.5"` plays 2.5 minutes there. Without `@`: `--minutes N`, else what the table below says, else 1.

**What a stop has to show.** "Both alive, moved and shot" proves nothing about player two's own turn. So each stop below has texts that our scripts must say there (`KNOWN` in `tools/stops.js`). `--expect "text"` behind any stop adds one.

| Stop | Has to be said | Minutes (GUESS) |
|---|---|---|
| `sp_payback: s2_rappel`, `castle: into_wet_wall`, `sp_ny_harbor: bridge_breach` | "his own turn begins", "did it himself" | 3 |
| `sp_berlin: rappel` | the same. He has to press use at the rope | 2 |
| `rescue_2: cavern_top_rappel` | the same | 1.5 |
| `sp_dubai: finale_crash_site` | "is in Yuri's place", "is shot" | 3.5 |
| `sp_dubai: restaurant_destruction` | "is Yuri now", "pulled himself free" | 2 |
| `sp_ny_manhattan: hind ride` | "sits in the helicopter", "the last helicopter is hit", "is in the last scene" | 5 |
| `sp_ny_manhattan: hind finale` | the same, from the last seconds of the ride on | 3 |

The first four need `--script` with a test script that brings the players to the place and presses use for player two: the test players do not find the way by themselves (OBSERVED, run 2026-12-23-21-03-08: three of them were not reached). `--script` works only with `--install` or `--package`. A test script must not move player one more than 300 units in one step: `_cw3` then puts player two beside him, perhaps in his way (run 2026-12-23-23-01-45).
The two in the helicopter need one too. The last helicopter has to be hit within 5 seconds, and the test player shoots at a helicopter only when a script names it (`cw3_pilot_shoot`, below). Without it the mission fails again and again: 16 times in run 2026-12-23-22-33-42 (OBSERVED).
Such a script is not in the repository, because it belongs to one run. It is a GSC file with a `main()`, which runs on both PCs as `maps/_cw3_main`. An example is `tools/checkpoint/_cw3_main.gsc`.
In the two of Dust to Dust and the two in the helicopter both are held in a scene, so "not both moved" and "not both shot" are no failure there.

| Result of a stop | When |
|---|---|
| `FAILED` | something went wrong, player two went round in circles, or his own turn began and was cut short |
| `not reached` | nothing went wrong, but a text that has to be said was never said: the stop proves nothing |
| `LOOK` | passed, but: a picture is missing or black, he fell three times or more, our scripts said the same about him 6 times within a minute, he was taken along where he should have done it himself, only the check number parted, or the two PCs say different things about him |
| `passed` | none of these |

The tour is `PASSED` only when every stop is `passed` or `LOOK`. With a stop that was not reached and no failure it is `NOT REACHED` (exit code 1).
Under the table stands for each stop what our scripts said about player two: own turn began, did it himself, taken along, joined player one's scene, fell.
`node tools/pair.js again local/runs/<run>` judges a finished tour once more, with the rules of today. OBSERVED: run 2026-12-23-21-03-08 was `PASSED`, 6 of 6. Now Berlin is `FAILED` (398 falls in 22 s), payback, castle and harbor are `not reached`, Black Tuesday is a `LOOK` (no pictures), and only rescue_2 is plainly passed.

At the end one table, also in `verdict.txt`: the result, load time, the start point the game really took, both alive at the end, both moved (200 units), both shot (5), script errors on A/B (errors of the game itself that are on the short list in tools/stops.js are counted apart and are no failure), restarts, sync (the `sync` status and the compared moments), the first thing that went wrong, and the name of the pictures (`<name>-begin`, `<name>-end`). The names are short, like `01-ny_manhattan-skip-briefing`: Windows takes no path of 260 characters or more, and a longer name lost every picture of that stop.

## The test player (`src/pilot.c`, only with `dev = 1`)
It steers this copy's own player through the game's normal input, in the function that builds the player's command for each picture (`CL_CreateCmd`, 0x7E1E0). The game then sends that command like any key press, so co-op and lockstep see nothing special.
A round takes 15 s of mission time: look around (2 s), walk a square of four sides (6 s), fire short bursts into the air (1.5 s), reload, look at the other player (4 s). The joiner turns the other way round, so the two walk apart. `pilot = off` (or 0) only reports.

That square is `pilot = square`, the default. The other ways to play (`--pilot`, `CW3_PILOT` or `cw3_pilot <word>` in the console):

| Word | What he does |
|---|---|
| `play` | the host leads like `route`, the joiner like `follow`; both shoot at enemies they can see |
| `route` | walks the route in `local/routes/<map>.json`. Without one: to the mission's current objective, else to the closest enemy |
| `follow` | stays within about 100 units of the other player |
| `fight` | goes to the closest enemy and shoots |

`cw3_pilot look` makes both look at each other for 12 s of mission time; the joiner first goes where they see each other. pair.js uses it before each picture.
- **The way.** Along the mission's own path nodes (the ones its soldiers use, read from memory) with an A* search, else straight. He tests every step ahead with the game's own traces: round obstacles, over low ones with a jump, not over an edge.
- **Stuck.** After 1 s without progress he jumps, then to both sides, then hits and uses what is there, then goes back and takes another way. He also gives up on a point he gets no closer to for 8 s. `pilot_stuck` says how often and where.
- **Fights.** He takes the closest enemy he has a clear line to, stands still for the first 6 s, aims down the sights beyond 350 units, reloads, hits within 70 units, and does not shoot when a friend or the other player is in the line. 15 s without a shot: a short burst into the air, so that a run shows he can shoot.
- **At the objective** he steps up to it, looks at it and holds use for 4 s, then does something else for 15 s.
- **On the sled of Hunter Killer** the view steers nothing. He sends what the mouse would send (nose and turn, bytes +20 and +21 of the command) and the throttle, along the points with the word `drive`, then to the objective, and taps use when he is near it. He also drives on during `cw3_pilot look`. Player two, who is carried along there, leaves mouse and keys alone (status `carried along, hands off`), so the pictures show what a person sees who does nothing. `cw3_pilot look` turns him to player one, except in the shared seat, where player one is in no direction. Not with `square` or `off`. Tested by `src/test/test_pilot.c`.
- **In the boat at the end of Hunter Killer** player one drives along the points with the word `boat`, without a point left after the objective (the boat he has to follow). Forward is the throttle, right the wheel, the view turns nothing and stays alone. He presses nothing else, also drives on during `cw3_pilot look`, and never brakes: below 30 miles an hour (528 units a second) for 5 seconds the mission fails, after the ramp below 50 (880). The log says every tenth point (`pilot: drives the boat`) and before the helicopter `pilot: the boat is on the last part of its route`; behind `--expect` that text proves the way up to there. In the crash he is not driving for some seconds and shoots like anywhere else; then he goes on with the closest part of the route. Player two in his seat fights what he sees, as ever. Not with `square` or `off`. Tested by `src/test/test_pilot.c` with a lazy and a quick boat.
- **On a ladder** the hands are empty (`weapon=none`) and nobody falls, so whoever presses nothing hangs there for ever. He climbs up when the next point of his way, else the other player, is more than 40 units above him, else he climbs down until he stands and steps away from it. No higher for 1.5 s (a ceiling): down again. No lower for 1.5 s: he lets go with a jump. Also with `square`. In the game he has only got off one again so far (run 2026-12-24-04-47-09, player two on his square). That he climbs up with his own keys is tested by `src/test/test_pilot.c` only: in that run the test script moved both up the ladder, whatever the log says about `climb the ladder`.
- **What a test script can ask for** (both PCs set it in the same step, "" ends it): `setdvar( "cw3_pilot_use", "1" )` to `"9"` (`"7"` and `"8"`: player one or two holds use and melee, the jump to the partner; `"9"`: both hold use at the same time and turn to nobody, to skip the opening of Black Tuesday), see the head of `src/pilot.c`. It outlives a new start of the level, so the script has to end it there. `cw3_pilot use <0 to 9>` in the console does the same on one PC. `setdvar( "cw3_pilot_shoot", "<entity number> <height> <player>" )`: both turn to that thing and hold the fire key while they aim at it. The height is added to its place, player 1 or 2 means only that one. It is the only way he shoots at a helicopter. `fire=` in the lines `p0` and `p1` counts the seconds with the fire key down, also at a gun that needs no bullets. Tested by `src/test/test_pilot.c`.
- **"Press use to ...":** the leader holds the use key, but not for guns (entity type 2) or grenades (type 3) on the ground.
- Nothing to do: he walks the square.
- He only presses keys. The world is read, never changed, so the lockstep does not notice him.
- `pilot_goal` every 5 s: where to, path nodes, the point of the way he is at, enemies known and in sight.

### Routes
`local/routes/<map>.json`, not in the repo. `tools/pair.js` hands all of them to both copies as `cw3coop/routes.txt`.

    { "jammer": [[1200, -340, 16], [1260, -340, 16, "use", 3, 90]], "*": [[0, 0, 0, "sprint"]] }

The key is a start point, `*` is any other one. A point is x, y, z, then optionally a word, seconds and a direction in degrees.
On the way there: `sprint`, `sneak` (crouched), `crawl`. Once there, for that many seconds: `wait`, `use`, `melee`, `jump`, `fire`, `prone`, `crouch`.
`drive`: a point for the sled under water. `boat`: a point for the boat; the number behind it is no time but how fast he may be on the way there, in units a second (17.6 are one mile an hour), without it as fast as it goes. On foot both are left out.
`node tools/pair.js route local/runs/<time>/A.csv 0` turns a walk that was recorded into such a list (0 the host, 1 the joiner).


Status keys, about once a second:
- `p0`, `p1` (slot 0 is the host, slot 1 the joiner, on both PCs): `here` or `other PC`, then `x y z yaw health alive weapon clip ammo walked shots reloads stance t`.
  `ammo` is everything he carries. `shots` counts drops of that number, so a reload is not a shot. `walked` leaves out jumps of 40 units or more in one step (a script moved him).
- `world`: mission, mission time in ms, co-op on or off, the two slot types (0 empty, 2 this PC, 4 the other PC).
- `pilot`: what it is doing.
- `hang`: when no picture came for 30 s, where the game's main thread is and the calls that led there (offsets in the exe, a rough list). `node tools/re/re.js func <number>` names them. A level that loads slowly shows it too, and then says "over after N s". 90 s without a picture is a failure for pair.js, but 240 s while `launch` says loading.
  It also says how much the copy reads from its files (`reads 3.1 MB/s (812 MB so far)`): a slow disk keeps reading, a real hang does not.
  `in Windows < A5C2B < A79C6 < 2CA478 ...` is not a hang: the main thread waits for the mission file. OBSERVED 2026-12-23: the same mission took 10 s when the files were in Windows' memory and 90 to over 220 s when the disk of the copies was busy.
  So pair.js reads the level files of the next mission ahead, while it queues and during the stop before.
`cw3coop/pilot.csv` has both players every 250 ms of mission time: time, then x, y, z, health, ammo for each. Both PCs play the same steps, so lines with the same time must be equal.
The game can cut a step in two when the PC is slow. The players are only read when the step is whole (stage 10 in 0x11418B8, set to 0 by 0x138590), else the two files show different halves.

| RVA | What | Level | Evidence |
|---|---|---|---|
| 7E1E0 | `CL_CreateCmd(usercmd *out, int local)` returns `out` | OBSERVED | clears 40h bytes; its caller 7D500 copies them into the ring at 6E2750. Name from NCP (SOURCE) |
| usercmd | +0 time, +4 buttons, +8 angles (3 ints, 16 bits used), +14h weapon, +1Ch forward, +1Dh right (signed bytes) | OBSERVED | 7D260, 7DC15, 7DAD7. "Forward" is +1Ch because +1Dh takes `m_side` |
| buttons | 1 attack, 2 sprint, 4 melee, 8 use, 10h reload, 100h prone, 200h crouch, 400h jump, 800h aim | DERIVED | 7C150 and 7D5F0 set them from the keys; which key is which follows the older games |
| client +AD58h | the last command of this player | OBSERVED | its angles minus the view angles are what scripts have turned him by |
| client +1B4h, +1BCh | the "press use" hint and its entity | OBSERVED | 0 = none. 11F4F6: the grenade to throw back is an entity of type 3. Hint 5 on type 2 is a gun on the ground: he held use and had an `ak47` (run 15-37-48) |
| 11B7204, F4CB40 | number of path nodes, the nodes (A8h each) | OBSERVED | 17497D, 1722FD |
| node | +0 type (10h and 11h: both ends of a jump or climb), +14h place, +40h links of 12 bytes (distance, node), +6Ch number of open links | OBSERVED | 172270 |
| 1140C60 | 32 soldiers of 1568h: +0 entity, +8 sentient (its +8 is the team), +1B8h eye, +1500h in use | OBSERVED | EA840, 1581F0; team numbers DERIVED |
| 138AF0, 138B20 | sight line, and a body moved through the world | OBSERVED | used by `sighttracepassed`; they only read |
| 26ACD0 | text number 11h + i is objective i: `\\state\\..\\org0\\x y z` | OBSERVED | the objective commands of the scripts write it; state 1 active, 4 current DERIVED |
| 6E2738, 6E273C | this PC's view angles: pitch, yaw | OBSERVED | 7D2B6 and 7D2DE turn them into the command's angles |
| client +330h | current weapon | OBSERVED | 127A26, `getcurrentweapon` |
| client +3CCh | 15 clips of 12 bytes: number, bullets, bullets of the left gun | OBSERVED | 127C77 |
| client +354h | 15 stocks of 8 bytes: number, bullets | OBSERVED | 203BE |
| 11418B8 | stage of the running step, 1 to 9, then 10 | OBSERVED | the switch at 137C44 and the last addition at 1382DC |
| 4E86E0, 4E8E60 | per weapon: name record, facts (+368h clip number) | OBSERVED | 21150, 1F82C |

Seen alone in Black Tuesday (2026-12-23, OBSERVED): the opening holds the player for 50 s of mission time (`weapon=none`; such movement is not counted as walking). Then he walked, the clip went from 30 to 18 with 12 shots, and the reload brought it back to 30. With the start point "manhattan skip briefing", which `src/launch.c` uses, he can move at once.

## One copy
`tools/game.js` is the only way we start the game. It needs Node and Windows PowerShell, nothing else.

    node tools/game.js start A --name test --test menu --seconds 90 --every 10
    node tools/game.js shot A --out menu
    node tools/game.js stop --result passed

`start [A|B|pair]` options: `--name` (required), `--test`, `--seconds` (10 to 5400, default 90), `--wait` (how long to queue, default 90),
`--every N` (a picture every N seconds), `--set dvar=value`, `--env NAME=value` (`--enva`, `--envb` for one copy of a pair), `--args "..."`, `--cmd "a; b"`,
`--dll build/winmm.dll` (put that file in the copy first), `--owner <pid>` (close when that program ends).
Other commands: `shot`, `cmd`, `log`, `status`, `stop`.
Exit codes: 1 the test failed or a message box is open, 3 nothing was started because it is busy (try later), 4 nothing was started because the game would not find Steam.

## "Steam must be running to play this game."
Steam has to be running and signed in. OBSERVED 2026-12-23: an unmodified copy that is started from its own folder can still end with this text, because newer Steam clients no longer leave the note in Windows that old games look for. `start` reads that note and changes nothing: when it is missing, or when it names a Steam that has ended (each start of Steam gets another number), the copy is not started (exit code 4). Putting the right number there is a change outside of the two copies: the owner of the PC is asked each time, and the old number is kept. A game started through Steam is not concerned.

## What it takes care of
- **One test at a time.** The lock is `local/gametests/slots/game.lock` (`name/test pid=... since=...`). A lock is only cleared when its process is dead.
  Every step is added to `local/gametests/history.txt` as `HH:MM:SS name/test waiting|running|passed|failed|closed`.
- **It queues** while: a test runs, Steam is closed, the installed game or a full-screen program is open, `local/SCREEN-BUSY` exists,
  or memory is short (5 GB free for one copy, 7 GB for a pair).
- **Only the copy runs.** `SteamAppId` and `SteamGameId` are set for the copy, so Steam's wrapper does not swap in the real install.
  The program path is checked four times a second. When the real install runs, our test closes. We never end it, also when Steam started it because of us: the test then fails and asks for it to be closed.
- **Nothing outside of the two copies.** `tools/copies.js` is the one place that says which folders may be touched, and `tools/game.js`, `tools/pair.js` and `tools/when-idle.js` ask it. Refused, before anything is started or written (exit code 1 or 2), also when it is the copy that does not play:
  a copy other than A and B; a folder in a Steam library (`steamapps`); the real install (`steamInstall`), a folder in it or around it; a whole drive; the same folder twice; a way out of the copy with `..` or over a link; a game setting that begins with `fs_` (it could send the game's files elsewhere); a picture name with a folder in it.
  Files are replaced, never written through: a file of a copy may be the same file as one elsewhere under a second name.
- **A test script does not stay.** A run that was ended from outside leaves `maps/_cw3_main` in both copies, and it would run in every later test. It is taken away at each start, and the report says so.
- **The real install is compared** (names, sizes, times) before and after each run, and so is the game's Steam cloud folder. A difference is written in the log.
- **Small, silent, in the background.** The window opens behind other windows, on the second screen if there is one. If it takes the keyboard while starting, it is handed back.
  Sound is off in the game's settings and muted in Windows.
- **It always closes.** Time runs out, or the background guard dies: the game goes with it.
- **Its size.** OBSERVED: the game only takes sizes the screen itself offers (list made at 0x1BC8A0); any other `r_mode` becomes the screen's full size, and that is what then stands in `config.cfg`. If the screen does not offer 1024x576, the game draws the nearest offered size of the same shape (1280x720) and the runner shrinks the window.
- **Ports.** Copy A gets 28960, copy B 28970, as the variable `CW3_PORT`, which our DLL reads. The game ignores `net_port` on its start line and in `config.cfg`.
- **Pictures** come from the game window itself, never from the screen, and go to `local/shots/`. While a mission loads the window may not answer: the picture is then tried again until it does. A black picture is tried again too: Windows sometimes hands one out between two of the game's.
- **Another `iw5sp.exe`** closes the test, because somebody may be playing. Our own little test programs (`build.cmd`, the launcher) have the same name; anything under 1 MB is left out. OBSERVED 2026-12-23: before that, a launcher test ended two other tests.

## Settings
Machine paths are in `local/game.json`, which is never committed: `copies.A`, `copies.B`, `steamInstall`, and optionally
`size`, `screen` (`main` for the main screen), `pos`, `ports`, `minFreeGB`, `dvars`, `modFolder`,
`keepOffPorts` (`[from, to]`: UDP ports that another program on your PC needs; a test that takes one is ended), `runners` (scripts of your own that `tools/when-idle.js` may start).
`node tools/game.js` prints an example when the file is missing.
The runner writes its settings into `players2/config.cfg` of the copy before each start and leaves other lines alone.

## For the mod
- `cmd` adds one command per line to `<test copy>/cw3coop/commands.txt`, which our DLL reads. `--cmd` does the same once the window shows a picture. The file is deleted before each start, and so are `status.json` and `pilot.csv`.
- `log` shows every `*.log` in `<test copy>/cw3coop/`.

## Saves and Steam
- OBSERVED: Steam gives this game 10 MB and 100 files of cloud space and has no folder rule, so only the game itself can write there.
- The mod writes nothing to Steam's cloud and gives no achievement in a session (`src/saves.c`). A copy without the mod, or with `role = off`, behaves like any game and could put a test save there. The runner reports a change in that folder but cannot prevent it.
- DERIVED: while a test runs, Steam shows the account as playing and counts the time.

## Checked and not checked
- Checked in real runs: the lock (busy and dead owner), queueing for memory, only the copy running, focus handed back, closing, pictures of a message box and of the 3D window, window size, sound muted, port 28960, load time, the real install and the cloud folder unchanged.
- Checked with a pair: M1 to M5 (docs/PROGRESS.md), both memory sizes (2.0 GB each in Black Tuesday), a hanging load found by the `hang` status, and a guard that was killed: the game went with it.
- Checked without the game (`node tools/test.js`): the refusals above, a left-over test script, replaced files (the DLL and `config.cfg`), a picture asked for while the test is closing.
- Not checked: what the runner does when the real install is started during a test.

`node tools/when-idle.js <minutes> tools/pair.js ...` waits up to that many minutes until nobody plays MW3 on this PC, then starts the test, and ends it when somebody starts the game himself.

# The game test before a release
Rows 1 to 4 passed on 2026-12-23 with version 0.4.0 (docs/PROGRESS.md). What row 7 asks was seen the same day with 0.5.0 (three changes, run 2026-12-23-23-21-17), and of row 6 the rope of `sp_berlin` and player two's half of the climb in `castle` (run 2026-12-23-23-01-45). The end of Black Tuesday, row 8, was seen on 2026-12-24 (run 2026-12-24-01-52-02). A release needs all rows with its own package. In this order; stop at the first one that fails. Needs 8 GB of free memory, Steam running and two game windows. About an hour for all of it.

| | Command | What it has to show |
|---|---|---|
| 1 | `node tools/pair.js M5 --install` | PASSED |
| 2 | `node tools/pair.js M5 --package build/ChungusWarfare3-0.5.0.zip` | PASSED; in both logs `scripts: ours: 224, ... bytes of changes`, no `script_patch` in the status |
| 3 | `node tools/pair.js M5 --pilot play --god --set CW3_NET_DELAY=60 --set CW3_NET_JITTER=10 --set CW3_NET_LOSS=2 --set CW3_NET_TWICE=1` | PASSED. When it fails: "the objects part at level time ..." names what only one PC has; then again with `--set CW3_SYNC_STATE=1` and `node tools/states.js` |
| 4 | `node tools/pair.js M4 --install --keep`, then `node tools/game.js cmd A "cw3_sync_test random"` and 10 s later `node tools/game.js cmd B "cw3_restart"` | both see the message, both go back once (not three times) to the last checkpoint, then "Both games are the same again." |
| 5 | `node tools/pair.js tour sp_ny_manhattan "sp_ny_manhattan: jammer" sp_intro sp_ny_harbor sp_warlord sp_payback --god --minutes 1` | the table: loaded, both alive, moved and shot, no script errors, sync ok. The other missions in a second tour |
| 6 | `node tools/pair.js tour "rescue_2: cavern_top_rappel" "sp_payback: s2_rappel" "castle: into_wet_wall" "sp_ny_harbor: bridge_breach" "sp_berlin: rappel" "sp_ny_manhattan: manhattan skip briefing" --install --god --script F.gsc` | player two's own turns: no stop `FAILED` or `not reached`. `F.gsc` brings the players there (above) |
| 7 | `node tools/pair.js M4 --install --keep --set CW3_BRIEFING=1`, then `node tools/game.js cmd A "cw3_next sp_ny_harbor"`, and in that mission `node tools/game.js cmd A "cw3_next innocent"` | two changes of missions with films: both start in the same step each time, and no `EXE_LOSTRELIABLECOMMANDS`. The status says `next_mission = ready` |
| 8 | `node tools/pair.js tour "sp_ny_manhattan: hind ride @7" --install --god --pilot play --script F.gsc` | the end of a big mission: in both logs a second "both players start", for `sp_ny_harbor`, without a typed command. `F.gsc` says what to shoot at. The stop itself may be `FAILED`, when Hunter Killer fails after it |

A picture to look at in 1: from every start point but the first, the dead soldier beside the Humvee lies on the ground and has a head.

# The folder for a public repository
`node tools/public-copy.js [--no-logo] [--kit]` writes `build/public-repo`: the files of this repository without the research notes and private helpers. It publishes nothing. Then it looks for private words (`local/private-words.txt`), addresses, dead links and files of the game, and runs the tests of the tools and the check of the mission scripts in a second folder that has nothing else (a minute and a half; `--no-try` leaves that out). Every finding names the file and the line. `build.cmd` in the copy is not tried by it.

# The checkpoint test
"Play past a checkpoint, die, and both come back there" (since 2026-12-23, `checkpoint` in `tools/pair.js`). About four minutes for one mission, most of it loading.

| | Command |
|---|---|
| Dust to Dust, the street after the van | `node tools/checkpoint-run.js sp_dubai --package F.zip` |
| Black Tuesday, the first street | `node tools/checkpoint-run.js sp_ny_manhattan --package F.zip` |
| the judgement, the test script and the run itself, without the game (20 s) | `node tools/checkpoint-run.js --self-test` |
| a finished run judged again | `node tools/checkpoint-run.js --check local/runs/<run>` |

`--install` instead of `--package` takes the working tree. What happens:
1. Both start on foot, nobody can die (`cw3_god 1`), the test players walk up the street (`tools/checkpoint/routes`) into the zone where the mission makes a checkpoint.
2. When both PCs hold one that is at least 300 units from the start, they walk on until each is 400 units away from where he stood then.
3. `cw3_god 0`. The test script (`tools/checkpoint/_cw3_main.gsc`, in both copies as `maps/_cw3_main` for this run only) takes player two down and then player one, with real damage. Our mod does the rest: 3 s, then the host loads the shared checkpoint. The script sets `cw3_god` to 1 again.
4. Both walk the square and shoot for at least 20 s of mission time.

Then 15 questions, each with `PASS`, `LOOK` or `FAIL` and the numbers: is it the same checkpoint on both PCs, did the mission make it by itself, is it away from the start, did both die, had they walked on, did both load that one, did the clock go back to it, do both stand within 200 units of where they were, are they alive, can they walk, can they shoot, is `pilot.csv` equal for 20 s, did nothing part, did it happen only once, no script errors. One `FAIL` fails the run. `LOOK` is no failure, but the run proves less than it seems:

| Question | `LOOK` when |
|---|---|
| the mission made it by itself | the test script had switched off the mission's look for enemies and shooting (`TEST checks off`) |
| both died | both logs say the same death at the same time, but `pilot.csv` is missing or shows nobody with health 0 in the half second after it |
| nothing parted | only the check number parted, also when it does so in the first step after the load, about which the status says nothing; or the host never got the joiner's numbers after the load (no `sync = ok`), so nothing was compared |

Health in `pilot.csv` (OBSERVED, run 2026-12-23-06-42-20): 0 is dead, 2 is down and then rises by 10 every 250 ms.

When something does not work the run goes on with a stand-in, so that the rest still tells something, and the question stays failed:
- No checkpoint after 150 s: `cw3_checkpoint` asks for one.
- Nobody dies after `cw3_god 0`: `cw3_fail`.

The test script writes `script: TEST ...` into both logs. `no checkpoint yet: ...` says every 3 s what keeps the mission from saving (an enemy too close, somebody shoots, switched off, the mission is not trying). It moves the players into the zone when they are not there after 50 s (Dust to Dust) or 80 s (`TEST moved`), and after 40 s in the zone without a quiet moment it switches off the mission's look for enemies and shooting (`TEST checks off`, a `LOOK`: the load is proven then, the quiet moment is not).

For another mission: `node tools/pair.js checkpoint --map M --start S --script F.gsc --routes DIR --package F.zip`. `--script` puts any test script into both copies for one run and takes it away afterwards; it works with every goal of `tools/pair.js`, but only with `--package` or `--install`.

What the self-test covers: the recorded tour 21-03-08 played again (Berlin has to fail, three stops are not reached), the rules of `tools/when-idle.js`, whole runs with a stand-in for the runner, texts of four recorded runs, one put together from recorded lines, and 21 versions of that one with one thing changed: each has to give exactly the answers expected of it. The recorded two-PC game is one of them. Not covered: whether the test players find the way in Dust to Dust, and whether a quiet moment comes there.

## When only the check number parts
`src/sync.c` words it `first-diff at frame N (check number), nothing else differs`. `tools/pair.js` takes exactly this text as a warning: M5, the tour and the checkpoint test go on, and the report says `Warning, copy A: only the check number parted`. Every other `first-diff` is a failure: M5 is not reached with it, and a run ends when it stays for 60 s (a restart to the last checkpoint may repair it before that).
