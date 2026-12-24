'use strict';
// The stand-in for the game that the tests in content/tests use. It plays our scripts together with the game's own co-op and revive scripts in a small stand-in for the game:
// two players on a flat street, 50 ms steps. The scripts are the real ones (read from a test copy), the commands of the
// engine are simple copies written here. It proves the logic, not the engine.
//   node content/test.js [game folder] [--log]      runs all of content/tests
const fs = require('fs'), path = require('path');
const B = require('./build.js'), C = require('./commands.js'), S = require('../tools/gsc/script.js'), N = require('../tools/gsc/names.js');
const { parse } = require('../tools/gsc/parse.js'), { print } = require('../tools/gsc/print.js'), { decompile } = require('../tools/gsc/decompile.js');
const args = process.argv.slice(2), LOG = args.includes('--log');
const game = args.find(a => !a.startsWith('--')) || JSON.parse(fs.readFileSync(path.join(__dirname, '../local/game.json'), 'utf8')).copies.A;

// ---- a small interpreter for mission scripts ------------------------------------------------------
// It is as strict as the game: what the real instructions refuse is a script error here too, and afterwards it goes on the way the game does.
// The rules were read from the interpreter of the exe (docs/SCRIPTS.md, "What the game refuses"); what the commands and the engine's own fields take is in
// content/commands.json (made by content/commands.js).
// Whole numbers and numbers with a fraction are different types in the game, and ++ or % only take whole ones. In lists, fields and variables both are plain
// numbers for the tests; next to them is kept which of them are of the second type. While the interpreter works with such a number it is a Flt.
class Flt { constructor(v) { this.v = v; } }
class IStr { constructor(s) { this.s = s; } } // &"NAME": text the game translates
const plain = v => (v instanceof Flt ? v.v : v instanceof IStr ? v.s : v);
class Store extends Map {
  set(k, v) { if (v instanceof Flt || v instanceof IStr) { (this.marks ??= new Map()).set(k, v.constructor); v = plain(v); } else if (this.marks) this.marks.delete(k); return super.set(k, v); }
  delete(k) { if (this.marks) this.marks.delete(k); return super.delete(k); }
  take(k) { const v = super.get(k), M = this.marks && this.marks.get(k); return M ? new M(v) : typeof v === 'number' && !Number.isInteger(v) ? new Flt(v) : v; } // as the scripts see it
}
class Obj { constructor(kind) { this.kind = kind; this.f = new Store(); } }
class Arr { constructor() { this.m = new Store(); } push(v) { let i = 0; while (this.m.has(i)) i++; this.m.set(i, v); return this; } }
class Vec { constructor(x, y, z) { this.v = [x, y, z]; } }
const V = (x, y, z) => new Vec(x, y, z), list = a => a.reduce((r, v, i) => (r.m.set(i, v), r), new Arr());
const copy = v => { if (!(v instanceof Arr)) return v; const c = new Arr(); for (const k of v.m.keys()) c.m.set(k, copy(v.m.take(k))); return c; };
const label = r => String(r.id ? N.tokens.name(r.id) : r.text).toLowerCase();
const f32 = bits => { const b = Buffer.from(bits, 'hex'); return Math.round(b.readFloatLE(0) * 1e6) / 1e6; };
const text = w => { const v = plain(w); return v instanceof Vec ? `(${v.v.join(', ')})` : typeof v === 'number' ? String(Math.round(v * 1e4) / 1e4) : String(v); };
// One letter for the type of a value, the same as in content/commands.json. NOTHING: no thing the engine knows, only a holder of fields.
const NOTHING = new Set(['struct', 'level', 'anim', 'hud']), TYPES = { u: 'undefined', i: 'a whole number', f: 'a number with a fraction', s: 'text', l: 'translated text', v: 'a vector', e: 'a thing', g: 'a removed thing', o: 'an object', t: 'a list', p: 'a function', b: 'a command', a: 'an animation' };
const type = v => (v === undefined ? 'u' : v instanceof Flt ? 'f' : typeof v === 'number' ? (Number.isInteger(v) ? 'i' : 'f') : typeof v === 'string' ? 's' : v instanceof IStr ? 'l' : v instanceof Vec ? 'v' : v instanceof Arr ? 't'
  : v instanceof Obj ? (v.kind === 'animation' ? 'a' : v.gone ? 'g' : NOTHING.has(v.kind) ? 'o' : 'e') : v.builtin ? 'b' : v.body ? 'p' : '?');
const is = (v, letters) => letters.includes(type(v)), say = v => (is(v, 'ifslv') ? `${TYPES[type(v)]}: ${text(v)}` : TYPES[type(v)] || 'something unknown');
const RULES = C.table(), FIELDS = C.fields(), AI = new Set(['ai', 'actor']);
const fieldsOf = o => (o.kind === 'hud' ? [FIELDS.hud] : NOTHING.has(o.kind) || o.kind === 'animation' ? [] : o.kind === 'player' ? [FIELDS.thing, FIELDS.player, FIELDS.sentient] : AI.has(o.kind) ? [FIELDS.thing, FIELDS.ai, FIELDS.sentient] : [FIELDS.thing]);
const rule = (o, name) => { for (const t of fieldsOf(o)) if (Object.hasOwn(t, name)) return t[name]; };
const fits = (v, letters) => !letters || letters.includes({ g: 'o', t: 'o' }[type(v)] || type(v)) || type(v) === '?';

