<h1 align="center"><img src="docs/pictures/banner.png" alt="Modern Warfare 3 Campaign Co-op Mod" width="100%"></h1>

<p align="center">
  <a href="https://github.com/nashdoggers/modern-warfare-3-campaign-coop-mod/releases/latest"><img src="https://img.shields.io/github/v/release/nashdoggers/modern-warfare-3-campaign-coop-mod?style=for-the-badge&label=download&labelColor=171c1b&color=537228" alt="Download the latest version"></a>
  <img src="https://img.shields.io/badge/players-2-333d3b?style=for-the-badge&labelColor=171c1b" alt="Two players">
  <img src="https://img.shields.io/badge/windows-11-333d3b?style=for-the-badge&labelColor=171c1b" alt="Windows 11">
  <a href="LICENSE"><img src="https://img.shields.io/badge/licence-MIT-333d3b?style=for-the-badge&labelColor=171c1b" alt="MIT licence"></a>
</p>

<p align="center">
  <b><a href="#install">Install</a> · <a href="#play">Play</a> · <a href="#which-missions-work">Which missions work</a> · <a href="KNOWN-ISSUES.md">Known issues</a> · <a href="https://github.com/nashdoggers/modern-warfare-3-campaign-coop-mod/issues/new/choose">Report a bug</a></b>
</p>

Play the campaign of Call of Duty: Modern Warfare 3 (2011) with a friend, each on your own PC.

> **Early test version.** Five missions have been finished by two people. Nobody has played the whole campaign with it yet, so expect bugs.

![Player two covers player one, who carries Soap through the streets](docs/pictures/blood-brothers.jpg)
*Blood Brothers: player one carries Soap, player two keeps the enemies off them.*

| Turbulence | Hunter Killer |
|---|---|
| ![Both players on the snow after the plane crash](docs/pictures/turbulence.jpg) | ![Player two on a diving sled under the submarine](docs/pictures/hunter-killer.jpg) |

## What player two gets to do

Player two isn't just a second gun. Many missions give them their own part:

| | Mission | What player two does | Status |
|---|---|---|---|
| <img src="docs/pictures/icon-eyes.png" width="48" height="48" alt=""> | **Dust to Dust** | Plays as **Yuri** for the whole mission, next to Price, right up to the showdown with Makarov | 🟢&nbsp;Fully&nbsp;working |
| <img src="docs/pictures/icon-eyes.png" width="48" height="48" alt=""> | **Prologue** | Sees it all as **Captain Price**, at the side of the wounded Soap | ⚪&nbsp;Not&nbsp;tested |
| <img src="docs/pictures/icon-gunner.png" width="48" height="48" alt=""> | **Iron Lady** | Second gunner in the **AC-130**, with their own guns, zoom and targeting screen | 🟡&nbsp;Partially&nbsp;tested |
| <img src="docs/pictures/icon-keys.png" width="48" height="48" alt=""> | **Hunter Killer** | Rides their own diving sled, and you turn the two missile keys together | 🟢&nbsp;Fully&nbsp;working |
| <img src="docs/pictures/icon-floating.png" width="48" height="48" alt=""> | **Turbulence** | Floats through the zero gravity fight on the plane with you | 🟢&nbsp;Fully&nbsp;working |
| <img src="docs/pictures/icon-plane.png" width="48" height="48" alt=""> | **Scorched Earth** | Flies the **A-10** strafing runs | ⚪&nbsp;Not&nbsp;tested |
| <img src="docs/pictures/icon-drone.png" width="48" height="48" alt=""> | **Down the Rabbit Hole** | Steers the **drone** and fires its missiles | ⚪&nbsp;Not&nbsp;tested |
| <img src="docs/pictures/icon-tank.png" width="48" height="48" alt=""> | **Goalpost** | Fires the **tank's** main gun | ⚪&nbsp;Not&nbsp;tested |

What player two sees, from our test runs:

| Dust to Dust: you're Yuri | Prologue: you're Captain Price |
|---|---|
| ![Player two is Yuri, aiming at Makarov](docs/pictures/dust-to-dust.jpg) | ![Player two looks down at Soap on the stretcher](docs/pictures/prologue.jpg) |

