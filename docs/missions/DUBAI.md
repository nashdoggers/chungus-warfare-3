# Dust to Dust (sp_dubai): two players

**Verdict: works with our script, seen in parts from the van to the credits.** Two people played the street and into the lobby on 2026-12-23. Test players have been through every part since, one part per run: the street, the lobby and into the lift, the lift with the helicopter and the jump, the clock at the top, the restaurant, the way out for player two, the end (see "What the runs showed"). Not seen yet: the whole mission in one go, player two on the stairs to the roof, the jump onto the last helicopter, what comes after the credits. The changes of the evening of 24 December ("New on 24 December") were played offline only. **From the next version on player two is Yuri from the van to the last scene, not only after the restaurant. That part has been played offline only, no run has shown it.** OBSERVED means read in the game's own files or seen in a run, STAND-IN means played offline with our real scripts in a copy of the stand-in from `content/test.js`, DERIVED means concluded from code, GUESS means nobody has looked.

Script: `content/src/maps/_cw3_dubai.gsc`, in addition to `maps/_cw3` (see BLACK-TUESDAY.md).

## How it goes

15 seconds in a dark van, then two men in heavy armour, Price (player one) and Yuri, walk through the street and the lobby of the hotel and up the escalators. A glass lift, a helicopter that fires at it and crashes into it. The armour comes off, and Price jumps into the next lift. On the top floor a clock runs, 4 minutes to the restaurant. There the helicopter shoots the floor away. Up the stairs without guns, onto Makarov's helicopter, the crash, the fight on the glass roof, the end and the credits.

| Start point | Where player one stands |
|---|---|
| `default`, `intro` | 6588 -268 48, in the van |
| `exterior`, `exterior_circle` | 6464 -288 0, 4160 -72 0 |
| `lobby` | 2112 0 0 |
| `elevator` | -368 80 292, before the glass lift |
| `top_floor` | -648 -136 7792, clock at 3.5 minutes |
| `restaurant_entrance` | -134 -697 7761, clock at 1 minute |
| `restaurant_destruction`, `restaurant_exit` | -976 -232 7752, -1067 -90 7640 |
| `finale_chopper_sequence` | 237 479 8072, the roof |
| `finale_crash_site`, `finale_beatdown`, `finale_ending` | the last scenes, near 912 64 8101 |

There is no place for a second player anywhere, so `_cw3` puts player two beside player one. OBSERVED.

## What both get

| | Name | Where |
|---|---|---|
| Body in armour, both | `fullbody_juggernaut` (has its head) | `dubai.ff`, OBSERVED |
| Body later, both | `body_juggernaut_nogear` | `dubai.ff`, OBSERVED |
| Head of player one, player two | `head_price_africa`, `head_hero_yuri_a` (`head_fso_a` when the part "ghost_top" is switched off) | `sp_dubai.ff`, `dubai.ff`, OBSERVED |
| Hands (hands in scenes) | `viewhands_juggernaut_ally`, later `viewhands_pmc` (`viewhands_player_` + the same) | `dubai.ff`, OBSERVED |
| Guns | `pecheneg_fastreload`, `m4m203_acog`, frag and flash grenades; on the stairs `freerunner` (empty hands) | copied from player one |
| Pistol while down | `usp`. The usual `fnfiveseven` is not loaded | `sp_dubai.ff`, OBSERVED |

## What is in the way, in order

Line numbers are those of `maps/dubai_code`, decompiled.

