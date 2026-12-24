'use strict';
// Runs all tests of the mission scripts (content/tests), three at a time. None of them starts the game: content/standin.js plays
// the scripts instead. They need the level files of a test copy (local/game.json) or of the game folder given.
//   node content/test.js [game folder] [--log] [--only <part of a test's name>]
const { execFile } = require('child_process'), fs = require('fs'), path = require('path'), os = require('os');
const args = process.argv.slice(2), at = args.indexOf('--only'), only = at < 0 ? '' : args.splice(at, 2)[1] || '';
const dir = path.join(__dirname, 'tests'), files = fs.readdirSync(dir).filter(f => f.endsWith('.js') && f.includes(only)), LOG = args.includes('--log');
let good = 0, bad = 0, next = 0;
if (!files.length) { console.log(`No test is called ${only}.`); process.exit(1); }
function run() {
  const f = files[next++]; if (!f) return;
  const child = execFile(process.execPath, [path.join(dir, f), ...args], { maxBuffer: 1 << 26, timeout: 120000 }, (error, out, err) => {
    const sum = /(\d+) checks passed, (\d+) failed/.exec(out), wrong = out.split('\n').filter(l => /^ {2}BAD/.test(l));
    if (sum) { good += +sum[1]; bad += +sum[2]; }
    if (!sum || (error && !+sum[2]) || !+sum[1]) { bad++; wrong.push('  BAD ' + (error && error.killed ? 'took longer than 2 minutes' : 'did not run to its end: ' + String(err || error || 'no checks').trim().split('\n').slice(0, 6).join('\n      '))); }
    console.log(`${wrong.length ? 'BAD' : 'ok '} ${f.replace('.js', '')}: ${sum ? sum[1] + ' checks passed' : 'no result'}${LOG ? '\n' + out : wrong.length ? '\n' + wrong.join('\n') : ''}`);
    if (next < files.length) run(); else if (!--running) { console.log(`${good} checks passed, ${bad} failed in ${files.length} tests`); process.exitCode = bad ? 1 : 0; }
  });
  try { os.setPriority(child.pid, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch { } // others may be using this PC
}
let running = Math.min(3, files.length); for (let i = 0; i < running; i++) run();
