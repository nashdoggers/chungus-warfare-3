<!-- This page is also "READ ME FIRST.txt" in the package (tools/release.js). It is for people who only want to play. No tables, no
smaller headings than ##, and lines under 100 characters: some versions of Notepad do not wrap them. -->
# Play the MW3 campaign together

This is the Modern Warfare 3 Campaign Co-op Mod, a free, unofficial fan mod. Two players play the
campaign of Call of Duty: Modern Warfare 3 (2011) together, on two PCs. The program you start is
called Chungus Warfare 3.

It is an early test version. Two people have finished five missions together so far.
**Nobody has played the whole campaign with it yet.** What was tried: see "What works".

It is not connected to Activision, to the studios that made the game, or to Valve.

## You need
- Two PCs with Windows 11. Windows 10 should do too, but we have not tested it.
- Each player needs his own copy of the game on Steam, on his own Steam account. The mod contains
  no files of the game.
- The very same zip file of the mod on both PCs.
- Best the same language of the game on both PCs. Only English was tried.
- A friend you trust. See "Safety".
- If you live in different homes: a VPN program. See the part about it below.

Get the mod only from its own page, not from a copy elsewhere:
https://github.com/nashdoggers/modern-warfare-3-campaign-coop-mod

## Install, on both PCs
1. Start the campaign once from Steam, without the mod, until you see its main menu. Then close it.
2. Unpack the whole zip file into a new folder, for example on the desktop. Not into the folder of
   the game.
3. Start `ChungusWarfare3.exe`. If Windows warns you, see "What Windows asks".
4. The program finds your game by itself. If it does not, press **Choose the folder of the game** and
   show it the folder with iw5sp.exe in it.
5. Press **Install the mod**.

## Update from an older version
Both of you do this. Two different versions do not play together.
1. Close the game and our program. While the old program is open, the new one only says that it is
   already open.
2. Unpack the new zip file into a new folder and start the `ChungusWarfare3.exe` in there. Windows
   may warn you again.
3. Press **Update the mod**. You do not have to remove the old version first.
4. Delete the folder of the old version. The program in it would offer to put the old version back.

## Play
1. The first player picks a mission and a difficulty and presses **Host this mission**. The game
   starts. Leave our program open.
2. The second player presses **Join**. The game starts there too. He leaves our program open as
   well. In the same home the address can stay empty.
3. If nobody is found: the first player reads out the address that our program shows, for example
   192.168.1.20. The second player closes the game, types the address in and presses **Join** again.
4. The mission starts by itself when both are in. Loading can take two minutes; the slower PC
   decides. Do not click through the menus of the game while you wait.

## You and your friend are in different homes
You need a VPN program: one that joins your two PCs into one private network over the internet. We
used Radmin VPN, which costs nothing. Others of this kind, such as Tailscale, ZeroTier or Hamachi,
may work too, but we have not tried them.

1. Both of you install the same VPN program, from its maker's own page.
2. One of you creates a private network in it, with a name and a good password. The other one joins
   it. Do not use one of the public networks that such programs offer.
3. Wait until each of you sees the other one as connected in the VPN program.
4. The first player presses **Host this mission**. Then he reads out the address that the VPN
   program shows for his PC. Radmin VPN has it at the top of its window. Our program shows it too,
   when he clicks "Other networks". What our program calls "Your address at home" does not work
   from outside.
5. The second player types in this VPN address and presses **Join**. An empty address is not enough
   here.
6. When you are done, close the VPN program or leave the network.

A VPN that only hides where you surf from does not help. Switch it off while you play.

Please do not open a port in your router for now ("port forwarding"). Anybody who finds an open
port could join your game.

## What Windows asks
- **"Windows protected your PC":** the program is not signed, so Windows does not know it. If you
  got it from the people who make it: More info, Run anyway.
- **There is no "Run anyway":** then this mod cannot run on that PC. Please do not switch off a
  protection of Windows for it.
- **May iw5sp.exe use the network?** That is Modern Warfare 3. Allow it, on both PCs. If you are
  asked for the kind of network, take Private. With a VPN take Public too, because Windows often
  counts a VPN as public. The question can hide behind the game: press Alt+Tab. If Windows asks
  nothing, the game may be allowed already.
- **A virus scanner takes winmm.dll away:** the mod is a file with that name, and some scanners do
  not like that. Do not switch the scanner off. Tell the people who make the mod its name and its
  message.

Our program never asks for a password or for administrator rights.

## While you play
- **The film before a mission:** each of you sees it on his own PC. Space, Enter, Esc, F or a mouse
  click skips it, only for you. The mission starts when both are done.
- **Black Tuesday** begins in the crashed car. The second player sits in it too and can look round.
  To skip those 50 seconds, both hold the use key (F) for a second.
- **One of you is down:** the other one goes to him in time and holds the use key.
- **You are stuck or locked out:** hold the use key and the melee key together for three seconds (F
  and E, if you never changed them). You jump to your partner. It works for both of you, but not in
  a scene and not while one of you is down.
- **Nobody helped in time, both are down, or the mission fails:** it starts again for both, from the
  last checkpoint if there is one, else from the beginning.