| # | Problem | Our answer | |
|---|---|---|---|
| 1 | Van (238): player one is frozen in the dark for 15 s, player two could walk off | held too; the black screen is made for both. Then he is Yuri, see "From the van to the restaurant" | STAND-IN |
| 2 | Every scene makes its own hands and tells nobody. `_cw3` can't find them and player two would only ride along | the hands player one hangs on are looked for all the time, player two gets the same picture | STAND-IN |
| 3 | Armour (414, 455): slow steps, no jump, fast healing, helmet for player one alone; slower still for whoever runs ahead of Yuri | the same for player two until it comes off. His pace depends on his own place, not on player one's. (While the mission's Yuri is unseen nobody is slowed down for running ahead of him.) The fast healing is written again in every step, because the game puts its usual numbers back for both whenever somebody goes down or gets up. After it he has the light gun in his hands, like player one | STAND-IN |
| 3b | In the armour nobody catches up any more | whoever is 2500 units behind on the way west for 6 s is put next to the other one, either of them | STAND-IN |
| 4 | Leaving the street fails both, only player one is warned | player two is warned | DERIVED |
| 5 | Glass lift: the first one in shuts it | the other one is put in, and the first one stays where he is. Until the doors are shut nobody walks out again | OBSERVED; the second half and the doors STAND-IN |
| 5b | The lift goes up while the helicopter shoots. At 5120 (1332) nothing can shoot it down any more, and it shoots player one until he is dead. With two he only goes down, again and again, and the lift goes nowhere | when player one goes down after that the mission fails, as it does for one player | STAND-IN |
| 5c | Yuri walks about in the lift; the mission pushes only player one out of his way (1378) | an unseen Yuri pushes nobody. With the part "ghost_street" switched off: player two too | STAND-IN |
| 6 | Crash (1085) and jump (1514): player one can't be hurt, player two can, and may fall down the shaft. Player one has a few steps to run up and 7 s, and player two may stand in them | a downed player gets up first; both are safe until the doors open at the top; out of the shaft beside player one. From the crash to the jump player two is no obstacle, like the mission's Yuri (1505). In the scene he stands, also when he had crouched | OBSERVED (the jump, the way up); the crouching STAND-IN |
| 7 | The clock (2585): its length is in the setting `makarov_escaping_time_left`, made by the script. Co-op hides such settings from scripts, the clock would have 0 seconds and the mission fail at once | `src/scripts.c` lets a mission's scripts read back what they wrote themselves. So the mission's own clock runs: 4, 3.5 or 1 minutes. Should it read 0 all the same, that one failure is let pass and the clock runs from our script | OBSERVED (229 s left at the open doors); our own clock STAND-IN |
| 8 | Restaurant (2945, 3024): player one is pulled into a long scene, player two stays in the fight | gets up, no guns, safe, same picture. Only player one's key saves them | OBSERVED |
| 9 | After the explosion the colours go back to a name the script can't read | the right name is set again | STAND-IN |
| 10 | Stairs (3555): only player one loses his guns; player two could shoot the last scene to pieces | empty hands for both | STAND-IN |
| 11 | Roof: the helicopter leaves when the first one comes, only player one can jump | player one is fetched when player two is there first and he is more than 100 units behind | STAND-IN |
| 12 | From the split to the credits everything is made for one player | **player two is Yuri**, see below | OBSERVED, except the stairs |
| 13 | After the credits a picture waits for player one's jump key, without an end (3647) | player two gets the same line, his key counts too, and after half a minute it goes on by itself | STAND-IN |

Good to know, unchanged: any player starts the fights. The time limits on the stairs (10 s for each part) fail both, so does the clock.

## Checkpoints

The mission asks for a checkpoint (the numbers are lines), the game writes it when both are well and nobody shoots.

| Where | Whose |
|---|---|
| The van leaves (366), the street begins (313), first car (740), cars on the ramp (768), the door of the hotel (a zone at 2176 0) | the mission's |
| **The top of the escalators** | ours |
| Before the lifts (a zone at -480 0) | the mission's |
| Before the jump into the second lift (1161) | the mission's |
| The clock begins (2634), the doors open at the top (1445) | the mission's |
| **The top floor**, when shots in the lift cost them both of those | ours |
| The lounge: three, with at least 180, 90 and 30 seconds left (2629) | the mission's |
| **The middle of the lounge**, when they came too late for the first of the three | ours |
| The falling restaurant (3041), Price goes on (3084), the stairs, twice (3538, 3545), the crash (777), the shots (1241) | the mission's |

