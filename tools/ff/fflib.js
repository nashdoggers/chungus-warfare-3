'use strict';
// Reader/writer for the 64-bit MW3 (IW5) fastfile. Format notes: docs/FASTFILE-X64.md
const fs = require('fs');
const zlib = require('zlib');

const MAGIC_UNSIGNED = 'IWffu100';
const MAGIC_SIGNED = 'IWff0100';
const HEADER_SIZE = 21; // magic 8, version 4, flag 1, FILETIME 8 (high half first)
const XFILE_SIZE = 44; // size, externalSize, 9 block sizes
const LIST_SIZE = 32; // XAssetList with 8-byte pointers
const FOLLOW = 0xffffffff;
const BLOCKS = ['temp', 'physical', 'runtime', 'virtual', 'large', 'callback', 'vertex', 'index', 'script'];
const BLOCK_VIRTUAL = 3;
const BLOCK_SCRIPT = 8;
const TYPES = ['physpreset', 'physcollmap', 'xanim', 'xmodelsurfs', 'xmodel', 'material', 'pixelshader', 'vertexshader',
  'vertexdecl', 'techniqueset', 'image', 'sound', 'soundcurve', 'loadedsound', 'clipmap', 'comworld', 'glassworld',
  'pathdata', 'vehicletrack', 'mapents', 'fxworld', 'gfxworld', 'lightdef', 'uimap', 'font', 'menulist', 'menu',
  'localize', 'attachment', 'weapon', 'snddriverglobals', 'fx', 'impactfx', 'surfacefx', 'aitype', 'mptype', 'character',
  'xmodelalias', 'rawfile', 'scriptfile', 'stringtable', 'leaderboard', 'structureddatadef', 'tracer', 'vehicle',
  'addonmapents'];
const T_LOCALIZE = 27, T_RAWFILE = 38, T_SCRIPTFILE = 39;
const FF16 = Buffer.alloc(16, 0xff);

const isFollow = (z, o) => z.readUInt32LE(o) === FOLLOW && z.readUInt32LE(o + 4) === FOLLOW;

/** A stored pointer: 0 = null, all ones = data follows here, else (block << 28 | offset) + 1. */
function sharedPtr(z, o) {
  const lo = z.readUInt32LE(o);
  if (z.readUInt32LE(o + 4) !== 0 || lo === 0) return null;
  const v = lo - 1;
  return { block: v >>> 28, offset: v & 0x0fffffff };
}

/**
 * A record's name: normally inline right behind the record, sometimes a pointer to a string stored earlier.
 * A shared name is reported as "@virtual+0x..." until the full walker (walk.js) resolves it.
 */
function nameAt(z, o, after) {
  if (isFollow(z, o)) {
    const name = cstr(z, after, 256);
    return name && /^[\x20-\x7e]+$/.test(name) ? { name, next: after + name.length + 1 } : null;
  }
  const p = sharedPtr(z, o);
  if (!p || p.block !== BLOCK_VIRTUAL || p.offset >= z.length) return null;
  return { name: `@virtual+0x${p.offset.toString(16)}`, next: after, shared: p.offset };
}

function cstr(z, o, max = 1024) {
  const e = z.indexOf(0, o);
  if (e < 0 || e - o > max) return null;
  return z.toString('latin1', o, e);
}

/** Read a .ff file: outer header plus the inflated zone. */
function readFF(file) {
  const raw = fs.readFileSync(file);
  const magic = raw.toString('latin1', 0, 8);
  if (magic === MAGIC_SIGNED) throw new Error(`${file}: signed (multiplayer) fastfile, not supported on purpose`);
  if (magic !== MAGIC_UNSIGNED) throw new Error(`${file}: not an IW5 fastfile (${JSON.stringify(magic)})`);
  const version = raw.readUInt32LE(8);
  if (version !== 1) throw new Error(`${file}: unexpected version ${version}`);
  const r = zlib.inflateSync(raw.subarray(HEADER_SIZE), { info: true });
  const used = HEADER_SIZE + r.engine.bytesWritten;
  const ft = (BigInt(raw.readUInt32LE(13)) << 32n) | BigInt(raw.readUInt32LE(17));
  return {
    header: Buffer.from(raw.subarray(0, HEADER_SIZE)),
    flag: raw[12],
    built: new Date(Number(ft / 10000n) - 11644473600000),
    fileSize: raw.length,
    trailing: raw.length - used,
    zone: r.buffer,
  };
}

