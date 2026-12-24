'use strict';
// Syntax tree -> instruction list, laid out the way the original compiler does it, so that an unchanged function
// comes back with the same bytes.
const { caseToRaw } = require('./codec.js');
const N = require('./names.js');

// ---- local variables -------------------------------------------------------------------------------------------
// The game keeps a thread's locals on a stack and addresses them by distance from the newest one. Every block has an
// ordered list; the front part is shared with the block around it. Before a loop, the shared ones that do not exist
// yet are created; when a branch ends, everything beyond the shared part is removed again.
class Scope {
  constructor() { this.vars = []; this.made = 0; this.shared = 0; this.end = null; this.brk = null; this.cont = null; this.brkFrom = null; this.contFrom = null; }
  find(name, from = 0) { for (let i = from; i < this.vars.length; i++) if (this.vars[i].name === name) return i; return -1; }
  fork() { const s = new Scope(); s.vars = this.vars.map(v => ({ ...v })); s.made = this.made; return s; }
  // variables that every branch has become ours too
  adopt(kids) {
    if (!kids.length) return;
    for (const v of kids[0].vars) if (this.find(v.name) < 0 && kids.every(k => k.find(v.name) >= 0)) this.vars.push({ ...v });
  }
  // give the children our order at the front of their list
  align(kids) {
    for (const k of kids) {
      k.shared = this.vars.length;
      this.vars.forEach((v, j) => { const p = k.find(v.name, j); if (p < 0) k.vars.splice(j, 0, { ...v }); else if (p > j) k.vars.splice(j, 0, k.vars.splice(p, 1)[0]); });
    }
  }
  // about to generate code for a child: it starts with what exists here now
  enter(k) {
    k.end = null; k.brk ??= this.brk; k.cont ??= this.cont; k.brkFrom ??= this.brkFrom; k.contFrom ??= this.contFrom;
    for (let i = 0; i < k.shared || i < this.made; i++) {
      const v = this.vars[i], p = k.find(v.name);
      if (p < 0) { k.shared++; k.vars.splice(i, 0, { ...v }); }
      else { if (p !== i) k.vars.splice(i, 0, k.vars.splice(p, 1)[0]); k.vars[i].live = v.live; if (k.shared <= i) k.shared++; }
    }
    k.made = this.made;
  }
  catchUp(k) { this.made = k.made; for (let i = 0; i < this.made; i++) this.vars[i].live = true; }
  join(kids) {
    if (!kids.length) return;
    this.made = Math.min(...kids.map(k => k.shared));
    for (let i = 0; i < this.made; i++) if (!this.vars[i].live && kids.every(k => k.vars[i].live)) this.vars[i].live = true;
  }
}

const nameOf = v => v.name ?? 'var_' + v.n;
const RANK = { continue: 1, break: 2, return: 3 };
const isTrue = c => !c || (c.k === 'int' && c.v !== 0);

class FunctionCompiler {
  constructor(fn, ctx) { this.fn = fn; this.ctx = ctx; this.ins = []; this.pending = []; this.scopes = new Map(); this.slots = new Map(); this.taken = new Set(); this.named = new Set(); this.numbers(fn); this.breaks = []; this.conts = []; this.fix = []; }
  fail(m) { throw new Error(`${this.ctx.show(this.fn.name)}: ${m}`); }
  numbers(x) {
    if (!x || typeof x !== 'object') return;
    if (x.k === 'local') { const m = /^var_(\d+)$/.exec(nameOf(x)); if (m) this.named.add(+m[1]); return; }
    for (const v of Object.values(x)) if (Array.isArray(v)) v.forEach(y => this.numbers(y)); else this.numbers(v);
  }
  // ---- output
  op(name, ...args) { const x = { op: name, args }; for (const l of this.pending) l.ins = x; this.pending = []; this.ins.push(x); return x; }
  label() { return { ins: null }; }
  here(l) { this.pending.push(l); return l; }
  jump(name, l) { const a = { to: null }; this.fix.push([a, l]); this.op(name, a); }

