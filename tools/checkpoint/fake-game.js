'use strict';
// Stands in for tools/game.js in the rehearsal: starts no game. It writes the files that two games would write (two-copies.js), three
// times as fast as the real clock, and reads what is typed into commands.txt.
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), LOCAL = path.join(ROOT, 'local'), CURRENT = path.join(LOCAL, 'gametests', 'current.json'), STOP = path.join(LOCAL, 'stop.txt');
if (!fs.existsSync(path.join(LOCAL, 'game.json')) || !/rehearsal-/.test(ROOT)) { console.error('only for tools/checkpoint/rehearsal.js'); process.exit(2); }
const av = process.argv.slice(2), pick = k => av.flatMap((a, i) => a === '--' + k ? [av[i + 1]] : []), S = JSON.parse(fs.readFileSync(path.join(LOCAL, 'game.json'), 'utf8')), mod = n => path.join(S.copies[n], 'cw3coop'), read = f => { try { return fs.readFileSync(f, 'utf8'); } catch { return ''; } };
const main = async () => {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  if (av[0] === 'shot') { console.log('no picture in the rehearsal: x.png'); return; }
  if (av[0] === 'stop') { fs.writeFileSync(STOP, pick('result')[0] || ''); for (let i = 0; i < 100 && JSON.parse(read(CURRENT)).state === 'running'; i++) await wait(50); return; }
  const { TwoCopies, NAMES } = require('./checkpoint/two-copies.js'), two = new TwoCopies(process.env.FAKE_BROKEN || ''), scripts = pick('scripts')[0], last = {}, typed = { A: 0, B: 0 };
  for (const n of NAMES) { fs.cpSync(path.join(scripts, 'mod', 'scripts'), path.join(mod(n), 'scripts'), { recursive: true }); fs.copyFileSync(pick('dll')[0], path.join(S.copies[n], 'winmm.dll')); last[n] = { pid: 1, launch: 'inlevel', checkpoints: 'ready', sync: 'ok', script_errors: 'none' }; }
  fs.writeFileSync(path.join(LOCAL, 'asked.json'), JSON.stringify({ enva: pick('enva'), envb: pick('envb'), dll: pick('dll')[0], script: NAMES.map(n => fs.existsSync(path.join(mod(n), 'scripts/maps/_cw3_main.gscbin'))) }));
  const st = { id: 'rehearsal', owner: +pick('owner')[0], state: 'running', closesAt: new Date(Date.now() + 600000).toISOString(), games: Object.fromEntries(NAMES.map(n => [n, { pid: 1, pictureAt: 1 }])) }, save = () => { fs.writeFileSync(CURRENT + '.new', JSON.stringify(st)); fs.renameSync(CURRENT + '.new', CURRENT); }; save();
  await wait(1500);
  while (!fs.existsSync(STOP)) {
    await wait(100); const got = two.step(300);
    for (const n of NAMES) {
      fs.appendFileSync(path.join(mod(n), 'cw3coop.log'), got[n].map(l => l + '\r\n').join('')); fs.writeFileSync(path.join(mod(n), 'pilot.csv'), two.of[n].csv.join('\r\n') + '\r\n');
      for (const l of got[n]) { const m = /status: (p[01]) = (.*)/.exec(l); if (m) last[n][m[1]] = m[2]; } last[n].world = `running=1 coop=1 map=sp_ny_manhattan t=${two.t}`; fs.writeFileSync(path.join(mod(n), 'status.json'), JSON.stringify(last[n]));
      const text = read(path.join(mod(n), 'commands.txt')); for (const c of text.slice(typed[n]).split(/\r?\n/).filter(Boolean)) { fs.appendFileSync(path.join(LOCAL, 'typed.txt'), `${n} ${c}\n`); two.type(c); if (/look/.test(c)) last[n].pilot = 'look at the other player'; } typed[n] = text.length;
    }
  }
  st.state = 'closed'; st.why = 'asked to stop'; save();
};
main().then(() => process.exit(0), e => { console.error(e.stack); process.exit(1); });
