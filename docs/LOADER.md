# The loader, the core and the launcher

`build/winmm.dll` goes next to `iw5sp.exe`. Windows then loads it with the game instead of its own winmm.dll. It passes every winmm call on, starts our core (`src/mod.c`) and the core starts the parts of the mod.

## Build
- `build.cmd` builds `build/winmm.dll` and `build/ChungusWarfare3.exe` (the launcher) and runs the tests (about 30 seconds). It needs Visual Studio or its Build Tools with C++, and finds them itself. Warnings are errors (`/W4 /WX`), and so are failed tests.
- `build.cmd install` does the same and then copies the DLL into both test copies (`copies.A` and `copies.B` in `local/game.json`). It refuses a folder inside a Steam library, and it fails while a copy is running.
- `build.cmd public` does the same as `build.cmd`, but makes the launcher for everybody, `build/public/ChungusWarfare3.exe` (see "Two versions" below).
- From Git Bash: `MSYS_NO_PATHCONV=1 cmd /c '.\build.cmd install'`
- Exit codes: 0 good, 1 failed, 2 built but a part is left out because it does not compile or link, 3 another build was running for 2 minutes.
- To remove the mod from a copy: delete `winmm.dll` and the `cw3coop` folder, or use Remove in the launcher.
- The version is in `src/mod_version.h`, for the DLL, the launcher and the package.

## Parts
A part is `src/<name>.c`, with more files as `src/<name>_*.c`. It has one `const cw3_module mod_<name> = {"<name>", install, frame, stop};`. The names and their order are in `src/modules.c`.
- No file yet: the part is left out. The macro `CW3_NO_<NAME>` is then set for all parts, so one that uses another can do without it.
- A part that calls another one declares that in a header (`src/sync.h`). `src/modules.c` has an empty stand-in for each such call, used when the other part lacks it.
- Everything a part may use is in `src/mod.h`: settings, addresses, console, the game's settings, status, hooks and the log.
- One target can be hooked once. The core has `Com_Frame_Try`, `Com_Error`, `Com_Quit` and the start-up step 0x24A010.

```c
static int (*original)(int a);
static int mine(int a) { return original(a) + 1; }
static void install(void)
{
    void *f = game_at("Some_Function", 0x123450, "48 89 5C 24 08 ?? ??");  // NULL and a log line when the bytes differ
    HookResult r = hook_install("Some_Function", f, (void *)mine, (void **)&original);
    status_set("mypart", r == HOOK_OK ? "on" : "off: %s", hook_result_text(r));
}
```
`node tools/re/re.js dis <address> --bytes` shows the bytes. `hook_call_site` redirects a single call. `hook_remove` takes a hook out.

## Settings
`CW3_<KEY>` in the environment, else `key=value` in `<test copy>/cw3coop/cw3.ini`, else the default. For a test: `node tools/game.js start A ... --env CW3_ROLE=host`.

| Key | Values | Default |
|---|---|---|
| role | off, host, join | off |
| parts | all, none, or a list such as `gates,lan` | all |
| port | own UDP port | 28960 |
| map, start | host: the mission as a number, name or title from `cw3_missions`, and its start point. A map that is no mission of the campaign (`so_...`) only with `dev = 1` | Black Tuesday, on foot |
| peer | joiner: the host's address. Empty or `search` = look in the home network | empty |
| dev | 1 = test helpers | 0 |
| player_id | for two copies on one PC: another number for the second one. Works only with `dev = 1` and a partner on this PC (127.0.0.1) | 0 |
| once | 1 = this file counts for one start (the launcher writes it) | 0 |
| briefing | 1 = each player sees the film before a mission to the end or skips it for himself, and the mission starts when both are done; 0 = the game cuts the film when both have loaded | 1; in a test (`dev = 1` with `auto = 1` or `pilot`) 0 |

The other keys belong to the parts: see `src/mod.h` and the top of each file. The part `films` has no key: in a session a film inside a mission is over in the same step on both PCs, and the status `films` names the film and that step.

**role = off:** no part is installed and the port stays the game's own. Only the log, the command file, the frame count and `cw3_get` work. The game then behaves as without the mod, so it may go online.

