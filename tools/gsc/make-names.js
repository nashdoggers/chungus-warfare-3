'use strict';
// Build local/gsc-names.json: names for token ids, builtin functions and builtin methods.
// The ids are facts about the game; the names were worked out by the gsc-tool project (github.com/xensik/gsc-tool,
// GPL-3.0). The list is fetched as text with `gh api` and kept in local/, never committed.
//   node tools/gsc/make-names.js [folder with the three saved source texts]
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const REF = 'main', DIR = 'src/gsc/engine/iw5_pc_';
const from = process.argv[2];
const text = part => from
  ? fs.readFileSync(path.join(from, `src_gsc_engine_iw5_pc_${part}.cpp`), 'utf8')
  : execFileSync('gh', ['api', `repos/xensik/gsc-tool/contents/${DIR}${part}.cpp?ref=${REF}`, '-H', 'Accept: application/vnd.github.raw'], { encoding: 'utf8', maxBuffer: 1 << 26 });
const grab = part => {
  const m = {};
  for (const line of text(part).split('\n')) {
    const r = /^\s*\{\s*0x([0-9A-Fa-f]+),\s*"((?:[^"\\]|\\.)*)"\s*\}/.exec(line);
    if (r && r[2]) m[parseInt(r[1], 16)] = r[2].replace(/\\(.)/g, '$1');
  }
  return m;
};
const out = { source: 'github.com/xensik/gsc-tool (GPL-3.0), facts only', tokens: grab('token'), funcs: grab('func'), meths: grab('meth') };
const file = path.join(__dirname, '../../local/gsc-names.json');
fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(out));
console.log('tokens', Object.keys(out.tokens).length, 'functions', Object.keys(out.funcs).length, 'methods', Object.keys(out.meths).length);
