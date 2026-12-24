# Chungus Warfare 3

The campaign of Call of Duty: Modern Warfare 3 (2011) for two players, on two PCs, each with his own copy of the game. For the current 64-bit Steam version, Windows only.

- **Download:** [the newest version](https://github.com/nashdoggers/chungus-warfare-3/releases)
- [Known issues](KNOWN-ISSUES.md)
- [Report a bug](https://github.com/nashdoggers/chungus-warfare-3/issues/new/choose)

Free, unofficial fan mod. Not affiliated with or approved by Activision, Infinity Ward, Sledgehammer Games or Valve.

**Status: early test version.** Two people have finished five missions together. **Nobody has played the whole campaign with it yet.** If you want a campaign that you can play through together from start to end, it is too early.

## What works
State of 2026-12-24. What was seen in the running game, with dates: [docs/PROGRESS.md](docs/PROGRESS.md).

- One player hosts, the other one joins, and the mission starts for both. Both walk, shoot and fight the same enemies.
- When one goes down, the other one can revive him. When nobody helps him in time, or both are down, the mission starts again for both, from the last checkpoint if there is one.
- Player two gets parts of his own: he is Yuri in Dust to Dust, flies the plane in Scorched Earth, steers the drone in Down the Rabbit Hole and sits at the big gun of the tank in Goalpost. In many scenes that were made for one player he walks about freely.
- Who is stuck or locked out holds use and melee together for three seconds and jumps to his partner. Tested outside the game only.
- **Two people on two PCs** have finished five missions together, on 24 December with version 0.5.2, and played parts of four more.
- Everything else was tried with two copies of the game on one PC, steered by a test program, mostly with players who cannot die.

| Mission | What was tried with two players |
|---|---|
| Hunter Killer, Persona Non Grata, Turbulence, Blood Brothers, Dust to Dust | Two people on two PCs, from the first to the last second. |
| Black Tuesday | Two people, nearly to the end. Test program: the end. |
| Iron Lady, Back on the Grid, Stronghold | Two people, the first minutes. Test program: parts of the rest. |
| Goalpost, Mind the Gap, Bag and Drag (both parts), Eye of the Storm, Return to Sender, Scorched Earth, Down the Rabbit Hole, Davis Family Vacation, Prologue | Test program only: two to six minutes in parts of each. |

After a mission the next one starts by itself. That was seen with the test program only: from Black Tuesday into Hunter Killer, from there into Persona Non Grata and on into Turbulence, and from Davis Family Vacation into Goalpost. The Switch button took both games from Black Tuesday to Hunter Killer. Not seen in the running game yet: skipping the film before a mission with a key.

Davis Family Vacation has a disturbing scene. Alone the game lets you skip it. For two players it always plays.

Every mission that two people have not finished yet is an experiment. It may start badly, stop halfway or crash.

## What you need
- Two PCs with Windows 11. Windows 10 was not tested.
- **Each player needs his own copy of the game on Steam**, on his own account. The mod contains no game files and does not replace the game.
- The current Steam version of the game. The mod knows exactly one version and stays off with any other.
- The same package of the mod on both PCs. Best the same game language too: only English was tried.
- A friend you trust, see [Safety](#safety).

## Play
The guide for players is [docs/INSTALL.md](docs/INSTALL.md). It is also in the package, as `READ ME FIRST.txt`. In short:

1. Both unpack the package into a folder of its own, start `ChungusWarfare3.exe` and press **Install the mod**.
2. The first player picks a mission and presses **Host this mission**.
3. The second player types in the first one's address and presses **Join**. In the same home network the address can stay empty.

**In different homes** you need a VPN program that joins your two PCs into one private network. We used Radmin VPN; others were not tried. The address to type in is the one that the VPN program shows. Please do not open a port in your router for now: anybody who finds it could join your game.

## Safety
- **Play only with a friend you trust.** Your two games are directly connected, with network code from 2011. We cannot promise that a person with bad intentions could do no harm to your PC that way. The mod does not encrypt the connection.
- **Never start multiplayer while the launcher waits for the game.** The mod is for the campaign only and is made to refuse multiplayer, which is watched by VAC. We cannot promise how Valve or Activision treat a mod.
- Changing the game may be against its licence terms. You use the mod at your own risk.

## What it changes and what it switches off
- While you play together, the game does not log on to its online service, and the mod answers the game's question whether you are logged on there. The game connects straight to the other PC. There is no matchmaking and there are no Steam invites.
- Steam's check that you own the game, bans and the protection against cheating are not touched.
- No file of the game is changed. The mod lies in a folder of its own, `cw3coop`, and is active only for a start through the launcher. A normal start from Steam runs without it. **Remove the mod** in the launcher takes it out again.
- Your saved games, your profile and your achievements stay as they are during a co-op game. Only `config.cfg`, the game's own file with keys and picture settings, is written.

## Something does not work
Look into [KNOWN-ISSUES.md](KNOWN-ISSUES.md) and "If something goes wrong" in [the guide](docs/INSTALL.md) first. For a report, we need the mission, the place, and the file `cw3coop.log` from the folder `cw3coop` in the game's folder, best from both PCs. The log can contain network addresses, yours and your friend's: open it and replace them with x before you send it. Send no other file of the mod and no files of the game.

A security problem does not belong in a public report. On the page of this repository, use "Security", then "Report a vulnerability".

## Build
You need Visual Studio or its Build Tools with C++, Node.js 22, and your own copy of the game.
- `build.cmd` builds the mod and the launcher into `build/` and runs the tests.
- `node tools/release.js --game <folder of the game>` makes the package `build/ChungusWarfare3-<version>.zip`. It reads the game's files to work out our changes, and puts only the changes in. It also needs some text files of OpenAssetTools, see [docs/FASTFILE-X64.md](docs/FASTFILE-X64.md).
- Some comments in the code name notes in docs/re and tools in tools/re. Those are our research on the game's program and not part of the public repository.
- How it works: [loader and launcher](docs/LOADER.md), [scripts](docs/SCRIPTS.md), [testing](docs/TESTING.md), [missions](docs/missions).

## Credits
- Made by Chungus Warfare
- Main developer: nashdoggers
- Playtesting: nashdoggers and Scur
- The rabbit in our logo is a parody character, made by our group. It has no connection to Warner Bros.

Code from another project:
- [mw2_enhanced](https://github.com/stxlvn/mw2_enhanced/tree/v1.7.5) by stxlvn, the campaign co-op mod for Modern Warfare 2, version 1.7.5 (MIT). What follows it, and its licence: [src/THIRD-PARTY.md](src/THIRD-PARTY.md) and [content/THIRD-PARTY.md](content/THIRD-PARTY.md).

Findings that helped us, without code from them:
- [MW32011NCP](https://github.com/k8se10/MW32011NCP) by k8se10: where many functions of the game are.
- [OpenAssetTools](https://github.com/Laupetin/OpenAssetTools) by Laupetin and [gsc-tool](https://github.com/xensik/gsc-tool) by xensik: how the game's files and scripts are built, and the names of script commands.
- [coop-anything](https://github.com/cranebeaker/coop-anything) by cranebeaker, [cooperative-warfare-mw3](https://github.com/noyunoya/cooperative-warfare-mw3) by noyunoya, [COD-MW3-2011-Split-Screen-Patch](https://github.com/XssentialPilar/COD-MW3-2011-Split-Screen-Patch) by XssentialPilar and [cod4_enhanced](https://github.com/stxlvn/cod4_enhanced) by stxlvn: notes and ideas on playing these campaigns with two.

## Licence
Our code: [MIT](LICENSE). It does not cover the game, its names or its content.

## Rights
No game files belong in this repo or in the package. The files in `content/patches` quote a few short instructions of the game's scripts, to say where a change goes. Call of Duty and Modern Warfare are trademarks of Activision. The game, its names and its content belong to their owners, and nothing here gives you rights to them.
