#!/usr/bin/env node
// Plays the two test copies against each other on this PC (127.0.0.1) and says how far they got. How to read it: docs/TESTING.md.
//   node tools/pair.js M4 --name mytest        copy A hosts, copy B joins, both load Black Tuesday
//   node tools/pair.js tour "sp_ny_manhattan: jammer @2.5" sp_warlord --name mytest        one mission or start point after another in one session
//   node tools/pair.js again local/runs/2026-12-23-21-03-08        the verdict about a finished tour once more
//   node tools/pair.js checkpoint --map sp_dubai --start exterior ... --name mytest        past a checkpoint, both die, both come back there
// It only starts the game through tools/game.js, so its rules hold here too: one test at a time, windowed, silent, always closed.
'use strict';
const fs = require('fs'), path = require('path'), { spawn, spawnSync } = require('child_process'), K = require('./copies.js') /* what we may touch, and nothing else */, STOPS = require('./stops.js') /* the stops of a tour and their verdict */;
const { nameOf, minutesAt, spoken, repeated, SLOW } = STOPS;
const ROOT = path.join(__dirname, '..'), LOCAL = path.join(ROOT, 'local'), GAME = path.join(__dirname, 'game.js'), CURRENT = path.join(LOCAL, 'gametests', 'current.json');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const read = f => { try { return fs.readFileSync(f, 'utf8'); } catch { return ''; } };
const readJson = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const size = f => { try { return fs.statSync(f).size; } catch { return 0; } };

// ---------------------------------------------------------------- what counts as reached
// Each check gets {A, B}: per copy the status.json (s), every status it ever had as "key=value" (ever), the facts parsed from it (world, p0, p1) and copy-to-copy comparison (same).
const LEVEL = { M1: 1, M2: 2, M3: 3, M4: 4, M5: 5 };
const WALKED = 200, SHOTS = 5, M5_SECONDS = 180, STEADY = 15000, REAL = 60 /* seconds that src/sync.c may take to bring two games together again */, HANG = 90, HANG_LOADING = 240, HANG_READING = 600 /* seconds without a picture: in a mission, while loading, while loading and still reading files (a busy disk) */, BLACK_TUESDAY = /^sp_ny_manhattan$/; // STEADY: ms of mission time both must have played together
const offline = c => /^yes/.test(c.s.offline || '');
const inMission = (c, map) => c.world.running && c.world.coop && (map ? map.test(c.world.map) : true) && c.p0.ok && c.p1.ok;
const CHECKS = {
  M1: { what: 'the host is at the menu, offline, with an open lobby', needs: ['A'], ok: r => r.A.up && offline(r.A) && r.A.ever.some(v => /^launch=(lobby|loading|inlevel)|^lan_detail=.*lobby is open/.test(v)), limit: 120 },
  M2: { what: 'the second copy is in the lobby', needs: ['A', 'B'], ok: r => offline(r.B) && [...r.A.ever, ...r.B.ever].some(v => /^launch=lobby 2 of 2|^lan=joined/.test(v)), limit: 120 },
  M3: { what: 'both are in the same mission, in step', needs: ['A', 'B'], ok: r => together(r) && r.same.shared >= 20 && !r.same.first, limit: 300 },
  M4: { what: 'both are in Black Tuesday (or --map) and player two is alive', needs: ['A', 'B'], ok: r => together(r, r.map || BLACK_TUESDAY) && ['A', 'B'].every(n => r[n].p0.alive && r[n].p1.alive), limit: 360 },
  M5: { what: `both walk and shoot there for ${M5_SECONDS / 60} minutes (or --minutes), no difference between the PCs`, needs: ['A', 'B'], ok: r => CHECKS.M4.ok(r) && !r.same.first && ['A', 'B'].every(n => parting(r[n].s.sync) !== 'real') && r.same.last - r.same.from >= (r.seconds || M5_SECONDS) * 1000 && ['A', 'B'].every(n => ['p0', 'p1'].every(p => r[n][p].walked >= WALKED && r[n][p].shots >= SHOTS)), limit: 420 },
};
const WHOLE = ['gates', 'launch', 'scripts', 'bodies', 'sync', 'input', 'saves', 'checkpoints', 'missions']; // a run without one of these proves nothing
const together = (r, map) => inMission(r.A, map) && inMission(r.B, map) && r.A.world.map === r.B.world.map && r.A.world.t > STEADY && r.B.world.t > STEADY;

// ---------------------------------------------------------------- reading a copy
// "here x=1 y=2 health=100 weapon=m4 ..." from src/pilot.c
function facts(text) { const o = { ok: !!text && !/not in the game/.test(text) }; for (const m of String(text || '').matchAll(/(\w+)=(\S*)/g)) o[m[1]] = /^-?\d+(\.\d+)?$/.test(m[2]) ? +m[2] : m[2]; o.here = /^here/.test(text || ''); return o; }
// pilot.csv: "map,<name>" starts a mission or a restart (runs counts them), then time and five numbers per player: x, y, z, health, ammo
function trace(file) { const o = { map: '', runs: 0, rows: new Map() }; for (const l of read(file).split(/\r?\n/)) { const c = l.split(','); if (c[0] === 'map') { o.runs = o.map === c[1] ? o.runs + 1 : 1; o.map = c[1]; o.rows = new Map(); } else if (c.length === 11) o.rows.set(+c[0], c.slice(1).map(Number)); } return o; }
const FIELDS = ['x', 'y', 'z', 'health', 'ammo'];
// What the status "sync" (src/sync.c) says about the two PCs: '' = the same, 'number' = only the check number jumped and nothing else
// ever differed, which harms nobody, 'real' = the games went apart.
const parting = text => !/^first-diff/.test(text || '') ? '' : /, nothing else differs$/.test(text) ? 'number' : 'real';
// Both PCs play the same steps, so at the same mission time every number must be equal.
function compare(a, b) {
  const r = { shared: 0, from: 0, last: 0, first: null, count: 0 }; if (!a.map || a.map !== b.map || a.runs !== b.runs) return r; // one of them has not restarted yet
  for (const [t, va] of a.rows) { const vb = b.rows.get(t); if (!vb) continue; r.shared++; r.from = r.from || t; r.last = t; const i = va.findIndex((v, k) => Math.abs(v - vb[k]) > (k % 5 < 3 ? 0.5 : 0)); if (i >= 0) { r.count++; if (!r.first) r.first = { t, what: `player ${i / 5 | 0} ${FIELDS[i % 5]}`, A: va[i], B: vb[i] }; } }
  return r;
}

