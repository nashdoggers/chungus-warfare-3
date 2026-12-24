'use strict';
// Reads OpenAssetTools' public IW5 structure descriptions (C header + zone code text) and lays them out with
// 8-byte pointers. Those files are GPL-3.0 and are NOT in this repo: docs/FASTFILE-X64.md says how to fetch them.
const fs = require('fs');
const path = require('path');

const x64 = require('./x64');

const PTR = 8;
const PRIMS = { char: 1, bool: 1, short: 2, int: 4, long: 4, float: 4, double: 8, int8_t: 1, uint8_t: 1, int16_t: 2, uint16_t: 2,
  int32_t: 4, uint32_t: 4, int64_t: 8, uint64_t: 8, void: 1 };

function tokenize(text) {
  const out = [];
  const re = /\s+|\/\/[^\n]*|\/\*[\s\S]*?\*\/|(0x[0-9A-Fa-f]+|\d+)[uUlL]*|([A-Za-z_]\w*)|(::|\|\||&&|==|!=|<=|>=|<<|>>|\.\.\.|.)/gy;
  for (let m; (m = re.exec(text));) {
    if (m[1] !== undefined) out.push({ n: Number(m[1]) });
    else if (m[2] !== undefined) out.push({ id: m[2] });
    else if (m[3] !== undefined) out.push({ p: m[3] });
  }
  return out;
}

/** Keep what a parser with only __zonecodegenerator defined would see. */
function preprocess(text) {
  const out = [], stack = [];
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*#\s*(\w+)\s*(\w*)/.exec(line);
    if (m) {
      if (m[1] === 'ifdef') stack.push(m[2] === '__zonecodegenerator');
      else if (m[1] === 'ifndef') stack.push(m[2] !== '__zonecodegenerator');
      else if (m[1] === 'else') stack.push(!stack.pop());
      else if (m[1] === 'endif') stack.pop();
      continue;
    }
    if (stack.every(Boolean)) out.push(line);
  }
  return out.join('\n');
}

const up = (n, a) => Math.ceil(n / a) * a;

/** Expression parser shared by the header (constants) and the zone code (counts, conditions). */
class Expr {
  constructor(toks, pos = 0) { this.t = toks; this.i = pos; }
  is(p) { const k = this.t[this.i]; return !!k && k.p === p; }
  eat(p) { if (this.is(p)) { this.i++; return true; } return false; }
  need(p) { if (!this.eat(p)) throw new Error(`expected ${p} near token ${this.i}: ${JSON.stringify(this.t.slice(this.i, this.i + 5))}`); }
  parse(level = 0) {
    const LEVELS = [['||'], ['&&'], ['|'], ['&'], ['==', '!='], ['<', '>', '<=', '>='], ['<<', '>>'], ['+', '-'], ['*', '/', '%']];
    if (level === LEVELS.length) return this.atom();
    let l = this.parse(level + 1);
    for (let op; (op = LEVELS[level].find((o) => this.is(o)));) { this.i++; l = { op, l, r: this.parse(level + 1) }; }
    return l;
  }
  path() {
    const p = [];
    do {
      const k = this.t[this.i++];
      if (!k || !k.id) throw new Error('expected a name');
      const s = { name: k.id, idx: [] };
      while (this.eat('[')) { s.idx.push(this.parse()); this.need(']'); }
      p.push(s);
    } while (this.eat('::'));
    return p;
  }
  atom() {
    if (this.eat('(')) { const e = this.parse(); this.need(')'); return e; }
    if (this.eat('-')) return { op: '-', l: { n: 0 }, r: this.atom() };
    const k = this.t[this.i];
    if (k && k.n !== undefined) { this.i++; return { n: k.n }; }
    return { path: this.path() };
  }
}

const OPS = { '||': (a, b) => (a || b ? 1 : 0), '&&': (a, b) => (a && b ? 1 : 0), '|': (a, b) => a | b, '&': (a, b) => a & b,
  '==': (a, b) => +(a === b), '!=': (a, b) => +(a !== b), '<': (a, b) => +(a < b), '>': (a, b) => +(a > b), '<=': (a, b) => +(a <= b),
  '>=': (a, b) => +(a >= b), '<<': (a, b) => a << b, '>>': (a, b) => a >> b, '+': (a, b) => a + b, '-': (a, b) => a - b,
  '*': (a, b) => a * b, '/': (a, b) => Math.trunc(a / b), '%': (a, b) => a % b };

