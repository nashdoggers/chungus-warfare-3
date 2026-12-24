'use strict';
// GSC text -> syntax tree (the same tree decompile.js makes). Covers everything the original scripts use.
const N = require('./names.js');
const { unquote, floatBits } = require('./asmtext.js');
const { defaultOrder } = require('./print.js');

const LEX = /\s+|\/\/[^\n]*|\/\*@(order|vars|text)([\d\s]*)\*\/|\/\*[\s\S]*?\*\/|(\/#|#\/)|(#[a-z_]+)|((?:[A-Za-z_][\w]*[\\])*[A-Za-z_]\w*::|[A-Za-z_]\w*(?:\\\w+)*)|(0x[0-9a-fA-F]+|\d+\.?\d*(?:e[-+]?\d+)?|\.\d+(?:e[-+]?\d+)?)|(&?"(?:[^"\\]|\\.)*")|(\[\[|::|&&|\|\||<<=|>>=|<<|>>|[-+*\/%&|^=!<>]=|\+\+|--|[-+*\/%&|^=!<>~?:;,.(){}\[\]])/y;
function lex(text) {
  const out = []; let line = 1, asText = false; LEX.lastIndex = 0;
  while (LEX.lastIndex < text.length) {
    const at = LEX.lastIndex, m = LEX.exec(text);
    if (!m) throw new Error(`line ${line}: cannot read "${text.slice(at, at + 20).split('\n')[0]}"`);
    const [s, mark, list, dev, hash, word, number, str, sym] = m;
    const put = (t, v) => out.push({ t, v, line });
    if (mark === 'text') asText = true;
    else if (mark) put(mark, list.trim().split(/\s+/).map(Number));
    else if (dev) put('sym', dev); else if (hash) put('sym', hash); else if (word) { // names mean the same in upper and lower case; the game stores them in lower case
      put(word.endsWith('::') ? 'path' : 'word', word.toLowerCase()); out[out.length - 1].asText = asText; asText = false; }
    else if (number) put('num', number); else if (str) put(str[0] === '&' ? 'istr' : 'str', unquote(str[0] === '&' ? str.slice(1) : str));
    else if (sym) put('sym', sym);
    for (const c of s) if (c === '\n') line++;
  }
  out.push({ t: 'end', v: 'end of text', line });
  return out;
}

const PREC = [['||'], ['&&'], ['|'], ['^'], ['&'], ['==', '!='], ['<', '>', '<=', '>='], ['<<', '>>'], ['+', '-'], ['*', '/', '%']];
const ASSIGN = new Set(['=', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<=', '>>=']);
const WORDS = new Set(['self', 'level', 'game', 'anim', 'thisthread']);
const KEYWORDS = new Set(['if', 'else', 'while', 'do', 'for', 'foreach', 'in', 'switch', 'case', 'default', 'break', 'continue', 'return', 'wait', 'thread', 'childthread', 'call', 'undefined', 'true', 'false', ...WORDS]);
const ref = (s, asText) => { s = s.replace(/\\/g, '/'); if (asText) return { text: s }; const id = N.tokens.id(s); return id ? { id } : { text: s }; };

// options.include(path) -> list of function names in that script, for "#include" (optional)
// options.locals: names of functions that exist in the script this text will be put into
function parse(text, options = {}) {
  N.needNames();
  const tk = lex(text); let p = 0, hidden = 0;
  const fail = m => { throw new Error(`line ${tk[p].line}: ${m}`); };
  const is = v => tk[p].t === 'sym' && tk[p].v === v, word = v => tk[p].t === 'word' && tk[p].v === v;
  const eat = v => { if (is(v)) { p++; return true; } return false; };
  const need = v => { if (!eat(v)) fail(`expected "${v}", found "${tk[p].v}"`); };
  const name = () => { if (tk[p].t !== 'word' || tk[p].v.includes('\\')) fail(`name expected, found "${tk[p].v}"`); return tk[p++].v; };

  const nameRef = () => { const t = tk[p]; return ref(name(), t.asText); };

  // functions of this file first: calls need to know them
  const local = new Set((options.locals || []).map(s => s.toLowerCase()));
  for (let i = 0, d = 0; i < tk.length; i++) {
    if (tk[i].t === 'sym') { if ('{(['.includes(tk[i].v)) d++; else if (tk[i].v === '[[') d += 2; else if ('})]'.includes(tk[i].v)) d--; }
    else if (d === 0 && tk[i].t === 'word' && tk[i + 1].t === 'sym' && tk[i + 1].v === '(' && (tk[i - 1]?.v !== '#include')) local.add(tk[i].v.toLowerCase());
  }
  const included = new Map();

  function target(f, method, isRef) {
    const asText = tk[p - 1].asText, low = f.toLowerCase(), b = (method ? N.meths : N.funcs).id(low);
    if (!isRef && b !== undefined) return { [method ? 'meth' : 'func']: b };
    if (local.has(low)) return { local: ref(f, asText) };
    if (isRef) { const m = N.meths.id(low), g = N.funcs.id(low); if (g !== undefined) return { func: g }; if (m !== undefined) return { meth: m }; }
    if (included.has(low)) return { file: ref(included.get(low)), name: ref(f, tk[p - 1].asText) };
    const other = (method ? N.funcs : N.meths).id(low);
    fail(other !== undefined ? `${f} is a builtin that ${method ? 'takes no object in front' : 'needs an object in front, like "self ' + f + '()"'}` : `unknown function ${f}; write path\\file::${f} if it lives in another script`);
  }

  const list = end => { const a = []; if (eat(end)) return a; do a.push(expr()); while (eat(',')); need(end); return a; };
  const number = (s, neg) => {
    if (/^0x/i.test(s) || /^\d+$/.test(s)) { const v = Number(s) * (neg ? -1 : 1); if (v > 2147483647 || v < -2147483648) fail('number too large'); return { k: 'int', v: v || 0 }; }
    return { k: 'float', bits: floatBits(neg ? '-' + s : s) };
  };
  const bitsOf = e => e.k === 'float' ? e.bits : floatBits(String(e.v));

  function callTail(obj) { // after the object, if any: [thread|childthread|call] name( ... ) or [[ f ]]( ... )
    let mode = '';
    if (word('thread') || word('childthread') || word('call')) mode = tk[p++].v;
    if (eat('[[')) {
      const f = expr(); need(']'); need(']'); need('(');
      return { k: 'call', mode, obj, fn: { ptr: f }, args: list(')') };
    }
    let fn;
    if (mode === 'call') fail('"call" needs [[ ... ]]');
    if (tk[p].t === 'path') { const file = tk[p++].v.slice(0, -2); fn = { file: ref(file), name: nameRef() }; }
    else { const at = p, f = name(); fn = target(f, !!obj, false); if (mode && !fn.local && !fn.file) { p = at; fail('builtins cannot be threaded'); } }
    need('('); return { k: 'call', mode, obj, fn, args: list(')') };
  }
  const startsCall = () => (tk[p].t === 'word' && ((word('thread') || word('childthread') || word('call')) || (!KEYWORDS.has(tk[p].v) && tk[p + 1].t === 'sym' && tk[p + 1].v === '('))) || tk[p].t === 'path' || is('[[');

  function primary() {
    const t = tk[p];
    if (t.t === 'num') { p++; return number(t.v, false); }
    if (t.t === 'str') { p++; return { k: 'str', s: t.v }; }
    if (t.t === 'istr') { p++; return { k: 'istr', s: t.v }; }
    if (t.t === 'path') {
      const file = t.v.slice(0, -2);
      if (tk[p + 2].t === 'sym' && tk[p + 2].v === '(') return callTail(null);
      p++; return { k: 'fn', fn: { file: ref(file), name: nameRef() } };
    }
    if (is('[[')) return callTail(null);
    if (eat('::')) return { k: 'fn', fn: target(name(), false, true) };
    if (eat('#animtree')) return { k: 'tree' };
    if (eat('%')) return { k: 'anim', name: name() };
    if (eat('[')) return { k: 'array', list: list(']') };
    if (eat('(')) {
      const a = expr(); if (eat(')')) return a;
      need(','); const b = expr(); need(','); const c = expr(); need(')');
      if ([a, b, c].every(e => e.k === 'int' || e.k === 'float')) return { k: 'vec', bits: [a, b, c].map(bitsOf) };
      return { k: 'vector', x: a, y: b, z: c };
    }
    if (t.t !== 'word') fail(`unexpected "${t.v}"`);
    if (WORDS.has(t.v)) { p++; return { k: 'id', name: t.v }; }
    if (t.v === 'undefined') { p++; return { k: 'undef' }; }
    if (t.v === 'true' || t.v === 'false') { p++; return { k: 'int', v: t.v === 'true' ? 1 : 0 }; }
    if (startsCall()) return callTail(null);
    if (KEYWORDS.has(t.v)) fail(`unexpected "${t.v}"`);
    return { k: 'local', name: name() };
  }
  function postfix() {
    let e = primary();
    for (;;) {
      if (eat('.')) { const f = name(); e = f === 'size' ? { k: 'size', obj: e } : { k: 'field', obj: e, name: ref(f, tk[p - 1].asText) }; }
      else if (is('[')) { p++; const key = expr(); need(']'); e = { k: 'index', obj: e, key }; }
      else if (startsCall()) e = callTail(e);
      else return e;
    }
  }
  function unary() {
    if (eat('!')) return { k: 'not', e: unary() };
    if (eat('~')) return { k: 'compl', e: unary() };
    if (eat('-')) {
      if (tk[p].t === 'num') { const e = number(tk[p++].v, true); return e.k === 'int' && e.v === 0 ? { k: 'int', v: 0 } : e; }
      return { k: 'bin', op: '-', l: { k: 'int', v: 0 }, r: unary() };
    }
    return postfix();
  }
  function binary(n) {
    if (n === PREC.length) return unary();
    let l = binary(n + 1);
    while (tk[p].t === 'sym' && PREC[n].includes(tk[p].v)) { const op = tk[p++].v, r = binary(n + 1); l = op === '&&' ? { k: 'and', l, r } : op === '||' ? { k: 'or', l, r } : { k: 'bin', op, l, r }; }
    return l;
  }
  function expr() {
    const c = binary(0); if (!eat('?')) return c;
    const y = expr(); need(':'); return { k: 'tern', c, y, n: expr() };
  }

  const args = () => { need('('); return list(')'); };
  // assignment, ++/-- or a call, without the semicolon
  function simple() {
    const e = postfixOrEvent(); if (e.t) return e;
    if (is('++') || is('--')) { const op = tk[p++].v; return { t: 'inc', l: lvalue(e), op }; }
    if (tk[p].t === 'sym' && ASSIGN.has(tk[p].v)) {
      const op = tk[p++].v, r = expr(); lvalue(e);
      return { t: 'assign', l: e, r: op === '=' ? r : { k: 'bin', op: op.slice(0, -1), l: e, r } };
    }
    if (e.k !== 'call') fail('this has no effect: expected a call or an assignment');
    return { t: 'expr', e };
  }
  const lvalue = e => { if (!['local', 'field', 'index'].includes(e.k)) fail('this cannot be assigned to'); return e; };
  function postfixOrEvent() {
    let e = primary();
    for (;;) {
      if (eat('.')) { const f = name(); e = f === 'size' ? { k: 'size', obj: e } : { k: 'field', obj: e, name: ref(f, tk[p - 1].asText) }; }
      else if (is('[')) { p++; const key = expr(); need(']'); e = { k: 'index', obj: e, key }; }
      else if (tk[p].t === 'word' && /^(waittill|waittillmatch|notify|endon)$/.test(tk[p].v) && tk[p + 1].v === '(') {
        const t = tk[p++].v, a = args(); if (!a.length) fail(`${t} needs an event name`);
        if (t === 'endon') return { t, obj: e, ev: a[0] };
        if (t === 'waittill') { if (a.slice(1).some(v => v.k !== 'local')) fail('waittill can only fill plain variables'); return { t, obj: e, ev: a[0], vars: a.slice(1) }; }
        return { t, obj: e, ev: a[0], args: a.slice(1) };
      } else if (startsCall()) e = callTail(e);
      else return e;
    }
  }

  const block = () => { if (!eat('{')) return [statement()].filter(Boolean); const out = []; while (!eat('}')) { if (tk[p].t === 'end') fail('"}" missing'); const s = statement(); if (s) out.push(s); } return out; };
  const paren = () => { need('('); const e = expr(); need(')'); return e; };
  const alwaysTrue = c => { if (c.k === 'int' && c.v === 0) fail('a loop that never runs'); return c; };
  function statement() {
    const t = tk[p];
    if (eat(';')) return null;
    if (is('{')) fail('a bare { } block is not supported');
    if (eat('/#')) { const body = []; while (!eat('#/')) { const s = statement(); if (s) body.push(s); } return { t: 'dev', body }; }
    if (t.t === 'word') switch (t.v) {
      case 'if': { p++; const c = paren(), y = block(); let n = null; if (word('else')) { p++; n = block(); } return { t: 'if', c, y, n }; }
      case 'while': { p++; const c = alwaysTrue(paren()); return { t: 'while', c, body: block() }; }
      case 'do': { p++; const body = block(); if (!word('while')) fail('"while" expected'); p++; const c = alwaysTrue(paren()); need(';'); return { t: 'dowhile', c, body }; }
      case 'for': {
        p++; need('('); const init = is(';') ? null : simple(); need(';');
        const c = is(';') ? null : alwaysTrue(expr()); need(';');
        const step = is(')') ? null : simple(); need(')');
        return { t: 'for', init, c, step, body: block() };
      }
      case 'foreach': {
        p++; need('('); let key = null, val = postfix(); lvalue(val);
        if (eat(',')) { key = val; if (key.k !== 'local') fail('the key must be a plain variable'); val = postfix(); lvalue(val); }
        if (!word('in')) fail('"in" expected'); p++;
        const arr = expr(); need(')'); const u = ++hidden, v = tk[p].t === 'vars' ? tk[p++].v : null;
        const own = (i, what) => v ? { k: 'local', n: v[i] } : { k: 'local', name: `(${what} ${u})` };
        return { t: 'foreach', arr, tmp: own(0, 'list'), key: key || own(1, 'key'), useKey: !!key, val, body: block() };
      }
      case 'switch': {
        p++; const e = paren(), order = tk[p].t === 'order' ? tk[p++].v : null, cases = []; need('{');
        while (!eat('}')) {
          const labels = [];
          while (word('case') || word('default')) {
            if (tk[p++].v === 'default') labels.push({ kind: 'default' });
            else if (tk[p].t === 'str') labels.push({ kind: 'str', s: tk[p++].v });
            else { const neg = eat('-'); if (tk[p].t !== 'num') fail('case needs a number or text'); const v = number(tk[p++].v, neg); if (v.k !== 'int') fail('case needs a whole number'); labels.push({ kind: 'int', v: v.v }); }
            need(':');
          }
          if (!labels.length) fail('"case" expected');
          const body = []; while (!word('case') && !word('default') && !is('}')) { const s = statement(); if (s) body.push(s); }
          cases.push({ labels, body });
        }
        const rows = cases.flatMap(c => c.labels), out = { t: 'switch', e, cases };
        const seen = new Set(rows.map(r => r.kind + (r.v ?? r.s ?? ''))); if (seen.size !== rows.length) fail('the same case twice');
        out.table = order && order.length === rows.length && new Set(order).size === rows.length && order.every(i => rows[i]) ? order.map(i => rows[i]) : defaultOrder(rows);
        return out;
      }
      case 'break': case 'continue': p++; need(';'); return { t: t.v };
      case 'return': { p++; const e = is(';') ? null : expr(); need(';'); return { t: 'return', e }; }
      case 'wait': { p++; const e = expr(); need(';'); return { t: 'wait', e }; }
      case 'waittillframeend': p++; need(';'); return { t: 'waittillframeend' };
    }
    const s = simple(); need(';'); return s;
  }

  const tree = { functions: [] }, defined = new Set(); let animtree = null;
  while (tk[p].t !== 'end') {
    if (eat('#using_animtree')) { need('('); if (tk[p].t !== 'str') fail('tree name in quotes expected'); animtree = tk[p++].v; need(')'); need(';'); continue; }
    if (eat('#include')) {
      if (tk[p].t !== 'word') fail('path expected'); const path = tk[p++].v; need(';');
      const fns = options.include && options.include(path.replace(/\\/g, '/')); if (!fns) fail(`cannot look inside ${path}; write ${path}::function instead`);
      for (const f of fns) if (!included.has(f.toLowerCase())) included.set(f.toLowerCase(), path);
      continue;
    }
    if (tk[p].t === 'num' ) fail('function name expected');
    const f = { name: nameRef(), params: [], animtree }; animtree = null; need('(');
    if (!eat(')')) { do f.params.push({ k: 'local', name: name() }); while (eat(',')); need(')'); }
    const id = JSON.stringify(f.name); if (defined.has(id)) fail('this function is defined twice'); defined.add(id);
    if (!is('{')) fail('"{" expected'); f.body = block(); tree.functions.push(f);
  }
  return tree;
}
module.exports = { parse, lex };
