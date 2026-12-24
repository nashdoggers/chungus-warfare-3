'use strict';
// Compares everything two PCs had in memory in the last steps before their games parted (cw3coop/sync-state.bin, with --set CW3_DEV=1
// --set CW3_SYNC_STATE=1) and names the first numbers that differ. Addresses in memory differ on two PCs anyway: what differs in the
// first step already is left out.
//   node tools/states.js <A.sync-state.bin> <B.sync-state.bin> [--steps 4] [--max 60]
const fs = require('fs');
const av = process.argv.slice(2), opt = (n, d) => { const i = av.indexOf('--' + n); return i < 0 ? d : +av.splice(i, 2)[1]; }, STEPS = opt('steps', 4), MAX = opt('max', 60);
const load = f => { const b = fs.readFileSync(f), h = [...Array(8)].map((_, i) => b.readUInt32LE(i * 4)); if (h[0] !== 0x53335743) throw new Error(f + ' is not such a file'); return { h, at: new Map([...Array(h[6])].map((_, i) => { const p = b.subarray(32 + i * h[1], 32 + (i + 1) * h[1]); return [p.readInt32LE(0), p]; })) }; };
const [A, B] = av.slice(0, 2).map(load), times = [...A.at.keys()].filter(t => B.at.has(t)).sort((a, b) => a - b), [, , P, S, L, E] = A.h;
const place = o => { o -= 8; if (o < 0) return 'random numbers'; if (o < 2 * P) return `player ${o / P >= 1 ? 2 : 1} +${(o % P).toString(16)}`; o -= 2 * P; if (o < S) return `soldier ${Math.floor(o / 0x1568)} +${(o % 0x1568).toString(16)}`; o -= S; if (o < L) return `level +${o.toString(16)}`; o -= L; return `object ${Math.floor(o / 0x2A0)} +${(o % 0x2A0).toString(16)}`; };
const show = (b, o) => { const u = b.readUInt32LE(o), f = b.readFloatLE(o); return Math.abs(f) > 1e-6 && Math.abs(f) < 1e7 ? f.toPrecision(8).replace(/\.?0+$/, '') : u > 0xFFFF0000 ? String(u | 0) : u < 1e6 ? String(u) : '0x' + u.toString(16); };
console.log(`${times.length} steps on both PCs, level time ${times[0]} to ${times.at(-1)}`);
const known = new Set(); let told = 0;
times.forEach((t, i) => {
  const a = A.at.get(t), b = B.at.get(t), fresh = []; for (let o = 4; o < a.length; o += 4) if (a.readUInt32LE(o) !== b.readUInt32LE(o) && !known.has(o)) { known.add(o); fresh.push(o); }
  if (!i) return console.log(`level time ${t}: ${fresh.length} numbers differ from the start (addresses), left out`);
  if (!fresh.length || told >= STEPS) return; told++; console.log(`\nlevel time ${t}: ${fresh.length} new differences`);
  for (const o of fresh.slice(0, MAX)) { const back = times[i - 1]; console.log(`  ${place(o).padEnd(22)} A ${show(a, o).padEnd(14)} B ${show(b, o).padEnd(14)} the step before: ${show(A.at.get(back), o)}`); }
});
