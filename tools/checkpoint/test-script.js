'use strict';
// Plays the test script of the checkpoint run (_cw3_main.gsc) with our scripts and the game's own autosave and revive scripts in the
// stand-in (content/standin.js). It proves the logic, not the engine.   node tools/checkpoint/test-script.js [--log]
const fs = require('fs'), path = require('path'), T = require('../../content/standin.js'), { Obj, Arr, V, list, check, scene, clean } = T;
const { parse } = require('../../tools/gsc/parse.js');
T.trees.set('maps/_cw3_main', parse(fs.readFileSync(path.join(__dirname, '_cw3_main.gsc'), 'utf8')));

function game(more = {}) {
  let slot = 0; const saves = [], commits = [], enemies = [];
  const w = T.playedGame({ god: 1, ...more, prepare: w => {
    const E = w.engine; Object.assign(E, {
      savegamenocommit: () => { saves.push(w.time); return slot++; }, commitsave: () => { commits.push(w.time); }, issavesuccessful: () => 1, commitwouldbevalid: () => 1, issaverecentlyloaded: () => 0,
      getaispeciesarray: () => list(enemies), ismeleeing: () => 0, isfiring: s => +!!s.fires, isthrowinggrenade: () => 0, getfractionmaxammo: () => 1, getentarray: ((old) => (s, v, k) => (k === 'classname' && v !== 'player' ? list([]) : old(s, v, k)))(E.getentarray),
      dodamage(s, n, at) { if (!(at instanceof T.Vec)) w.errors.push('damage without a place'); if (s.safe) return; const h = s.f.get('health') - n; w.facts.push(`hit ${s.n}`); if (h > 0) s.f.set('health', h); else w.hurt(s); },
    });
  } });
  for (const [k, v] of [['dopickyautosavechecks', 1], ['autosave_threat_check_enabled', 1], ['_extra_autosave_checks', new Arr()], ['autosave_proximity_threat_func', { builtin: 'near' }]]) w.level.f.set(k, v);
  w.engine.near = (s, e) => (e.near ? 'return_even_if_low_accuracy' : 'none'); w.dvars.set('cw3_checkpoints', '1');
  for (const n of ['game_saving', '_radiation_poisoning']) w.start('common_scripts/utility', 'flag_init', w.level, [n]); w.start('common_scripts/utility', 'flag_set', w.level, ['can_save']); w.start('common_scripts/utility', 'flag_clear', w.level, ['disable_autosaves']);
  for (const p of [w.p1, w.p2]) w.start('maps/_utility', 'ent_flag_init', p, ['player_has_red_flashing_overlay']);
  w.start('maps/_cw3_main', 'main', w.level);
  return Object.assign(w, { saves, commits, enemies, said: t => w.log.filter(l => l.includes('TEST ' + t)), stand: (p, ...at) => p.f.set('origin', V(...at)), save: () => w.start('maps/_utility', 'autosave_by_name', w.level, ['x']) });
}
const street = w => { w.floor = () => -120; w.stand(w.p1, -4192, -3600, -120); w.tick(1); w.move2(); w.stand(w.p2, -4266, -3617, -120); w.tick(1); };

