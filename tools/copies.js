'use strict';
// The one place that says which folders of the game our test tools may touch: the two test copies named in local/game.json. tools/game.js,
// tools/pair.js and tools/when-idle.js take every path in a copy from here. Refused, before anything is started or written:
//   - a copy that is the real install, lies in it or around it, lies in any Steam library, or is the other copy
//   - a path that leaves the copy, by ".." or by a link (junction) somewhere on the way
//   - a setting of the game that sends its own files somewhere else (fs_...)
// Tests: node tools/test.js
const fs = require('fs'), path = require('path');
const EXE = 'iw5sp.exe', NAMES = ['A', 'B'];
// Loads with every mission when it is there (src/scripts.c). tools/pair.js --script puts it in for one run.
const TEST_SCRIPT = 'scripts/maps/_cw3_main.gscbin';

class Refused extends Error { }
const refuse = why => { throw new Refused('Refused, nothing was changed: ' + why); };
const low = p => path.resolve(p).toLowerCase();
const within = (p, dir) => { const a = low(p), b = low(dir).replace(/[\\/]+$/, ''); return a === b || a.startsWith(b + path.sep); };

// Where a path really leads, links followed. What is not there yet counts from the last folder that is.
function real(p) {
  const rest = [];
  for (let at = path.resolve(p); ; at = path.dirname(at)) {
    try { return path.join(fs.realpathSync.native(at), ...rest); } catch { }
    let link = false; try { link = fs.lstatSync(at).isSymbolicLink(); } catch { }
    if (link) refuse(`${at} is a link that leads nowhere`);
    if (path.dirname(at) === at) return path.join(at, ...rest);
    rest.unshift(path.basename(at));
  }
}

// The folder of copy n, or an error that says why nobody may touch it.
function folder(S, n) {
  const all = (S && S.copies) || {}, dir = all[n];
  if (!NAMES.includes(n)) refuse(`there is no test copy "${n}", only ${NAMES.join(' and ')}`);
  if (typeof dir !== 'string' || !path.isAbsolute(dir)) refuse(`local/game.json has no whole path for copy ${n}`);
  for (const p of [path.resolve(dir), real(dir)]) {
    if (/[\\/]steamapps([\\/]|$)/i.test(p)) refuse(`copy ${n} is in a Steam library (${p})`);
    if (path.dirname(p) === p) refuse(`copy ${n} is a whole drive (${p})`);
    for (const r of S.steamInstall ? [S.steamInstall, real(S.steamInstall)] : []) if (within(p, r) || within(r, p)) refuse(`copy ${n} is the real install, or in it or around it (${p})`);
    for (const m of NAMES) if (m !== n && typeof all[m] === 'string' && (within(p, real(all[m])) || within(real(all[m]), p))) refuse(`copy ${n} and copy ${m} are not two folders (${p})`);
  }
  return path.resolve(dir);
}
// A file or folder in copy n. Every write and every delete in a copy goes through this.
function inCopy(S, n, ...parts) {
  const dir = folder(S, n), p = path.resolve(dir, ...parts);
  if (!within(p, dir) || low(p) === low(dir)) refuse(`${path.join(...parts)} is not in copy ${n}`);
  if (!within(real(p), real(dir))) refuse(`${p} leads out of copy ${n}, to ${real(p)}`);
  return p;
}
const inMod = (S, n, ...parts) => inCopy(S, n, S.modFolder || 'cw3coop', ...parts);

// Settings of the game that make it write somewhere else than in its own folder.
function checkWords(words) { for (const w of words) if (/\bfs_\w+/i.test(String(w))) refuse(`${/\bfs_\w+/i.exec(String(w))[0]} would send the game's files to another folder`); }

// A name for a file of ours (a picture), not a way to another folder.
function plainName(name) { if (!/^[\w][\w .()+-]*$/.test(name) || /\.\.|[. ]$/.test(name)) refuse(`"${name}" is no plain file name`); return name; }

// Our own little test programs have the game's name too (build.cmd, the launcher's tests in the temp folder). The game is 5.6 MB.
function standIn(p, root) { if (root && within(p, root)) return true; try { return fs.statSync(p).size < 2 ** 20; } catch { return false; } }
const isCopy = (S, p) => NAMES.some(n => typeof ((S && S.copies) || {})[n] === 'string' && within(p, S.copies[n]) && low(p) !== low(S.copies[n]));
// The installed game: a program with the game's name that is neither in a test copy nor one of our little ones.
const ownersGame = (S, p, root) => !!p && !isCopy(S, p) && !standIn(p, root);

// A test script that a run left behind because it was ended from outside: it would run with every later test. Only for whoever has the turn.
function dropTestScript(S) {
  const gone = [];
  for (const n of NAMES) if (((S && S.copies) || {})[n]) { const f = inMod(S, n, TEST_SCRIPT); if (fs.existsSync(f)) { fs.rmSync(f); gone.push(n); } }
  return gone;
}

module.exports = { Refused, folder, inCopy, inMod, checkWords, plainName, standIn, isCopy, ownersGame, dropTestScript, within, real, EXE, NAMES, TEST_SCRIPT };
