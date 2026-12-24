'use strict';
// Compiled script <-> instruction list. Lossless: encode(decode(x)) gives back x byte for byte.
//
// A compiled script is two blocks:
//   code     1 lead byte (0), then the functions back to back
//   strings  per function: u32 code size, u16 name id (0 = name follows as text); then, in instruction order,
//            the texts and ids that instructions need. The game reads this block once at load, front to back.
// Slots ("~1a2b" in the text form) are placeholder bytes left by the original linker. The game overwrites them at load;
// we keep them only so that round trips are exact. New instructions get zeros.
const { OPS, BY_NAME, SIZE, MAX_TOKEN } = require('./opcodes.js');

const hex = (b, p, n) => b.toString('hex', p, p + n);

function decode(code, strings) {
  let q = 0;
  const u16 = () => { const v = strings.readUInt16LE(q); q += 2; return v; };
  const cstr = () => {
    const e = strings.indexOf(0, q);
    if (e < 0) throw new Error(`string data ends early at ${q}`);
    const s = strings.toString('latin1', q, e); q = e + 1; return s;
  };
  const ref = () => { const id = u16(); return id ? { id } : { text: cstr() }; };

  const functions = [], byStart = new Map(), locals = [];
  let p = 1;
  while (p < code.length) {
    const start = p, size = strings.readUInt32LE(q); q += 4;
    const fn = { name: ref(), ins: [], start, size };
    const at = new Map(), jumps = [];
    byStart.set(start, functions.length);
    functions.push(fn);
    while (p < start + size) {
      const pos = p, op = OPS[code[p]];
      if (!op) throw new Error(`unknown instruction 0x${hex(code, p, 1)} at ${p}`);
      const ins = { op: op.name, args: [], pos };
      at.set(pos, ins); p++;
      for (const kind of op.args) {
        switch (kind) {
          case 'u8': case 'argc': ins.args.push(code[p]); break;
          case 'u16': case 'func': case 'meth': ins.args.push(code.readUInt16LE(p)); break;
          case 'i32': ins.args.push(code.readInt32LE(p)); break;
          case 'f32': ins.args.push(hex(code, p, 4)); break;
          case 'vec': ins.args.push([hex(code, p, 4), hex(code, p + 4, 4), hex(code, p + 8, 4)]); break;
          case 'str': case 'istr': ins.args.push({ text: cstr(), slot: hex(code, p, 2) }); break;
          case 'anim': { const tree = cstr(); ins.args.push({ tree, text: cstr(), slot: hex(code, p, 8) }); break; }
          case 'tree': ins.args.push({ text: cstr(), slot: hex(code, p, 1) }); break;
          case 'field': {
            const id = code.readUInt16LE(p);
            if (id <= MAX_TOKEN) ins.args.push({ id });
            else ins.args.push({ ...ref(), slot: hex(code, p, 2) });
            break;
          }
          case 'local': {
            const v = code.readIntLE(p, 3);
            if (v & 3) throw new Error(`odd local function reference at ${pos}`);
            const a = { fn: -1 }; ins.args.push(a); locals.push([a, pos + 1 + (v >> 2), pos]); break;
          }
          case 'far': { const file = ref(); ins.args.push({ file, func: ref(), slot: hex(code, p, 3) }); break; }
          case 'jf': case 'jb': case 'ja': case 'sw': {
            const to = kind === 'jf' ? pos + 3 + code.readInt16LE(p) : kind === 'jb' ? pos + 3 - code.readUInt16LE(p)
              : kind === 'ja' ? pos + 5 + code.readInt32LE(p) : pos + 4 + code.readInt32LE(p);
            const a = { to: null }; ins.args.push(a); jumps.push([a, to]); break;
          }
          case 'table': {
            const n = code.readUInt16LE(p), list = [];
            let e = p + 2;
            for (let i = 0; i < n; i++, e += 7) {
              const v = code.readUInt32LE(e), off = code.readIntLE(e + 4, 3);
              if (off & 3) throw new Error(`odd switch entry at ${e}`);
              const c = v === 0 ? { kind: 'default', mark: cstr() } : v < 0x10000 ? { kind: 'str', text: cstr(), slot: hex(code, e, 4) }
                : { kind: 'int', raw: v };
              c.to = null; jumps.push([c, e + 4 + (off >> 2)]); list.push(c);
            }
            ins.args.push(list); p += n * 7; break;
          }
        }
        p += SIZE[kind];
      }
      fn.ins.push(ins);
    }
    if (p !== start + size) throw new Error(`function at ${start}: instructions end at ${p}, not ${start + size}`);
    for (const [a, to] of jumps) {
      a.to = at.get(to);
      if (!a.to) throw new Error(`jump into the middle of an instruction (${to})`);
      a.to.label = true;
    }
  }
  for (const [a, to, pos] of locals) {
    if (!byStart.has(to)) throw new Error(`local call at ${pos} does not hit a function start`);
    a.fn = functions[byStart.get(to)];
  }
  return { lead: code[0], functions, trail: strings.subarray(q) };
}

