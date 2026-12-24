'use strict';
// Command line for 64-bit MW3 (IW5) fastfiles. Run without arguments for help.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const ff = require('./fflib');

// OpenAssetTools' structure descriptions, fetched by hand into scratch space (docs/FASTFILE-X64.md)
const REFERENCE = process.env.FF_REFERENCE || path.resolve(__dirname, '../../local/ff/oat');
let schemaCache;
function schema(optional) {
  if (!schemaCache) {
    if (!fs.existsSync(path.join(REFERENCE, 'IW5_Assets.h'))) {
      if (optional) return null;
      die(`this needs the reference files in ${REFERENCE}, see docs/FASTFILE-X64.md`);
    }
    const { Schema } = require('./walk');
    schemaCache = new Schema(REFERENCE);
  }
  return schemaCache;
}

const HELP = `node tools/ff/ff.js <command>
  info <file.ff> [--assets]                         header, block sizes, script strings, assets by type
  extract <file.ff>... [--out DIR] [--tokens FILE]  all scripts and raw files to DIR/<zone>/ (default local/scripts)
                                                    FILE: gsc-tool's iw5_pc_token.cpp, names the numbered scripts
  replace <in.ff> <script name> <new.gscbin> <out.ff>   swap one script for another (repeat name + file for more)
  assets <file.ff> [--type T] [--nested]            every asset by type and name (needs the reference files, see the doc)
  add <in.ff> <out.ff> [name=file.gscbin | raw:name=file]...   add scripts or raw files to an existing zone (needs them too)
  build <out.ff> [name=file.gscbin | raw:name=file]...   new zone with only scripts and raw files
  verify <file.ff>...                               no-change round trip, compares the inflated bytes`;

const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const zoneName = (f) => path.basename(f).replace(/\.ff$/i, '');
const hex = (n) => '0x' + n.toString(16);

function die(m) { console.error('error: ' + m); process.exit(1); }

/** Output may only go to scratch folders or test copies, never to an installed game or on top of an input. */
function checkOutput(out, inputs = []) {
  const full = path.resolve(out);
  if (/[\\/]steamapps[\\/]/i.test(full)) die('refusing to write inside a Steam library');
  if (inputs.some((i) => path.resolve(i).toLowerCase() === full.toLowerCase())) die('refusing to overwrite an input file');
  fs.mkdirSync(path.dirname(full), { recursive: true });
  return full;
}

/** Turn "@virtual+0x..." names into real ones, which takes a full walk. */
function resolveNames(zone, found) {
  const open = [...found.scripts, ...found.raws].filter((x) => x.shared !== undefined);
  if (!open.length || !schema(true)) return;
  const w = require('./walk').walk(schema(), zone);
  for (const x of open) { const o = w.toStream(x.shared); if (o >= 0) x.name = ff.cstr(zone, o); }
}

function load(file) {
  const f = ff.readFF(file);
  const info = ff.parseZone(f.zone);
  const found = ff.findFiles(f.zone, info);
  resolveNames(f.zone, found);
  return { ...f, info, ...found, check: ff.scriptCheck(info, found.scripts), rawListed: ff.countType(info, ff.T_RAWFILE) };
}

const completeness = (x) => `scripts ${x.scripts.length}/${x.check.listed} (script block ${x.check.found}/${x.check.expected} bytes, ${x.check.complete ? 'all accounted for' : 'INCOMPLETE'}), raw files ${x.raws.length}/${x.rawListed}${x.raws.length === x.rawListed ? '' : ' INCOMPLETE'}`;

function info(args) {
  const all = args.includes('--assets');
  for (const file of args.filter((a) => !a.startsWith('--'))) {
    const x = load(file), { info: i } = x;
    console.log(`${zoneName(file)}: built ${x.built.toISOString()}, file ${x.fileSize}, zone ${x.zone.length}, trailing ${x.trailing}, flag ${x.flag}`);
    console.log(`  external ${i.external}  blocks ${i.blocks.map((b, k) => `${ff.BLOCKS[k]}=${hex(b)}`).join(' ')}`);
    console.log(`  script strings ${i.strings.length}, assets ${i.assets.length}, asset data at ${hex(i.dataOffset)}`);
    const n = {};
    for (const a of i.assets) n[a.typeName] = (n[a.typeName] || 0) + 1;
    console.log('  ' + Object.entries(n).map(([k, v]) => `${k}:${v}`).join(' '));
    console.log('  ' + completeness(x));
    if (all) {
      for (const s of x.scripts) console.log(`  script ${hex(s.offset)} ${s.name} stack ${s.len} bytecode ${s.bytecodeLen}`);
      for (const r of x.raws) console.log(`  raw    ${hex(r.offset)} ${r.name} ${r.len}`);
      if (i.strings.length) console.log('  strings: ' + i.strings.map((s) => (s === null ? '<null>' : s)).join(' '));
    }
  }
}