Ours are asked for only where the mission has made none since. Both stand on their own feet there, with their guns and nothing that holds them (STAND-IN).

Some moments must not be kept, because whoever comes back to them has lost already. The mission looks at that when it asks; but the game may write a checkpoint much later, when two people never stop shooting together. So none is written now (STAND-IN):

- in the lift while the helicopter shoots at it
- in the 7 seconds for the jump into the second lift
- on the top floor with less than 120 seconds on the clock, 90 from the last wave in the lounge on, 30 when the lounge is clear

The one in the falling restaurant was lost when the last one in the lounge was only 10 seconds old: the mission allows none for 2 seconds then. That is lifted for this scene.

## Player two is Yuri

From the first second to the last. The mission never waits for him: whatever he does, each part ends when Price gets to the next one.

### From the van to the restaurant

New, STAND-IN as a whole. The mission can't do without its own Yuri: cars, the lift and two checkpoints wait until he has come to a place. So he goes on doing all that, but nobody sees him, bumps into him or shoots at him, and he shoots at nobody ("the ghost"). Player two is the Yuri everybody sees. Where something happens to Yuri that a player can't do, player two sits in that Yuri's head, and that Yuri is seen instead of him. There are never two.

Each part has a line at the top of the script, in `parts()`. 0 instead of 1 takes it out, and the mission goes on there as it did before.

| Part | What player two sees and does | His key | Without his key |
|---|---|---|---|
| `van` | sits across from Price and looks out of Yuri's eyes: the talk, the helmet, the doors. From the doors on (25.1 s) the gun is his own. When the scene ends (29.7 s) he is free where Yuri stands, 2.6 s after Price | fire, from the doors on | Yuri fires for player one's eyes as always |
| `ghost_street` | walks in front as Yuri; Price gets the line "Follow Yuri. He is your partner." The marker shows the hotel's lobby, because nobody is to be seen where the mission's Yuri is | melee: one man on the street, whom Yuri knocks down in the mission | the man falls by himself as soon as the ghost is there |
| `pace` | both walk at the usual speed of the armour, whoever is in front. The ghost walks faster when he is 300 units behind | | |
| `button` | in the lift the line "Press ... for the top floor" | use, in the first 3 s | pressed after 3 s (before: after 0.9 s) |
| `jump` | the helicopter hits the lift: his armour burns and comes off, he takes Price's armour off, calls the second lift, **jumps across himself, turns round and sees Price come after him**. Then he is free in the second lift, where Yuri stands | look around | |
| `glass` | the line "Shoot the glass away" while Yuri has his pistol out | fire: Yuri's pistol fires, and the glass breaks as soon as the second lift is there | Yuri breaks it when he jumps |
| `ghost_top` | goes on as Yuri without armour, with Yuri's own face, up to the falling restaurant | | |
| `grenade` | the doors open at the top: the line "Throw a grenade out of the lift"; he gets one if he has none | grenade | the mission's own grenade flies in any case |

How he sees with Yuri's eyes: the picture is 9 units in front of the eyes. It stays upright and turns with the head, but the first 8 degrees of a turn are left out and the rest is slowed down to 120 degrees a second, because a head jerks about more than anybody can watch. It moves at most 15 units a step, and 4 while he looks back at Price: 4.4 s after player one's jump the mission changes its Yuri's pose and his head is 36 units away at once, so the picture glides there in half a second. He can look 60 degrees to both sides, 35 up and 40 down. For the jump the picture turns to the other lift first (Yuri himself looks back over his shoulder in the air), 0.9 s later to Price. OBSERVED in the animations: where the head is and where it points; the rest is our choice.

What is kept out of his picture: each helmet that is over his face or right in front of it (his own in the van, both in the lift, where he holds them in his hand); player one's loose arms.

