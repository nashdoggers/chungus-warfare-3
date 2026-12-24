'use strict';
// Id <-> name tables. Works without them too: unknown ids print as _id_1a2b, _func_1a2b, _meth_1a2b.
const fs = require('fs'), path = require('path');
const file = process.env.GSC_NAMES || path.join(__dirname, '../../local/gsc-names.json');
let raw = { tokens: {}, funcs: {}, meths: {} };
try { raw = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { console.error(`(no name table at ${file}: run tools/gsc/make-names.js; showing ids)`); }
const PLAIN = /^[A-Za-z0-9_\/\\.$][A-Za-z0-9_\/\\.$-]*$/;
function table(map, prefix) {
  const byId = new Map(), byName = new Map();
  for (const [id, name] of Object.entries(map)) byId.set(+id, name);
  for (const [id, name] of byId) if (!byName.has(name)) byName.set(name, id);
  const re = new RegExp(`^${prefix}([0-9a-fA-F]+)$`);
  return {
    byId, byName,
    // name that turns back into the same id, or the raw form
    name: id => { const n = byId.get(id); return n !== undefined && PLAIN.test(n) && !re.test(n) && byName.get(n) === id ? n : prefix + id.toString(16).padStart(4, '0'); },
    id: name => { const m = re.exec(name); return m ? parseInt(m[1], 16) : byName.get(name); },
  };
}
// Source needs the names: the decompiler recognises loops by the builtins they call.
const needNames = () => { if (!Object.keys(raw.tokens).length) throw new Error('source text needs the name table: run node tools/gsc/make-names.js (assembly text works without it)'); };
module.exports = { needNames, tokens: table(raw.tokens, '_id_'), funcs: table(raw.funcs, '_func_'), meths: table(raw.meths, '_meth_'), PLAIN };
