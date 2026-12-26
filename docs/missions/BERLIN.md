# Scorched Earth (sp_berlin): two players

**Verdict: works with our script.** Seen in the running game: 85 seconds of two test players from `rappel` (run 2026-12-23-21-03-08). Player two fell off the roof again and again (see "The rope"); then both went on through the street to the tank. No script error, no difference. Nobody has used the rope yet. Then player two in the plane, three times (run 2026-12-24-22-57-34, see "The plane"), and once more with his gun killing three of four enemies placed under his way (run 2026-12-25-18-21-47). Nothing else has been seen. OBSERVED means read in the game's own files or seen in one of these runs, READ means only read in its files, STAND-IN means played offline with our real scripts and the game's revive in a copy of the stand-in from `content/test.js`, DERIVED means concluded from code, GUESS means not checked.

Script: `content/src/maps/_cw3_berlin.gsc`, in addition to `maps/_cw3`. The rope uses `maps/_cw3_turn` (docs/SCRIPTS.md, "Own turn"). Tests: `content/tests/castle-berlin.js`, `content/tests/turn-berlin.js` (the mission's own scripts for the rope and the last door, with and without ours), `content/tests/play-berlin.js` (the tanks, the launchers on the bridge and a fall from the roof, with the mission's own rules), `content/tests/walk-warlord-berlin.js` (waking up in the ruin, both times, with the mission's own script) and `content/tests/fly-berlin.js` (player two in the plane, with the mission's own strike).

## How it goes

A look ahead: player one wakes up in a fallen building and walks through it. Then twenty minutes earlier: a small helicopter brings the Delta team to a roof. Clear it, cover the others with sniper rifles, call planes against tanks, down a rope to the street. A bridge with a tank, a wide road, and when somebody helps a wounded man a tower falls on everybody. Through the ruin, out to the last stand, and a door that is blown open from the wrong side. The game goes on with `rescue_2`.

| Start point | Where player one starts |
|---|---|
| `Intro` (used when none is given) | 31264 3024 0, then the helicopter |
| `Heli_Ride` | the helicopter |
| `Chopper_Crash` | 1856 3176 926 |
| `Clear_Roof` | 1280 4544 1416 |
| `Sniper` | 1100 5500 1490 |
| `Rappel` | 2136 4753 1456 |
| `Rappel_Complete` | 2644 4254 160 |
| `Clear_Bridge` | 2992 1552 64 |
| `Advance_pkwy` | 1192 -160 -8 |
| `Building_Collapse` | 224 2696 24 |
| `Traverse_Building` | 30458 4414 142 |
| `Emerge` | 30000 5948 264 |
| `Last_Stand` | 30136 7536 208 |
| `Reverse Breach` (with a space) | 29712 8432 592 |

They move player one only; `_cw3` puts player two beside him. The map has one player start, 3744 -12704 1072. OBSERVED.

## What player two gets

| | Name | Where |
|---|---|---|
| Body, head of player one | `body_delta_elite_assault_aa`, `head_delta_elite_a` | `berlin.ff`, OBSERVED |
| Body, head of player two | `body_delta_elite_assault_bb`, `head_delta_elite_c` | `berlin.ff`, OBSERVED |
| Hands (hands in scenes) | `viewhands_delta`, after the fall `viewhands_delta_dirty` (`viewhands_player_delta`, `..._dirty`) | `sp_berlin.ff`, OBSERVED |
| Guns | `acr_hybrid_berlin`, `m14ebr_scope`, frag and stun grenades | `sp_berlin.ff` and `common.ff`, copied from player one |
| Pistol while down | `usp` (`fnfiveseven` is not loaded) | `berlin.ff`, OBSERVED |

## What is in the way, in order

