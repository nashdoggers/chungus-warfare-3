'use strict';
// What the game's own commands refuse: how many arguments each one needs, of which types, and on what it can be called. Read from the
// code of iw5sp.exe: every command is followed on all its ways, with this many arguments of these types. A call is only listed as an
// error when no way through the code comes to its end without the script error (Scr_Error, 25C6B0).
//   node content/commands.js --make          writes content/commands.json; needs the index of tools/re (node tools/re/build.js)
//   node content/commands.js <name>          what is known about one command
// The stand-in (content/standin.js) uses the list, so a wrong call fails a test and not the player.
//
// content/commands.json: "commands", name -> [least number of arguments, types of each argument, on what, what it gives back, numbers of arguments]
//   a dot before the name: it is called on something (some names are a function and such a command)
//   types: one letter each, "" = could not tell: i whole number, f number with a fraction, s text, l localised text (&"..."), v vector,
//   e thing (entity), o other object or list, p script function, b command, a animation, u undefined
//   numbers of arguments: only when some number between the least and 8 is an error too, linkto takes 1, 2 or 4. More than 8 are not followed.
//   on what: p player, e other thing, h hud element; "" for a function. What it gives back: the same letters, n: nothing
// "fields", of what (thing: every entity, player, ai, sentient: player and ai, hud) -> name -> [types it can be set to, what reading it gives]: the fields the engine keeps itself.
// All others belong to the script and take anything.
const fs = require('fs'), path = require('path');
const FILE = path.join(__dirname, 'commands.json');
const MOST = 8; // so many arguments are followed
const TYPE = { u: 0, o: 1, e: 1, s: 2, l: 3, v: 4, f: 5, i: 6, p: 9, b: 0xA, a: 0xD };
const read = () => (fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : { commands: {}, fields: {} });
module.exports = { FILE, TYPE, table: () => read().commands, takes: (r, n) => n >= r[0] && (!r[4] || n > MOST || r[4].includes(n)), fields: () => read().fields };
if (require.main !== module) return;

const L = require('../tools/re/lib.js'), builtins = require('../tools/gsc/builtins.js'), N = require('../tools/gsc/names.js');
const only = process.argv.slice(2).find(a => !a.startsWith('--'));
if (!only && !process.argv.includes('--make')) { console.log('node content/commands.js --make | <name>'); process.exit(1); }
const x = L.load(), OK = Symbol('ok'), BAD = Symbol('bad');
// How each helper reads an argument: the types it takes. OBSERVED, each one read in the exe (25CC10 to 25D600, 1650F0).
const READS = { 0x25CC10: 'sifv', 0x25D3F0: 'sifv', 0x25CCD0: 'sifvu', 0x25CDD0: 'e', 0x1650F0: 'e', 0x25CEA0: 'fi', 0x25CF30: 'p', 0x25CFE0: 'l', 0x25D090: 'i', 0x25D150: 'oe', 0x25D600: 'v', 0x25D340: 'oe' };
const COUNT = 0x25D140, GETTYPE = 0x25D4A0, ANY = 0x25D590, ERROR = 0x25C6B0, PARAMS = 0x246A34C, ENTITY = 0xF57CF0, SIZE = 0x2A0, CLIENT = 0x110;
const GIVES = { 0x25BEE0: 'i', 0x25C0A0: 'f', 0x25C1E0: 's', 0x25BF40: 's', 0x25C110: 'l', 0x25C390: 'v', 0x25BFB0: 'e', 0x25C180: 'o', 0x25C250: 'o', 0x25C2C0: 'u', 0x25D9E0: 'o' };
const REG = {}; for (const [r, ...s] of [['rax', 'eax', 'ax', 'al'], ['rbx', 'ebx', 'bx', 'bl'], ['rcx', 'ecx', 'cx', 'cl'], ['rdx', 'edx', 'dx', 'dl'], ['rsi', 'esi', 'si', 'sil'], ['rdi', 'edi', 'di', 'dil'], ['rbp', 'ebp', 'bp', 'bpl'], ['rsp', 'esp', 'sp', 'spl'], ...[8, 9, 10, 11, 12, 13, 14, 15].map(n => ['r' + n, `r${n}d`, `r${n}w`, `r${n}b`])]) { REG[r] = [r, 8]; s.forEach((n, i) => { REG[n] = [r, [4, 2, 1][i]]; }); }
const VOLATILE = ['rax', 'rcx', 'rdx', 'r8', 'r9', 'r10', 'r11'], cut = (v, size) => (v === undefined ? v : size === 8 ? v : size === 4 ? v >>> 0 : v & (size === 2 ? 0xFFFF : 0xFF));