// ---------------------------------------------------------------- where the test players walk, and the start points
// local/routes/<map>.json: { "<start point>": [[x, y, z, "what", seconds, yaw], ...], "*": [...] }, see docs/TESTING.md
function routesText(dir = path.join(LOCAL, 'routes')) {
  const lines = ['# written by tools/pair.js from local/routes']; let files = []; try { files = fs.readdirSync(dir).filter(f => /\.json$/i.test(f)); } catch { }
  for (const f of files) { const r = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); lines.push('map ' + f.replace(/\.json$/i, '')); for (const start in r) { lines.push('start ' + start); for (const p of r[start]) { if (!Array.isArray(p) || p.length < 3 || p.slice(0, 3).some(v => !Number.isFinite(v))) throw new Error(`${f}, "${start}": ${JSON.stringify(p)} is no point`); lines.push(p.join(' ')); } } }
  return lines.join('\r\n') + '\r\n';
}
// Turns a recorded pilot.csv into a route: one point every 150 units of what a player walked.
function routeFrom(csv, player = 0) { const out = []; for (const v of trace(csv).rows.values()) { const p = v.slice(player * 5, player * 5 + 3).map(Math.round), l = out[out.length - 1]; if (!l || Math.hypot(p[0] - l[0], p[1] - l[1]) >= 150) out.push(p); } return out; }
// The names of a mission's start points, from the player's own script files (local/scripts, made by tools/ff).
function startsOf(map) {
  const zone = map.replace(/^sp_/, ''), found = new Set(), files = [zone, 'sp_' + zone].flatMap(z => { const dir = path.join(LOCAL, 'scripts', z, 'maps'); try { return fs.readdirSync(dir).filter(f => new RegExp(`^${zone}(_starts|_code)?\\.gscbin$`, 'i').test(f)).map(f => path.join(dir, f)); } catch { return []; } });
  const out = path.join(LOCAL, 'cache', 'starts.gsc'); fs.mkdirSync(path.dirname(out), { recursive: true });
  for (const f of files) { spawnSync(process.execPath, [path.join(ROOT, 'tools', 'gsc', 'gsc.js'), 'decompile', f, out], { windowsHide: true, timeout: 60000 }); for (const m of read(out).matchAll(/add_start\(\s*"([^"]+)"/g)) found.add(m[1].toLowerCase()); fs.rmSync(out, { force: true }); }
  return [...found];
}
// The two diaries of what came and went (sync-changes.csv, written at the first difference): the first step where they part.
// Both begin at another moment when one of them is full, and end at another moment, so only what both cover counts.
function parted(a, b) {
  const read1 = text => { const levels = new Map(); let steps; for (const l of text.split(/\r?\n/)) { const h = /^level (\d+), written at level time (\d+)/.exec(l); if (h) { levels.set(h[1], steps = Object.assign(new Map(), { until: +h[2] })); continue; } const t = parseInt(l); if (steps && t >= 0) steps.set(t, [...(steps.get(t) || []), l.slice(l.indexOf(',') + 1)]); } return levels; };
  const A = read1(a), B = read1(b), out = [];
  for (const [level, x] of A) {
    const y = B.get(level); if (!y) continue; const first = m => m.size ? Math.min(...m.keys()) : 0, full = m => [...m.values()].reduce((n, v) => n + v.length, 0) >= 4000;
    const from = Math.max(full(x) ? first(x) + 50 : 0, full(y) ? first(y) + 50 : 0), until = Math.min(x.until, y.until) - 50; // the texts of the last step run after the diary was written
    for (const t of [...new Set([...x.keys(), ...y.keys()])].sort((p, q) => p - q)) {
      if (t < from || t > until) continue; const p = x.get(t) || [], q = y.get(t) || []; if (p.join('\n') === q.join('\n')) continue;
      out.push({ level: +level, t, A: p.filter(l => !q.includes(l)), B: q.filter(l => !p.includes(l)) }); break;
    }
  }
  return out;
}

const stopsFrom = (words, expects) => STOPS.stopsFrom(words, expects, startsOf);

// Reads a mission's level files once, so that they lie in Windows' memory when the game asks for them. Done while we queue and
// during the stop before: with another program on the same disk, a load took over 220 s instead of 30 (2026-12-23).
const warmed = new Set();
async function warm(folders, map) {
  const zone = map.replace(/^sp_/, ''), began = Date.now(); let bytes = 0; if (!map || warmed.has(map)) return; warmed.add(map);
  for (const folder of folders) for (const f of ['common', zone, map, 'patch_' + map, 'patch_' + zone, ...(/^so_/.test(map) ? ['common_specialops', 'patch_specialops', map.replace(/^so_[a-z0-9]+_/, '')] : [])]) {
    let dirs = []; try { dirs = fs.readdirSync(path.join(folder, 'zone')); } catch { }
    for (const d of dirs) { const file = path.join(folder, 'zone', d, f + '.ff'); let id; try { const s = fs.statSync(file, { bigint: true }); id = s.dev + ':' + s.ino; } catch { continue; } if (warmed.has(id)) continue; /* the copies share it */ warmed.add(id); await new Promise(done => fs.createReadStream(file, { highWaterMark: 4 << 20 }).on('data', b => { bytes += b.length; }).on('close', done).on('error', done)); }
  }
  console.log(`${map}: ${(bytes / 1e6).toFixed(0)} MB read ahead in ${Math.round((Date.now() - began) / 1000)} s`);
}

function unpack(zip, dir) { // a package of tools/release.js into the folder of this run; where its files are
  const to = path.join(dir, 'package'), r = (fs.mkdirSync(to, { recursive: true }), spawnSync(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe'), ['-xf', path.resolve(zip), '-C', to], { encoding: 'utf8', windowsHide: true }));
  const inside = r.status === 0 ? fs.readdirSync(to).map(n => path.join(to, n)).find(p => fs.existsSync(path.join(p, 'mod', 'winmm.dll'))) : '';
  if (!inside) { console.error(`${zip} is not a package of tools/release.js. ${(r.stderr || '').trim()}`); process.exit(2); }
  return inside;
}

// The scripts of this working tree in a folder like that of an unpacked package, so that a test script can be put to them.
function ownScripts(dir, copy) {
  const B = require('../content/build.js'), all = B.allFor(copy, B.compileOurs()), to = path.join(dir, 'package', 'own');
  B.checkCalls(copy, all); for (const [n, b] of all) { const f = path.join(to, 'mod', 'scripts', n + '.gscbin'); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, b); }
  return to;
}
// A test script for one run (--script): both copies get it as maps/_cw3_main, and the DLL starts its main() with every mission (src/scripts.c).
const { TEST_SCRIPT } = K;
function addScript(file, folder) {
  const to = path.join(folder, 'mod', TEST_SCRIPT); fs.mkdirSync(path.dirname(to), { recursive: true }); if (/\.gscbin$/i.test(file)) fs.copyFileSync(file, to);
  else { const r = spawnSync(process.execPath, [path.join(ROOT, 'tools', 'gsc', 'gsc.js'), 'compile', path.resolve(file), to, '--name', 'maps/_cw3_main'], { encoding: 'utf8', windowsHide: true, timeout: 60000 }); if (r.status !== 0) { console.error(`${file}: ${((r.stdout || '') + (r.stderr || '')).trim()}`); process.exit(2); } }
  return fs.readFileSync(to);
}

// What "game.js shot" says about each game that has no picture, or a black one. r: what spawnSync gave back.
function lostPictures(r) {
  const said = (r.stdout || '').trim().split('\n').map(l => l.trim()).filter(Boolean), bad = said.filter(l => /^[AB]: /.test(l) && !/\.png/.test(l) || /, BLANK\)/.test(l)).map(l => l.slice(0, 200).replace(/^([AB]: ).*BLANK\)$/, '$1black')); if (bad.length || /\.png/.test(r.stdout || '')) return bad;
  return [((r.stdout || '') + (r.stderr || '') + (r.error ? r.error.message : '')).trim().split('\n').join(' / ') || 'no answer'];
}

async function main() {
  const o = { _: [], set: {}, enva: {}, envb: {} }, av = process.argv.slice(2);
  const expects = {}; // the place of a word in o._: the texts of the --expect behind it
  for (let i = 0; i < av.length; i++) { const m = /^--(\w+)$/.exec(av[i]); if (!m) o._.push(av[i]); else if (m[1] === 'expect') (expects[o._.length - 1] = expects[o._.length - 1] || []).push(String(av[++i])); else if (['set', 'enva', 'envb'].includes(m[1])) { const [k, ...v] = String(av[++i]).split('='); o[m[1]][k] = v.join('='); } else if (['install', 'keep', 'watch', 'god'].includes(m[1])) o[m[1]] = true; else o[m[1]] = av[++i]; }
  const word = String(o._[0] || ''), touring = /^tour$/i.test(word), returning = /^checkpoint$/i.test(word), goal = touring || returning ? 'M4' : word.toUpperCase(), minutes = +(o.minutes || 0);
  if (/^starts$/i.test(word) && o._[1]) { console.log(startsOf(o._[1]).join('\n') || 'none found'); return 0; }
  if (/^parted$/i.test(word) && o._[2]) { const d = parted(read(o._[1]), read(o._[2])); console.log(d.length ? JSON.stringify(d, null, 1) : 'the same'); return 0; }
  if (/^route$/i.test(word) && o._[1]) { console.log(JSON.stringify(routeFrom(o._[1], +(o._[2] || 0)))); return 0; }
  const early = first => Object.keys(expects).some(k => k < first) && !console.error('--expect belongs behind the stop it is for'); // else it would be forgotten without a word
  if (/^again$/i.test(word) && o._[1]) { if (early(2)) return 2; const t = STOPS.tourAgain(o._[1], stopsFrom(o._.slice(2), Object.fromEntries(Object.entries(expects).map(([k, v]) => [k - 2, v])))); console.log(t.text + `\n\n${t.verdict}: ${t.why}${t.looks ? `; LOOK: ${t.looks}` : ''}`); return t.verdict === 'PASSED' ? 0 : 1; }
  if (touring && early(1)) return 2;
  const stops = touring ? stopsFrom(o._.slice(1), Object.fromEntries(Object.entries(expects).map(([k, v]) => [k - 1, v]))) : [], mustSay = touring ? [] : Object.values(expects).flat();
  if (!LEVEL[goal] || (touring && !stops.length)) { console.log(`node tools/pair.js <M1|M2|M3|M4|M5> --name mytest
  M1 ${CHECKS.M1.what}
  M2 ${CHECKS.M2.what}
  M3 ${CHECKS.M3.what}
  M4 ${CHECKS.M4.what}
  M5 ${CHECKS.M5.what}
node tools/pair.js tour "map" "map: start point" "map:*" ... --name mytest      one after another in one session, with a table
                  "map: start @2.5": 2.5 minutes there, else --minutes N, else 1 (stops with an own turn for player two: 1.5 to 3.5)
                  --expect "text" behind a stop: a line that has to be in the host's log there (no "status:" line), else the stop is "not reached"
node tools/pair.js again local/runs/<run>      judges a finished tour once more
node tools/pair.js checkpoint --map M --start S --script F.gsc --package F.zip --name mytest      past a checkpoint, both die, both come back there (tools/checkpoint-run.js knows two missions)
node tools/pair.js starts <map>      the start points of a mission          node tools/pair.js route <pilot.csv> [0|1]      a recorded walk as a route
node tools/pair.js parted <A.sync-changes.csv> <B.sync-changes.csv>      where the objects of the two PCs part
  --minutes N       how long both have to play (M5: default 3)
  --pilot MODE      what the test players do: square (default), play (tour: default), route, follow, fight, off
  --god             nobody can die: the tests get further       --expect "text"      a line that has to be in the host's log, else NOT REACHED
  --install         first put build/winmm.dll and the mission scripts in the test copies (when it is our turn)      --dll F   another build of the DLL
  --package F.zip   the same with what a player gets (tools/release.js): its DLL, its scripts, and patches instead of whole scripts
  --script F.gsc    with --package or --install: a test script that runs with every mission of this run      --routes DIR   other routes than local/routes
  --seconds N       time limit in all (default: enough for the goal)   --wait N   how long to queue for a free turn (default 90)
  --map M --start S other mission or start point        --set CW3_KEY=v for both, --enva / --envb for one copy
  --keep            leave the game open until the time limit          --watch   print every change of every part`); return 2; }
  const S = readJson(path.join(LOCAL, 'game.json')) || {}, copies = LEVEL[goal] === 1 ? ['A'] : ['A', 'B']; try { for (const n of copies) K.inMod(S, n); } catch (e) { console.error(e.message); return 2; }
  const ports = Object.assign({ A: 28960, B: 28970 }, S.ports);
  const dir = path.join(LOCAL, 'runs', new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 19).replace(/[:T]/g, '-')); fs.mkdirSync(dir, { recursive: true });
  const out = m => { console.log(m); fs.appendFileSync(path.join(dir, 'verdict.txt'), m + '\n'); };
  const files = n => ({ dll: K.inCopy(S, n, 'winmm.dll'), status: K.inMod(S, n, 'status.json'), log: K.inMod(S, n, 'cw3coop.log'), csv: K.inMod(S, n, 'pilot.csv') });
  if (o.script && !o.package && !o.install) { console.error('--script needs --package or --install: both copies must get the same scripts'); return 2; }
  const packed = o.package ? unpack(o.package, dir) : o.script ? ownScripts(dir, S.copies.A) : '', extra = o.script ? addScript(o.script, packed) : null, built = path.resolve(o.dll || (o.package ? path.join(packed, 'mod', 'winmm.dll') : path.join(ROOT, 'build', 'winmm.dll'))), same = (a, b) => { try { return fs.readFileSync(a).equals(fs.readFileSync(b)); } catch { return false; } };
  const limit = +(o.seconds || (returning ? 1200 : touring ? Math.min(5390, Math.ceil(90 + stops.reduce((s, x) => s + 240 + minutesAt(x, minutes) * 60, 0))) : Math.min(890, 60 + Object.keys(LEVEL).slice(0, LEVEL[goal]).reduce((s, k) => s + CHECKS[k].limit, 0)) + Math.max(0, minutes * 60 - M5_SECONDS)));

  if (touring && limit === 5390) console.log('Note: this may take longer than a test is allowed to (90 minutes). The last stops may get no turn.');
  const map = o.map || (LEVEL[goal] >= 4 ? 'sp_ny_manhattan' : LEVEL[goal] === 3 ? 'so_ied_berlin' : ''), both = { CW3_DEV: 1, CW3_AUTO: 1, CW3_PILOT: o.pilot || (touring || returning ? 'play' : 'square'), CW3_GOD: o.god || returning ? 1 : 0, ...(map && !touring ? { CW3_MAP: map } : {}), ...(o.start ? { CW3_START: o.start } : {}), ...o.set };
  const routes = routesText(o.routes ? path.resolve(o.routes) : undefined);
  const env = { A: { CW3_ROLE: 'host', CW3_PORT: ports.A, ...both, ...(touring ? { CW3_AUTO: 0 } : {}) /* the tour itself says what to host */, ...o.enva }, B: { CW3_ROLE: 'join', CW3_PORT: ports.B, CW3_PEER: '127.0.0.1:' + ports.A, CW3_PLAYER_ID: 1 /* same account, other instance */, ...both, ...o.envb } };
  const args = [GAME, 'start', copies.length > 1 ? 'pair' : 'A', '--name', o.name || process.env.CW3_NAME || 'pair', '--test', touring ? 'tour' : returning ? 'checkpoint' : goal, '--seconds', limit, '--wait', o.wait || 90, '--owner', process.pid];
  if (o.install || o.dll || packed) args.push('--dll', built); if (o.install || packed) args.push('--scripts', packed || 'yes');
  for (const n of copies) for (const k in env[n]) args.push('--env' + n.toLowerCase(), `${k}=${env[n][k]}`);

  const before = (readJson(CURRENT) || {}).id, starter = spawn(process.execPath, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }); let said = '', left = null;
  starter.stdout.on('data', d => { said += d; }); starter.stderr.on('data', d => { said += d; }); starter.on('exit', c => { left = c; });
  const folders = copies.map(n => S.copies[n]); warm(folders, touring ? stops[0].map : map);
  let mine = null; const run = () => { const s = readJson(CURRENT); return s && s.id !== before && s.owner === process.pid ? s : null; };
  // The next test may not want our test script: take it away while the turn is still ours. The games have read it already. When we are ended
  // from outside it stays; tools/game.js takes it away before the next run starts its games.
  const tidy = () => { if (extra && mine && (readJson(CURRENT) || {}).id === mine.id) for (const n of copies) try { const f = K.inMod(S, n, TEST_SCRIPT); if (fs.readFileSync(f).equals(extra)) fs.rmSync(f); } catch { } };
  const stop = result => { tidy(); if (mine) spawnSync(process.execPath, [GAME, 'stop', '--result', result], { windowsHide: true, timeout: 40000 }); else starter.kill(); };
  const dieClean = () => { stop('failed'); process.exit(130); }; process.on('SIGINT', dieClean); process.on('SIGTERM', dieClean); // and if we are killed outright, game.js notices (--owner)
  let told = ''; while (!(mine = run())) { if (left !== null && !(mine = run())) { out('NOT STARTED\n' + said.trim()); return left || 1; } const w = said.trim().split('\n').pop(); if (w !== told) { told = w; if (w) console.log(w); } await sleep(200); }

  for (const n of copies) try { fs.writeFileSync(K.inMod(S, n, 'routes.txt'), routes); } catch (e) { out('routes.txt: ' + e.message); }
  const old = o.install || o.dll || packed ? [] : copies.filter(n => fs.existsSync(built) && !same(built, files(n).dll)); if (old.length) out(`Note: not in copy ${old.join(' and ')}: the newest build of the mod (--install puts it there).`);

  const C = {}; for (const n of copies) C[n] = { f: files(n), s: {}, world: {}, p0: {}, p1: {}, from: size(files(n).log), seen: 0, crash: '', ever: [], lines: [] };
  const began = Date.now(), at = () => Math.round((Date.now() - began) / 1000), reached = [], timeline = []; let stepAt = Date.now(), realSince = 0, why = '', verdict = '', cmp = compare({}, {}), tick = 0, seen = 0 /* LOOK lines the tour has told already */; const looks = [];
  // Takes a picture of each game. Gives back what is wrong with it, '' when all is well; that also goes into the verdict as a LOOK.
  const picture = name => {
    const r = spawnSync(process.execPath, [GAME, 'shot', '--out', `${path.basename(dir)}-${name}`], { encoding: 'utf8', windowsHide: true, timeout: 60000 }), wrong = lostPictures(r); for (const m of (r.stdout || '').matchAll(/([A-Z]:[\\/][^\n]*?\.png)/gi)) try { fs.copyFileSync(m[1], path.join(dir, path.basename(m[1]).replace(path.basename(dir) + '-', ''))); } catch (e) { wrong.push(e.message); }
    if (!wrong.length) return ''; const text = `no picture "${name}": ${wrong.join(' / ')}`; out(`+${at()}s ${text}`); if (!touring) looks.push(text); return text;
  };
  const command = (n, text) => fs.appendFileSync(K.inMod(S, n, 'commands.txt'), text + '\r\n');
  // The last picture waits until both test players look at each other, so it can show whether each PC draws the other one.
  const facing = async () => { const playing = !/^(1|square)$/i.test(String(both.CW3_PILOT)); if (playing) for (const n of copies) command(n, 'cw3_pilot look'); for (let i = 0; i < (playing ? 25 : 60) && copies.length > 1; i++) { if (copies.every(n => /look at the other/.test((readJson(C[n].f.status) || {}).pilot))) { await sleep(playing ? 2000 : 800); return; } const s = run(); if (!s || copies.some(n => (s.games[n] || {}).exited)) return; await sleep(400); } };
  const look = () => { // what both copies say right now
    tick++;
    const st = run() || mine; mine = st;
    for (const n of copies) {
      const c = C[n], g = st.games[n] || {}, s = readJson(c.f.status); c.game = g; c.up = !!g.pid && !g.exited && !!g.pictureAt;
      if (s && +s.pid === g.pid) { for (const k in s) if (s[k] !== c.s[k] && k !== 'frames') { timeline.push({ at: at(), copy: n, key: k, value: s[k] }); if (o.watch && !/^(p0|p1|world)$/.test(k)) console.log(`  +${at()}s ${n} ${k}: ${s[k]}`); } c.s = s; c.world = facts(s.world); c.p0 = facts(s.p0); c.p1 = facts(s.p1); }
      const len = size(c.f.log); if (len < c.from) c.from = c.seen = 0; if (len > c.from + c.seen) { const fd = fs.openSync(c.f.log, 'r'), b = Buffer.alloc(len - c.from - c.seen); fs.readSync(fd, b, 0, b.length, c.from + c.seen); fs.closeSync(fd); c.seen = len - c.from; const lines = b.toString('latin1').split(/\r?\n/), bad = lines.filter(l => /CRASH:/.test(l)); for (const l of lines) { if (l && !/status: /.test(l)) c.lines.push(l); const m = /status: (\w+) = (.*)/.exec(l); if (m && !/^(p0|p1|world|frames|pilot|pilot_goal)$/.test(m[1])) c.ever.push(m[1] + '=' + m[2]); } if (bad.length && !c.crash) c.crash = bad[0].replace(/^.*?CRASH:/, 'CRASH:'); }
    }
    if (copies.length > 1 && tick % 4 === 0) cmp = compare(trace(C.A.f.csv), trace(C.B.f.csv));
    return st;
  };
  const dead = st => { // why it cannot go on
    const gone = copies.find(n => C[n].game.exited), crash = copies.find(n => C[n].crash), box = copies.find(n => C[n].game.dialog), stuck = copies.find(n => { const [, s, mb] = /^(\d+) s without a picture(?:, reads (-?[\d.]+) MB)?/.exec(C[n].s.hang || '') || []; const loads = /^loading/.test(C[n].s.launch || ''); if (loads) C[n].loads = Date.now(); if (!loads && Date.now() - (C[n].loads || 0) < 12000) return false; /* just loaded: the DLL takes its word back within 5 s */ return +s >= (!loads ? HANG : +mb >= 0.2 ? HANG_READING : HANG_LOADING); });
    if (crash) return `copy ${crash} crashed: ${C[crash].crash.slice(0, 160)}`; if (gone) return `copy ${gone} ended by itself (code ${C[gone].game.exitCode})`; if (box) return `copy ${box} shows a message: ${C[box].game.dialog.slice(0, 160)}`;
    if (['closing', 'closed', 'failed'].includes(st.state)) return 'the test was closed: ' + (st.why || 'time is up'); return stuck ? `copy ${stuck} hangs: ${C[stuck].s.hang}` : '';
  };
  const wanted = map ? new RegExp(`^${map}$`, 'i') : null;
  // The next test in the queue empties these files as soon as we are closed, so take them before that, and once more after it when they are still ours.
  const collect = () => { for (const n of copies) { const c = C[n]; try { const b = fs.readFileSync(c.f.log); fs.writeFileSync(path.join(dir, n + '.log'), b.subarray(Math.min(c.from, b.length))); } catch { } for (const [f, t] of [[c.f.csv, '.csv'], [c.f.status, '.status.json'], ...['objects.csv', 'changes.csv', 'steps.csv', 'settings.csv', 'state.bin'].map(k => [path.join(path.dirname(c.f.csv), `sync-${k}`), `.sync-${k}`])]) try { if (fs.statSync(f).mtimeMs >= began) fs.copyFileSync(f, path.join(dir, n + t)); } catch { } } };
  if (returning) { const t = await comeBack({ C, copies, look, dead, command, picture, out, at, map: wanted, collect, dir }); verdict = t.verdict; why = t.why; }
  if (touring) { const t = await tour({ stops, C, copies, look, dead, command, picture, facing, out, at, minutes, room: Math.min(34, 259 - path.join(LOCAL, 'shots', `${path.basename(dir)}--begin-A.png`).length) /* Windows takes no longer path */, compared: () => cmp, ahead: m => warm(folders, m) }); verdict = t.verdict; why = t.why; seen = t.looks; }
  while (!verdict) {
    await sleep(500);
    const st = look(), r = { A: C.A, B: C.B, same: cmp, map: wanted, seconds: minutes * 60 };
    for (const k of Object.keys(LEVEL).slice(0, LEVEL[goal])) if (!reached.includes(k)) {
      if (!CHECKS[k].ok(r)) break;
      reached.push(k); stepAt = Date.now(); out(`+${at()}s ${k} reached: ${CHECKS[k].what}`); if (k !== 'M5') picture(k);
    }
    // A later milestone proves the earlier ones, even when a part words its status differently from what is expected here.
    for (const k of ['M4', 'M3']) if (LEVEL[goal] >= LEVEL[k] && !reached.includes(k) && copies.length > 1 && CHECKS[k].ok(r)) { for (const e of Object.keys(LEVEL).slice(0, LEVEL[k])) if (!reached.includes(e)) reached.push(e); stepAt = Date.now(); out(`+${at()}s ${k} reached: ${CHECKS[k].what}`); picture(k); }
    const next = Object.keys(LEVEL).find(k => !reached.includes(k) && LEVEL[k] <= LEVEL[goal]);
    if (!next) { verdict = 'PASSED'; why = CHECKS[goal].what; break; }
    const error = copies.find(n => C[n].s.game_error), half = copies.flatMap(n => WHOLE.filter(k => /^(off|only partly)/.test(C[n].s[k] || '')).map(k => `${k} on ${n}: ${C[n].s[k]}`)); why = dead(st); const real = copies.find(n => parting(C[n].s.sync) === 'real'); realSince = real ? realSince || Date.now() : 0;
    if (why); else if (half.length && reached.length) why = 'a part of the mod is not fully on. ' + half.join('; ');
    else if (error) why = `the game in copy ${error} reported an error: ${C[error].s.game_error}`;
    else if (cmp.first && cmp.count > 8 && LEVEL[next] >= 3) why = `the two PCs no longer agree: ${cmp.first.what} at mission time ${(cmp.first.t / 1000).toFixed(2)} s is ${cmp.first.A} on A and ${cmp.first.B} on B`;
    else if (real && Date.now() - realSince > REAL * 1000 && LEVEL[next] >= 3) why = `the two PCs no longer agree: sync on ${real} says ${C[real].s.sync}`;
    else if (Date.now() - stepAt > (next === 'M5' ? Math.max(CHECKS.M5.limit, minutes * 60 + 120) : CHECKS[next].limit) * 1000) why = `${next} was not reached (${CHECKS[next].what})`;
    if (why) verdict = 'FAILED at ' + next;
  }
  if (!touring) { // both alive and shooting is nothing when player two falls and is put back all the time
    look(); const circle = repeated(spoken(C.A.lines)), often = !circle && repeated(spoken(C.A.lines), SLOW), never = mustSay.find(w => !C.A.lines.some(l => l.includes(w)));
    if (often) looks.push(often.what); if (circle && verdict === 'PASSED') verdict = 'FAILED', why = circle.what; if (never && verdict === 'PASSED') verdict = 'NOT REACHED', why = `"${never}" was never said`;
  }
  if (!['closed', 'failed', 'passed'].includes(mine.state)) { if (C.A.world.running) await facing(); if (!touring) picture('end'); look(); collect(); if (o.keep && verdict === 'PASSED') { console.log(`Left open until ${new Date(mine.closesAt).toTimeString().slice(0, 8)} (--keep)`); while (run() && !['closed', 'failed'].includes(run().state)) await sleep(1000); } else stop(verdict === 'PASSED' ? 'passed' : 'failed'); }
  tidy(); if ((readJson(CURRENT) || {}).id === mine.id) collect();
  mine = run() || mine;
  // ---------------------------------------------------------------- the report
  for (const m of mine.notes || []) if (/^took away/.test(m)) out('Note: ' + m); else looks.push('the runner says: ' + m.split('\n')[0]); // tools/game.js, also when the real install has changed
  if (looks.length) out('\n' + looks.map(l => 'LOOK  ' + l).join('\n'));
  out(`\n${verdict}: ${why}${looks.length + seen ? `; look at the ${looks.length + seen > 1 ? looks.length + seen + ' lines' : 'line'} with LOOK above` : ''}\n${touring || returning ? '' : `Reached: ${reached.join(' ') || 'nothing'}`}   after ${at()} s`);
  for (const n of copies) {
    const c = C[n], g = mine.games[n] || {}; out(`\nCopy ${n} (${env[n].CW3_ROLE}, pid ${g.pid}, ${g.window ? g.window.size : 'no window'}, ${g.mem ? (g.mem / 2 ** 30).toFixed(1) + ' GB' : '-'}, ports ${(g.ports || []).join(', ') || '-'})`);
    for (const k in c.s) if (k !== 'pid') out(`  ${k.padEnd(14)} ${c.s[k]}`); if (!Object.keys(c.s).length) out('  the mod wrote no status'); if (c.crash) out('  ' + c.crash);
  }
  if (cmp.shared && !touring) out(`\nCompared ${cmp.shared} moments from ${(cmp.from / 1000).toFixed(1)} s to ${(cmp.last / 1000).toFixed(1)} s of mission time: ${cmp.first ? `${cmp.count} differ, first ${cmp.first.what} at ${(cmp.first.t / 1000).toFixed(2)} s (A ${cmp.first.A}, B ${cmp.first.B})` : 'both players are equal on both PCs'}`);
  for (const n of copies) { const seen = [...new Set(C[n].ever.filter(v => /^sync=first-diff/.test(v)).map(v => v.slice(5)))], real = seen.filter(v => parting(v) === 'real'); if (real.length) out(`\nCopy ${n}: the games DIFFERED: ${real.join('; ')}`); else if (seen.length) out(`\nWarning, copy ${n}: only the check number parted (${seen.join('; ')}${C[n].s.sync_jumps ? '; jumps: ' + C[n].s.sync_jumps : ''}). Everything else stayed equal, so this is no failure.`); }
  if (copies.length > 1) for (const d of parted(read(path.join(dir, 'A.sync-changes.csv')), read(path.join(dir, 'B.sync-changes.csv')))) out(`\nLevel ${d.level}: the objects part at level time ${d.t}\n  only on A: ${d.A.slice(0, 6).join(' | ') || 'nothing'}\n  only on B: ${d.B.slice(0, 6).join(' | ') || 'nothing'}`);
  if (copies.length > 1) { const text = settingsText(dir); if (text) out('\n' + text); }
  fs.writeFileSync(path.join(dir, 'timeline.jsonl'), timeline.map(x => JSON.stringify(x)).join('\n') + '\n'); try { fs.copyFileSync(path.join(LOCAL, 'gametests', 'runs', mine.id + '.log'), path.join(dir, 'runner.log')); } catch { }
  console.log('\nEverything is in local/runs/' + path.basename(dir)); return verdict === 'PASSED' ? 0 : 1;
}
// Both PCs wrote down their settings (src/sync.c does when their check numbers part): what tools/settings-diff.js says about the two files.
function settingsText(dir) {
  const there = ['A', 'B'].filter(n => fs.existsSync(path.join(dir, n + '.sync-settings.csv'))); if (!there.length) return ''; if (there.length < 2) return `Only copy ${there[0]} wrote sync-settings.csv, so there is nothing to compare it with.`;
  const r = spawnSync(process.execPath, [path.join(__dirname, 'settings-diff.js'), ...there.map(n => path.join(dir, n + '.sync-settings.csv'))], { encoding: 'utf8', windowsHide: true, timeout: 60000, maxBuffer: 1 << 26 }), lines = ((r.stdout || '') + (r.stderr || '')).trim().split(/\r?\n/);
  return 'What tools/settings-diff.js says about the two sync-settings.csv (A is the host, B the joiner):\n' + lines.slice(0, 40).map(l => '  ' + l).join('\n') + (lines.length > 40 ? `\n  ... and ${lines.length - 40} more lines` : '');
}
// ---------------------------------------------------------------- the tour: every stop in the same session, over cw3_host and cw3_leave
const TOUR = { load: 600 /* dead() ends a real hang much earlier */, menu: 60, settle: 6 }; // seconds
async function tour(x) {
  const { stops, C, copies, look, dead, command, facing, out, at, now = Date.now, rest = sleep /* the tests have a clock of their own */ } = x, rows = []; let why = '';
  const until = async (seconds, ok) => { for (const end = now() + seconds * 1000; now() < end;) { await rest(500); const st = look(); if ((why = dead(st))) return false; if (ok && ok()) return true; } return !ok; };
  const menu = c => c.up && /^(menu|lobby)/.test(c.s.launch || '');
  await until(TOUR.load, () => copies.every(n => menu(C[n])));
  for (let i = 0; i < stops.length && !why; i++) {
    const stop = stops[i], label = nameOf(stop), minutes = minutesAt(stop, x.minutes), { tied } = STOPS.known(stop), name = STOPS.pictureName(i, stop, x.room), began = now();
    const row = { stop: label, loaded: '', start: '', alive: '', moved: '', shot: '', errors: '', restarts: 0, sync: '', first: '', picture: name, looks: [], minutes: 0 }; rows.push(row);
    const picture = n => { const bad = x.picture(n); if (bad) row.looks.push(bad); };
    const fail = what => { if (!row.first) { row.first = what; out(`+${at()}s ${label}: ${what}`); } };
    const mark = {}; for (const n of copies) mark[n] = { line: C[n].lines.length, errors: C[n].s.script_errors, game: C[n].s.game_error, walked: [0, 0], shots: [0, 0], was: [C[n].p0, C[n].p1].map(p => ({ walked: (p && p.walked) || 0, shots: (p && p.shots) || 0 })) }; // the last stop may still stand in the status
    const fresh = n => C[n].lines.slice(mark[n].line), here = () => together(C, new RegExp(`^${stop.map}$`, 'i')) && copies.every(n => /^inlevel/.test(C[n].s.launch || ''));
    // Counters begin again at a restart, so add up what each stretch brought. Also: what went wrong first.
    let differs = null, told = 0; const watch = () => {
      const lines = fresh('A'), asked = lines.slice(told).map(t => /script: TEST picture (\S+)/.exec(t)).filter(Boolean); told = lines.length; for (const m of asked) picture(`${name}-${m[1].slice(0, 5)}`); // a test script says when; five letters like "begin", see room
      for (const n of copies) {
        const c = C[n], m = mark[n]; for (const p of [0, 1]) { const f = c['p' + p], w = m.was[p]; if (!f.ok || c.world.map !== stop.map) continue; for (const k of ['walked', 'shots']) { const d = f[k] - (f[k] < (w[k] || 0) ? 0 : w[k] || 0); if (d > 0) m[k][p] += d; w[k] = f[k]; } }
        const l = fresh(n), bad = STOPS.errorIn(l); if (bad) fail(`${n}: ${bad.replace(/^.*?(script error: |game error)/, '$1').slice(0, 140)}`);
        if (c.s.game_error && c.s.game_error !== m.game) fail(`${n}: game error ${c.s.game_error}`); if (/^failed/.test(c.s.launch || '')) fail(`${n}: ${c.s.launch}`); const apart = parting(c.s.sync); if (apart === 'real') fail(`${n}: sync ${c.s.sync}`); else if (apart && !row.number) { row.number = c.s.sync; row.looks.push(`only the check number parted (${c.s.sync})`); out(`+${at()}s ${label}: warning, only the check number parted, nothing else (${n}: ${c.s.sync})`); }
      }
      row.restarts = fresh('A').filter(t => /player two: over: /.test(t)).length; const over = fresh('A').find(t => /player two: over: /.test(t)); if (over) fail('restart, ' + over.replace(/^.*?over: /, ''));
      const circle = repeated(spoken(fresh('A'))); if (circle && !row.first) fail(circle.what), row.circle = true; else if (circle && row.circle) row.first = circle.what; // the number grows
      const cmp = x.compared(); if (cmp.first && cmp.count > 8 && !differs && here()) { differs = cmp.first; fail(`the PCs differ: ${cmp.first.what} at ${(cmp.first.t / 1000).toFixed(2)} s, A ${cmp.first.A}, B ${cmp.first.B}`); }
      return false;
    };
    out(`+${at()}s ${label}${minutes === (x.minutes || 1) ? '' : ` (${minutes} minutes)`}`); command('A', `cw3_host ${stop.typed || stop.map}${stop.start ? ' ' + stop.start : ''}`);
    const seen = copies.map(n => C[n].world.map === stop.map ? C[n].world.t : Infinity); // the same map as before: its clock has to begin again
    let again = copies.map(() => false); const loaded = await until(TOUR.load, () => { copies.forEach((n, k) => { if (C[n].world.map !== stop.map || C[n].world.t < seen[k] || !/^inlevel/.test(C[n].s.launch || '')) again[k] = true; }); watch(); return again.every(Boolean) && here(); });
    if (loaded) {
      row.loaded = `${Math.round((now() - began) / 1000)} s`; const said = (fresh('A').find(t => /launch: both players start /.test(t)) || '').match(/start point "([^"]*)"/); row.start = said ? said[1] || '(first)' : '?'; if (stop.start && said && said[1].toLowerCase() !== stop.start) fail(`the start point is "${said[1]}"`);
      if (stops[i + 1] && x.ahead) x.ahead(stops[i + 1].map); const from = now(); await facing(); picture(name + '-begin');
      await until(Math.max(1, minutes * 60 - TOUR.settle - (now() - from) / 1000), watch); row.minutes = Math.round((now() - from) / 6000) / 10; if (!why) { await facing(); picture(name + '-end'); look(); watch(); if (row.number) await until(4, watch); /* src/sync.c needs up to a second to see that a jump was the first of many, so a real difference */ }
    } else if (!why) fail(`not loaded in ${TOUR.load} s: A ${C.A.s.launch || '-'}, B ${C.B.s.launch || '-'}`), picture(name + '-stuck');
    const both = f => { const v = copies.map(n => f(n)); return v.every(Boolean) ? 'yes' : v.some(Boolean) ? 'only ' + copies.filter((n, k) => v[k]).join('') : 'no'; }, per = k => both(n => mark[n][k].every(v => v >= (k === 'walked' ? WALKED : SHOTS))) + ` (${mark.A[k].map(Math.round).join('/')})`;
    row.alive = loaded ? both(n => C[n].p0.alive && C[n].p1.alive) : ''; row.moved = loaded ? per('walked') : ''; row.shot = loaded ? per('shots') : ''; row.sync = loaded ? both(n => C[n].s.sync === 'ok' || parting(C[n].s.sync) === 'number') + (row.number ? ' (check number parted)' : '') + (x.compared().shared ? `, ${x.compared().shared - x.compared().count}/${x.compared().shared}` : '') : '';
    row.errors = loaded ? STOPS.errorsText(copies.map(n => C[n].s.script_errors)) : copies.map(() => '-').join('/'); if (why) fail(why);
    if (row.alive && row.alive !== 'yes') fail('not both alive at the end'); if (/^(no|only)/.test(row.moved) && !tied) fail('not both moved'); if (/^(no|only)/.test(row.shot) && !tied) fail('not both shot');
    if (loaded) { let csv = ''; try { csv = fs.readFileSync(C.A.f.csv, 'utf8'); } catch { } const spot = STOPS.inOneSpot(csv); if (spot) row.looks.push(`both stood in one another at ${spot.at} for ${Math.round(spot.ms / 1000)} s and did not move, from ${spot.from} ms: a scene, or are they stuck?`); }
    STOPS.judge(row, stop, fresh('A'), fresh('B')); if (row.result !== 'FAILED' && row.missing) out(`+${at()}s ${label}: not reached, ${row.missing}`);
    if (!why) { command('A', 'cw3_leave'); if (!await until(TOUR.menu, () => /^menu/.test(C.A.s.launch || '') && menu(C.B))) { fail(why || 'cw3_leave does not lead back to the menu: A ' + C.A.s.launch + ', B ' + C.B.s.launch); row.result = 'FAILED'; why = why || 'the session did not get back to the menu'; } } // also a crash on the way out of the last mission
  }
  const r = STOPS.tourReport(rows, stops.slice(rows.length).map(nameOf)); out(r.text); return { verdict: r.verdict, why: why ? `${why} (${r.why})` : r.why, looks: r.looks, rows };
}
// ---------------------------------------------------------------- the checkpoint test: past a checkpoint, both die, both come back there
const BACK = { near: 200, away: 300 /* units: this close to the place they saved at counts as "there", this far away as "somewhere else" */, same: 20000 /* ms of play after the load that have to be equal */, down: 30 /* health: less than this is down or dead */, own: 150, load: 240, walk: 60, die: 15, after: 75 /* seconds */ };
const flat = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], (a[2] || 0) - (b[2] || 0)), spot = p => p ? p.map(Math.round).join(' ') : 'nowhere';
// What one copy's log tells about it, every list in order. Times are the level's own, in ms; line is where it stands in the log.
function story(log) {
  const o = { asked: [], shared: [], overs: [], fails: [], loads: [], levels: [], parts: [], compared: [], errors: [], notes: [], places: [] };
  log.split(/\r?\n/).forEach((l, line) => {
    const t = l.replace(/^\S+ \S+ \[ *\d+\] /, ''); let m;
    if ((m = /^checkpoint: asked for at (\d+) ms/.exec(t))) o.asked.push({ line, t: +m[1] });
    else if ((m = /^checkpoint: both PCs hold the one from (\d+) ms/.exec(t))) o.shared.push({ line, t: +m[1] });
    else if ((m = /^script: player two: over: (.*)/.exec(t))) o.overs.push({ line, why: m[1] });
    else if ((m = /^mission: (.*) at (\d+) ms, back at \d+ ms/.exec(t))) o.fails.push({ line, why: m[1], t: +m[2] });
    else if ((m = /^checkpoint: loading the one from (\d+) ms, (.*)/.exec(t))) o.loads.push({ line, t: +m[1], how: m[2] });
    else if (/^mission: the level starts again/.test(t)) o.loads.push({ line, t: 0, how: t.slice(9) });
    else if ((m = /^sync: level \d+ starts at level time (\d+) as \w+: check (\w+), .*?host: health (-?\d+),.*? at (\S+) (\S+) (\S+); joiner: health (-?\d+),.*? at (\S+) (\S+) (\S+)/.exec(t))) o.levels.push({ line, t: +m[1], check: m[2], rest: t.replace(/^.*?: check \w+, /, ''), health: [+m[3], +m[7]], at: [m.slice(4, 7).map(parseFloat), m.slice(8, 11).map(parseFloat)] });
    else if ((m = /^status: sync = (first-diff.*)/.exec(t)) || (m = /^sync: (FIRST DIFFERENCE in (?!check number).*)/.exec(t))) o.parts.push({ line, what: m[1], kind: parting(m[1]) || 'real' });
    else if (/^status: sync = ok/.test(t)) o.compared.push({ line });
    else if (STOPS.errorIn([t])) o.errors.push({ line, what: t });
    else if ((m = /^script: TEST (.*)/.exec(t))) o.notes.push({ line, what: m[1] });
    else if ((m = /^status: p([01]) = (.*)/.exec(t))) { const f = facts(m[2]); if (f.ok) o.places.push({ line, p: +m[1], ...f }); }
  });
  return o;
}
// All stretches of a pilot.csv: one for each time the mission began, was restarted or loaded.
function stretches(csv) { const o = []; for (const l of csv.split(/\r?\n/)) { const c = l.split(','); if (c[0] === 'map') o.push({ map: c[1], runs: 1, rows: new Map() }); else if (c.length === 11 && o.length) o[o.length - 1].rows.set(+c[0], c.slice(1).map(Number)); } return o; }
// Judges a run from {A, B}: each {log, csv} as text. Gives one line per question: ok true, false, or null = worth a look but no failure.
function cameBack(run) {
  const checks = [], say = (ok, name, text) => { checks.push({ ok, name, text }); return ok; }, copies = ['A', 'B'], S = {}, R = {};
  for (const n of copies) { S[n] = story(run[n].log); R[n] = stretches(run[n].csv || ''); }
  const each = f => copies.map(n => f(S[n], n)), all = f => each(f).every(Boolean), only = f => copies.filter(n => !f(S[n], n)).join(' and ');
  const load = {}, cp = {}, next = {}, was = {}, now = {}; // per copy: the first load, the last checkpoint both held before it, the level it led to, and the two stretches of pilot.csv
  for (const n of copies) { const s = S[n]; load[n] = s.loads[0]; cp[n] = s.shared.filter(c => !load[n] || c.line < load[n].line).pop(); next[n] = load[n] && s.levels.find(l => l.line > load[n].line); const fail = s.fails[0], i = R[n].findIndex((b, k) => { const after = R[n][k + 1]; return after && cp[n] && Math.abs([...after.rows.keys()][0] - cp[n].t) <= 500 && (!fail || [...b.rows.keys()].some(t => t >= fail.t - 1000)); }); was[n] = i >= 0 ? R[n][i] : R[n][0]; now[n] = i >= 0 ? R[n][i + 1] : null; }
  const T = cp.A && cp.B && cp.A.t === cp.B.t ? cp.A.t : 0;
  // Where a player stood at a level time of the first stretch: the closest line of pilot.csv, else of the log.
  const stood = (n, p, t) => { const rows = was[n] ? [...was[n].rows] : [], r = rows.reduce((b, x) => (!b || Math.abs(x[0] - t) < Math.abs(b[0] - t) ? x : b), null); if (r && Math.abs(r[0] - t) <= 250) return r[1].slice(p * 5, p * 5 + 3); const l = S[n].places.filter(x => x.p === p && (!load[n] || x.line < load[n].line) && Math.abs(x.t - t) <= 1500).sort((a, b) => Math.abs(a.t - t) - Math.abs(b.t - t))[0]; return l ? [l.x, l.y, l.z] : null; };
  const P = [0, 1].map(p => T ? stood('A', p, T) || stood('B', p, T) : null), first = copies.map(n => S[n].levels[0])[0], begin = was.A && [...was.A.rows].find(r => r[0] >= 1500), start = [0, 1].map(p => begin ? begin[1].slice(p * 5, p * 5 + 3) : first ? first.at[p] : null);

  const none = 'there is no such checkpoint', known = all(s => s.levels.length); // a log without a level proves nothing
  say(!!T, 'both PCs hold the same checkpoint', T ? `from level time ${T} ms, host at ${spot(P[0])}, joiner at ${spot(P[1])}` : `A: ${cp.A ? cp.A.t + ' ms' : 'none'}, B: ${cp.B ? cp.B.t + ' ms' : 'none'}`);
  if (!T) say(false, 'the mission made it by itself', none), say(false, 'it is not at the start', none);
  else {
    const asked = S.A.asked.some(a => Math.abs(a.t - T) <= 100), helped = S.A.notes.filter(x => x.line < cp.A.line && /^(moved|checks off)/.test(x.what)).map(x => x.what);
    say(asked ? false : helped.some(x => /^checks off/.test(x)) ? null : true, 'the mission made it by itself', asked ? 'no, cw3_checkpoint asked for it' : helped.length ? 'with help of the test script: ' + helped.join('; ') : 'yes');
    const d = P.map((p, i) => p && start[i] ? flat(p, start[i]) : 0), early = !!begin && T <= begin[0]; // before that the mission may still move them to the start point
    say(!early && d.every(x => x >= BACK.away), 'it is not at the start', early ? `it was made at ${T} ms, when the mission had only begun` : `${d.map(Math.round).join(' and ')} units from where they began`);
  }
  const died = f => f && f.overs[0] && /^player\d died/.test(f.overs[0].why), failAt = each(s => (s.fails[0] || {}).t), hurt = each(s => s.overs[0] ? s.overs[0].why : 'nothing');
  // The log names one player only. pilot.csv has the health of both: who is dead has 0, who is down has 2 and then gets 10 more every 250 ms (run 2026-12-23-06-42-20).
  const low = [0, 1].map(p => Math.max(...copies.map(n => Math.min(...(was[n] && failAt[0] ? [...was[n].rows] : []).filter(r => r[0] >= failAt[0] && r[0] <= failAt[0] + 500).map(r => r[1][p * 5 + 3]))))), fell = all(died) && hurt[0] === hurt[1] && failAt[0] === failAt[1] && !!failAt[0];
  say(!fell ? false : !low.some(h => h <= 0) || !low.every(Number.isFinite) ? null : low.every(h => h < BACK.down), 'both died', all(died) ? `${hurt[0] === hurt[1] ? hurt[0] : `A says ${hurt[0]}, B says ${hurt[1]}`}, at level time ${failAt.join(' on A and ')} ms on B, ${low.every(Number.isFinite) ? `health in pilot.csv then ${low.join(' and ')}` : 'pilot.csv does not show it'}` : `A says ${hurt[0]}, B says ${hurt[1]}${S.A.fails[0] ? '; ' + S.A.fails[0].why : ''}`);
  if (!T) say(false, 'they had walked on', none);
  else { const at = [0, 1].map(p => failAt[0] ? stood('A', p, failAt[0]) : null), d = at.map((q, i) => q && P[i] ? flat(q, P[i]) : 0); say(d.every(x => x >= BACK.away), 'they had walked on', `${d.map(Math.round).join(' and ')} units from the checkpoint when it ended`); }
  say(!!T && all((s, n) => load[n] && load[n].t === T) && /both players/.test(load.A.how) && /as the partner does/.test(load.B.how), 'both PCs loaded that checkpoint', each((s, n) => load[n] ? `${n} ${load[n].t ? `the one from ${load[n].t} ms, ${load[n].how}` : load[n].how}` : `${n} nothing`).join('; '));
  say(!!T && all((s, n) => next[n] && next[n].t >= T && next[n].t <= T + 200) && next.A.t === next.B.t, 'the clock went back to it', each((s, n) => `${n} ${next[n] ? `goes on at ${next[n].t} ms` : 'did not go on'}`).join(', ') + `, the checkpoint is from ${T} ms`);
  const back = each((s, n) => next[n] && next[n].at.map((q, i) => P[i] ? flat(q, P[i]) : Infinity)), health = each((s, n) => next[n] ? next[n].health : [0, 0]);
  say(back.every(b => b && b.every(x => x <= BACK.near)), 'both stand where they were then', each((s, n) => next[n] ? `${n} ${back[n === 'A' ? 0 : 1].map(x => Number.isFinite(x) ? Math.round(x) : '?').join(' and ')} units away` : `${n} unknown`).join(', '));
  const later = (n, p) => next[n] ? S[n].places.filter(x => x.p === p && x.line > next[n].line) : [], last = (n, p) => later(n, p).pop() || {}, most = (n, p, k) => Math.max(0, ...later(n, p).map(x => x[k] || 0));
  say(health.every(h => h.every(x => x > 0)) && all((s, n) => [0, 1].every(p => last(n, p).alive === 1)), 'both are alive, then and later', each((s, n) => `${n} health ${health[n === 'A' ? 0 : 1].join(' and ')}, later ${[0, 1].map(p => last(n, p).health ?? '?').join(' and ')}`).join('; '));
  say(all((s, n) => [0, 1].every(p => most(n, p, 'walked') >= WALKED)), 'both can walk', each((s, n) => `${n} ${[0, 1].map(p => Math.round(most(n, p, 'walked'))).join(' and ')} units`).join(', '));
  say(all((s, n) => [0, 1].every(p => most(n, p, 'shots') >= SHOTS)), 'both can shoot', each((s, n) => `${n} ${[0, 1].map(p => most(n, p, 'shots')).join(' and ')} shots`).join(', '));
  const c = now.A && now.B ? compare(now.A, now.B) : compare({}, {}), long = c.last - c.from;
  say(!c.first && long >= BACK.same && c.shared >= long / 250 * 0.9, `the same on both PCs for ${BACK.same / 1000} s after it`, c.first ? `${c.count} of ${c.shared} moments differ, first ${c.first.what} at ${c.first.t} ms: A ${c.first.A}, B ${c.first.B}` : `${c.shared} moments compared over ${(long / 1000).toFixed(1)} s${c.shared ? ', all equal' : ', so nothing is known'}`);
  const parts = copies.flatMap(n => S[n].parts.map(x => ({ n, ...x, after: !!load[n] && x.line > load[n].line })));
  // Both loaded the same, so what src/sync.c writes about the first step has to be equal. A check number that parts there it takes as the start, without a word in its status.
  if (next.A && next.B && next.A.t === next.B.t) { const a = next.A, b = next.B; if (a.rest !== b.rest) parts.push({ n: 'both', after: true, kind: 'real', what: `they go on with different numbers, A ${a.rest}, B ${b.rest}` }); else if (a.check !== b.check) parts.push({ n: 'both', after: true, kind: 'number', what: `only the check numbers differ in the first step, ${a.check} and ${b.check}` }); }
  const real = parts.filter(x => x.kind === 'real'), blind = next.A && !S.A.compared.some(x => x.line > next.A.line) && !parts.some(x => x.n === 'A' && x.after);
  say(real.length || !known ? false : parts.length || blind ? null : true, 'nothing parted', !known ? 'not both logs have a level' : parts.length ? parts.slice(0, 3).map(x => `${x.n}, ${x.after ? 'after' : 'before'} the load: ${x.what.slice(0, 160)}`).join('; ') : blind ? 'no difference in either log, but the host never got the joiner\'s numbers after the load (no "sync = ok")' : 'no difference in either log');
  say(all(s => s.loads.length === 1), 'it happened once', all(s => s.loads.length === 1) ? 'no other load or restart' : `A went back ${S.A.loads.length} times, B ${S.B.loads.length}`);
  const errors = copies.flatMap(n => S[n].errors.map(x => `${n}: ${x.what.slice(0, 160)}`)); say(known && !errors.length, 'no script errors', !known ? 'not both logs have a level' : errors.length ? `${errors.length}, first ${errors[0]}` : 'none in either log');
  return { checks, ok: checks.every(x => x.ok !== false), T, P };
}
const cameBackText = r => r.checks.map(c => `${c.ok ? 'PASS' : c.ok === null ? 'LOOK' : 'FAIL'}  ${c.name}: ${c.text}`).join('\n');
// The run itself: they play until both PCs hold a checkpoint that is not at the start, walk on, die, and play on from there.
async function comeBack(x) {
  const { C, copies, look, dead, command, picture, out, at, map, collect, dir, now = Date.now, rest = sleep /* the self-test has a clock of its own */ } = x; let why = '';
  const until = async (seconds, ok) => { for (const end = now() + seconds * 1000; now() < end;) { await rest(300); if ((why = dead(look()) || broken())) return false; if (ok()) return true; } return false; };
  const broken = () => { const bad = copies.find(n => C[n].s.game_error), half = copies.flatMap(n => WHOLE.filter(k => /^(off|only partly)/.test(C[n].s[k] || '')).map(k => `${k} on ${n}: ${C[n].s[k]}`)); return bad ? `the game in copy ${bad} reported an error: ${C[bad].s.game_error}` : half.length ? 'a part of the mod is not fully on. ' + half.join('; ') : ''; };
  const both = f => copies.every(n => f(C[n], n)), said = (n, re) => C[n].lines.filter(l => re.test(l)), more = re => { const had = copies.map(n => said(n, re).length); return () => copies.every((n, i) => said(n, re).length > had[i]); };
  const held = () => { const [a, b] = copies.map(n => said(n, /checkpoint: both PCs hold the one from \d+ ms/).map(l => +/from (\d+) ms/.exec(l)[1])); return a.filter(t => b.includes(t)).pop() || 0; };
  const here = () => [C.A.p0, C.A.p1].map(p => [p.x, p.y, p.z]), then = t => { let best = null; for (const [k, v] of trace(C.A.f.csv).rows) if (!best || Math.abs(k - t) < Math.abs(best[0] - t)) best = [k, v]; return best && [0, 1].map(p => best[1].slice(p * 5, p * 5 + 3)); };
  const apart = (a, b) => a && b ? Math.min(...a.map((p, i) => flat(p, b[i]))) : 0;
  const play = async () => {
    if (!await until(BACK.load * 2, () => both(c => inMission(c, map) && c.world.t >= 2000))) return why || `not both in the mission: A ${C.A.s.launch || '-'}, B ${C.B.s.launch || '-'}`;
    const begin = here(), began = C.A.p0.t || 0, off = copies.filter(n => !/^ready/.test(C[n].s.checkpoints || '')); out(`+${at()}s both are in the mission, at ${begin.map(spot).join(' and ')}`); picture('1-begin');
    if (off.length) return `checkpoints are not ready in copy ${off.join(' and ')}: ${C[off[0]].s.checkpoints || 'no status'}`;
    const good = () => { const t = held(); return t > began && apart(then(t), begin) >= BACK.away; };
    if (!await until(BACK.own, good)) {
      if (why) return why; out(`+${at()}s the mission made no checkpoint away from the start in ${BACK.own} s, so cw3_checkpoint asks for one (that question stays a failure)`);
      const again = more(/checkpoint: both PCs hold the one from/); command('A', 'cw3_checkpoint'); if (!await until(20, again)) return why || 'no checkpoint at all, not even with cw3_checkpoint';
    }
    out(`+${at()}s both PCs hold the checkpoint from ${held()} ms, at ${(then(held()) || []).map(spot).join(' and ')}`); picture('2-checkpoint');
    const since = now(); if (!await until(BACK.walk, () => now() - since > 5000 && apart(then(held()), here()) >= BACK.away + 100)) { if (why) return why; out(`+${at()}s they did not get far from it, going on all the same`); }
    const T = held(), over = more(/player two: over: /), start = more(/sync: level \d+ starts at level time/); out(`+${at()}s now both die, at ${here().map(spot).join(' and ')}`); command('A', 'cw3_god 0');
    if (!await until(BACK.die, over)) { if (why) return why; out(`+${at()}s nobody died after cw3_god 0 (is the test script in the copies?), so cw3_fail ends it (that question stays a failure)`); command('A', 'cw3_fail'); }
    if (!await until(BACK.load, start)) return why || 'no new start after the deaths';
    const from = +(/level time (\d+)/.exec(said('A', /sync: level \d+ starts at level time/).pop()) || [])[1]; await until(20, () => both(c => c.world.t >= from && c.world.t < from + 15000));
    if (why) return why; out(`+${at()}s both go on at ${from} ms, at ${here().map(spot).join(' and ')} (checkpoint from ${T} ms)`); for (const n of copies) command(n, 'cw3_pilot square'); picture('3-back');
    await until(BACK.after, () => both(c => c.world.t >= from + BACK.same + 2500 && ['p0', 'p1'].every(p => c[p].walked >= WALKED && c[p].shots >= SHOTS))); return why;
  };
  const stopped = await play(); collect(); const r = cameBack(Object.fromEntries(copies.map(n => [n, { log: read(path.join(dir, n + '.log')), csv: read(path.join(dir, n + '.csv')) }])));
  const failed = r.checks.filter(c => c.ok === false), unsure = r.checks.filter(c => c.ok === null).map(c => c.name); out('\n' + cameBackText(r)); return { verdict: r.ok && !stopped ? 'PASSED' : 'FAILED', why: stopped || (failed.length ? `${failed.length} of ${r.checks.length} questions failed: ${failed.map(c => c.name).join(', ')}` : 'past a checkpoint, both died, both came back there' + (unsure.length ? `, but look at: ${unsure.join(', ')}` : '')) };
}
module.exports = { lostPictures, settingsText, facts, trace, compare, parting, CHECKS, routesText, routeFrom, startsOf, stopsFrom, tour, ownScripts, addScript, story, cameBack, cameBackText, comeBack };
if (require.main === module) main().then(c => process.exit(c), e => { console.error(e.stack); process.exit(1); });