/** Compress a zone behind an outer header. */
function packFF(header, zone, level = 9) {
  if (header.length !== HEADER_SIZE) throw new Error('bad header length');
  return Buffer.concat([header, zlib.deflateSync(zone, { level })]);
}

/** Parse the parts whose layout does not depend on asset types. */
function parseZone(z) {
  const size = z.readUInt32LE(0);
  const external = z.readUInt32LE(4);
  const blocks = BLOCKS.map((_, i) => z.readUInt32LE(8 + 4 * i));
  if (size !== z.length - XFILE_SIZE) throw new Error(`size field ${size} does not match zone length ${z.length} - ${XFILE_SIZE}`);
  const stringCount = z.readUInt32LE(44);
  const assetCount = z.readUInt32LE(60);
  let o = XFILE_SIZE + LIST_SIZE;
  const strings = [];
  if (stringCount) {
    if (!isFollow(z, 52)) throw new Error('script string pointer is not inline');
    let p = o + 8 * stringCount;
    for (let i = 0; i < stringCount; i++) {
      if (z.readBigUInt64LE(o + 8 * i) === 0n) { strings.push(null); continue; }
      if (!isFollow(z, o + 8 * i)) throw new Error(`script string ${i} is not inline`);
      const s = cstr(z, p);
      if (s === null) throw new Error(`script string ${i} is not terminated`);
      strings.push(s);
      p += s.length + 1;
    }
    o = p;
  }
  const listOffset = o;
  const assets = [];
  if (assetCount) {
    if (!isFollow(z, 68)) throw new Error('asset list pointer is not inline');
    for (let i = 0; i < assetCount; i++, o += 16) {
      const type = z.readUInt32LE(o);
      if (type >= TYPES.length || z.readUInt32LE(o + 4) !== 0) throw new Error(`asset ${i}: bad type ${type}`);
      assets.push({ index: i, type, typeName: TYPES[type], inline: isFollow(z, o + 8) });
    }
  }
  return { size, external, blocks, strings, assets, listOffset, dataOffset: o };
}

const countType = (info, type) => info.assets.filter((a) => a.type === type && a.inline).length;

function tryInflate(buf) {
  try { return zlib.inflateSync(buf); } catch { return null; }
}

/**
 * Find script and raw files by their fixed record shape, without walking every other asset type.
 *   ScriptFile (40 bytes): name*, compressedLen, len, bytecodeLen, pad, buffer*, bytecode*
 *   RawFile    (24 bytes): name*, compressedLen, len, buffer*
 * Every hit has to inflate to exactly `len` bytes, so a chance match is practically impossible.
 */
function findFiles(z, info) {
  const scripts = [], raws = [];
  let o = info.dataOffset, from = o;
  while (o < z.length - 24) {
    // every record with contents has an inline buffer pointer: at +24 in a script, at +16 in a raw file
    const p = z.indexOf(FF16.subarray(0, 8), o);
    if (p < 0) break;
    const hit = (p - 24 >= from && scriptAt(z, p - 24)) || (p - 16 >= from && rawAt(z, p - 16));
    if (hit) {
      (hit.kind === 'script' ? scripts : raws).push(hit);
      o = from = hit.end;
    } else o = p + 1;
  }
  return { scripts, raws };
}