function safeJoin(dir, name) {
  const p = path.resolve(dir, name.replace(/\\/g, '/').replace(/[:*?"<>|]/g, '_'));
  if (!p.startsWith(path.resolve(dir) + path.sep)) throw new Error(`unsafe asset name ${JSON.stringify(name)}`);
  return p;
}

/** Shared scripts are stored under a number. gsc-tool's public token table turns it back into a path. */
function readTokens(file) {
  const t = new Map();
  if (file) for (const m of fs.readFileSync(file, 'latin1').matchAll(/\{ (0x[0-9A-F]+), "([^"]*)" \}/g)) t.set(String(Number(m[1])), m[2]);
  return t;
}

function extract(args) {
  let out = path.resolve(__dirname, '../../local/scripts'), tokens = readTokens();
  const files = [];
  for (let k = 0; k < args.length; k++) {
    if (args[k] === '--out') out = args[++k];
    else if (args[k] === '--tokens') tokens = readTokens(args[++k]);
    else files.push(args[k]);
  }
  for (const file of files) {
    const x = load(file), dir = path.join(out, zoneName(file));
    checkOutput(path.join(dir, 'x'));
    const put = (name, data) => { const p = safeJoin(dir, name); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, data); };
    const list = { zone: zoneName(file), zoneSha256: sha(x.zone), complete: x.check.complete && x.raws.length === x.rawListed, scripts: [], raws: [] };
    for (const s of x.scripts) {
      put(s.name + '.gscbin', ff.toGscbin(x.zone, s));
      put(s.name + '.stack', s.stack);
      put(s.name + '.bytecode', x.zone.subarray(s.bytecodeOffset, s.end));
      list.scripts.push({ name: s.name, path: tokens.get(s.name) || (/^\d+$/.test(s.name) ? undefined : s.name), zoneOffset: hex(s.offset), stackLen: s.len, bytecodeLen: s.bytecodeLen });
    }
    for (const r of x.raws) {
      put('raw/' + r.name, r.data);
      list.raws.push({ name: r.name, zoneOffset: hex(r.offset), len: r.len });
    }
    put('index.json', JSON.stringify(list, null, 1));
    console.log(`${zoneName(file)}: ${completeness(x)}`);
  }
}

function reread(file, wantZone) {
  const back = load(file);
  if (!back.zone.equals(wantZone)) die('the written file does not inflate to the intended zone');
  if (back.trailing !== 0 || !back.check.complete) die('the written file does not re-parse cleanly');
  return back;
}

function replace(args) {
  if (args.length < 4 || args.length % 2) die(HELP);
  const input = args[0], out = checkOutput(args[args.length - 1], [input]);
  const x = load(input), changes = {};
  for (let k = 1; k < args.length - 1; k += 2) changes[args[k]] = ff.fromGscbin(fs.readFileSync(args[k + 1]));
  const zone = ff.replaceScripts(x.zone, changes, x.scripts);
  fs.writeFileSync(out, ff.packFF(x.header, zone));
  const back = reread(out, zone);
  for (const s of back.scripts) {
    const old = x.scripts.find((q) => q.name === s.name), c = changes[s.name];
    const want = c ? Buffer.concat([c.buffer, c.bytecode]) : x.zone.subarray(old.bufferOffset, old.end);
    if (!back.zone.subarray(s.bufferOffset, s.end).equals(want)) die(`script ${s.name} did not survive`);
    if (c) console.log(`replaced ${s.name}: stack ${old.len} -> ${s.len}, bytecode ${old.bytecodeLen} -> ${s.bytecodeLen}`);
  }
  if (back.scripts.length !== x.scripts.length || back.raws.length !== x.raws.length) die('asset count changed');
  console.log(`wrote ${out}: ${completeness(back)}`);
}

function readParts(args) {
  const scripts = [], raws = [];
  for (const a of args) {
    const at = a.indexOf('=');
    if (at < 1) die(HELP);
    const name = a.slice(0, at), data = fs.readFileSync(a.slice(at + 1));
    if (name.startsWith('raw:')) raws.push({ name: name.slice(4), data });
    else scripts.push({ ...ff.fromGscbin(data), name });
  }
  return { scripts, raws };
}

function assets(args) {
  const { walk } = require('./walk');
  const type = args.includes('--type') ? args[args.indexOf('--type') + 1] : null, nested = args.includes('--nested');
  for (const file of args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--type')) {
    const w = walk(schema(), ff.readFF(file).zone);
    console.log(`${zoneName(file)}: ${w.ok ? 'walked to the exact end, block sizes match' : 'DOES NOT MATCH, do not trust this list'}`);
    for (const a of w.assets) {
      const t = ff.TYPES[a.type];
      if ((a.top === null && !nested) || (type && t !== type)) continue;
      console.log(`  ${a.top === null ? '     .' : String(a.top).padStart(6)} ${t.padEnd(16)} ${hex(a.offset)} ${a.end - a.offset} ${a.name}`);
    }
  }
}

function add(args) {
  if (args.length < 3) die(HELP);
  const [input, output, ...rest] = args, out = checkOutput(output, [input, ...rest.map((a) => a.slice(a.indexOf('=') + 1))]);
  const x = load(input), parts = readParts(rest), have = new Set([...x.scripts.map((s) => s.name), ...x.raws.map((r) => 'raw:' + r.name)]);
  for (const n of [...parts.scripts.map((s) => s.name), ...parts.raws.map((r) => 'raw:' + r.name)]) if (have.has(n)) die(`${n} is already in this zone, use replace`);
  const zone = require('./walk').addAssets(schema(), x.zone, parts);
  fs.writeFileSync(out, ff.packFF(x.header, zone));
  const back = reread(out, zone);
  if (back.scripts.length !== x.scripts.length + parts.scripts.length || back.raws.length !== x.raws.length + parts.raws.length) die('asset count is off');
  console.log(`wrote ${out}: ${completeness(back)}`);
}

function build(args) {
  const out = checkOutput(args[0], args.slice(1).map((a) => a.slice(a.indexOf('=') + 1)));
  const { scripts, raws } = readParts(args.slice(1));
  const header = Buffer.alloc(ff.HEADER_SIZE);
  header.write('IWffu100', 0, 'latin1'); header.writeUInt32LE(1, 8); header[12] = 1;
  const ft = (BigInt(Date.now()) + 11644473600000n) * 10000n;
  header.writeUInt32LE(Number(ft >> 32n), 13); header.writeUInt32LE(Number(ft & 0xffffffffn), 17);
  const zone = ff.buildZone({ scripts, raws });
  fs.writeFileSync(out, ff.packFF(header, zone));
  console.log(`wrote ${out}: ${completeness(reread(out, zone))}`);
}

function verify(args) {
  let bad = 0;
  for (const file of args) {
    const x = load(file), changes = {};
    // send every script out through .gscbin and back in, so the writer really rebuilds the zone
    for (const s of x.scripts) changes[s.name] = ff.fromGscbin(ff.toGscbin(x.zone, s));
    const zone = x.scripts.length ? ff.replaceScripts(x.zone, changes, x.scripts) : x.zone;
    const packed = ff.packFF(x.header, zone);
    const again = require('zlib').inflateSync(packed.subarray(ff.HEADER_SIZE));
    const same = again.equals(x.zone);
    if (!same) bad++;
    console.log(`${zoneName(file)}: inflated bytes ${same ? 'IDENTICAL' : 'DIFFERENT'} ${sha(again).slice(0, 16)}, .ff file ${packed.equals(fs.readFileSync(file)) ? 'identical too' : 'compressed differently'}, ${x.scripts.length} scripts rebuilt`);
  }
  if (bad) process.exit(1);
}

const [cmd, ...rest] = process.argv.slice(2);
const run = { info, extract, replace, build, verify, assets, add }[cmd];
if (!run || !rest.length) { console.log(HELP); process.exit(cmd ? 1 : 0); }
try { run(rest); } catch (e) { die(e.message); }
