'use strict';
// Read and change the compiled mission scripts of MW3 (IW5), 64-bit PC build. Run without arguments for help.
const fs = require('fs'), path = require('path');
const S = require('./script.js');
const { toText, fromText } = require('./asmtext.js');
const { print } = require('./print.js');
const { parse } = require('./parse.js');
const { compile } = require('./compile.js');
const { toSource, shapes } = require('./source.js');
const P = require('./patch.js');
const N = require('./names.js');

const HELP = `node tools/gsc/gsc.js <command>       (scripts are .gscbin files from "tools/ff/ff.js extract")
  list <in>                                 functions and their sizes
  decompile <in> [out.gsc] [--func NAME]    readable source
  compile <in.gsc> <out.gscbin> --name N    source to script; N is the name the script has in the game
  disasm <in> [out.asm] [--func NAME]       exact instruction list
  asm <in.asm> <out.gscbin> --name N        instruction list to script
  replace <in> <new.gsc|new.asm> <out.gscbin> [--keep NAME=OLDNAME]...
                                            put the functions of the second file into the script: same name = replaced,
                                            new name = added; --keep leaves the old one callable under another name
  insert <in> <function> <start|end|LABEL> "<statements>" <out.gscbin>
                                            run statements at the start, before every way out, or at a label
  verify <folder or file>...                round trips over every script found, with numbers
  find <text> <folder or file>...           which functions mention a name or text
Options: --asm: the text given to "insert" is assembly`;

function die(m) { console.error('error: ' + m); process.exit(1); }
const argv = process.argv.slice(2), opt = {}, keep = {}, rest = [];
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === '--keep') { const [a, b] = (argv[++i] || '').split('='); if (!b) die('--keep NAME=OLDNAME'); keep[a] = b; }
  else if (argv[i] === '--asm') opt.asm = true;
  else if (/^--(name|func)$/.test(argv[i])) opt[argv[i].slice(2)] = argv[++i];
  else if (/^--/.test(argv[i])) die('unknown option ' + argv[i]);
  else rest.push(argv[i]);
}
const cmd = rest.shift();

const titleOf = (name, file) => { const n = name || path.basename(file); return /^\d+$/.test(n) && N.tokens.byId.has(+n) ? `${n} = ${N.tokens.name(+n)}` : n; };
function output(file, data) {
  if (!file) { process.stdout.write(data); return; }
  const full = path.resolve(file);
  if (/[\\/]steamapps[\\/]/i.test(full)) die('refusing to write inside a Steam library');
  fs.mkdirSync(path.dirname(full), { recursive: true }); fs.writeFileSync(full, data);
}
// Write a script and read it back before calling it done.
function save(file, name, script, old) {
  if (!file) die('output file missing');
  if (!name) die('give the script name the game uses with --name');
  const { code, strings } = S.close(script), b = S.pack(name, code, strings, old && old.packed ? old : null);
  const back = S.unpack(b), again = S.close(S.open(back));
  if (!again.code.equals(code) || !again.strings.equals(strings)) die('internal: the new script does not read back');
  output(file, b);
  console.log(`wrote ${file}: ${script.functions.length} functions, ${code.length} code bytes, ${strings.length} text bytes`);
}
const only = (script, name) => { const f = P.find(script, name); if (!f) die(`no function ${name}`); return script.functions.indexOf(f); };

function* scripts(places) {
  const walk = function* (p) {
    if (fs.statSync(p).isDirectory()) { for (const e of fs.readdirSync(p).sort()) yield* walk(path.join(p, e)); } else if (/\.gscbin$/i.test(p)) yield p;
  };
  for (const p of places) if (fs.existsSync(p)) yield* walk(p); else die(`${p} does not exist`);
}

