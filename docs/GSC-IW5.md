# The mission scripts of MW3 (IW5), 64-bit PC build

How the compiled scripts are stored, and the tools in `tools/gsc/` that read and change them.
Tags: OBSERVED (seen in the files, the exe or a run), DERIVED (worked out from that), SOURCE (someone else's claim), GUESS.
Addresses are RVAs of `iw5sp.exe`, SHA-256 `a97d2bbc7e495e4cf1a3b7e9a021e25b2c7b461d63f2b88d3cfe8782e8dc1023`.

## Short version

- Every script of the single player game can be read as source, changed, and written back. OBSERVED on all 2,447 scripts.
- The 64-bit build kept the 32-bit numbering of instructions, builtins and names. One operand grew: an animation takes
  8 bytes instead of 4.
- Patching leaves every function you do not touch exactly as it was.
- The game runs scripts that these tools compiled and patched: all of ours. OBSERVED in every run (docs/PROGRESS.md).

## Use

Scripts come out of the level files with `node tools/ff/ff.js extract` and go back in with its `replace` and `add`
(docs/FASTFILE-X64.md). They travel as `.gscbin`. All commands: `node tools/gsc/gsc.js`.

    node tools/gsc/make-names.js                           # once: names for ids, saved in local/
    node tools/gsc/gsc.js decompile in.gscbin out.gsc
    node tools/gsc/gsc.js replace in.gscbin change.gsc out.gscbin --keep main=old_main
    node tools/gsc/gsc.js insert in.gscbin main start "level thread maps\coop::main();" out.gscbin
    node tools/gsc/gsc.js compile coop.gsc coop.gscbin --name maps/coop
    node tools/gsc/gsc.js find ::spawn_failed local/scripts/common
    node tools/gsc/gsc.js verify local/scripts             # the numbers below
    node tools/gsc/test.js                                 # self-test, needs no game files

Example for `replace`. With `--keep main=old_main` the original stays callable, and every other function that called `main`
now calls ours:

    main()
    {
        old_main();
        level thread coop_hello();
    }
    coop_hello()
    {
        wait 2;
        iprintlnbold( "co-op script is running" );
    }

`insert` adds statements at the `start`, before every way out (`end`), or at a label from the `disasm` text. They may use
`self`, `level`, constants and calls, but no local variables, `return` or `waittill`: locals are addressed by their distance
from the newest one, so a new one would shift the rest. Put anything bigger in a function of its own and call that.

`disasm` and `asm` are the exact way: the text holds every byte. `replace` and `insert --asm` take that form too.

Differences from the original source language:
- Local variable names are not stored in the game; they print as `var_0`, `var_1`...
- `/*@text*/name`, `/*@order ...*/` and `/*@vars ...*/` are marks of ours for the few details plain source cannot carry (a name
  stored as text although it has a number, an unusual case order, numbers of hidden loop variables). They matter only for an
  exact round trip and can be left out of new code.
- `/# #/` marks a place where a developer-only block was left out by the original compiler. Such blocks are never compiled.
- `#include` is only supported from code (`options.include`); write `path\file::function` instead.
- A name that exists neither as builtin nor in the script is an error, and so is a variable that is read before it is set.

## Results (2026-12-23)

`gsc.js verify` over everything `ff.js extract` finds in the 93 single player files, 2,447 scripts, one of them empty:

| Check | Result |
|---|---|
| bytes → instructions → bytes, identical | 2,447 / 2,447 |
| bytes → `disasm` text → `asm` → bytes, identical | 2,447 / 2,447 |
| bytes → `decompile` text → `compile`, same instructions | 2,447 / 2,447 scripts, 35,198 / 35,198 functions |
| swap one function for its own decompiled source, rest unchanged | 2,446 / 2,446 |
| insert a call at the start of every function; take it out again | 2,446 / 2,446 |
| insert a call before every way out of every function; take it out again | 2,446 / 2,446 |

The source check ignores the placeholder bytes described below. The last three rows come from a stress script in scratch space.
Black Tuesday's `maps/ny_manhattan` with the example above was also put into its level file with `ff.js replace` and read back
the same; the other 59 scripts in that file did not change.

## The format

A script is a record (name, compressed text, bytecode; docs/FASTFILE-X64.md) with two parts. OBSERVED on every script, no byte left over.

**Bytecode.** One byte 0, then the functions back to back. An instruction is one byte plus its operands. 153 instructions exist,
146 are used by the game's scripts.

**Text block** (zlib). Read once, front to back, while loading. Per function: u32 code size, u16 name number. Then, in
instruction order, whatever the instructions need: texts (ending in 0), and name numbers (u16). Number 0 means the name follows as text.

| Operand | Bytes in the code | In the text block |
|---|---|---|
| text, localised text | 2, placeholder | the text |
| animation | **8**, placeholder (4 on 32-bit) | tree name, animation name |
| animation tree | 1, placeholder | tree name |
| field name | 2: the number itself if ≤ 0x826A, else a placeholder | only in the second case: number, or 0 and the text |
| call to another script | 3, placeholder | script (number or text), function (number or text) |
| call inside the script | 3: distance × 4, signed | - |
| jumps | 2 or 4, from the end of the operand | - |
| switch table | u16 count, then 7 bytes a row: value (4), distance × 4 (3) | text cases: the text; default: text `01` |

- Placeholders hold leftovers of the original linker. The loader overwrites them (0x25B7F0). We keep them for exact round trips and
  write zeros for new code.
- Switch numbers are stored plus 0x800000. A value below 0x10000 means a text case (0x25B9B7).
- The animation tree is running state: the name is written once after each `#using_animtree`, later animations carry an empty name.
  Moving code would change the tree for later functions, so `patch.js` writes the name again where needed.
- Local variables sit on a stack. Blocks share the front part with the block around them; `CreateLocalVariable` and
  `RemoveLocalVariables` keep both sides of a branch level. `compile.js` follows the original compiler here, which is why untouched
  source comes back the same.

## What the exe says

OBSERVED unless marked.

- **Loader 0x25B7F0**, called from 0x252263. Operand classes: byte table 0x25BD38 (instructions 0x02 to 0x95), jump table 0x25BD04.
  `check-exe.js <exe>` compares them with our table: 151 of 153 agree. The other two are oddities of the game:
  - 0x32, `childthread [[ f ]]( ... )`: the running code (0x25FE15) reads an argument count, the loader does not skip it. DERIVED: two or
    more arguments would make the loader lose its place. No script in the game uses this form; the compiler refuses it.
  - 0x63, `waittillmatch`: the loader skips the count and the byte after it, which is always a "nothing" instruction.
- **Running code** 0x25EA10 to 0x25EA4C, handlers at 0x261AC4. 0x78 and 0x7C do nothing and are never used.
- **Builtins** register through 0x2521A0: functions at 0x201D830 (455 places), methods at 0x201E670 (781 places). 377 functions and 701
  methods are filled, from 14 tables. `builtins.js <exe> [name]` lists number, address and name. Every builtin the scripts call is there.
  - `issplitscreen` (0x15CB50) always returns 0. `print3d`, `line`, `noclip` and other debug helpers all point at 0x45F0. DERIVED: they do nothing.
- **Names stored as text** go through 0x252360: 4,095 places and 0xC000 bytes for all loaded scripts together, and an error beyond that.
  Of the scripts we measured, `patch_survival` with the shared files uses most: 356 names, 7,879 bytes. New code has plenty of room.
- **Repeated tree names** are fine: 0x251C90 looks the name up before it adds one.
- **Checksum 0x21622DC.** While loading, the game mixes function sizes, name numbers and every instruction byte (not texts or constants)
  into one number. 0x25AD40 returns it; 0x1453A7 compares it with three numbers in a stored header. DERIVED: this looks like the save game check, so
  a changed script probably makes older saves unusable, and both co-op players probably need the same scripts.

## Limits

- A forward jump reaches 32,767 bytes. Inserting into a huge function can break that; the tool then stops with an error.
- Names come from gsc-tool. Of 28,411 name numbers in use, 1,809 have no known name (`_id_1a2b`), and 35 of 789 script numbers. They work
  the same, they just read badly. All builtins in use have names.
- Without the name table only `list`, `disasm`, `asm` and patches in assembly work.
- `maps/sp_ny_manhattan` is a stub that calls `maps/ny_manhattan::main`. The real Black Tuesday script is in `ny_manhattan.ff`.

## Files

`opcodes.js` instruction table, `codec.js` bytes, `asmtext.js` exact text, `decompile.js` and `print.js` to source, `parse.js` and `compile.js` back,
`patch.js` changes, `source.js` checked source output, `script.js` files on disk, `names.js` and `make-names.js` names, `check-exe.js` and `builtins.js` look into the exe,
`gsc.js` command line, `test.js` self-test.

## Sources

- [xensik/gsc-tool](https://github.com/xensik/gsc-tool) (GPL-3.0): instruction names and numbers, builtin and name lists, the `.gscbin` container.
  Used for facts; all code here is our own. The lists are fetched into `local/` and not committed.
- Everything else: the game's own files and exe.