| # | Problem | Our answer | |
|---|---|---|---|
| 1 | The hands of all scenes (rope, tower, last door) are known to the scene only | found by name, player two shares the camera and stands beside player one afterwards | STAND-IN |
| 2 | In the opening and later in the ruin shells fall for 22 seconds and only player one is protected | player two too | STAND-IN |
| 3 | The helicopter has a seat for player one only, and only he is protected in it | the same seat, protected until it has landed, then full ammunition like player one | STAND-IN |
| 4 | **Three seconds after landing the mission switches off the shield that revive needs:** player one would die at once instead of going down | switched on again 5 times a second | STAND-IN |
| 5 | **The air strikes don't work as planned.** The scripts ask for the setting `a10_strike_controls`, and in co-op the game hides it. Then a strike takes one click and always runs in the same direction, and the path may be blocked. Three tanks have to be hit in 33, 12 and 15 seconds or the mission fails | `src/scripts.c` lets scripts read this setting, which the mission sets to the same value on both PCs. So player one sets the start and the end of a strike with two clicks, as alone. Where a script can't read it, ours lets the strikes run the way player one looks | STAND-IN for our part |
| 6 | The aiming goggles cover both screens, only player one uses them | drawn for him alone | STAND-IN |
| 7 | Anybody can use the rope, only player one goes down | player two goes down it after him by himself, see "The rope" | STAND-IN |
| 8 | **The tower:** whoever helps the wounded man starts it. The explosion comes 0.05 seconds later and kills everybody near except player one | player two is protected in the same step; whoever is down gets up | STAND-IN |
| 9 | The last door: only player one is pulled in and has to shoot two men within 12 seconds | player two lies in the same place with a pistol of his own, see "The last door"; if nobody shoots both men, both start again | STAND-IN |
| 10 | **The tank on the bridge and at the last stand** aims at player one in a large zone and shoots him when *anybody* enters a smaller zone in it. Player two close to the tank gets player one shot from far away, or the mission failed | the smaller zone is there only while player one is in it himself, and not in the 5 seconds after he was revived. At the last stand that zone is a slanted strip (OBSERVED in the map), so its real sides count, not the box around it | STAND-IN |
| 11 | **The flag of that shot is never taken back,** because alone player one is dead then. With revive he only goes down (DERIVED): the tank would shoot him again ten times a second while he is helped, and from a checkpoint with that flag the last stand would fail in every try near its zone | taken back at once when he is not dead | STAND-IN |
| 12 | Anybody falls from the roof before the rope: the mission kills player one, but the shield of revive may catch that (DERIVED). He would lie in the street for up to two minutes, out of reach. When player two falls, revive may let only him go down (one player within two seconds) and player one stays on the roof | after one second both start again when either of them is down | STAND-IN |
| 13 | Waking up in the ruin is a scene of player one alone, 15 seconds, at the beginning and again after the tower; player two only looked through his eyes | player two walks about, and player one sees him, see "The ruin" | STAND-IN |
| 14 | Only player one has something to do with the planes | player two is asked at each strike whether he wants to fly it, see "The plane" | OBSERVED |
| 15 | **The tank on the bridge was not counted when player two destroyed it.** Five launchers lie there, one is marked. The mission waits until player one holds a loaded one or the marked one is gone, and looks at the tank only then. With another one player two destroyed it, and the mission stood still: no checkpoint, the squad does not move on, the wide road never begins | a loaded launcher of player two counts too, and a tank that is gone ends the waiting | OBSERVED (run 2026-12-26-11-35-43): player two alone was given a launcher, it counted at once; the test destroyed the tank, the mission counted it, made a checkpoint and sent the next enemies |

Checked and no problem (OBSERVED in the scripts): the sniper part counts kills by anybody and both have the scoped rifle; zones on the way react to any player; no door or wall closes for good behind the first one.

## The ruin

Player one lies on his back at 31264 3024 0, Sandman comes from the north and helps him up. The animation has 14.7 seconds, the mission lets him go 0.5 seconds later. OBSERVED. It comes twice with the same script: the mission begins with it, and again after the tower. Player two:

- is put beside player one in the step in which the mission moves player one there. The first time he comes from the mission's player start, far away; the second time out of the shared scene of the tower. After 5 seconds a line tells him that he can walk around: the first time the screens are black until then
- has no gun, no grenades and no knife, no enemy looks at him, and nobody can hurt him, also not the shells from second 8 on. That lasts 22 seconds, as for player one
- gets 220 units away from player one, then he stops as at a wall. In the ruin the floor is flat, with rubble up to 84 high in the west, and there is no hole (OBSERVED in the level's walls). The zone 30776..31728 x 3316..3332 in the north counts for either player and is out of his reach until player one is on his feet
- does not see player one's loose hands. Player one sees him
- stays where he is when player one is on his feet, and has his guns back. The white screen of the first time comes seconds later

The mission makes a checkpoint from the zone in which player one lies (31248..31408 x 2992..3136, OBSERVED). It waits until the scene is over. The flag for "player one is on his feet" is never taken back: the second time it is set already (DERIVED), so our script waits for the call, not for the flag. For player one every step is the same as without our file (STAND-IN).

## The plane

Player one marks a tank and calls the strike as always. Then player two reads "Press USE to fly the plane". With the key he sits in the nose of the A-10 for about 4.5 seconds, sees the tank come nearer in the dive, looks around a little and holds the fire key for the gun. Without it nothing happens to him. `level.cw3_pilot = 0` in the first line of `main()` switches it off.

**Seen in the game** (run 2026-12-24-22-57-34, two test copies, start point `Sniper`): player two flew three strikes with 48, 46 and 45 shots, saw the city from the air, the line about the fire key and the sight, and stood on the roof with his rifle after each. At a fourth he did not press the key and stayed on the roof. The run also showed a fault: whoever still holds the fire key when he comes back fires his rifle on the roof, and once that hit one of our own men and the mission failed. Since then the rifle stays off until he lets go of the key, for 3 seconds at most (STAND-IN, `content/tests/fly-berlin.js`).

| Seconds after the plane is made | OBSERVED in the scripts and the three animations, at the speed the mission plays them |
|---|---|
| -2.2 | player one's second click, the strike is called |
| 0 | the plane is made 15500 units before the tank, 600 above it |
| 0.6 | 13000 before the tank, 2000 to 2300 above it |
| 1.4 to 2 | the top, 2900 to 4800 up. It rolls to 131 degrees in two of the ways, to 51 in the third |
| 1.8 to 2.1 | the mission's own shots begin, they kill the tank |
| 2.4 to 3.4 | the dive, up to 37 degrees down |
| 3.6 | over the tank, 850 to 1100 up |
| 5.2 | 7000 to 8100 behind it, climbing |
| 7 to 7.2 | the mission takes the plane away |

Player two:

- **He is asked first.** The line stands on his screen alone, until the plane is 1.5 seconds old. A key held down since before, or pressed in the first 0.3 seconds of the line, does not count. He is not asked while he is down or tied to something, or while player one is down. With a grenade in his hand or in the air he gets in a moment later, or not at all.
- Flies from 0.6 to 5.2 seconds, so he is let go almost two seconds before the plane is taken away. Taken away earlier, he is back in the next step.
- **His body stays where it stands on the roof, only his picture comes from the plane.** That is the tie the drone in Black Tuesday uses (seen there with both players). So nobody has to put him back, and he touches no zone on the way. Meanwhile he has no gun, no knife and no grenades, nobody can hurt him, no enemy looks at him, and player one can walk through him. All that is set again in every step, because a second after a revive the game gives him his guns back.
- **The view.** His seat is an own thing that is put at the plane's gun in each step. The game moves such things smoothly between two steps on each PC (DERIVED from the exe). It must not be a hidden one: then his PC is not told of it and shows the picture from the roof (DERIVED from the exe). The plane itself is hidden from him alone, he would sit inside it. The seat rolls a third as far as the plane and goes half of the way to its direction in each step, or he would be turned on his back within half a second. A short black covers the jump there and back.
- **The far distance.** The roof has a fog that is thick from 6000 units on (OBSERVED): from the plane he would not see the street before the dive. He gets the fog the mission has for the view out of the house, `berlin_aabuilding_vista`, and the roof's fog afterwards. The mission sets no limit for what is drawn far away. Colours stay as they are.
- The gun: sound, tracers, dust where they hit, shaking. Enemies on foot within 160 units of where a shot hits die, if nothing stands between; his sight turns red for a moment then. Never the own men, a player, the tank or somebody the mission protects (`mows_down`, STAND-IN: `content/tests/fly-berlin.js`; OBSERVED in run 2026-12-25-18-21-47: three of four enemies under his way dead, none of our own). The strike on the tank is the mission's: it dies the same way if he does nothing or does not fly at all, same hits in the same steps (STAND-IN). The plane's own engine sound is tied to the plane, he hears it anyway (DERIVED).
- Out at once, back in his own view: when player one goes down (he has to help), when somebody takes the rope (his turn there begins), when the mission fails, when he is shot down himself. If player one is more than 600 units away by then, he is put beside him.
- No checkpoint is made while he flies. While he is only asked, there can be one.

## The rope

One animation of 9.27 seconds, the same for arms, legs, hook and rope. The mission lets player one go at its end. OBSERVED.

| Seconds | Player one, OBSERVED in the animation and the map |
|---|---|
| 0 | the mission ties him to the arms and waits until his gun is away, 2 seconds at most |
| then 0 to 4.5 | hooks on and climbs over the rail, feet at 2212 4288 1407 at the start |
| 4.5 to 8 | 1400 units down |
| 9.3 | free, at 2326 4287 0 |

Player two:

- Walks around on the roof with his gun, safe. He sees player one's body go down. If he falls off he is put back.
- **The endless fall.** In the run he ran over the parapet and was put back 398 times in 22 seconds, until his turn was cut short. OBSERVED. Cause: he kept the speed of his fall when he was put back, and the last "firm ground" was a ledge outside that he only fell past. Now his speed is taken away first, and only a place counts where he stood well for a second, away from the edge. The third fall within 10 seconds ends it: he is held at the rope and goes down without a key. Played offline with the same way and speeds: 406 falls with the old scripts, one with the new (STAND-IN). Not yet seen in the game. More: docs/SCRIPTS.md, "Putting a player somewhere, and falling".
- 6 seconds after player one was tied a line tells him to press the use key at the rope. It counts within 100 units of the place where the animation begins; farther away the line says "Go to the rope to follow player one". Then he goes down with his own arms, legs, hook and a rope both see.
- Player one sees a soldier with player two's body come down as Sandman does. The mission has a place for that: with the soldiers' animation played at `rappel_player_rope_obj` the soldier hangs on player one's rope. DERIVED: both ways computed from the animations lie at most 12 units apart along the wall.
- Why 6 seconds: earlier that soldier would stand in player one's face. Computed from both animations, the least distance from player one's eyes to the soldier's hip is 79 units if the mission waits the full 2 seconds for the gun, and more than 600 if it waits up to one. With 3 seconds it would be 8 to 52. DERIVED.
- He does not come within 20 seconds after player one is down, or player one is farther than 1000 units away when he lands: he is put beside player one.
- He was down: he gets up. Player one is shot down below meanwhile: he is with him at once.
- He may stand in the street at once: the zones at the foot of the building that kill whoever falls from the roof stop when somebody takes the rope. OBSERVED.
- If player two uses the rope first, player one goes, as the mission has it.
- The mission goes on when player one is down and never waits for player two. Start points after the rope: nothing of this happens.

Why the same rope: the others hang 72, 128 and 205 units beside it and Sandman, Grinch and Truck use them at the same moment. OBSERVED.

## The last door

| Seconds after the animation begins | OBSERVED in the marks of the animation and the scripts |
|---|---|
| 1.57 | the door is blown up, half a second later slow motion and the two men come, each dies from one hit |
| 5.23 | player one gets the pistol (`fnfiveseven_reverse_breach`) |
| 5.9 and 6.4 | the left and the right man have walked in; only now the mission begins to wait for their death |
| 14.1 | player one is killed if the mission has not counted both men |

The mission counts the two men whoever shoots them. So player two gets the same pistol in the same moment, in the same place, and looks around as far as player one can. Before and after that he sees the scene through player one's eyes as before; afterwards he has his own gun again.

- Like player one he has only the pistol: no other gun, no sights, no knife, no grenades, always upright. If his PC keeps the old gun in his hands, the pistol is asked for again every half second.
- **A man who is shot in the first second is not counted by the mission.** It waits for the end of his way in and only then for his death, and by then he is dead. Player one would be killed although both men lie there. With two pistols that is likelier than alone. So our script looks for itself: when both men are dead and the mission has not noticed, it says so. DERIVED for the game, STAND-IN with the mission's own script.
- **When the time runs out the mission kills player one, and the shield that revive needs may catch that:** he would only go down, with nobody free to help him. If the mission is still not over 13 seconds after the blast, our script ends it and both start again. DERIVED.
- From the beginning until 12.3 seconds after the blast nobody can be hurt. Nobody could be revived there, and player two's shots begin inside player one. This makes it a little easier than alone: the two men can't shoot player one any more, only the time can run out.
- Shots at friends don't count from here to the end of the mission, else player two could fail it by hitting Sandman, who lies next to him.

## Known and left as it is

- Only player one can call the planes, player two can fly them. While he aims, player two's picture is zoomed in too, and both screens flash black for a moment: one setting for the whole game (`cg_playerFovScale0`). DERIVED.
- Player two can shoot from the helicopter from the start, player one after 21 seconds.
- The hint for calling planes is on both screens.
- At the bridge whoever crosses to the south side (y 920 to 936) starts a hidden clock: after 60 to 70 seconds a friendly tank is lost and the mission fails, unless the enemy tank is destroyed. As alone. OBSERVED in the scripts.
- A checkpoint in the last seconds of a tank clock on the roof would be hopeless. It needs somebody who lies down there for half a minute in a quiet moment. DERIVED, very rare.

## Only a run can show

- the ruin: is player two's picture right while both PCs are still loading; can he push Sandman, who plays his animation; how player one's body looks to him (it stands in the floor up to its knees: GUESS)
- the flight with two in one seat, and the landing on the roof
- the strikes with two clicks
- the plane: whether the picture is smooth for a person; whether the line is seen in time in a fight; the rifle that waits for the fire key; what player one sees of player two meanwhile (he stands there without a gun: GUESS)
- the rope: whether he stays on the roof after a fall, whether the line and the key are easy to find, how the soldier and the second rope look to player one, whether 6 seconds feel long, and what player two sees of player one's body on the way down
- the last door: **whether player two's bullets get past player one**, whose place he shares; whether he holds the pistol at once; how the shared arms look with a second pistol; whether player one dies or only goes down when nobody shoots
- the fall of the tower: a shared camera through several cuts
- the slow motion at the last door: does the time stay equal on both PCs
- the change to `rescue_2` with both players
- the launchers on the bridge: that the squad moves on when player two has destroyed the tank
- the tanks: whether player one dies or goes down when one shoots him. `local/turns/berlin-two.gsc` asks this, and rows 10 to 12

Best first test on foot: `Chopper_Crash`. Then `Sniper` (strikes), `Rappel`, `Building_Collapse`, `Reverse Breach`.