Price in the van: the mission has nobody there who looks like Price from the side. Its body for that scene is made for player one, who looks down at it: from the side it is a man who is folded over backwards. Player one himself is thrown about, once right through the wall of the van. So until the doors open a third body in the armour sits in Price's place, for player two alone. It uses Yuri's own way to sit, turned round to the other bench, from its quiet middle and at 0.3 of the speed. Its eyes are 4 units from player one's. At the doors it is gone, and player two sees player one himself get up and walk out. Where everything is: OBSERVED in the animations; how it looks: GUESS.

In the lift Price lies on his back from about 1.0 s of the first half to 7.2 s of the second. A player's body can't lie: it would stand 40 units deep in the floor beside him. So for that time player two sees the arms and the chest plate of Price's scene, and player one's body only when he gets up. OBSERVED in the animations, STAND-IN. **That is a makeshift**: the arms and the plate lie there without a man. No animation in the mission has a man in armour who lies like that, and a wrong one would be worse. At the landing Yuri's own knees are at the lower edge of the picture for 0.2 s: he crouches. That stays, too: a camera further in front would be in the wall of the lift.

He is free in the second lift 9 units beside Yuri's feet: those are in the wall beside the door, and a player would be stuck there (the walls: OBSERVED in the level file). As long as he sits in Yuri's head he can't lie down.

What happens when something goes wrong (STAND-IN, each played):

- Player two is down when the helicopter is shot: he is helped up first, as before, and is Yuri. If he is down all the same when the lift is hit, he sees Price's scene as before, and wears another face than Yuri's until the jump is over, because that Yuri stands beside him.
- Player one does not jump: the mission fails as before. Player two waits in the other lift and looks at him.
- Player one jumps in the very moment in which his lift lets go: the mission takes that for a good jump and does nothing more, he would fall for ever. After 8 s our script lets the mission fail, with "Player one fell." as the reason.
- Player one jumps as soon as the second lift is there, before Yuri does: he may. Nobody tells player two then that Price still has to jump.
- The ghost does not get to the man on the street or into the lift: after 15 and 6 s he is put there, so nobody waits for somebody he can't see. If he is near and still not there, because somebody stands on his place, he is taken as arrived after 30 and 12 s.
- Player one runs out of the lift before the doors shut: put back.
- The mission has no Yuri: nobody waits for him, and nothing of this happens.
- The restaurant falls: the ghost is seen again when player two is in player one's scene and so out of sight. From there on all is as before.

Left as it is, on purpose:

- The man on the street is not seen from Yuri's head: 3 seconds, and player two can knock him down himself.
- The button is not pressed from Yuri's head: too short.
- The marker is not on player two: he would see it in his own picture. Each player has the arrow to his partner.

### From the restaurant on

When the floor is gone Yuri is pinned down and stays behind.

| Part | Price | Player two |
|---|---|---|
| Pinned down, 16 s | climbs down to Yuri, talks to him, leaves | lies there and looks out of Yuri's eyes; sees the whole Price, not only his hands |
| The split, up to 90 s | runs up the stairs, jumps, fights in the helicopter | taps the use key 16 times to pull himself free, goes after him: slow, wounded, empty hands, and no obstacle for Price where it is narrow. On the way is a ledge that needs the jump key, a line tells him. While the crash makes the screen black for both he stands still. From the roof he sees the crash |
| Price wakes up and crawls | as always | still free; Price can't see him |
| Makarov walks up to Price, 14 s | lies there | sits in the head of the mission's Yuri, 250 units from Makarov, and sees Yuri's own arms with the pistol. The view stays on Makarov, upright |
| The click, 1 s before the shots | sees time slow down, then Yuri | time runs at 0.4 for both, his screen asks for the fire key. His click fires Yuri's pistol at once and ends the slow motion. Without a click Yuri fires by himself: the scene waits for nobody |
| The shots, 7.5 s | sees Yuri come in | every further click is a shot too; is hit after 2.2 and 3.0 s, from then on he sees what Yuri's head sees and falls with it, and after 4.9 s: black |
| The last fight | tackles and holds Makarov | from 5.1 s on he sees it through Price's eyes, and some of his keys count too, see "Keys" |

