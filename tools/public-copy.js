'use strict';
// Makes the folder for a public repository, build/public-repo, and looks for what must not be in it. It publishes nothing.
//   node tools/public-copy.js [--no-logo] [--kit [folder]] [--game <folder>] [--no-try]
//   node tools/public-copy.js --self-test      the checks on a small folder with planted mistakes
//   --no-logo   without the group's logo and its icon (src/launcher/logo.png, launcher.ico). build.cmd then always makes the public launcher
//   --kit       README.md, LICENSE, KNOWN-ISSUES.md and .github from the release kit (default: local/notes/release/kit) instead of ours.
//               Marks that are still open there ([FILL: ...], [owner decides: ...], <!-- ... -->) count as a finding
//   --game      a folder with the game's files for the try, only read (default: copy A of local/game.json)
//   --no-try    only copy and look
// It takes what git would take: the tracked files, as they are on the disk, and the new ones. LEAVE_OUT stays here.
// Then the try: the copy has to work alone, so its tools, tests and scripts run in a second folder, build/public-try.
// Exit code 0: nothing found. 1: at least one finding. A finding names the file and the line, never the private word itself.
//
// The private words are in local/private-words.txt, which is never committed: one per line, "=" in front for a whole word, "#" for a note.
const fs = require('fs'), path = require('path'), os = require('os');
const { spawnSync } = require('child_process');
const ROOT = path.join(__dirname, '..'), at = (...p) => path.join(ROOT, ...p);
const WORDS = at('local', 'private-words.txt');