  // ---- first walk: who owns which variable
  register(v, s) {
    const name = nameOf(v); if (s.find(name) >= 0) return;
    // decompiled names carry the game's own number (var_7 is 7); everything else takes the lowest free one
    let id = this.slots.get(name);
    if (id === undefined) {
      const m = /^var_(\d+)$/.exec(name);
      if (m && !this.taken.has(+m[1])) id = +m[1]; else for (id = 0; this.taken.has(id) || this.named.has(id); id++);
      if (id > 255) this.fail('more than 256 local variables');
      this.slots.set(name, id); this.taken.add(id);
    }
    s.vars.push({ name, id, live: false });
  }
  target(e, s) { if (e.k === 'local') this.register(e, s); else if (e.k === 'index') this.target(e.obj, s); }
  scope(node, s) { const k = s.fork(); this.scopes.set(node, k); return k; }
  planList(list, s) { for (const x of list) this.plan(x, s); }
  planLoop(st, s, inner) {
    const [b, c] = [this.breaks, this.conts]; this.breaks = []; this.conts = [];
    inner(); [this.breaks, this.conts] = [b, c];
  }
  plan(x, s) {
    switch (x.t) {
      case 'assign': case 'inc': this.target(x.l, s); break;
      case 'waittill': for (const v of x.vars) this.register(v, s); break;
      case 'if': {
        if (!x.n) { const k = this.scope(x.y, s); this.planList(x.y, k); s.align([k]); break; }
        const kids = []; let end = 'return';
        for (const part of [x.y, x.n]) {
          const k = this.scope(part, s); this.planList(part, k);
          if ((RANK[k.end] || 0) <= (RANK[end] || 0)) { end = k.end; if (!end) kids.push(k); }
        }
        if (!s.end) s.end = end;
        s.adopt(kids); s.align(kids); break;
      }
      case 'while': case 'dowhile': this.planLoop(x, s, () => {
        const k = this.scope(x.body, s); this.planList(x.body, k); if (!k.end) this.conts.push(k);
        for (const c of this.conts) s.adopt([c]);
        if (isTrue(x.c)) s.adopt(this.breaks);
        s.align([k]);
      }); break;
      case 'for': {
        const k = new Scope(), it = new Scope();
        if (x.init) this.plan(x.init, s);
        this.planLoop(x, s, () => {
          Object.assign(k, s.fork()); Object.assign(it, s.fork()); this.scopes.set(x.body, k); this.scopes.set(x, it);
          this.planList(x.body, k); if (!k.end) this.conts.push(k);
          for (const c of this.conts) s.adopt([c]);
          if (x.step) this.plan(x.step, it);
          s.adopt([it]); s.align([it]);
          if (isTrue(x.c)) s.adopt(this.breaks);
          s.align([k]);
        }); break;
      }
      case 'foreach': {
        this.register(x.tmp, s);
        this.planLoop(x, s, () => {
          const k = this.scope(x.body, s), it = this.scope(x, s);
          this.target(x.val, k); this.planList(x.body, k); if (!k.end) this.conts.push(k);
          for (const c of this.conts) s.adopt([c]);
          this.register(x.key, it);
          s.adopt([it]); s.align([it]); s.align([k]);
        }); break;
      }
      case 'switch': {
        const old = this.breaks; this.breaks = []; const kids = []; let end = 'return', dflt = null;
        for (const c of x.cases) {
          const k = this.scope(c, s); this.planList(c.body, k);
          if (c.labels.some(l => l.kind === 'default')) dflt = k;
          if (k.end === 'break') { k.end = null; end = null; kids.push(k); } else if (k.end && RANK[k.end] <= (RANK[end] || 0)) end = k.end;
        }
        if (dflt) {
          if (!dflt.end) { this.breaks.push(dflt); kids.push(dflt); if (!s.end) s.end = end; }
          s.adopt(this.breaks); s.align(kids);
        }
        this.breaks = old; break;
      }
      case 'dev': this.planList(x.body, s); break; // developer-only: its variables count, its code is left out
      case 'break': if (!s.end) { this.breaks.push(s); s.end = 'break'; } break;
      case 'continue': if (!s.end) { this.conts.push(s); s.end = 'continue'; } break;
      case 'return': if (!s.end) s.end = 'return'; break;
    }
  }