- Yuri can't die early, and nothing he does can fail the mission. If he falls off the building he is put back to where he last stood well, because the mission's trap down there would kill Price. In the restaurant that happens as soon as he is below the floor, see "The way out of the restaurant". The third time within 10 seconds his keys do nothing for 3 seconds.
- His shots can't change the last scene: they are light and sound from Yuri's pistol, no bullets. Who hits whom is fixed.
- Later start points: `restaurant_exit` and `finale_chopper_sequence` begin with Yuri beside Price, `finale_crash_site` in his place for the shots, `finale_beatdown` and `finale_ending` after his death. At `finale_crash_site` the mission makes Makarov and Yuri only after 5 s; until then player two's screen is black and he stands still.

### Where the mission's Yuri is

His last scene begins at 775 -355 8105, seen from there Makarov is 142 to 91 degrees (at first lying, then walking, at the shots 96), all at the same height. OBSERVED in the animations. Our script brings the mission's Yuri there itself (`waits_for_his_scene`), holds him in the first pose of the scene and hides him until it begins. The mission alone does not get him there:

- Its command for that, `teleport`, does nothing when the way is longer than 100 units and one of the two players has a free line to the actor or to the new place, wherever he looks. OBSERVED in the game's code at 113BC0. The command `forceteleport` doesn't ask.
- After the split Yuri also lies in the restaurant in a loop without an end, and that would pull him back. DERIVED, STAND-IN.

For one player that is no problem: the scene moves Yuri when it begins. If he should still be somewhere else, player two's eyes stay at the right place without him.

### Keys

What the mission asks for from the crash on. OBSERVED in `maps/dubai_finale` and in the marks of the animations; the seconds are mission time.

| When | Key | Too late | Whose |
|---|---|---|---|
| Price crawls, from 15.3 s after Makarov appears | fire, a new press for each of the three steps, not older than half a second when the last step ends (three steps: 9.7 s) | Makarov has got up after 25 s and waits 3 s more. Then Price is dead at 42 s | player one |
| 3 s after Yuri came in | use, twice: Price begins to get up | 2.2 s after the end of that scene | player one |
| right after it | use, twice | the same | **both** |
| first punch | use, when the word appears | about 1.6 s (the scene runs at a tenth of its speed meanwhile) | player one |
| Price strangles him, 3.7 s | aim and fire, each at least once, and a new press of one of them every 0.9 s | at once | **both** |
| second punch | use | as above | player one |

Where it says player one the mission reads his keys directly, and our script can't add to them. Player two gets a line on his screen when his keys count. For the first two presses of use, which only Price can do, the line says that he has to tell him.

### What the runs showed

Two test players, start point `finale_crash_site`, first run (2026-12-23-19-30-33). OBSERVED: player two had the pistol and the line of text. Two things were wrong:

1. **He looked up a wall instead of at Makarov.** He was never on the roof. He stood in the street when the mission made its Yuri there, had a free line to him, so `teleport` did nothing, and player two was tied to a Yuri in the street, 8000 units below. The test player wanted to look at player one and got as far as the 40 degrees we allow. Now both are put on the roof, whatever player two sees.
2. **The mission failed three times out of three, after 47.15 s.** That was the crawl: nobody pressed fire. The test players should have, but the console command `cw3_pilot_use 5` does not exist, only a script can make that setting. Played offline with the mission's own scripts and no keys it fails at the same moment (STAND-IN, 47.10 s). Our script had no part in it. Now `cw3_pilot use 6` works in the console: player one taps use, fire and aim every 0.4 s, player two aims at Makarov and shoots and taps the same keys later. With them the mission's own scripts run from the crash to the credits, 151.6 s after the start (STAND-IN).

**With both mended the end works** (run 2026-12-23-20-52-01, OBSERVED): player two was in Yuri's place, shot first, was shot, saw the last fight, and both saw the credits. 223 s, no restart, no script error, all 894 compared moments equal. What comes after the credits nobody has seen.

**24 December, version 0.5.1 and the build before it** (OBSERVED, test players; no script error and both PCs in step in all of them):