const ignored = new Set(); // commands met that the stand-in does not have
const reached = new Set(); // functions that ran, "file::name"
class World {
  constructor(files) {
    this.files = files; this.trees = new Map(); this.time = 0; this.threads = new Set(); this.queue = []; this.atEnd = [];
    this.log = []; this.errors = []; this.level = new Obj('level'); this.anim = new Obj('anim'); this.game = new Arr(); this.dvars = new Map();
    this.alive = new Set();
  }
  tree(file) {
    if (!this.trees.has(file)) { const t = this.files(file); if (!t) throw new Error('no script ' + file); this.trees.set(file, new Map(t.functions.map(f => [label(f.name), { ...f, file }]))); }
    return this.trees.get(file);
  }
  fn(file, name) { const f = this.tree(file).get(name); if (!f) throw new Error(`no ${file}::${name}`); return f; }
  error(at, m) { this.errors.push(`${(this.time / 1000).toFixed(2)} s, ${at.fn.file}::${label(at.fn.name)}: ${m}`); if (this.errors.length > 5000) throw new Error('script errors without end: ' + this.errors.at(-1)); return undefined; }
  start(file, name, self, params = []) { this.thread(this.fn(file, name), self, params); this.settle(); }
  ask(file, name, self, ...params) { return plain(this.thread(this.fn(file, name), self, params).result); } // what a function without waits gives back
  frame(fn, self, params) {
    const fr = { fn, self, vars: new Store(), ends: [] }; reached.add(fn.file + '::' + label(fn.name));
    fn.params.forEach((p, i) => fr.vars.set(p.name ?? p.n, copy(params[i])));
    if (params.length > fn.params.length) this.error(fr, `called with ${params.length} arguments, it has ${fn.params.length}`);
    fr.gen = this.run(fn.body, fr); return fr;
  }
  thread(fn, self, params) { const t = { frames: [this.frame(fn, self, params)], wait: null }; this.threads.add(t); this.step(t); return t; }
  step(t, value) { // runs until the thread waits or ends
    t.wait = null;
    while (t.frames.length) {
      const fr = t.frames.at(-1); let r;
      if (++this.steps > 3e6) throw new Error(`endless loop in ${fr.fn.file}::${label(fr.fn.name)}`);
      t.running = true; r = fr.gen.next(value); t.running = false; value = undefined;
      if (t.dead) return;
      if (t.cut !== undefined) { t.frames.length = t.cut; t.cut = undefined; continue; } // it ended one of its own callers
      if (r.done) { value = t.result = r.value && r.value.ret; t.frames.pop(); continue; }
      const y = r.value;
      if (y.call) { t.frames.push(this.frame(y.call, y.self, y.params)); continue; }
      t.wait = y;
      if (y.until !== undefined) { const n = Math.floor(y.until * 20 + 0.5); y.until = this.time + (y.until > 0 ? Math.max(1, n) : 0) * 50; if (y.until === this.time) this.queue.push([t, undefined, y]); } // "wait 0" goes on in the same step
      if (y.frameend) this.atEnd.push([t, y]);
      return;
    }
    this.threads.delete(t);
  }
  notify(obj, name, params) {
    for (const t of [...this.threads]) {
      const k = t.frames.findIndex(f => f.ends.some(e => e[0] === obj && e[1] === name));
      if (k >= 0) { // ends that function and everything it called; its caller goes on
        if (t.running) t.cut = k; else { t.frames.length = k; t.wait = { queued: true }; this.queue.push([t, undefined, t.wait]); }
      } else if (t.wait && t.wait.on === obj && t.wait.name === name) { const w = t.wait; t.wait = { queued: true }; this.queue.push([t, params, t.wait, w]); }
    }
  }
  settle() {
    for (;;) {
      const q = this.queue.shift();
      if (q) { const [t, params, w, was] = q; if (t.wait === w) this.step(t, was ? params : undefined); continue; }
      const e = this.atEnd.shift(); if (!e) return;
      if (e[0].wait === e[1]) this.step(e[0]);
    }
  }
  tick(seconds = 0.05, each) {
    for (let n = Math.round(seconds * 20); n > 0; n--) {
      this.time += 50; this.steps = 0; if (this.move) this.move();
      for (const t of [...this.threads]) if (t.wait && t.wait.until !== undefined && t.wait.until <= this.time) this.step(t);
      this.settle(); if (each) each();
    }
  }
  steps = 0;

