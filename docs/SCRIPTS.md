# Our own mission scripts

`src/scripts.c` hands the game our scripts while it loads a mission. The game's files stay as they are.
The tools that make scripts: [GSC-IW5.md](GSC-IW5.md).

## Where they go
Next to `iw5sp.exe`:

| File | What happens |
|---|---|
| `cw3coop/scripts/maps/sp_ny_manhattan.gscbin` | used in place of the game's script `maps/sp_ny_manhattan` |
| `cw3coop/scripts/224.gscbin` | the same for a script the game stores by number |
| `cw3coop/scripts/224.cw3patch` | only our changes; the DLL puts them into the player's own script in memory (what a player gets, [LOADER.md](LOADER.md)). A `.gscbin` of the same name wins |
| `cw3coop/scripts/maps/anything_new.gscbin` | a new script; it loads when another script calls it (`maps\anything_new::main();`) |
| `cw3coop/scripts/maps/_cw3_main.gscbin` | loads with every mission although nobody calls it; its `main()` runs on `level` right after the mission's own `main()` |
| `cw3coop/gsc-names.json` | optional: a copy of `local/gsc-names.json`. The log then shows names where the game only has numbers. For our own tests, not for the release. Easier: the setting `names` = path of that file (`--set CW3_NAMES=<repo>/local/gsc-names.json` for `tools/pair.js`) |

- Only in a co-op session with `role = host` or `join`. Alone, the game uses its own scripts.
- Files are read again at every mission load, so a changed script needs no restart of the game.
- **Both PCs need the same files.** The log line `fingerprint` must be the same on both. It covers all files, the setting `script_dvars` and what `src/scripts.c` itself changes for scripts (`RULES` in that file: count it up with every such change).
- All our scripts together may have 256 KB of code.
- Test helper with `dev = 1`: `cw3coop/script-checksums.txt` holds the game's check number before each script of the last mission load. If the two PCs differ, the line before the first difference names the script. A different number with the same fingerprint means the **level files** differ (OBSERVED once).
- For a test in one copy: `CW3_DEV=1 CW3_SCRIPTS_SOLO=1` uses our scripts without co-op too.

## Own turn: player two does a scene after player one
`content/src/maps/_cw3_turn.gsc`, for ropes, climbs, slides and jumps. The mission ties player one to a pair of arms that plays an animation. With this piece player two gets his own pair at the same place and does the same a few seconds later. He alone sees these arms; player one sees player two's body come. While player one is on his way, player two sees player one's body and not his floating arms.

Tested only without the game (STAND-IN, `content/tests/turn.js`), in the shape of the scenes in `sp_payback`, `sp_berlin`, `rescue_2` and `castle`. How these tie player one was read in their scripts (OBSERVED).

```gsc
player_two_takes_the_rope()
{
    level endon( "cw3_over" );
    common_scripts\utility::flag_wait( "player_mount_rappel" );      // the mission's flag: player one takes the rope
    turn = maps\_cw3_turn::prepare( common_scripts\utility::get_target_ent( "player_rappel_node" ), "player_rig" );
    turn maps\_cw3_turn::plays( "rappel_1" );
    second = turn maps\_cw3_turn::plays( "rappel_2", 0.9 );          // up to the picture in which his feet are on the ground
    second maps\_cw3_turn::looks( 20, 20, 40, 40 );
    turn.with = [ "carabiner", "player_legs" ];
    turn.ropes = [ "rope" ];
    level.player2 maps\_cw3_turn::take( turn );                      // comes back when it is over
}
```

Call `take` when the mission begins the scene, before or up to half a second after it ties player one: from then on `_cw3` no longer pulls player two into player one's scene. Later works too, he is then taken out of it. It must not be called long before: whatever player one is tied to next counts as the scene.

