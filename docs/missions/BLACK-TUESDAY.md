# Black Tuesday (sp_ny_manhattan): player two

**Seen in the game:** two people played it for eight minutes on two PCs, down the street and into the stock exchange; two test players many times, and once for about a minute on the roof (start point `jammer`). The helicopter ride and the end, with the change to Hunter Killer, were seen with two test players on 2026-12-24. Not seen: the ways between the start points (see Open). Details: docs/PROGRESS.md.

The campaign only looks after player one. Our script makes player two a soldier next to him. Both PCs run it in the same step.

| File | What it is |
|---|---|
| `content/src/maps/_cw3.gsc` | our script, readable |
| `content/patches/224.json` | one call inserted into the game's script 224 (`maps/_coop`): `maps\_cw3::main();` first in `main` |
| `content/build.js` | compiles, checks, patches the player's own copy of 224 and installs |
| `content/tests/manhattan.js`, `play-ny_manhattan.js`, `general.js` | play the scripts in a small stand-in for the game (`content/standin.js`) |

```
node content/build.js                      compile and check only
node content/build.js --install [folder]   into <test copy>/cw3coop/scripts (no folder: every copy in local/game.json)
node content/build.js --remove [folder]
node content/test.js --only manhattan [--log]
```

The build refuses a 224 that is not the version the patch was made for, a call to a script function or command that does not exist, and a folder inside a Steam library. The changed 224 is never stored in the repo. `src/scripts.c` loads the files, only in a co-op session. Do not name the script `_cw3_main`: that name is started by the mod itself.

## What it does