// the instructions of a function
const bodies = new Map(), starts = x.funcs.map(f => f[0]);
const functionAt = a => { const i = L.lb(starts, a + 1) - 1; return i >= 0 && a < x.funcs[i][1] ? x.funcs[i] : null; };
function body(at) {
  if (bodies.has(at)) return bodies.get(at);
  const f = functionAt(at), out = new Map(), end = f && f[0] === at ? f[1] : at + 0x20; let last = null;
  for (let i = L.lb(x.ia, at); i < x.ia.length && x.ia[i] < end; i++) {
    const t = x.asm.toString('latin1', x.io[i], x.io[i + 1]).trim().split('\t')[1] || '', m = /^(\w+)(?: +(?:\w+ )?)?(.*)$/.exec(t), a = x.ia[i];
    const one = { op: m ? m[1] : '', args: m && m[2] ? m[2].split(/,(?![^[]*\])/).map(s => s.trim()) : [], next: null }; if (last) last.next = a; last = one; out.set(a, one);
  }
  bodies.set(at, out); return out;
}
const hex = s => (/^[0-9A-F]+h?$/.test(s) ? parseInt(s, 16) : NaN);
// Does this function, or one it calls, look at the arguments at all? The others are taken as coming back.
const relevant = new Map(), KNOWN = new Set([...Object.keys(READS).map(Number), COUNT, GETTYPE, ANY, ERROR]);
function matters(at, depth = 0) {
  if (KNOWN.has(at)) return true; if (depth > 4) return false; const key = at * 8 + depth; if (relevant.has(key)) return relevant.get(key);
  relevant.set(key, false); let yes = false;
  for (const i of body(at).values()) { if (i.args.some(a => a.includes('246A34C'))) yes = true; if ((i.op === 'call' || i.op === 'jmp') && !Number.isNaN(hex(i.args[0]))) { const t = hex(i.args[0]); if (!body(at).has(t) && matters(t, depth + 1)) yes = true; } if (yes) break; }
  relevant.set(key, yes); return yes;
}

