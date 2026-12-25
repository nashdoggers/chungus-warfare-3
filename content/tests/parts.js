'use strict';
// Where two can go on the next time: the lists in the mission scripts, in src/parts.h and in the game itself are the same, and maps/_cw3 says at the right moment
// that they have come to a part. Not in here: whether the game begins there for two, that needs two real copies.
const fs = require('fs'), path = require('path');
const T = require('../standin.js'), { B, S, game, check, scene, clean, label } = T, root = path.join(__dirname, '../..');
const maps = path.join(root, 'content/src/maps'), header = fs.readFileSync(path.join(root, 'src/parts.h'), 'utf8');
const words = [...header.matchAll(/^ {4}\{"([^"]+)", "([^"]+)", "([^"]+)"\}/gm)].map(m => ({ map: m[1], start: m[2], words: m[3] }));
const missions = fs.readdirSync(maps).filter(f => /^_cw3_\w+\.gsc$/.test(f) && f !== '_cw3_turn.gsc').map(f => {
  const name = 'maps/' + f.slice(0, -4), m = B.missionOf(game, name);
  return { ...m, parts: [...fs.readFileSync(path.join(maps, f), 'utf8').matchAll(/^    maps\\_cw3::can_begin_at\( "([^"]+)", "([^"]+)" \);/gm)].map(p => ({ start: p[1], flag: p[2] })) };
});

scene('The launcher and the scripts have the same parts', () => {
  check('every mission has at least one', missions.length === 18 && missions.every(m => m.parts.length), missions.filter(m => !m.parts.length).map(m => m.map).join(', '));
  for (const m of missions) { const a = m.parts.map(p => p.start).join(', '), b = words.filter(p => p.map === m.map).map(p => p.start).join(', '); check(m.map, a === b, `${a} | ${b}`); }
  check('and the launcher has no others', words.every(p => missions.some(m => m.map === p.map)) && words.length === missions.reduce((n, m) => n + m.parts.length, 0), words.length);
  check('names as the game writes them, in small letters', words.every(p => p.start === p.start.toLowerCase()));
  check('words that fit behind "Last time you got to"', words.every(p => /^the /.test(p.words) && p.words.length <= 34), words.filter(p => !/^the /.test(p.words) || p.words.length > 34).map(p => p.words).join(', '));
});

// Only the mission's own scripts: those of the updates and of its level file.
scene('The game has these start points, in this order, and these flags', () => {
  for (const m of missions) {
    const starts = [], all = new Set(), seen = new Set();
    for (const z of m.zones) for (const [name, raw] of B.zoneScripts(game, z) || []) {
      if (seen.has(name)) continue; seen.add(name);
      for (const f of S.open(raw).functions) {
        const text = f.ins.filter(i => i.op === 'GetString').map(i => i.args[0].text);
        for (const t of text) all.add(t);
        if (f.ins.some(i => i.args.some(a => a && a.func && label(a.func) === 'add_start'))) starts.push(...text.map(t => t.toLowerCase()));
      }
    }
    const at = m.parts.map(p => starts.indexOf(p.start));
    check(`${m.map}: ${m.parts.length} start points`, at.every((n, i) => n >= 0 && (!i || n > at[i - 1])), m.parts.map((p, i) => p.start + ' ' + at[i]).join(', '));
    check(`${m.map}: their flags`, m.parts.every(p => all.has(p.flag)), m.parts.filter(p => !all.has(p.flag)).map(p => p.flag).join(', '));
  }
});

// The parts of a mission: a (flag fa), b (fb), c (fc). As the main() of its own file names them.
const PARTS = [['a', 'fa'], ['b', 'fb'], ['c', 'fc']];
const play = (start, parts = PARTS) => {
  const w = T.playedGame({ template: null, script: 'sp_test', start, mission: x => { for (const p of parts) x.start('maps/_cw3', 'can_begin_at', x.level, p); } });
  for (const p of PARTS) w.start('common_scripts/utility', 'flag_init', w.level, [p[1]]); // some of the game's flags come with the triggers of the map, later than our lists
  w.said = () => w.dvars.get('cw3_part'); w.raise = n => { w.start('common_scripts/utility', 'flag_set', w.level, [n]); w.settle(); };
  return w;
};
scene('They come to a part', () => {
  { const w = play('intro'); w.tick(1); check('at the beginning nothing is said', w.said() === undefined, w.said()); w.raise('fa'); check('the first part: the map and its start point', w.said() === 'sp_test a', w.said());
    w.tick(1); w.raise('fb'); check('the second', w.said() === 'sp_test b'); w.raise('fa'); w.tick(1); check('the flag of the first again: nothing', w.said() === 'sp_test b'); clean(w); }
  { const w = play('intro'); w.raise('fc'); w.raise('fa'); w.raise('fb'); w.tick(1); check('flags out of order: never back', w.said() === 'sp_test c', w.said()); clean(w); }
  { const w = play('b'); check('begun at the second part: that one, at once', w.said() === 'sp_test b', w.said()); w.raise('fa'); w.tick(1); check('what the start point makes up for is no part', w.said() === 'sp_test b', w.said()); w.raise('fc'); check('then the third', w.said() === 'sp_test c'); clean(w); }
  { const w = play('intro'); w.notify(w.level, 'fa', []); w.settle(); check('a word of the same name that is no flag: nothing', w.said() === undefined, w.said()); w.raise('fa'); check('the flag: the part', w.said() === 'sp_test a'); clean(w); }
  { const w = play('intro'); w.start('maps/_cw3', 'mission_over', w.level, ['test', 'test']); w.settle(); w.raise('fa'); w.tick(1); check('after the mission has failed: nothing', w.said() === undefined, w.said()); }
  { const w = play('intro'); w.raise('fb'); w.notify(w.level, 'nextmission', []); w.settle(); check('the mission is won: it says so at once, not after the credits', w.said() === 'sp_test won', w.said());
    w.raise('fc'); w.tick(1); check('and a flag that comes with the credits is no part any more', w.said() === 'sp_test won', w.said()); clean(w); }
  { const w = play('intro'); w.start('maps/_cw3', 'mission_over', w.level, ['test', 'test']); w.settle(); w.tick(1); check('a mission that fails is not won', w.said() === undefined, w.said()); clean(w); }
  { const w = play('intro', []); w.tick(1); check('a mission without parts goes on as before', w.said() === undefined && w.log.some(l => /weapon|level loaded/.test(l))); clean(w); }
});
T.done();