function evaluate(e, lookup) {
  if (e.n !== undefined) return e.n;
  if (e.path) return lookup(e.path);
  return OPS[e.op](evaluate(e.l, lookup), evaluate(e.r, lookup));
}

class Schema {
  constructor(dir) {
    this.types = new Map();
    this.consts = new Map();
    this.assets = new Map();
    this.dropped = new Set(x64.skip);
    for (const [k, v] of Object.entries(PRIMS)) this.types.set(k, { k: 'prim', name: k, size: v, align: v, signed: !/^u|bool|void/.test(k), float: /float|double/.test(k) });
    this.parseHeader(tokenize(preprocess(fs.readFileSync(path.join(dir, 'IW5_Assets.h'), 'latin1'))));
    this.applyX64();
    for (const t of this.types.values()) if (t.k === 'struct' && t.members) this.layout(t);
    const main = fs.readFileSync(path.join(dir, 'IW5_Commands.txt'), 'latin1');
    for (const m of main.matchAll(/^asset (\w+) (\w+);/gm)) { const t = this.types.get(m[1]); t.asset = m[2]; this.assets.set(m[2], t); }
    for (const m of main.matchAll(/^#include "XAssets\/(\w+\.txt)"/gm)) this.parseCommands(tokenize(fs.readFileSync(path.join(dir, m[1]), 'latin1')));
    this.dropped.clear();
    this.parseCommands(tokenize(x64.commands));
    for (const t of this.types.values()) if (t.k === 'struct' && t.union && t.order) {
      const all = t.order; // members without a condition act as the final "else"
      t.order = [...all.filter((m) => m.props.condition), ...all.filter((m) => !m.props.condition)];
    }
  }

  applyX64() {
    const at = (t, name) => {
      const i = t.members.findIndex((m) => m.name === name);
      if (i < 0) throw new Error(`x64.js: no ${t.name}.${name}`);
      return i;
    };
    this.parseHeader(tokenize(x64.define));
    for (const d of x64.drop) { const [n, m] = d.split('.'), t = this.types.get(n); this.dropped.add(d); t.members.splice(at(t, m), 1); }
    for (const [n, m, before] of x64.move) { const t = this.types.get(n), [x] = t.members.splice(at(t, m), 1); t.members.splice(at(t, before), 0, x); }
    for (const [n, k] of x64.grow) this.types.get(n).members.push({ name: '', type: { k: 'arr', n: k, of: this.types.get('char') }, forced: 0, props: {}, sub: [] });
    for (const [n, k] of Object.entries(x64.pack)) this.types.get(n).pack = k;
  }

  parseHeader(toks) {
    const x = new Expr(toks);
    const constLookup = (p) => { if (!this.consts.has(p[0].name)) throw new Error('unknown constant ' + p[0].name); return this.consts.get(p[0].name); };
    const align = () => {
      let a = 0;
      while (x.t[x.i] && /^(type|tdef|gcc)_align(32|64)?$/.test(x.t[x.i].id || '')) {
        x.i++; x.need('('); a = Math.max(a, evaluate(x.parse(), constLookup)); x.need(')');
      }
      return a;
    };
    const struct = (union, inline) => {
      const a = align();
      let name = null;
      if (x.t[x.i].id) name = x.t[x.i++].id;
      let t = name && this.types.get(name);
      if (!t) { t = { k: 'struct', name, union, members: null, forced: 0 }; if (name) this.types.set(name, t); }
      if (x.is('{')) {
        x.i++; t.union = union; t.forced = a; t.members = [];
        while (!x.eat('}')) member(t);
      } else if (!inline && !x.is(';')) throw new Error('odd struct ' + name);
      return t;
    };
    const baseType = () => {
      let unsigned = false, signed = false, t = null;
      for (;;) {
        const k = x.t[x.i];
        if (!k || !k.id) break;
        if (k.id === 'const' || k.id === 'volatile') { x.i++; continue; }
        if (k.id === 'unsigned') { unsigned = true; x.i++; continue; }
        if (k.id === 'signed') { signed = true; x.i++; continue; }
        if (t) break;
        if (k.id === 'struct' || k.id === 'union') { x.i++; t = struct(k.id === 'union', true); continue; }
        if (k.id === 'enum') { x.i++; continue; }
        if (unsigned && !PRIMS[k.id]) break;
        t = this.types.get(k.id);
        if (!t) throw new Error('unknown type ' + k.id);
        x.i++;
      }
      if (!t) t = this.types.get('int');
      return unsigned ? { ...t, signed: false } : t;
    };
    const dims = (t) => {
      const d = [];
      while (x.eat('[')) { d.push(evaluate(x.parse(), constLookup)); x.need(']'); }
      return d.reverse().reduce((of, n) => ({ k: 'arr', n, of }), t);
    };
    const declarator = (base) => {
      let t = base;
      while (x.eat('*')) { t = { k: 'ptr', to: t }; if (x.t[x.i].id === 'const') x.i++; }
      if (x.is('(')) { // pointer to array
        x.i++; x.need('*'); const name = x.t[x.i++].id; x.need(')');
        return { name, type: { k: 'ptr', to: dims(t) } };
      }
      const name = x.t[x.i] && x.t[x.i].id ? x.t[x.i++].id : '';
      t = dims(t);
      let bits;
      if (x.eat(':')) bits = evaluate(x.parse(), constLookup);
      return { name, type: t, bits };
    };
    const member = (owner) => {
      const a = align(), base = baseType();
      do { const d = declarator(base); owner.members.push({ ...d, forced: a, owner, props: {}, sub: [] }); } while (x.eat(','));
      x.need(';');
    };
    while (x.i < toks.length) {
      const k = x.t[x.i++];
      if (k.p === ';') continue;
      if (k.id === 'typedef') {
        const a = align(), d = declarator(baseType());
        this.types.set(d.name, a ? { k: 'alias', of: d.type, align: a } : d.type);
        x.need(';');
      } else if (k.id === 'struct' || k.id === 'union') { struct(k.id === 'union', false); x.need(';'); }
      else if (k.id === 'enum') {
        const name = x.t[x.i++].id;
        if (x.eat(':')) baseType();
        this.types.set(name, { ...this.types.get('int'), name });
        x.need('{');
        let v = 0;
        while (!x.eat('}')) {
          const n = x.t[x.i++].id;
          if (x.eat('=')) v = evaluate(x.parse(), constLookup);
          this.consts.set(n, v++);
          x.eat(',');
        }
        x.need(';');
      } else throw new Error('unexpected token ' + JSON.stringify(k));
    }
  }

  sizeOf(t) {
    switch (t.k) {
      case 'prim': return t.size;
      case 'ptr': return PTR;
      case 'arr': return t.n * this.sizeOf(t.of);
      case 'alias': return this.sizeOf(t.of);
      default: return this.layout(t).size;
    }
  }

  alignOf(t) {
    switch (t.k) {
      case 'prim': return t.align;
      case 'ptr': return PTR;
      case 'arr': return this.alignOf(t.of);
      case 'alias': return Math.max(t.align, this.alignOf(t.of));
      default: return this.layout(t).align;
    }
  }

  /** Alignment when data is placed in a block. The 64-bit build kept the 32-bit values: pointers count as 4. */
  placeAlign(t) {
    switch (t.k) {
      case 'prim': return t.align;
      case 'ptr': return 4;
      case 'arr': return this.placeAlign(t.of);
      case 'alias': return Math.max(t.align, this.placeAlign(t.of));
      default: return Math.max(t.forced, ...t.members.map((m) => Math.max(m.forced, this.placeAlign(m.type))));
    }
  }

  layout(t) {
    if (t.size !== undefined) return t;
    if (!t.members) throw new Error('incomplete type ' + t.name);
    let o = 0, max = 1, unit = null;
    for (const m of t.members) {
      const s = this.sizeOf(m.type), a = Math.min(Math.max(this.alignOf(m.type), m.forced), t.pack || 128);
      max = Math.max(max, a);
      if (m.bits !== undefined && !t.union) { // MSVC packing: share a unit while the type size matches and it fits
        if (!unit || unit.s !== s || unit.used + m.bits > s * 8) { o = up(o, a); unit = { s, at: o, used: 0 }; o += s; }
        m.offset = unit.at; m.shift = unit.used; unit.used += m.bits;
        continue;
      }
      unit = null;
      if (t.union) { m.offset = 0; o = Math.max(o, s); } else { m.offset = o = up(o, a); o += s; }
    }
    t.align = Math.max(max, t.forced);
    t.size = up(o, t.align);
    t.order = [...t.members];
    return t;
  }

  /** Follow a::b::c from a struct type. Unnamed members are searched through. */
  find(t, name) {
    for (const m of t.members) if (m.name === name) return [m];
    for (const m of t.members) if (!m.name && m.type.k === 'struct') { const r = this.find(m.type, name); if (r) return [m, ...r]; }
    return null;
  }

  parseCommands(toks) {
    const x = new Expr(toks);
    let use = null;
    const target = (p) => {
      let t = use, k = 0;
      const first = use && this.find(use, p[0].name);
      if (!first) { t = this.types.get(p[0].name); k = 1; }
      if (!t || t.k !== 'struct') throw new Error('unknown target ' + p[0].name);
      if (k === p.length) return { type: t, ctx: t };
      const ctx = t;
      let m = null;
      for (; k < p.length; k++) {
        const chain = this.find(t, p[k].name);
        if (!chain) throw new Error(`no member ${p[k].name} in ${t.name}`);
        m = chain[chain.length - 1]; t = m.type;
        while (t.k === 'arr') t = t.of;
      }
      return { type: ctx, ctx: k > 1 && !first ? ctx : (first ? use : ctx), member: m, idx: p[p.length - 1].idx.map((e) => e.n) };
    };
    const put = (tg, key, val) => {
      if (tg.idx.length) tg.member.sub.push({ idx: tg.idx, key, val }); else tg.member.props[key] = val;
    };
    while (x.i < toks.length) {
      const k = x.t[x.i++];
      if (k.p === ';') continue;
      if (k.id === 'use') { use = this.types.get(x.t[x.i++].id); x.need(';'); if (!use) throw new Error('unknown use'); continue; }
      if (k.id === 'reorder') {
        let t = use;
        if (!x.is(':')) t = this.types.get(x.t[x.i++].id);
        x.need(':');
        const rest = x.eat('...') || (x.is('.') && ((x.i += 3), true)), names = [];
        while (!x.eat(';')) names.push(x.t[x.i++].id);
        const old = [...t.order];
        const take = (n) => old.splice(old.findIndex((m) => m.name === n), 1)[0];
        const moved = (rest ? names.slice(1) : names).map(take);
        const head = rest ? old.splice(0, old.findIndex((m) => m.name === names[0]) + 1) : [];
        t.order = [...head, ...moved, ...old];
        if (t.order.some((m) => !m) || t.order.length !== t.members.length) throw new Error('bad reorder in ' + t.name);
        continue;
      }
      if (k.id !== 'set') throw new Error('unknown command ' + JSON.stringify(k));
      const what = x.t[x.i++].id;
      if (what === 'action') { while (!x.eat(';')) x.i++; continue; }
      const start = x.i, p = x.path();
      if (what === 'block' && x.is(';')) { use.block = this.consts.get(p[0].name); x.i++; continue; }
      let tg;
      if (this.dropped.has((p.length > 1 ? p : [{ name: use.name }, ...p]).map((q) => q.name).join('.'))) { while (!x.eat(';')) x.i++; continue; }
      try { tg = target(p); } catch (e) { throw new Error(`${e.message} (token ${start}, set ${what})`); }
      if (what === 'allocalign') { if (tg.member) tg.member.props.allocalign = x.parse(); else tg.type.allocalign = x.parse(); }
      else if (what === 'string' || what === 'scriptstring' || what === 'reusable') put(tg, what, true);
      else if (what === 'assetref') x.i++;
      else if (what === 'block') put(tg, 'block', this.consts.get(x.t[x.i++].id));
      else if (what === 'condition' && ['never', 'always'].includes(x.t[x.i].id)) put(tg, 'condition', { n: x.t[x.i++].id === 'never' ? 0 : 1, never: x.t[x.i - 1].id === 'never' });
      else if (['count', 'arraysize', 'condition'].includes(what)) put(tg, what, { e: x.parse(), ctx: tg.ctx });
      else throw new Error('unknown set ' + what);
      x.need(';');
    }
  }
}

module.exports = { Schema, evaluate, PTR };
