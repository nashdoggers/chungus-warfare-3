#!/usr/bin/env node
'use strict';
// Tests of the test tools: which folders they may touch (copies.js, game.js) and the verdict about a tour (stops.js, pair.js). No game, no
// Steam, about 3 s. Everything happens in a temporary folder.
//   node tools/test.js
const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const K = require('./copies.js'), STOPS = require('./stops.js'), P = require('./pair.js'), G = require('./game.js'), ROOT = path.join(__dirname, '..');
let good = 0, bad = 0;
const check = (what, ok, more = '') => { if (ok) good++; else bad++; console.log(`  ${ok ? 'ok ' : 'BAD'} ${what}${ok ? '' : ': ' + more}`); };
const refused = f => { try { f(); return ''; } catch (e) { return e instanceof K.Refused ? e.message : ''; } };
const box = fs.mkdtempSync(path.join(os.tmpdir(), 'cw3-tools-')), at = (...p) => path.join(box, ...p);
const put = (f, text = 'x') => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); return f; };
const link = (from, to) => { fs.mkdirSync(path.dirname(from), { recursive: true }); fs.symlinkSync(to, from, 'junction'); return from; };
const tree = dir => fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter(e => e.isFile()).map(e => { const f = path.join(e.parentPath, e.name); return path.relative(dir, f) + ' ' + fs.readFileSync(f, 'latin1').length + ' ' + fs.statSync(f).mtimeMs; }).sort().join('\n');

// ---------------------------------------------------------------- what we may touch
function guardTests() {
  console.log('which folders we may touch');
  const lib = at('library', 'steamapps', 'common', 'Game'), other = at('elsewhere', 'Game'), S = (more = {}) => ({ copies: { A: at('copyA'), B: at('copyB') }, steamInstall: other, modFolder: 'cw3coop', ...more }), withA = A => S({ copies: { A, B: at('copyB') } });
  for (const d of [at('copyA'), at('copyB'), lib, other]) put(path.join(d, 'cw3coop', 'status.json')), put(path.join(d, 'iw5sp.exe'));
  check('the two copies are all right', !refused(() => { K.folder(S(), 'A'); K.inMod(S(), 'B', 'status.json'); K.inCopy(S(), 'A', 'players2', 'config.cfg'); }));
  check('the real install is not', /real install/.test(refused(() => K.folder(withA(other), 'A'))));
  check('nor a folder in it', /real install/.test(refused(() => K.folder(withA(path.join(other, 'zone')), 'A'))));
  check('nor the one around it', /around it/.test(refused(() => K.folder(withA(at('elsewhere')), 'A'))));
  check('nor a Steam library, also when local/game.json does not name the real install', /Steam library/.test(refused(() => K.folder({ ...withA(lib), steamInstall: undefined }, 'A'))));
  check('nor a link to one of them', /real install/.test(refused(() => K.folder(withA(link(at('looks-fine'), other)), 'A'))) && /Steam library/.test(refused(() => K.folder(withA(link(at('looks-fine-too'), lib)), 'A'))));
  check('a real install that is itself given as a link', /real install/.test(refused(() => K.folder({ ...withA(other), steamInstall: at('looks-fine') }, 'A'))));
  check('only A and B', /no test copy/.test(refused(() => K.folder(S({ copies: { A: at('copyA'), B: at('copyB'), C: at('elsewhere') } }), 'C'))));
  check('not without a whole path', /no whole path/.test(refused(() => K.folder(withA('copyA'), 'A'))) && /no whole path/.test(refused(() => K.folder({}, 'A'))));
  check('not a whole drive', !!refused(() => K.folder(withA(path.parse(box).root), 'A')));
  check('not twice the same folder', /not two folders/.test(refused(() => K.folder(withA(at('copyB')), 'A'))));
  check('not out of the copy with ".."', /not in copy A/.test(refused(() => K.inCopy(S(), 'A', '..', 'copyB', 'winmm.dll'))) && /not in copy A/.test(refused(() => K.inMod(S({ modFolder: '../../elsewhere/Game/cw3coop' }), 'A', 'commands.txt'))));
  link(at('copyA', 'players2'), other); check('not out of the copy by a link on the way', /leads out of copy A/.test(refused(() => K.inCopy(S(), 'A', 'players2', 'new', 'config.cfg')))); fs.rmSync(at('copyA', 'players2'), { recursive: true });
  link(at('copyA', 'gone'), at('nowhere')); check('not through a link that leads nowhere', /leads nowhere/.test(refused(() => K.inCopy(S(), 'A', 'gone', 'x')))); fs.rmSync(at('copyA', 'gone'), { recursive: true, force: true });
  check('no setting that sends the game\'s files elsewhere', /fs_homepath/.test(refused(() => G.checkJob(S(), { copies: ['A'], args: '+set fs_homepath D:/x' }))) && /fs_game/.test(refused(() => G.checkJob(S(), { copies: ['A'], set: { fs_game: '../x' } }))) && /fs_/.test(refused(() => G.checkJob(S({ dvars: { fs_basepath: 'x' } }), { copies: ['A'] }))) && !refused(() => G.checkJob(S(), { copies: ['A', 'B'], args: '+set r_mode 1', set: { com_maxfps: 60 } })));
  check('the other copy counts too when one plays: scripts are put into both', /Steam library/.test(refused(() => G.checkJob(S({ copies: { A: at('copyA'), B: lib } }), { copies: ['A'] }))) && !refused(() => G.checkJob({ copies: { A: at('copyA') } }, { copies: ['A'] })) && /no test copy/.test(refused(() => G.checkJob(S(), { copies: ['C'] }))));
  check('a picture\'s name is no way to another folder', ['../x', 'a/b', 'a\\b', 'C:x', '..', ''].every(n => refused(() => K.plainName(n))) && !refused(() => K.plainName('2026-12-23-21-03-08-01-berlin-rappel-begin')));
  const big = at('owner', 'iw5sp.exe'); put(big, Buffer.alloc(2 ** 21)); put(at('copyA', 'big', 'iw5sp.exe'), Buffer.alloc(2 ** 21));
  check('the owner\'s game is told from the copies and our little ones', K.ownersGame(S(), big, ROOT) && !K.ownersGame(S(), at('copyA', 'big', 'iw5sp.exe'), ROOT) && !K.ownersGame(S(), put(at('launcher-test', 'iw5sp.exe')), ROOT) && !K.ownersGame(S(), '', ROOT));
}