  // ---- second walk: code
  where(v, s) { const i = s.find(nameOf(v)); if (i < 0 || !s.vars[i].live) this.fail(`${nameOf(v)} is used before it has a value`); return s.made - 1 - i; }
  live(v, s) { const i = s.find(nameOf(v)); if (i < 0) this.fail(`unknown variable ${nameOf(v)}`); return s.vars[i].live; }
  birth(v, s) { // makes room for v (and for older ones that must sit below it); returns its number
    const i = s.find(nameOf(v));
    for (let j = 0; j < i; j++) if (!s.vars[j].live) { s.vars[j].live = true; this.op('CreateLocalVariable', s.vars[j].id); }
    s.vars[i].live = true; s.made = i + 1; return s.vars[i].id;
  }
  createShared(s) { for (let i = s.made; i < s.shared; i++) { this.op('CreateLocalVariable', s.vars[i].id); s.vars[i].live = true; } s.made = Math.max(s.made, s.shared); }
  drop(s) { if (!s.end && s.made > s.shared) this.op('RemoveLocalVariables', s.made - s.shared); }

  test(c, s, no) { if (c.k === 'not') { this.expr(c.e, s); this.jump('JumpOnTrue', no); } else { this.expr(c, s); this.jump('JumpOnFalse', no); } }

  list(list, s, last) { list.forEach((x, i) => this.stmt(x, s, last && i === list.length - 1)); }

  inLoop(k, brk, cont, body) {
    const old = [this.breaks, this.conts]; this.breaks = []; this.conts = []; k.brk = brk; k.cont = cont; k.brkFrom = k.contFrom = k;
    body(); [this.breaks, this.conts] = old;
  }

