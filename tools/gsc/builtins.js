'use strict';
// List every builtin function and method with the address of the code behind it (64-bit iw5sp.exe).
//   node tools/gsc/builtins.js <iw5sp.exe> [text to search for | 0x<address>]
// The game registers its builtins from 14 tables of 24-byte rows {u32 id, pad, code pointer, u32 flag}
// through one function at RVA 0x2521A0; functions land in the table at 0x201D830, methods at 0x201E670.
const fs = require('fs'), N = require('./names.js');
// [first row, rows]
const TABLES = [[0x3FF9E0, 0x75], [0x400CA0, 0x7D], [0x4019F0, 0x2C], [0x402520, 0x1A], [0x4084A0, 0x21], [0x4C55B0, 0xBF], [0x408CD0, 0xA9],
  [0x4C67C0, 0xA3], [0x40A070, 0x59], [0x40A9B0, 0x18], [0x4C7730, 0x10], [0x40E320, 7], [0x40E240, 9], [0x43CA60, 0x41]];
function load(exe) {
  const b = fs.readFileSync(exe), pe = b.readUInt32LE(0x3c), n = b.readUInt16LE(pe + 6), so = pe + 24 + b.readUInt16LE(pe + 20);
  const off = r => { for (let i = 0; i < n; i++) { const o = so + i * 40, va = b.readUInt32LE(o + 12); if (r >= va && r < va + b.readUInt32LE(o + 16)) return r - va + b.readUInt32LE(o + 20); } throw new Error('bad address'); };
  const list = [];
  for (const [at, rows] of TABLES) for (let i = 0, o = off(at); i < rows; i++, o += 24) {
    const id = b.readUInt32LE(o), rva = Number(b.readBigUInt64LE(o + 8) - 0x140000000n);
    list.push({ id, rva, flag: b.readUInt32LE(o + 16), name: id >= 0x8000 ? N.meths.name(id) : N.funcs.name(id) });
  }
  return list.sort((x, y) => x.id - y.id);
}
module.exports = { load };
if (require.main === module) {
  const list = load(process.argv[2]), want = (process.argv[3] || '').toLowerCase();
  for (const e of list) {
    const rva = '0x' + e.rva.toString(16);
    if (!want || (want.startsWith('0x') ? rva === want : e.name.includes(want))) console.log(e.id.toString(16).padStart(4, '0'), rva.padEnd(9), e.name);
  }
  if (!want) { const f = list.filter(e => e.id < 0x8000).length; console.error(`${f} functions, ${list.length - f} methods, ${new Set(list.map(e => e.id)).size} different ids`); }
}