  *run(body, fr) { for (const s of body) { const r = yield* this.stmt(s, fr); if (r) return r; } }
  *stmt(s, fr) {
    switch (s.t) {
      case 'expr': yield* this.ev(s.e, fr); return;
      case 'assign': yield* this.set(s.l, copy(yield* this.ev(s.r, fr)), fr); return;
      case 'inc': { const v = yield* this.ev(s.l, fr); if (!is(v, 'i')) return this.error(fr, `${s.op} on ${say(v)}`); yield* this.set(s.l, v + (s.op === '++' ? 1 : -1), fr); return; }
      case 'if': return yield* this.run(this.no(yield* this.ev(s.c, fr), fr) ? s.n || [] : s.y, fr);
      case 'while': while (!this.no(yield* this.ev(s.c, fr), fr)) { if (++this.steps > 3e6) throw new Error('endless loop in ' + label(fr.fn.name)); const r = yield* this.run(s.body, fr); if (r) { if (r.brk) break; if (!r.cont) return r; } } return;
      case 'dowhile': do { if (++this.steps > 3e6) throw new Error('endless loop in ' + label(fr.fn.name)); const r = yield* this.run(s.body, fr); if (r) { if (r.brk) break; if (!r.cont) return r; } } while (this.yes(yield* this.ev(s.c, fr), fr)); return;
      case 'for':
        if (s.init) yield* this.stmt(s.init, fr);
        while (!s.c || !this.no(yield* this.ev(s.c, fr), fr)) { if (++this.steps > 3e6) throw new Error('endless loop in ' + label(fr.fn.name)); const r = yield* this.run(s.body, fr); if (r) { if (r.brk) break; if (!r.cont) return r; } if (s.step) yield* this.stmt(s.step, fr); }
        return;
      case 'foreach': {
        const a = yield* this.ev(s.arr, fr); if (!(a instanceof Arr)) return this.error(fr, `foreach over ${say(a)}`);
        for (const [k, v] of [...a.m.keys()].map(k => [k, a.m.take(k)])) { if (s.useKey) yield* this.set(s.key, k, fr); yield* this.set(s.val, v, fr); const r = yield* this.run(s.body, fr); if (r) { if (r.brk) break; if (!r.cont) return r; } }
        return;
      }
      case 'switch': {
        const v = yield* this.ev(s.e, fr); if (!is(v, 'is')) this.error(fr, `switch on ${say(v)}`);
        const hit = s.cases.findIndex(c => c.labels.some(l => l.kind !== 'default' && (l.v ?? l.s) === v)), from = hit >= 0 ? hit : s.cases.findIndex(c => c.labels.some(l => l.kind === 'default'));
        if (from >= 0) for (const c of s.cases.slice(from)) { const r = yield* this.run(c.body, fr); if (r) { if (r.brk) return; return r; } }
        return;
      }
      case 'break': return { brk: 1 };
      case 'continue': return { cont: 1 };
      case 'return': return { ret: s.e ? yield* this.ev(s.e, fr) : undefined };
      case 'wait': { const v = yield* this.ev(s.e, fr); if (!is(v, 'if') || plain(v) < 0) return this.error(fr, `wait with ${say(v)}`); yield { until: plain(v) }; return; } // after the error it does not wait at all
      case 'waittillframeend': yield { frameend: true }; return;
      case 'notify': { const o = yield* this.ev(s.obj, fr), n = yield* this.ev(s.ev, fr), a = []; for (const x of s.args) a.push(yield* this.ev(x, fr)); if (this.event('notify', o, n, fr)) this.notify(o, n, a); return; }
      case 'endon': { const o = yield* this.ev(s.obj, fr), n = yield* this.ev(s.ev, fr); if (this.event('endon', o, n, fr)) fr.ends.push([o, n]); return; }
      case 'waittillmatch': { const o = yield* this.ev(s.obj, fr), n = yield* this.ev(s.ev, fr), m = yield* this.ev(s.args[0], fr); if (!this.event('waittillmatch', o, n, fr)) return; for (;;) { const got = yield { on: o, name: n }; if (got && got[0] === m) return; } }
      case 'waittill': {
        const o = yield* this.ev(s.obj, fr), n = yield* this.ev(s.ev, fr); if (!this.event('waittill', o, n, fr)) return; // after the error it goes on at once
        const got = yield { on: o, name: n }; for (let i = 0; i < s.vars.length; i++) yield* this.set(s.vars[i], got && got[i], fr); return;
      }
      case 'dev': return;
      default: throw new Error('statement ' + s.t);
    }
  }
  event(what, o, n, fr) { if (o instanceof Obj && is(n, 's')) return true; this.error(fr, `${what} ${text(n)} on ${say(o)}`); return false; } // a removed thing is allowed
  // Conditions take numbers only. After the error the game does not jump: it goes into the "if", stays in the loop and looks at the second half of && and ||.
  bool(v, fr) { return is(v, 'if') ? +(plain(v) !== 0) : this.error(fr, `a condition that is ${say(v)}`); }
  no(v, fr) { return this.bool(v, fr) === 0; }
  yes(v, fr) { return this.bool(v, fr) === 1; }
  *place(e, fr) { // a list that can be written to: what was undefined becomes one
    if (e.k === 'local') { const k = e.name ?? e.n; return this.listIn(fr.vars, k, k, fr); }
    if (e.k === 'id' && e.name === 'game') return this.game;
    if (e.k === 'field') { const o = yield* this.ev(e.obj, fr), k = label(e.name); if (!(o instanceof Obj) || o.gone) return this.error(fr, `.${k}[ ] of ${say(o)}`); return this.listIn(o.f, k, '.' + k, fr); }
    if (e.k !== 'index') return this.error(fr, 'a list that cannot be written to');
    const a = yield* this.place(e.obj, fr), k = yield* this.ev(e.key, fr); if (!a) return undefined; if (!is(k, 'is')) return this.error(fr, `[ ] with ${say(k)}`); return this.listIn(a.m, k, `[ ${text(k)} ]`, fr);
  }
  listIn(m, k, what, fr) { const v = m.take(k); if (v === undefined) m.set(k, new Arr()); else if (!(v instanceof Arr)) return this.error(fr, `${what}[ ] is written, but it is ${say(v)}`); return m.get(k); }
  *set(l, v, fr) {
    if (l.k === 'local') { fr.vars.set(l.name ?? l.n, v); return; }
    if (l.k === 'field') {
      const o = yield* this.ev(l.obj, fr), k = label(l.name); if (!(o instanceof Obj) || o.gone) return this.error(fr, `set .${k} of ${say(o)}`);
      const r = rule(o, k); if (r) { if (!fits(v, r[0])) return this.error(fr, `.${k} of ${o.kind} set to ${say(v)}`); if (r[1] === 's' && is(v, 'ifv')) v = text(v); else if (r[1] === 'f' && is(v, 'i')) v = new Flt(v); }
      if (v === undefined) o.f.delete(k); else o.f.set(k, v); return;
    }
    const a = yield* this.place(l.obj, fr), k = yield* this.ev(l.key, fr); if (!a) return; if (!is(k, 'is')) return this.error(fr, `[ ] with ${say(k)}`); if (v === undefined) a.m.delete(k); else a.m.set(k, v);
  }
  *ev(e, fr) {
    switch (e.k) {
      case 'int': return e.v; case 'float': return new Flt(f32(e.bits)); case 'str': return e.s; case 'istr': return new IStr(e.s); case 'undef': return undefined;
      case 'vec': return new Vec(...e.bits.map(f32));
      case 'vector': { const p = [yield* this.ev(e.x, fr), yield* this.ev(e.y, fr), yield* this.ev(e.z, fr)], odd = p.find(v => !is(v, 'if')); return p.every(v => is(v, 'if')) ? new Vec(...p.map(plain)) : this.error(fr, `a vector with ${say(odd)}`); }
      case 'array': { const a = new Arr(); for (const x of e.list || []) a.push(copy(yield* this.ev(x, fr))); return a; }
      case 'local': return fr.vars.take(e.name ?? e.n);
      case 'id': return e.name === 'self' ? fr.self : e.name === 'level' ? this.level : e.name === 'anim' ? this.anim : e.name === 'game' ? this.game : undefined;
      case 'size': { const o = yield* this.ev(e.obj, fr); return o instanceof Arr ? o.m.size : typeof o === 'string' ? o.length : o instanceof Obj ? 1 : this.error(fr, `.size of ${say(o)}`); }
      case 'field': {
        const o = yield* this.ev(e.obj, fr), k = label(e.name); if (!(o instanceof Obj)) return this.error(fr, `.${k} of ${say(o)}`); if (o.gone) return undefined; // of a removed thing: undefined, no error
        const v = o.f.take(k), r = rule(o, k); if (!r) return v; if (v !== undefined) return r[1] === 'f' && is(v, 'i') ? new Flt(v) : v;
        return r[1] === 'i' ? 0 : r[1] === 'f' ? new Flt(0) : r[1] === 'v' ? V(0, 0, 0) : k === 'code_classname' ? o.f.get('classname') ?? o.kind : k === 'type' ? 'human' : undefined; // the engine always has a value for its numbers
      }
      case 'index': {
        const o = yield* this.ev(e.obj, fr), k = yield* this.ev(e.key, fr);
        if (o instanceof Arr) return is(k, 'is') ? o.m.take(k) : this.error(fr, `[ ] with ${say(k)}`);
        if ((o instanceof Vec || typeof o === 'string') && is(k, 'i') && k >= 0 && k < (o.v || o).length) return o.v ? new Flt(o.v[k]) : o[k];
        return this.error(fr, `[ ${text(k)} ] of ${say(o)}`);
      }
      case 'not': { const b = this.bool(yield* this.ev(e.e, fr), fr); return b === undefined ? undefined : 1 - b; }
      case 'compl': { const v = yield* this.ev(e.e, fr); return is(v, 'i') ? ~v : this.error(fr, `~ on ${say(v)}`); }
      case 'and': return this.no(yield* this.ev(e.l, fr), fr) ? 0 : this.bool(yield* this.ev(e.r, fr), fr);
      case 'or': return this.yes(yield* this.ev(e.l, fr), fr) ? 1 : this.bool(yield* this.ev(e.r, fr), fr);
      case 'tern': return yield* this.ev(this.no(yield* this.ev(e.c, fr), fr) ? e.n : e.y, fr);
      case 'bin': return this.bin(e.op, yield* this.ev(e.l, fr), yield* this.ev(e.r, fr), fr);
      case 'fn': return e.fn.local ? this.fn(fr.fn.file, label(e.fn.local)) : e.fn.file ? this.fn(label(e.fn.file), label(e.fn.name)) : { builtin: e.fn.func ? N.funcs.name(e.fn.func) : N.meths.name(e.fn.meth), method: !e.fn.func };
      case 'call': return yield* this.call(e, fr);
      case 'anim': { this.anims ??= new Map(); if (!this.anims.has(e.name)) this.anims.set(e.name, new Obj('animation')); return this.anims.get(e.name); }
      default: return undefined;
    }
  }
  bin(op, a, b, fr) {
    const bad = () => this.error(fr, `${say(a)} ${op} ${say(b)}`), whole = is(a, 'i') && is(b, 'i'), numbers = is(a, 'if') && is(b, 'if'), x = plain(a), y = plain(b), number = v => (whole ? v : new Flt(v));
    if (op === '==' || op === '!=') { // both of one type; a number next to a vector counts as a vector of three times that number
      let same; if (numbers) same = whole ? x === y : Math.abs(x - y) < 1e-6;
      else if (is(a, 'ifv') && is(b, 'ifv')) { const p = x instanceof Vec ? x.v : [x, x, x], q = y instanceof Vec ? y.v : [y, y, y]; same = p.every((n, i) => n === q[i]); }
      else if (is(a, 't') || is(b, 't') || type(a) !== type(b) && !(is(a, 'ego') && is(b, 'ego'))) return bad(); else same = x === y;
      return same === (op === '==') ? 1 : 0;
    }
    if (op === '+' && (is(a, 's') && is(b, 'sifv') || is(b, 's') && is(a, 'ifv'))) return text(a) + text(b);
    if ('+-*/'.includes(op) && is(a, 'ifv') && is(b, 'ifv') && !numbers) {
      if (op === '+' && !(is(a, 'v') && is(b, 'v'))) return bad(); const p = x instanceof Vec ? x.v : [x, x, x], q = y instanceof Vec ? y.v : [y, y, y]; if (op === '/' && q.includes(0)) return bad();
      return new Vec(...p.map((n, i) => (op === '+' ? n + q[i] : op === '-' ? n - q[i] : op === '*' ? n * q[i] : n / q[i])));
    }
    if (!numbers) return bad();
    switch (op) {
      case '+': return number(x + y); case '-': return number(x - y); case '*': return number(x * y); case '<': return +(x < y); case '>': return +(x > y); case '<=': return +(x <= y); case '>=': return +(x >= y);
      case '/': return y === 0 ? bad() : new Flt(x / y); // two whole numbers give one with a fraction too
    }
    if (!whole) return bad(); // the rest takes whole numbers only
    switch (op) { case '%': return y === 0 ? bad() : x % y; case '&': return x & y; case '|': return x | y; case '^': return x ^ y; case '<<': return x << y; case '>>': return x >> y; default: throw new Error('operator ' + op); }
  }
  *call(e, fr) {
    let fn, name, method;
    if (e.fn.func !== undefined || e.fn.meth !== undefined) {
      name = e.fn.func !== undefined ? N.funcs.name(e.fn.func) : N.meths.name(e.fn.meth); method = e.fn.meth !== undefined;
      if (name === 'isdefined') { const v = yield* this.ev(e.args[0], fr); return v === undefined || v instanceof Obj && v.gone ? 0 : 1; } // what is wrong inside its brackets is an error as anywhere else
    }
    const self = e.obj ? yield* this.ev(e.obj, fr) : fr.self, params = []; for (const a of e.args) params.push(yield* this.ev(a, fr));
    if (e.fn.ptr) { fn = yield* this.ev(e.fn.ptr, fr); if (!is(fn, 'pb')) return this.error(fr, `call of ${say(fn)}`); if (fn.builtin) { name = fn.builtin; method = fn.method; fn = null; } const ours = name && N.funcs.id(name) === undefined && N.meths.id(name) === undefined; if (!ours && !fn === (e.mode !== 'call')) return this.error(fr, fn ? '"call" is for commands of the game' : `the command ${name} needs "call"`); }
    else if (e.fn.local) fn = this.fn(fr.fn.file, label(e.fn.local)); else if (e.fn.file) fn = this.fn(label(e.fn.file), label(e.fn.name));
    if (e.obj && !(self instanceof Obj)) return this.error(fr, `${name || label(fn.name)} on ${say(self)}`);
    if (!fn) return this.command(name, method, self, params, fr);
    if (e.mode === 'thread' || e.mode === 'childthread') { this.thread(fn, self, params); return undefined; }
    return yield { call: fn, self, params };
  }
  // A command of the engine: refuses what the real one refuses, and gives back the types the real one gives.
  command(name, method, self, params, fr) {
    const r = RULES[(method ? '.' : '') + name], b = this.engine[name];
    if (r) {
      const [least, takes, on] = r, who = self instanceof Obj ? (self.gone ? '' : self.kind === 'hud' ? 'h' : self.kind === 'player' ? 'p' : NOTHING.has(self.kind) ? '' : 'e') : '';
      if (on && !(who && on.includes(who))) return this.error(fr, `${name} on ${self instanceof Obj && !self.gone ? self.kind : say(self)}`);
      if (!C.takes(r, params.length)) return this.error(fr, `${name} with ${params.length} arguments, it needs ${r[4] ? r[4].join(' or ') : least}`);
      for (let i = 0; i < params.length; i++) if (!fits(params[i], takes[i])) return this.error(fr, `${name}: argument ${i + 1} is ${say(params[i])}`);
    }
    if (!b) ignored.add(name); else this.asker = fr.fn.file;
    const v = b ? b.call(this, self, ...params.map(plain)) : undefined, gives = r ? r[3] : '';
    if (v === undefined) return gives === 'i' ? 0 : gives === 'f' ? new Flt(0) : undefined;
    return typeof v === 'number' && gives.includes('f') && !gives.includes('i') ? new Flt(v) : v;
  }
}