// tools/game.js itself, copied into the temporary folder. No iw5sp.exe is there, so Windows has nothing to start: the guard does everything up
// to that point.
function runnerTests() {
  console.log('tools/game.js in a folder of its own');
  const home = at('runner'), my = (...p) => path.join(home, ...p), run = (...a) => spawnSync(process.execPath, [my('tools', 'game.js'), ...a], { encoding: 'utf8', windowsHide: true, timeout: 60000 }), json = (A, more) => put(my('local', 'game.json'), JSON.stringify({ copies: { A, B: my('copyB') }, steamInstall: my('real'), ...more })), job = more => JSON.stringify({ id: 'test', who: 'test/tools', copies: ['A', 'B'], seconds: 20, env: {}, envs: {}, set: {}, ...more });
  for (const f of ['game.js', 'copies.js']) { fs.mkdirSync(my('tools'), { recursive: true }); fs.copyFileSync(path.join(__dirname, f), my('tools', f)); }
  const bin = path.join(ROOT, 'local', 'gametests', 'bin'); if (fs.existsSync(bin)) fs.cpSync(bin, my('local', 'gametests', 'bin'), { recursive: true }); // else it is built once more
  const lib = my('library', 'steamapps', 'common', 'Game'); put(path.join(lib, 'iw5sp.exe'), 'no program'); put(path.join(lib, 'cw3coop', 'status.json'), 'the owner\'s'); put(my('real', 'winmm.dll'), 'the owner\'s'); put(my('new', 'winmm.dll'), 'the new one');
  for (const n of ['copyA', 'copyB']) { put(my(n, 'winmm.dll'), 'old'); put(my(n, 'cw3coop', K.TEST_SCRIPT), 'a test script'); put(my(n, 'cw3coop', 'scripts', 'maps', '_cw3.gscbin'), 'ours'); put(my(n, 'cw3coop', 'status.json'), 'old'); }
  for (const d of ['runs', 'slots']) fs.mkdirSync(my('local', 'gametests', d), { recursive: true });
  json(lib); let was = tree(home), r = run('start', 'A', '--name', 'test', '--wait', '1', '--dll', my('new', 'winmm.dll')); check('"start" with a copy in a Steam library: refused, nothing changed', r.status === 1 && /Refused.*Steam library/.test(r.stderr) && tree(home) === was, r.stdout + r.stderr);
  r = run('_guard', job({ dll: my('new', 'winmm.dll') })); check('the same behind its back', r.status === 1 && /Refused.*Steam library/.test(r.stderr) && tree(home) === was, r.stdout + r.stderr);
  json(my('copyA'), { modFolder: '../real' }); was = tree(home); r = run('_guard', job({ dll: my('new', 'winmm.dll') })); check('a mod folder outside of the copy: refused, nothing changed', r.status === 1 && /Refused/.test(r.stderr) && tree(home) === was, r.stdout + r.stderr);
  json(my('copyA'), { copies: { A: my('copyA'), B: lib } }); was = tree(home); r = run('_guard', job({ copies: ['A'] })); check('only A plays, B is in a Steam library: refused, nothing changed', r.status === 1 && /Refused.*Steam library/.test(r.stderr) && tree(home) === was, r.stdout + r.stderr);
  put(my('real', 'config.cfg'), 'the owner\'s'); fs.mkdirSync(my('copyA', 'players2')); fs.linkSync(my('real', 'config.cfg'), my('copyA', 'players2', 'config.cfg'));
  json(my('copyA')); const others = () => [my('real'), my('library'), my('new')].map(tree).join('\n'); was = others(); const linked = my('real', 'winmm.dll'); fs.rmSync(my('copyA', 'winmm.dll')); fs.linkSync(linked, my('copyA', 'winmm.dll')); // the same file under two names
  r = run('_guard', job({ dll: my('new', 'winmm.dll') })); const log = fs.readFileSync(my('local', 'gametests', 'runs', 'test.log'), 'utf8'), text = f => { try { return fs.readFileSync(f, 'utf8'); } catch { return 'gone'; } };
  check('it gets as far as starting the game that is not there', /A: could not start, Windows error 2/.test(log), log + r.stderr);
  check('a left-over test script is gone from both copies before that', ['copyA', 'copyB'].every(n => text(my(n, 'cw3coop', K.TEST_SCRIPT)) === 'gone' && text(my(n, 'cw3coop', 'scripts', 'maps', '_cw3.gscbin')) === 'ours') && /took away a test script .* in copy A and B/.test(log), log);
  check('the new DLL is in the copy, not in a file it shared with another folder', text(my('copyA', 'winmm.dll')) === 'the new one' && text(linked) === 'the owner\'s', text(linked)); check('the settings too', /snd_volume "0"/.test(text(my('copyA', 'players2', 'config.cfg'))) && text(my('real', 'config.cfg')) === 'the owner\'s', text(my('real', 'config.cfg'))); check('nothing else has changed', others() === was && text(my('copyB', 'winmm.dll')) === 'old');
  run('_guard', job({ copies: ['A'], dll: my('copyA', 'winmm.dll') })); check('the DLL that is in the copy already stays there', text(my('copyA', 'winmm.dll')) === 'the new one', text(my('copyA', 'winmm.dll')));
}