| Start | Run | What happened |
|---|---|---|
| `default`, `lobby` | 15-43-05 | the van, the street, the lobby to the upper hall; from `lobby` on into the lift |
| `elevator` | 15-21-12 | the lift moves. The helicopter was down after 36 s, player one jumped although player two stood in his way, both were at the top with 229 s on the clock |
| `top_floor`, `restaurant_entrance` | 15-25-21 | the clock, the lounge, the floor falls. Then nobody pressed the key that keeps them from falling |
| `restaurant_destruction` | 15-31-20, 15-39-51 | player two pulled himself free, stood where Price had stood, and was put back when he was pushed over the edge. Then the mission failed as expected: the test puts player one on the roof, and he does not jump |
| `finale_crash_site` | 15-34-29 | from the crash to the credits. Player two shot first, was shot, saw the end |

In the last one his camera was wrong: up to 40 units beside Yuri's head, so that he saw Makarov at the edge and hardly ever his own pistol. A camera that is tied so that it turns with something is 60 units along that thing's own up, not straight up. Yuri's head hangs down to one side while he waits, and our script did not know that rule (OBSERVED: the places in the list of that run fit it to 3 units on average). Also seen there: the name of player one and the arrow to the partner hung in the picture, and Price's loose arms beside his body.

**The rescue in the restaurant did not work yet** (same run, `restaurant_destruction`, OBSERVED): player two was Yuri under the rubble, but the count of his key presses was refused as a script error 330 times, so he never got free. That is mended, and seen on 24 December: he gets free.
The mission also failed 12 times there, each time 10 s after the checkpoint "leaving_restaurant". That was not player two: test player one had left the restaurant in time, then his path led him back in, and he missed the 10 s for the stairs (OBSERVED: his places in the log; DERIVED: 3535). A person does not do that.

### The way out of the restaurant

Read on 24 December in the level file (`content/tests/play-dubai.js` plays it with the real heights, edges and zones). The lower edge has been seen in the game since: he was put back, and the trap did not spring. The rest of the way, up to the roof, nobody has walked as player two yet.

The floor hangs down to the west, from 7757 to 7605. Price's scene leaves him at -1139 -174 7608, 8 units from its lower edge, and that is where player two gets free. Beyond the edge is nothing, and the mission's trap, a zone that reacts to both players and kills Price, begins at 7584. OBSERVED.

| What was wrong | Now |
|---|---|
| Player two was put back only after a fall of 90 units. The trap is 24 units below his first place: one step over the edge and Price was dead | put back as soon as he is, or is about to be, 15 units below that place |
| Beside the hanging floor is a slab at 7592 without a way out. Who fell less than 90 units stayed there until the last scene | the same |
| Under the bar he was hidden but solid, on the straight line from Price's place to the stairs, his head 20 units above the floor. OBSERVED in the run: player one stood against him 9 times and on his head twice | no obstacle while he is in Yuri's place |
| When he is free the mission's Yuri is hidden, but was still solid, on player two's way | no obstacle |

Found on the way and mended: player two's help to strangle Makarov caused script errors before the mission had begun to count; and the mission lets its Yuri die 4.5 s after he came in, but our script still wanted to show him to player two after 7.5 s. That could have left player two in the dark until the credits (DERIVED).

### New on 24 December

Five readers walked the mission from the van to the credits on paper. What was real is mended in the script and played offline (STAND-IN, each with a check that fails without it); the game has not run it yet:

- the armour: healing after somebody was down, player two's pace, the one who is left behind (rows 3, 3b)
- the lifts: rows 5, 5b, 5c, the crouching in row 6
- the checkpoints: all that is under "Checkpoints" as ours or as "none is written now"
- the way to the roof: no obstacle for Price, the jump key for the ledge, player one is fetched from 100 units on instead of 400
- from the van to the second lift, after two more readers: Price in the van, the helmets, the soft turning, the gliding picture, the place in the second lift, no lying down in Yuri's head, the face of a player two who was down, the ghost that is stuck, the jump that comes too late; all under "From the van to the restaurant"
- in Yuri's head: the camera is where the face is, the view stays on Makarov, he sees his fall to the end; no names, no arrow, no loose arms
- the last picture: row 13