- **You look through your friend's eyes and cannot move:** some scenes are made for one player. Most
  take about ten seconds, a few half a minute or more.
- **"Your two games are no longer the same":** one of you presses F9. You start again together.
- **Another mission:** the first player goes to our program with Alt+Tab, picks the mission and
  presses **Switch**. It takes both of you there.
- **The same mission from its beginning, or Switch does nothing:** both close the game. Then start
  with Host and Join as before. If the button is called **Continue**, press **Start over** beside it.
- **You want to stop, or the game crashed:** close the game. Next time the first player picks the same
  mission and presses **Continue**. The line below its title says where you begin: at the last large
  part you reached, not at the last checkpoint. The friend joins as always. If you had not come that
  far, there is only **Host this mission**, and it starts at the beginning.

## What works
State of 24 December 2026.

- **Two people on two PCs** have finished five missions together, on 24 December: Hunter Killer,
  Persona Non Grata, Turbulence, Blood Brothers and Dust to Dust. They have played parts of Black
  Tuesday, Back on the Grid, Iron Lady and Stronghold.
- **Two copies of the game on one PC,** played by a test program, have run parts of all the other
  missions in the list, mostly two to six minutes of each. The players there mostly could not die.
  Expect trouble in them.
- **After a mission the next one starts by itself,** even one that nobody has tried. We saw that
  only with the test program, from Black Tuesday into Hunter Killer, from there into Persona Non
  Grata and Turbulence, and from Davis Family Vacation into Goalpost.
- **Davis Family Vacation has a disturbing scene.** Alone the game lets you skip it. For two
  players it always plays. It comes by itself after Mind the Gap.
- **Not seen in the game yet:** the jump to your partner.

In the list of our program each mission has a tag. "Fully working" are the five that two people have
finished, "Partially tested" the four they have begun. All others are "Not tested": they may start
badly, stop halfway or crash.

## If something goes wrong
- **"This is another version of the game":** the mod knows only one version of the game. Let Steam
  update it and check its files. If that does not help, the mod needs a new version too.
- **The second player finds nobody:** has the first one started the game with Host or Continue? Is it the right address?
  Did Windows ask about the network, on either PC? To allow it later: Windows Security, Firewall &
  network protection, Allow an app through firewall, Change settings. The game is in that list as
  "iw5sp" or as "Call of Duty: Modern Warfare 3 (2011)", perhaps as both. Tick it under Private, and
  with a VPN under Public too.
- **"The two PCs do not fit together":** most likely one of you has an older version. Both close the
  game and install from the same zip file. See "Update from an older version".
- **The picture stands still for a second or two:** the two games wait for each other. It happens
  when one of you switches to another window with Alt+Tab while the game is in full screen. Both
  choose **Windowed (no border)** in the video settings of the game.
- **You are stuck:** hold use and melee for three seconds to jump to your partner. If the mission
  still does not go on, do the same as after a crash.
- **The game crashed:** both close the game. The first player presses **Continue**, or **Host this
  mission** if there is no Continue. The second one presses **Join**.
- **Something else, or it happens again:** send the file `cw3coop.log` to the people who
  make the mod, best from both PCs, and say which mission it was and where. To find it, in Steam:
  right-click the game, Manage, Browse local files, folder `cw3coop`.

**Before you send the log:** it can contain network addresses, yours and your friend's. Open the file
with Notepad and replace every number that looks like 192.168.1.20 with x. Never put it on a public
page without looking. Send no other file: `launcher.ini` and `cw3-last.ini` can contain your friend's
address too.

## Safety
- **Play only with a friend you trust.** Your two games are directly connected, with network code
  from 2011. We cannot promise that a person with bad intentions could do no harm to your PC that
  way. Do not play with strangers.
- **Never start multiplayer while our program waits for the game.** The mod is for the campaign only.
  Multiplayer is watched by VAC, and we cannot promise how Valve or Activision treat a mod.
- The mod does not encrypt the connection.
- Changing the game may be against its licence terms. You use the mod at your own risk.

## What the mod does and does not do
- **Switched off while you play together:** the game does not log on to its online service, and the
  mod answers the game's question whether you are logged on there. The game connects straight to
  your friend. So there are no Steam invites and no search for players.
- **Not touched:** Steam's check that you own the game, bans, and the protection against cheating.
- It changes no file of the game and no setting of Windows. It lies in the folder `cw3coop` in the
  game's folder. Only while a co-op game starts, one file, `winmm.dll`, is next to the game. A
  normal start from Steam is without the mod.
- Your saved games, your progress and your achievements stay as they are. Only the game's own file
  for keys and picture settings, config.cfg, is written, as always.

## Remove it
Close the game and press **Remove the mod**. The program deletes only what it and the mod have put
there. The log goes too: if you want to send it, do that first. Then delete the folder you unpacked.

By hand: delete the folder `cw3coop` in the game's folder, and the file `winmm.dll` next to
iw5sp.exe if there is one. If you use another mod with a file of that name, leave that file alone.

Main developer: nashdoggers. Playtesting: nashdoggers and Scur.
Code from other projects: see LICENCES.txt.
