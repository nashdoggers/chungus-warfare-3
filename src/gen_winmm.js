// Writes winmm.def, winmm_stubs.asm and winmm_names.h from the export list of the real winmm.dll.
// Usage: node src/gen_winmm.js [path to winmm.dll]      (the output is committed; run again only if Windows adds exports)
'use strict';
const fs = require('fs'), path = require('path');
const dll = process.argv[2] || 'C:/Windows/System32/winmm.dll';
const b = fs.readFileSync(dll);
const pe = b.readUInt32LE(0x3c), sections = b.readUInt16LE(pe + 6), opt = pe + 24;
if (b.readUInt16LE(opt) !== 0x20b) throw new Error('not a 64-bit DLL: ' + dll);
const first = opt + b.readUInt16LE(pe + 20);
const off = rva => {
  for (let i = 0; i < sections; i++) {
    const s = first + i * 40, va = b.readUInt32LE(s + 12), raw = b.readUInt32LE(s + 16);
    if (rva >= va && rva < va + raw) return b.readUInt32LE(s + 20) + rva - va;
  }
  throw new Error('RVA outside the file: ' + rva.toString(16));
};
const dir = off(b.readUInt32LE(opt + 112));
const base = b.readUInt32LE(dir + 16), nFuncs = b.readUInt32LE(dir + 20), nNames = b.readUInt32LE(dir + 24);
const funcs = off(b.readUInt32LE(dir + 28)), names = off(b.readUInt32LE(dir + 32)), ords = off(b.readUInt32LE(dir + 36));
const nameOf = new Map();
for (let i = 0; i < nNames; i++) {
  const p = off(b.readUInt32LE(names + i * 4)), n = b.toString('latin1', p, b.indexOf(0, p)), o = b.readUInt16LE(ords + i * 2);
  if (nameOf.has(o)) throw new Error('two names for one ordinal: ' + n);
  nameOf.set(o, n);
}
const list = [];
for (let o = 0; o < nFuncs; o++) if (b.readUInt32LE(funcs + o * 4)) list.push({ ord: base + o, name: nameOf.get(o) || null });

const note = 'Made by gen_winmm.js from the export list of the real winmm.dll. Do not edit.';
const id = i => String(i).padStart(3, '0');
const out = (f, lines) => fs.writeFileSync(path.join(__dirname, f), lines.join('\n') + '\n');
out('winmm.def', [`; ${note}`, 'LIBRARY winmm', 'EXPORTS',
  ...list.map((e, i) => e.name ? `    ${e.name} = p_${id(i)} @${e.ord}` : `    ordinal_${e.ord} = p_${id(i)} @${e.ord} NONAME`)]);
out('winmm_names.h', [`// ${note}`, '#pragma once', `#define WINMM_EXPORT_COUNT ${list.length}`,
  ...['timeBeginPeriod', 'timeEndPeriod', 'timeGetTime'].map(n => `#define WINMM_${n} ${list.findIndex(e => e.name === n)}`),
  '// An export without a name has only its ordinal.',
  'static const struct { const char *name; unsigned short ordinal; } winmm_exports[WINMM_EXPORT_COUNT] = {',
  ...list.map(e => `    {${e.name ? `"${e.name}"` : '0'}, ${e.ord}},`), '};']);
out('winmm_stubs.asm', [`; ${note}`,
  '; p_NNN is what the program calls: a jump through winmm_slots[NNN]. A slot first leads to l_NNN, which asks',
  '; winmm_resolve (proxy.c) for the real function on the first call; from then on the slot holds its address.',
  'EXTERN winmm_resolve:PROC', 'PUBLIC winmm_slots', '', '.data', 'ALIGN 8', 'winmm_slots LABEL QWORD',
  ...list.map((_, i) => `    DQ l_${id(i)}`), '', '.code',
  '; eax = export number. Keeps every register that can carry an argument, then goes on to the real function.',
  'winmm_lazy PROC FRAME', '    sub rsp, 88h', '    .allocstack 88h', '    .endprolog',
  ...['rcx', 'rdx', 'r8', 'r9'].map((r, i) => `    mov [rsp+${(0x20 + i * 8).toString(16)}h], ${r}`),
  ...[0, 1, 2, 3].map(i => `    movdqa [rsp+${(0x40 + i * 16).toString(16)}h], xmm${i}`),
  '    mov ecx, eax', '    call winmm_resolve',
  ...['rcx', 'rdx', 'r8', 'r9'].map((r, i) => `    mov ${r}, [rsp+${(0x20 + i * 8).toString(16)}h]`),
  ...[0, 1, 2, 3].map(i => `    movdqa xmm${i}, [rsp+${(0x40 + i * 16).toString(16)}h]`),
  '    add rsp, 88h', '    jmp rax', 'winmm_lazy ENDP', '',
  ...list.flatMap((e, i) => [`p_${id(i)} PROC ; ${e.name || 'ordinal ' + e.ord}`, `    jmp QWORD PTR [winmm_slots + ${i * 8}]`, `p_${id(i)} ENDP`,
    `l_${id(i)} PROC`, `    mov eax, ${i}`, '    jmp winmm_lazy', `l_${id(i)} ENDP`]),
  'END']);
console.log(`${list.length} exports, ${list.filter(e => !e.name).length} without a name`);
