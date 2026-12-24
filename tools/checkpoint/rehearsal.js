'use strict';
// Rehearses a whole checkpoint run without the game: a copy of tools/pair.js in a temporary folder of its own, where tools/game.js is a
// stand-in (fake-game.js) and the two game copies are empty folders. Shows that the options, the unpacked package, the test script, the
// commands, the verdict and the tidying up work together. About a minute.
//   node tools/checkpoint/rehearsal.js F.zip ['no test script' | 'no checkpoint']
const fs = require('fs'), os = require('os'), path = require('path'), { spawn } = require('child_process'), ROOT = path.join(__dirname, '../..');
const zip = path.resolve(process.argv[2] || ''), broken = process.argv[3] || '', box = fs.mkdtempSync(path.join(os.tmpdir(), 'rehearsal-')), at = (...p) => path.join(box, ...p);
if (!fs.existsSync(zip) || !zip.endsWith('.zip')) { console.log('node tools/checkpoint/rehearsal.js F.zip'); process.exit(2); }
for (const n of ['A', 'B']) { fs.mkdirSync(at('copy' + n, 'cw3coop'), { recursive: true }); fs.writeFileSync(at('copy' + n, 'winmm.dll'), 'old'); fs.writeFileSync(at('copy' + n, 'cw3coop', 'cw3coop.log'), 'an older run\n'); }
fs.mkdirSync(at('local', 'gametests', 'runs'), { recursive: true }); fs.writeFileSync(at('local', 'game.json'), JSON.stringify({ copies: { A: at('copyA'), B: at('copyB') }, modFolder: 'cw3coop' }));
fs.cpSync(path.join(ROOT, 'tools'), at('tools'), { recursive: true }); fs.copyFileSync(path.join(__dirname, 'fake-game.js'), at('tools', 'game.js')); // never the real one
fs.copyFileSync(path.join(ROOT, 'local', 'gsc-names.json'), at('local', 'gsc-names.json'));
const p = spawn(process.execPath, [at('tools', 'checkpoint-run.js'), 'sp_ny_manhattan', '--package', zip, '--name', 'rehearsal'], { cwd: box, env: { ...process.env, FAKE_BROKEN: broken }, stdio: ['ignore', 'pipe', 'inherit'], windowsHide: true }); let said = '';
p.stdout.on('data', d => { said += d; process.stdout.write(d); }); p.on('exit', code => {
  let bad = 0; const check = (what, ok, more = '') => { if (!ok) bad++; console.log(`  ${ok ? 'ok ' : 'BAD'} ${what}${ok ? '' : ': ' + more}`); }, asked = JSON.parse(fs.readFileSync(at('local', 'asked.json'), 'utf8')), run = fs.readdirSync(at('local', 'runs')).map(d => at('local', 'runs', d))[0], typed = fs.readFileSync(at('local', 'typed.txt'), 'utf8');
  console.log('\nthe rehearsal'); check(broken ? 'it fails' : 'it passes', code === (broken ? 1 : 0), String(code)); if (!broken) check('with nothing to look at', !/LOOK/.test(said), said.split('\n').filter(l => /LOOK/.test(l)).join('\n'));
  for (const n of ['a', 'b']) check(`copy ${n.toUpperCase()} is started right`, ['CW3_GOD=1', 'CW3_PILOT=play', 'CW3_MAP=sp_ny_manhattan', 'CW3_START=manhattan skip briefing', 'CW3_DEV=1', 'CW3_AUTO=1'].every(v => asked['env' + n].includes(v)), asked['env' + n].join(' '));
  check('the DLL is that of the package', fs.existsSync(asked.dll) && /mod[\\/]winmm\.dll$/.test(asked.dll) && asked.dll.startsWith(run), asked.dll); check('both copies had the test script while the game ran', asked.script.every(Boolean), String(asked.script)); check('and lost it afterwards', ['A', 'B'].every(n => !fs.existsSync(at('copy' + n, 'cw3coop/scripts/maps/_cw3_main.gscbin')) && fs.existsSync(at('copy' + n, 'cw3coop/scripts/maps/_cw3.gscbin'))));
  check('the way is in routes.txt', /start manhattan skip briefing\r\n-4192 -3600/.test(fs.readFileSync(at('copyA', 'cw3coop', 'routes.txt'), 'utf8'))); check('the logs are kept', ['A.log', 'B.log', 'A.csv', 'B.csv', 'A.status.json', 'verdict.txt', 'timeline.jsonl'].every(f => fs.existsSync(path.join(run, f))), fs.readdirSync(run).join(' ')); check('without the older run', !/an older run/.test(fs.readFileSync(path.join(run, 'A.log'), 'utf8')));
  const order = broken === 'no test script' ? /cw3_god 0[\s\S]*cw3_fail[\s\S]*cw3_pilot square/ : broken ? /cw3_checkpoint[\s\S]*cw3_god 0[\s\S]*cw3_pilot square/ : /cw3_god 0[\s\S]*cw3_pilot square[\s\S]*cw3_pilot look/; check('what was typed', order.test(typed), typed.replace(/\r?\n/g, ', '));
  fs.rmSync(box, { recursive: true, force: true }); console.log(bad ? bad + ' failed' : 'all right'); process.exitCode = bad ? 1 : 0;
});