// ---------------------------------------------------------------- the verdict
const DAY = Date.parse('2026-12-23T21:00:00'), stamp = s => { const d = new Date(DAY + s * 1000 - new Date(DAY).getTimezoneOffset() * 60000).toISOString(); return d.slice(0, 10) + ' ' + d.slice(11, 23) + ' [ 1111] '; }, say = (s, t) => stamp(s) + 'script: player two: ' + t;
const FALLS = Array.from({ length: 398 }, (_, i) => [20 + i * 0.055, 'fell, back at the start of his turn']);
function verdictTests() {
  console.log('the words for a stop');
  const S = (w, e) => JSON.stringify(P.stopsFrom([w], e)), err = w => { try { P.stopsFrom([w]); return ''; } catch (e) { return e.message; } };
  check('map, start point, minutes', S('sp_warlord') === '[{"map":"sp_warlord","start":""}]' && S('sp_ny_manhattan: Hind Ride') === '[{"map":"sp_ny_manhattan","start":"hind ride"}]' && S('sp_berlin: rappel @2.5') === '[{"map":"sp_berlin","start":"rappel","minutes":2.5}]' && S('castle@3') === '[{"map":"castle","start":"","minutes":3}]', S('sp_berlin: rappel @2.5') + S('castle@3'));
  check('nonsense is an error', /no number/.test(err('sp_berlin: rappel @soon')) && /no number/.test(err('x @0')) && /no number/.test(err('x @1.2.3')) && /is not/.test(err('two words')));
  check('the short name of a map is the map', S('warlord: start_burn_encounter') === S('sp_warlord: start_burn_encounter') && /sp_intro/.test(S('intro')) && /"hijack"/.test(S('hijack')) && /"so_test"/.test(S('so_test')), S('warlord'));
  check('the Prologue is asked for by its title', S('prologue') === '[{"map":"sp_intro","start":"","typed":"prologue"}]' && STOPS.nameOf(P.stopsFrom(['prologue'])[0]) === 'prologue', S('prologue'));
  check('every start point, each with the minutes', JSON.stringify(STOPS.stopsFrom(['m:* @2'], { 0: ['x'] }, () => ['a', 'b'])) === '[{"map":"m","start":"a","minutes":2,"expect":["x"]},{"map":"m","start":"b","minutes":2,"expect":["x"]}]');
  const [berlin, plain] = P.stopsFrom(['sp_berlin: rappel', 'sp_warlord']); check('minutes: "@" before --minutes before what is known before 1', STOPS.minutesAt({ ...berlin, minutes: 4 }, 3) === 4 && STOPS.minutesAt(berlin, 3) === 3 && STOPS.minutesAt(berlin, 0) === 2 && STOPS.minutesAt(plain, 0) === 1);

  console.log('names of pictures');
  const names = ['sp_ny_manhattan: manhattan skip briefing', 'sp_berlin: Reverse Breach', 'castle: into_wet_wall', 'sp_warlord', 'sp_ny_harbor: a very long start point with many words in it'].map((w, i) => STOPS.pictureName(i, P.stopsFrom([w])[0]));
  check('short and readable', names.join() === '01-ny_manhattan-skip-briefing,02-berlin-reverse-breach,03-castle-into-wet-wall,04-warlord,05-ny_harbor-a-very-long-start-poi', names.join()); check('two that begin the same stay two', STOPS.pictureName(0, { map: 'x', start: 'a b c d' }, 12) !== STOPS.pictureName(1, { map: 'x', start: 'a b c e' }, 12));
  const shot = (stdout, stderr = '') => P.lostPictures({ stdout, stderr }).join('; '), long = 'The specified path, file name, or both are too long.'; check('lost pictures are seen: both, one, a black one, no answer', shot(`A: ${long}\nB: ${long}`) === `A: ${long}; B: ${long}` && shot(`A: C:\\x\\a-A.png (1024x576, brightness 40, 99 colours)\nB: no game window`) === 'B: no game window' && /A: black/.test(shot('A: C:\\x\\a.png (1024x576, brightness 0, 1 colours, BLANK)')) && shot('', 'No game test is running.') === 'No game test is running.' && shot('') === 'no answer');
  check('and good ones are not', shot('A: C:\\x\\a-A.png (1024x576, brightness 40, 99 colours)\nB: C:\\x\\a-B.png (1024x576, brightness 40, 99 colours)') === '');

  console.log('what a stop has to show');
  const judge = (stop, said, more = {}) => STOPS.judge({ first: '', looks: [], minutes: 1.2, ...more }, P.stopsFrom([stop])[0], said.map(([s, t]) => say(s, t))), turn = [[30, 'his own turn begins'], [42, 'did it himself, 64 units from player one']];
  check('his own turn: passed', judge('rescue_2: cavern_top_rappel', turn).result === 'passed');
  let r = judge('sp_payback: s2_rappel', [[5, 'next to player one, 48 units away']]); check('it never came: not reached, with a hint', r.result === 'not reached' && /"his own turn begins" was never said.*1\.2 minutes.*"sp_payback: s2_rappel @3"/.test(r.missing), r.missing);
  r = judge('castle: into_wet_wall', [[60, 'his own turn begins']]); check('it was still going on: not reached', r.result === 'not reached' && /"did it himself" was never said, the beginning was/.test(r.missing), r.missing);
  r = judge('castle: into_wet_wall', [[30, 'his own turn begins'], [50, 'own turn cut short: it took too long']]); check('it began and was cut short: failed', r.result === 'FAILED' && /cut short: it took too long/.test(r.first), r.first);
  r = judge('sp_berlin: rappel', [...FALLS, [43, 'own turn cut short: he did not come']]); check('398 falls: failed', r.result === 'FAILED' && r.first === 'player two: "fell, back at the start of his turn" 398 times in 22 s', r.first);
  r = judge('sp_warlord', FALLS); check('also at a stop nobody knows anything about', r.result === 'FAILED'); check('another failure before that stays the first', judge('sp_warlord', FALLS, { first: 'restart' }).first === 'restart');
  check('the same line now and then is all right', judge('sp_warlord', Array.from({ length: 12 }, (_, i) => [i * 20, 'joined a scene'])).result === 'passed'); check('numbers in it make no difference', judge('sp_warlord', Array.from({ length: 9 }, (_, i) => [i, `was ${400 + i} units behind a closing door`])).result === 'FAILED');
  const slow = (n, s, text) => Array.from({ length: n }, (_, i) => [i * s, text]); r = judge('sp_warlord', slow(20, 4, 'went too far, back beside the other one')); check('the same line every 4 s: LOOK', r.result === 'LOOK' && r.looks.join() === 'player two: "went too far, back beside the other one" 20 times in 76 s', r.looks.join()); r = judge('sp_warlord', slow(20, 4, 'fell, back on firm ground')); check('falls too, told once', r.result === 'LOOK' && r.looks.length === 1 && /20 times in 76 s/.test(r.looks[0]), r.looks.join());
  r = judge('sp_warlord', [[1, 'fell, back on firm ground'], [40, 'fell, back on firm ground'], [80, 'fell, back on firm ground']]); check('three falls in a minute: LOOK', r.result === 'LOOK' && /fell 3 times/.test(r.looks[0])); r = judge('sp_payback', [[5, 'own turn cut short: he did not come']]); check('an own turn cut short where none is asked for: LOOK', r.result === 'LOOK');
  { const csv = (n, move, gap) => 'map,sp_ny_harbor\n' + Array.from({ length: n }, (_, i) => `${i * 250},${100 + i * move},5,-405.7,100,30,${100 + i * move + gap},5,-405.7,100,30`).join('\n'), s = STOPS.inOneSpot;
    check('two players who hang in one another are found, with how long and where', s(csv(41, 0, 0)).ms === 10000 && s(csv(41, 0, 0)).at === '100 5 -406'); check('not when it is short, when they move together, stand side by side, or it was in the mission before', !s(csv(20, 0, 0)) && !s(csv(80, 5, 0)) && !s(csv(80, 0, 31)) && !s(csv(80, 0, 0) + '\n' + csv(4, 0, 31)) && !s('')); }
  r = STOPS.judge({ first: '', looks: [] }, plain, [say(1, 'joined a scene'), say(2, 'end of a scene')], [say(1, 'joined a ride')]); check('the two PCs say different things: LOOK', r.result === 'LOOK' && /A "joined a scene", B "joined a ride"/.test(r.looks[0]), r.looks.join()); check('one PC a line behind: nothing', STOPS.judge({ first: '', looks: [] }, plain, [say(1, 'joined a scene'), say(2, 'end of a scene')], [say(1, 'joined a scene')]).result === 'passed');
  const asked = P.stopsFrom(['sp_warlord'], { 0: ['both PCs hold'] })[0], line = stamp(3) + 'checkpoint: both PCs hold the one from 13250 ms'; check('--expect: any line of the log', STOPS.judge({ first: '', looks: [] }, asked, [line]).result === 'passed' && STOPS.judge({ first: '', looks: [] }, asked, []).result === 'not reached'); check('but not the command that was typed', STOPS.judge({ first: '', looks: [] }, asked, [stamp(3) + 'command: say both PCs hold']).result === 'not reached');

  console.log('script errors of the game itself');
  const own = STOPS.OWN_ERRORS[0].error, bad = t => stamp(4) + 'script error: ' + t, other = [own.replace('3000', '3001'), own.replace('969', '970'), own.replace('0xe2', '0xe3'), own + ' (our file)', 'undefined is not an entity, in maps/_cw3 +0x15 (our file)'];
  check('exactly this line does not count', !STOPS.errorIn([bad(own), stamp(5) + 'status: script_errors = 2 in 1 places: 2 x ' + own])); check('another value, script or place counts, also behind it', other.every(t => STOPS.errorIn([bad(own), bad(t)]) === bad(t)), other.map(t => STOPS.errorIn([bad(own), bad(t)])).join('\n')); check('worse things count too', ['game error, code 5', 'the script stops here: script stop'].every(t => STOPS.errorIn([stamp(4) + t]))); check('each one has its reason', STOPS.OWN_ERRORS.every(e => e.error && e.why));
  const told = STOPS.errorsText(['113 in 1 places: 113 x ' + own, '115 in 2 places: 2 x ' + other[4] + '; 113 x ' + own]); check('the table counts them apart', told === '0/2 (and 113/113 of the game\'s own)' && STOPS.errorsText(['none', undefined]) === '0/0' && STOPS.errorsText(['3 in 1 places: 3 x a', '3 in 1 places: 3 x a']) === '3/3', told);
  r = STOPS.judge({ first: '', looks: [] }, plain, [bad(own)], [bad(own)]); r.stop = 'sp_warlord'; check('the stop passes, the report names it', r.result === 'passed' && STOPS.tourReport([r]).text.includes(`${own}: ${STOPS.OWN_ERRORS[0].why}`), STOPS.tourReport([r]).text);

  const src = path.join(ROOT, 'content', 'src', 'maps'), lines = fs.readdirSync(src).filter(f => /^_cw3.*\.gsc$/.test(f)).flatMap(f => fs.readFileSync(path.join(src, f), 'utf8').split('\n')).filter(l => /\bsay\(/.test(l)).concat(fs.readFileSync(path.join(ROOT, 'src', 'pilot.c'), 'utf8').split('\n').filter(l => /\blog_printf\(/.test(l))), gone = [...Object.values(STOPS.SAID).flatMap(s => s.words), ...Object.values(STOPS.KNOWN).flatMap(k => k.expect)].filter(w => !lines.some(l => l.includes(w)));
  check('our scripts still use these words', lines.length > 50 && !gone.length, 'in no script: ' + gone.join(', '));
}

// A whole tour with two copies that only exist here and a clock of its own. says: what our scripts say at each stop, [seconds after the start of
// the mission, text]; lost: the picture that does not come; crash: why it ends while they leave the last stop; parted: the stop where the check number jumps.
async function played(words, says, { minutes = 0, lost, expects, crash, parted, errors = [] /* script errors in the first moment of the first stop */ } = {}) {
  let clock = 0, on = -1 /* the stop they are at, -1 the menu */, next = 0, began = 0; const stops = P.stopsFrom(words, expects), C = {}, said = [], pictures = [], times = [];
  for (const n of ['A', 'B']) C[n] = { up: true, lines: [], s: { launch: 'menu', sync: 'ok' }, world: {}, p0: {}, p1: {} };
  const look = () => {
    clock += 500; if (on < 0) return {}; const t = clock - began, stop = stops[on];
    for (const n of ['A', 'B']) { const c = C[n]; c.lines.push(...(says[on] || []).filter(([s]) => s * 1000 > t - 500 && s * 1000 <= t).map(([s, text]) => say((began + s * 1000) / 1000, text))); c.s.launch = 'inlevel ' + stop.map; c.world = { running: 1, coop: 1, map: stop.map, t: 1000 + t }; if (on === parted && n === 'A') c.s.sync = 'first-diff at frame 70 (check number), nothing else differs'; c.p0 = c.p1 = { ok: true, alive: 1, walked: t / 50, shots: t / 1000 }; }
    return {};
  };
  const command = (n, text) => {
    if (/^cw3_host/.test(text)) { on = next++; began = clock; for (const k of ['A', 'B']) C[k].lines.push(stamp(clock / 1000) + `launch: both players start ${stops[on].map}, start point "${stops[on].start}"`); }
    if (/^cw3_host/.test(text) && !on) for (const k of ['A', 'B']) C[k].lines.push(...errors.map(e => stamp(clock / 1000) + 'script error: ' + e)), C[k].s.script_errors = errors.length ? `${errors.length} in ${errors.length} places: ${errors.map(e => '1 x ' + e).join('; ')}` : 'none';
    if (text === 'cw3_leave') { times.push(Math.round((clock - began) / 6000) / 10); on = -1; for (const k of ['A', 'B']) C[k].lines.push(stamp(clock / 1000) + 'command: cw3_leave'), Object.assign(C[k], { s: { launch: 'menu', sync: 'ok' }, world: {}, p0: {}, p1: {} }); }
  };
  const r = await P.tour({ stops, C, copies: ['A', 'B'], look, dead: () => crash && times.length === stops.length ? crash : '', command, picture: n => { pictures.push(n); if (n !== lost) return ''; const text = `no picture "${n}": too long`; said.push('+9s ' + text); return text; }, facing: async () => { }, out: m => said.push(m), at: () => Math.round(clock / 1000), minutes, compared: () => ({ shared: 0, count: 0 }), now: () => clock, rest: async () => { } });
  return { ...r, pictures, times, said: said.join('\n'), logs: ['A', 'B'].map(n => C[n].lines.join('\r\n')) };
}
async function tourTests() {
  console.log('a whole tour');
  const turn = [[30, 'his own turn begins'], [42, 'did it himself, 64 units from player one']];
  let r = await played(['rescue_2: cavern_top_rappel', 'sp_warlord @3'], [turn, []]); check('two good stops pass', r.verdict === 'PASSED' && /2 of 2 stops passed/.test(r.why) && !r.looks, r.said); check('each is played as long as it says', r.times[0] >= 1.5 && r.times[0] < 1.9 && r.times[1] >= 3 && r.times[1] < 3.4, r.times.join()); // and the 15 s until both count as loaded
  r = await played(['sp_berlin: rappel', 'castle: into_wet_wall', 'rescue_2: cavern_top_rappel'], [FALLS, [], turn], { minutes: 1.2 }); check('as in run 21-03-08: Berlin failed, castle not reached, the mine passed', r.rows.map(x => x.result).join() === 'FAILED,not reached,passed' && r.verdict === 'FAILED' && /1 of 3 stops passed, 1 failed, 1 did not get to/.test(r.why), r.said); check('the number of falls is that of the end', /398 times/.test(r.rows[0].first), r.rows[0].first); check('it is told once while it runs', r.said.split('\n').filter(l => /^\+\d+s .*times in/.test(l)).length === 1, r.said);
  check('under the table: what was said', /did it himself {12}did it himself, 64 units from player one/.test(r.said) && /fell {22}398 x fell, back at the start of his turn/.test(r.said) && /has to be said {12}"his own turn begins": NO/.test(r.said), r.said);
  r = await played(['castle: into_wet_wall'], [[]]); check('only something not reached is no pass either', r.verdict === 'NOT REACHED', r.verdict);
  r = await played(['sp_ny_manhattan: manhattan skip briefing'], [[]], { lost: '01-ny_manhattan-skip-briefing-end' }); check('a lost picture: LOOK, and it stands in the report', r.verdict === 'PASSED' && r.looks === 1 && r.rows[0].result === 'LOOK' && /LOOK  sp_ny_manhattan: manhattan skip briefing: no picture "01-ny_manhattan-skip-briefing-end": too long/.test(r.said), r.said);
  r = await played(['sp_warlord'], [[]], { expects: { 0: ['the technical is gone'] } }); check('--expect: not reached', r.verdict === 'NOT REACHED' && /"the technical is gone" was never said/.test(r.said), r.said);
  r = await played(['sp_warlord', 'sp_payback'], [[], []], { crash: 'copy B crashed: CRASH: 0xc0000005' }); check('a crash while they leave the last mission is no pass', r.verdict === 'FAILED' && r.rows[1].result === 'FAILED' && /copy B crashed/.test(r.rows[1].first) && /copy B crashed.*1 of 2 stops passed, 1 failed/.test(r.why), r.verdict + ': ' + r.why);

  const gameOwn = STOPS.OWN_ERRORS[0].error; r = await played(['sp_warlord'], [[]], { errors: [gameOwn] }); check('an error of the game itself is no failure', r.verdict === 'PASSED' && r.rows[0].errors === "0/0 (and 1/1 of the game's own)", r.said);
  r = await played(['sp_warlord'], [[]], { errors: [gameOwn, 'another one'] }); check('another one behind it is', r.verdict === 'FAILED' && r.rows[0].first === 'A: script error: another one' && /^1\/1 /.test(r.rows[0].errors), r.said);
  console.log('a finished tour judged again');
  const dir = at('again'), results = text => text.split('\n').filter(l => /^\| (?!stop )/.test(l)).map(l => l.split(' | ')[1]).join(), looks = text => text.split('\n').filter(l => /^LOOK/.test(l)).join('\n');
  r = await played(['sp_ny_manhattan: manhattan skip briefing', 'sp_warlord', 'castle: into_wet_wall', 'rescue_2: cavern_top_rappel'], [[], [], [], turn], { lost: '01-ny_manhattan-skip-briefing-end', parted: 1 }); put(path.join(dir, 'verdict.txt'), r.said + '\n'); r.logs.forEach((l, i) => put(path.join(dir, 'AB'[i] + '.log'), l.replace(/(.*start sp_warlord, .*)/, '$1\r\n' + stamp(99) + 'status: briefing = playing')));
  let t = STOPS.tourAgain(dir); check('the same results and the same LOOK lines as in the run', results(t.text) === 'LOOK,LOOK,not reached,passed' && results(r.said) === results(t.text) && looks(t.text) === looks(r.said) && t.looks === 2, results(t.text) + '\n' + looks(t.text) + '\nin the run:\n' + looks(r.said));
  t = STOPS.tourAgain(dir, P.stopsFrom(['sp_warlord'], { 0: ['briefing = playing'] })); check('--expect does not count lines of the status, as in the run', results(t.text) === 'LOOK,not reached,not reached,passed', results(t.text));
  const own = 'script error: ' + STOPS.OWN_ERRORS[0].error, first = () => t.text.split('\n').find(l => l.startsWith('| sp_warlord |')).split(' | ')[10], again = r.logs.map(l => l.replace(/(.*start sp_warlord, .*)/, '$1\r\n' + stamp(99) + own)); put(at('own', 'verdict.txt'), r.said.replace('- | 02-warlord', 'A: ' + own + ' | 02-warlord') + '\n'); put(at('own', 'A.log'), again[0]); put(at('own', 'B.log'), again[1]);
  t = STOPS.tourAgain(at('own')); check('an old run that failed by an error of the game itself passes now', results(t.text) === 'LOOK,LOOK,not reached,passed' && first() === '-', t.text); put(at('own', 'B.log'), again[1].replace(own, own + '\r\n' + stamp(100) + 'script error: another one'));
  t = STOPS.tourAgain(at('own')); check('but not when a real one came behind it', results(t.text) === 'LOOK,FAILED,not reached,passed' && first() === 'B: script error: another one', t.text);
  put(at('own', 'B.log'), again[1]); const table = r.said.replace('- | 02-warlord', 'A: ' + own + ' | 02-warlord'), judged = (from, to) => { put(at('own', 'verdict.txt'), table.replace(/(\| sp_warlord \|.*)/, l => l.replace(from, to)) + '\n'); t = STOPS.tourAgain(at('own')); return first(); };
  check('and not when both did not move, or the PCs parted', judged(/yes \((\d+\/\d+)\)/, 'no (0/0)') === 'not both moved' && judged(/\| yes[^|]*\| A: /, '| only A | A: ') === 'the PCs differ: only A' && judged(/\| yes[^|]*\| A: /, '| yes, 30/42 | A: ') === 'the PCs differ: yes, 30/42', t.text);
  put(at('own', 'verdict.txt'), table + '\n'); put(at('own', 'A.log'), again[0].replace(own, own + '\r\n' + stamp(101) + 'script: player two: over: the mission failed')); t = STOPS.tourAgain(at('own')); check('or the mission failed', first() === 'restart, the mission failed', t.text);
  let wrong = ''; try { STOPS.tourAgain(dir, P.stopsFrom(['sp_warlrd'], { 0: ['x'] })); } catch (e) { wrong = e.message; } check('a stop that is not in the run is an error', /no stop "sp_warlrd"/.test(wrong), wrong);
  for (const f of ['pair.js', 'copies.js', 'stops.js']) put(at('words', 'tools', f), fs.readFileSync(path.join(__dirname, f))); // without a local/game.json it can start nothing
  const words = (...a) => { const p = spawnSync(process.execPath, [at('words', 'tools', 'pair.js'), ...a], { encoding: 'utf8', windowsHide: true, timeout: 60000 }); return p.status + ' ' + p.stderr; };
  check('--expect without a stop before it is an error', [['--expect', 'x', 'tour', 'sp_warlord'], ['tour', '--expect', 'x', 'sp_warlord'], ['again', dir, '--expect', 'x']].every(a => /^2 --expect belongs behind the stop/.test(words(...a))), words('again', dir, '--expect', 'x') + words('--expect', 'x', 'tour', 'sp_warlord'));
}
async function otherTests() {
  console.log('the rest');
  const dir = at('run'), hex = v => (v >>> 0).toString(16).padStart(8, '0'), file = (who, w) => `level 17, written at level time 300 by the ${who}: time,what,adds,name,value\n0,read,7,start,\n50,step,0,,${hex(1000)}\n50,read,12,g_gravity,800\n${w ? '50,write,49,cg_a,0\n' : ''}100,step,0,,${hex(1000 + (w ? 49 * 2791 : 0))}\n150,step,0,,${hex(1000)}\n200,step,0,,${hex(1000)}\n`;
  check('no settings written: nothing to say', P.settingsText(box) === ''); put(path.join(dir, 'A.sync-settings.csv'), file('host', true)); check('only one PC wrote them', /Only copy A/.test(P.settingsText(dir)));
  put(path.join(dir, 'B.sync-settings.csv'), file('joiner', false)); check('both: the comparison stands in the report', /only the host: write cg_a "0"/.test(P.settingsText(dir)), P.settingsText(dir));
  check('no picture while the test is closing: said, no crash', (await G.patiently(async () => ({}), () => true)).error === 'the test is closing'); let n = 0; check('a black picture is taken again', !(await G.patiently(async () => ({ blank: ++n < 3 }), () => false, async () => { })).blank && n === 3);
}

(async () => {
  try { guardTests(); runnerTests(); verdictTests(); await tourTests(); await otherTests(); } finally { fs.rmSync(box, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); }
  console.log(`${good} checks passed, ${bad} failed`); process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error(e.stack); process.exit(1); });
