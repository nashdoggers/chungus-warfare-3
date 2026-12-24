'use strict';
// Makes the package for the players: build/ChungusWarfare3-<version>.zip
//   node tools/release.js [--game <folder>] [--no-build]
//   node tools/release.js --public [...]     the one that may be given to everybody: build/public/ChungusWarfare3-<version>.zip
// The public one has the launcher without the group's logo, and without the missions that nobody has tried with two. The DLL and the
// scripts are the same, so the two versions play together.
// Inside: the launcher, a one-page guide, the licences, and in mod/ the DLL and our scripts. mod/files.txt lists them with their
// SHA-256; the launcher installs exactly these.
// Nothing of the game goes in. A script of the game that we change is shipped as <name>.cw3patch: the few bytes we add and
// where they go (src/delta.h). The DLL applies it to the script the player's own game has loaded. The game folder (default:
// copy A of local/game.json) is only read, to make these patches and to check them with the DLL's own code.
const fs = require('fs'), path = require('path'), crypto = require('crypto'), zlib = require('zlib');
const { spawnSync } = require('child_process');
const root = path.join(__dirname, '..'), at = (...p) => path.join(root, ...p);
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const fail = m => { console.error('error: ' + m); process.exit(1); };

// ---- patches ------------------------------------------------------------------------------------

// Steps {keep, skip, add} that make b out of a: at a difference, the nearest place where both go on alike.
function steps(a, b) {
  const out = [], SAME = 12, FAR = 4000;
  let i = 0, j = 0;
  while (i < a.length || j < b.length) {
    let keep = 0;
    while (i + keep < a.length && j + keep < b.length && a[i + keep] === b[j + keep]) keep++;
    i += keep; j += keep;
    if (i === a.length && j === b.length) { out.push({ keep, skip: 0, add: Buffer.alloc(0) }); break; }
    let found = null;
    for (let far = 1; far <= FAR && !found; far++) for (let skip = 0; skip <= far; skip++) {
      const x = i + skip, y = j + far - skip;
      if (x > a.length || y > b.length) continue;
      const left = Math.min(a.length - x, b.length - y), n = Math.min(SAME, left);
      if (n < SAME && a.length - x !== b.length - y) continue; // near the end both have to end together
      if (a.compare(b, y, y + n, x, x + n) === 0) { found = { skip, add: far - skip }; break; }
    }
    if (!found) return null;
    out.push({ keep, skip: found.skip, add: b.subarray(j, j + found.add) });
    i += found.skip; j += found.add;
  }
  return out;
}

// before, after: { code, strings } as content/build.js has them
function makePatch(before, after) {
  const u32 = (...n) => { const b = Buffer.alloc(4 * n.length); n.forEach((v, i) => b.writeUInt32LE(v, 4 * i)); return b; };
  const lists = [steps(before.code, after.code), steps(before.strings, after.strings)];
  if (lists.includes(null)) return null;
  const added = lists.flat().reduce((n, s) => n + s.add.length, 0);
  const data = Buffer.concat([Buffer.from('CW3P'), u32(1), Buffer.from(sha(Buffer.concat([before.code, before.strings])), 'hex'), Buffer.from(sha(Buffer.concat([after.code, after.strings])), 'hex'),
    u32(before.code.length, after.code.length, before.strings.length, after.strings.length), ...lists.flatMap(l => [u32(l.length), ...l.flatMap(s => [u32(s.keep, s.skip, s.add.length), s.add])])]);
  return { data, added };
}

// ---- zip ----------------------------------------------------------------------------------------

function zip(files) { // [[name, data], ...]
  const parts = [], list = [], now = new Date();
  const time = now.getHours() << 11 | now.getMinutes() << 5 | now.getSeconds() >> 1, date = (now.getFullYear() - 1980) << 9 | (now.getMonth() + 1) << 5 | now.getDate();
  let offset = 0;
  for (const [name, data] of files) {
    const packed = zlib.deflateRawSync(data, { level: 9 }), n = Buffer.from(name, 'ascii'), h = Buffer.alloc(26);
    h.writeUInt16LE(20, 0); h.writeUInt16LE(8, 4); h.writeUInt16LE(time, 6); h.writeUInt16LE(date, 8);
    h.writeUInt32LE(zlib.crc32(data), 10); h.writeUInt32LE(packed.length, 14); h.writeUInt32LE(data.length, 18); h.writeUInt16LE(n.length, 22);
    parts.push(Buffer.from('PK\x03\x04', 'latin1'), h, n, packed);
    const c = Buffer.alloc(16); c.writeUInt32LE(offset, 12);
    list.push(Buffer.from('PK\x01\x02\x14\x00', 'latin1'), h, c.subarray(2), n); // (comment, disk and attributes stay 0)
    offset += 30 + n.length + packed.length;
  }
  const directory = Buffer.concat(list), end = Buffer.alloc(18);
  end.writeUInt16LE(files.length, 4); end.writeUInt16LE(files.length, 6); end.writeUInt32LE(directory.length, 8); end.writeUInt32LE(offset, 12);
  return Buffer.concat([...parts, directory, Buffer.from('PK\x05\x06', 'latin1'), end]);
}

