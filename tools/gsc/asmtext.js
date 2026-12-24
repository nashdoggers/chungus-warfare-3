'use strict';
// Instruction list <-> text. toText(decode(x)) -> fromText -> encode gives back x byte for byte.
//
//   func main                        ; a name from the game's id table
//   func "intro_setup"               ; quotes = the name travels as text inside the script
//     CheckClearParams
//     GetString "hello" ~6a55        ; ~hex = leftover linker bytes, optional in hand-written code
//     ScriptFarFunctionCall maps/_utility::flag_set
//     JumpOnFalse L1a
//   L1a:
//     End
// Comments start with ; and run to the end of the line.
const { BY_NAME } = require('./opcodes.js');
const { caseToRaw, rawToCase, place } = require('./codec.js');
const N = require('./names.js');

const quote = s => '"' + s.replace(/[\\"\x00-\x1f\x7f-\xff]/g, c => c === '\\' ? '\\\\' : c === '"' ? '\\"' : c === '\n' ? '\\n' : c === '\t' ? '\\t'
  : '\\x' + c.charCodeAt(0).toString(16).padStart(2, '0')) + '"';
const unquote = s => s.slice(1, -1).replace(/\\(x([0-9a-f]{2})|.)/gi, (m, c, h) => h ? String.fromCharCode(parseInt(h, 16)) : c === 'n' ? '\n' : c === 't' ? '\t' : c);

// Shortest decimal that gives back the same 32-bit float; raw bits when there is none (NaN, infinity).
function floatText(h) {
  const b = Buffer.from(h, 'hex'), v = b.readFloatLE(0);
  if (!Number.isFinite(v)) return '0x' + h;
  if (Object.is(v, -0)) return '-0.0';
  for (let p = 1; p <= 9; p++) { const t = v.toPrecision(p); if (Math.fround(+t) === v) { const n = String(+t); return /[.e]/.test(n) ? n : n + '.0'; } }
  return '0x' + h;
}
function floatBits(t) {
  if (/^0x[0-9a-f]{8}$/i.test(t)) return t.slice(2).toLowerCase();
  const v = Number(t); if (t === '' || Number.isNaN(v)) throw new Error(`not a number: ${t}`);
  const b = Buffer.alloc(4); b.writeFloatLE(v); return b.toString('hex');
}

const refText = r => r.id ? N.tokens.name(r.id) : quote(r.text);
const slotText = s => s === undefined || /^0*$/.test(s) ? '' : ' ~' + s;

function toText(script) {
  const out = [];
  place(script);
  if (script.lead) out.push(`lead ${script.lead}`);
  for (const fn of script.functions) {
    out.push(`func ${refText(fn.name)}`);
    const labels = new Map();
    for (const i of fn.ins) if (i.label) labels.set(i, 'L' + (i.pos - fn.start).toString(16));
    const lab = c => labels.get(c.to);
    for (const ins of fn.ins) {
      if (labels.has(ins)) out.push(labels.get(ins) + ':');
      const kinds = BY_NAME.get(ins.op.toLowerCase()).args;
      let line = '  ' + ins.op, tail = '';
      kinds.forEach((k, i) => {
        const a = ins.args[i];
        switch (k) {
          case 'u8': case 'u16': case 'i32': case 'argc': line += ' ' + a; break;
          case 'func': line += ' ' + N.funcs.name(a); break;
          case 'meth': line += ' ' + N.meths.name(a); break;
          case 'f32': line += ' ' + floatText(a); break;
          case 'vec': line += ' ' + a.map(floatText).join(' '); break;
          case 'str': case 'istr': case 'tree': line += ' ' + quote(a.text); tail = slotText(a.slot); break;
          case 'anim': line += ' ' + quote(a.tree) + ' ' + quote(a.text); tail = slotText(a.slot); break;
          case 'field': line += ' ' + refText(a); tail = a.slot === undefined ? '' : ' ~' + a.slot; break;
          case 'local': line += ' ' + refText(a.fn.name); break;
          case 'far': line += ' ' + refText(a.file) + '::' + refText(a.func); tail = slotText(a.slot); break;
          case 'jf': case 'jb': case 'ja': case 'sw': line += ' ' + lab(a); break;
          case 'table':
            for (const c of a) line += '\n    ' + (c.kind === 'default' ? `default ${lab(c)}${c.mark === '\x01' ? '' : ' ' + quote(c.mark)}`
              : c.kind === 'str' ? `case ${quote(c.text)} ${lab(c)}${slotText(c.slot)}` : `case ${rawToCase(c.raw)} ${lab(c)}`);
            break;
        }
      });
      out.push(line + tail);
    }
    out.push('');
  }
  if (script.trail && script.trail.length) out.push('trail ' + Buffer.from(script.trail).toString('hex'));
  return out.join('\n');
}

const TOKEN = /\s*(;.*$|~[0-9a-fA-F]+|"(?:[^"\\]|\\.)*"|::|[^\s"~;:]+:(?!:)|(?:(?!::)[^\s"~;])+)/y;
function split(line) {
  const t = []; TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < line.length) {
    if (!line.slice(TOKEN.lastIndex).trim()) break;
    const m = TOKEN.exec(line); if (!m) throw new Error('cannot read this line');
    if (m[1][0] !== ';') t.push(m[1]);
  }
  return t;
}
const parseRef = t => {
  if (t === undefined) throw new Error('name missing');
  if (t[0] === '"') return { text: unquote(t) };
  const id = N.tokens.id(t); if (!id) throw new Error(`"${t}" is not in the id table; put it in quotes`);
  return { id };
};

// known: functions of an existing script that local calls may reach as well
function fromText(text, start = 1, known = []) {
  const script = { lead: 0, functions: [], trail: Buffer.alloc(0) };
  let fn = null, labels, waiting, pending, table = null, no = start - 1;
  const fail = m => { throw new Error(`line ${no}: ${m}`); };
  const locals = [];
  const close = () => {
    if (!fn) return;
    if (pending.length) fail(`label ${pending[0]} at the end of a function has no instruction after it`);
    for (const [a, name, l] of waiting) { if (!labels.has(name)) throw new Error(`line ${l}: label ${name} not found`); a.to = labels.get(name); a.to.label = true; }
  };
  for (const raw of text.split(/\r?\n/)) {
    no++;
    try {
      const t = split(raw); if (!t.length) continue;
      const head = t[0];
      const slot = () => t.length && t[t.length - 1][0] === '~' ? t.pop().slice(1).toLowerCase() : undefined;
      if (head === 'func') { close(); table = null; fn = { name: parseRef(t[1]), ins: [] }; script.functions.push(fn); labels = new Map(); waiting = []; pending = []; continue; }
      if (head === 'lead') { script.lead = +t[1]; continue; }
      if (head === 'trail') { close(); fn = null; script.trail = Buffer.from(t[1], 'hex'); continue; }
      if (!fn) throw new Error('instruction outside a function');
      if (/^[^"]+:$/.test(head) && t.length === 1) { table = null; const l = head.slice(0, -1); if (labels.has(l) || pending.includes(l)) throw new Error(`label ${l} twice`); pending.push(l); continue; }
      if (table && (head === 'case' || head === 'default')) {
        const s = slot(); let c;
        if (head === 'default') c = { kind: 'default', mark: t[2] ? unquote(t[2]) : '\x01', to: null };
        else if (t[1][0] === '"') c = { kind: 'str', text: unquote(t[1]), slot: s, to: null };
        else { if (!/^-?\d+$/.test(t[1])) throw new Error('case needs a number or text'); c = { kind: 'int', raw: caseToRaw(+t[1]), to: null }; }
        waiting.push([c, head === 'default' ? t[1] : t[2], no]); table.push(c); continue;
      }
      table = null;
      const op = BY_NAME.get(head.toLowerCase()); if (!op) throw new Error(`unknown instruction ${head}`);
      const ins = { op: op.name, args: [] }; let i = 1;
      const s = slot();
      const num = (lo, hi) => { const v = t[i++]; if (!/^-?\d+$/.test(v ?? '') || +v < lo || +v > hi) throw new Error(`number between ${lo} and ${hi} expected, got ${v}`); return +v; };
      const str = () => { const v = t[i++]; if (!v || v[0] !== '"') throw new Error('quoted text expected'); return unquote(v); };
      const sized = (n) => { if (s !== undefined && s.length !== n * 2) throw new Error(`~ needs ${n * 2} hex digits here`); return s; };
      for (const k of op.args) {
        switch (k) {
          case 'u8': case 'argc': ins.args.push(num(0, 255)); break;
          case 'u16': ins.args.push(num(0, 65535)); break;
          case 'i32': ins.args.push(num(-2147483648, 2147483647)); break;
          case 'func': case 'meth': { const v = N[k + 's'].id(t[i]); if (v === undefined) throw new Error(`unknown builtin ${t[i]}`); i++; ins.args.push(v); break; }
          case 'f32': ins.args.push(floatBits(t[i++] ?? '')); break;
          case 'vec': ins.args.push([0, 1, 2].map(() => floatBits(t[i++] ?? ''))); break;
          case 'str': case 'istr': ins.args.push({ text: str(), slot: sized(2) }); break;
          case 'tree': ins.args.push({ text: str(), slot: sized(1) }); break;
          case 'anim': { const tree = str(); ins.args.push({ tree, text: str(), slot: sized(8) }); break; }
          case 'field': { const r = parseRef(t[i++]); if (s !== undefined) r.slot = sized(2); else if (!r.id) r.slot = 'ffff'; ins.args.push(r); break; }
          case 'local': { const r = parseRef(t[i++]); const a = { fn: null }; ins.args.push(a); locals.push([a, r, no]); break; }
          case 'far': { const file = parseRef(t[i++]); if (t[i++] !== '::') throw new Error('expected file::function'); ins.args.push({ file, func: parseRef(t[i++]), slot: sized(3) }); break; }
          case 'jf': case 'jb': case 'ja': case 'sw': { const a = { to: null }; if (!t[i]) throw new Error('label missing'); waiting.push([a, t[i++], no]); ins.args.push(a); break; }
          case 'table': table = []; ins.args.push(table); break;
        }
      }
      if (i !== t.length) throw new Error(`too much on this line: ${t.slice(i).join(' ')}`);
      for (const l of pending) labels.set(l, ins);
      pending = []; fn.ins.push(ins);
    } catch (e) { if (/^line \d+:/.test(e.message)) throw e; fail(e.message); }
  }
  close();
  const key = r => r.id ? '#' + r.id : r.text, byName = new Map();
  for (const f of script.functions) { const k = key(f.name); if (byName.has(k)) throw new Error(`function ${refText(f.name)} twice`); byName.set(k, f); }
  for (const f of known) if (!byName.has(key(f.name))) byName.set(key(f.name), f);
  for (const [a, r, l] of locals) { a.fn = byName.get(key(r)); if (!a.fn) throw new Error(`line ${l}: no function ${refText(r)} in this script`); }
  return script;
}
module.exports = { toText, fromText, quote, unquote, floatText, floatBits, refText, parseRef };
