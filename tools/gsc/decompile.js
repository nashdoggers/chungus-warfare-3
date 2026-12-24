'use strict';
// Instruction list -> syntax tree. print.js turns the tree into GSC text; compile.js turns a tree back into instructions.
// Local variable names are not stored in the game, so they come out as var_0, var_1, ... (the game's own numbering).

const BIN = { BitOr: '|', BitExOr: '^', BitAnd: '&', Equality: '==', Inequality: '!=', Less: '<', Greater: '>', LessEqual: '<=', GreaterEqual: '>=', ShiftLeft: '<<', ShiftRight: '>>', Plus: '+', Minus: '-', Multiply: '*', Divide: '/', Mod: '%' };
const SELF = { GetSelf: 'self', GetSelfObject: 'self', GetLevel: 'level', GetLevelObject: 'level', GetAnim: 'anim', GetAnimObject: 'anim', GetGame: 'game', GetThisthread: 'thisthread' };
const CALL = new Map();
for (const w of ['Local', 'Far']) {
  CALL.set(`Script${w}FunctionCall2`, { none: true });
  CALL.set(`Script${w}FunctionCall`, { marker: true });
  CALL.set(`Script${w}MethodCall`, { marker: true, obj: true });
  CALL.set(`Script${w}ThreadCall`, { mode: 'thread' });
  CALL.set(`Script${w}ChildThreadCall`, { mode: 'childthread' });
  CALL.set(`Script${w}MethodThreadCall`, { mode: 'thread', obj: true });
  CALL.set(`Script${w}MethodChildThreadCall`, { mode: 'childthread', obj: true });
}
CALL.set('ScriptFunctionCallPointer', { ptr: true, marker: true });
CALL.set('ScriptMethodCallPointer', { ptr: true, marker: true, obj: true });
CALL.set('ScriptThreadCallPointer', { ptr: true, mode: 'thread' });
CALL.set('ScriptChildThreadCallPointer', { ptr: true, mode: 'childthread' });
CALL.set('ScriptMethodThreadCallPointer', { ptr: true, mode: 'thread', obj: true });
CALL.set('ScriptMethodChildThreadCallPointer', { ptr: true, mode: 'childthread', obj: true });
CALL.set('CallBuiltinPointer', { ptr: true, mode: 'call' });
CALL.set('CallBuiltinMethodPointer', { ptr: true, mode: 'call', obj: true });
for (let i = 0; i < 6; i++) { CALL.set('CallBuiltin' + i, { builtin: 'func', n: i }); CALL.set('CallBuiltinMethod' + i, { builtin: 'meth', n: i, obj: true }); }
CALL.set('CallBuiltin', { builtin: 'func' }); CALL.set('CallBuiltinMethod', { builtin: 'meth', obj: true });

const MARK = { k: 'marker' };
class Lost extends Error {}