// ---- the stand-in for the engine ------------------------------------------------------------------
const d = (a, b) => Math.hypot(...a.v.map((x, i) => x - b.v[i])), rad = Math.PI / 180;
// Settings as scripts in co-op find them with src/scripts.c: what a script of this mission wrote can be read back, but some names stay empty on purpose; for
// one that is not there or empty on purpose the game gives the call's own default. What a test puts into w.dvars is there for scripts, too.
const UNSEEN = /^#define UNSEEN "([^"]+)"/m.exec(fs.readFileSync(path.join(__dirname, '../src/scripts.c'), 'utf8'))[1].split(',');
const unseen = n => UNSEEN.some(p => (p.endsWith('*') ? n.startsWith(p.slice(0, -1)) : n === p));
function playedGame({ god = 0, bodies = 0, script = 'sp_ny_manhattan', mission, start = 'manhattan skip briefing', template = 'ny_manhattan', prepare } = {}) {
  const w = new World(file => source(file)), L = w.level.f, facts = []; w.facts = facts;
  w.floor = () => 0; w.wall = () => false; w.dvars.set('coop', '1'); w.dvars.set('specialops', '0'); if (god) w.dvars.set('cw3_god', '1'); if (bodies) w.dvars.set('cw3_bodies', '1');
  const player = (n, at) => { const p = new Obj('player'); Object.assign(p, { n, weapons: new Map(), hands: '', held: 'none', angles: V(0, 90, 0), link: null, frozen: 0, armed: 1, safe: 0, visible: 1, model: '', group: '' }); for (const [k, v] of Object.entries({ origin: at, health: 100, maxhealth: 100, classname: 'player' })) p.f.set(k, v); return p; };
  const p1 = player(1, V(0, 0, 0)), p2 = player(2, V(0, 0, 0)), org = p => p.f.get('origin');
  const step = w.tick; w.tick = function (n, each) { return step.call(this, n, () => { for (const p of [p1, p2]) p.was = org(p); if (each) each(); }); };
  w.move = () => { for (const p of [p1, p2]) if (p.link) p.f.set('origin', org(p.link)); for (const o of w.spawned) if (o.link) o.f.set('origin', org(o.link)); };
  w.spawned = [];
  const setting = (n, other) => { n = n.toLowerCase(); return unseen(n) || (n === 'vision_set_current' && w.asker === 'maps/_utility') /* stays_empty in src/scripts.c */ ? text(other) : w.dvars.get(n) ?? text(other); };
  const nop = () => undefined, hud = o => { const h = new Obj('hud'); h.f.set('alpha', 1); h.f.set('color', V(1, 1, 1)); h.owner = o; return h; };
  w.engine = {
    logprint(_, t) { w.log.push(`${(w.time / 1000).toFixed(2)} ${t}`); if (LOG) console.log('    ' + w.log.at(-1)); },
    getaiarray: () => list([]), sortbydistance: (_, a, at) => list([...a.m.values()].sort((x, y) => d(x.f.get('origin'), at) - d(y.f.get('origin'), at))),
    setdvar(_, n, v) { w.dvars.set(n.toLowerCase(), text(v)); }, getdvar: (_, n, other = '') => setting(n, other), getdvarint: (_, n, other = '') => parseInt(setting(n, other)) || 0, getdvarfloat: (_, n, other = '') => parseFloat(setting(n, other)) || 0,
    setdvarifuninitialized(_, n, v) { n = n.toLowerCase(); if (!w.dvars.get(n)) w.dvars.set(n, text(v)); }, setsaveddvar: nop, issplitscreen: () => 0, isalive: (_, p) => +(p instanceof Obj && !p.dead && p.f.get('health') > 0), isplayer: (_, p) => +(p && p.kind === 'player'),
    spawnstruct: () => new Obj('struct'), gettime: () => w.time, getlevelticks: () => w.time / 50, int: (_, v) => Math.trunc(+v), abs: (_, v) => Math.abs(v), max: (_, a, b) => Math.max(a, b), min: (_, a, b) => Math.min(a, b), clamp: (_, v, a, b) => Math.min(b, Math.max(a, v)),
    randomint: () => 0, randomfloat: () => 0.5, distance: (_, a, b) => d(a, b), tolower: (_, s) => s.toLowerCase(), getsubstr: (_, s, a, b) => s.slice(a, b), issubstr: (_, s, t) => +s.includes(t), strtok: (_, s, t) => list(s.split(t)),
    vectorlerp: (_, a, b, t) => V(...a.v.map((x, i) => x + (b.v[i] - x) * t)), anglestoforward: (_, a) => V(Math.cos(a.v[1] * rad), Math.sin(a.v[1] * rad), 0), anglestoright: (_, a) => V(Math.sin(a.v[1] * rad), -Math.cos(a.v[1] * rad), 0), getarraykeys: (_, a) => list([...a.m.keys()]),
    playerphysicstrace: (_, a, b) => { if (w.wall(b)) return a; const z = w.floor(b); return b.v[2] < z ? V(b.v[0], b.v[1], z) : b; }, bullettracepassed: (_, a, b) => +!w.wall(b),
    getentarray: (_, v, k) => list(k === 'classname' && v === 'player' ? [p1, p2] : v === 'intelligence_item' ? w.intel : []), getent: (_, v) => w.ents[v], vehicle_getarray: () => new Arr(),
    precachemodel: (_, m) => { if (w.time) throw new Error('model registered too late: ' + m); facts.push('model ' + m); }, precacheitem: nop, precacheshader: nop, precachestring: nop, precacheshellshock: nop,
    spawn: (_, c, at) => { const o = new Obj(c); o.f.set('origin', at); w.spawned.push(o); return o; }, newclienthudelem: (_, o) => hud(o), newhudelem: () => hud(null), notifyoncommand: nop, weaponclass: (_, x) => (x === 'usp' ? 'pistol' : /m4|xm25/.test(x) ? 'rifle' : 'none'), weaponclipsize: () => 7, weaponmaxammo: () => 90,
    missionfailed: () => { facts.push('missionfailed'); }, reconspatialevent: nop, reconevent: nop, updategamerprofile: nop,
    // on a player or thing
    isstring: (_, v) => +(typeof v === 'string'), isarray: (_, v) => +(v instanceof Arr),
    // who sees it: one bit per player, as in the game (hide and show set and clear both)
    delete(s) { s.gone = 1; }, hide(s) { s.visible = 0; s.mask = 3; }, show(s) { s.visible = 1; s.mask = 0; }, hideonclient(s, p) { s.mask |= p.n; }, showonclient(s, p) { s.mask &= ~p.n; }, setmodel(s, m) { s.model = m; }, attach(s, m) { s.model += '+' + m; }, detachall(s) { s.model = s.model.split('+')[0]; }, updateplayermodelwithweapons: nop, linkto(s, o) { s.link = o; },
    getstance: s => s.stance || 'stand', setcontents(s, v) { const was = s.contents ?? 1; s.contents = v; return was; }, // 0: nobody bumps into him
    islinked: s => +!!s.link, unlink(s) { s.link = null; }, playerlinktoblend(s, o) { s.link = o; s.f.set('origin', org(o)); }, playerlinktodelta(s, o) { s.link = o; s.f.set('origin', org(o)); }, playerlinktoabsolute(s, o) { s.link = o; s.f.set('origin', org(o)); }, hideviewmodel(s) { s.gunhidden = 1; }, showviewmodel(s) { s.gunhidden = 0; },
    isonground: s => s.n === 2 ? 0 : +(Math.abs(org(s).v[2] - w.floor(org(s))) < 1), setorigin(s, o) { if (s.link) w.errors.push('moved while attached'); s.f.set('origin', o); s.was = null; }, setvelocity(s, v) { s.speed3 = v; }, length: (_, a) => Math.hypot(...a.v),
    // getvelocity: how far he came since the last step, 0 when a test has put him somewhere else. A test with falling has its own.
    getvelocity: s => (s.was && d(s.was, org(s)) < 150 ? V(...org(s).v.map((x, i) => (x - s.was.v[i]) * 20)) : V(0, 0, 0)), setplayerangles(s, a) { s.angles = a; }, getplayerangles: s => s.angles, geteye: s => V(org(s).v[0], org(s).v[1], org(s).v[2] + 60), gettagorigin: s => org(s),
    freezecontrols(s, v) { s.frozen = v; }, disableweapons(s) { s.armed = 0; }, enableweapons(s) { s.armed = 1; if (s.wish && s.weapons.has(s.wish)) s.held = s.wish; }, enableoffhandweapons: nop, disableoffhandweapons: nop, disableweaponswitch: nop, enableweaponswitch: nop, enableusability: nop, disableusability: nop,
    enableinvulnerability(s) { s.safe = 1; }, disableinvulnerability(s) { s.safe = 0; }, enabledeathshield(s, v) { s.shield = v; }, enablehealthshield: nop, setstance: nop, allowjump: nop, setthreatbiasgroup(s, g) { s.group = g; }, getthreatbiasgroup: s => s.group,
    getviewmodel: s => s.hands, setviewmodel(s, m) { s.hands = m; }, getweaponslistall: s => list([...s.weapons.keys()]), getweaponslistprimaries: s => list([...s.weapons.keys()].filter(x => /m4|xm25|usp/.test(x))), hasweapon: (s, x) => +s.weapons.has(x),
    giveweapon(s, x) { if (s.weapons.size === 0 && !s.hands) throw new Error('a weapon without hands stops the game'); s.weapons.set(x, 30); }, takeweapon(s, x) { s.weapons.delete(x); if (s.held === x) s.held = 'none'; }, takeallweapons(s) { s.weapons.clear(); s.held = 'none'; }, givemaxammo(s, x) { s.weapons.set(x, 300); },
    getweaponammostock: (s, x) => s.weapons.get(x) ?? 0, setweaponammostock(s, x, v) { s.weapons.set(x, v); }, getweaponammoclip: () => 7, setweaponammoclip: nop, getcurrentweapon: s => (s.armed ? s.held : 'none'),
    switchtoweapon(s, x) { if (!s.weapons.has(x)) return; s.wish = x; if (s.armed && !s.stubborn) s.held = x; }, getoffhandsecondaryclass: s => s.offhand || 'none', setoffhandsecondaryclass(s, v) { s.offhand = v; }, getlocalplayerprofiledata: () => 0, getplayersetting: () => '0', usebuttonpressed: s => s.use || 0,
    kill(s) { if (s.dead) return; s.dead = 1; s.f.set('health', 0); facts.push(`player ${s.n} dead`); w.notify(s, 'death', []); }, notifyonplayercommand: nop, shellshock: nop, stopshellshock: nop, istouching: () => 0,
    makeusable(s) { s.usable = 1; }, makeunusable(s) { s.usable = 0; }, sethintstring: nop, setshader: nop, setwaypoint: nop, setwaypointiconoffscreenonly: nop, setwaypointedgestyle_rotatingicon: nop, clearalltextafterhudelem: nop, settargetent: nop, settext: nop, settimer: nop, destroy(s) { s.gone = 1; }, fadeovertime: nop, playsound: nop, changefontscaleovertime: nop, scaleovertime: nop, moveovertime: nop,
  };
  w.intel = []; w.ents = {};
  for (let i = 0; i < 2; i++) { const t = new Obj('trigger'), o = new Obj('model'); t.f.set('target', 'intel' + i); w.ents['intel' + i] = o; w.intel.push(t); }
  const run = (file, name, self, ...a) => w.start(file, name, self, a);
  // what maps\_load does, in its order
  Object.assign(w, { p1, p2, org });
  if (template) L.set('template_script', template); L.set('script', script); L.set('players', list([p1, p2])); L.set('player', p1); L.set('player2', p2); L.set('laststand_type', 0); L.set('console', 0); L.set('start_point', start); L.set('missionfailed', 0);
  p1.f.set('unique_id', 'player0'); p2.f.set('unique_id', 'player1');
  if (prepare) prepare(w);
  if (mission) { w.engine.missionfile = () => mission(w); L.set('cw3_mission', { builtin: 'missionfile' }); } // as content/build.js puts it into the mission's own script
  run('common_scripts/utility', 'init_flags');
  for (const n of ['start_functions', 'wait_any_func_array', 'run_func_after_wait_array', 'run_call_after_wait_array', 'run_noself_call_after_wait_array', 'do_wait_endons_array', 'abort_wait_any_func_array']) L.set(n, new Arr());
  run('maps/_coop', 'main', w.level);
  if (L.get('laststand_type') > 0) run('maps/_laststand', 'main', w.level);
  for (const n of ['missionfailed', 'can_save', 'disable_autosaves']) run('common_scripts/utility', 'flag_init', w.level, n);
  run('maps/_gameskill', 'setskill', w.level); // Recruit: sets how the two may go down
  run('maps/_hud', 'init', w.level);
  // the loadout, then the start point arms player one again
  const E = w.engine; w.arm = () => { E.takeallweapons(p1); E.setviewmodel(p1, 'viewhands_delta_shg'); for (const x of ['m4_hybrid_grunt_optim', 'fraggrenade', 'ninebang_grenade', 'xm25']) E.giveweapon(p1, x); p1.weapons.set('m4_hybrid_grunt_optim', 1500); p1.weapons.set('alt_m4_hybrid_grunt_optim', 1500); p1.offhand = 'flash'; E.switchtoweapon(p1, 'alt_m4_hybrid_grunt_optim'); };
  E.setviewmodel(p1, 'viewhands_delta_shg'); E.giveweapon(p1, 'm4_hybrid_grunt_optim'); E.giveweapon(p1, 'flash_grenade');
  w.notify(w.level, 'load_finished', []); w.settle();
  w.arm(); p1.group = 'player_squad_broad';
  w.move2 = () => { if (L.get('laststand_type') > 0) for (const p of [p1, p2]) if (!p.dead) w.thread(w.fn('maps/_laststand', 'player_laststand_proc'), p, []); w.settle(); };
  w.hurt = p => { if (p.safe || p.dead) return false; w.notify(p, 'damage', [50]); if (p.shield) { p.f.set('health', 1); w.notify(p, 'deathshield', [100, undefined, undefined, undefined, 'MOD_RIFLE_BULLET']); } else E.kill(p); w.settle(); return true; };
  w.flag = n => L.get('flag').m.get(n); w.down = p => !!p.f.get('ent_flag')?.m.get('laststand_downed');
  return w;
}

