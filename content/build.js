'use strict';
// Builds the mission scripts of the mod and puts them into the test copies.
//   node content/build.js                      compile content/src into content/scripts and check it
//   node content/build.js --check [folder]     also patch the game's own scripts and check every call, install nothing
//   node content/build.js --install [folder]   the same and install, into the folder given, else into every test copy
//                                              named in local/game.json. Not while a test runs (--now: it is our own test).
//                                              In the test copies it also takes away scripts that somebody left there
//   node content/build.js --remove [folder]    take our scripts out again
//   ... --only ny_harbor,london                leave the files of all other missions out ("--only none": all of them)
// content/src/maps/_cw3_<map>.gsc (<map> without sp_) belongs to one mission: only that mission loads it, and maps/_cw3 calls
// its main(). Nothing else has to be done for it. How that works: missionCall below.
// The game's scripts are read from the player's own files and changed on the way: only the changes (content/patches)
// are kept here. Result: <game folder>/cw3coop/scripts/<script name>.gscbin, which src/scripts.c loads.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const root = path.join(__dirname, '..'), at = (...p) => path.join(root, ...p);
const S = require('../tools/gsc/script.js'), P = require('../tools/gsc/patch.js'), N = require('../tools/gsc/names.js');
const { parse } = require('../tools/gsc/parse.js'), { compile } = require('../tools/gsc/compile.js');
const { fromText } = require('../tools/gsc/asmtext.js');
const ff = require('../tools/ff/fflib.js'), builtins = require('../tools/gsc/builtins.js');

const fail = m => { console.error('error: ' + m); process.exit(1); };
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const LOGPRINT = 0x13F; // the one command our DLL adds (src/scripts.c)