function scriptAt(z, o) {
  if (o + 42 > z.length || z.readUInt32LE(o + 20) !== 0 || !isFollow(z, o + 24)) return null;
  const compressedLen = z.readUInt32LE(o + 8), len = z.readUInt32LE(o + 12), bytecodeLen = z.readUInt32LE(o + 16);
  // a script that compiled to nothing keeps an empty deflate stream and a null bytecode pointer
  if (!compressedLen || (bytecodeLen ? !isFollow(z, o + 32) : z.readBigUInt64LE(o + 32) !== 0n)) return null;
  const n = nameAt(z, o, o + 40);
  if (!n) return null;
  const { name, shared, next: bufferOffset } = n;
  const bytecodeOffset = bufferOffset + compressedLen;
  const end = bytecodeOffset + bytecodeLen;
  if (end > z.length) return null;
  const stack = tryInflate(z.subarray(bufferOffset, bytecodeOffset));
  if (!stack || stack.length !== len) return null;
  return { kind: 'script', offset: o, name, shared, compressedLen, len, bytecodeLen, bufferOffset, bytecodeOffset, end, stack };
}

function rawAt(z, o) {
  if (!isFollow(z, o + 16)) return null;
  const compressedLen = z.readUInt32LE(o + 8), len = z.readUInt32LE(o + 12);
  if (compressedLen < 8 || compressedLen > z.length) return null;
  const n = nameAt(z, o, o + 24);
  if (!n) return null;
  const { name, shared, next: bufferOffset } = n;
  const end = bufferOffset + compressedLen;
  if (end > z.length || z[bufferOffset] !== 0x78) return null;
  const data = tryInflate(z.subarray(bufferOffset, end));
  if (!data || data.length !== len) return null;
  return { kind: 'raw', offset: o, name, shared, compressedLen, len, bufferOffset, end, data };
}

/** The script block holds only script buffers and bytecode, so its size tells us whether we found them all. */
function scriptCheck(info, scripts) {
  const found = scripts.reduce((n, s) => n + s.compressedLen + s.bytecodeLen, 0);
  const listed = countType(info, T_SCRIPTFILE);
  return { found, expected: info.blocks[BLOCK_SCRIPT], count: scripts.length, listed,
    complete: found === info.blocks[BLOCK_SCRIPT] && scripts.length === listed };
}

/** .gscbin (the gsc-tool container): name\0, compressedLen, len, bytecodeLen, buffer, bytecode. */
function toGscbin(z, s) {
  const n = Buffer.alloc(12);
  n.writeUInt32LE(s.compressedLen, 0); n.writeUInt32LE(s.len, 4); n.writeUInt32LE(s.bytecodeLen, 8);
  return Buffer.concat([Buffer.from(s.name + '\0', 'latin1'), n, z.subarray(s.bufferOffset, s.end)]);
}

function fromGscbin(b) {
  const e = b.indexOf(0);
  if (e < 1 || e + 13 > b.length) throw new Error('not a .gscbin file');
  const compressedLen = b.readUInt32LE(e + 1), len = b.readUInt32LE(e + 5), bytecodeLen = b.readUInt32LE(e + 9);
  const at = e + 13;
  if (!compressedLen || at + compressedLen + bytecodeLen !== b.length) throw new Error('.gscbin lengths do not add up');
  const buffer = b.subarray(at, at + compressedLen);
  const stack = tryInflate(buffer);
  if (!stack || stack.length !== len) throw new Error('.gscbin buffer does not inflate to its stated length');
  return { name: b.toString('latin1', 0, e), compressedLen, len, bytecodeLen, buffer, bytecode: b.subarray(at + compressedLen), stack };
}

/**
 * Swap script contents, keeping each asset's own name. `changes` maps asset name -> fromGscbin() result.
 * Only the script block changes size, nothing else in the zone lives there, so no stored pointer moves.
 * Pass the caller's own script list when its shared names have been resolved, so both sides use the same names.
 */
