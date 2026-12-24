# Hunter Killer (sp_ny_harbor): two players

**Verdict: works with our script.** Two parts have only one driver: the diving sled at the beginning and the boat at the end. Player one drives. On the dive player two follows on a sled of his own from the tunnel to the mine and looks around freely; before and after that he sees what player one sees. He turns the second missile key himself. In the boat he sits behind the driver and shoots. Seen in the running game, by two test players only (2026-12-23): 75 seconds from `bridge_breach`, with the door blown open and that scene over for both; and the first 15 seconds from the start, on the sled. No script error, no difference. On 2026-12-24 two test players came here from Black Tuesday twice, in step, and drove the first 1,600 units of the dive, player two on his own sled ([what went wrong there](#the-first-drive-in-the-game)). Later that day everything else was seen too, in pieces: the whole tunnel to the mine, the hatch, the bridge with both keys, and the boat with the crash up to the helicopter (run 2026-12-24-04-47-09, 710 of 710 compared steps the same, both players protected). OBSERVED means read in the game's own files or seen in a run, STAND-IN means played offline with our real scripts in a copy of the stand-in from `content/test.js`, DERIVED means concluded from code, GUESS means not checked.

Script: `content/src/maps/_cw3_ny_harbor.gsc`, in addition to `maps/_cw3`. Tests: `content/tests/intro-harbor-hijack.js`, `turn-ny_harbor.js`, `play-ny_harbor.js` (inside the submarine and out to the boat, one ahead, one behind, one down).

## How it goes

Under water with a diving sled through a tunnel, past mines to a submarine, where player one sticks a charge to the hull. It comes up, both climb on deck, fight, slide down the hatch and go through the inside to the bridge. A door is blown open in slow motion, two keys are turned, out again, 15 seconds to reach the boat. A fast ride between burning ships, a crash with a patrol boat in slow motion, and into the back of a helicopter. The game goes on with `sp_intro`.

| Start point | Where player one starts, direction |
|---|---|
| `rendezvous_with_seals` (used when none is given) | -16124 -24525 -1626, 335, on the sled |
| `plant_mine_on_sub` | on the sled, near the submarine |
| `capture_sub` | -40040 -23964 -135, 0 |
| `bridge_breach` | -36174 -24041 -308, 0 |
| `escape_on_zodiacs` | -35822 -23791 -12, 30 |
| `exit_flight` | a leftover for tests, don't use: it calls the helicopters and takes player one's guns, but nobody puts him into the boat. OBSERVED in the script |

They move player one only; `_cw3` puts player two beside him. OBSERVED.

## What the players get

| | Name | Where |
|---|---|---|
| Player one: body, head | `body_hero_sandman_seal_udt_b`, `head_seal_udt_e_iw5` | `ny_harbor.ff`, OBSERVED. A pair the mission uses itself |
| Player two: body, head | `body_hero_sandman_seal_udt`, `head_seal_udt_e_iw5` | `ny_harbor.ff`, OBSERVED |
| Hands | `viewhands_udt` | `sp_ny_harbor.ff`, OBSERVED |
| Guns | `mp5_silencer_reflex`, `usp_no_knife`, `fraggrenade`, `ninebang_grenade` | copied from player one |
| Pistol while down | `usp_no_knife` (`fnfiveseven` is not loaded) | `sp_ny_harbor.ff`, OBSERVED |

Seats of the boat (joints of the model, OBSERVED): driver -25 0 4, player two on the free `tag_passenger` at -40 -20 0, Sandman in front.

## What is in the way, in order

| # | Problem | Our answer | |
|---|---|---|---|
| 1 | **The sled has one seat** and goes from the black start through several scenes | player two is tied to the same hands from the beginning until both are on the submarine, except on the drive: there he has [a sled of his own](#the-second-sled). He can't be hurt. If player one crashes, both start again | STAND-IN |
| 2 | All scenes use one pair of hands, which the general script does not know | it is told | STAND-IN |
| 3 | **Two zones on the way out of the submarine fail the mission** when the second player walks through after the first one is out | they no longer count; the 15 seconds to the boat stay | STAND-IN |
| 4 | Hatch and keys: either of them can press use, player one is pulled in | the hatch is the same scene for both, at the keys player two has [a part of his own](#the-second-key). Who is down gets up when a scene starts | STAND-IN |
| 5 | **The door of the bridge waits until player one has put his gun away.** If he is down or has no gun in his hands it waits forever | both get up first; if nothing has happened after 2 seconds the script goes on | STAND-IN |
| 6 | In that room only player one is protected from bullets | player two too, until the room is done | STAND-IN |
| 7 | **The boat has one driver's seat** | player two sits behind him, free to look and shoot. Bullets can't bring him down. Player one dies there as when playing alone, and both start again: nobody could revive him | STAND-IN |
| 8 | In the crash player one is moved to a copy of the boat for some seconds | player two changes over and back with him | STAND-IN |
| 9 | The helicopter: a scene for player one, the last fade only on his screen | shared, with a fade of his own | STAND-IN |
| 10 | **Inside the submarine** it is more than 3000 units from the ladder to the bridge. While the host stood still at the ladder, player two was taken back to him from the door of the bridge again and again | on two places on the way (after the reactor, in the last missile room) whoever is more than 1500 behind is put next to the one who is ahead, player one too. Not while one of them is down or in a scene | STAND-IN |

## The way of the boat

For the test player (`local/routes/sp_ny_harbor.json`, the points with `boat`). In run 2026-12-24-04-07-29 he did not know that he was in a boat and the mission failed 12 times: too slow. OBSERVED. A person who holds forward and follows the other boat does not have that trouble. The way keeps close to the one of the allied boat, but not on it: that one goes through a pillar at -47123 -17667 and through the edge of a wall that only stops vehicles at -21600 -19000. OBSERVED in the map.

- Beside the middle line of his boat (it is 96 units wide) are at least 80 units to everything solid that does not move, from the start to the helicopter, except at the start itself and on the ramp. DERIVED from the map and a made-up boat, driven by the real code. Ships and enemy boats that move are not in it. In the game he got through twice (runs 2026-12-24-04-47-09 and 04-51-17, the second without protection), with at least 130 units beside his middle, the start, the crash and the ramp left out. OBSERVED.
- From the crash to the ramp he drives 700 units a second (40 miles an hour), so that he gets round the bends; the mission wants 30 there and 50 after the ramp. It fails when he is slower for 5 seconds: after the ramp he was below 50 for 2.8 and 2.3 seconds, because he lands with 760 to 830 units a second and turns at once. OBSERVED, four places a second. That is the closest he comes to failing.
- Each of the gates 0 to 14 has to come within 8 seconds of the one before. He needs about 6 at most (to gate 0 after he sat down, and to gate 8), else 3.4 to 5.6. OBSERVED. The crash lies between gate 7 and gate 8 and does not count: the mission waits until it is over. It sets him down near -35960 -10470, on his way to the east (DERIVED from the animation, and he comes by there in both runs), and gate 8 follows about 6 seconds later.

## The second key

Sandman throws player one a key, counts "3, 2, 1, turn", and both turn theirs. **Player two turns Sandman's.** STAND-IN: `content/tests/turn-ny_harbor.js` plays it beside the mission's own scene.

What the level files say (OBSERVED; seconds count from the start of player one's animation):

| Seconds | Player one's hands | Sandman |
|---|---|---|
| 0.1 to 1.7 | catch the key | throws it, then puts his own into the second keyhole |
| 3.1 | key is in | key is in |
| 3.6 to 5.87 | stay at the key, he only looks over to Sandman and back | counts from 4.3 |
| 5.9 to 6.1 | turn the key | |
| 7.2, 8.0 | hits the cover open, presses the button | leaves: between 7.6 and 7.8 his animation jumps from the console to the ladder, 240 units away, and he climbs |
| 10.23 | the mission lets player one go and takes both keys away | |

The two keyholes are 112 units apart, on the same console, at the same height. So player one's own animation, moved over by that much, puts player two's hands on Sandman's key: from 3.6 to 6.7 the moved key lies 0.1 units from Sandman's, with the middle joint of the index finger 1 to 2 units from it (DERIVED from the animations and the models).

How it goes for player two:

1. He watches the throw from where he stands, with his gun. If he is far away he is brought there.
2. At 2.2 he stands at the second key, key in hand. He can look around, to the right as far as player one. He does not see Sandman, in whose place he stands. The catch is left out: nobody throws him a key.
3. From 4.2 his screen says to press use. Pressed before "turn", the key turns together with player one's; pressed later, at once.
4. At 7.5 it turns by itself. At 8.5 he is free beside the console, with the gun he had, in every case. His hands hold him 21 units inside the console, where nobody can stand: in run 2026-12-23-23-01-45 his turn was therefore cut short ("no firm ground") and he saw the last 1.7 seconds through player one's eyes. OBSERVED. Since 2026-12-24 he ends 26 units further back, between the two chairs. OBSERVED in run 2026-12-24-04-47-09: "did it himself", and he walked away from there.

His hands wait at 3.6 and go on at 5.87: the picture is the same there (1.5 units and 2 degrees apart, DERIVED), and player one's look at Sandman would show him an empty place.

Player one sees the scene as without us: Sandman turns the key, player two is hidden from him until it is over. The suit is the same, so it could also be player two's body; but Sandman talks in this scene and climbs the ladder after it, he would vanish and appear before player one's eyes.

What player one can notice (DERIVED): player two is gone from the room at 2.2 and stands beside the console at 8.5. At 2.2 player one looks at Sandman, at 8.5 down at his button, 50 degrees to the side; only at 9 he turns to where player two is by then. Player two sees Sandman again at 8.5, on the ladder.

The mission does not know of all this and never waits for it. If something is missing, player two sees the scene through player one's eyes, as before.

## The second sled

From the moment player one drives out of the tunnel until he reaches the mine, player two sits on a sled of his own, 130 units behind (a sled is 70 long, OBSERVED). STAND-IN, same test.

- It follows where player one's sled has been, so it hits no wall and no sea mine. Only when player one turns round close to him (within 130 units) it does not repeat every circle, but goes straight to him afterwards. It turns 20 degrees in a step at most. Mines and propellers look only at player one anyway (OBSERVED).
- He looks around freely, 110 degrees to each side. He does not steer, has no gun and can't be hurt.
- While player one waits for the submarine (31 seconds) he waits behind him.
- Only player two sees his sled, his hands on it, and a diver on player one's sled in place of player one's upright body. Player one's picture is the same as without it.
- That diver always lies with straight legs, and kicks slower while the sled stands. The mission's own pose for a sled that stands has bent knees and the feet up in the air. Player two comes from right behind and saw a man hanging head down (OBSERVED, run 2026-12-24-01-52-02). He was at the right place and the right way up: drawn from the models and the pose, the sled below him included, it gives that picture (DERIVED). How the new pose looks is drawn too, not seen in the game.
- None of these three models is solid: they have no collision surfaces (OBSERVED in the model files). The sleds of the others have some, so `vehicle_blackshadow_730` in their place would need `notsolid()`.
- At the beginning player two's sled appears where player one's stood when he began to move, 42 units from the closest wall, and only when that one is 130 units ahead. Both are 70 long, so 60 units of water lie between them, about 17 up to the diver's feet (DERIVED).
- Player two's body can't be bumped into meanwhile: player one does not see it, and it would be in his way when he turns round.
- Out of the tunnel the mission colors player one's picture by depth and by where he looks, until the mine is planted (OBSERVED). It does so for player one only; the fog zones of the tunnel color the picture of whoever goes through (OBSERVED). Player two would have kept the pale fog of the tunnel's end in the open water: half thick at 549 units instead of 1477 (DERIVED from the mission's fog list). Now the mission's own function runs for him too, by his own depth and view, from the same moment to the same moment.
- When player one takes the mine, both see that scene and the way up to the submarine together again. The tunnel at the beginning (34 seconds of one animation, the sled included) is shared too.
- If player one is set down somewhere else or his sled is gone, player two is back in the shared seat until there is room behind him again.

The triggers under water are met twice now, in the same order. All flags of the story there are set once, by player one. Fog and tint belong to each player alone. Shadows, the sound of the tunnel and the effects of a zone are there only once for both: they can be those of the zone behind until player two is through too. That is about half a second at full speed (320 units a second), and longer if player one stops right behind such a border (DERIVED). The flash of the sinking ship, a quarter of a second, may be missing on player two's screen (DERIVED).

### The first drive in the game

Run 2026-12-24-01-52-02: the mission failed 7 times by the host's log, each time about 35 seconds after the start of the drive, and both came back to the checkpoint in step, player two on his own sled again each time (OBSERVED).

- **Why it fails.** The first two divers wait when player one is more than 620 units behind. After 12 seconds of that the mission fails. That fits the times: he stood from about 73 s on, 660 units behind, and it failed at 87 s (DERIVED).
- **What he hung on.** The wrecked truck in the tunnel, `vehicle_mack_truck_short_harbor` at -17776 -23611 -1722. The nose of the sled touches the front of its box, with the lower edge a unit under its top (DERIVED from the map's collision data). It is the mission's own wall, not a model of ours.
- **Why there.** The test player only turned his view. That does not steer a sled: the mouse does it, in two bytes of the command of their own (+20 up and down, +21 left and right), and forward and back are the throttle (DERIVED from the exe, 2E62E0 and 7D9F0). Both bytes go to the other PC like the rest. So he went straight on. For a player with a mouse the way around the truck is as wide as without our mod.
- **Now** the test player steers (`src/pilot.c`), along `local/routes/sp_ny_harbor.json`: the way of the first diver, moved to the middle of the free water. The real code drove it in a simulation with the game's numbers: 91 seconds to the submarine, 34 units or more from every solid block, 8 or more from the collision surface of the ground, 174 from the closest sea mine (one kills at 120). STAND-IN: the game has not seen it. The first version of the route had looked at the blocks only: its last 900 units ran along that surface, which stops a sled too (DERIVED: its mask is 810211h, set at 2D15BE, the surface is 200h).
- **One picture of player two is all white**, behind the mask: [explained below](#the-white-picture).

### Where player two looks

**Without touching the mouse he looks straight ahead over his sled, and is turned with it.** In the pictures of runs 2026-12-24-03-17-52 and 03-21-32 he looks far to the side. That was the test player, not the script.

- **What the link does.** It turns his view by everything the sled turns, up and down too, and tilts the picture with the sled (DERIVED from the exe: 170E50, 6B29C). The limits, 110 degrees to each side, 60 up and 45 down, are counted from the sled and turn with it (14DC0). Both runs fit: with an unchanged command he stayed 57 to 59 degrees left of the sled while it turned 27 degrees, and he never got further than 110 (OBSERVED; the sled's direction is player one's a second earlier).
- **What the test player did.** In those pictures he followed or waited for player one, or walked his square; he was not told to look at him. Following means looking at the next path node, and under water there was one, far away. When he did look at player one from his own sled he was 0 to 3 degrees off to the side (OBSERVED). In his square he takes the height only once, so when the sled lifts its nose he looks about 10 degrees too high (OBSERVED in run 2026-12-24-03-41-39, pictures `w14` to `w16`; the mode `square` still does that). In the shared seat "look at him" has no direction at all: both stand in the same place (OBSERVED). Now he leaves mouse and keys alone while he is carried along behind player one or shares his seat, so those pictures show what a person sees who does nothing.
- **One fault of ours,** found on the way: he took over the sideways lean player one's sled had at that place, and kept it until he was untied from his own sled (16FA10 sets it to 0). In run 03-21-32 his picture was tilted against his sled by about 25 degrees the whole way: the pictures `exit`, `open` and `sub` all give that angle, measured on the sled's display (OBSERVED). He begins upright now. Run 2026-12-24-03-41-39 already had that change: in `end` the display stands upright in the middle while the ground leans, in `w13` player one's diver is straight ahead over it (OBSERVED).
- **In the tunnel at the beginning,** in the shared seat, he starts 20 degrees to one side, which is as far as that seat lets him look, and stays there until he moves the mouse (OBSERVED: to the left in runs 03-21-32 and 03-41-39, in the first seconds, before the test player turned him). His own sled sets him straight. Not changed.
- Player one is not always in the middle: in a bend he is up to 15 degrees to the side (DERIVED from the recorded places).
- STAND-IN: `content/tests/turn-ny_harbor.js` and `src/test/test_pilot.c`. The game has not seen the new test player.

### The white picture

**Our co-op made it, for both players, in every start from the beginning: about 36 seconds of white.** Mended in `colours()`. The game has shown it for the torch and for the mine.

- **What happens.** The welding torch in the tunnel scene flashes twice, 5 and about 7 seconds after the black start. For a flash the mission sets the colours `generic_flash` (brightness 1 on top of everything, so all is white) for one step, then goes back to the colours from before. It reads their name from the setting `vision_set_current` (OBSERVED in its script). Co-op hides that setting from scripts: the log says so at 22.2 s of the level in both runs (OBSERVED). The mission gets an empty name, and with an empty name the exe changes nothing (OBSERVED in the code: 6D480, 5AC12, 62DC0). The flash stays.
- **How long.** Until a player goes through the first zone that colors his picture, at -16751 -23937. It takes 5 seconds to blend. In run 2026-12-24-03-21-32 player one was there at about 59 s, player two a second later (DERIVED from their places). That fits all pictures: at 20 s, before the torch, normal; at 55.5 s, in front of the zone, both white; at 68.7 s, behind it, both normal. In run 2026-12-24-01-52-02 player two stood 100 units in front of it and was white, player one behind it was normal; in the other load player two had reached it. Loading the checkpoint from 51.35 s brings the white back, also for a player who had passed the zone before: player two had, and was white again (OBSERVED there). A checkpoint keeps the colours on the screen (DERIVED from the exe: 781A0, 4F090), and the empty name changes nothing afterwards. With the mended script the checkpoint holds the right ones (DERIVED).
- **Alone the game does not do it:** there the script can read the setting. The mission's own script, played both ways: with the setting readable 0.1 seconds of white, with it hidden no end (STAND-IN).
- **The same fault once more,** at the mine: three explosions and the way out of the water. From the first explosion until they are out, about 8 seconds, both saw glaring yellow and white (DERIVED; no picture was taken there). The mission's own colours for the way out of the water are bright too (`ny_harbor_player_surfacing`, brightness 0.58): a bright picture in that one second is no fault. The flash of the sinking ship is no problem: in the open water the mission sets the colours again in every step.
- **Now** our script goes back to the colours itself, one step after a flash of the torch and at most one step after the mission would at the mine. The name is in `level.lvl_visionset` too. STAND-IN, `content/tests/turn-ny_harbor.js`: the same colours as alone, for the torch to the step. Only the last change, after the way out of the water, is quicker than the mission's: 0.1 seconds instead of 0.35.
- **Seen in the game,** at the torch: run 2026-12-24-03-41-39 has 32 pictures of each PC from 20 to 72 s, and none is white. Where both were white before, the middle of the picture now has a brightness of 36 of 255 instead of 241 (OBSERVED). Both PCs stayed in step. No checkpoint was loaded in it.
- **And at the mine:** run 2026-12-24-03-56-46, the three explosions and the way out of the water have the right colours on both PCs (OBSERVED, pictures).
- **It was not** the fog (blue in every zone there), depth of field, an overlay, the start point (from Black Tuesday the mission begins the same way), our script (it sets no colours before the end of the tunnel) or our DLL (nothing in it sets colours by name).

**What a sled that player two steers would take.** Not built, too big to do safely:

- The game drives such a sled itself, and its settings (top speed, damping, turn rate, camera, gravity) are settings of the whole game, not of one sled. The script of the dive sets one of them in 103 places (OBSERVED), always for one driver: it stops his sled for the submarine by setting the top speed to 0. A second driver gets the same ones, but not at his place on the way.
- It needs a second vehicle of the player's kind. The level has one, plus six of another kind that drive on rails. OBSERVED.
- Mines, propellers, the submarine's wake, the count for falling behind and the moment of the mine ask only for player one and his sled. All of them would need a second copy, and a rule for who plants the mine.
- Steering by our own script instead (keys, own speed, own walls) needs a check against the walls in every step, for a view that shows every jerk.

Checked and no problem:

- The mission has a function that asks player one's profile whether up and down are swapped, and steers the sled by it. That would be different on the two PCs. It is never started: the line before chooses another way of steering. DERIVED.
- Shots of either player count for the men on the enemy boats. OBSERVED.
- Before the bridge the mission deletes enemies out of player one's view, using the setting `cg_fov`. Both PCs need the same value. OBSERVED.

## Only a run can show

- number 10, and the way to the boat with player two first: `local/turns/ny_harbor-two.gsc`, stops `bridge_breach` and `escape_on_zodiacs`. With the mission's own functions it works offline whoever is first, also when player one is still inside or down. If nobody goes to the boat the mission fails after 15 seconds, as alone (STAND-IN)
- the deck, the hatch and the inside up to the bridge in one go: no run has gone there. Read line by line for two people: the second door in the barracks shuts for good, but behind it is a dead end and nobody can be there (DERIVED from the scripts and the level's walls)
- the height of player two's eyes in the boat (he crouches) and whether he can hit anything at that speed
- whether a tied player two makes the boat drive differently
- both slow motions (door, crash): does the time stay equal on both PCs
- the second key: do the hands sit on the key and does the skip from 3.6 to 5.87 show; is Sandman's voice there for player two although he does not see him; does he now end standing before the console, and can he walk away from there
- the second sled: is the ride smooth, are 130 units the right distance in that water, does the change from the shared seat and back feel right, how does the diver look now, do bubbles and lights on player one's sled look right from behind; does his picture have the same color as player one's; can player one really drive through him, and is he solid again on the submarine
- whether a checkpoint taken later on the ride brings player two back onto his sled (the one right before it does, OBSERVED)
- whether the shared camera is bearable for the tunnel and the way up
- the change to `sp_intro` with both players

`bridge_breach`: player one uses the door, both shoot everybody in the room, the captain too, Sandman takes the keys from him, and when he has said so player one uses the panel: he stands at -35551 -23678 and looks along +y. Only then player two's part begins, 2.2 seconds later. OBSERVED in the mission's script. In the first run of 2026-12-23 nobody went to the panel; in run 23-01-45 a test script put player one there and it worked (OBSERVED).

The panel is offered when the eyes are at most 72 units from its middle (-35550 -23657 -260) and look at it, the same as alone, and to either player (DERIVED from the exe and the map). In run 2026-12-24-04-07-29 the test player stopped at a chair 77 units away and pressed use there; when he was near enough he looked elsewhere. That was the test player's fault, not the mission's. Player two hung on the ladder in the same run: he had walked onto it from the side and the test player only presses forward. The hatch above it opens after the keys.

Best next test: the whole mission from its beginning with two people.

## Two people in the boat (2026-12-24)

OBSERVED by two people with version 0.5.2: player two sat so low that he looked up at the loose hands of the driver, and he shot the driver, whose body he does not see. From 0.5.6 on he stands, 6 units above the bottom (eyes at 66, the hands at about 54), and his bullets fly through the driver as long as he aims at him. Enemies can still hit the driver at any other time. STAND-IN, not yet seen in the game.
