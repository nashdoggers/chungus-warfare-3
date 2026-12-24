'use strict';
// Reads our scripts without running them and looks for what the game refuses (docs/SCRIPTS.md, "What the game refuses"), also in lines that no
// test reaches: ++ or % on a number that can have a fraction, a command with the wrong type or too few arguments, a field of the engine set to
// the wrong type, a condition that is text or can be undefined, a function called with more arguments than it has.
// It knows types only where they are plain to see: written there, given back by a command, or put into the same variable elsewhere in the function.
const fs = require('fs'), path = require('path');
const T = require('../standin.js'), C = require('../commands.js'), { check, scene, label, N, parse } = T;
const SRC = path.join(__dirname, '../src/maps'), RULES = C.table(), FIELDS = C.fields();
const NAMES = { i: 'a whole number', f: 'a number with a fraction', s: 'text', l: 'translated text', v: 'a vector', u: 'undefined', t: 'a list', o: 'an object', p: 'a function', a: 'an animation' };

// problems of a set of scripts {name: text}; others: what the functions of other scripts have, name -> number of parameters
function read(scripts, params = () => undefined) {
  // the variables a function asks isdefined() about: for these, undefined is no mistake
  const asked = (n, s = new Set()) => { if (n && typeof n === 'object') { if (n.k === 'call' && n.fn && n.fn.func !== undefined && N.funcs.name(n.fn.func) === 'isdefined' && n.args[0].k === 'local') s.add(n.args[0].name ?? n.args[0].n); for (const x of Object.values(n)) asked(x, s); } return s; };
  const fns = new Map(), own = new Map(), found = new Set(); let changed = true;
  for (const [file, text] of Object.entries(scripts)) for (const f of parse(text).functions) fns.set(file + '::' + label(f.name), { f, file, name: label(f.name), vars: new Map(), gives: new Set(), asks: asked(f.body) });
  const put = (set, types) => { for (const t of types) if (!set.has(t)) { set.add(t); changed = true; } }, slot = (m, k) => { if (!m.has(k)) m.set(k, new Set()); return m.get(k); };
  const target = (e, F) => { const r = e.fn && (e.fn.ptr ? null : e.fn); return !r ? null : r.local ? F.file + '::' + label(r.local) : r.file ? label(r.file) + '::' + label(r.name) : null; };
  const field = k => { for (const t of Object.values(FIELDS)) if (Object.hasOwn(t, k)) return t[k]; };
  const ANY = new Set(['?']), one = t => new Set([t]);
  // the types an expression can have; "say" is there in the last round and tells what is wrong
  function ev(e, F, say) {
    if (!e || typeof e !== 'object') return ANY; const go = x => ev(x, F, say);
    switch (e.k) {
      case 'int': return one('i'); case 'float': return one('f'); case 'str': return one('s'); case 'istr': return one('l'); case 'undef': return one('u'); case 'vec': return one('v'); case 'fn': return one('p'); case 'anim': return one('a');
      case 'vector': for (const x of [e.x, e.y, e.z]) only(go(x), 'if', 'a part of a vector', say); return one('v');
      case 'array': (e.list || []).forEach(go); return one('t');
      case 'local': { const s = F.vars.get(e.name ?? e.n); return s && s.size ? s : ANY; }
      case 'id': return e.name === 'self' ? ANY : one(e.name === 'game' ? 't' : 'o');
      case 'size': go(e.obj); return one('i');
      case 'field': { const o = go(e.obj), k = label(e.name), r = holder(o) ? null : field(k), s = own.get(k); return r ? new Set(r[1] || '?') : s && s.size ? s : ANY; }
      case 'index': { const o = go(e.obj); only(go(e.key), 'is', '[ ] with', say); return o.size === 1 && o.has('v') ? one('f') : ANY; }
      case 'not': cond(e.e, F, say); return one('i');
      case 'compl': only(go(e.e), 'i', '~ on', say); return one('i');
      case 'and': case 'or': cond(e.l, F, say); cond(e.r, F, say); return one('i');
      case 'tern': cond(e.c, F, say); return new Set([...go(e.y), ...go(e.n)]);
      case 'bin': {
        const a = go(e.l), b = go(e.r), known = !a.has('?') && !b.has('?');
        if (['==', '!=', '<', '>', '<=', '>='].includes(e.op)) {
          if (e.op.length === 1 || e.op === '<=' || e.op === '>=') { only(a, 'if', e.op + ' with', say); only(b, 'if', e.op + ' with', say); }
          else if (say && known) for (const [x, y] of [[a, b], [b, a]]) for (const t of x) { const near = 'if'.includes(t) ? ['i', 'f', 'v'] : t === 'v' ? ['v', 'i', 'f'] : 'oe'.includes(t) ? ['o', 'e'] : [t]; if (t === 'u' || !near.some(n => y.has(n))) say(`${e.op} between ${[...a].map(n => NAMES[n])} and ${[...b].map(n => NAMES[n])}`); }
          return one('i');
        }
        if ('%&|^<<>>'.includes(e.op)) { only(a, 'i', e.op + ' with', say); only(b, 'i', e.op + ' with', say); return one('i'); }
        for (const x of [a, b]) only(x, e.op === '+' ? 'ifsv' : 'ifv', e.op + ' with', say);
        if (a.has('v') || b.has('v')) return a.has('s') || b.has('s') ? one('s') : one('v'); if (e.op === '+' && (a.has('s') || b.has('s'))) return one('s');
        if (a.has('f') || b.has('f') || e.op === '/' && known) return a.has('i') && b.has('i') && e.op !== '/' ? new Set(['i', 'f']) : one('f'); return known ? one('i') : ANY;
      }
      case 'call': return call(e, F, say);
      default: return ANY;
    }
  }
  const holder = o => o.size === 1 && o.has('o'); // from spawnstruct: all its fields are the script's
  const only = (types, good, what, say) => { if (say) for (const t of types) if (t !== '?' && !good.includes(t) && (t !== 'o' || types.size === 1)) say(`${what} ${NAMES[t]}`); };
  function cond(e, F, say) { const s = ev(e, F, say); only(s, 'if', 'a condition that is', say); }
  function call(e, F, say) {
    if (e.obj) ev(e.obj, F, say); const args = e.args.map(a => ev(a, F, say)), b = e.fn && (e.fn.func !== undefined || e.fn.meth !== undefined), to = target(e, F);
    if (b) {
      const method = e.fn.meth !== undefined, name = method ? N.meths.name(e.fn.meth) : N.funcs.name(e.fn.func); if (name === 'spawnstruct') return one('o'); if (name === 'spawn') return one('e'); const r = RULES[(method ? '.' : '') + name]; if (!r) return ANY;
      if (say && !C.takes(r, args.length)) say(`${name} with ${args.length} arguments, it needs ${r[4] ? r[4].join(' or ') : r[0]}`);
      args.forEach((s, i) => { if (r[1][i]) only(s, r[1][i] + (r[1][i].includes('o') ? 'te' : ''), `${name}: argument ${i + 1} is`, say); });
      return r[3] === 'n' || !r[3] ? ANY : r[3].length === 1 && 'ifsv'.includes(r[3]) ? one(r[3]) : ANY;
    }
    if (e.fn && e.fn.ptr) { ev(e.fn.ptr, F, say); return ANY; } if (!to) return ANY;
    const G = fns.get(to), n = G ? G.f.params.length : params(to); if (say && n !== undefined && args.length > n) say(`${to} called with ${args.length} arguments, it has ${n}`);
    if (!G) return ANY; if (!say) G.f.params.forEach((p, i) => put(slot(G.vars, p.name ?? p.n), [...args[i] || 'u'].filter(t => t !== 'u' || !G.asks.has(p.name ?? p.n)))); // what the caller leaves out is undefined
    return e.mode ? one('u') : G.gives.size ? G.gives : ANY;
  }
  const set = (l, types, F, say) => {
    if (l.k === 'local') { if (!say) put(slot(F.vars, l.name ?? l.n), [...types].filter(t => t !== 'u')); return; }
    if (l.k === 'field') { const o = ev(l.obj, F, say), k = label(l.name), r = holder(o) ? null : field(k); if (r && r[0] === 'none') { if (say && o.has('e')) say(`.${k} can only be read`); } else if (r) { if (r[0]) only(types, r[0], `.${k} set to`, say); } else if (!say) put(slot(own, k), [...types].filter(t => t !== 'u')); return; }
    if (l.k === 'index') { ev(l.obj, F, say); only(ev(l.key, F, say), 'is', '[ ] with', say); if (!say && l.obj.k === 'local') put(slot(F.vars, l.obj.name ?? l.obj.n), ['t']); if (!say && l.obj.k === 'field') put(slot(own, label(l.obj.name)), ['t']); }
  };
  function body(list, F, say) { for (const s of list || []) stmt(s, F, say); }
  function stmt(s, F, say) {
    const go = x => ev(x, F, say), run = l => body(l, F, say);
    switch (s.t) {
      case 'expr': go(s.e); return; case 'assign': set(s.l, go(s.r), F, say); return; case 'inc': only(go(s.l), 'i', s.op + ' on', say); return;
      case 'if': cond(s.c, F, say); run(s.y); run(s.n); return; case 'while': case 'dowhile': cond(s.c, F, say); run(s.body); return;
      case 'for': if (s.init) stmt(s.init, F, say); if (s.c) cond(s.c, F, say); if (s.step) stmt(s.step, F, say); run(s.body); return;
      case 'foreach': only(go(s.arr), 't', 'foreach over', say); if (s.useKey) set(s.key, ANY, F, say); set(s.val, ANY, F, say); run(s.body); return;
      case 'switch': only(go(s.e), 'is', 'switch on', say); for (const c of s.cases) run(c.body); return;
      case 'return': if (!say) { F.leaves = true; put(F.gives, s.e ? go(s.e) : one('u')); } else if (s.e) go(s.e); return;
      case 'wait': only(go(s.e), 'if', 'wait with', say); return;
      case 'notify': case 'endon': case 'waittill': case 'waittillmatch': go(s.obj); only(go(s.ev), 's', s.t + ' with', say); (s.args || []).forEach(go); (s.vars || []).forEach(v => set(v, ANY, F, say)); return;
    }
  }
  const ends = list => { const s = (list || []).at(-1); return !!s && (s.t === 'return' || s.t === 'if' && s.n && s.n.length && ends(s.y) && ends(s.n) || s.t === 'for' && !s.c && !/"t":"break"/.test(JSON.stringify(s.body)) || s.t === 'while' && s.c.k === 'int' && s.c.v && !/"t":"break"/.test(JSON.stringify(s.body)) || s.t === 'switch' && s.cases.some(c => c.labels.some(l => l.kind === 'default')) && s.cases.every((c, i) => ends(c.body))); };
  for (const F of fns.values()) if (!ends(F.f.body)) F.gives.add('u');
  for (let n = 0; changed && n < 30; n++) { changed = false; for (const F of fns.values()) body(F.f.body, F, null); }
  for (const F of fns.values()) body(F.f.body, F, m => found.add(`${F.file}::${F.name}: ${m}`));
  return [...found];
}
module.exports = { read };
if (require.main !== module) return;