  stmt(x, s, last) {
    switch (x.t) {
      case 'expr': this.expr(x.e, s); this.op('DecTop'); break;
      case 'assign': this.assign(x, s); break;
      case 'inc': this.ref(x.l, s, false); this.op(x.op === '++' ? 'Inc' : 'Dec'); this.op('SetVariableField'); break;
      case 'wait': this.expr(x.e, s); this.op('Wait'); break;
      case 'waittillframeend': this.op('WaittillFrameEnd'); break;
      case 'endon': this.expr(x.ev, s); this.expr(x.obj, s); this.op('Endon'); break;
      case 'notify': this.op('VoidCodepos'); this.args(x.args, s); this.expr(x.ev, s); this.expr(x.obj, s); this.op('Notify'); break;
      case 'waittill':
        this.expr(x.ev, s); this.expr(x.obj, s); this.op('Waittill');
        for (const v of x.vars) {
          const i = s.find(nameOf(v));
          if (!s.vars[i].live) { this.op('CreateLocalVariable', s.vars[i].id); s.vars[i].live = true; s.made++; }
          this.op('SafeSetWaittillVariableFieldCached', s.made - 1 - i);
        }
        this.op('ClearParams'); break;
      case 'waittillmatch': this.args(x.args, s); this.expr(x.ev, s); this.expr(x.obj, s); this.op('WaittillMatch', x.args.length); this.op('WaittillMatch2'); this.op('ClearParams'); break;
      case 'return': if (!s.end) s.end = 'return'; if (x.e) { this.expr(x.e, s); this.op('Return'); } else this.op('End'); break;
      case 'break': if (!s.brk) this.fail('break outside a loop or switch'); if (!s.end) { this.breaks.push(s); s.shared = Math.min(s.shared, s.brkFrom.shared); this.drop(s); s.end = 'break'; } this.jump('Jump', s.brk); break;
      case 'continue': if (!s.cont) this.fail('continue outside a loop'); if (!s.end) { this.conts.push(s); s.shared = Math.min(s.shared, s.contFrom.shared); this.drop(s); s.end = 'continue'; } this.jump('Jump', s.cont); break;
      case 'if': {
        const no = this.label(), end = this.label(), kids = [];
        this.test(x.c, s, no);
        const y = this.scopes.get(x.y); s.enter(y); this.list(x.y, y, last);
        if (!x.n) { if (last) this.op('End'); else this.drop(y); this.here(no); break; }
        this.drop(y); if (!y.end) kids.push(y);
        if (last) this.op('End'); else this.jump('Jump', end);
        this.here(no);
        const n = this.scopes.get(x.n); s.enter(n); this.list(x.n, n, last);
        if (last) this.op('End'); else this.drop(n);
        if (!n.end) kids.push(n);
        this.here(end); s.join(kids); break;
      }
      case 'while': case 'dowhile': {
        const brk = this.label(), cont = this.label(), k = this.scopes.get(x.body), endless = isTrue(x.c);
        s.enter(k);
        this.inLoop(k, brk, cont, () => {
          this.createShared(k); s.catchUp(k);
          const begin = this.here(this.label());
          if (x.t === 'while' && !endless) this.test(x.c, s, brk);
          this.list(x.body, k, false); this.here(cont);
          if (x.t === 'dowhile' && !endless) this.test(x.c, s, brk);
          this.jump('JumpBack', begin); this.here(brk);
          if (endless) s.join(this.breaks);
        }); break;
      }
      case 'for': {
        const brk = this.label(), cont = this.label(), k = this.scopes.get(x.body), it = this.scopes.get(x), endless = isTrue(x.c);
        if (x.init) this.stmt(x.init, s, false);
        s.enter(k);
        this.inLoop(k, brk, cont, () => {
          this.createShared(k); s.catchUp(k); s.enter(it);
          const begin = this.here(this.label());
          if (!endless) this.test(x.c, s, brk);
          this.list(x.body, k, false); if (!k.end) this.conts.push(k);
          this.here(cont); it.join(this.conts);
          if (x.step) this.stmt(x.step, it, false);
          this.jump('JumpBack', begin); this.here(brk);
          if (endless) s.join(this.breaks);
        }); break;
      }
      case 'foreach': {
        const brk = this.label(), cont = this.label(), k = this.scopes.get(x.body), it = this.scopes.get(x);
        const call = (n, name) => this.op('CallBuiltin' + n, N.funcs.id(name));
        this.expr(x.arr, s); this.ref(x.tmp, s, true);
        this.expr(x.tmp, s); call(1, 'getfirstarraykey'); this.ref(x.key, s, true);
        s.enter(k);
        this.inLoop(k, brk, cont, () => {
          this.createShared(k); s.catchUp(k); s.enter(it);
          const begin = this.here(this.label());
          this.expr(x.key, s); call(1, 'isdefined'); this.jump('JumpOnFalse', brk);
          this.expr(x.key, k); this.op('EvalLocalArrayCached', this.where(x.tmp, k)); this.ref(x.val, k, true);
          this.list(x.body, k, false); if (!k.end) this.conts.push(k);
          this.here(cont); it.join(this.conts);
          this.expr(x.key, it); this.expr(x.tmp, it); call(2, 'getnextarraykey'); this.ref(x.key, it, true);
          this.jump('JumpBack', begin); this.here(brk);
        });
        this.clear(x.tmp, s); if (!x.useKey) this.clear(x.key, s); break;
      }
      case 'clear': this.clear(x.l, s); break;
      case 'dev': break;
      case 'switch': {
        const table = this.label(), brk = this.label(), old = this.breaks; this.breaks = [];
        this.expr(x.e, s); this.jump('Switch', table);
        const rows = []; let dflt = null;
        for (const c of x.cases) {
          const at = this.here(this.label()), k = this.scopes.get(c);
          s.enter(k); k.brk = brk; k.brkFrom = k;
          for (const l of c.labels) { if (l.kind === 'default') dflt = k; rows.push([l, at]); }
          this.list(c.body, k, false); if (c.body.length) this.drop(k);
        }
        // numbers from high to low, default last; texts keep the order they are written in
        const key = l => l.kind === 'int' ? l.v : l.kind + (l.s ?? '');
        let order = rows.filter(r => r[0].kind !== 'default').sort((a, b) => a[0].kind === 'int' && b[0].kind === 'int' ? b[0].v - a[0].v : 0).concat(rows.filter(r => r[0].kind === 'default'));
        if (x.table) order = x.table.map(l => rows.find(r => key(r[0]) === key(l)));
        if (dflt) { if (!dflt.end) this.breaks.push(dflt); s.join(this.breaks); }
        const list = order.map(([l, at]) => { const c = l.kind === 'default' ? { kind: 'default', mark: '\x01' } : l.kind === 'str' ? { kind: 'str', text: l.s } : { kind: 'int', raw: caseToRaw(l.v) }; this.fix.push([c, at]); return c; });
        this.here(table); this.op('EndSwitch', list); this.here(brk);
        this.breaks = old; break;
      }
      default: this.fail(`statement ${x.t}`);
    }
  }
  clear(v, s) { const i = this.where(v, s); if (i) this.op('ClearLocalVariableFieldCached', i); else this.op('ClearLocalVariableFieldCached0'); }