// Some code can be read two ways ("else" or an early "return"/"continue"; "while" or "for"). Each such spot is recorded in
// sites; flip holds the spots to read the other way. decompile() below tries flips until the result compiles back identically.
function decompileFunction(fn, flip = new Set(), sites = []) {
  const choose = (i, first) => { sites.push(i); return flip.has(i) ? !first : first; };
  const ins = fn.ins, at = new Map(ins.map((x, i) => [x, i]));
  const target = i => at.get(ins[i].args[0].to);
  const stack = [], state = new Map(); // state: variables alive at a jump target
  let vars = [], ref = null, alive = true;   // alive: can the current instruction be reached at all
  const weak = new Map();                    // like state, but from jumps in unreachable code: only used when nothing else is known
  const loops = new Map();             // loop start -> indexes of its JumpBack, longest first
  ins.forEach((x, i) => { if (x.op === 'JumpBack') { const b = target(i); if (!loops.has(b)) loops.set(b, []); loops.get(b).unshift(i); } });
  const jumpedTo = new Map();
  ins.forEach((x, i) => { if (/^Jump(?!Back)/.test(x.op)) { const t = target(i); if (!jumpedTo.has(t)) jumpedTo.set(t, []); jumpedTo.get(t).push(i); } });
  let sandbox = false;

  const lost = (i, m) => { throw new Lost(`${m} at +${(ins[i].pos - fn.start).toString(16)} (${ins[i].op})`); };
  const pop = i => { const v = stack.pop(); if (!v || v === MARK) lost(i, 'nothing on the stack'); return v; };
  const local = (i, n) => { const v = vars[vars.length - 1 - n]; if (v === undefined) { if (sandbox) return { k: 'local', n: -1 }; lost(i, `no local variable ${n}`); } return { k: 'local', n: v }; };
  const create = n => { vars = [...vars, n]; return { k: 'local', n }; };
  const remember = t => { const m = alive ? state : weak; if (!m.has(t)) m.set(t, vars); };
  const call = (i, c) => {
    const x = ins[i], a = x.args, e = { k: 'call', mode: c.mode || '', obj: null, args: [] };
    let n = c.n;
    if (c.builtin) { e.fn = { [c.builtin]: a[a.length - 1] }; if (a.length === 2) n = a[0]; }
    else if (c.ptr) { e.fn = { ptr: pop(i) }; if (a.length) n = a[0]; }
    else { const f = a[0]; e.fn = f.fn ? { local: f.fn.name } : { file: f.file, name: f.func }; if (a.length === 2) n = a[1]; }
    if (c.obj) e.obj = pop(i);
    if (c.none) { /* no arguments, no marker */ }
    else if (c.marker) { for (;;) { const v = stack.pop(); if (!v) lost(i, 'argument list has no start'); if (v === MARK) break; e.args.push(v); } }
    else for (let k = 0; k < n; k++) e.args.push(pop(i));
    return e;
  };

  // One expression instruction. Returns the next index, or -1 when the instruction is a statement.
  function step(i, hi) {
    const x = ins[i], a = x.args, op = x.op;
    const push = e => { stack.push(e); return i + 1; };
    if (BIN[op]) { const r = pop(i), l = pop(i); return push({ k: 'bin', op: BIN[op], l, r }); }
    if (SELF[op]) return push({ k: 'id', name: SELF[op] });
    if (CALL.has(op)) return push(call(i, CALL.get(op)));
    switch (op) {
      case 'GetZero': return push({ k: 'int', v: 0 });
      case 'GetByte': case 'GetUnsignedShort': case 'GetInteger': return push({ k: 'int', v: a[0] });
      case 'GetNegByte': case 'GetNegUnsignedShort': return push({ k: 'int', v: -a[0] });
      case 'GetFloat': return push({ k: 'float', bits: a[0] });
      case 'GetVector': return push({ k: 'vec', bits: a[0] });
      case 'GetString': return push({ k: 'str', s: a[0].text });
      case 'GetIString': return push({ k: 'istr', s: a[0].text });
      case 'GetUndefined': return push({ k: 'undef' });
      case 'GetAnimation': return push({ k: 'anim', tree: a[0].tree, name: a[0].text });
      case 'GetAnimTree': return push({ k: 'tree', tree: a[0].text });
      case 'GetLocalFunction': return push({ k: 'fn', fn: { local: a[0].fn.name } });
      case 'GetFarFunction': return push({ k: 'fn', fn: { file: a[0].file, name: a[0].func } });
      case 'GetBuiltinFunction': return push({ k: 'fn', fn: { func: a[0] } });
      case 'GetBuiltinMethod': return push({ k: 'fn', fn: { meth: a[0] } });
      case 'PreScriptCall': case 'VoidCodepos': return push(MARK);
      case 'EvalLocalVariableCached': case 'EvalLocalVariableObjectCached': return push(local(i, a[0]));
      case 'EvalLocalVariableCached0': case 'EvalLocalVariableCached1': case 'EvalLocalVariableCached2': case 'EvalLocalVariableCached3':
      case 'EvalLocalVariableCached4': case 'EvalLocalVariableCached5': return push(local(i, +op.slice(-1)));
      case 'EvalLocalArrayCached': return push({ k: 'index', obj: local(i, a[0]), key: pop(i) });
      case 'EvalArray': { const obj = pop(i); return push({ k: 'index', obj, key: pop(i) }); }
      case 'EvalLevelFieldVariable': return push({ k: 'field', obj: { k: 'id', name: 'level' }, name: a[0] });
      case 'EvalAnimFieldVariable': return push({ k: 'field', obj: { k: 'id', name: 'anim' }, name: a[0] });
      case 'EvalSelfFieldVariable': return push({ k: 'field', obj: { k: 'id', name: 'self' }, name: a[0] });
      case 'EvalFieldVariable': return push({ k: 'field', obj: pop(i), name: a[0] });
      case 'CastFieldObject': return i + 1;
      case 'Size': return push({ k: 'size', obj: pop(i) });
      case 'BoolNot': return push({ k: 'not', e: pop(i) });
      case 'BoolComplement': return push({ k: 'compl', e: pop(i) });
      case 'Vector': { const x0 = pop(i), y = pop(i), z = pop(i); return push({ k: 'vector', x: x0, y, z }); }
      case 'EmptyArray': {
        const list = []; let k = i + 1;
        // [ a, b ] is EmptyArray followed by value/AddArray pairs
        for (;;) {
          const saved = stack.slice(), mark = stack.length; let j = k;
          try { while (j < hi && ins[j].op !== 'AddArray') { j = step(j, hi); if (j < 0 || stack.length < mark) { j = -1; break; } } } catch (e) { if (!(e instanceof Lost)) throw e; j = -1; }
          if (j < 0 || j >= hi || stack.length !== mark + 1) { stack.length = 0; stack.push(...saved); break; }
          list.push(stack.pop()); k = j + 1;
        }
        stack.push({ k: 'array', list }); return k;
      }
      case 'JumpOnFalseExpr': case 'JumpOnTrueExpr': {
        const t = target(i), l = pop(i), h = stack.length;
        const end = region(i + 1, t - 1);
        if (ins[t - 1].op !== 'CastBool' || !end || stack.length !== h + 1) lost(i, 'odd && or ||');
        const r = stack.pop();
        stack.push({ k: op === 'JumpOnFalseExpr' ? 'and' : 'or', l, r }); return t;
      }
      case 'JumpOnFalse': case 'JumpOnTrue': {
        const t = target(i); if (t > hi || ins[t - 1].op !== 'Jump') return -1;
        const e = target(t - 1); if (e > hi || e <= t) return -1;
        const save = [stack.slice(), vars, ref];
        const c = stack.pop(), h = stack.length;
        if (region(i + 1, t - 1) && stack.length === h + 1) {
          const y = stack.pop();
          if (region(t, e) && stack.length === h + 1) { const n = stack.pop(); stack.push({ k: 'tern', c: op === 'JumpOnTrue' ? { k: 'not', e: c } : c, y, n }); return e; }
        }
        stack.length = 0; stack.push(...save[0]); vars = save[1]; ref = save[2];
        return -1;
      }
    }
    return -1;
  }
  // A stretch that is one expression from start to end.
  function region(lo, hi) {
    const h = stack.length, before = stack.slice();
    try {
      let i = lo; while (i < hi) { i = step(i, hi); if (i < 0) break; }
      if (i === hi) return true;
    } catch (e) { if (!(e instanceof Lost)) throw e; }
    stack.length = 0; stack.push(...before); void h;
    return false;
  }

  const REF = { EvalLevelFieldVariableRef: 'level', EvalAnimFieldVariableRef: 'anim', EvalSelfFieldVariableRef: 'self' };
  const SET = { SetLevelFieldVariableField: 'level', SetAnimFieldVariableField: 'anim', SetSelfFieldVariableField: 'self' };

  // Statements from lo up to hi. last: this block is the tail of the function, where branches end in End, not in a jump.
  function block(lo, hi, last, brk, cont) {
    const out = [];
    const base = stack.length;
    if (last && hi > lo && ins[hi - 1].op === 'RemoveLocalVariables' && !(jumpedTo.get(hi) || []).some(j => j >= lo && j < hi)) hi--; // clean-up after the last statement, before the End
    const put = s => out.push(s);
    let i = lo, inc = null;
    while (i < hi) {
      if (state.has(i)) { vars = state.get(i); alive = true; } else if (!alive && weak.has(i)) vars = weak.get(i);
      const js = loops.get(i);
      if (js && js.length && js[0] < hi) { i = loop(i, js.shift(), out); continue; }
      const n = step(i, hi);
      if (n >= 0) { i = n; continue; }
      const x = ins[i], a = x.args, op = x.op;
      if (REF[op]) { ref = { k: 'field', obj: { k: 'id', name: REF[op] }, name: a[0] }; i++; continue; }
      if (SET[op]) { put({ t: 'assign', l: { k: 'field', obj: { k: 'id', name: SET[op] }, name: a[0] }, r: pop(i) }); i++; continue; }
      switch (op) {
        case 'EvalLocalVariableRefCached0': ref = local(i, 0); break;
        case 'EvalLocalVariableRefCached': ref = local(i, a[0]); break;
        case 'EvalFieldVariableRef': ref = { k: 'field', obj: pop(i), name: a[0] }; break;
        case 'EvalLocalArrayRefCached0': ref = { k: 'index', obj: local(i, 0), key: pop(i) }; break;
        case 'EvalLocalArrayRefCached': ref = { k: 'index', obj: local(i, a[0]), key: pop(i) }; break;
        case 'EvalNewLocalArrayRefCached0': { const key = pop(i); ref = { k: 'index', obj: create(a[0]), key }; break; }
        case 'EvalArrayRef': ref = { k: 'index', obj: ref, key: pop(i) }; break;
        case 'GetGameRef': ref = { k: 'id', name: 'game' }; break;
        case 'Inc': case 'Dec': inc = op === 'Inc' ? '++' : '--'; break;
        case 'SetVariableField': if (inc) { put({ t: 'inc', l: ref, op: inc }); inc = null; } else put({ t: 'assign', l: ref, r: pop(i) }); break;
        case 'ClearArray': put({ t: 'assign', l: { k: 'index', obj: ref, key: pop(i) }, r: { k: 'undef' } }); break;
        case 'ClearFieldVariable': put({ t: 'assign', l: { k: 'field', obj: pop(i), name: a[0] }, r: { k: 'undef' } }); break;
        case 'SetLocalVariableFieldCached0': put({ t: 'assign', l: local(i, 0), r: pop(i) }); break;
        case 'SetLocalVariableFieldCached': put({ t: 'assign', l: local(i, a[0]), r: pop(i) }); break;
        case 'SetNewLocalVariableFieldCached0': { const r = pop(i); put({ t: 'assign', l: create(a[0]), r }); break; }
        case 'ClearLocalVariableFieldCached0': put({ t: 'clear', l: local(i, 0) }); break;
        case 'ClearLocalVariableFieldCached': put({ t: 'clear', l: local(i, a[0]) }); break;
        case 'CreateLocalVariable': create(a[0]); break;
        case 'RemoveLocalVariables': vars = vars.slice(0, vars.length - a[0]); break;
        case 'DecTop': put({ t: 'expr', e: pop(i) }); break;
        case 'Wait': put({ t: 'wait', e: pop(i) }); break;
        case 'WaittillFrameEnd': put({ t: 'waittillframeend' }); break;
        case 'Endon': { const obj = pop(i); put({ t: 'endon', obj, ev: pop(i) }); break; }
        case 'Notify': {
          const obj = pop(i), ev = pop(i), args = [];
          for (;;) { const v = stack.pop(); if (!v) lost(i, 'notify has no start'); if (v === MARK) break; args.push(v); }
          put({ t: 'notify', obj, ev, args }); break;
        }
        case 'Waittill': {
          const obj = pop(i), ev = pop(i), got = [];
          for (i++; ins[i].op !== 'ClearParams'; i++) {
            if (ins[i].op === 'CreateLocalVariable') create(ins[i].args[0]);
            else if (ins[i].op === 'SafeSetWaittillVariableFieldCached') got.push(local(i, ins[i].args[0]));
            else lost(i, 'inside waittill');
          }
          put({ t: 'waittill', obj, ev, vars: got }); break;
        }
        case 'WaittillMatch': {
          const obj = pop(i), ev = pop(i), args = [];
          for (let k = 0; k < a[0]; k++) args.push(pop(i));
          if (ins[i + 1].op !== 'WaittillMatch2' || ins[i + 2].op !== 'ClearParams') lost(i, 'waittillmatch');
          i += 2; put({ t: 'waittillmatch', obj, ev, args }); break;
        }
        case 'Return': put({ t: 'return', e: pop(i) }); alive = false; break;
        case 'End': put({ t: 'return', e: null }); alive = false; break;
        case 'Jump': {
          const t = target(i); remember(t);
          alive = false;
          if (t === brk) put({ t: 'break' }); else if (t === cont) put({ t: 'continue' }); else lost(i, 'jump that is no break or continue');
          break;
        }
        case 'JumpOnFalse': case 'JumpOnTrue': i = branch(i, hi, last, brk, cont, out); continue;
        case 'Switch': i = switchBlock(i, cont, out); continue;
        default: lost(i, 'unexpected instruction');
      }
      i++;
    }
    if (i !== hi) lost(Math.min(i, ins.length - 1), 'block runs past its end');
    if (stack.length !== base) lost(hi - 1, 'value left on the stack');
    // An "if" that ends the function but was not compiled as its last statement: something without code came after it,
    // which is what a developer-only block /# ... #/ leaves behind.
    if (last && out.length && out[out.length - 1].t === 'if' && !out[out.length - 1].tail) put({ t: 'dev', body: [] });
    return out;
  }

  function branch(i, hi, last, brk, cont, out) {
    const t = target(i), v = pop(i), c = ins[i].op === 'JumpOnTrue' ? { k: 'not', e: v } : v;
    remember(t);
    if (t > hi) lost(i, 'branch out of its block');
    const tail = ins[t - 1];
    if (last && t - 1 > i && tail.op === 'End') {
      if (t === hi && attempt(() => { out.push({ t: 'if', c, y: block(i + 1, t - 1, true, brk, cont), n: null, tail: true }); })) return t;
      const outside = (jumpedTo.get(hi) || []).some(j => j >= t && j < hi);
      if (ins[hi - 1].op === 'End' && !outside && t - 1 > i + 1 && hi - 1 >= t && choose(i, hi - 1 > t || ins[t - 2].op === 'RemoveLocalVariables') && attempt(() => {
        const y = block(i + 1, t - 1, true, brk, cont);
        out.push({ t: 'if', c, y, n: block(t, hi - 1, true, brk, cont), tail: true });
      })) return hi;
    }
    if (tail.op === 'Jump' && t - 1 > i) {
      const e = target(t - 1);
      // a jump to the very next instruction: an empty else, here or further in
      if (e === t && choose(i + 0.5, true) && attempt(() => { const y = block(i + 1, t, false, brk, cont); out.push({ t: 'if', c, y, n: null }); })) return t;
      // "if (a) { b } else { c }" and "if (a) { b; continue; } c" can look the same; the first reading that works wins
      if (e >= t && e <= hi && (e !== brk && e !== cont || choose(i, t - 1 !== i + 1)) && attempt(() => {
        const y = block(i + 1, t - 1, false, brk, cont);
        remember(e);
        const n = block(t, e, false, brk, cont);
        out.push({ t: 'if', c, y, n });
      })) return e;
    }
    out.push({ t: 'if', c, y: block(i + 1, t, false, brk, cont), n: null });
    return t;
  }

  function attempt(f) {
    const keep = [stack.slice(), vars, ref, new Map(state), [...loops].map(([k, v]) => [k, v.slice()]), alive];
    try { f(); return true; } catch (e) { if (!(e instanceof Lost)) throw e; }
    stack.length = 0; stack.push(...keep[0]); vars = keep[1]; ref = keep[2];
    state.clear(); for (const [k, v] of keep[3]) state.set(k, v);
    for (const [k, v] of keep[4]) loops.set(k, v);
    alive = keep[5];
    return false;
  }

  // Does [lo, hi) hold exactly one statement and no jumps?
  function single(lo, hi) {
    for (let k = lo; k < hi; k++) if (/^(Jump|Switch|End|Return)/.test(ins[k].op)) return false;
    const keep = [stack.slice(), vars, ref, state.get(lo), alive]; sandbox = true; state.delete(lo);
    let n = 0; try { const r = block(lo, hi, false, -1, -1); n = r.length === 1 && /^(inc|assign|expr)$/.test(r[0].t) ? 1 : 0; } catch (e) { if (!(e instanceof Lost)) throw e; }
    sandbox = false; stack.length = 0; stack.push(...keep[0]); vars = keep[1]; ref = keep[2]; if (keep[3]) state.set(lo, keep[3]); alive = keep[4];
    return n === 1;
  }

  function loop(b, j, out) {
    const brk = j + 1, h = stack.length, before = vars;
    let k = b, cond = null, start = b;
    try { while (k < j) { const n = step(k, j); if (n < 0) break; k = n; } } catch (e) { if (!(e instanceof Lost)) throw e; }
    if (/^JumpOn(True|False)$/.test(ins[k].op) && target(k) === brk && stack.length === h + 1 && !(loops.get(b).length)) {
      const v = stack.pop(); cond = ins[k].op === 'JumpOnTrue' ? { k: 'not', e: v } : v; start = k + 1; remember(brk);
    } else { stack.length = h; vars = before; }
    // where "continue" goes: the step of a for loop, or the jump back itself
    let iter = -1;
    // (nothing can jump to the jump back of a for loop: everything goes to its step first)
    if (!jumpedTo.has(j)) for (let q = j - 1; q > start && !/^(Jump|Switch|End|Remove|Create)/.test(ins[q].op); q--) {
      if (jumpedTo.has(q)) { if (jumpedTo.get(q).some(x => ins[x].op === 'Jump') && single(q, j)) iter = q; break; }
    }
    let doCond = null, end = j;
    if (!cond && j - 1 > b && /^JumpOn(True|False)$/.test(ins[j - 1].op) && target(j - 1) === brk) {
      // do { } while: the test is the last thing before the jump back
      let q = j - 2;
      for (; q >= b; q--) if (region(q, j - 1)) { const ok = stack.length === h + 1; const v = stack.length > h ? stack.pop() : null; stack.length = h; if (ok && (q === b || single1(b, q))) { doCond = ins[j - 1].op === 'JumpOnTrue' ? { k: 'not', e: v } : v; end = q; break; } }
      if (!doCond) lost(j - 1, 'loop test at the end');
      remember(brk);
    }
    const contAt = iter >= 0 ? iter : end;
    const body = block(start, iter >= 0 ? iter : end, false, brk, contAt);
    if (state.has(contAt)) vars = state.get(contAt);
    if (doCond) { region(end, j - 1); const v = stack.pop(); stack.length = h; doCond = ins[j - 1].op === 'JumpOnTrue' ? { k: 'not', e: v } : v; out.push({ t: 'dowhile', c: doCond, body }); if (state.has(brk)) vars = state.get(brk); return j + 1; }
    let post = null;
    if (iter >= 0) post = block(iter, j, false, -1, -1)[0];
    return finishLoop(j, cond, body, post, out);
  }
  const single1 = () => true;

  const same = (p, q) => p && q && p.k === 'local' && q.k === 'local' && p.n === q.n;
  const isCall = (e, name) => e && e.k === 'call' && e.fn.func !== undefined && BUILTIN(e.fn.func) === name;
  const uses = (e, v) => !!e && typeof e === 'object' && (same(e, v) || Object.values(e).some(x => Array.isArray(x) ? x.some(y => uses(y, v)) : uses(x, v)));

  function finishLoop(j, cond, body, post, out) {
    const p1 = out[out.length - 1], p2 = out[out.length - 2];
    const step_ = post || body[body.length - 1];
    if (state.has(j + 1)) vars = state.get(j + 1);
    // foreach
    if (p1 && p2 && p1.t === 'assign' && p2.t === 'assign' && isCall(p1.r, 'getfirstarraykey') && same(p1.r.args[0], p2.l) && isCall(cond, 'isdefined') && same(cond.args[0], p1.l)
      && body[0] && body[0].t === 'assign' && body[0].r.k === 'index' && same(body[0].r.obj, p2.l) && same(body[0].r.key, p1.l)
      && step_ && step_.t === 'assign' && (same(step_.l, p1.l) || body[body.length - 2].t === 'return') && isCall(step_.r, 'getnextarraykey')) {
      const arr = p2.l, key = p1.l; let i = j + 1; const cleared = [];
      while (cleared.length < 2 && /^ClearLocalVariableFieldCached/.test(ins[i].op)) { const v = local(i, ins[i].args[0] ?? 0); if (!same(v, cleared.length ? key : arr)) break; cleared.push(v); i++; }
      if (cleared.length) {
        out.length -= 2;
        const inner = post ? body.slice(1) : body.slice(1, -1);
        out.push({ t: 'foreach', arr: p2.r, tmp: arr, key, useKey: cleared.length === 1, val: body[0].l, body: inner });
        return i;
      }
    }
    if (!post && step_ && (step_.t === 'inc' || step_.t === 'assign') && step_.l.k === 'local' && p1 && p1.t === 'assign' && same(p1.l, step_.l) && uses(cond, step_.l) && choose(-j, true)) { post = body.pop(); }
    if (post) {
      let init = null;
      if (p1 && (p1.t === 'assign') && p1.l.k === 'local' && same(p1.l, post.l)) init = out.pop();
      out.push({ t: 'for', init, c: cond, step: post, body });
    } else if (!cond) out.push({ t: 'for', init: null, c: null, step: null, body });
    else out.push({ t: 'while', c: cond, body });
    return j + 1;
  }

  function switchBlock(i, cont, out) {
    const v = pop(i), t = target(i), table = ins[t].args[0], brk = t + 1;
    if (ins[t].op !== 'EndSwitch') lost(i, 'switch has no table');
    const starts = [...new Set(table.map(c => at.get(c.to)))].sort((a, b) => a - b);
    for (const s of starts) (alive ? state : weak).set(s, vars);
    const inBlock = starts.filter(s => s < t), entry = vars;
    if (inBlock.length && inBlock[0] !== i + 1) lost(i, 'code before the first case');
    const cases = [];
    const keep = c => c.kind === 'default' ? { kind: 'default' } : c.kind === 'str' ? { kind: 'str', s: c.text } : { kind: 'int', v: c.raw - 0x800000 };
    let ordered = [];
    for (const s of starts) {
      const labels = table.filter(c => at.get(c.to) === s);
      const next = inBlock[inBlock.indexOf(s) + 1] ?? t;
      vars = entry; alive = true;
      const body = s < t ? block(s, next, false, brk, cont) : [];
      if (s > t) lost(i, 'case after the table');
      cases.push({ labels: labels.map(keep), body });
      ordered.push(...labels);
    }
    if (!table.some(c => c.kind === 'default')) { alive = true; vars = entry; }
    remember(brk);
    out.push({ t: 'switch', e: v, cases, table: table.map(keep) });
    return t + 1;
  }

  // parameters
  let i = 0; const params = [];
  for (; ins[i].op !== 'CheckClearParams'; i++) {
    if (ins[i].op === 'SafeCreateVariableFieldCached') params.push(create(ins[i].args[0]));
    else if (ins[i].op === 'SafeSetVariableFieldCached0') params.push(local(i, 0));
    else if (ins[i].op === 'SafeSetVariableFieldCached') params.push(local(i, ins[i].args[0]));
    else lost(i, 'inside the parameter list');
  }
  if (ins[ins.length - 1].op !== 'End') lost(ins.length - 1, 'function has no end');
  const body = block(i + 1, ins.length - 1, true, -1, -1);
  return { name: fn.name, params, body };
}