// Research on the game itself, notes on other mods, and old copies of tools.
const LEAVE_OUT = [/^docs\/re\//, /^docs\/blueprint\//, /^tools\/re\//, /^MW3-COOP-NOTES\.md$/, /^tools\/zz-/, /^local\//, /^build\//];
const LOGO = ['src/launcher/logo.png', 'src/launcher/launcher.ico'];
const FROM_KIT = ['README.md', 'LICENSE', 'KNOWN-ISSUES.md', '.github/'];

// ---- what must not be in it ---------------------------------------------------------------------

const KINDS = /(^|\/)(\.gitignore|LICENSE)$|\.(md|txt|js|json|jsonl|csv|yml|c|h|asm|def|rc|manifest|cmd|gsc|gscbin|png|ico)$/i;
const GAME = [[/^MZ/, 'a program or DLL'], [/^IWff/, 'a level file of the game'], [/^PK\x03\x04/, 'an archive (zip, iwd)'], [/^BIK|^KB2/, 'a film'], [/^IWi/, 'a picture of the game'], [/^(OggS|RIFF|ID3)/, 'a sound'], [/^PAK/, 'an archive']];
const home = a => a[0] === 10 || a[0] === 127 || a[0] === 0 || a[0] >= 224 || (a[0] === 192 && a[1] === 168) || (a[0] === 172 && a[1] > 15 && a[1] < 32) || (a[0] === 169 && a[1] === 254);
const example = a => ['192.0.2', '198.51.100', '203.0.113'].includes(a.slice(0, 3).join('.')) || /^1\.2\.3\.4$|\.1\.2\.3$/.test(a.join('.')); // for documents and tests
const PATTERNS = [
  ['an e-mail address', /[A-Za-z0-9._%+-]{2,}@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g, m => !/@(example\.(com|org)|users\.noreply\.github\.com)$/i.test(m)],
  ['the folder of a Windows user', /(?<![A-Za-z])([A-Za-z]:|\/[a-z])[\\/]{1,4}Users[\\/]{1,4}(?!Public\b)[A-Za-z0-9]/gi],
  ['a Steam id', /(?<!\d)7656119\d{10}(?!\d)|\[U:1:\d+\]|STEAM_[01]:[01]:\d+|userdata[\\/]{1,4}\d{4,}/g, m => !/^76561190{4,}|^76561197960265728$/.test(m)],
  ['an address on the internet', /(?<![\d.]|version=")(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(?![\d.])/g, m => { const a = m.split('.').map(Number); return a.every(x => x < 256) && !home(a) && !example(a); }],
  ['a key or token', /\b(gh[pousr]_[A-Za-z0-9]{20,}|github_pat_\w{20,}|sk-[A-Za-z0-9_-]{20,}|AKIA[0-9A-Z]{16}|xox[abp]-[\w-]{10,}|AIza[\w-]{30,})|-----BEGIN [A-Z ]*PRIVATE KEY/g],
  ['the name of a PC', /\b(DESKTOP|LAPTOP)-[A-Z0-9]{5,}/g],
];

function readWords(text) {
  return text.split(/\r?\n/).map((l, i) => [l.trim(), i + 1]).filter(([l]) => l && !l.startsWith('#')).map(([l, line]) => {
    const whole = l.startsWith('='), w = (whole ? l.slice(1) : l).toLowerCase(), edge = '[a-z0-9_]';
    const safe = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return { line, re: new RegExp(whole ? `(?<!${edge})${safe}(?!${edge})` : /^\d/.test(w) ? `(?<![\\d.])${safe}` : safe, 'i') };
  });
}

// The compressed part of a PNG is noise. What is left are its texts: who made it, with what, and when.
function withoutPixels(b) {
  if (b.toString('latin1', 1, 4) !== 'PNG') return b;
  const parts = [];
  for (let p = 8; p + 12 <= b.length;) { const n = b.readUInt32BE(p); if (b.toString('latin1', p + 4, p + 8) !== 'IDAT') parts.push(b.subarray(p + 4, p + 8 + n)); p += 12 + n; }
  return Buffer.concat(parts);
}

// The texts of a compiled script are packed: in the file as it lies there nobody finds a word.
const unpacked = b => { try { return require('./gsc/script.js').unpack(b).strings.toString('latin1'); } catch { return null; } };

// The name of a heading in a link, as GitHub makes it.
const anchor = h => h.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').trim().toLowerCase().replace(/[^\p{L}\p{N}_ -]/gu, '').replace(/ /g, '-');
const anchors = text => { const seen = {}; return text.replace(/^```[\s\S]*?^```/gm, '').split(/\r?\n/).filter(l => /^#{1,6} /.test(l)).map(l => { const a = anchor(l.replace(/^#+ /, '')), n = seen[a] = (seen[a] ?? -1) + 1; return n ? `${a}-${n}` : a; }); };

// Everything that is wrong with the files (paths with "/") in dir.
function look(dir, files, words, { kit = [] } = {}) {
  const found = [], note = (f, line, what) => found.push(`${f}${line ? ':' + line : ''}: ${what}`), has = new Set(files), read = f => fs.readFileSync(path.join(dir, f));
  let mentions = 0, said = false;
  for (const f of files) {
    const b = read(f), start = b.toString('latin1', 0, 8), binary = b.includes(0);
    if (!KINDS.test(f)) note(f, 0, 'a kind of file that is not expected here');
    for (const [re, what] of GAME) if (re.test(start)) note(f, 0, what);
    if (/\.gscbin$/.test(f) && !has.has(f.replace('content/scripts/', 'content/src/').replace(/bin$/, ''))) note(f, 0, 'a compiled script without a source of ours');
    const texts = /\.gscbin$/.test(f) ? unpacked(b) : ''; if (texts === null) note(f, 0, 'a compiled script that cannot be unpacked, so nobody has looked into it');
    if (b.length > 3e6) note(f, 0, `very large (${b.length} bytes)`);
    for (const w of words) if (w.re.test(f)) note(f, 0, `its name has the private word in line ${w.line} of the list`);
    const lines = binary ? [withoutPixels(b).toString('latin1'), b.toString('utf16le'), b.subarray(1).toString('utf16le'), texts || ''] : b.toString('utf8').split(/\r?\n/);
    lines.forEach((l, i) => {
      const line = binary ? 0 : i + 1;
      for (const w of words) if (w.re.test(l)) note(f, line, `the private word in line ${w.line} of the list`);
      if (!binary) for (const [what, re, real] of PATTERNS) for (const m of l.matchAll(re)) if (!real || real(m[0])) note(f, line, what);
      if (!binary && /\b(docs\/(re|blueprint)|tools\/re)\/|MW3-COOP-NOTES/.test(l)) mentions++;
      if (/^(README|docs\/LOADER)\.md$/.test(f) && /not part of the public repository/.test(l)) said = true;
      if (kit.includes(f) && /\[FILL|\[owner decides|<!--/.test(l)) note(f, line, 'an open mark');
    });
    if (/\.md$/i.test(f)) {
      const text = b.toString('utf8').replace(/`[^`\n]*`/g, s => ' '.repeat(s.length));
      for (const m of text.matchAll(/\]\(([^)\s]+)\)/g)) {
        const line = text.slice(0, m.index).split('\n').length, [to, part] = m[1].split('#');
        if (/^[a-z]+:/i.test(to)) continue;
        const target = to ? path.posix.normalize(path.posix.join(path.posix.dirname(f), decodeURIComponent(to))).replace(/\/$/, '') : f;
        if (!has.has(target) && !files.some(x => x.startsWith(target + '/'))) note(f, line, `a link to ${to}, which is not in the copy`);
        else if (part && /\.md$/i.test(target) && !anchors(read(target).toString('utf8')).includes(part)) note(f, line, `a link to #${part}, and there is no such heading`);
      }
    }
  }
  if (mentions && !said) note('README.md', 0, `${mentions} lines name notes that stay here (docs/re, tools/re). Say once in README.md or docs/LOADER.md that they are "not part of the public repository"`);
  const parody = has.has('README.md') && /parody/i.test(read('README.md').toString('utf8')), logo = LOGO.some(f => has.has(f));
  if (logo && !parody) note('README.md', 0, 'the logo is in the copy, but the credits do not say that its character is a parody made by the group');
  if (!logo && parody) note('README.md', 0, 'the credits speak of the character in the logo, and the logo is not in the copy');
  if (!has.has('LICENSE')) note('LICENSE', 0, 'missing: without one nobody may use the code (the owner decides which)');
  return { found: [...new Set(found)], mentions };
}

// ---- the copy -----------------------------------------------------------------------------------

function listFiles(which = '-co') { // -c: committed or added, -o: new ones that git does not leave out
  const r = spawnSync('git', ['ls-files', which, '--exclude-standard', '-z'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 });
  if (r.status !== 0) throw new Error('git does not list the files: ' + (r.stderr || r.error));
  return [...new Set(r.stdout.split('\0'))].filter(f => f && fs.existsSync(at(f))).sort();
}
const under = (dir, rel = '') => fs.readdirSync(path.join(dir, rel), { withFileTypes: true }).flatMap(e => { const r = rel ? rel + '/' + e.name : e.name; return e.isDirectory() ? under(dir, r) : [r]; });
const put = (dir, f, b) => { const to = path.join(dir, f); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, b); };

// Empties a folder of ours inside build/. The .git in it stays: it is the public repository's own.
function empty(dir) {
  if (path.dirname(dir) !== at('build') || (fs.existsSync(dir) && fs.lstatSync(dir).isSymbolicLink())) throw new Error('not a folder of ours: ' + dir);
  fs.mkdirSync(dir, { recursive: true });
  for (const e of fs.readdirSync(dir)) if (e !== '.git') fs.rmSync(path.join(dir, e), { recursive: true, force: true });
}

// The build has just compiled every script in dir again. What is another file now came from an older source.
const stale = (dir, compiled) => compiled.filter(([f, was]) => !fs.existsSync(path.join(dir, f)) || !fs.readFileSync(path.join(dir, f)).equals(was)).map(([f]) => `${f}: compiled from an older source. First node content/build.js, then this again`);

// The copy alone: every tool can be read by node, and the tests that need no running game pass. It gets what everybody has to make himself
// first: the table of script names (tools/gsc/make-names.js) and the texts of OpenAssetTools (docs/FASTFILE-X64.md).
function tryIt(dir, files, game) {
  const bad = [];
  for (const f of ['gsc-names.json', 'ff/oat']) if (fs.existsSync(at('local', f))) fs.cpSync(at('local', f), path.join(dir, 'local', f), { recursive: true });
  const run = (what, ...args) => {
    const r = spawnSync(process.execPath, args, { cwd: dir, encoding: 'utf8', timeout: 110000, maxBuffer: 1 << 26 }), last = ((r.stdout || '') + (r.stderr || '')).trim().split(/\r?\n/).slice(-1)[0] || '';
    console.log(`  ${r.status === 0 ? 'ok    ' : 'FAILED'} ${what}${last && r.status !== 0 ? ': ' + last.slice(0, 200) : ''}`);
    if (r.status !== 0) bad.push(`${what} does not work in the copy alone`);
    return r.status === 0;
  };
  const js = files.filter(f => f.endsWith('.js')), wrong = js.filter(f => spawnSync(process.execPath, ['--check', f], { cwd: dir }).status !== 0);
  console.log(`  ${wrong.length ? 'FAILED' : 'ok    '} ${js.length} scripts of ours can be read by node`); for (const f of wrong) bad.push(`${f}: node cannot read it`);
  run('the tests of the test tools', 'tools/test.js');
  run('the tests of the script tools', 'tools/gsc/test.js');
  if (!game) { console.log('  left out: the mission scripts, because there is no game folder'); return bad; }
  const compiled = files.filter(f => f.endsWith('.gscbin')).map(f => [f, fs.readFileSync(path.join(dir, f))]);
  if (run('the mission scripts build and fit the game', 'content/build.js', '--check', game)) bad.push(...stale(dir, compiled));
  run('the mission scripts follow the rules', 'content/test.js', '--only', 'rules', game);
  return bad;
}

function main(args) {
  const take = (name, other) => { const i = args.indexOf(name); if (i < 0) return undefined; const v = args[i + 1] && !args[i + 1].startsWith('--') ? args.splice(i, 2)[1] : (args.splice(i, 1), other); return v; };
  const flag = name => { const i = args.indexOf(name); if (i >= 0) args.splice(i, 1); return i >= 0; };
  const kit = take('--kit', at('local', 'notes', 'release', 'kit')); let game = take('--game', '');
  const noLogo = flag('--no-logo'), noTry = flag('--no-try');
  if (args.length) { console.error('Not known: ' + args.join(' ')); return 2; }
  if (!fs.existsSync(WORDS)) { console.error('local/private-words.txt is missing. Write into it what must not become public: e-mail parts, user names, folders, the beginnings of your addresses. One per line.'); return 2; }
  if (!game) try { game = JSON.parse(fs.readFileSync(at('local', 'game.json'), 'utf8')).copies.A; } catch { game = ''; }

  const words = readWords(fs.readFileSync(WORDS, 'utf8')), to = at('build', 'public-repo'), all = listFiles();
  const plan = new Map(all.filter(f => !LEAVE_OUT.some(re => re.test(f)) && !(noLogo && LOGO.includes(f))).map(f => [f, at(f)]));
  const kitFiles = kit ? under(kit).filter(f => FROM_KIT.some(k => (k.endsWith('/') ? f.startsWith(k) : f === k))) : [];
  for (const f of kitFiles) plan.set(f, path.join(kit, f));
  empty(to);
  for (const [f, from] of plan) {
    let b = fs.readFileSync(from);
    if (f === '.gitignore') b = Buffer.from(b.toString('utf8').split('\n').filter(l => !words.some(w => w.re.test(l))).join('\n')); // folders of other projects
    put(to, f, b);
  }
  const files = under(to).filter(f => !f.startsWith('.git/')).sort(), size = files.reduce((n, f) => n + fs.statSync(path.join(to, f)).size, 0);
  console.log(`build/public-repo: ${files.length} files, ${Math.round(size / 1024)} KB. ${all.length - all.filter(f => plan.has(f)).length} files of this repository stay here.`);
  const fresh = listFiles('-o').filter(f => plan.get(f) === at(f)); if (fresh.length) console.log(`  ${fresh.length} of them are not committed yet, so look at each: ${fresh.join(', ')}`);
  console.log(`  the logo is ${files.includes(LOGO[0]) ? 'IN: the credits have to say that its character is a parody made by the group' : 'not in'}; README.md is ${kitFiles.includes('README.md') ? 'the one of the kit' : 'ours'}`);

  const { found, mentions } = look(to, files, words, { kit: kitFiles });
  if (mentions) console.log(`  ${mentions} lines name notes that stay here`);
  if (!noTry) {
    console.log('\nThe copy alone (build/public-try)');
    const dir = at('build', 'public-try'); empty(dir); for (const f of files) put(dir, f, fs.readFileSync(path.join(to, f)));
    try { found.push(...tryIt(dir, files, game)); } finally { empty(dir); fs.rmdirSync(dir); }
    console.log('  not tried here: build.cmd in the copy. Do it once by hand before the release');
  }
  console.log(found.length ? `\n${found.length} findings:\n  ${found.join('\n  ')}` : '\nNothing found.');
  return found.length ? 1 : 0;
}

// ---- the checks on planted mistakes -------------------------------------------------------------

function selfTest() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'public-copy-')); let bad = 0, n = 0;
  const check = (what, ok) => { n++; if (!ok) { bad++; console.log('BAD ' + what); } };
  try {
    const words = readWords('# note\nsecretfolder\n=bob\n10.77.5.\n'), base = { 'README.md': '# One two\nSee [here](docs/A.md#a-b) and [this](#one-two).\n', 'docs/A.md': '# A: b\n', LICENSE: 'free\n' };
    const see = (more, opt) => { for (const e of fs.readdirSync(dir)) fs.rmSync(path.join(dir, e), { recursive: true }); const t = { ...base, ...more }; for (const f in t) if (t[f] !== null) put(dir, f, t[f]); return look(dir, under(dir), words, opt).found; };
    const one = (what, more, re, opt) => { const r = see(more, opt); check(`${what}: ${JSON.stringify(r)}`, r.length === 1 && re.test(r[0])); }, none = (what, more, opt) => { const r = see(more, opt); check(`${what}: ${JSON.stringify(r)}`, r.length === 0); };
    none('a good folder', {});
    one('a private word', { 'a.c': '\n// SecretFolder\n' }, /^a\.c:2: the private word in line 2/);
    check('the word itself is not printed', !/secretfolder/i.test(see({ 'a.c': 'secretfolder' }).join()));
    one('a private word in a name', { 'secretfolder.c': 'x' }, /its name/);
    one('a whole word', { 'a.c': 'by Bob.' }, /line 3/); none('not a part of a word', { 'a.c': 'bobsled' });
    one('an address of ours', { 'a.c': '10.77.5.9' }, /line 4/); none('other home addresses', { 'a.c': '10.0.0.1 192.168.1.20 110.77.5' });
    const script = text => require('./gsc/script.js').pack('a', Buffer.alloc(4), Buffer.from(text + '\0')), src = { 'content/src/a.gsc': 'main(){}' };
    check('the texts of a compiled script are packed', !script('secretfolder, and more of it: secretfolder').includes('secretfolder, and more'));
    one('a word in a compiled script', { 'content/scripts/a.gscbin': script('x secretfolder, and more of it: secretfolder'), ...src }, /^content.scripts.a\.gscbin: .*line 2/); none('a good compiled script', { 'content/scripts/a.gscbin': script('hello'), ...src });
    one('one that cannot be unpacked', { 'content/scripts/a.gscbin': Buffer.from('a\0nonsense that is long enough'), ...src }, /cannot be unpacked/);
    { see({ 'content/scripts/a.gscbin': script('new'), 'content/scripts/b.gscbin': script('same') }); const r = stale(dir, [['content/scripts/a.gscbin', script('old')], ['content/scripts/b.gscbin', script('same')], ['content/scripts/c.gscbin', script('gone')]]); check('compiled from an older source: ' + r, r.length === 2 && /a\.gscbin/.test(r[0]) && /c\.gscbin/.test(r[1])); }
    one('the logo without the line about it', { 'src/launcher/logo.png': Buffer.from([1, 0]) }, /do not say/); one('the line without the logo', { 'README.md': 'The character in our logo is a parody.' }, /not in the copy/); none('both', { 'README.md': 'The character in our logo is a parody.', 'src/launcher/logo.png': Buffer.from([1, 0]) });
    one('a word in wide letters', { 'a.ico': Buffer.concat([Buffer.from([0]), Buffer.from('secretfolder', 'utf16le')]) }, /line 2/);
    one('a mail address', { 'a.md': 'me.you@' + 'mail.net' }, /e-mail/); none('an example address', { 'a.md': 'a.b@example.com' });
    one('a user folder', { 'a.md': 'C:\\' + 'Users\\somebody\\x' }, /Windows user/); one('the same in Git Bash', { 'a.md': '/c/' + 'Users/somebody' }, /Windows user/);
    one('a Steam id', { 'a.md': '7656119' + '8012345678' }, /Steam/); one('an address on the internet', { 'a.md': '88.99.' + '10.11' }, /internet/); none('an example, and a version', { 'a.md': '203.0.113.7 version="6.0.0.0"' });
    one('a token', { 'a.md': 'ghp_' + 'a'.repeat(30) }, /token/); one('the name of a PC', { 'a.md': 'DESKTOP-' + 'AB12CD3' }, /PC/);
    one('a DLL under another name', { 'a.txt': 'MZ\x90' }, /program/); one('a level file', { 'a.txt': 'IWffu100' }, /level file/); one('a kind that is not expected', { 'a.dmp': 'x' }, /kind of file/);
    one('a script of the game', { 'content/scripts/maps/b.gscbin': script('x') }, /without a source/);
    one('a dead link', { 'a.md': '[x](docs/B.md)' }, /not in the copy/); one('a dead heading', { 'a.md': '[x](docs/A.md#nothing)' }, /no such heading/); none('a folder and a page elsewhere', { 'a.md': '[x](docs) [y](https://example.com/a)' });
    one('notes that stay here', { 'a.c': '// docs/' + 're/B.md' }, /name notes/); none('and it is said', { 'a.c': '// docs/' + 're/B.md', 'docs/LOADER.md': 'They are not part of the public repository.' });
    one('an open mark', { 'README.md': '[FILL: x]' }, /open mark/, { kit: ['README.md'] }); none('only in the kit', { 'a.md': '[FILL: x]' }, { kit: ['README.md'] });
    one('no licence', { LICENSE: null }, /LICENSE/);
    let refused = 0; for (const d of [at('build'), at('src'), at('build', 'a', 'b'), ROOT, dir]) try { empty(d); } catch { refused++; } check('only folders in build/ are emptied', refused === 5);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  console.log(`${n} checks, ${bad} failed`); return bad ? 1 : 0;
}

module.exports = { look, readWords, stale };
if (require.main === module) process.exitCode = process.argv.includes('--self-test') ? selfTest() : main(process.argv.slice(2));