  assign(x, s) {
    if (x.r.k === 'undef' && x.l.k === 'index') { this.expr(x.l.key, s); this.ref(x.l.obj, s, false); this.op('ClearArray'); return; }
    if (x.r.k === 'undef' && x.l.k === 'field') { this.object(x.l.obj, s); this.op('ClearFieldVariable', this.field(x.l.name)); return; }
    this.expr(x.r, s); this.ref(x.l, s, true);
  }

  // where a value gets stored (set) or changed in place
  ref(l, s, set) {
    const done = () => { if (set) this.op('SetVariableField'); };
    if (l.k === 'local') {
      if (set && !this.live(l, s)) { this.op('SetNewLocalVariableFieldCached0', this.birth(l, s)); return; }
      const i = this.where(l, s), w = set ? 'SetLocalVariableFieldCached' : 'EvalLocalVariableRefCached';
      if (i) this.op(w, i); else this.op(w + '0');
    } else if (l.k === 'field') {
      const o = l.obj.k === 'id' ? { self: 'Self', level: 'Level', anim: 'Anim' }[l.obj.name] : null;
      if (o) { this.op(set ? `Set${o}FieldVariableField` : `Eval${o}FieldVariableRef`, this.field(l.name)); return; }
      this.object(l.obj, s); this.op('EvalFieldVariableRef', this.field(l.name)); done();
    } else if (l.k === 'index') {
      this.expr(l.key, s);
      if (l.obj.k === 'local') {
        if (!this.live(l.obj, s)) this.op('EvalNewLocalArrayRefCached0', this.birth(l.obj, s));
        else { const i = this.where(l.obj, s); if (i) this.op('EvalLocalArrayRefCached', i); else this.op('EvalLocalArrayRefCached0'); }
      } else { this.ref(l.obj, s, false); this.op('EvalArrayRef'); }
      done();
    } else if (l.k === 'id' && l.name === 'game' && !set) this.op('GetGameRef');
    else this.fail('this cannot be assigned to');
  }
  // something whose field is read, set or cleared
  object(o, s) {
    if (o.k === 'local') { this.op('EvalLocalVariableObjectCached', this.where(o, s)); return; }
    if (o.k === 'id') { const w = { self: 'GetSelfObject', level: 'GetLevelObject', anim: 'GetAnimObject' }[o.name]; if (!w) this.fail(`${o.name} has no fields`); this.op(w); return; }
    this.expr(o, s); this.op('CastFieldObject');
  }
  field(n) { return n.id ? { id: n.id } : { text: n.text, slot: 'ffff' }; }
  args(list, s) { for (let i = list.length - 1; i >= 0; i--) this.expr(list[i], s); }