function replaceScripts(z, changes, scripts = null) {
  const info = parseZone(z);
  scripts = scripts || findFiles(z, info).scripts;
  const check = scriptCheck(info, scripts);
  if (!check.complete) throw new Error('could not account for every script in this zone, refusing to edit it');
  const parts = [];
  let at = 0, delta = 0;
  const todo = new Set(Object.keys(changes));
  for (const s of scripts) {
    const c = changes[s.name];
    if (!c) continue;
    todo.delete(s.name);
    const rec = Buffer.from(z.subarray(s.offset, s.bufferOffset));
    rec.writeUInt32LE(c.compressedLen, 8); rec.writeUInt32LE(c.len, 12); rec.writeUInt32LE(c.bytecodeLen, 16);
    parts.push(z.subarray(at, s.offset), rec, c.buffer, c.bytecode);
    delta += c.compressedLen + c.bytecodeLen - s.compressedLen - s.bytecodeLen;
    at = s.end;
  }
  if (todo.size) throw new Error(`no such script in this zone: ${[...todo].join(', ')}`);
  parts.push(z.subarray(at));
  const out = Buffer.concat(parts);
  out.writeUInt32LE(info.size + delta, 0);
  out.writeUInt32LE(info.blocks[BLOCK_SCRIPT] + delta, 8 + 4 * BLOCK_SCRIPT);
  return out;
}

/** Build a zone that holds only script files and raw files: no shared pointers, so it is simple to lay out. */
function buildZone({ scripts = [], raws = [] }) {
  const n = scripts.length + raws.length;
  const list = Buffer.alloc(16 * n), body = [];
  let virt = 16 * n, script = 0, temp = LIST_SIZE;
  const FF8 = FF16.subarray(0, 8);
  const name = (s) => Buffer.from(s + '\0', 'latin1');
  let i = 0;
  const entry = (type) => { list.writeUInt32LE(type, 16 * i); FF8.copy(list, 16 * i + 8); i++; };
  for (const s of scripts) {
    entry(T_SCRIPTFILE);
    const rec = Buffer.alloc(40);
    FF8.copy(rec, 0); rec.writeUInt32LE(s.compressedLen, 8); rec.writeUInt32LE(s.len, 12); rec.writeUInt32LE(s.bytecodeLen, 16);
    FF16.copy(rec, 24);
    body.push(rec, name(s.name), s.buffer, s.bytecode);
    virt += s.name.length + 1; script += s.compressedLen + s.bytecodeLen; temp = Math.max(temp, LIST_SIZE + 40);
  }
  for (const r of raws) {
    entry(T_RAWFILE);
    const packed = zlib.deflateSync(r.data, { level: 9 });
    const rec = Buffer.alloc(24);
    FF8.copy(rec, 0); rec.writeUInt32LE(packed.length, 8); rec.writeUInt32LE(r.data.length, 12); FF8.copy(rec, 16);
    body.push(rec, name(r.name), packed);
    virt += r.name.length + 1 + packed.length; temp = Math.max(temp, LIST_SIZE + 24);
  }
  const head = Buffer.alloc(XFILE_SIZE + LIST_SIZE);
  head.writeUInt32LE(n, 60); FF8.copy(head, 68);
  const z = Buffer.concat([head, list, ...body]);
  z.writeUInt32LE(z.length - XFILE_SIZE, 0);
  z.writeUInt32LE(temp, 8); z.writeUInt32LE(virt, 8 + 12); z.writeUInt32LE(script, 8 + 32);
  return z;
}

module.exports = { sharedPtr, BLOCK_VIRTUAL, HEADER_SIZE, XFILE_SIZE, LIST_SIZE, BLOCKS, BLOCK_SCRIPT, TYPES, T_LOCALIZE, T_RAWFILE, T_SCRIPTFILE,
  isFollow, cstr, readFF, packFF, parseZone, countType, findFiles, scriptCheck, toGscbin, fromGscbin, replaceScripts, buildZone };