function* files(dir, ext, sub = '') {
  for (const e of fs.readdirSync(path.join(dir, sub), { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const p = sub ? sub + '/' + e.name : e.name;
    if (e.isDirectory()) yield* files(dir, ext, p); else if (p.endsWith(ext)) yield p.slice(0, -ext.length);
  }
}
const pack = (name, script, old) => {
  const { code, strings } = S.close(script), b = S.pack(name, code, strings, old);
  const back = S.close(S.open(S.unpack(b)));
  if (!back.code.equals(code) || !back.strings.equals(strings)) fail(`${name} does not read back`);
  return b;
};

// The files of single missions: maps/_cw3_<map>. (_cw3_main is the one the mod itself starts, see docs/SCRIPTS.md.)
const missionName = n => { const m = /^maps\/_cw3_(\w+)$/.exec(n); return m && !['main', 'turn'].includes(m[1]) ? m[1] : null; };

function compileOurs(only) {
  const src = at('content/src'), all = [...files(src, '.gsc')], names = all.filter(n => !only || !missionName(n) || only.includes(missionName(n))), text = n => fs.readFileSync(path.join(src, n + '.gsc'), 'utf8').replace(/\r\n/g, '\n');
  const patches = [...files(at('content/patches'), '.json')].map(n => JSON.parse(fs.readFileSync(at('content/patches', n + '.json'), 'utf8')));
  const version = sha(names.map(text).join('\0') + JSON.stringify(patches)).slice(0, 8), out = new Map();
  for (const n of names) {
    const file = at('content/scripts', n + '.gscbin');
    try { N.needNames(); } catch { // a PC without the name table: use what was compiled before
      const old = fs.existsSync(file) && fs.readFileSync(file);
      if (!old || !old.includes(0) || !S.unpack(old).strings.includes(version)) fail(`${n} has changed and compiling it needs the name table: node tools/gsc/make-names.js`);
      out.set(n, old); continue;
    }
    let script;
    try { script = compile(parse(text(n).replace(/@VERSION@/g, version))); } catch (e) { fail(`${n}.gsc: ${e.message}`); }
    const b = pack(n, script);
    fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, b); out.set(n, b);
  }
  for (const n of files(at('content/scripts'), '.gscbin')) if (!all.includes(n)) fs.rmSync(at('content/scripts', n + '.gscbin')); // its source is gone
  return { version, out, patches };
}

// The scripts of a level file of this game folder, by name.
const loaded = new Map();
function levelFile(game, file) {
  const dir = path.join(game, 'zone'), lang = fs.existsSync(dir) && fs.readdirSync(dir).find(d => fs.existsSync(path.join(dir, d, file)));
  return lang ? path.join(dir, lang, file) : null;
}
// Reading the level files of all missions takes a minute on a hard disk and slows down a game that loads at the same time. So the
// scripts found in one are kept in local/ (never in the repo), under its name, size and date.
const KEEP = at('local/cache/scripts');
function kept(key, make) {
  if (!fs.existsSync(at('local'))) return make();
  const file = path.join(KEEP, sha(key + sha(['ff/fflib.js', 'ff/walk.js', 'gsc/script.js'].map(f => fs.readFileSync(at('tools', f))).join('\0'))).slice(0, 24));
  if (fs.existsSync(file)) {
    const b = fs.readFileSync(file), start = 4 + b.readUInt32LE(0), out = [];
    if (sha(b.subarray(0, -32)) === b.subarray(-32).toString('hex')) {
      let p = start;
      for (const [name, size] of JSON.parse(b.subarray(4, start).toString())) out.push([name, b.subarray(p, p += size)]);
      return out;
    }
  }
  const all = make(), index = Buffer.from(JSON.stringify(all.map(([n, b]) => [n, b.length]))), head = Buffer.alloc(4);
  head.writeUInt32LE(index.length);
  const data = Buffer.concat([head, index, ...all.map(([, b]) => b)]), temp = `${file}.${process.pid}`;
  fs.mkdirSync(KEEP, { recursive: true }); fs.writeFileSync(temp, Buffer.concat([data, Buffer.from(sha(data), 'hex')])); 
  try { fs.renameSync(temp, file); } catch (e) { fs.rmSync(temp, { force: true }); if (!fs.existsSync(file)) throw e; } // another test has just kept the same one
  return all;
}
function zoneScripts(game, file) {
  const full = levelFile(game, file);
  if (!full) return null;
  const key = `${file} ${fs.statSync(full).size} ${fs.statSync(full).mtimeMs}`;
  if (!loaded.has(key)) loaded.set(key, new Map(kept(key, () => {
    const { zone } = ff.readFF(full), found = ff.findFiles(zone, ff.parseZone(zone));
    const shared = found.scripts.filter(s => s.shared !== undefined), types = at('local/ff/oat'); // five sound scripts of common.ff: their names stand elsewhere in it
    if (shared.length && fs.existsSync(path.join(types, 'IW5_Assets.h'))) {
      const { walk, Schema } = require('../tools/ff/walk.js'), w = walk(new Schema(types), zone);
      for (const s of shared) { const o = w.toStream(s.shared); if (o >= 0) s.name = ff.cstr(zone, o); }
    }
    return found.scripts.map(s => [s.name, ff.toGscbin(zone, s)]);
  }).map(([n, b]) => [n, S.unpack(b)])));
  return loaded.get(key);
}

// Puts a few instructions in place of a few of the game's. take: their text as "gsc.js disasm" shows it, without the ~ part. times: how often they stand
// in the function (once if nothing is said); all of them are changed.
function change(script, c, left = c.times || 1) {
  const f = P.find(script, c.function), text = i => i.op + JSON.stringify(i.args, (k, v) => k === 'slot' ? undefined : k === 'fn' ? script.functions.indexOf(v) : v);
  const want = fromText('func "take"\n' + c.take.join('\n') + '\nEnd', 1, script.functions).functions[0].ins.slice(0, -1);
  const same = (i, w) => i && i.op === w.op && text(i) === text(w), spots = f.ins.flatMap((_, i) => want.every((w, k) => same(f.ins[i + k], w)) ? [i] : []);
  if (spots.length !== left) fail(`${c.function}: ${c.take.join(', ')} found ${spots.length} times, expected ${left === 1 ? 'once' : left}`);
  const old = f.ins.slice(spots[0], spots[0] + want.length);
  if (f.ins.some(i => P.targets(i).some(t => old.indexOf(t.to) > 0))) fail(`${c.function}: something jumps to ${c.take.join(', ')}`);
  // Ours may read a local variable only if the ones they replace read the same one and make or drop none: then it has the same place.
  const reads = old.some(i => /^(SafeCreate|SafeSet|RemoveLocal|CreateLocal|Wait|ClearParams)/i.test(i.op)) ? [] : old.map(i => i.op).filter(op => /^EvalLocalVariableCached\d$/.test(op));
  P.insert(script, c.function, 'start', c.put.join('\n'), { kind: 'asm', reads });
  const fresh = f.ins.splice(f.ins.findIndex(i => i.op === 'CheckClearParams') + 1, c.put.length);
  for (const i of f.ins) for (const t of P.targets(i)) if (t.to === old[0]) t.to = fresh[0]; // who jumped to the first of them comes to ours
  f.ins.splice(f.ins.indexOf(old[0]), old.length, ...fresh);
  return c.put.length - c.take.length + (left > 1 ? change(script, c, left - 1) : 0);
}

const PATCH_FILE = new Map(); // where the other scripts of a patched one are
function patched(game, p) {
  PATCH_FILE.set(p.script, ['patch_' + p.file.replace(/^patch_/, ''), p.file.replace(/^patch_/, '')]);
  const raw = zoneScripts(game, p.file)?.get(p.script);
  if (!raw) fail(`script ${p.script} not found in ${p.file} of ${game}`);
  const is = sha(Buffer.concat([raw.code, raw.strings]));
  if (is !== p.original) fail(`script ${p.script} of ${game} is not the one the patch was made for (${is})`);
  const script = S.open(raw), before = script.functions.reduce((n, f) => n + f.ins.length, 0);
  let added = 0;
  for (const c of p.changes || []) added += change(script, c);
  for (const i of p.inserts || []) added += P.insert(script, i.function, i.at, i.asm.join('\n'), { kind: 'asm' }) * i.asm.length;
  const after = script.functions.reduce((n, f) => n + f.ins.length, 0);
  if (after !== before + added) fail(`patch of ${p.script}: ${after - before} instructions more, expected ${added}`);
  return pack(p.script, script, raw);
}

// The mission a file of ours belongs to: its map, and the level files the game loads for it, the update first.
function missionOf(game, name) {
  const short = missionName(name), map = short && ['sp_' + short, short].find(m => levelFile(game, m + '.ff'));
  return map ? { map, zones: [...new Set(['patch_' + map, map, 'patch_' + short, short])].map(z => z + '.ff') } : null;
}
// A script can only name a script that is loaded with it, else the game stops. So maps/_cw3 cannot name the files of the missions.
// The mission can: its own script gets one statement, before everything else in its main(), that leaves the address of
// our main() in level.cw3_mission. maps/_cw3::main, which runs a moment later, calls it.
function missionCall(game, name) {
  const m = missionOf(game, name), script = m && 'maps/' + m.map;
  if (!m) fail(`${name}: this game has no mission "${missionName(name)}" (the name is the map without sp_)`);
  const zone = m.zones.find(z => zoneScripts(game, z)?.has(script)), raw = zone && zoneScripts(game, zone).get(script);
  if (!raw) fail(`${name}: the script ${script} is in none of ${m.zones.join(', ')}`);
  const open = S.open(raw);
  P.insert(open, 'main', 'start', `level.cw3_mission = ${name.replace(/\//g, '\\')}::main;`);
  return [script, pack(script, open, raw)];
}
// Everything that goes into this game folder.
function allFor(game, { out, patches }) {
  const all = new Map([...out, ...patches.map(p => [p.script, patched(game, p)])]);
  for (const n of out.keys()) if (missionName(n)) { const [script, b] = missionCall(game, n); all.set(script, b); }
  return all;
}

// A call to a function that does not exist stops the game while it loads, and one to an empty command stops the script.
function checkCalls(game, ours) {
  const common = zoneScripts(game, 'common.ff'), real = new Set(builtins.load(path.join(game, 'iw5sp.exe')).filter(b => b.rva).map(b => b.id)), bad = [];
  const label = r => r.id ? N.tokens.name(r.id) : r.text, own = new Map();
  const functionsOf = (n, zones) => {
    if (own.has(n)) return own.get(n);
    const raw = ours.has(n) ? S.unpack(ours.get(n)) : common.get(n) || zones.map(z => zoneScripts(game, z)?.get(n)).find(Boolean), has = raw && new Set(S.open(raw).functions.map(f => label(f.name)));
    if (ours.has(n) || common.has(n)) own.set(n, has);
    return has;
  };
  const zonesOf = new Map([...ours.keys()].map(n => [n, missionOf(game, n)]).filter(([, m]) => m).flatMap(([n, m]) => [[n, m.zones], ['maps/' + m.map, m.zones]]));
  let far = 0, near = 0;
  for (const [name, b] of ours) for (const f of S.open(S.unpack(b)).functions) for (const i of f.ins) for (const a of i.args) {
    if (a && a.file) {
      const file = a.file.id && !ours.has(label(a.file)) ? String(a.file.id) : label(a.file), has = file ? functionsOf(file, zonesOf.get(name) || PATCH_FILE.get(name) || []) : null; far++;
      if (file && !(has && has.has(label(a.func)))) bad.push(`${name}, ${label(f.name)}: ${label(a.file)}::${label(a.func)} does not exist`);
    } else if (/Builtin/.test(i.op) && !/Pointer/.test(i.op) && a === i.args.at(-1)) {
      near++;
      if (!real.has(a) && a !== LOGPRINT) bad.push(`${name}, ${label(f.name)}: this game has no command ${a >= 0x8000 ? N.meths.name(a) : N.funcs.name(a)}`);
    }
  }
  if (bad.length) fail('\n  ' + bad.join('\n  '));
  return `${far} calls to other scripts and ${near} commands, all exist`;
}

module.exports = { compileOurs, zoneScripts, patched, missionCall, allFor, checkCalls, missionOf, levelFile, readLevel: file => ff.readFF(file).zone };
if (require.main !== module) return;

const args = process.argv.slice(2), at_only = args.indexOf('--only'), only = at_only >= 0 ? args.splice(at_only, 2)[1]?.split(',') : undefined;
const at_package = args.indexOf('--package'), unpacked = at_package >= 0 ? args.splice(at_package, 2)[1] || '.' : ''; // the folder a package was unpacked to
const folder = args.find(a => !a.startsWith('--')), LIST = 'files.txt'; // what the last install put there
if (at_only >= 0 && !only) fail('--only needs the names of missions, for example --only ny_harbor');
const games = () => {
  const list = folder ? [folder] : Object.values(JSON.parse(fs.readFileSync(at('local/game.json'), 'utf8')).copies);
  for (const g of list) {
    if (/[\\/]steamapps[\\/]/i.test(path.resolve(g) + path.sep)) fail('not into a Steam library: ' + g);
    if (!fs.existsSync(path.join(g, 'iw5sp.exe'))) fail('no iw5sp.exe in ' + g);
  }
  return list;
};

// The scripts are read at every mission load: changing them under a running test spoils it.
function waitForNobody() {
  const lock = at('local/gametests/slots/game.lock');
  if (folder || args.includes('--now') || !fs.existsSync(lock)) return;
  const who = fs.readFileSync(lock, 'utf8'), pid = +(/pid=(\d+)/.exec(who) || [])[1];
  try { process.kill(pid, 0); } catch (e) { if (e.code !== 'EPERM') return; }
  console.error('a game test runs, nothing was changed: ' + who.trim()); process.exit(3);
}

const installed = g => { const f = path.join(g, 'cw3coop/scripts', LIST); return fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(n => /^[\w/]+$/.test(n)) : []; };
// Patch files of a package that was tried in a test copy: they would count for the fingerprint.
const dropPatches = g => { const dir = path.join(g, 'cw3coop/scripts'); if (!folder && fs.existsSync(dir)) for (const n of [...files(dir, '.cw3patch')]) fs.rmSync(path.join(dir, n + '.cw3patch')); };

const ours = compileOurs(only), { version, out, patches } = ours;
for (const [n, b] of out) console.log(`${n}: ${b.length} bytes, version ${version}`);
if (args.includes('--remove')) {
  waitForNobody();
  for (const g of games()) for (const n of [...installed(g), ...out.keys(), ...patches.map(p => p.script)]) fs.rmSync(path.join(g, 'cw3coop/scripts', n + '.gscbin'), { force: true });
  for (const g of games()) { fs.rmSync(path.join(g, 'cw3coop/scripts', LIST), { force: true }); dropPatches(g); }
  console.log('removed');
} else if (unpacked) { // what a player gets (tools/release.js, unpacked), instead of our own files: only in the test copies
  const from = path.join(path.resolve(unpacked), 'mod/scripts'), dirs = folder ? [] : games().map(g => path.join(g, 'cw3coop/scripts'));
  if (!fs.existsSync(from) || !dirs.length) { console.error(dirs.length ? 'no mod/scripts in that folder' : '--package is only for the test copies'); process.exit(1); }
  waitForNobody();
  for (const dir of dirs) {
    if (fs.existsSync(dir)) for (const e of ['.gscbin', '.cw3patch']) for (const n of [...files(dir, e)]) fs.rmSync(path.join(dir, n + e));
    fs.rmSync(path.join(dir, LIST), { force: true }); fs.cpSync(from, dir, { recursive: true });
    console.log(`${dir}: ${[...files(dir, '.gscbin')].length} scripts and ${[...files(dir, '.cw3patch')].length} patches of the package, version package`);
  }
} else if (args.includes('--check')) {
  for (const g of games()) { const all = allFor(g, ours); console.log(`${g}: ${all.size} scripts, ${checkCalls(g, all)}`); }
} else if (args.includes('--install')) {
  const ready = games().map(g => { const all = allFor(g, ours); console.log(`${g}: ${checkCalls(g, all)}`); return [g, all]; }), seen = new Set();
  waitForNobody(); // (after the slow part)
  for (const [g, all] of ready) {
    fs.mkdirSync(path.join(g, 'cw3coop/scripts'), { recursive: true });
    dropPatches(g);
    const before = installed(g), there = folder ? before : [...files(path.join(g, 'cw3coop/scripts'), '.gscbin')]; // a player's folder may hold scripts of his own
    for (const n of there) if (!all.has(n)) { fs.rmSync(path.join(g, 'cw3coop/scripts', n + '.gscbin'), { force: true }); console.log(`  ${n}.gscbin ${before.includes(n) ? 'of an earlier build' : 'was left there by a test,'} removed`); }
    fs.writeFileSync(path.join(g, 'cw3coop/scripts', LIST), [...all.keys()].join('\n') + '\n');
    for (const [n, b] of all) {
      const file = path.join(g, 'cw3coop/scripts', n + '.gscbin');
      fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, b);
      console.log(`  ${n}.gscbin ${b.length} bytes ${sha(b).slice(0, 16)}`);
    }
    const other = [...files(path.join(g, 'cw3coop/scripts'), '.gscbin')].filter(n => !all.has(n)); // both PCs must run the same scripts
    if (other.length) console.log(`  NOTE: also there, not from this build: ${other.join(', ')}. Both PCs must have the same ones, or the games drift apart.`);
    seen.add([...all].map(([n, b]) => n + sha(b)).join());
  }
  if (seen.size > 1) fail('the copies did not get the same scripts');
}