  tree(t) { return this.ctx.tree(t, this); }

  expr(e, s) {
    switch (e.k) {
      case 'int': {
        const v = e.v, a = Math.abs(v);
        if (v === 0) this.op('GetZero'); else if (a < 256) this.op(v > 0 ? 'GetByte' : 'GetNegByte', a);
        else if (a < 65536) this.op(v > 0 ? 'GetUnsignedShort' : 'GetNegUnsignedShort', a); else this.op('GetInteger', v);
        break;
      }
      case 'float': this.op('GetFloat', e.bits); break;
      case 'vec': this.op('GetVector', e.bits); break;
      case 'str': this.op('GetString', { text: e.s }); break;
      case 'istr': this.op('GetIString', { text: e.s }); break;
      case 'undef': this.op('GetUndefined'); break;
      case 'anim': this.op('GetAnimation', { tree: this.tree(e.tree), text: e.name }); break;
      case 'tree': this.op('GetAnimTree', { text: this.tree(e.tree) }); break;
      case 'id': this.op({ self: 'GetSelf', level: 'GetLevel', anim: 'GetAnim', game: 'GetGame', thisthread: 'GetThisthread' }[e.name]); break;
      case 'local': { const i = this.where(e, s); if (i < 6) this.op('EvalLocalVariableCached' + i); else this.op('EvalLocalVariableCached', i); break; }
      case 'field': {
        const o = e.obj.k === 'id' ? { self: 'Self', level: 'Level', anim: 'Anim' }[e.obj.name] : null;
        if (o) this.op(`Eval${o}FieldVariable`, this.field(e.name)); else { this.object(e.obj, s); this.op('EvalFieldVariable', this.field(e.name)); }
        break;
      }
      case 'index': this.expr(e.key, s); if (e.obj.k === 'local') this.op('EvalLocalArrayCached', this.where(e.obj, s)); else { this.expr(e.obj, s); this.op('EvalArray'); } break;
      case 'size': this.expr(e.obj, s); this.op('Size'); break;
      case 'not': this.expr(e.e, s); this.op('BoolNot'); break;
      case 'compl': this.expr(e.e, s); this.op('BoolComplement'); break;
      case 'vector': this.expr(e.z, s); this.expr(e.y, s); this.expr(e.x, s); this.op('Vector'); break;
      case 'array': this.op('EmptyArray'); for (const v of e.list) { this.expr(v, s); this.op('AddArray'); } break;
      case 'and': case 'or': { const l = this.label(); this.expr(e.l, s); this.jump(e.k === 'and' ? 'JumpOnFalseExpr' : 'JumpOnTrueExpr', l); this.expr(e.r, s); this.op('CastBool'); this.here(l); break; }
      case 'tern': { const no = this.label(), end = this.label(); this.test(e.c, s, no); this.expr(e.y, s); this.jump('Jump', end); this.here(no); this.expr(e.n, s); this.here(end); break; }
      case 'bin': this.expr(e.l, s); this.expr(e.r, s); this.op(OPNAME[e.op]); break;
      case 'fn': {
        const f = e.fn;
        if (f.local) this.op('GetLocalFunction', { fn: this.ctx.local(f.local, this) }); else if (f.file) this.op('GetFarFunction', { file: f.file, func: f.name });
        else if (f.func !== undefined) this.op('GetBuiltinFunction', f.func); else this.op('GetBuiltinMethod', f.meth);
        break;
      }
      case 'call': this.call(e, s); break;
      default: this.fail(`expression ${e.k}`);
    }
  }
  call(e, s) {
    const f = e.fn, n = e.args.length, m = e.obj ? 'Method' : '';
    if (n > 255) this.fail('too many arguments');
    const thread = e.mode === 'thread' ? 'Thread' : e.mode === 'childthread' ? 'ChildThread' : '';
    const builtin = f.func ?? f.meth;
    if (builtin !== undefined) {
      this.args(e.args, s); if (e.obj) this.expr(e.obj, s);
      if (n < 6) this.op(`CallBuiltin${m}${n}`, builtin); else this.op(`CallBuiltin${m}`, n, builtin);
      return;
    }
    if (f.ptr) {
      if (!e.mode) this.op('PreScriptCall');
      this.args(e.args, s); if (e.obj) this.expr(e.obj, s); this.expr(f.ptr, s);
      if (e.mode === 'call') this.op(`CallBuiltin${m}Pointer`, n);
      else if (thread) {
        // the game's loader forgets to skip the count byte of this one form (childthread through a pointer, no object)
        if (thread === 'ChildThread' && !e.obj && n > 1) this.fail('"childthread [[ f ]]( ... )" with two or more arguments breaks the game\'s script loader; use a named function');
        this.op(`Script${m}${thread}CallPointer`, n);
      } else this.op(m ? 'ScriptMethodCallPointer' : 'ScriptFunctionCallPointer');
      return;
    }
    const where = f.local ? 'Local' : 'Far', to = f.local ? { fn: this.ctx.local(f.local, this) } : { file: f.file, func: f.name };
    const bare = !thread && !e.obj && n === 0;
    if (!thread && !bare) this.op('PreScriptCall');
    this.args(e.args, s); if (e.obj) this.expr(e.obj, s);
    if (thread) this.op(`Script${where}${m}${thread}Call`, to, n);
    else this.op(`Script${where}${m || 'Function'}Call${bare ? '2' : ''}`, to);
  }