scene('they walk there, the mission saves, both die', () => {
  const w = game(); street(w); check('both are safe', w.p1.safe && w.p2.safe); w.stand(w.p1, -4300, -900, -120); w.stand(w.p2, -4300, -1000, -120); w.tick(5); check('no word before the zone', !w.said('in the zone').length);
  w.stand(w.p1, -4241, -345, -120); w.save(); w.tick(4); check('it was in the zone', w.said('in the zone').length === 1); check('one save, finished', w.saves.length === 1 && w.commits.length === 1, w.saves + ' / ' + w.commits);
  check('it says so', w.said('the mission has saved').length === 1 && !w.said('moved').length && !w.said('checks off').length, w.log.slice(-4).join('\n')); check('nobody dies before the word', !w.facts.some(f => /hit|dead/.test(f)));
  w.dvars.set('cw3_god', '0'); w.tick(12); const i = w.facts.indexOf('hit 2'), j = w.facts.indexOf('hit 1'); check('player two is hit first, then player one', i >= 0 && j > i, w.facts.join()); check('player one dies, not the script\'s own way out', w.p1.dead && !w.said('killed outright').length, w.log.slice(-6).join('\n'));
  check('that ends it for both', w.log.some(l => /over: player0 died/.test(l)) && w.facts.includes('missionfailed'), w.log.slice(-6).join('\n')); check('and nobody can die any more', w.dvars.get('cw3_god') === '1');
  const hits = w.facts.filter(f => /hit/.test(f)).length; w.tick(20); check('it happens once', w.facts.filter(f => /hit/.test(f)).length === hits); clean(w); });
scene('back at the checkpoint', () => { // the script waits as it did when the checkpoint was made, the setting has stayed "1"
  const w = game(); street(w); w.stand(w.p1, -4241, -345, -120); w.stand(w.p2, -4241, -300, -120); w.dvars.set('cw3_god', '1'); w.tick(30); check('nobody dies again', !w.facts.some(f => /hit|dead/.test(f))); check('and they are safe', w.p1.safe && w.p2.safe); clean(w); });
scene('they do not get there', () => {
  const w = game(); street(w); w.tick(70); check('not yet', !w.said('moved').length); w.tick(15); check('moved', w.said('moved').length === 1); w.tick(3); const o = w.p1.f.get('origin').v, q = w.p2.f.get('origin').v;
  check('both stand in the zone', Math.abs(o[1] + 345) < 2 && o[2] === -120 && Math.abs(q[1] + 285) < 2 && q[2] === -120, o + ' / ' + q); clean(w); });
scene('no quiet moment', () => {
  const w = game(); street(w); w.stand(w.p1, -4241, -345, -120); w.stand(w.p2, -4241, -300, -120); const foe = new Obj('actor'); foe.near = 1; for (const [k, v] of [['enemy', w.p1], ['origin', V(-4241, -200, -120)], ['type', 'human'], ['finalaccuracy', 1], ['a', new Obj('a')]]) foe.f.set(k, v); w.enemies.push(foe);
  w.save(); w.tick(10); check('it says why', w.said('no checkpoint yet: an enemy or a grenade is too close').length >= 2, w.said('no').join('\n')); w.enemies.length = 0; w.p2.fires = 1; w.tick(6); check('or that one of them shoots', w.said('no checkpoint yet: player1 shoots').length >= 1, w.said('no').join('\n'));
  check('nothing was saved', !w.saves.length); w.enemies.push(foe); w.tick(30); check('then the test does not wait for quiet any more', w.said('checks off').length === 1); check('and the mission saves', w.commits.length === 1, String(w.commits)); clean(w); });
scene('switched off, or not asked for', () => {
  const w = game(); street(w); w.stand(w.p1, -4241, -345, -120); w.stand(w.p2, -4241, -300, -120); w.tick(2); check('the mission is not trying', w.said('no checkpoint yet: the mission is not trying').length === 1);
  w.start('common_scripts/utility', 'flag_set', w.level, ['disable_autosaves']); w.tick(3); check('switched off', w.said('no checkpoint yet: checkpoints are switched off').length === 1); clean(w); });
scene('Dubai', () => {
  const w = game({ script: 'sp_dubai', start: 'exterior', template: null }); w.stand(w.p1, 6464, -288, 0); w.tick(1); w.move2(); w.tick(40); check('not yet', !w.said('moved').length && !w.said('in the zone').length); w.tick(20); const o = w.p1.f.get('origin').v;
  check('moved into the zone', w.said('moved').length === 1 && o[0] === 5560 && o[1] === -200, String(o)); clean(w); });
T.done();