// ---- texts --------------------------------------------------------------------------------------

// The guide is docs/INSTALL.md, without the marks that only a web page shows.
const plain = md => md.replace(/\r\n/g, '\n').replace(/^```.*\n?/gm, '').replace(/<!--[\s\S]*?-->\n?/g, '').replace(/^# (.*)$/gm, (_, t) => t.toUpperCase() + '\n' + '='.repeat(t.length)).replace(/^## (.*)$/gm, (_, t) => t + '\n' + '-'.repeat(t.length))
  .replace(/\*\*(.+?)\*\*/g, '$1').replace(/`([^`]+)`/g, '$1').replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g, '$1 ($2)').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
const crlf = s => Buffer.from(s.replace(/\r\n/g, '\n').replace(/\n/g, '\r\n'), 'utf8');

module.exports = { makePatch, zip };
if (require.main !== module) return;

// ---- the package --------------------------------------------------------------------------------

const args = process.argv.slice(2), value = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const game = value('--game') || JSON.parse(fs.readFileSync(at('local/game.json'), 'utf8')).copies.A;
const open = args.includes('--public'), to = open ? 'build/public' : 'build';
const version = /CW3_VERSION "([\d.]+)"/.exec(fs.readFileSync(at('src/mod_version.h'), 'utf8'))[1];
if (!args.includes('--no-build')) {
  const r = spawnSync('cmd.exe', ['/d', '/c', '.\\build.cmd', ...(open ? ['public'] : [])], { cwd: root, encoding: 'utf8' });
  if (r.status !== 0) { console.error((r.stdout + r.stderr).split('\n').slice(-25).join('\n')); fail(`build.cmd ended with ${r.status}: a package needs all parts and all tests`); }
}
const dll = fs.readFileSync(at('build/winmm.dll')), exe = fs.readFileSync(at(to, 'ChungusWarfare3.exe')), TESTER = at('build/test/test_delta.exe');
for (const [name, b] of [['winmm.dll', dll], ['ChungusWarfare3.exe', exe]]) if (!b.includes(version)) fail(`${name} is not version ${version}: build again`);
// Pieces out of the middle of both pictures: they are in the program exactly when it is the version with the logo.
const pictures = ['logo.png', 'launcher.ico'].map(f => at('src/launcher', f)).filter(f => fs.existsSync(f)).map(f => { const b = fs.readFileSync(f); return b.subarray(b.length >> 1, (b.length >> 1) + 64); });
if (open && pictures.some(p => exe.includes(p))) fail('the launcher for everybody has the logo in it: build.cmd public');
if (!open && pictures.some(p => !exe.includes(p))) fail('the launcher has no logo: build.cmd without "public"');
const link = f => /LINK_VERSION = (\d+)/.exec(fs.readFileSync(at(f), 'utf8'))[1];
if (link('src/lan.c') !== link('src/launcher/network.c')) fail('src/launcher/network.c asks for games with another LINK_VERSION than src/lan.c: compare the packets');
const remover = fs.readFileSync(at('src/launcher/setup.c'), 'utf8'), readOnly = ['routes.txt', 'gsc-names.json']; // (only for tests, the mod never writes them)
for (const f of fs.readdirSync(at('src')).filter(f => f.endsWith('.c')))
  for (const [, name] of fs.readFileSync(at('src/' + f), 'utf8').matchAll(/L"([\w.-]+\.(?:csv|json|txt|log|ini|bin)(?:\.\w+)?)"/g))
    if (!readOnly.includes(name) && !remover.includes(`L"${name}"`)) fail(`src/${f} uses ${name}, but Remove in src/launcher/setup.c does not know it`);
if (!dll.includes('.cw3patch')) fail('this winmm.dll cannot apply patches: src/scripts.c does not use src/delta.h yet');

if (!fs.existsSync(at('local/ff/oat/IW5_Assets.h'))) fail('local/ff/oat is missing (see docs/FASTFILE-X64.md): without it content/build.js cannot name five sound scripts of the game and calls them missing');

const build = require('../content/build.js'), S = require('../tools/gsc/script.js');
const compiled = build.compileOurs(), all = build.allFor(game, compiled), scripts = [];
console.log(build.checkCalls(game, all));
const temp = fs.mkdtempSync(at('build/release-'));
try {
  for (const [name, b] of [...all].sort((a, c) => (a[0] < c[0] ? -1 : 1))) {
    if (compiled.out.has(name)) { scripts.push([`scripts/${name}.gscbin`, b]); console.log(`  ${name}: ours, ${b.length} bytes`); continue; }
    // A script of the game. build.js took it from one of these level files; the right one is the one that differs least.
    const map = name.startsWith('maps/') ? name.slice(5) : null, short = map && map.replace(/^sp_/, ''), p = compiled.patches.find(x => x.script === name), after = S.unpack(b);
    const zones = p ? [p.file] : ['patch_' + map, map, 'patch_' + short, short].map(z => z + '.ff');
    const best = [...new Set(zones)].map(z => build.zoneScripts(game, z)?.get(name)).filter(Boolean).map(raw => ({ raw, patch: makePatch(raw, after) })).filter(x => x.patch).sort((x, y) => x.patch.added - y.patch.added)[0];
    if (!best) fail(`${name}: no original of it was found, or it differs too much for a patch`);
    if (best.patch.added > 2000) fail(`${name}: the patch would carry ${best.patch.added} bytes, that looks like more than our own changes`);
    // The DLL's own code has to make the same script out of it.
    const files = ['before.gscbin', 'patch', 'after.gscbin'].map(f => path.join(temp, f));
    [S.pack(name, best.raw.code, best.raw.strings, best.raw), best.patch.data, b].forEach((d, i) => fs.writeFileSync(files[i], d));
    const r = spawnSync(TESTER, files, { encoding: 'utf8' });
    if (r.status !== 0) fail(`${name}: the patch does not work in C: ${r.stdout}${r.error || ''}`);
    scripts.push([`scripts/${name}.cw3patch`, best.patch.data]);
    console.log(`  ${name}: a script of the game, patch with ${best.patch.added} bytes of ours`);
  }
} finally { fs.rmSync(temp, { recursive: true, force: true }); }

const licences = crlf(['The mod uses code of other projects. These are their licences.\n', ...['src/THIRD-PARTY.md', 'content/THIRD-PARTY.md'].map(f => plain(fs.readFileSync(at(f), 'utf8')))].join('\n'));
const mod = [['winmm.dll', dll], ['licences.txt', licences], ...scripts];
const list = `cw3coop ${version}\r\n` + mod.map(([n, b]) => `${sha(b)} ${n}\r\n`).join('');
const folder = `ChungusWarfare3-${version}/`;
const files = [['ChungusWarfare3.exe', exe], ['READ ME FIRST.txt', crlf(plain(fs.readFileSync(at('docs/INSTALL.md'), 'utf8')))], ['LICENCES.txt', licences], ['mod/files.txt', Buffer.from(list)], ...mod.map(([n, b]) => ['mod/' + n, b])].map(([n, b]) => [folder + n, b]);
for (const [n, b] of files) { // no traces of the PC it was made on
  const text = b.toString('latin1').replace(/nashdoggers/gi, ''), user = require('os').userInfo().username; // (the name in the credits, on purpose)
  for (const bad of [':\\Users\\', ':/Users/', 'steamapps\\common\\Call', user]) if (bad.length > 2 && text.toLowerCase().includes(bad.toLowerCase())) fail(`${n} contains "${bad === user ? 'the name of the Windows user' : bad}"`);
}
const out = at(to, `ChungusWarfare3-${version}.zip`), data = zip(files);
fs.writeFileSync(out + '.new', data); fs.renameSync(out + '.new', out);
console.log(`${to}/${path.basename(out)}: ${files.length} files, ${data.length} bytes, SHA-256 ${sha(data)}`);
