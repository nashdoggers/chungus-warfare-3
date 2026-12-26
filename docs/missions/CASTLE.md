# Stronghold (castle): two players

**Verdict: works with our script.** Without it the guards would see player two from far away and give both away, and one of the two could be locked out by a door. Seen in the running game: 85 seconds of two test players in the cellar at `into_wet_wall`, no script error, no difference (run 2026-12-23-21-03-08). The climb did not begin, and nothing else has been seen. OBSERVED means read in the game's own files or seen in that run, READ means only read in its files, STAND-IN means played offline with our real scripts and the game's (stealth, revive) in a copy of the stand-in from `content/test.js`, DERIVED means concluded from code, GUESS means not checked.

Script: `content/src/maps/_cw3_castle.gsc`, in addition to `maps/_cw3`. The climb between the walls and the jump use `maps/_cw3_turn` (docs/SCRIPTS.md, "Own turn"). Tests: `content/tests/castle-berlin.js`, `content/tests/turn-castle.js` and `content/tests/play-castle.js` (the clock at the truck, with the game's own checkpoints, and the cart in the kitchen).

## How it goes

Price and Yuri come down by parachute at night and sneak through ruins, a motor pool and under a platform to a security office. Through the office into a dark prison, a fight by the light of flares, out under a bridge: a charge, a climb along the scaffolding, up between two walls, down into a kitchen. Kitchen, halls, inner courtyard, then Price blows up the bridge, a jump down to it, a fight in the outer courtyard and a ride in a truck off a cliff. The game goes on with `sp_berlin`.

| Start point | Where player one starts |
|---|---|
| `intro` (used when none is given) | in the air, 13143 -1640 2129 |
| `ruins` | 4358 -2730 522 |
| `courtyard_activity` | 2994 -1500 395 |
| `platform_crawl` | 92 -2226 -1 |
| `security_office` | 272 -312 79 |
| `prison_battle_start` | 672 73 100 |
| `prison_battle_flare_room` | -42 162 -308 |
| `bridge_crossing` | 144 432 -280 |
| `destroy_wet_wall`, `into_wet_wall` | 391 2682 20 |
| `kitchen_battle` | 614 3144 507 |
| `interior` | 772 3898 -232 |
| `inner_courtyard` | 231 4159 224 |
| `bridge_explode` | -1001 1946 368 |
| `courtyard_battle` | 306 1640 96 |
| `escape` | in the truck |
| `cliff` | in the truck, before the edge |

They move player one only; `_cw3` puts player two beside him. The map has two player starts, 6149 -2799 1232 and 11264 -8664 1228, both in the open landscape and used by nobody. OBSERVED.

## What player two gets

| | Name | Where |
|---|---|---|
| Body of both | `body_price_europe_assault_a` | `castle.ff`, OBSERVED |
| Head of player one, player two | `head_russian_naval_a`, `head_russian_naval_b` | `castle.ff`, OBSERVED |
| Hands (hands in scenes) | `viewhands_yuri_europe` (`viewhands_player_yuri_europe`) | `castle.ff`, OBSERVED |
| Guns | `mp5_silencer_reflex_castle`, `p99_tactical_silencer`, frag and flash grenades | copied from player one |
| Pistol while down | `p99_tactical_silencer` (`fnfiveseven` is not loaded) | `castle.ff`, OBSERVED |

There is no body of Yuri in the files: the mission never shows him. Price's is the only friendly one; the others are guards (`body_henchmen_*`) and prisoners. GUESS: the Russian heads fit its neck.

## What is in the way, in order

| # | Problem | Our answer | |
|---|---|---|---|
| 1 | In the flight and the landing player one hangs on two sets of hands that only the mission knows, without a gun, and can't be hurt | the hands are found by name, player two shares the camera; no gun, not hurt until both stand | STAND-IN |
| 2 | **Only player one is set up for sneaking.** Player two would be seen from 8192 units, and the shadow zones would hit a script error with him | the same setup for him | STAND-IN, with the game's stealth scripts |
| 3 | **The security office:** the first one in closes the door and a wall behind it. The same at the cage and at the prison's exit | who is on the wrong side is put next to the other one, in both directions | STAND-IN |
| 4 | In the dark prison only player one is hard to see (100 units) | the same number for player two | STAND-IN |
| 5 | Some moments hide player one from the enemies (knife in the motor pool, the armored car on the bridge) | player two too, unless one of them is down | STAND-IN |
| 6 | The climb along the bridge moves only player one | player two rides along; his gun works | DERIVED |
| 7 | Knife and bomb: scenes for player one, often one right after the other | found by name, player two shares the camera and stands beside him afterwards | STAND-IN for the logic |
| 8 | The climb between the walls and the jump to the bridge move only player one | player two does both after him by himself, see below | STAND-IN |
| 9 | The truck has one seat | both have the same seat, player two can shoot. Whoever is down gets up when it starts | STAND-IN |
| 10 | In the truck the mission protects only player one, and nobody could be revived | from getting in to the end nobody can be hurt; revive is off | STAND-IN |
| 11 | The last jump and the parachute | shared camera; player one has to press use within 2 seconds, else both start again | STAND-IN for the logic |
| 12 | **The clock at the truck** (35 seconds, from 22 seconds after somebody is in the outer courtyard). The checkpoint from before this fight waits while one is down. After a late revive it would be made with seconds left, and every try from it would fail | no checkpoint from 10 seconds after the clock began until somebody is in the truck; what waits is made there | STAND-IN |
| 13 | **The cart in the kitchen** rolls to the way to the stairs and stops there, 933 3788. The mission lets player one walk through it while he touches it, so that it can't shut him in. It does not ask for player two | the same for player two, until the mission stops it for player one too. A safety net | OBSERVED (run 2026-12-26-11-20-33): the cart stopped on player two, pushed him 5 units and went on touching him; with our script 5 of 8 ways were free for him. Whether he would have been shut in without it was not tried |

Checked and no problem (OBSERVED in the scripts): all other zones react to any player, anybody can get into the truck. Price does his own part of the fights and blows up the bridge by himself after about 9 seconds. If nobody is in the truck when its clock runs out, the mission fails, as alone.

## The climb between the walls

Player one's part, OBSERVED in the scripts, the animations and the map:

| Seconds | What |
|---|---|
| 0 to 4.5 | whoever walks into the gap starts it. Player one is tied and climbs in, at 624 3047 105 |
| then 16 to 24.5, and the stops | up to 548 3120 404. With forward held he is 1.5 times as fast. Eight times on the way and once at the very end it stops until he pushes forward |
| 4.4 | to a hole in the boards, 549 3110 443 |
| about 60 | the scene in the room behind it, until a shot goes through the boards |
| 5.7 | he falls through the wall below into the kitchen, 613 3142 -229 |

Two zones of the mission count for anybody: one at the top (from a height of about 410 for whoever hangs there) starts the scene in the room, one in the kitchen starts the fight there. If player two came first, the room would begin before Price is ready, or the fight before the shot.

Two more things the mission does:

- Player one blows up the wall too early: guards come. The zone in the gap counts at once, but the climb begins only after they are dead. OBSERVED in the scripts.
- At the start point `kitchen_battle` player one falls, tied, through the zone of the gap and sets its flag. The climb is behind him then. DERIVED from the way of the animation and the place of the zone.

Player two:

- Waits 6 seconds at the gap with his gun, safe. Then he climbs in with his own arms, wherever he stood. Player one is off the ground after 5.
- Climbs with his own forward key and looks around as far as player one can. The climb stops for him at the same moments, three seconds at most. After one second the mission's own line ("hold forward") shows on his screen.
- Stays 0.3 of the way behind player one, about 70 units, until player one has started the scene in the room. He never passes him, also not when player one hangs at the last stop.
- The wall was blown up too early: his climb begins with player one's, however long the guards take.
- Looks through the same hole from the same place, and falls 0 to 3.3 seconds after player one. DERIVED: the time to the end of one round of the waiting animation.
- Is he still climbing when player one falls, he goes on and falls without a stop at the hole.
- After 240 seconds in all, or if the shot does not come within about 80 seconds after he is at the hole, he shares player one's camera to the end. He never falls while the wall below is whole.
- His goggles are switched off as player one's are.
- Player one is shot down in the kitchen while player two still climbs: player two is beside him at once and can help. If he only walks on, player two is put beside him after his own fall.
- Start points after the climb: nothing of this happens, also not when player one falls through the zone of the gap. `kitchen_battle` begins with the fall, which both share as before.

Times and distances of player two are STAND-IN.

## The jump to the bridge

OBSERVED in the map: the floor of the balcony is at 384, the broken bridge at 96. In front of the edge is a zone from 352 to 384, turned by 45 degrees: its middle is 10 2198, it is 103 wide and 160 long. The first one whose body touches it starts the jump of player one, whoever it was. The mission pulls player one to his arms within half a second and plays a landing of 2 seconds, from -20 2237 186 to 27 2184 183, the roof of a car.

Player two:

- Stays on the balcony with his gun, safe. A line tells him to jump.
- Drops off the same edge himself. He counts as over it when he is 8 units below the floor, so nobody is pulled down who only stands there. His own arms come to him wherever he falls and go down with him in 0.4 seconds. Without that he would be put on the car in one step: the shared part puts whoever is more than 150 units from the beginning of the animation straight there.
- Crouched, or with a grenade in his hand, it takes up to 1.6 seconds longer until he is tied. He falls on meanwhile, and the arms with him.
- The use key does nothing here, because guns lie on the balcony.
- He jumps first: player one goes, as the mission has it, and player two at the same time.
- He falls off somewhere else: back up. He does not jump within 20 seconds after player one is down: he is put beside him. The same at once if player one is shot down below or somebody gets into the truck.

All of it STAND-IN. The tests use the mission's real zones, the real heights and the flags the mission sets for each start point. They also compare player one's part step by step with and without player two: the same.

## Known and left as it is

- While one of them climbs or jumps, the other sees his body go up or down upright, without the movements of a climber. DERIVED.
- Dust, shaking and the shock of the fall into the kitchen belong to player one. OBSERVED in the scripts.
- Player one gets goggles during the flight, player two does not. He can switch his own on with the same key after landing.
- Rain on the screen, rumble and most hints follow player one.
- Player two presses use at the bomb under the bridge in the half second before he is taken along the scaffolding with player one: two scenes would want player one at once. DERIVED, very rare, not mended.

## Only a run can show

- the body with the Russian heads
- the flight, about a minute with a shared camera, and whether both stand safely after landing
- whether the guards really notice both in the same way
- the climb along the scaffolding with player two tied to player one
- the climb: whether player two's view stays calm when he is held behind player one, and whether his view turns back to the middle at the hole, where each part of the waiting ties him again
- the fall into the kitchen up to three seconds after player one, and the checkpoint after it: the mission wants it when player one has landed. If player two is still on his way, it is made up for when both stand there and it is quiet for a moment (Checkpoints in `docs/SCRIPTS.md`)
- the jump: **how the half second down looks with arms that come to him and move**, and whether he stands firmly on the car
- the slow motion in the fall into the kitchen and in the last jump: does the time stay equal on both PCs
- the change to `sp_berlin` with both players

`into_wet_wall`: the gap at 586 3085 is blocked until 12 seconds after Price has begun to climb. Player one walks into it, and 6 seconds after he is tied player two begins by himself. OBSERVED in the mission's script. In the run of 2026-12-23 the test players stood 65 units in front of it, too early, and left.

Best first test on foot: `ruins`. Then `security_office` (doors), `bridge_crossing` (scaffolding), `into_wet_wall` (climb between the walls), `bridge_explode` (jump), `courtyard_battle` (truck).