// Follows all ways. types: letter of each argument, '?' = any. who: number in rcx and whether that thing is a player.
class Way {
  constructor(types, who, all) { this.types = types; this.who = who; this.all = all; this.gives = new Set(); this.steps = 0; }
  value(s, r, size) { // of an operand, or undefined
    if (REG[s]) { const [n, z] = REG[s]; return cut(r[n], z); }
    const n = hex(s); if (!Number.isNaN(n)) return n;
    if (s.includes('[')) {
      const at = this.address(s, r); if (at === PARAMS) return this.types.length;
      if (this.who && at === ENTITY + (this.who.id & 0xFFFF) * SIZE + CLIENT) return this.who.player ? 1 : 0;
    }
    return undefined;
  }
  address(s, r) {
    const m = /\[(.*)\]/.exec(s); if (!m) return undefined; let sum = 0;
    for (const p of m[1].split('+')) { const q = p.split('-'), first = q.shift().replace('@', ''), [n, k] = first.split('*'); let v = REG[n] ? r[REG[n][0]] : hex(n); if (v === undefined || Number.isNaN(v)) return undefined; if (k) v *= parseInt(k, 16); sum += v; for (const z of q) sum -= hex(z); }
    return sum;
  }
  // true when some way from here comes back without an error
  run(at, regs, depth = 0) {
    const code = body(at), seen = new Set(), todo = [[at, regs, null]]; let back = false;
    while (todo.length && (this.all || !back)) {
      let [a, r, flags] = todo.pop();
      for (;;) {
        if (++this.steps > (this.all ? 400000 : 20000)) return true; // too much: say nothing
        const i = code.get(a); if (!i) { back = true; break; }
        const key = a + JSON.stringify(r) + JSON.stringify(flags); if (seen.has(key)) break; seen.add(key);
        const { op, args } = i, d = REG[args[0]], set = v => { if (d) r = { ...r, [d[0]]: d[1] < 4 ? undefined : cut(v, d[1]) }; }, val = (n, z) => this.value(args[n], r, z);
        if (op === 'ret') { back = true; break; }
        if (op === 'int') break;
        if (op === 'call' || op === 'jmp') {
          const t = hex(args[0]);
          if (op === 'jmp' && code.has(t)) { a = t; continue; }
          const got = Number.isNaN(t) ? OK : this.call(t, r, depth);
          if (got === BAD) break;
          if (op === 'jmp') { back = true; break; }
          r = { ...r }; for (const v of VOLATILE) delete r[v]; if (typeof got === 'number') r.rax = got; flags = null; a = i.next; continue;
        }
        if (/^j/.test(op)) {
          const t = hex(args[0]), yes = this.jumps(op.slice(1), flags);
          if (yes !== false && !code.has(t)) { back = true; if (yes) break; }
          if (yes === true) { a = t; continue; }
          if (yes === undefined && code.has(t)) todo.push([t, r, flags]);
          a = i.next; continue;
        }
        if (op === 'cmp' || op === 'test') { const p = val(0), q = val(1); flags = p === undefined || q === undefined ? null : op === 'cmp' ? [p, q] : [(p & q) >>> 0, 0]; a = i.next; continue; }
        if (/^set/.test(op)) { set(undefined); a = i.next; continue; }
        if (op === 'mov' || op === 'movzx') set(val(1));
        else if (op === 'lea') set(this.address(args[1], r));
        else if (op === 'imul' && args.length === 3) { const p = val(1), q = val(2); set(p === undefined || q === undefined ? undefined : p * q); flags = null; }
        else if (['xor', 'sub', 'add', 'and', 'shr', 'shl', 'inc', 'dec', 'or'].includes(op) && d) {
          const p = val(0), q = op === 'inc' || op === 'dec' ? 1 : args[1] === args[0] && op === 'xor' ? p ?? 0 : val(1);
          let v; if (op === 'xor' && args[0] === args[1]) v = 0; else if (p !== undefined && q !== undefined) v = { xor: p ^ q, sub: p - q, add: p + q, and: p & q, shr: p >>> q, shl: p << q, inc: p + 1, dec: p - 1, or: p | q }[op];
          flags = v === undefined ? null : op === 'sub' ? [p, q] : [cut(v, d[1]), 0]; set(v);
        } else if (d && !/^(push|nop|comiss|ucomiss)/.test(op)) set(undefined);
        a = i.next; if (a === null) { back = true; break; }
      }
    }
    return back;
  }
  jumps(c, f) {
    if (!f) return undefined; const [a, b] = f, s = v => v | 0, u = v => v >>> 0;
    switch (c) { case 'e': return u(a) === u(b); case 'ne': return u(a) !== u(b); case 'l': return s(a) < s(b); case 'ge': return s(a) >= s(b); case 'g': return s(a) > s(b); case 'le': return s(a) <= s(b); case 'b': return u(a) < u(b); case 'ae': return u(a) >= u(b); case 'a': return u(a) > u(b); case 'be': return u(a) <= u(b); default: return undefined; }
  }
  call(t, r, depth) {
    if (t === ERROR) return BAD;
    if (GIVES[t]) { this.gives.add(GIVES[t]); return OK; }
    if (t === COUNT) return this.types.length;
    const n = r.rcx === undefined ? undefined : r.rcx >>> 0, type = n === undefined ? '?' : this.types[n];
    if (t === GETTYPE) return type === undefined ? BAD : type === '?' ? OK : TYPE[type];
    if (t === ANY) return type === undefined ? BAD : OK;
    if (READS[t]) return type === undefined || type !== '?' && !READS[t].includes(type) ? BAD : OK;
    if (depth > 4 || !matters(t)) return OK;
    return this.run(t, { rcx: r.rcx, rdx: r.rdx, r8: r.r8, r9: r.r9 }, depth + 1) ? OK : BAD;
  }
}
const works = (at, types, who, all) => { const w = new Way(types, who, all); return [w.run(at, who ? { rcx: who.id } : {}), w]; };