## Settings

The lift's speed (`scr_elevator_speed`) and the length of the clock (`makarov_escaping_time_left`) are settings that the mission writes and reads back. Co-op gave scripts nothing for them: the lift stood still, the clock had 0 seconds. `src/scripts.c` now gives a script back what a script of the same mission wrote. OBSERVED on 24 December: the lift moves, the clock runs. `vision_set_current` can be read in the same way; our colours (row 9) and our clock (row 7) stay out by themselves then (STAND-IN).

`player_view_pitch_up` and `_down` (flags 1C0h, OBSERVED at DD03 and DD39) can be read in co-op, so the view limits come back after the restaurant.

## Only a run can show

- the whole mission in one go, from `default`
- the van from Yuri's head: is the collar of the armour in the picture, does the man in Price's place look right: does he sit on the bench, are his hands where the gun lies, is it a jump when player one himself gets up at the doors; is the slowed down turning easy to watch (GUESS: yes)
- the ghost: does the unseen Yuri walk his whole way (his orders come from zones that the players touch; DERIVED), does anything of him show: his name, a dot on the compass, a shadow, his shots. His voice is still heard, from where the ghost is
- the button: does the slow hand look like a hand that waits, and does the mission hear the press
- the jump: does he see it as a jump, is Price in the picture afterwards, do the arms change to Price's body without a hole
- 4.4 s after player one's jump: is the gliding of player two's picture pleasant, and can he walk about freely in the second lift from his place beside Yuri
- the jump that comes too late: does the mission really fail after 8 s, and is the reason on both screens
- a checkpoint that is loaded in the middle of a scene: the mission makes one at the doors of the van (366) and one before player one's jump (1161)
- is it too hard with one gun less: the ghost shoots at nobody
- the ledge on the way to the roof (near x -490): does the jump key take player two over it in his slow walk
- the lift: is player two pushed away from Yuri softly, or does he shake
- in Yuri's head: is the camera in front of his face now, is the pistol in the picture, how does the fall look
- the view in shared scenes; the helmet picture on player two's screen; the armour on the moving body
- restaurant: does player two get up the stairs. `local/turns/dubai-two.gsc` (not in the repository) tries that and the jump between the lifts: "TEST DUBAI RESTAURANT as it should be", "TEST DUBAI LIFT as it should be"
- the films (Makarov on the screens): both PCs now get the same answer when the script asks whether one still plays (`src/films.c`, tested outside the game only). Before that they most likely caused the one difference that two people had here (docs/PROGRESS.md, 20:36)
- Yuri: what he sees from the floor, whether he gets up the stairs, whether the hints on his screen show the right key
- his place for the shots: is the view of Makarov free all the time (the status line `pilot` of the test player says "nothing in between" or "something in between"), and does the mission's Yuri begin his scene without a jump
- a start before the crash: does Makarov lie in the right place when player two watches from the roof. The line "is in Yuri's place for the last scene" gives his distance, it has to be about 270
- the last fight with two people, each at his own keys
- the end: after the last picture the mission asks for `sp_intro`, the first mission. `src/saves.c` drops that, and the session ends for both (STAND-IN: `src/test/test_saves.c`); not yet seen in the game
- both PCs at the same step through the whole finale, with its two melee prompts

Offline: `content/tests/play-dubai-yuri.js` (player two as Yuri from the van to the restaurant: the mission's own functions, with the lengths, marks, places and head turns of the animations), `content/tests/play-dubai.js` (the street, the lifts, the checkpoints, the restaurant, the last picture), `content/tests/dubai-rescue.js` (all the rest). In the game: `restaurant_destruction`, `top_floor`, `elevator`, `restaurant_entrance`, `finale_chopper_sequence`, then `default`.