  run() {
    const s = new Scope(), f = this.fn;
    for (const p of f.params) this.register(p, s);
    this.planList(f.body, s); s.end = null;
    for (const p of f.params) {
      if (!this.live(p, s)) this.op('SafeCreateVariableFieldCached', this.birth(p, s));
      else { const i = this.where(p, s); if (i) this.op('SafeSetVariableFieldCached', i); else this.op('SafeSetVariableFieldCached0'); }
    }
    this.op('CheckClearParams');
    this.list(f.body, s, true);
    this.op('End');
    for (const [a, l] of this.fix) { if (!l.ins) this.fail('internal: label without code'); a.to = l.ins; l.ins.label = true; }
    return { name: f.name, ins: this.ins };
  }
}
const OPNAME = { '|': 'BitOr', '^': 'BitExOr', '&': 'BitAnd', '==': 'Equality', '!=': 'Inequality', '<': 'Less', '>': 'Greater', '<=': 'LessEqual', '>=': 'GreaterEqual', '<<': 'ShiftLeft', '>>': 'ShiftRight', '+': 'Plus', '-': 'Minus', '*': 'Multiply', '/': 'Divide', '%': 'Mod' };

const key = r => r.id ? '#' + r.id : r.text;
const show = r => r.id ? N.tokens.name(r.id) : r.text;
// tree: { functions: [{ name, params, body }] } -> script for codec.encode
// known: extra functions that local calls may reach (when compiling a piece that goes into an existing script)
function compile(tree, known = []) {
  const shells = tree.functions.map(f => ({ name: f.name, ins: [] })), byName = new Map();
  for (const f of [...known, ...shells]) byName.set(key(f.name), f);
  let waiting = null, known_ = false;
  tree.functions.forEach((f, i) => {
    if (f.animtree) { waiting = f.animtree; known_ = true; }
    const ctx = {
      show,
      local: (r, c) => byName.get(key(r)) || c.fail(`no function ${show(r)} in this script`),
      // the tree name travels with the first animation after "#using_animtree"; later ones carry an empty text
      tree: (t, c) => {
        if (t !== undefined) return t; // straight from the decompiler
        if (!known_) c.fail('animation used without #using_animtree( "..." ) above the function');
        const w = waiting; waiting = null; return w || '';
      },
    };
    shells[i].ins = new FunctionCompiler(f, ctx).run().ins;
  });
  return { lead: 0, functions: shells, trail: Buffer.alloc(0) };
}
module.exports = { compile, key };