const N = require('./names.js');
const BUILTIN = id => N.funcs.byId.get(id);

const { compile } = require('./compile.js');
// Same instructions? Returns how many agree from the start, or -1 for a perfect match. Placeholder bytes do not count.
function agree(a, b) {
  const place = list => { const m = new Map(); list.forEach((x, i) => m.set(x, i)); return m; };
  const A = place(a), B = place(b), plain = (x, m) => JSON.stringify(x.args, (k, v) => k === 'slot' || k === 'label' || k === 'pos' ? undefined : k === 'to' ? m.get(v) - m.get(x) : k === 'fn' && v.ins ? v.name : v);
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) if (a[i].op !== b[i].op || (plain(a[i], A) !== plain(b[i], B) && !/^(Jump|Switch$)/.test(a[i].op))) return i;
  if (a.length !== b.length) return n;
  for (let i = 0; i < n; i++) if (plain(a[i], A) !== plain(b[i], B)) return i;
  return -1;
}

// Decompile every function and check it: exact is true when compiling the result gives the same instructions again.
function decompile(script) {
  const out = { functions: [] };
  for (const fn of script.functions) {
    const attempt = flip => {
      const sites = []; let tree = null, score = -2;
      try {
        tree = decompileFunction(fn, flip, sites);
        try { score = agree(fn.ins, compile({ functions: [tree] }, script.functions).functions[0].ins); } catch (e) { score = 0; tree.problem = e.message; }
      } catch (e) { if (!(e instanceof Lost)) throw e; tree = { name: fn.name, failed: e.message, raw: fn }; }
      return { tree, score, sites, flip };
    };
    let best = attempt(new Set());
    if (best.score !== -1) { // several spots often need the other reading together
      const all = [...new Set(best.sites)], tries = [all.filter(s => s >= 0), all];
      if (all.length <= 14) for (let a = 0; a < all.length; a++) for (let b = a + 1; b < all.length; b++) tries.push([all[a], all[b]]);
      for (const t of tries) { const r = attempt(new Set(t)); if (r.score > best.score || r.score === -1) best = r; if (r.score === -1) break; }
    }
    for (let round = 0; best.score !== -1 && round < 12; round++) {
      let better = null;
      for (const s of new Set(best.sites)) {
        const f = new Set(best.flip); if (!f.delete(s)) f.add(s);
        const r = attempt(f);
        if (r.score === -1) { better = r; break; }
        if (r.score > (better || best).score) better = r;
      }
      if (!better) break;
      best = better;
    }
    best.tree.exact = best.score === -1;
    out.functions.push(best.tree);
  }
  return out;
}
module.exports = { decompile, decompileFunction };
