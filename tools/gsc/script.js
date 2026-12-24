'use strict';
// Script files on disk: .gscbin (name, lengths, compressed string data, bytecode; the container gsc-tool and
// tools/ff use), or a pair <x>.bytecode + <x>.stack as tools/ff extracts them.
const fs = require('fs'), zlib = require('zlib');
const { decode, encode } = require('./codec.js');
const EMPTY = zlib.deflateSync(Buffer.alloc(0));

function unpack(b) {
  const e = b.indexOf(0);
  if (e < 1 || e + 13 > b.length) throw new Error('not a .gscbin file');
  const packed = b.readUInt32LE(e + 1), len = b.readUInt32LE(e + 5), size = b.readUInt32LE(e + 9), at = e + 13;
  if (at + packed + size !== b.length) throw new Error('.gscbin lengths do not add up');
  const strings = zlib.inflateSync(b.subarray(at, at + packed));
  if (strings.length !== len) throw new Error('.gscbin text does not inflate to its stated length');
  return { name: b.toString('latin1', 0, e), code: b.subarray(at + packed), strings, packed: b.subarray(at, at + packed) };
}
// Any valid zlib stream will do for the string data; when it did not change, keep the original one.
function pack(name, code, strings, old) {
  const packed = old && old.strings.equals(strings) ? old.packed : strings.length ? zlib.deflateSync(strings, { level: 9 }) : EMPTY;
  const h = Buffer.alloc(12); h.writeUInt32LE(packed.length, 0); h.writeUInt32LE(strings.length, 4); h.writeUInt32LE(code.length, 8);
  return Buffer.concat([Buffer.from(name + '\0', 'latin1'), h, packed, code]);
}
function load(file) {
  if (/\.(bytecode|stack)$/.test(file)) {
    const b = file.replace(/\.\w+$/, '');
    return { name: null, code: fs.readFileSync(b + '.bytecode'), strings: fs.readFileSync(b + '.stack'), packed: null };
  }
  return unpack(fs.readFileSync(file));
}
// A script that compiled to nothing has no code at all, not even the lead byte.
const open = raw => raw.code.length ? decode(raw.code, raw.strings) : { lead: 0, functions: [], trail: Buffer.alloc(0), empty: true };
const close = script => script.empty && !script.functions.length ? { code: Buffer.alloc(0), strings: Buffer.alloc(0) } : encode(script);
module.exports = { unpack, pack, load, open, close };
