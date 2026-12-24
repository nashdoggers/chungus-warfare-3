'use strict';
// Change a decoded script in place. Everything that is not touched keeps its exact instructions.
const { parse } = require('./parse.js');
const { compile, key } = require('./compile.js');
const { fromText, unquote } = require('./asmtext.js');
const N = require('./names.js');
const { place } = require('./codec.js');
const { BY_NAME } = require('./opcodes.js');

// A name is stored as a number when the game has one for it, as text otherwise. "quoted" means the text form.
const nameRef = s => { if (s[0] === '"') return { text: unquote(s) }; const id = N.tokens.id(s.toLowerCase()); return id ? { id } : { text: s.toLowerCase() }; };
const show = r => r.id ? N.tokens.name(r.id) : r.text;
const find = (script, name) => { const r = nameRef(name); return script.functions.find(f => key(f.name) === key(r)) || script.functions.find(f => show(f.name) === show(r)); };
const must = (script, name) => find(script, name) || (() => { throw new Error(`no function ${name} in this script`); })();
const names = script => script.functions.map(f => show(f.name));

// everything in an instruction that points at another instruction
const targets = ins => ins.args.flatMap(a => Array.isArray(a) ? a.filter(c => c && c.to) : a && a.to ? [a] : []);

// Which animation tree is in force is running state: the name is only written at the first animation after each
// "#using_animtree". Moving code around would change it for later functions, so note it before and repair it after.
const ANIM = new Set(['anim', 'tree']);
function eachAnim(script, visit) {
  let now = '';
  for (const f of script.functions) for (const i of f.ins) BY_NAME.get(i.op.toLowerCase()).args.forEach((kind, k) => {
    if (!ANIM.has(kind)) return;
    const a = i.args[k], field = kind === 'anim' ? 'tree' : 'text';
    if (a[field]) now = a[field];
    visit(a, field, now, t => { now = t; });
  });
}
function keepTrees(script, change) {
  eachAnim(script, (a, field, now) => { a.want = now; });
  change();
  eachAnim(script, (a, field, now, set) => {
    if (a.want === undefined) a.want = a.own; // new code brought its own
    if (a.want && a.want !== now) { a[field] = a.want; set(a.want); }
  });
  eachAnim(script, a => { delete a.want; delete a.own; });
}
const markOwn = part => eachAnim(part, (a, field, now) => { a.own = now; });

// Put every function of `part` into the script: same name = replace, new name = add at the end.
// keep: { name: newName } leaves the old version in place under another name, so the new one can call it.
// From then on everybody (the old version's own recursion included) calls the new one.
function merge(script, part, keep) {
  const done = [], moves = [];
  markOwn(part);
  const fresh = new Set(part.functions.map(f => f.ins)), before = [...script.functions];
  for (const f of part.functions) {
    const old = before.find(o => key(o.name) === key(f.name)), label = show(f.name);
    if (!old) { script.functions.push(f); done.push(`added ${label}`); continue; }
    const as = Object.keys(keep).find(n => key(nameRef(n)) === key(f.name));
    if (as) {
      old.name = nameRef(keep[as]); script.functions.push(f);
      moves.push([old, f, true]); done.push(`replaced ${label}, old version kept as ${keep[as]}`);
    } else { old.ins = f.ins; moves.push([f, old, false]); done.push(`replaced ${label}`); }
  }
  for (const [from, to, onlyOld] of moves) for (const g of script.functions) {
    if (onlyOld && fresh.has(g.ins)) continue; // the new code means the kept old version when it says so
    for (const i of g.ins) for (const a of i.args) if (a && a.fn === from) a.fn = to;
  }
  return done;
}

// GSC source or assembly text -> functions, resolved against the script they go into.
function pieces(script, text, kind, options = {}) {
  const keep = options.keep || {};
  const extra = Object.values(keep), ghosts = [];
  for (const [n, as] of Object.entries(keep)) {
    const old = must(script, n); if (find(script, as)) throw new Error(`${as} exists already`);
    ghosts.push({ old, name: nameRef(as) });
  }
  // calls to the kept old version must end at the old function object
  const known = [...script.functions.map(f => ({ real: f, name: f.name })), ...ghosts.map(g => ({ real: g.old, name: g.name }))];
  let part;
  if (kind === 'asm') part = fromText(text, 1, known);
  else part = compile(parse(text, { locals: [...names(script), ...extra], include: options.include }), known);
  for (const f of part.functions) for (const i of f.ins) for (const a of i.args) if (a && a.fn && a.fn.real) a.fn = a.fn.real;
  return part;
}

