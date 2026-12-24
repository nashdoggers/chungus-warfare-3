'use strict';
// Compiled script -> source text that is known to compile back to the same instructions.
const N = require('./names.js');
const { decompile } = require('./decompile.js');
const { print } = require('./print.js');
const { parse } = require('./parse.js');
const { compile } = require('./compile.js');
const { toText, refText } = require('./asmtext.js');

// one text per function, without the placeholder bytes that the game overwrites at load
const shapes = script => toText(script).replace(/ ~[0-9a-f]+/g, '').split(/^(?=func )/m).filter(s => s.startsWith('func '));

function toSource(script, title) {
  N.needNames();
  const want = shapes(script), tree = decompile(script);
  let text, inexact = [], problem = null;
  for (let round = 0; round < 3; round++) {
    text = print(tree, title);
    inexact = [];
    try {
      const got = shapes(compile(parse(text)));
      if (got.length !== want.length) throw new Error('functions went missing');
      want.forEach((w, i) => { if (w !== got[i]) inexact.push(i); });
    } catch (e) { problem = e.message; inexact = want.map((_, i) => i); break; }
    if (!inexact.length) break;
    // first try: also write down the numbers of hidden loop variables; if that is not enough, say so in the text
    if (round === 0) for (const i of inexact) tree.functions[i].hints = true;
    else for (const i of inexact) tree.functions[i].exact = false;
  }
  return { text, functions: want.length, inexact: inexact.map(i => refText(script.functions[i].name)), problem };
}
module.exports = { toSource, shapes };