// ---- scenes with animated models ----------------------------------------------------------------------
// For missions whose scenes play animations, and for own turns (maps/_cw3_turn). Call stage(w) in "prepare" or "mission" of
// playedGame. Then w.models holds every model that was made, w.act() puts a scene into the mission's lists, and models with an
// animation move: what is tied to them goes along, their marks (notetracks) arrive, setanimtime and speeds work.
// Not in it: blending, turned places (all angles count as 0), falling.
//   w.act('player_rig', 'rappel', { seconds: 9, from: [0, 0, 0], to: [0, 0, -500], marks: [[0.5, 'ps_sound']] }, 'viewhands')
const sees = (p, thing) => !thing.gone && !(thing.mask & p.n);
function stage(w) {
  const E = w.engine, org = o => o.f.get('origin'), plus = (a, b, k = 1) => V(...a.v.map((x, i) => x + b.v[i] * k)), ents = E.getentarray, del = E.delete;
  const way = (m, t) => V(...m.from.map((x, i) => x + (m.to[i] - x) * t)), base = s => (s.link ? org(s.link) : s.play.at), tag = s => (s.play ? plus(base(s), way(s.play.move, s.play.t)) : org(s));
  w.models = []; w.tag = tag; w.sounds = []; for (const n of ['scr_notetrack', 'scr_face', 'scr_look', 'scr_animsound', 'scr_sound', 'scr_radio', 'scr_text', 'scr_anim']) if (!w.level.f.has(n)) w.level.f.set(n, new Arr()); // as maps\_anim::init does
  w.act = (who, scene, { seconds, from = [0, 0, 0], to = from, marks = [], repeats }, model) => {
    const m = Object.assign(new Obj('animation'), { name: who + '/' + scene, seconds, from, to, marks }), L = w.level.f;
    for (const [list, v] of [['scr_model', model], ['scr_animtree', model && 'tree']]) { if (!L.has(list)) L.set(list, new Arr()); if (v) L.get(list).m.set(who, v); }
    if (!L.has('scr_anim')) L.set('scr_anim', new Arr()); if (!(L.get('scr_anim').m.get(who) instanceof Arr)) L.get('scr_anim').m.set(who, new Arr());
    L.get('scr_anim').m.get(who).m.set(scene, repeats ? list([m]) : m); return m;
  };
  w.move = () => {
    const heard = [];
    for (const s of w.models) if (s.play && !s.gone) {
      const p = s.play, was = p.t; p.t = Math.min(1, p.t + 0.05 * p.speed / p.move.seconds);
      for (const [t, name] of p.move.marks) if (t > was && t <= p.t) heard.push([s, p.note, name]);
      if (p.t === 1 && was < 1) heard.push([s, p.note, 'end']);
    }
    for (const p of [w.p1, w.p2]) if (p && p.link) p.f.set('origin', tag(p.link));
    for (const o of w.spawned) if (o.link && !o.link.gone) o.f.set('origin', org(o.link));
    for (const [s, note, name] of heard) if (note) w.notify(s, note, [name]);
  };
  const tie = how => (s, o, t, ...more) => { s.link = o; s.how = how; s.arc = how === 'delta' ? more.slice(1) : null; s.f.set('origin', tag(o)); };
  Object.assign(E, {
    spawn(_, c, at) { const o = new Obj(c); o.f.set('origin', at); o.f.set('angles', V(0, 0, 0)); o.f.set('classname', c); o.mask = 0; w.spawned.push(o); if (c === 'script_model') w.models.push(o); return o; },
    setmodel(s, m) { s.model = m; if (s.kind === 'script_model') s.f.set('model', m); },
    getentarray: (_, v, k) => (k === 'classname' && v === 'script_model' ? list(w.models.filter(m => !m.gone)) : ents(_, v, k)),
    delete(s) { del(s); for (const p of [w.p1, w.p2]) if (p.link === s) p.link = null; w.notify(s, 'death', []); },
    getanimlength: (_, m) => m.seconds, getstartorigin: (_, at, a, m) => plus(at, V(...m.from)), getstartangles: (_, at, a) => a,
    setanimknob(s, m) { s.play = { move: m, at: plus(org(s), V(...m.from), -1), t: 0, speed: 0 }; }, stopanimscripted(s) { if (s.play) s.play.speed = 0; },
    animscripted(s, note, at, a, m) { s.play = { move: m, at, t: 0, speed: 1, note }; },
    setflaggedanim(s, note, m, weight, blend, speed = 1) { if (!s.play || s.play.move !== m) s.play = { move: m, at: s.play ? s.play.at : org(s), t: 0 }; s.play.note = note; s.play.speed = speed; },
    setanimtime(s, m, t) { if (s.play && s.play.move === m) s.play.t = t; }, getanimtime: (s, m) => (s.play && s.play.move === m ? s.play.t : 0),
    gettagorigin: s => tag(s), gettagangles: s => s.f.get('angles') || V(0, 0, 0), useanimtree() { }, dontcastshadows() { },
    playerlinktoblend: tie('blend'), playerlinktodelta: tie('delta'), playerlinktoabsolute: tie('absolute'),
    soundexists: () => 1, playsound(s, n) { w.sounds.push(n); }, getnormalizedmovement: s => list([s.push || 0, 0]), isthrowinggrenade: s => s.throws || 0,
    getstance: s => s.stance || 'stand', setstance(s, v) { s.stance = v; }, allowcrouch(s, v) { s.crouch = v; }, allowprone(s, v) { s.prone = v; }, settext(s, t) { s.text = t; },
  });
  return w;
}