function replaceFunctions(script, text, options = {}) {
  const part = pieces(script, text, options.kind || 'gsc', options);
  for (const n of Object.keys(options.keep || {})) if (!part.functions.some(f => key(f.name) === key(nameRef(n)))) throw new Error(`the new text has no ${n}`);
  let done; keepTrees(script, () => { done = merge(script, part, options.keep || {}); });
  return done;
}

// Insert statements into a function without touching the rest of it.
// where: "start" (right after the arguments arrive), "end" (before every way out), or a label from the assembly text.
// The statements may use self, level, constants and calls, but no local variables: those are addressed by position.
// options.reads: instructions that read one and are allowed, because the caller puts ours where the same instruction of the game stands.
function insert(script, name, where, text, options = {}) {
  const f = must(script, name);
  // (the empty /# #/ keeps a closing "if" from being compiled as the end of a function)
  const wrap = pieces(script, options.kind === 'asm' ? `func "__inserted"\n${text}\nEnd` : `__inserted() {\n${text}\n/# #/ }`, options.kind || 'gsc', options).functions[0].ins;
  const body = wrap.filter((x, i) => !(x.op === 'CheckClearParams' || (i === wrap.length - 1 && x.op === 'End')));
  if (body.some(x => /Local(Variable|Array)|^SafeSet|^SafeCreate/i.test(x.op) && !(options.reads || []).includes(x.op))) throw new Error('inserted statements cannot use local variables; put them in a function of their own and call that');
  if (body.some(x => /^(Return|End|Waittill|ClearParams|CheckClearParams)$/.test(x.op))) throw new Error('inserted statements cannot return or use waittill; put them in a function of their own and call that');
  if (!body.length) throw new Error('nothing to insert');
  const last = wrap[wrap.length - 1];
  const copy = () => { // fresh instructions for every place
    const map = new Map(body.map(x => [x, { op: x.op, args: [] }]));
    for (const x of body) map.get(x).args = x.args.map(a => a && typeof a === 'object' ? Array.isArray(a) ? a.map(c => c && typeof c === 'object' ? { ...c } : c) : { ...a } : a);
    return body.map(x => map.get(x)).map(x => { for (const t of targets(x)) t.to = map.get(t.to) || t.to; return x; });
  };
  const before = at => {
    const now = f.ins[at], code = copy();
    for (const x of code) for (const t of targets(x)) if (t.to === last) t.to = now;     // "jump to the end" of the new code
    if (where !== 'start') for (const x of f.ins) for (const t of targets(x)) if (t.to === now) t.to = code[0]; // whoever jumped here runs the new code too
    f.ins.splice(at, 0, ...code);
    return code.length;
  };
  // an End right behind another way out, that nothing jumps to, is never run
  const reached = i => i === 0 || !/^(End|Return|Jump|JumpBack)$/.test(f.ins[i - 1].op) || f.ins.some(x => targets(x).some(t => t.to === f.ins[i]));
  let spots = 0;
  if (where === 'start') { const at = f.ins.findIndex(x => x.op === 'CheckClearParams'); if (at < 0) throw new Error('no start found'); before(at + 1); spots = 1; }
  else if (where === 'end') { for (let i = 0; i < f.ins.length; i++) if (/^(End|Return)$/.test(f.ins[i].op) && reached(i)) { i += before(i); spots++; } }
  else {
    place(script);
    const pos = parseInt(String(where).replace(/^L/, ''), 16), at = f.ins.findIndex(x => x.pos - f.start === pos);
    if (at < 0 || !f.ins.some(x => targets(x).some(t => t.to === f.ins[at]))) throw new Error(`no label ${where} in ${name}`);
    if (f.ins[at].op === 'EndSwitch') throw new Error('cannot insert into a switch table');
    before(at); spots = 1;
  }
  for (const x of f.ins) x.label = false;
  for (const x of f.ins) for (const t of targets(x)) t.to.label = true;
  return spots;
}

module.exports = { find, show, names, replaceFunctions, insert, targets };