const WHO = { p: { id: 5, player: 1 }, e: { id: 5, player: 0 }, h: { id: 0x10005, player: 0 } }, out = {};
for (const { id, rva, name } of builtins.load(path.join(L.DIR, 'iw5sp.exe'))) {
  if (!rva || only && name !== only) continue;
  const method = id >= 0x8000, on = method ? Object.keys(WHO).filter(k => Array.from({ length: MOST + 1 }, (_, n) => n).some(n => works(rva, Array(n).fill('?'), WHO[k])[0])).join('') : '', who = method ? WHO[on[0]] : undefined;
  if (method && !on) { if (only) console.log(name, 'works on nothing known'); continue; } // for turrets, vehicles and the like: not followed
  const counts = Array.from({ length: MOST + 1 }, (_, n) => n).filter(n => works(rva, Array(n).fill('?'), who)[0]); if (!counts.length) continue;
  const least = counts[0], most = Math.max(...counts), types = [];
  for (let i = 0; i < most; i++) {
    const good = Object.keys(TYPE).filter(t => counts.some(n => n > i && works(rva, Array.from({ length: n }, (_, k) => (k === i ? t : '?')), who)[0])).join('');
    types.push(good.length === Object.keys(TYPE).length ? '' : good);
  }
  while (types.length && types.at(-1) === '') types.pop();
  const [, w] = works(rva, Array(Math.min(most, Math.max(least, types.length))).fill('?'), who, 1), gives = [...w.gives].sort().join('') || 'n';
  out[method ? '.' + name : name] = [least, types, on, gives, ...counts.length === MOST + 1 - least ? [] : [counts]]; // some names are both
  if (only) console.log(`${name} ${rva.toString(16)}: ${JSON.stringify(out[method ? '.' + name : name])}, works with ${counts.join(' ')} arguments`);
}
// The fields: rows of {name, number of the name, place, kind, setter, getter}, read by 1234B0, 130EC0, 165350 and their writers. Without a setter of its own
// a field is written by its kind (1654D0, 165850) and read by its kind (165180).
const TABLES = { thing: [0x40ACD0, 40], player: [0x400970, 40], ai: [0x3FDFC0, 40], sentient: [0x40DF70, 40], hud: [0x402160, 48] };
const WRITE = ['i', 'i', 'i', 'fi', 'sifvu', '', 'v', 'eu', 'eu', 'eu', 'eu', 'eu', '', '', 'v', ''], READ = ['i', 'i', 'i', 'f', 's', 's', 'v', 'e', 'e', 'e', 'e', 'e', '', '', 'v', 's'], fields = {};
if (!only) for (const [of, [at, size]] of Object.entries(TABLES)) {
  const b = x.exe.b, code = o => { const v = b.readBigUInt64LE(o); return v ? Number(v - BigInt(L.BASE)) : 0; }; fields[of] = {};
  for (let o = x.exe.off(at); b.readBigUInt64LE(o); o += size) {
    const kind = b.readUInt32LE(o + 16), put = code(o + size - 16), get = code(o + size - 8), name = N.tokens.name(b.readUInt32LE(o + 8));
    let takes = put ? Object.keys(TYPE).filter(t => works(put, [t])[0]).join('') : WRITE[kind] ?? '', gives = READ[kind] ?? ''; if (takes.length === Object.keys(TYPE).length) takes = '';
    if (put && !takes && !works(put, ['?'])[0]) takes = 'none'; // it can only be read
    if (get) { const [, w] = works(get, [], null, 1); gives = [...w.gives].sort().join('') || gives; }
    fields[of][name] = [takes, gives];
  }
}
if (!only) {
  const rows = o => '{\n' + Object.keys(o).sort().map(k => `${JSON.stringify(k)}: ${JSON.stringify(o[k])}`).join(',\n') + '\n}';
  fs.writeFileSync(FILE, `{"commands": ${rows(out)},\n"fields": {\n${Object.keys(fields).map(k => `"${k}": ${rows(fields[k])}`).join(',\n')}\n}}\n`);
  console.log(`${Object.keys(out).length} commands and ${Object.values(fields).reduce((n, o) => n + Object.keys(o).length, 0)} fields written to ${path.relative(process.cwd(), FILE)}`);
}
