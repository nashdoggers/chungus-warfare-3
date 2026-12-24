'use strict';
// Rules for all our mission scripts. Both PCs run them at the same time, so nothing in them may ask one PC something that the
// other would answer differently, and every mission of the campaign has to be covered.
const fs = require('fs'), path = require('path'), { check, scene, done, B, game } = require('../standin.js');
const root = path.join(__dirname, '../..'), dir = path.join(root, 'content/src/maps');
const bare = s => s.replace(/"(?:\\.|[^"\\\n])*"|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, m => (m[0] === '"' ? m : m.replace(/[^\n]/g, ' '))); // without comments, same lines
const ours = fs.readdirSync(dir).filter(f => f.endsWith('.gsc')).map(f => ({ name: f.slice(0, -4), code: bare(fs.readFileSync(path.join(dir, f), 'utf8')) }));
const line = (s, i) => s.code.slice(0, i).split('\n').length;
const find = (re, bad = () => true) => ours.flatMap(s => [...s.code.matchAll(re)].filter(m => bad(m, s)).map(m => `${s.name}:${line(s, m.index)} ${m[0].replace(/\s+/g, ' ')}`));

// Answered by the PC the script happens to run on: its keys, profile, screen, sound, clock or hidden parts of its settings.
const LOCAL = 'getlocalplayerprofiledata getkeybinding getcommandfromkey getkeybindingstring getplayerintelisfound issplitscreen getsystemtime getrealtime getbuildnumber getbuildversion buttonpressed_internal iswidescreen getscreenwidth getscreenheight getlocaltime randomseed setsaveddvar_local openfile fopenfile freadln getplayersetting';
// Settings a script reads although the mod does not share them, and why that is right.
const KNOWN = { makarov_escaping_time_left: 'the mission wrote it, so both PCs read the same (src/scripts.c); where that does not work both get 0, and the script starts its own clock',
  ui_deadquote: 'as above: scripts are only shown it after a script of this mission wrote it (src/test/test_scripts.c), and it is read in that step; where that does not work both get nothing and read "Mission failed."' };

scene('Both PCs get the same answers', () => {
  const words = LOCAL.split(' ').join('|');
  const local = find(new RegExp(`(?<![\\w])(${words})\\s*\\(`, 'gi')); check('no question about one PC only', !local.length, local.join(', '));
  const key = find(/(?<![\w])buttonpressed\s*\(\s*"/gi); check('no key of one PC (buttonpressed with a name)', !key.length, key.join(', '));
  const list = /in_list\("([^"]+)", name\)/.exec(fs.readFileSync(path.join(root, 'src/scripts.c'), 'utf8')); check('the list of shared settings stands in src/scripts.c', !!list);
  const shared = n => list[1].split(',').some(p => (p.endsWith('*') ? n.startsWith(p.slice(0, -1)) : p === n));
  const reads = /(?<![\w])getdvar(?:int|float)?\s*\(\s*(?:"([^"]*)"|([^")\s][^,)]*))/gi;
  const unshared = find(reads, m => !m[1] || !(shared(m[1].toLowerCase()) || KNOWN[m[1].toLowerCase()])); check('every setting they read is shared by the mod', !unshared.length, unshared.join(', '));
  const used = new Set(ours.flatMap(s => [...s.code.matchAll(reads)].map(m => m[1])));
  const old = Object.keys(KNOWN).filter(n => !used.has(n)); check('no exception is left over', !old.length, old.join(', '));
});

scene('Nobody is put somewhere with the speed of his fall', () => {
  const alone = find(/(?<![\w])setorigin\s*\(/gi); check('setorigin only in set_down of maps/_cw3, all others call that', alone.length === 1 && alone[0].startsWith('_cw3:'), alone.join(', '));
});

scene('Every mission is covered', () => {
  const maps = [...fs.readFileSync(path.join(root, 'src/missions.h'), 'utf8').matchAll(/^ {4}\{"(\w+)", "([^"]+)"/gm)].map(m => [m[1], m[2]]);
  check('the mod has its list of missions', maps.length > 15, maps.length);
  const have = new Set(ours.map(s => s.name));
  const missing = maps.filter(([m]) => !have.has('_cw3_' + m.replace(/^sp_/, ''))).map(m => m.join(' ')); check('a script for each', !missing.length, missing.join(', '));
  const extra = ours.filter(s => !['_cw3', '_cw3_turn'].includes(s.name) && !maps.some(([m]) => '_cw3_' + m.replace(/^sp_/, '') === s.name)).map(s => s.name); check('no script without a mission', !extra.length, extra.join(', '));
  const lost = ours.filter(s => !['_cw3', '_cw3_turn'].includes(s.name) && !B.missionOf(game, 'maps/' + s.name)).map(s => s.name); check('its level files are there', !lost.length, lost.join(', '));
  const start = ours.filter(s => s.name !== '_cw3_turn' && !/^main\(\)/m.test(s.code)).map(s => s.name); check('each has a main()', !start.length, start.join(', '));
});

scene('What stands in content/scripts is the newest version', () => {
  const { out } = B.compileOurs(), old = [...out].filter(([n, b]) => { const f = path.join(root, 'content/scripts', n + '.gscbin'); return !fs.existsSync(f) || !fs.readFileSync(f).equals(b); }).map(([n]) => n);
  check('run node content/build.js after a change', !old.length, old.join(', '));
});
// Only one part can hook a function: the second one fails, in the game only, because each C test runs one part alone (seen on 2026-12-23).
scene('No two parts of the DLL want the same function', () => {
  const NEVER_HOOKED = { '255A60': 'SL_ConvertToString, only called', '25BEE0': 'Scr_AddInt, only called' }, seen = {};
  for (const f of fs.readdirSync(path.join(root, 'src')).filter(f => f.endsWith('.c'))) for (const m of fs.readFileSync(path.join(root, 'src', f), 'utf8').matchAll(/(\w+)\(\w*(?:"[^"]*"|\w+),\s*0x([0-9A-F]{5,6}),\s*"([0-9A-F?]{2} [^"]*)"/g))
    if (m[1] !== 'game_data_at') ((seen[m[2]] ||= {})[f] ||= []).push(m[3]);
  check('the places are found', Object.keys(seen).length > 60, Object.keys(seen).length);
  // "??" at the start: this part knows that another one hooks the function, and only calls it.
  const twice = Object.entries(seen).filter(([at, by]) => !NEVER_HOOKED[at] && Object.values(by).filter(b => b.some(x => !x.startsWith('??'))).length > 1).map(([at, by]) => at + ': ' + Object.keys(by).join(' and '));
  check('each function belongs to one part', !twice.length, twice.join(', '));
});
done();
