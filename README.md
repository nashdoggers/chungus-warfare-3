# Modern Warfare 3 Campaign Co-op Mod

Play the campaign of Call of Duty: Modern Warfare 3 (2011) with a friend.

**[Download](https://github.com/nashdoggers/modern-warfare-3-campaign-coop-mod/releases)** · [Known issues](KNOWN-ISSUES.md) · [Report a bug](https://github.com/nashdoggers/modern-warfare-3-campaign-coop-mod/issues/new/choose)

> **Early test version.** Five missions have been finished by two people. Nobody has played the whole campaign with it yet, so expect bugs.

![Player two covers player one, who carries Soap through the streets](docs/pictures/blood-brothers.jpg)
*Blood Brothers: player one carries Soap, player two keeps the enemies off them.*

| Turbulence | Hunter Killer |
|---|---|
| ![Both players on the snow after the plane crash](docs/pictures/turbulence.jpg) | ![Player two on a diving sled under the submarine](docs/pictures/hunter-killer.jpg) |

## What player two gets to do

Player two isn't just a second gun. Many missions give them their own part:

| Mission | What player two does | Status |
|---|---|---|
| **Dust to Dust** | Plays as **Yuri** for the whole mission, next to Price, right up to the showdown with Makarov | Fully working |
| **Iron Lady** | Second gunner in the **AC-130**, with their own guns, zoom and targeting screen | Partially tested |
| **Hunter Killer** | Rides their own diving sled, and you turn the two missile keys together | Fully working |
| **Turbulence** | Floats through the zero gravity fight on the plane with you | Fully working |
| **Scorched Earth** | Flies the **A-10** strafing runs | Not tested |
| **Down the Rabbit Hole** | Steers the **drone** and fires its missiles | Not tested |
| **Goalpost** | Fires the **tank's** main gun | Not tested |

In every mission:

- Revive each other when one of you goes down.
- Share checkpoints.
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

**Not in the same house?** The mod currently works over LAN connections only. We use [Radmin VPN](https://www.radmin-vpn.com/), which is free and makes your two PCs act as if they were on the same network. Type in the address that Radmin VPN shows for player one. Don't open a port on your router.

**Getting short freezes?** Set the game to **Windowed (no border)** in its video settings, on both PCs. Alt+Tab in full screen makes both games pause.

Step-by-step help is in the [full guide](docs/INSTALL.md).

## Which missions work

| Status | Missions |
|---|---|
| **Fully working:** two people finished it | Hunter Killer, Persona Non Grata, Turbulence, Blood Brothers, Dust to Dust |
| **Partially tested:** two people played part of it | Black Tuesday, Back on the Grid, Iron Lady, Stronghold |
| **Not tested:** only our test program has been in it | Prologue, Mind the Gap, Davis Family Vacation, Goalpost, Return to Sender, Bag and Drag (both parts), Eye of the Storm, Scorched Earth, Down the Rabbit Hole |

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