const COMMANDS = {
  list([file]) {
    const s = S.open(S.load(file));
    for (const f of s.functions) console.log(String(f.size).padStart(6), P.show(f.name));
  },
  disasm([file, out]) {
    const raw = S.load(file), s = S.open(raw), text = toText(s);
    if (opt.func) return output(out, text.split(/^(?=func )/m).filter(t => t.startsWith('func '))[only(s, opt.func)]);
    output(out, `; ${titleOf(raw.name, file)}\n${text}`);
  },
  asm([file, out]) { save(out, opt.name, fromText(fs.readFileSync(file, 'utf8'))); },
  decompile([file, out]) {
    const raw = S.load(file), s = S.open(raw), r = toSource(s, titleOf(raw.name, file));
    if (r.problem) console.error(`note: ${r.problem}`);
    if (r.inexact.length) console.error(`note: ${r.inexact.length} of ${r.functions} functions do not compile back to the same instructions: ${r.inexact.join(', ')}`);
    if (!opt.func) return output(out, r.text);
    const tree = parse(r.text); tree.functions = [tree.functions[only(s, opt.func)]]; output(out, print(tree));
  },
  compile([file, out]) { save(out, opt.name, compile(parse(fs.readFileSync(file, 'utf8')))); },
  replace([file, change, out]) {
    const raw = S.load(file), s = S.open(raw);
    for (const l of P.replaceFunctions(s, fs.readFileSync(change, 'utf8'), { kind: /\.asm$/i.test(change) ? 'asm' : 'gsc', keep })) console.log(l);
    save(out, opt.name || raw.name, s, raw);
  },
  insert([file, name, where, text, out]) {
    const raw = S.load(file), s = S.open(raw), n = P.insert(s, name, where, text, { kind: opt.asm ? 'asm' : 'gsc' });
    console.log(`inserted at ${n} place${n === 1 ? '' : 's'} in ${name}`); save(out, opt.name || raw.name, s, raw);
  },
  find([text, ...places]) {
    const t = text.toLowerCase();
    for (const f of scripts(places)) {
      const raw = S.load(f), s = S.open(raw); if (!s.functions.length) continue;
      shapes(s).forEach((x, i) => { const n = x.toLowerCase().split(t).length - 1; if (n) console.log(`${path.basename(path.resolve(f).slice(0, -raw.name.length - 8))}: ${titleOf(raw.name, f)} :: ${P.show(s.functions[i].name)} (${n})`); });
    }
  },
  verify(places) {
    const c = { scripts: 0, bytes: 0, text: 0, source: 0, functions: 0, sameFunctions: 0, empty: 0 }, bad = [];
    for (const f of scripts(places)) {
      c.scripts++;
      try {
        const raw = S.load(f), same = r => r.code.equals(raw.code) && r.strings.equals(raw.strings);
        const s = S.open(raw); if (s.empty) c.empty++;
        if (same(S.close(s))) c.bytes++; else bad.push(`${f}: bytes`);
        const t = s.empty ? s : fromText(toText(s));
        if (same(S.close(t))) c.text++; else bad.push(`${f}: text`);
        const r = s.empty ? { functions: 0, inexact: [] } : toSource(s);
        c.functions += r.functions; c.sameFunctions += r.functions - r.inexact.length;
        if (!r.inexact.length) c.source++; else bad.push(`${f}: source, ${r.inexact.length} functions ${r.problem || ''}`);
      } catch (e) { bad.push(`${f}: ${e.message}`); }
    }
    console.log(`scripts ${c.scripts} (${c.empty} empty)
instructions -> bytes, same as the game's file: ${c.bytes}/${c.scripts}
instruction text -> bytes, same as the game's file: ${c.text}/${c.scripts}
source -> instructions, all functions the same: ${c.source}/${c.scripts} scripts, ${c.sameFunctions}/${c.functions} functions
  (source leaves out placeholder bytes that the game overwrites while loading)`);
    for (const b of bad.slice(0, 20)) console.log('  ' + b);
    if (bad.length) process.exitCode = 1;
  },
};
if (!COMMANDS[cmd] || !rest.length) { console.log(HELP); process.exit(cmd ? 1 : 0); }
try { COMMANDS[cmd](rest); } catch (e) { if (process.env.GSC_DEBUG) throw e; die(e.message); }