## Host and joiner
- **The same mod on both PCs:** version, the very same `winmm.dll`, build of the game, and scripts. Else the joiner is not let in, and both players are told why.
- **The place is for the first partner,** also while he is away. The host knows him by his address or by the token of the last link. `cw3_leave` on the host, or a new start of the game there, makes room for somebody else.
- **A partner's packets are read by us first** (`src/lan_guard.c`). Only messages that this mod uses go on to the game, and only when they are whole and possible. A partner can only start missions of the campaign.
- **Addresses in the log are shortened** to their first number, like `84.x.x.x:28960`. A player's name is never written. Only a line in `commands.txt` is logged as it is, so an address after `cw3_join` there is in the log in full.

## The launcher and the package
`src/launcher/` is a plain Windows program. The same things work from the command line, for tests: `ChungusWarfare3.exe --folder <test copy> --check | --install | --remove | --search | --host <map> | --join <address> | --disarm`, with `--package <folder>`, `--skill 0-3`, `--port`, `--set "key = value"` and `--no-start`. It never starts the multiplayer program.

`setup.c` does the work in the game's folder, `network.c` knows the network, `missions.c` makes the list, `words.c` has what the player reads about his game and the help, `main.c` is the window and the command line, `look.c` draws it. The window decides what the player is busy with (`view` in `main.c`) and shows only what can be used then. All sizes are units of 1/96 inch, so it is sharp on every screen; on a small one all of it is drawn smaller, so that it fits. A double click, or Enter held down, presses only once: after Install the button Host stands almost in the same place.

- **Two versions.** The normal one has the group's logo, and it is the one we publish. `CW3_PUBLIC` leaves out `logo.png` and `launcher.ico`; a small flag drawn by `look.c` and `mark.ico` take their place. It also leaves out the missions that nobody has tried with two. `build.cmd public` and `tools/release.js --public` make that one. Without the two pictures (a public copy of this repository may come without them) `build.cmd` makes it by itself. The DLL and the scripts are the same, so the two versions play together. `release.js` looks into the program and stops when it is the wrong one.
- **How far a mission has come** is the last column of `src/missions.h`: `WON_BY_TWO` (two people, to its end), `PLAYED_BY_TWO` (two people, a part), `RAN_IN_TESTS` (only our two test copies), `NEVER_TRIED`. The list shows all 19 missions in the order of the campaign, in the three acts of the game, and a tag behind each name: "Fully working", "Partially tested", "Not tested". The line below the title says it more exactly. Change it there when somebody has played one.
- **The film of the chosen mission** (`film.c`) fills most of the window and sinks into the dark behind the title. It is the one the game shows while it loads the chosen mission, `main/video/<map>_load.bik`, played silently in a loop by the game's own `bink2w64.dll`. Both are only read from the player's game, never copied or packed, and let go before Host, Join, Install and Remove. Only that exact build of the DLL is loaded and only a film whose head and list of pictures are right is given to it; with anything else, or in high contrast, there is a dark ground with a faint grid. The part of each film that plays is in `film_parts`: a new mission needs a line there.
- **The address for the friend:** at home it is the network with a router that Windows takes to the internet, also when a VPN has taken that way for itself. "Other networks" shows the next one, and the window says each time in which network the address is good. Networks inside the PC (Hyper-V, VirtualBox, VMware) are not shown. The choice is kept by its name in `launcher.ini`.
- **Finding the game:** Steam's folder from the registry, then `libraryfolders.vdf` and `appmanifest_42680.acf`. Only read. The player can choose another folder.
- **Only the known build:** size and SHA-256 of `iw5sp.exe` must be the ones in `src/game.h`. Else nothing is installed.
- **Install** copies the files of `mod/files.txt` after checking each hash and writes `cw3coop/installed.txt`. A `winmm.dll` that is not ours is never replaced. When another program has one of our files open, as a virus scanner has it just after it was written, Install, Host and Remove try again for a second and a half. Script files in `cw3coop/scripts` that are not in the package are renamed to `.off`, else the two PCs would not fit together.
- **Remove** deletes what is in `installed.txt` and unchanged, and the files the mod writes itself. The rest stays and is named. A part that writes a new file in `cw3coop` has to be added to `written` in `setup.c`; `tools/release.js` checks that.
- **The mod sits aside until it is needed.** Installed, the DLL lies in `cw3coop/winmm.dll`, where the game does not look. Host and Join put it next to the exe and write `cw3.ini` with `once = 1`. When the game's own code runs, the mod renames the file to `cw3-last.ini` and moves the DLL back into `cw3coop` (a loaded DLL can be renamed). So the next start from Steam has no mod in it, and multiplayer never has. If the game never starts, the launcher does the same after 5 minutes, at once when multiplayer was started instead, or when it is opened again. Should the DLL still lie next to the game when multiplayer (`iw5mp.exe`) is started, it refuses to load and moves back into `cw3coop`: that one start ends with a Windows error (0xc0000142) before any code of the program runs, the next one is clean (`step_aside` in `src/main.c`).
- **Starting:** a game inside a Steam library starts with `steam://rungameid/42680`, so Steam does what it always does. Steam's own list has one Windows program for that number, `iw5sp.exe` "Single Player"; multiplayer is another entry (OBSERVED in `appcache/appinfo`, 2026-12-23). Two players started their games with the launcher on 2026-12-23 (OBSERVED in the logs; that Steam did it is DERIVED). A test copy is started directly.
- **When the start goes wrong** (`setup_start`): the game runs for 30 seconds and still has not taken the mod, and it is another build now: "The game has been updated". The right build and 90 seconds: "The mod is not in the game". `winmm.dll` is gone from both places: most likely a virus scanner took it, and the window says so, also while it is only open. It never asks anybody to switch a scanner off.
- **An updated game:** nothing is installed or started there, but Remove works.
- **Search:** the launcher asks the home network with the SEEK packet of `src/lan.c` and lists the answers.
- **Firewall:** the launcher reads whether Windows lets the game in, and says so when a rule blocks it: before the start, and again when the host has been alone for 20 seconds, because the question of Windows can hide behind the game. It changes nothing.
- **The film before a mission:** the window reads `briefing` in `status.json` and says that Space skips it, or that the friend is not done yet.
- **Continue:** when `cw3coop/parts.ini` knows a part of the chosen mission (docs/SCRIPTS.md, "Going on after the game was closed"), Host is split in two: Continue begins at that part, Start over at the beginning. The line below the title names the part. Switch in a running mission begins at the beginning. While the host waits in the lobby, the mission he chose with Continue keeps its part. When the line drops and the friend comes back, the mission begins at the last part the two were in, and a mission that is won is not begun again (`parts_again`).
- **Switch** is there only for a mission on another map than the one that runs: on the same map the game would only restart it, and the two PCs would no longer be the same (`src/launcher/main.c`). When the next mission begins by itself, the mark in the list goes along.