| Iron Lady: the AC-130 | Goalpost: the tank |
|---|---|
| ![The targeting screen of the AC-130 above Paris](docs/pictures/iron-lady.jpg) | ![On top of the tank, its main gun has just fired](docs/pictures/goalpost.jpg) |

| Down the Rabbit Hole: the drone | Scorched Earth: the A-10 |
|---|---|
| ![The view of the drone above the mine, enemies marked in red](docs/pictures/rabbit-hole.jpg) | ![The gunsight of the A-10 above a street in Berlin](docs/pictures/scorched-earth.jpg) |

In every mission:

- Revive each other when one of you goes down.
- Share checkpoints.
- Close the game and go on later: **Continue** in the launcher starts at the last big part you reached.
- If one of you drops out, that player can join again and you go on together.
- In many cutscenes, player two can run around while player one is stuck in the scene.
- If you get stuck, hold use and melee for three seconds to jump to your partner.

## Install

You both need Windows 11, your own copy of the game on Steam, and the same version of this mod.

1. [Download the zip](https://github.com/nashdoggers/modern-warfare-3-campaign-coop-mod/releases) and unpack it into a new folder, not into the game's folder.
2. Start `ChungusWarfare3.exe`. Windows may warn you, because the program is not signed.
3. Press **Install the mod**.

## Play

1. Player one picks a mission and presses **Host this mission**.
2. Player two types in player one's address and presses **Join**. On the same home network, the address can stay empty.
3. The mission starts by itself when you're both in.

![The launcher: missions on the left, Host and Join at the bottom](docs/pictures/launcher.png)

![Player one hosts, player two joins, over the same home network or a VPN](docs/pictures/two-pcs.png)

**Not in the same house?** The mod currently works over LAN connections only. We use [Radmin VPN](https://www.radmin-vpn.com/), which is free and makes your two PCs act as if they were on the same network. Type in the address that Radmin VPN shows for player one. Don't open a port on your router.

**Getting short freezes?** Set the game to **Windowed (no border)** in its video settings, on both PCs. Alt+Tab in full screen makes both games pause.

Step-by-step help is in the [full guide](docs/INSTALL.md).

## Which missions work

| Status | Missions |
|---|---|
| 🟢 **Fully working:** two people finished it | Hunter Killer, Persona Non Grata, Turbulence, Blood Brothers, Dust to Dust |
| 🟡 **Partially tested:** two people played part of it | Black Tuesday, Back on the Grid, Iron Lady, Stronghold |
| ⚪ **Not tested:** only our test program has been in it | Prologue, Mind the Gap, Davis Family Vacation, Goalpost, Return to Sender, Bag and Drag (both parts), Eye of the Storm, Scorched Earth, Down the Rabbit Hole |

## Before you play

- **Only play with a friend you trust.** Your games connect directly to each other.
- **Don't start multiplayer while the launcher is waiting for the game.** This mod is for the campaign only.
- Your saves and game files are not replaced. **Remove the mod** in the launcher takes it out again.

## Credits

- Main developer: nashdoggers
- Playtesting: nashdoggers and Scur
- Uses code from [mw2_enhanced](https://github.com/stxlvn/mw2_enhanced/tree/v1.7.5) by stxlvn (MIT), see [src/THIRD-PARTY.md](src/THIRD-PARTY.md) and [content/THIRD-PARTY.md](content/THIRD-PARTY.md)
- Helped by the work of [MW32011NCP](https://github.com/k8se10/MW32011NCP), [OpenAssetTools](https://github.com/Laupetin/OpenAssetTools), [gsc-tool](https://github.com/xensik/gsc-tool), [coop-anything](https://github.com/cranebeaker/coop-anything), [cooperative-warfare-mw3](https://github.com/noyunoya/cooperative-warfare-mw3), [COD-MW3-2011-Split-Screen-Patch](https://github.com/XssentialPilar/COD-MW3-2011-Split-Screen-Patch) and [cod4_enhanced](https://github.com/stxlvn/cod4_enhanced)

Want to build it yourself? Run `build.cmd`, then see [docs/LOADER.md](docs/LOADER.md).

Free, unofficial fan mod with no game files in it, not connected to Activision or Valve. Our code is under the [MIT licence](LICENSE).