| Part | How |
|---|---|
| Revive | the game's own Spec Ops revive (`maps/_laststand`), switched on with `level.laststand_type = 1`. Hold use at the downed partner. Both down, bled out or dead: the mission fails for both and `src/saves.c` restarts it |
| Body | player one `body_delta_elite_assault_aa`, player two `..._bb`, each with a head. All of them are in the mission's own files |
| Hands, weapons | the same hands, weapons and ammo as player one for the first 10 seconds, then each keeps his own |
| Place | a free spot 48 to 96 units from player one: clear line, floor at the same height, not at a roof edge. No room: the same spot, with both bodies hidden |
| Teleports | player one jumped more than 300 units in one step: player two is fetched as soon as player one stands |
| Lost | more than 3000 units apart for 8 seconds: player two is fetched |
| First street | it is 4500 units long. While the host stood still at the start, player two was taken back to him from the exchange again and again. Now whoever is more than 1500 behind is put next to the one who is ahead, player one too, in front of the exchange and at the crossing. Not while he is down: his partner can walk back. STAND-IN only |
| Scenes | player one is tied to `level.player_arms`: player two shares his camera, can't be hurt or act |
| Rides | player one is tied to something else (Hind): player two rides along, can look around and shoot. In the helicopter at the end he has [a place of his own](#the-helicopter-and-the-end) |
| Drone | nobody is moved while a player steers it |
| Intel | removed: whether it was found is known to one PC only, the games would drift apart |
| Checkpoints | the mission's own, for both, when both PCs can load them (`cw3_checkpoints`) |

Start points: `Manhattan Skip Briefing` starts on foot. `Intro` is the opening, see the next part: with Host, after the Prologue, with Switch in the launcher and with `cw3_next` the mission begins there.

## The opening in the crashed car
**On for everybody since 0.5.9.** OBSERVED with two copies (run 2026-12-24-20-16-59): player two sits in the car, looks round and sees Sandman, then is beside player one on the street; both held use and stood on the street 1.2 s later; after a failed mission it began on the street. STAND-IN: `content/tests/play-ny_manhattan.js`, `src/test/test_launch.c`. The film before the mission is not touched.

To begin on the street: `opening = 0` on the host's PC. The launcher writes cw3.ini anew at every start, so for a test it is `--set opening=0` for the launcher and `--set CW3_OPENING=0` for `tools/pair.js`. The partner's PC needs nothing. `start = ...` goes first.

| Second of the scene | Player one, as in the game | Player two |
|---|---|---|
| before 0, about 4.5 s, black until 4, clear at 9 | black | black |
| 0 to 21 | wakes in the back, is cut loose, climbs to the upper door and kicks it open (21) | in the driver's seat. He turns all the way round: Sandman works above him, player one climbs past behind him, the street through the windshield |
| 21 to 32 | looks out of the car: helicopters, missiles, the hit (32) | the sky and the houses through the open door, Sandman. The hit shuts the door |
| 32 to 36 | jumps down (34) and lies behind the car | Sandman above him, who gets ready to leave |
| 36.2 to 37 | | black for a moment, then outside, 48 units to the right of player one's place |
| 37 to 46 | gets a magazine from Sandman, loads, stands up | sees Sandman jump down and throw it, and the street. No gun, as player one |
| 46 | free | free beside him, with his weapons |

- **Why this seat.** DERIVED from the animations and the model of the car (positions of all bones, the views drawn from there): the car lies on its left side. The driver's seat is at the bottom, the dead soldier (`humvee_deadguy`) is in it with his head against the ground. His own eyes would see the steering wheel and the dashboard. 15 units from them, in the middle of the seat, all of the above is in view. Player two does not see the dead soldier; player one does, and player two himself is hidden from him, as in every scene. The passenger's seat is Sandman's, player one climbs through the right one in the back, the left one there is his.
- **Why he goes outside.** From second 35 on everything happens behind the floor of the car. From inside he would look at nothing for 10 seconds.
- Player one's arms and rifle are there for player two without a body; his legs are hidden from him, because the mission leaves them in the car.

**Skipping.** Both hold the use key for one second. A line on each screen says so for the first 20 seconds; after that it comes back as soon as one of them holds it: he reads that he is waiting, the other one that his partner wants to skip. One alone changes nothing. The script then sets `cw3_skip` on both PCs, and the host's `src/launch.c` runs `fast_restart`, which takes the partner along. That loads nothing: 1.3 to 1.5 s in Iron Lady (OBSERVED), against 9 to 12 s for starting the mission anew, 41 to 65 s when the files are not in memory.
**Starting again:** the setting `start` becomes `manhattan skip briefing` one step (0.05 s) after the level has loaded. Not earlier: at the end of the step in which it loads, `maps/_load` (`handle_starts`) writes its list of all start points into it, and with that list a new start begins at `Intro`, without our opening and without the key (STAND-IN with the game's own `handle_starts`; such lists stand in the logs of other missions, OBSERVED). So whatever starts the level again, also a failure before the first checkpoint, goes to the street. The opening comes back only when the mission is hosted again.

Settings: `cw3_god 1` on both PCs before the level starts: nobody can be hurt (for long tests). The script writes its steps to the mod log as `script: player two: ...` and the last one to `cw3_player2`.

## The helicopter and the end

**What fails the mission.** On the way nothing has to be shot down. OBSERVED in the scripts: in front of the last building both helicopters stop, and the enemy has to be hit **once within 5 seconds**, by anybody and with any gun. If not, player one's helicopter can be lost from then on, rockets come, and one or two seconds later it goes down. Until then a hit still wins. `--god` protects the players, not the helicopter: OBSERVED in run 2026-12-23-22-33-42, 16 times, always there, because the test players did not shoot at it.

**Player one** has the gun of the right door. It is his in co-op as well, needs no bullets and does not get hot. A run counts no shots for him, so `shots=0` says nothing; `fire=` counts the seconds with the key down.

**Player two** stands in the middle of the cabin behind that gun with his own weapons, and may crouch. There is no second gun, and in the last fight the enemy is on the right. From the helicopter's model (DERIVED): he sees and shoots out of the open door 40 degrees to the left, 45 to the right and 30 down, and has 22 units to the closest soldier. Before that he stood in a soldier, with the door post straight ahead.

**After the hit** our script protects the helicopter: a rocket that was still in the air could end the mission in the middle of the last scene. Both see that scene from the same place (51 s until it fades), 5 s to black, 4 s black, then the game itself starts Hunter Killer. No credits and no film come in between.

Seen in the game on 2026-12-24: the end, a hit by player two, his place for the whole ride (docs/PROGRESS.md). `cw3_pilot_shoot` (docs/TESTING.md) lets the test players win it.

## Findings

- OBSERVED (`tools/ff`): `body_delta_elite_assault_aa` is in `ny_manhattan.ff`.
- OBSERVED (`tools/ff`): `fnfiveseven`, the usual pistol of a downed player, is not loaded in this mission. We use `usp`.
- OBSERVED (scripts, stand-in): on Recruit the game has no `player_downed_buffer_time`. The first down would be a script error and nobody would go down. Our script sets it to 2 seconds, as on Regular.
- DERIVED (code at D4E0): the shell shock `laststand_getup` is missing here, the game falls back to `shock/default.shock`.
- OBSERVED (models): the mission bodies lack 4 bones of the multiplayer body (`pelvis`, `torso_stabilizer`, `back_low`, `back_mid`). Most player animations turn the back by `torso_stabilizer`. Without them his upper body leaned over. `src/bodies.c` gives both bodies the missing joints (84, before 80), and he stands straight and aims. OBSERVED (pictures, run 15-38-55).
- OBSERVED (level file, pictures): pale blocks that belong to the map lie hidden inside the crashed Humvee behind the start, the car itself does not belong to the map. Only the intro puts the car around them. At every other start point our script does it, or they hang in the air. The knife and the rifle of the intro are hidden there.
- The open street in front of the exchange, until its guards are dead: after 3 seconds a rocket, then 10 damage every 0.1 s until the player is out. Who comes to help a downed partner is spared while he lies there, then both have 3 seconds. STAND-IN only.
- When player two plants the charge at the jammer, he gets both hints (set it off, switch to the detonator) and player one gets none. STAND-IN only.
- The stairs behind the roof, during the drone part: one there for 10 seconds is brought back to the other one. Both there for 10 seconds: the mission fails, as when one plays alone. Since 25 December both read the mission's "Turn back" from the first moment; before, nothing announced it, because the mission's own watch is ended for two. When player one shoots at the helicopter with his rifle, the mission tells him for up to 30 seconds to use the drone; that line gives way to "Turn back". When the fight is won in the last half second, nobody fails any more. Who steers the drone does not count as gone. STAND-IN only (`content/tests/manhattan.js`).

## Checked

- STAND-IN: `content/tests/manhattan.js` and `general.js` pass, with the game's own `_coop`, `_laststand`, `_gameskill`, `_hud` and `_utility` scripts taken from a test copy: start on foot, ride from the intro, teleport, tight places, down, revive, both down, bleeding out, drone, Spec Ops and single player untouched. The stand-in's walls, floors and weapons are simple; it proves the logic, not the look or the engine.
- OBSERVED in the running game, two copies over 127.0.0.1, start point `Manhattan Skip Briefing` (script version 3960a058, runs of 05:51 and 06:01 in docs/PROGRESS.md): both PCs load the script; player two gets hands, 3 guns and the same ammo, stands 48 units beside player one, walks, shoots and reloads. 437 seconds of mission time in the first run. In the second run both PCs started with the same check number, and after a restart of the mission the script set player two up again.
- The two script errors of those runs came from the game's own scripts and are gone (docs/SCRIPTS.md, "The two errors at every level start").
- OBSERVED (pictures): each player is drawn on the other's screen with body, rifle and name.
- OBSERVED: each went down and got up again; both down or one dead restarts the mission for both (docs/PROGRESS.md, 06:25 to 06:45).
- Not seen in the running game yet: the opening (`local/turns/manhattan-opening.gsc`; whether the view limits, the hidden soldier and the line over the black screen are right, and whether sounds go on after skipping), a teleport.

## Open

- The host who stands still in the first street: `local/turns/ny_manhattan-two.gsc`, stop `Manhattan Skip Briefing`.
- Never seen in the game in one go: 15 Broad to the exchange (flashbang room, Tiffany's, the wall, the lobby), trading floor to the roof, and boarding the helicopter on foot. Read line by line for two people: nothing there shuts one of them out or stops the mission, and every part can be walked back too, to help a partner (DERIVED from the scripts and the level's walls).
- The front vehicle of the first street can stand still for good when the second player steps in front of it right after the first. Nothing waits for it. DERIVED.
- The drone was seen with both players in run 2026-12-24-04-22-46: each called it, and each had the normal picture again after it.
- Player two starts 48 units beside player one; whether that spot is good at every teleport of the mission needs a walk through it.

Sources: placing is adapted from mw2_enhanced v1.7.5 (MIT, `content/THIRD-PARTY.md`). Everything else comes from the game's own scripts.