`node tools/release.js` makes `build/ChungusWarfare3-<version>.zip`: launcher, DLL, scripts, licences and the guide. With `--public` it makes `build/public/ChungusWarfare3-<version>.zip`.

### Script patches
A changed script of the game cannot be in the package, because it is mostly the game's own text. The package has `cw3coop/scripts/<name>.cw3patch` instead (`src/delta.c`), and the DLL applies it in memory to the script the game has just loaded. Nothing is written to the game's files.

| Part | Content |
|---|---|
| 4 bytes, u32 | `CW3P`, version 1 |
| 2 x 32 bytes | SHA-256 of the original (code, then unpacked text), SHA-256 of the result |
| 4 x u32 | size of the code before and after, size of the text before and after |
| steps for the code, then for the text | u32 count, then per step: u32 bytes to keep, u32 bytes to skip, u32 bytes to add, the bytes |

When a patch does not fit the game's script (another build, another language, another mod), the mission is not started, because the two PCs would play different ones. The load ends, the link too, and both players are told; on this PC the text says which script it is and to let Steam check the game's files (Properties, Installed Files, Verify integrity). The status says `script_patch` and `scripts = stopped: ...`. (A Spec Ops mission goes on with the game's own script.) A damaged or missing file of the mod is noticed before the start, and the text says to install the mod again. Tested outside the game only; that the menu is all right afterwards is DERIVED.

A whole `<name>.gscbin` wins over a patch of the same name, for testing. `release.js` checks each patch with the C code and refuses one that carries more than 2000 bytes.

## What happens at start
1. In any program not called `iw5sp.exe` the DLL is only a winmm.dll: no log, no thread, no folder. In `iw5mp.exe` it does not load at all, see above.
2. In `iw5sp.exe` it waits. The exe is wrapped by Steam's DRM; we do not touch the wrapper or anything else until the game's own code makes its first `timeGetTime`, `timeBeginPeriod` or `timeEndPeriod` call. Those are our own exports, so nothing has to be patched to notice it.
3. On that call, on the game's main thread, `game_code_runs` in `src/main.c` opens the log and checks the build: PE timestamp and image size, then file size and SHA-256. On any other build it writes one line and stays off.
4. `core_start` in `src/mod.c`: with `once = 1` the DLL and `cw3.ini` are put aside. Then the core's hooks, then `net_port`, then each part's `install()`.
5. A small step of the game's start-up (0x24A010): the game can keep texts now, so settings from `dvar_set` in an `install()` go in here. The game registers its own settings later and keeps these values.
6. Every frame: each part's `frame()`, then waiting console text, then the game's own frame.
7. When the game quits (0x23E490): each part's `stop()`, last part first. It does not run when the game crashes or is ended from outside.

OBSERVED in the running game (2026-12-23): the first call comes from 0x2F2223, inside 0x2F2210 (`Sys_Milliseconds`), about 0.6 s after the DLL was loaded. That is before the game's "Steam must be running" check and before it has a window.

## Watching it
All in `<test copy>/cw3coop/`:
- **cw3coop.log**: `log_printf`. Each line is handed to Windows at once, so it survives a crash. The first line has the time the DLL was built.
- **status.json**: one fact per key, from `status_set`; every value is a text. `frames` counts the game's frames. The file is written at most five times a second by a thread of its own, so it is also up to date while a level loads.
- **Game errors**: every call of `Com_Error` is logged with its text and where it came from, and is in the status as `game_error`.
- **Crashes** are lines starting with `CRASH:`: kind, `module+offset`, registers, the calls that led there, and a rougher list from the stack. For `iw5sp.exe` the offset is the RVA. "first look" means the game may still handle it. After six such reports only a final, unhandled crash is written.
- **commands.txt**: each line added to it runs in the game's console. Lines that were there before the start are skipped. `node tools/game.js cmd A "..."` does this.
- `cw3_get <setting>...` writes settings of the game to the log. `cw3_set <setting> <value>` (only with `dev = 1`) also changes those the console may not.

## Addresses used
The list with the bytes is in `src/game.h`. Each is compared with the running game; one that differs is logged and not used. The comparison uses a copy of the code from before our first hook, so an address can be looked up again after it was hooked.

| RVA | What | Level | Evidence |
|---|---|---|---|
| 0x22F680 | `Cbuf_AddText(int client, const char *text)` | OBSERVED | first named by [k8se10/MW32011NCP](https://github.com/k8se10/MW32011NCP) (SOURCE). Takes lock 0x1F, copies the text into a buffer. In the running game our `map sp_ny_manhattan` brought up that mission's loading screen |
| 0x1EF10D8 | command buffers: `{char *data; int size; int used}` per client | OBSERVED | named by the instruction at 0x22F6CF; 0x22FA70 sets the first size to 0x4000 |
| 0x24A010 | a start-up step that only makes an event | OBSERVED | one caller, 0x23DE65 in `Com_Init_Try`. Hooked in the game: the text buffer has its size there and text settings can be made |
| 0x23E490 | `Com_Quit`: shuts everything down, ends the program | OBSERVED | called by the menu's Quit and at 0x2EE707, when the window's messages end; calls `SV_ShutdownServer` and many other shutdowns. Our hook ran each time a test closed the window, and the program ended after it |
| others | commands, settings, `Com_Error`, `Com_Frame_Try` | | listed in `src/game.h` |

## Tested
- 45 checks of the core without the game (`src/test/test_mod.c`): settings from both places, the one-time start, address checks also after a hook, order of waiting commands and settings, errors passed on unchanged, status file, parts switched off.
- 298 checks of the rest: function starts with rip-relative operands, short jumps, `loop`, `jrcxz`, calls and import jumps; refusal of what cannot be moved safely; exceptions and stack walks through a hooked function; 200 hooks in and out while three threads run the code; crash log, stack overflow, command file; every winmm export; the DLL in a foreign program and in an unknown `iw5sp.exe`.
- 21 checks of the script patches (`src/test/test_delta.c`), and 1,340 packed texts unpacked like Node does it.
- 175 checks of the film before a mission and 399 of the films inside one (`test_briefing.c`, `test_films.c`), two copies with a stand-in for the game. The first was seen in the game once, on two copies: both films to the end, one player skipping while the other watched, the same first step on both (2026-12-23, 22:06). A skip with a key and the films inside a mission were not.
- 104 checks of the players' commands over several missions (`test_change.c`). Not run in the game yet.
- The refusal in multiplayer: with a stand-in of ours that only has the name, never with the real program.
- 338 checks of the launcher in a throwaway folder (`src/test/test_setup.c`): install, update, remove, a broken-off install, a changed file, a foreign `winmm.dll`, an unknown build, a linked folder, addresses, the search with a stand-in host; and with stand-ins for Steam and for the list of running programs: the start with everything that can go wrong, what the window says, which network is the one at home, the list of missions in both versions, which film belongs to which mission and what is no film.
- The whole way in the game, once with two copies: package unpacked, Install, Host, Join with an empty address, Black Tuesday, Remove (docs/PROGRESS.md, 2026-12-23 15:43).
- The launcher's window on a hidden desktop, every button pressed, with stand-ins for the game, Steam, the clipboard, the firewall and the networks (68 checks, 2026-12-23): Choose, Install, the list, Copy, Other networks, help, Find, Join, Stop waiting, Host, Switch, Remove; an updated game, a missing `winmm.dll`, multiplayer instead, no game within 5 minutes, closing while it waits. Also a double click on Install, Enter held down, the Tab key in every view, high contrast, a folder without rights, and the size on small screens with 100 to 300 percent. This window has not been used with the real game yet.
- The decoder against `dumpbin` on the game's code: 1,055,868 instructions, 19 differences. All 19 are data between functions that `dumpbin` reads as instructions of a newer processor (first byte D5).
  `dumpbin /disasm /section:.text /out:<file> <exe>`, then `build\test\test_hook.exe --lengths <file>`
- The hook check on all 10,457 function starts of the game: 10,456 can be hooked. The other, 0x3951B0, is too short. `build\test\test_hook.exe --survey <exe>`
- In a throwaway folder: `install` into two copies, a missing part, a broken part, a broken `gates` part (nothing is installed) and a copy inside a Steam library (refused).
- In the real game, 2026-12-23, OBSERVED:
  - `role = off`, 27 s in the menu: all 12 addresses match, 8,489 frames counted, `set`, `seta`, `cw3_get` and `cw3_set` work. With `com_maxfps` set to 40 the counter went up by 200 in 5 s. UDP port 27016, the game's own. Closing the window ran our quit step and the program ended with code 0.
  - `role = host`, `parts = none`, port 28975, 32 s in the menu: the same, and netstat shows UDP 28975.
  - A map that does not exist ends the game: `Com_Error` code 0 from 0xA8132, on another thread, "MENU_CONTENT_NOT_AVAILABLE" in a message box. The error is in our log and in `status.json`. Closed from outside while that box was open, the game ended with code 0xC0000005 once and 0xFFFFFFFF once. The first log was lost, so we do not know what crashed.
  - With all parts in, two copies played Black Tuesday together for minutes: see [PROGRESS.md](PROGRESS.md).

## Limits
- A function that jumps back into its own first 5 bytes, or calls through a register within them, is refused.
- `/GS` failures and `abort()` end a program without passing any handler, so they leave no `CRASH:` lines. The log then has no "the game ends" line either; the same is true when the game is ended from outside.
- After `Com_Error` the game drops console text it has not run yet. Text still waiting in our core is kept.
- `winmm.def`, `winmm_stubs.asm` and `winmm_names.h` come from `node src/gen_winmm.js`. Needed again only if a new Windows adds winmm functions.

Some comments in the code name notes in docs/re and tools in tools/re. Those are our research on the game's program and not part of the public repository. `node tools/release.js --game <folder of the game>` makes the package; it also needs some text files of OpenAssetTools, see [FASTFILE-X64.md](FASTFILE-X64.md).