// ---- the scripts: ours as compiled, the game's from its files --------------------------------------
// More level files to look for the game's scripts in, common.ff first; a test fills this in.
const zones = [];
const built = B.compileOurs(), trees = new Map(), number = p => { const id = N.tokens.id(p); return id ? String(id) : p; };
function source(file) {
  if (!trees.has(file)) {
    const name = number(file), patch = built.patches.find(p => p.script === name);
    const raw = built.out.has(file) ? S.unpack(built.out.get(file)) : patch ? S.unpack(B.patched(game, patch)) : ['common.ff', ...zones].map(z => (B.zoneScripts(game, z) || new Map()).get(name)).find(x => x);
    trees.set(file, raw ? parse(print(decompile(S.open(raw)))) : null);
  }
  return trees.get(file);
}

// ---- what has to hold -------------------------------------------------------------------------------
let bad = 0, good = 0;
const check = (what, ok, more = '') => { if (ok) good++; else bad++; console.log(`  ${ok ? 'ok ' : 'BAD'} ${what}${ok || more === '' ? '' : ': ' + more}`); };
const scene = (name, fn) => { console.log(name); try { fn(); } catch (e) { bad++; console.log('  BAD stopped: ' + (LOG ? e.stack.split('\n').slice(0, 4).join('\n') : e.message)); } };
// An error of the game's own script that happens in the game as well: revived without any gun (we take them away for a ride) it asks for the first of none. Nothing follows from it.
const THEIRS = /maps\/_laststand::remove_pistol_if_extra: switchtoweapon: argument 1 is undefined/;
const clean = w => { const e = w.errors.filter(l => !THEIRS.test(l)); check('no script error', !e.length, e.slice(0, LOG ? 1000 : 5).join('\n      ')); };
const beside = w => { const n = d(w.org(w.p1), w.org(w.p2)); return n > 30 && n < 130 && w.org(w.p2).v[2] === w.floor(w.org(w.p2)); };

