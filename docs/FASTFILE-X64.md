# The 64-bit fastfile (.ff) format of MW3

How the current Steam build packs its level files, and the tools in `tools/ff/` that read and change them.
Tags: OBSERVED (seen in the files), DERIVED (worked out from what was seen), SOURCE (someone else's claim), GUESS.

## Short version

- Every single player `.ff` is a 21-byte header plus one plain zlib stream. No signature, no encryption, no checksum in the
  file. OBSERVED on all 93 single player files.
- We can read every script and every raw file, and swap a script for one of any size. Nothing else in the file has to move.
- We can also add new scripts to an existing file. That moves other data, so the tool re-points every stored pointer and
  checks each one afterwards.
- The game's own patch files replace whole scripts by name (for example `patch_london.ff` holds `maps/london_docks_code`, which
  is also in `london.ff`). OBSERVED. So a small patch file looks like the natural home for our changes. Which patch file the
  co-op path loads, and in what order, still has to come from the exe or a run.
- The game loads a file that these tools wrote: a changed `ny_manhattan.ff` ran in a test copy on 2026-12-23. OBSERVED once. The mod itself changes no `.ff` file (docs/SCRIPTS.md).

## Outer header (21 bytes)

| Offset | Size | Meaning |
|---|---|---|
| 0x00 | 8 | `IWffu100` = unsigned. Multiplayer files say `IWff0100` = signed; the tools refuse those on purpose |
| 0x08 | 4 | version, 1 |
| 0x0C | 1 | flag, 1 in every file looked at. The game ignores it (SOURCE: OpenAssetTools) |
| 0x0D | 8 | build time as a Windows FILETIME, **high half first**. All single player files say 6 August 2026 |
| 0x15 | rest | one zlib stream (`78 da`), nothing after it |

OBSERVED for all of it unless marked.

## Zone (after inflating)

XFile, 44 bytes: `size` (zone length minus 44), `externalSize`, then nine block sizes (all u32).

| # | Block | Holds |
|---|---|---|
| 0 | temp | asset records themselves; reused, so the size is the high-water mark |
| 1 | physical | unused here |
| 2 | runtime | zero-filled at load, **no bytes in the file** |
| 3 | virtual | nearly everything else: names, arrays, menus, raw files |
| 4, 5 | large, callback | unused here |
| 6, 7 | vertex, index | model data |
| 8 | script | script buffers and bytecode, and nothing else |

XAssetList, 32 bytes at 0x2C: string count (u32, padded), strings pointer, asset count (u32, padded), assets pointer.
Then the string pointers (8 bytes each) and strings, then the asset list (16 bytes each: type u32, pad, pointer), then
the assets in list order.

### Pointers (8 bytes)

| Value | Meaning |
|---|---|
| 0 | null |
| FFFFFFFF FFFFFFFF | the data follows in the stream |
| FFFFFFFF FFFFFFFE | same, and reserve an 8-byte slot in the virtual block so others can refer to it |
| 0 : `((block << 28) \| offset) + 1` | refers to something stored earlier |

The last form is the 32-bit encoding, zero-extended. OBSERVED.

### Placement

- Padding is never in the stream, only in the block offsets.
- **Pointers count as 4-byte aligned when data is placed in a block**, although they sit on 8-byte boundaries inside records.
  Reserved slots are 8-byte aligned. DERIVED: with these two rules every block size comes out exact, with 8 everywhere it does not.

### Asset type numbers

0 physpreset, 1 physcollmap, 2 xanim, 3 xmodelsurfs, 4 xmodel, 5 material, 6 pixelshader, 7 vertexshader, 8 vertexdecl,
9 techniqueset, 10 image, 11 sound, 12 soundcurve, 13 loadedsound, 14 clipmap, 15 comworld, 16 glassworld, 17 pathdata,
18 vehicletrack, 19 mapents, 20 fxworld, 21 gfxworld, 22 lightdef, 23 uimap, 24 font, 25 menulist, 26 menu, 27 localize,
28 attachment, 29 weapon, 30 snddriverglobals, 31 fx, 32 impactfx, 33 surfacefx, 34 aitype, 35 mptype, 36 character,
37 xmodelalias, 38 rawfile, 39 scriptfile, 40 stringtable, 41 leaderboard, 42 structureddatadef, 43 tracer, 44 vehicle,
45 addonmapents.

SOURCE: OpenAssetTools' order for the 32-bit game. OBSERVED to fit for every type that occurs in the campaign maps.

## Scripts and raw files

ScriptFile, 40 bytes: name\*, compressedLen, len, bytecodeLen, pad, buffer\*, bytecode\*. Then the name, the buffer (zlib,
inflates to `len` bytes: the string and number stack), then the bytecode. Raw files are 24 bytes: name\*, compressedLen, len,
buffer\*, then name and zlib data.

- **The script block is exactly the sum of all buffers and bytecode.** That is how the tools know no script was missed:
  2,447 scripts in 93 files, none missing except one empty stub in `code_post_gfx.ff` that the scan can count but not find. OBSERVED.
- A name can be a pointer to an earlier string. The scan prints those as `@virtual+0x...`; with the reference files
  present the tools resolve them.
