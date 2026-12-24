'use strict';
// Syntax tree -> GSC text.
const N = require('./names.js');
const { quote, floatText } = require('./asmtext.js');
const LEVEL = { '|': 3, '^': 4, '&': 5, '==': 6, '!=': 6, '<': 7, '>': 7, '<=': 7, '>=': 7, '<<': 8, '>>': 8, '+': 9, '-': 9, '*': 10, '/': 10, '%': 10 };
// A few names are stored as text although the game also has a number for them; the mark keeps that.
const name = r => r.id ? N.tokens.name(r.id) : N.tokens.id(r.text) !== undefined ? '/*@text*/' + r.text : r.text;
const file = r => name(r).replace(/\//g, '\\');
const local = v => v.name ?? 'var_' + v.n;
let hints = false; // also write the numbers of hidden loop variables
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const num = h => floatText(h).replace(/\.0$/, '');

function level(e) {
  switch (e.k) {
    case 'tern': return 0; case 'or': return 1; case 'and': return 2;
    case 'bin': return e.op === '-' && e.l.k === 'int' && e.l.v === 0 && !literal(e.r) ? 11 : LEVEL[e.op];
    case 'not': case 'compl': return 11;
    case 'int': return e.v < 0 ? 11 : 13;
    case 'float': return floatText(e.bits)[0] === '-' ? 11 : 13;
    case 'call': return e.obj || e.mode ? 11.5 : 13;
    default: return 13;
  }
}
const literal = e => e.k === 'int' || e.k === 'float';
const wrap = (e, min) => level(e) < min ? `( ${expr(e)} )` : expr(e);
const args = l => l.length ? `( ${l.map(expr).join(', ')} )` : '()';

function callee(f) {
  if (f.ptr) return `[[ ${expr(f.ptr)} ]]`;
  if (f.local) return name(f.local);
  if (f.file) return `${file(f.file)}::${name(f.name)}`;
  return f.func !== undefined ? N.funcs.name(f.func) : N.meths.name(f.meth);
}
function expr(e) {
  switch (e.k) {
    case 'int': return String(e.v);
    case 'float': return floatText(e.bits);
    case 'vec': return `( ${e.bits.map(num).join(', ')} )`;
    case 'vector': return `( ${expr(e.x)}, ${expr(e.y)}, ${expr(e.z)} )`;
    case 'str': return quote(e.s);
    case 'istr': return '&' + quote(e.s);
    case 'undef': return 'undefined';
    case 'anim': return '%' + e.name;
    case 'tree': return '#animtree';
    case 'id': return e.name;
    case 'local': return local(e);
    case 'field': return `${wrap(e.obj, 12)}.${name(e.name)}`;
    case 'size': return `${wrap(e.obj, 12)}.size`;
    case 'index': return `${wrap(e.obj, 12)}[${expr(e.key)}]`;
    case 'array': return e.list.length ? `[ ${e.list.map(expr).join(', ')} ]` : '[]';
    case 'fn': return e.fn.file ? callee(e.fn) : '::' + callee(e.fn);
    case 'not': return '!' + wrap(e.e, 11);
    case 'compl': return '~' + wrap(e.e, 11);
    case 'and': return `${wrap(e.l, 2)} && ${wrap(e.r, 3)}`;
    case 'or': return `${wrap(e.l, 1)} || ${wrap(e.r, 2)}`;
    case 'tern': return `${wrap(e.c, 1)} ? ${wrap(e.y, 1)} : ${wrap(e.n, 1)}`;
    case 'bin': {
      const p = LEVEL[e.op];
      if (level(e) === 11) return '-' + wrap(e.r, 11.2);
      return `${wrap(e.l, p)} ${e.op} ${wrap(e.r, p + 1)}`;
    }
    case 'call': return (e.obj ? wrap(e.obj, 12) + ' ' : '') + (e.mode ? e.mode + ' ' : '') + callee(e.fn) + args(e.args);
  }
  throw new Error('cannot print ' + e.k);
}

const cond = c => `( ${expr(c)} )`;
function assign(x) {
  if (x.t === 'inc') return expr(x.l) + x.op;
  if (x.r.k === 'bin' && same(x.r.l, x.l)) return `${expr(x.l)} ${x.r.op}= ${expr(x.r.r)}`;
  return `${expr(x.l)} = ${expr(x.r)}`;
}
function block(list, d, out) {
  const pad = '    '.repeat(d);
  out.push(pad + '{'); stmts(list, d + 1, out); out.push(pad + '}');
}
// A lone simple statement goes without braces. Never a lone "if": a following "else" would attach to it.
function body(list, d, out) {
  if (list.length === 1 && !/^(if|dev|switch|for|foreach|while|dowhile)$/.test(list[0].t)) stmts(list, d + 1, out); else block(list, d, out);
}
function stmts(list, d, out) {
  const pad = '    '.repeat(d), put = s => out.push(pad + s);
  list.forEach((x, i) => {
    const big = /^(if|for|foreach|while|dowhile|switch)$/.test(x.t);
    if (big && i && out[out.length - 1].trim() !== '') out.push('');
    switch (x.t) {
      case 'expr': put(expr(x.e) + ';'); break;
      case 'assign': case 'inc': put(assign(x) + ';'); break;
      case 'wait': put(`wait ${literal(x.e) ? expr(x.e) : cond(x.e)};`); break;
      case 'waittillframeend': put('waittillframeend;'); break;
      case 'endon': put(`${wrap(x.obj, 12)} endon( ${expr(x.ev)} );`); break;
      case 'notify': put(`${wrap(x.obj, 12)} notify( ${[x.ev, ...x.args].map(expr).join(', ')} );`); break;
      case 'waittill': put(`${wrap(x.obj, 12)} waittill( ${[expr(x.ev), ...x.vars.map(local)].join(', ')} );`); break;
      case 'waittillmatch': put(`${wrap(x.obj, 12)} waittillmatch( ${[x.ev, ...x.args].map(expr).join(', ')} );`); break;
      case 'return': put(x.e ? `return ${expr(x.e)};` : 'return;'); break;
      case 'break': case 'continue': put(x.t + ';'); break;
      case 'dev': if (x.body.length) { put('/#'); stmts(x.body, d, out); put('#/'); } else put('/# #/'); break;
      case 'if': {
        let cur = x, head = 'if ';
        for (;;) {
          put(head + cond(cur.c)); body(cur.y, d, out);
          if (!cur.n) break;
          if (cur.n.length === 1 && cur.n[0].t === 'if') { cur = cur.n[0]; head = 'else if '; continue; }
          put('else'); body(cur.n, d, out); break;
        }
        break;
      }
      case 'while': put('while ' + cond(x.c)); body(x.body, d, out); break;
      case 'dowhile': put('do'); block(x.body, d, out); put(`while ${cond(x.c)};`); break;
      case 'for': put(`for ( ${x.init ? assign(x.init) : ''}; ${x.c ? expr(x.c) : ''}; ${x.step ? x.step.t === 'expr' ? expr(x.step.e) : assign(x.step) : ''} )`.replace('( ; ; )', '(;;)')); body(x.body, d, out); break;
      case 'foreach': put(`foreach ( ${x.useKey ? local(x.key) + ', ' : ''}${expr(x.val)} in ${expr(x.arr)} )${hints && x.tmp.n !== undefined ? ` /*@vars ${x.tmp.n} ${x.key.n}*/` : ''}`); body(x.body, d, out); break;
      case 'switch': {
        const key = l => l.kind + (l.v ?? l.s ?? ''), rows = x.cases.flatMap(c => c.labels);
        const plain = defaultOrder(rows).map(key), real = (x.table || rows).map(key);
        put('switch ' + cond(x.e) + (x.table && !same(plain, real) ? ` /*@order ${real.map(k => rows.findIndex(r => key(r) === k)).join(' ')}*/` : ''));
        put('{');
        for (const c of x.cases) {
          for (const l of c.labels) put('    ' + (l.kind === 'default' ? 'default:' : `case ${l.kind === 'str' ? quote(l.s) : l.v}:`));
          stmts(c.body, d + 2, out);
        }
        put('}'); break;
      }
      default: throw new Error('cannot print ' + x.t);
    }
    if (big && i < list.length - 1) out.push('');
  });
}
// How the original compiler orders a switch table: numbers from high to low, texts as written, default last.
function defaultOrder(rows) {
  return rows.filter(r => r.kind !== 'default').sort((a, b) => a.kind === 'int' && b.kind === 'int' ? b.v - a.v : 0).concat(rows.filter(r => r.kind === 'default'));
}

function trees(x, found = []) { // animation trees named inside a function
  if (x && typeof x === 'object') { if ((x.k === 'anim' || x.k === 'tree') && x.tree) found.push(x.tree); for (const k in x) if (k !== 'fn') trees(x[k], found); else trees(x.fn.ptr, found); }
  return found;
}
function functionText(f, out = []) {
  hints = !!f.hints;
  for (const t of trees(f.body)) out.push(`#using_animtree( ${quote(t)} );`, '');
  out.push(`${name(f.name)}${f.params.length ? `( ${f.params.map(local).join(', ')} )` : '()'}`);
  block(f.body, 0, out); out.push(''); hints = false;
  return out;
}
function print(tree, title) {
  const out = [];
  if (title) out.push(`// ${title}`, '// Decompiled by tools/gsc. Local variable names are not stored in the game.', '');
  for (const f of tree.functions) {
    if (f.failed) { out.push(`// ${name(f.name)}: could not be decompiled (${f.failed})`, ''); continue; }
    if (f.exact === false) out.push('// note: this one does not compile back to exactly the same instructions');
    functionText(f, out);
  }
  return out.join('\n');
}
module.exports = { print, functionText, expr, defaultOrder, name };