scene('What the game refuses is found in a line that nobody runs', () => {
  const at = (line, more = '') => read({ a: `f( x )\n{\n one = level.player;\n${line}\n}\nhalf()\n{\n return 0.5;\n}\nmaybe()\n{\n if ( level.y )\n  return 1;\n}\n${more}` }).map(l => l.slice(6)), bad = (what, line, part, more) => { const l = at(line, more); check(what, l.length === 1 && l[0].includes(part), l.join(' | ') || 'nothing found'); };
  bad('++ after a fraction was added', ' n = 0;\n n += 0.5;\n n++;', '++ on a number with a fraction'); bad('++ on what our own function gives back', ' n = half();\n n--;', '-- on a number with a fraction'); bad('++ on what clamp gives back', ' n = clamp( 3, 0, 9 );\n n++;', '++ on a number with a fraction'); bad('% on a division', ' n = ( 6 / 3 ) % 2;', '% with a number with a fraction');
  bad('a clip with a fraction', ' one setweaponammoclip( "usp", 7 * 0.5 );', 'setweaponammoclip: argument 2 is a number with a fraction'); bad('health with a fraction', ' one.health = 50.5;', '.health set to a number with a fraction'); bad('text as a condition', ' if ( one getcurrentweapon() )\n  f( 1 );', 'a condition that is text');
  bad('a function that sometimes gives nothing back', ' if ( maybe() )\n  f( 1 );', 'a condition that is undefined'); bad('too many arguments', ' f( 1, 2 );', 'called with 2 arguments, it has 1'); bad('an argument left out that the function needs', ' maybe();\n words();', 'settext: argument 1 is undefined', 'words( x )\n{\n level.line settext( x );\n}\n'); bad('too few for a command', ' one setorigin();', 'setorigin with 0 arguments'); bad('too many for a command', ' x = randomint( 1, 2 );', 'randomint with 2 arguments'); bad('a number in between that the game refuses', ' one linkto( level.car, "tag", ( 0, 0, 0 ) );', 'linkto with 3 arguments'); bad('text against a number', ' n = 5;\n if ( n == "5" )\n  f( 1 );', '== between'); bad('a whole vector where one number belongs', ' one setmovespeedscale( one.origin );', 'argument 1 is a vector');
  const spare = at(' n = 0;\n words();\n words( "a" );', 'words( x )\n{\n if ( isdefined( x ) )\n  level.line settext( x );\n}\n'); check('one that the function asks about may be left out', !spare.length, spare.join(' | '));
  const fine = at(' n = 0;\n n++;\n n += 1;\n one.health = int( 50.5 );\n one setweaponammoclip( "usp", int( 3.5 ) );\n if ( n % 2 == 0 && isdefined( maybe() ) )\n  f( n );'); check('and what is right is left alone', !fine.length, fine.join(' | '));
});
scene('Our scripts', () => {
  const scripts = Object.fromEntries(fs.readdirSync(SRC).filter(f => f.endsWith('.gsc')).map(f => ['maps/' + f.slice(0, -4), fs.readFileSync(path.join(SRC, f), 'utf8')])), known = new Map();
  const theirs = to => { const [file, name] = to.split('::'); if (!known.has(file)) { let t = null; try { t = T.source(file); } catch { } known.set(file, t && new Map(t.functions.map(f => [label(f.name), f.params.length]))); } return known.get(file)?.get(name); };
  const l = read(scripts, theirs); for (const m of l) check(m, false); check(`${Object.keys(scripts).length} scripts: nothing the game would refuse`, !l.length, l.length);
});
T.done();