- A script that compiled to nothing keeps an 8-byte empty zlib stream and a null bytecode pointer.
- Shared scripts are stored under a number (`137`, not `maps/_specialops`). gsc-tool's public token table turns
  most numbers into paths; `extract --tokens` adds them to `index.json`. The replace command wants the stored name, so `137`.

### Where Black Tuesday's scripts are (OBSERVED)

| File | Scripts worth knowing |
|---|---|
| `ny_manhattan.ff` (60) | the mission itself: `maps/ny_manhattan`, `_precache` (970), `_fx` (969), `_anim`, `_code_intro`, `_code_downtown`, `_code_hind`, `_aud` |
| `sp_ny_manhattan.ff` (9) | `maps/sp_ny_manhattan` is a 13-byte stub, plus hero AI types and `maps/_predator2` (1644) |
| `patch_sp_ny_manhattan.ff` (0) | six effects assets, no scripts |
| `common.ff` (188) | `maps/_load`, `_utility`, `_coop`, `_specialops` (137), `_specialops_code` (179), `_laststand` (228) and so on |
| `patch_specialops.ff` (5) | newer copies of 137, 179, 228, `maps/_remotemissile` (1555) and the riot shield AI |
| `so_nyse_ny_manhattan.ff` (23) | the Spec Ops mission built on the same map |

## Where 64-bit records differ from the 32-bit ones

Beyond wider pointers. DERIVED from the bytes, listed in `tools/ff/x64.js`.

| Record | Difference |
|---|---|
| Material | the last pointer (sub-materials) is gone, 0x80 bytes |
| XModel | 0x1A0 bytes; the memory-use number appears to have moved up to fill a gap |
| Speaker map | channel maps are now count + pointer (12 bytes, packed), entries are 8 bytes |
| Loaded sound | carries the WAV format chunk; data length at 0x20, data pointer at 0x38 |
| Water | the complex array is now two float arrays |
| clipMap | 24 more bytes at the end, 0x200 in all |

## How we know the reading is right

`walk.js` loads a zone the way the game does, asset by asset. Two checks: it must stop on the last byte of the zone, and
the block sizes it adds up must equal the ones in the header. 92 of the 93 single player files pass both, including
every campaign map (`ny_manhattan.ff`: 17,779 assets, 335,487 stored pointers; 4.9 million over all files). OBSERVED.

Writing was checked the same way, on copies. OBSERVED:

- No-change round trip, every script taken out and put back: identical inflated bytes for all 93 files.
- `replace` and `add` on `ny_manhattan.ff`: the new file walks to its exact end, block sizes match, and after `add` all 335,487
  stored pointers still refer to the same data.

Known gaps:

- The runtime block comes out 12 to 22 KB short on the big maps, always by a multiple of 128 bytes. It has no bytes in the file
  and `add` leaves that number alone, so nothing we write depends on it. The rule is unknown.
- `code_post_gfx.ff` cannot be walked: type 30 (sound driver settings) has no description.

## Tools

Plain Node, no packages. `node tools/ff/ff.js` prints the commands.

```
node tools/ff/ff.js info local/ff/in/patch_specialops.ff --assets
node tools/ff/ff.js extract <file.ff>... --tokens local/ff/src/iw5_pc_token.cpp
node tools/ff/ff.js replace in.ff 137 new.gscbin out.ff
node tools/ff/ff.js add patch_sp_ny_manhattan.ff out.ff maps/our_script=our.gscbin
node tools/ff/ff.js verify <file.ff>...
```

- Scripts travel as `.gscbin`, the container gsc-tool reads and writes. `extract` also leaves the inflated `.stack` and the raw
  `.bytecode` next to it. Everything lands in `local/`, which is never committed.
- `replace`, `add` and `build` read back what they wrote and stop on any difference. They refuse to write into a Steam library or over
  their input.
- Compressed bytes will not match the original file (a different zlib made them); the inflated bytes do.

### Reference files for `assets`, `add` and shared names

These commands need OpenAssetTools' IW5 structure descriptions. They are GPL-3.0, so they stay out of this repo. Fetch the text
into `local/ff/oat/`:

```
REF=06f6a3107068201ecf17906df4c3cc82db9943c4; R=repos/Laupetin/OpenAssetTools/contents; mkdir -p local/ff/oat
get() { gh api "$R/$1?ref=$REF" -H "Accept: application/vnd.github.raw" > "local/ff/oat/$(basename "$1")"; }
get src/Common/Game/IW5/IW5_Assets.h; get src/ZoneCode/Game/IW5/IW5_Commands.txt
for t in $(grep -o 'XAssets/[A-Za-z_]*' local/ff/oat/IW5_Commands.txt); do get "src/ZoneCode/Game/IW5/$t.txt"; done
```

## Sources

- [Laupetin/OpenAssetTools](https://github.com/Laupetin/OpenAssetTools) (GPL-3.0): 32-bit IW5 structure facts and load order. No code copied.
- [xensik/gsc-tool](https://github.com/xensik/gsc-tool) (GPL-3.0): the `.gscbin` container and the token table. No code copied.