const done = () => { // the last line of every test
  if (process.env.REACHED) fs.appendFileSync(process.env.REACHED, [...reached].filter(n => n.startsWith('maps/_cw3')).join('\n') + '\n');
  if (LOG) console.log('commands the stand-in ignores: ' + [...ignored].sort().join(' '));
  console.log(`${good} checks passed, ${bad} failed (script version ${built.version})`);
  process.exitCode = bad ? 1 : 0;
};
// Falling as in the game: 800 units per second faster every second, and setorigin leaves the speed as it is. places: [from x, to x, from y,
// to y, height], below them is bottom. Give what it returns to tick(). keys: what a player's keys do, [x, y] in units per second.
function falling(w, places, bottom) {
  const E = w.engine, org = w.org; w.floor = p => Math.max(bottom, ...places.filter(a => p.v[0] >= a[0] && p.v[0] <= a[1] && p.v[1] >= a[2] && p.v[1] <= a[3] && a[4] <= p.v[2] + 18).map(a => a[4]));
  E.playerphysicstrace = (_, a, b) => { if (w.wall(b)) return a; const z = w.floor(V(b.v[0], b.v[1], a.v[2] - 18)); return b.v[2] < z ? V(b.v[0], b.v[1], z) : b; };
  E.setvelocity = (s, v) => { s.vel = [...v.v]; }; E.getvelocity = s => V(...(s.vel || [0, 0, 0])); w.keys = new Map(); w.puts = 0; const put = E.setorigin; E.setorigin = (s, o) => { if (s === w.p2) w.puts++; put(s, V(o.v[0], o.v[1], o.v[2] + 1)); };
  return () => { for (const p of [w.p1, w.p2]) {
    if (p.link) { p.vel = [0, 0, 0]; continue; } const [x, y, z] = org(p).v, v = p.vel ||= [0, 0, 0], floor = w.floor(org(p)), ground = z - floor < 0.3 && v[2] <= 0, k = p.frozen ? [0, 0] : w.keys.get(p) || [0, 0];
    if (ground) { v[0] = k[0] + (v[0] - k[0]) * 0.7; v[1] = k[1] + (v[1] - k[1]) * 0.7; v[2] = 0; if (Math.abs(v[0]) + Math.abs(v[1]) < 2) v[0] = v[1] = 0; } else { if (p.frozen) continue; v[2] -= 40; } // frozen in the air he hangs there, as in the game
    const nx = x + v[0] / 20, ny = y + v[1] / 20, below = w.floor(V(nx, ny, z)); p.f.set('origin', V(nx, ny, ground && below > z - 18 ? below : Math.max(below, z + v[2] / 20)));
  } };
}

module.exports = { B, S, N, parse, print, decompile, game, LOG, World, Obj, Arr, Vec, V, list, copy, label, text, ignored, reached, Flt, IStr, Store, type, plain, d, rad, zones, built, trees, number, source, playedGame, check, scene, clean, beside, done, stage, sees, falling };