| Call | |
|---|---|
| `turn = maps\_cw3_turn::prepare( place, arms );` | `place`: what the mission plays the scene at (a thing or a struct with `origin` and `angles`). `arms`: the name of the arms in `level.scr_model` and `level.scr_anim` |
| `step = turn maps\_cw3_turn::plays( scene, part );` | the next animation, `level.scr_anim[arms][scene]`. `part`: how much of it, 0 to 1; left out: all. Take the part in which the feet touch the ground, not the one at which the mission lets player one go: in `rescue_2` that is 0.865 and still 90 units up, he falls the rest. Player two is put on the ground |
| `turn maps\_cw3_turn::looks( right, left, up, down );` | he may look around that far, as in `playerlinktodelta`. Also for one `step` alone. Without it the view is fixed |
| `turn maps\_cw3_turn::seen_as( who, scene, place );` | player one sees a soldier with player two's body do `level.scr_anim[who][scene]`, as fast as the arms. It must be an animation for soldiers. `place` only if it is another one. Without this call he sees player two himself moved along, standing |
| `done = level.player2 maps\_cw3_turn::take( turn );` | does it. 1: he did it himself. 0: he was put beside player one, or it was not possible. With `thread` in front nobody waits |

Options, set between `prepare` and `take`:

| Option | Without it | |
|---|---|---|
| `turn.start` | `"wait"` | `"wait"`: `turn.after` seconds after player one was tied, not after the call. `"done"`: as soon as player one is let go. `"key"`: when player two presses use at `turn.spot`, not before player one has begun. `"now"`: at once, whatever player one does |
| `turn.after` | 3 for `"wait"`, else 0 | seconds that have to pass first, with every kind of start. They count from the moment player one is tied to his arms, up to two seconds after the call in some missions; with `"now"` from the call. Getting player two up first adds a quarter of a second |
| `turn.spot`, `turn.near` | where the animation begins, 100 | the place for the key and how near he has to be. Give a spot on the floor when the animation begins in the air |
| `turn.words` | "Press [use] to follow player one" | the line on player two's screen with `"key"`, only near the place where the key counts; `[{+activate}]` shows his key |
| `turn.words_far` | "Go to where player one was to follow him" | the line as long as he is farther away than `turn.near`. With `turn.near` below 0 there is no key and `turn.words` stands there everywhere |
| `turn.patience` | 20 | with `"key"`: seconds after player one is done, then he is put beside him |
| `turn.blend` | 0.3 | seconds in which his view moves to the arms |
| `turn.with` | nothing | list of names in `level.scr_model` that belong to the hands (legs, hook). Each plays the scenes it has; he alone sees them |
| `turn.ropes` | nothing | the same for what both see. A model of the mission instead of a name: that one is used, not removed, and left in its last pose. Stop its own loop first |
| `step.keys = 1` | off | he climbs with forward and back, as between the walls in `castle`: 0.5 to 1.5 times as fast, and at the marks `input_...` of the animation it waits for forward, 3 seconds at most |
| `step.repeats_until = "flag"` | off | this animation again and again until the flag is set, 15 seconds at most |
| `turn.tag` | the place itself | the scene is played at this tag of `place` |
| `turn.moves = 1` | off | `place` drives or swims: the arms are tied to it (DERIVED from the last jeep of `payback`) |
| `turn.ends_at`, `turn.ends_facing` | where the animation ends | where he is put at the end, and the direction in degrees |
| `turn.apart` | 1000 | farther than this from player one at the end: beside him instead |
| `turn.until = "flag"` | nothing | when this flag is set the mission can't wait: beside player one at once. `turn.stop = 1` does the same |
| `turn.limit` | 2.5 times the animations + 8 (and 15 for each `repeats_until`) | seconds for the way itself, then beside player one |

`turn waittill( "started" )` and `turn waittill( "done" )` are there for effects of the mission's own.