// Bytes a single instruction takes.
const insSize = ins => {
  const op = BY_NAME.get(ins.op.toLowerCase());
  return op.size + (op.args[0] === 'table' ? ins.args[0].length * 7 : 0);
};

// Work out where every instruction will sit.
function place(script) {
  let p = 1;
  for (const fn of script.functions) {
    fn.start = p;
    for (const ins of fn.ins) { ins.pos = p; p += insSize(ins); }
    fn.size = p - fn.start;
  }
  return p;
}

function encode(script) {
  const p = place(script);
  const code = Buffer.alloc(p); code[0] = script.lead || 0;
  const out = [];
  const u16 = v => { const b = Buffer.alloc(2); b.writeUInt16LE(v); out.push(b); };
  const cstr = s => { if (s.includes('\0')) throw new Error('text with a zero byte'); out.push(Buffer.from(s + '\0', 'latin1')); };
  const ref = r => { if (r.id) u16(r.id); else { u16(0); cstr(r.text); } };
  const slot = (s, at, n, dflt) => Buffer.from(s ?? dflt ?? '00'.repeat(n), 'hex').copy(code, at, 0, n);
  const inside = new Set(script.functions);

  for (const fn of script.functions) {
    const h = Buffer.alloc(4); h.writeUInt32LE(fn.size); out.push(h); ref(fn.name);
    const own = new Set(fn.ins);
    const dest = a => { if (!own.has(a.to)) throw new Error('jump target is not in this function'); return a.to.pos; };
    const fit = (v, lo, hi, what) => { if (v < lo || v > hi) throw new Error(`${what} too far (${v}) in function of ${fn.size} bytes`); return v; };
    for (const ins of fn.ins) {
      const op = BY_NAME.get(ins.op.toLowerCase());
      let at = ins.pos; code[at++] = op.code;
      op.args.forEach((kind, i) => {
        const a = ins.args[i];
        switch (kind) {
          case 'u8': case 'argc': code.writeUInt8(a, at); break;
          case 'u16': case 'func': case 'meth': code.writeUInt16LE(a, at); break;
          case 'i32': code.writeInt32LE(a, at); break;
          case 'f32': slot(a, at, 4); break;
          case 'vec': a.forEach((x, k) => slot(x, at + k * 4, 4)); break;
          case 'str': case 'istr': slot(a.slot, at, 2); cstr(a.text); break;
          case 'anim': slot(a.slot, at, 8); cstr(a.tree); cstr(a.text); break;
          case 'tree': slot(a.slot, at, 1); cstr(a.text); break;
          case 'field':
            if (a.id && a.slot === undefined) { if (a.id > MAX_TOKEN) throw new Error(`token id ${a.id} is out of range`); code.writeUInt16LE(a.id, at); }
            // any value above MAX_TOKEN tells the game to look in the string data
            else { slot(a.slot, at, 2, 'ffff'); if (code.readUInt16LE(at) <= MAX_TOKEN) throw new Error('field slot must be above the token range'); ref(a); }
            break;
          case 'local': if (!inside.has(a.fn)) throw new Error('local call to a function that is not in this script'); code.writeIntLE(fit(a.fn.start - ins.pos - 1, -0x200000, 0x1fffff, 'local call') * 4, at, 3); break;
          case 'far': slot(a.slot, at, 3); ref(a.file); ref(a.func); break;
          case 'jf': code.writeInt16LE(fit(dest(a) - ins.pos - 3, 0, 0x7fff, 'forward jump'), at); break;
          case 'jb': code.writeUInt16LE(fit(ins.pos + 3 - dest(a), 0, 0xffff, 'backward jump'), at); break;
          case 'ja': code.writeInt32LE(dest(a) - ins.pos - 5, at); break;
          case 'sw': code.writeInt32LE(dest(a) - ins.pos - 4, at); break;
          case 'table': {
            code.writeUInt16LE(a.length, at);
            let e = at + 2;
            for (const c of a) {
              if (c.kind === 'default') { cstr(c.mark ?? '\x01'); }
              else if (c.kind === 'str') { slot(c.slot, e, 4, '01000000'); if (!code.readUInt32LE(e) || code.readUInt32LE(e) >= 0x10000) throw new Error('bad string case slot'); cstr(c.text); }
              else code.writeUInt32LE(c.raw, e);
              code.writeIntLE(fit(dest(c) - e - 4, -0x200000, 0x1fffff, 'case') * 4, e + 4, 3);
              e += 7;
            }
            break;
          }
        }
        at += SIZE[kind];
      });
    }
  }
  if (script.trail && script.trail.length) out.push(script.trail);
  return { code, strings: Buffer.concat(out) };
}

// Switch numbers are stored as (value & 0xffffff) + 0x800000 over a 24-bit range; -0x800000..0x7fffff.
const caseToRaw = n => (n + 0x800000) >>> 0;
const rawToCase = r => r - 0x800000;

module.exports = { decode, encode, place, insSize, caseToRaw, rawToCase };
