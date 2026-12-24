'use strict';
// Compare our instruction table with the game's own script loader (64-bit iw5sp.exe).
// The loader walks a script once and needs to know how many bytes every instruction takes; it does that with a
// byte table (RVA 0x25BD38, instructions 0x02..0x95) into a jump table (RVA 0x25BD04).
//   node tools/gsc/check-exe.js <path to iw5sp.exe>
const fs = require('fs'), { OPS } = require('./opcodes.js');
const b = fs.readFileSync(process.argv[2]);
const sha = require('crypto').createHash('sha256').update(b).digest('hex');
if (sha !== 'a97d2bbc7e495e4cf1a3b7e9a021e25b2c7b461d63f2b88d3cfe8782e8dc1023') console.log('warning: a different build, the addresses may be wrong', sha);
const pe = b.readUInt32LE(0x3c), n = b.readUInt16LE(pe + 6), so = pe + 24 + b.readUInt16LE(pe + 20);
const off = r => { for (let i = 0; i < n; i++) { const o = so + i * 40, va = b.readUInt32LE(o + 12), rs = b.readUInt32LE(o + 16); if (r >= va && r < va + rs) return r - va + b.readUInt32LE(o + 20); } throw new Error('bad address'); };
// what each branch of the loader does, read from its code
const BRANCH = {
  0x25BCD9: ['nothing', []], 0x25B980: ['skip 2', ['u16', 'func', 'meth', 'jf', 'jb']], 0x25B989: ['skip 4', ['i32', 'f32', 'ja', 'sw', 'local argc']],
  0x25B992: ['skip 12', ['vec']], 0x25B99B: ['skip 3', ['local', 'argc func', 'argc meth']], 0x25B9A4: ['switch table', ['table']],
  0x25BA1E: ['anim tree, 1 byte', ['tree']], 0x25BA71: ['animation, 8 bytes', ['anim']], 0x25BB11: ['text, 2 bytes', ['str', 'istr']],
  0x25BB62: ['far, 3 bytes', ['far']], 0x25BBE0: ['far + count, 4 bytes', ['far argc']], 0x25BC5E: ['field, 2 bytes', ['field']],
};
// Two places where the loader and the running code disagree in the game itself, see docs/GSC-IW5.md
const KNOWN = {
  0x32: 'the loader forgets the argument count of childthread [[ f ]]( ... ); no game script uses it and compile.js refuses it',
  0x63: 'the loader skips the count and the byte after it, which is always a "nothing" instruction',
};
let ok = 0, bad = 0, known = 0;
const seen = new Map();
for (const op of OPS) {
  const i = op.code - 2;
  let to = 0x25BCD9;
  if (i >= 0 && i <= 0x93) to = b.readUInt32LE(off(0x25BD04 + 4 * b[off(0x25BD38 + i)]));
  const kinds = op.args.join(' ');
  const br = BRANCH[to];
  let fits;
  if (!br) { // one-byte skip falls through a tiny branch
    fits = kinds === 'u8' || kinds === 'argc'; 
  } else fits = br[0] === 'nothing' ? kinds === '' : br[1].includes(kinds);
  const key = '0x' + to.toString(16) + ' ' + (br ? br[0] : 'skip 1?'); seen.set(key, (seen.get(key) || 0) + 1);
  if (fits) ok++; else if (KNOWN[op.code]) { known++; console.log('known exception', '0x' + op.code.toString(16), op.name + ':', KNOWN[op.code]); } else { bad++; console.log('MISMATCH', '0x' + op.code.toString(16), op.name, kinds || '-', '->', '0x' + to.toString(16), br ? br[0] : '?'); }
}
console.log([...seen].map(x => x.join(': ')).join('\n'));
console.log(`instructions that agree: ${ok}, known exceptions: ${known}, that do not agree: ${bad}`);
process.exitCode = bad ? 1 : 0;
