'use strict';
// Davis Family Vacation (innocent), Westminster station with player two ahead of player one. The mission's own answer to a hit (maps/london_west_code) runs here.
// The wreck and the video are in innocent.js.
const T = require('../standin.js'), { Obj, Arr, V, list, text, check, scene, clean, done } = T;
T.zones.push('patch_innocent.ff', 'innocent.ff');

function level(start) {
  const w = T.playedGame({ script: 'innocent', template: null, start,
    prepare: x => {
      const E = x.engine; x.guys = [];
      Object.assign(E, { getaiarray: (_, team) => list(x.guys.filter(g => !g.gone && !g.dead && g.team === team)), setmovespeedscale(s, v) { s.speed = v; }, stopanimscripted() { }, setcanradiusdamage() { }, vectornormalize: (_, a) => a });
      const kill = E.kill; E.kill = s => { if (s.kind === 'player') return kill(s); s.dead = 1; s.f.set('health', 0); x.notify(s, 'death', []); };
      E.dodamage = (s, amount, at, who) => x.hit(s, who, amount);
      const ents = E.getentarray; E.getentarray = (s, v, k) => (v === 'script_model' ? list(x.spawned.filter(o => !o.gone && o.kind === v)) : ents(s, v, k));
    },
    mission: x => { for (const n of ['splashscreen_off', 'truck_explodes', 'do_innocent', 'train_crashed', 'enemy_takedown', 'missionfailed']) x.start('common_scripts/utility', 'flag_init', x.level, [n]); x.thread(x.fn('maps/_cw3_innocent', 'main'), x.level, []); } });
  // a hit as maps/_spawner::ai_damage_think hands it on: every damage function of his is asked who shot
  w.hit = (g, who, amount = 40) => { if (g.dead) return; const left = g.f.get('health') - amount; g.f.set('health', left); if (left <= 0) { w.engine.kill(g); return; } w.notify(g, 'damage', [amount, who]); if (g.held) w.start('maps/london_west_code', 'takedown_sequence_damage', g, [amount, who]); w.settle(); };
  w.guy = held => { const g = new Obj('actor'); g.held = held; g.team = 'axis'; const F = g.f; F.set('origin', V(1487, -594, -130)); F.set('team', 'axis'); F.set('health', held ? 100000 : 100); F.set('animname', 'takedown_enemy1'); F.set('damage_functions', list([]));
    if (held) { F.set('takedown_ender', 'stop_takedown_enemy1'); F.set('takedown_node', new Obj('struct')); } w.guys.push(g); return g; };
  w.start('common_scripts/utility', 'flag_init', w.level, ['take_down_finished']); w.start('maps/_utility', 'flag_count_set', w.level, ['take_down_finished', 6]);
  const anims = new Arr(); anims.m.set('takedown_enemy1', new Arr()); w.level.f.set('scr_anim', anims);
  w.tick(1.5); w.move2(); w.tick(0.5); w.start('common_scripts/utility', 'flag_set', w.level, ['enemy_takedown']); w.tick(0.1); return w;
}

for (const start of ['west_ending', 'west_station']) for (const who of ['p1', 'p2']) scene(`The soldiers held by the police, started at ${start}: player ${who === 'p1' ? 'one' : 'two'} shoots one`, () => {
  const w = level(start), a = w.guy(1), b = w.guy(1); w.tick(0.6); w.hit(a, w[who]); w.tick(0.2); check('he dies', !!a.dead, String(a.f.get('health'))); check('the other one does not', !b.dead && b.f.get('health') === 100000); w.tick(1); check('later neither', !b.dead); clean(w);
});
scene('The soldiers held by the police: the police shoot, or the world', () => {
  const w = level('west_ending'), a = w.guy(1), cop = new Obj('actor'); w.tick(0.6); w.hit(a, cop); w.tick(0.2); check('as the mission has it: he lives', !a.dead && a.f.get('health') === 100000, String(a.f.get('health'))); w.hit(a, new Obj('worldspawn')); w.tick(0.2); check('still', !a.dead); clean(w);
});
scene('Other soldiers: player two shoots one', () => { const w = level('west_ending'), a = w.guy(0); w.tick(0.6); w.hit(a, w.p2); w.tick(0.3); check('one hit is one hit', !a.dead && a.f.get('health') === 60, text(a.f.get('health'))); clean(w); });
done();