What it takes care of:
- From the call until he is back, nobody can hurt player two. Until his turn he walks around with his gun; if he falls more than 90 units he is put back where he last stood well (next section), because below may be a zone that fails the mission. The third fall within 10 seconds ends it: he is held where his turn begins, and with `"key"` it begins without his key. During his turn his gun is away. Afterwards he has the same gun, can be hurt, crouch and move. If player one still stands where he lands, he gets a free spot beside him.
- He is down when it begins: he gets up. He is far away: with `"wait"` and `"done"` he is put at the beginning, with `"key"` he has to come.
- He ends beside player one when he does not come, there is no firm ground, player one is far away or down and needs help, somebody takes the arms away, or it takes too long (2 minutes of waiting at most). If player one is in his next scene by then, player two shares it.
- Player one's arms, legs and hooks stay hidden from player two when the turn is over, because the mission may have hidden them too, and a script can't ask for that. When the mission shows or hides them again, it does so for both. When player two joins a scene of player one with the same arms, `_cw3` shows them to him. If the mission has hidden them for that very scene, the mission's file has to hide them from him again (`last_jeep` in `_cw3_payback`).
- No checkpoint is made from the call until he is back, see below. Nothing has to be switched off for it.
- Nothing waits for player two but the thread that called `take`. Don't let the mission's course depend on that thread.
- The mission fails: he stays where he hangs until the screens are black, then everything is removed. A restart begins from nothing.
- Only the sounds of the animation (`ps_...`) are played for him. What the mission hangs on other marks of player one's animation (flags, effects, the next part of the mission) does not happen a second time.
- An animation or arms that the mission does not have: the log says so, `take` gives back 0 at once and player two shares the scene as before.

If the file of a mission calls `maps\_cw3::join_ride` or moves player two by itself, it has to leave him alone while `level.player2.cw3_turn` is defined.

`node content/tests/turn.js --calls=payback` checks the calls of one mission's file together with this one. For tests of a mission, `stage( w )` in `content/standin.js` gives the stand-in models that play animations.

## Putting a player somewhere, and falling
Three functions in `content/src/maps/_cw3.gsc` for every script:

| Call | |
|---|---|
| `player maps\_cw3::set_down( spot );` | the only place with `setorigin` (`content/tests/rules.js` watches that). `setorigin` leaves a player his speed (OBSERVED in the exe, and in the run below), so this takes it away first |
| `fell = player maps\_cw3::keep_from_falling( ground, depth );` | in every step of a loop, `ground = spawnstruct();` before it. In the air and more than `depth` below the last place where he stood well: back there. 1: put back. 2: the third time within 10 seconds, now do something that ends it |
| `player thread maps\_cw3::stand_still( seconds );` | his keys do nothing for a while. What the others do for a 2: `payback` before the rope and `dubai` on the stairs |

He stood well when he was on his feet for a second, more than 40 units from an edge, not carried by a lift or a car, and not within 60 units of player one while that one is tied to something. Before he ever stood like that, the first place counts where he stood at all.

Why: in `sp_berlin` (run 2026-12-23-21-03-08) player two waited for the rope, ran over the parapet and was put back 398 times in 22 seconds. Each time he kept the speed of his fall, and a ledge outside, which he only fell past, had become his firm ground. OBSERVED. `content/tests/turn-berlin.js` plays the same way with the same speeds: 406 times with the old scripts, once with these; if he keeps running three times, then his turn begins. STAND-IN.

## Light and fog
The game gives each player a light and a fog of his own (`maps\_utility::vision_set_fog_changes` on a player). Zones (`trigger_multiple_visionset`) do it for whoever walks in, but scenes and start points write `level.player`: 30 places in Eye of the Storm, Blood Brothers, Down the Rabbit Hole, Iron Lady, Davis Family Vacation and Goalpost. OBSERVED in Eye of the Storm: player two saw a bright fog where player one had a dark hall. `same_light()` in `maps/_cw3` gives player two what a scene gives player one, and `take_light()` does it for whoever is put beside the other one. A mission script needs to do nothing. What the whole mission gets (`visionsetnaked`, `setexpfog`) counts for both anyway.

## Checkpoints
The game's script `maps/_autosave` (270) decides when a checkpoint is made. It knows two players. Read in its code (OBSERVED), for both players:

| How the mission asks | What has to be true | If not |
|---|---|---|
| **A** `autosave_by_name`, `_or_timeout`, `_stealth`, `_tactical`, and the triggers in the level | asked at once, after 1.3 and after 2.6 seconds. **Each player:** not down, half his health, no red screen, not in shellshock or blinded by a flash grenade; the first two times also: more than a tenth of the ammunition of one gun, not hitting, throwing or shooting. **Near either player:** no dog, no enemy in close combat or shooting at a player, no live grenade, no burning car. **For all:** nothing the mission has forbidden (`can_save`, `level.savehere`, `level.cansave`, `special_autosavecondition`, extra checks) | it tries again every quarter of a second. Nobody else gets a checkpoint until then. With `_or_timeout` it gives up |
| **B** `autosave_now`, `autosave_now_silent` | saved at once, asked one step and two seconds later. **Each player:** alive, not down, half his health, no red screen. `can_save` | **the checkpoint is lost** |
| **C** `_autosave_game_now_nochecks`, `_autosave_game_now_notrestart` | nothing, also with player two on the ground. Used by `castle`, `hamburg`, `sp_ny_harbor`, `sp_ny_manhattan`, `prague_escape` | |

What looks at player one alone:
- the tower in `sp_warlord`, the gun of the helicopter in `sp_payback`, the smoke marker in `paris_ac130`: about a thing only he can use
- the deadly falls in `dubai`: no checkpoint from then on, and the mission waits until player one hits the ground. It ends for both either way
- the last fight in `dubai` looks at nobody and always says yes
- the engine: it saves nothing while player one is dead (OBSERVED in the exe)
- the exceptions for `level.ac130gunner`: no mission sets it

What nobody looked at: player two's own turn. Who hangs on something, falls, drives or is far away from the other one is no reason either.

**What we add** (`may_be_saved` and what follows it in `_cw3.gsc`, called from the game's script through `content/patches/270.json`):
- No checkpoint while player two has his own turn, in none of the three ways. A checkpoint that was saved in the last step of a turn does not count either.
- **C** needs what B needs: both alive, on their feet, half their health.
- The last fight of `dubai` still decides by itself, but nobody may be down.
- A checkpoint lost by B because of player two's own turn is asked for again for 10 seconds, one lost by C for 60 seconds: at once when both are well and nobody falls, after the first 10 seconds only when every check of A passes. One lost by B because somebody is hurt or down stays lost, as in the game: a later moment may be a bad one (Stronghold, after somebody was seen). It never waits as A does, because no other checkpoint is made while A waits.

This only asks how things are and changes no setting. So nothing has to be put back, also not when one turn follows another, a player dies in one, or a checkpoint is loaded. The first checkpoint of a mission comes while both are held in the opening scene: that is no turn, it is made as before. In Spec Ops, which loads the same script, everything is as the game has it.

**A player who is dead when a checkpoint is loaded** comes back alive: none is made while somebody is dead or down, and with it come back his health, his guns and our scripts as they were, also the one that waits for his death. OBSERVED once on two real PCs (Dust to Dust, player two had bled to death). The way it was before this change, C could have saved a player who was bleeding: he would have come back lying there, with the seconds he had left (DERIVED).

All of it STAND-IN: `content/tests/checkpoints.js` with the game's own script, and the foot of the slope in `content/tests/turn-payback.js` with the mission's.

## Going on after the game was closed
A checkpoint lives in the memory of the running game. For the next evening there are the game's own start points. The `main()` of each mission's own file names those where two can go on, each with the flag that the mission raises when it gets there: `maps\_cw3::can_begin_at( "elevator", "lobby_yuri_to_elevator" )`.

- `follow_parts` in `_cw3.gsc` waits for these flags and writes map and start point into `cw3_part`, never back to an earlier part. Begun at a part, that one counts at once. The flags come from the mission and not from the game's list of start points (`maps/_load`), because in many missions the function behind a start point ends at once and would say nothing.
- `src/parts.c` reads that twice a second and writes it into `cw3coop/parts.ini`, on both PCs, so either of them can host the next time.
- A mission that is won is taken out as soon as the game says so (`waits_for_the_win`, the game's own `nextmission`), and again when its end has come (`src/saves.c`). The Prologue has the map of Persona Non Grata and must not touch its part; `launch_is_prologue` says which one runs, because the game's own setting is 0 again in the step of the win. In Dust to Dust there are more than four minutes of credits between the two, and who closed the game in them was offered the last scene again (OBSERVED 2026-12-25; since then gone 1.3 seconds after the win, run 2026-12-25-18-42-00).
- The launcher offers it (`setup_part`) and gives `start = …` to `cw3.ini`. Only what stands in `src/parts.h` is ever offered or written.
- Only start points that two copies have really played on from are in the list, for a minute or more or to the end of the mission, with both of them moving. (The bank of Eye of the Storm was in it until 2026-12-25 although player one cannot move there.) The flag has to come where the start point begins: raised earlier, Continue skips what lies between; raised later, it sends the two back.
- `src/launch.c` asks `parts_again` when the line has dropped and the partner is back: the mission begins at the last part of this run, where it was begun when no part was reached, and not at all when it is won. The start point in `cw3.ini` (Continue) counts for the first start only: who picks that mission again gets its beginning. To add one: a line in the mission's file, a line in `src/parts.h`; `content/tests/parts.js` checks that both agree and that the game has the start point and the flag.

STAND-IN: `content/tests/parts.js`, `src/test/test_parts.c`, `test_saves.c`, `test_setup.c`. OBSERVED 2026-12-25 with two test copies: the real launcher, Host, both to the top floor of Dust to Dust, both games closed, Continue and Join: both began at the top floor, no difference between the games (28 checks). And played from the top floor to the credits, both copies wrote down the restaurant, the falling restaurant and the last scene within a second of getting there.

A change to one of the game's scripts goes into `content/patches/<number>.json`: `inserts` puts new instructions at the start of a function, `changes` puts some in place of a few that are there. `take` is written as `node tools/gsc/gsc.js disasm` shows it, has to be there exactly once, and may name a function of the same script.

## What the game refuses
A script error does not stop a script: the command is skipped, or the value is `undefined`, and the next line runs. So a wrong line can look fine and do nothing. The first one found: `pulled++` in `_cw3_dubai::pulls_free`, 330 errors in one run, and player two never got free.
`content/standin.js` raises the same errors, and a test with one of them in our scripts fails. All of this is OBSERVED in the code of the exe, unless it says something else:

| | Allowed | Else |
|---|---|---|
| `++` `--` | whole numbers | error, the value stays. `x += 1` works for both kinds |
| `%` `&` `\|` `^` `~` `<<` `>>` | whole numbers | error |
| `/` | the result always has a fraction, also of 4 / 2. By zero: error | |
| `+` | numbers, vectors, text with text or a number or a vector; a translated text (`&"..."`) never | error |
| `<` `>` `<=` `>=` | two numbers | error |
| `==` `!=` | two of a kind; number with number; `undefined` with `undefined` is 1. Lists never | error |
| `if` `while` `!` `&&` `\|\|` | numbers. Not text, not an object, not `undefined` | error, **and the code inside runs**: the jump over it is not taken. A `while` goes on for ever |
| `.size` | lists, text, and 1 for any object | error |
| `[ ]` | lists with a number or text; text and vectors with a number | error |
| a thing that was removed | reading a field gives `undefined` | writing a field or a command on it: error |
| `notify` `endon` `waittill` | on an object, with a name that is text | error. `waittill` does not wait then |
| `wait` | 0 goes on in the same step, more waits one step at least | `undefined` or below 0: error, **it does not wait** |
| `switch` | whole numbers and text | error |
| `isdefined( x )` | does not hide errors inside `x` | |
| a script function | with too few arguments the rest is `undefined` | too many: error (DERIVED) |
| commands of the engine | the number and kinds of arguments in `content/commands.json` | error, skipped |
| fields of the engine | `health`, `maxhealth`, `count`, `threatbias` and others: whole numbers. `origin`, `angles`: vectors | error, not set |

Numbers with a fraction where nobody expects them: what `abs`, `min`, `max`, `clamp` and `/` give, and everything they were added to.

- `content/commands.json` is made by `node content/commands.js --make` (two minutes, needs the index of `tools/re`): it follows every way through each of the 1069 commands in the exe and notes which arguments, and which number of them, lead to an error on all of them. (`linkto` takes 1, 2 or 4, not 3.) `node content/commands.js setorigin` shows one. Where the way is not clear it allows the argument, so it can miss an error but does not invent one (DERIVED). More than 8 arguments are not followed and always allowed. Of 1058 kinds of calls (a command with so many arguments) in 890 of the game's own scripts it refuses 4 by their number: `getent`, `vehicle_teleport` and `vehicle_setspeed` with 1, `linkto` with 3. For `vehicle_teleport` the exe was read again: it does need 2, so that is a slip of the game's own.
- `content/tests/strict.js`: the stand-in raises these errors. `content/tests/types.js` reads all our scripts without running them and finds the same in lines that no test plays, as far as a kind is plain to see. An argument that a caller leaves out counts as `undefined`, unless the function asks `isdefined` about it. A field that was never set it does not see.

## What scripts can use
- `logprint( "text", more, ... );` writes a line `script: ...` to `cw3coop.log`.
- `getdvar( "cw3_..." )`: every setting that starts with `cw3_`, and `coop`, `specialops`, `start`, `a10_strike_controls` and `vision_set_current` (below). Others only if a script of this mission wrote them (next point), if the game allows them in co-op, or if they are in our setting `script_dvars = name,other*`.
  **Both PCs must have the same value**, else the two games drift apart. The log shows each value a script got; of a setting that is not one of those named here the first five values.
- **What scripts write, they can read back.** As the game has it, `setdvar` makes a setting that co-op hides, also from the script that wrote it a line before. The lift in Dust to Dust writes its speed `"0.2"` to get a number back, got the text instead and never moved (OBSERVED: script errors). Now a setting that the program itself does not know (a text with the flag `0x100`) is there for scripts from the moment a script of this mission has written it with `setdvar` or `setdvarifuninitialized` (STAND-IN: `src/test/test_scripts.c`, `content/tests/settings.js`; not yet seen in the running game).
  - **Equal on both PCs**, because both run the same scripts. What an earlier mission left behind, or a game played alone, does not count: it is empty until it is written, and `setdvarifuninitialized` writes over it. A value that somebody typed into the console of one PC, or put into its `commands.txt`, does not count either: before a script reads the setting and before a checkpoint is written, the scripts' own comes back, and the log says so. A restart begins with none. A checkpoint keeps them with their values; what was written after it is empty again. For that they get the flag `0x40` only while the checkpoint is written.
  - One setting should outlive the way back to a checkpoint: `player_died_recently`. Alone, on the two lower difficulties, no enemy throws a grenade for 70 or 30 seconds after a death. In co-op that break has never been there, and it still isn't: the checkpoint has the 0 (DERIVED: `maps/_load` 3582 to 3608).
  - **Alone** nothing of this happens. "Resume Game" after a mission for two leaves the settings as they are.
  - **Empty on purpose** (`UNSEEN` in `src/scripts.c`): `breach_requires_friendlies_in_position` (empty, the squad is brought to the door; with `1` only who stands there takes part), `pip_enabled` (the small picture in the gunship is made for player one only), `scr_zodiac_test` (always 1 in Hunter Killer; empty, player one is told how to drive the boat and shoot from it) and `aa_*` (statistics, nothing depends on them).
  - **The program's own settings** stay hidden also when a script writes them: they can differ between the PCs. Four that scripts know have the flag `0x100` as well, `prologue_select`, `solo_play` and `player_view_pitch_up` and `_down`, but none of them is a text (OBSERVED: 23DC91, 29DB52, DD03, DD39). **Spec Ops** missions go on getting nothing.
  - If one of the six places in the program does not fit (five for this, and the one that reads), all of this is off, the log says so, and the `fingerprint` is a different one.
- **Zones: whoever stands in a zone is noticed in the very step in which a script puts it back to its place** (`trigger_on`). To switch it off again in the same step, after a `waittillframeend`, comes too late (OBSERVED, run 2026-12-26-11-20-33, under the docks of Eye of the Storm). A zone that the mission may not switch on yet gets another `realorigin` before the mission does it, see `water_behind_us` in `_cw3_prague.gsc`.
- When a script asks for a setting that co-op hides, the log says so once.
- **Why a mission failed: `ui_deadquote`.** The game's own screen after a fail is not shown to two. The mission writes the name of its text into this setting in the step in which it fails, and `maps/_cw3` reads it in that step and writes its own words over the black on both screens (`why_it_failed`, `words_for`; for a death `who_is_dead`).
  - **Equal on both PCs** by the point above, so it is *not* on the list of names that are always there: that would show what one PC alone has in it, from a game played alone or typed into the console. OBSERVED in `iw5sp.exe`: the program never makes this setting, it only looks it up in two places (`52637`, `1233C0`), and the menus only read it. So each value comes from a script. The quote about war after a death is chosen by a script too (`maps/_quotes`, with `randomint`), the same on both. STAND-IN: `src/test/test_scripts.c`, `why_a_mission_failed`.
  - **Read it in the step of the fail only.** At other times an old one may stand there: after a hit in the gas, for example, or a hint for a death that did not come. With a death first `waittillframeend`: the game writes the cause in the same step, maybe after our script has heard of it. DERIVED.
  - **All 84 names** that the campaign's scripts can put there have words. 16 of them only say how player one died. `content/tests/general.js` has the list. A name without words gives "Mission failed." and stands in the log: `over: the mission failed (THE_NAME)`.
  - **Without a name** in the game: too slow with the use key in the river (Persona Non Grata), the fall in the hotel and the helicopter beside the lift (Dust to Dust), the guards in the car at the end of Bag and Drag. Each is told by what the mission has set at that moment. DERIVED.
  - **The robot of Persona Non Grata** is the one fail that a mission writes on the screen itself, but on player one's alone (`ugvinvul` in `maps/intro_maars` runs on him). So we write only for player two. DERIVED; STAND-IN: `content/tests/play-intro.js`.
  - **The parachute of Stronghold** can't fail. The game has a script that ends the mission when it hits something (`parachute_crash_watcher`), but nothing calls it. The messages `end_parachute` and then `end_parachute_crash_watcher` come at each good landing, about 5 seconds after the start: never take them for a crash. DERIVED; STAND-IN: `content/tests/general.js`.
  - **Not told:** who falls too far behind in Return to Sender, or does not get into the jeep, is shot by the mission a moment before it says why. If the first bullet kills him, both read "Player one is dead." DERIVED.
- `vision_set_current` is the name of the colours that the whole mission has. Only the game's scripts set it: each change of the colours for everybody does, a zone that colours one player does not. A mission reads it before a flash or a drone and goes back to it afterwards. As the game has it, a script in co-op gets nothing, an empty name does nothing (`6D480`), and the flash stays: after the torch in Hunter Killer both saw white for about 36 seconds (OBSERVED). After the drone on the roof of Black Tuesday the pilot's picture would stay black, or glaring after a shot, until the helicopter (DERIVED).
  - **Equal on both PCs.** It is empty when a mission or a restart begins, and a checkpoint has it: in co-op `src/scripts.c` gives it the flag `0x40`, and the game does the rest (DERIVED, docs/re/COMMANDS-DVARS.md). Before, it stayed from one mission to the next, also from one played alone. The name stands nowhere in `iw5sp.exe` (OBSERVED).
  - **One place still gets nothing:** `vision_set_changes` in `maps/_utility`, when a player walks into a zone. It takes the name for the colours *he* has. With a name there, whoever comes out of 15 Broad would keep the colours and the fog of the house in the street, because both zones at the door take 2 seconds: a fault that the game has when played alone (STAND-IN, `content/tests/colours.js`).
  - **Spec Ops** missions go on getting nothing, as the game made them.

## What the log tells
| Line | Meaning |
|---|---|
| `scripts: ours: maps/x, 123 bytes, hash ...` | the game took our file |
| `scripts: ours: 224, 166 bytes of changes to the game's script, hash ...` | the game took its own script with our patch in it |
| `scripts: 224.cw3patch is not used: ...`, status `script_patch` | the patch does not fit the game's script on this PC. A campaign mission is not started then (next line); a Spec Ops mission runs with the game's own script |
| `scripts: THE MISSION ENDS HERE: ...`, status `scripts = stopped: ...` | one of our scripts cannot be used. The load ends, back to the menu; both players are told, this one also what to do ([LOADER.md](LOADER.md#script-patches)) |
| `scripts: maps/x was not needed by this mission` | nobody asked for it: check the name |
| `script error: precacheitem( "fnfiveseven" ) in 228 (maps/_laststand)::main +0xa4` | a command failed: which one, what it was called with, and where. It gives `undefined` and the script goes on. Each place is written once |
| `status: script_errors = 12 in 2 places: 11 x ...; 1 x ...` | how often each place failed so far; `none` after a load without errors. Told again when the number has doubled or after a minute |
| `scripts: 12 script errors in 2 places in this mission:` | the full list, when the next mission loads or the game ends, if anything failed more than once |
| `scripts: THE GAME STOPS: ...` | a script calls something that does not exist. The game shows a message box and ends |

Without the name file the first line reads `_func_0128( "fnfiveseven" ) in 228::main +0xa4`. `node tools/re/re.js script 0x128` names the command, and with the
name file `node tools/gsc/gsc.js disasm` shows the script. A value of the wrong type is shown as `undefined`: the game has thrown it away by then.

Console, only with `dev = 1` and outside co-op, once a mission was loaded: `cw3_script_dvar <name>` logs what a script would read in co-op.

## The two errors at every level start (solved 2026-12-23)
A failing command only skips itself: the next instruction of the script runs (`25C6B0` jumps to `2612EF`, OBSERVED in the code).

| | `_func_0128` = `precacheitem( "fnfiveseven" )` | `_func_00bb` = `setsaveddvar( "ufoHitsTriggers", "0" )` |
|---|---|---|
| Where | `maps/_laststand::main` (script 228) | `maps/_load::main` (script 183) |
| Wrong argument | the first: no such weapon is loaded. The pistol is in `common_specialops.ff`, which campaign missions do not load (OBSERVED, `tools/ff`) | the first: no such setting. The name is nowhere in `iw5sp.exe` (OBSERVED) |
| Refused at | `1515D3`: the weapon lookup `F9B0` gives 0 | `158082`: `Dvar_FindVar` gives 0. A setting without flag 40h would fail too (`15808C`) |
| What was missing | nothing in Black Tuesday: we give the downed player `usp`. A mission without a pistol of its own choice would leave him without one | nothing: no other script or code reads it. DERIVED: a leftover of the developers' free camera |
| Who shows it (OBSERVED) | only co-op in a campaign mission: revive is off in the campaign, and Spec Ops has the pistol | every mission. With the game's own scripts and no co-op, 10:45: `sp_ny_manhattan` and `so_ied_berlin`, this error and no other. Also co-op Spec Ops, 06:12 |
| Fix | `_laststand` asks `maps/_cw3::downed_pistol`, which registers the pistol we chose (`content/patches/228.json`) | `src/scripts.c` adds the setting when a co-op mission loads. Outside co-op nothing changes, because settings with flag 40h go into saved games |

Any other missing weapon or setting is still an error in the log, also a `coop_incap_weapon` that the mission does not have.

Pistols the campaign missions carry (OBSERVED, `tools/ff/ff.js assets --type weapon`, silenced ones and special versions left out):

| Has `fnfiveseven` | Another one is needed |
|---|---|
| warlord, london, innocent, paris_a, paris_b, hijack | `usp`: ny_manhattan, payback, hamburg, paris_ac130, berlin, rescue_2, dubai. `glock`: ny_harbor, prague, prague_escape, castle. `deserteagle` or `mp412`: intro |

Tested 2026-12-23 10:49, two copies in Black Tuesday with both fixes (run 10-49-09): `script_errors none` on both through loading, each player down and revived once, both down, and the restart. 1228 steps without a difference. Also `none` in five other missions (run 2026-12-23-21-03-08). OBSERVED. Not tested: Spec Ops with the changed script 228.

Still open, from an older run (06:03, `sp_ny_harbor` in co-op): `linkto` fails in `maps/_laststand::laststand_revive_ents_manager` +0x78. It ties the revive marker to `tag_origin` of the player. DERIVED: a player without a body model has no such tag, so a mission where we give the players no body has no working revive marker.
