'use strict';
// Castle and Berlin.
const T = require('../standin.js'), { Obj, Arr, V, list, text, d, playedGame, check, scene, clean } = T;
T.zones.push('castle.ff', 'berlin.ff', 'sp_berlin.ff');



const beside = w => { const n = d(w.org(w.p1), w.org(w.p2)); return n > 30 && n < 130; };
const at = (w, p, x, y, z) => p.f.set('origin', V(x, y, z || 0));
function play(map, start, flags, before) {
  let w = playedGame({ mission: x => {
    x.level.f.set('start_point', start); x.level.f.set('template_script', map); x.level.f.set('script', map);
    for (const f of flags) x.start('common_scripts/utility', 'flag_init', x.level, [f]);
    const ents = x.engine.getentarray; x.models = [];
    x.engine.getentarray = (s, v, k) => k === 'classname' && v === 'script_model' ? list(x.models.filter(m => !m.gone)) : ents(s, v, k);
    const del = x.engine.delete; x.engine.delete = s => { del(s); for (const p of [x.p1, x.p2]) if (p.link === s) p.link = null; };
    x.engine.islinked = s => +!!s.link;
    Object.assign(x.engine, { weaponclipsize: () => 30, givestartammo(s, y) { s.weapons.set(y, 200); }, getstance: () => 'stand', getvelocity: () => V(0, 0, 0), length: (_, a) => Math.hypot(...a.v), newclienthudelem: (_, o) => { const h = new Obj('hud'); h.owner = o; h.f.set('alpha', 1); h.f.set('color', V(1, 1, 1)); return h; }, getaispeciesarray: () => new Arr(), getaiarray: () => new Arr() });
    x.f0 = f => x.start('common_scripts/utility', 'flag_set', x.level, [f]);
    if (before) before(x);
    x.start('maps/_cw3_' + map, 'main', x.level);
  } });
  w.rig = (at, name) => { const m = new Obj('script_model'); m.f.set('origin', at); m.f.set('animname', name || 'player_rig'); m.f.set('classname', 'script_model'); w.models.push(m); return m; };
  w.raise = f => { w.f0(f); w.settle(); };
  return w;
}
const C = ['player_landed', 'inside_security_office', 'entered_security_office_cage', 'exited_prison', 'player_entering_truck', 'truck_goes_off_road'];
const stealth = w => { w.start('maps/_stealth', 'main', w.level); w.start('maps/_stealth_utility', 'stealth_default', w.p1); w.settle(); };

scene('castle: the flight in', () => {
  const w = play('castle', 'intro', C), flight = w.rig(V(0, 0, 5000)); w.engine.playerlinktodelta(w.p1, flight); w.engine.disableweapons(w.p1); w.tick(1);
  check('shares the scene', w.p2.link === flight && w.p2.frozen && !w.p2.armed && w.p2.safe);
  for (let i = 0; i < 20; i++) { flight.f.set('origin', V(i * 200, 0, 5000 - i * 200)); w.tick(0.5); }
  check('all the way', w.p2.link === flight);
  const land = w.rig(V(3900, 0, 1100)); w.engine.playerlinktodelta(w.p1, land); w.tick(0.1);
  check('and in the landing at once', w.p2.link === land, String(w.p2.link === flight));
  land.f.set('origin', V(4200, 0, 0)); w.tick(3); check('no gun, not hurt', !w.p2.armed && w.p2.safe);
  w.engine.unlink(w.p1); w.engine.delete(land); w.engine.enableweapons(w.p1); w.raise('player_landed'); w.tick(1);
  check('next to player one, free, armed', !w.p2.link && beside(w) && w.p2.armed && !w.p2.frozen && !w.p2.safe, [text(w.org(w.p2)), w.p2.armed, w.p2.frozen, w.p2.safe].join()); clean(w);
});
scene('castle: sneaking', () => {
  const w = play('castle', 'ruins', C); stealth(w); w.tick(2); const m = p => p.f.get('maxvisibledist');
  check('both seen from the same distance', m(w.p1) > 0 && m(w.p1) < 8000 && m(w.p2) === m(w.p1), m(w.p1) + ' / ' + m(w.p2));
  w.start('maps/_stealth_utility', 'disable_stealth_system', w.level); w.p1.f.set('maxvisibledist', 100); w.p1.f.set('ignoreme', 1); w.tick(1);
  check('dark prison: both 100', m(w.p2) === 100, String(m(w.p2))); check('both hidden', w.p2.f.get('ignoreme') === 1); w.p1.f.set('ignoreme', 0); w.p1.f.set('maxvisibledist', 8196); w.tick(1); check('and back', m(w.p2) === 8196 && w.p2.f.get('ignoreme') === 0); clean(w);
});
scene('castle: the doors', () => {
  let w = play('castle', 'security_office', C); stealth(w); at(w, w.p1, 500, -290, 0); w.floor = () => 35; at(w, w.p1, 500, -290, 35); w.tick(1); at(w, w.p1, 600, -250, 35); w.raise('inside_security_office'); w.tick(0.5);
  check('player two is in the office', w.org(w.p2).v[0] >= 557 && d(w.org(w.p1), w.org(w.p2)) < 130, text(w.org(w.p2)));
  at(w, w.p2, 700, 60, 35); w.raise('entered_security_office_cage'); w.tick(0.5); check('player one is fetched into the cage', w.org(w.p1).v[1] >= 10, text(w.org(w.p1))); clean(w);
  w = play('castle', 'ruins', C); stealth(w); w.floor = () => -280; at(w, w.p1, 0, 480, -280); w.tick(1); at(w, w.p1, 140, 480, -280); at(w, w.p2, 200, 480, -280); const was = w.org(w.p2); w.raise('exited_prison'); w.tick(1); check('both through: nobody is moved', d(was, w.org(w.p2)) < 1);
  w = play('castle', 'ruins', C); stealth(w); w.floor = () => -280; at(w, w.p1, 0, 480, -280); w.tick(1); at(w, w.p1, 140, 480, -280); at(w, w.p2, 20, 480, -280); w.engine.setplayerangles(w.p1, V(0, 0, 0)); w.wall = p => p.v[1] < 460 || p.v[1] > 500; w.raise('exited_prison'); w.tick(1); check('no spot on the right side: the same spot', w.org(w.p2).v[0] >= 75, text(w.org(w.p2))); clean(w);
  w = play('castle', 'courtyard_battle', C); stealth(w); w.tick(1); at(w, w.p1, 5000, 0, 0); w.raise('inside_security_office'); w.tick(12); check('started behind it: nobody is moved', d(w.org(w.p1), V(5000, 0, 0)) < 1); clean(w);
});
scene('castle: the truck', () => {
  const w = play('castle', 'courtyard_battle', C); stealth(w); w.tick(1); w.move2(); w.tick(1); w.hurt(w.p2); w.tick(1); check('player two is down', w.down(w.p2)); at(w, w.p1, 900, 0, 0);
  w.raise('player_entering_truck'); const rig = w.rig(V(900, 0, 0)); w.engine.playerlinktodelta(w.p1, rig); w.tick(1);
  check('he is up and in the scene', !w.down(w.p2) && w.p2.link === rig);
  const seat = new Obj('seat'); seat.f.set('origin', V(900, 40, 40)); w.engine.unlink(w.p1); w.engine.delete(rig); w.engine.playerlinktodelta(w.p1, seat); w.tick(1);
  check('then in the seat with his gun', w.p2.link === w.p1 && w.p2.armed && !w.p2.frozen, [w.p2.link === w.p1, w.p2.armed, w.p2.frozen].join());
  for (let i = 0; i < 20; i++) { seat.f.set('origin', V(900 + i * 300, 40, 40)); w.tick(0.5); } check('all the way, nobody hurt', w.p2.link === w.p1 && w.p1.safe && w.p2.safe && !w.hurt(w.p1) && !w.hurt(w.p2));
  w.raise('truck_goes_off_road'); w.tick(0.2); check('no gun at the edge', !w.p2.armed);
  const end = w.rig(w.org(w.p1)); w.engine.playerlinktodelta(w.p1, end); w.tick(0.2); check('the last jump together', w.p2.link === end && w.p2.frozen && !w.p2.armed); clean(w);
});

const F = ['start_intro_fade_2_white', 'intro_start_on_path', 'player_unloaded_from_intro_flight', 'a10_interface_enabled', 'player_interacting_with_wounded_lonestar', 'ambush_after_building_collapse_start', 'aftermath_se_complete'];
scene('berlin: the opening and the helicopter', () => {
  const w = play('berlin', 'intro', F, x => x.dvars.set('a10_strike_controls', 'points')), rig = w.rig(V(31264, 3024, 0), 'player_rig_bloody'); w.engine.playerlinktodelta(w.p1, rig); w.raise('ambush_after_building_collapse_start'); w.tick(1);
  check('walks about in the first scene, no gun', !w.p2.link && beside(w) && !w.p2.frozen && !w.p2.armed && w.p2.safe); w.engine.unlink(w.p1); w.engine.delete(rig); w.raise('aftermath_se_complete'); w.tick(1); check('walks beside him, protected', beside(w) && !w.p2.frozen && w.p2.safe); w.tick(22); check('can be hurt after it', !w.p2.safe);
  w.raise('start_intro_fade_2_white'); w.tick(1); check('protected when it turns white', w.p2.safe);
  const bird = new Obj('bird'); bird.f.set('origin', V(3000, -9000, 1500)); w.engine.playerlinktodelta(w.p1, bird); w.raise('intro_start_on_path'); w.tick(1); check('rides along', w.p2.link === w.p1 && w.p2.safe && !w.hurt(w.p2));
  for (let i = 0; i < 20; i++) { bird.f.set('origin', V(3000, -9000 + i * 600, 1500)); w.tick(0.5); } check('all the way', w.p2.link === w.p1 && w.p2.safe);
  bird.f.set('origin', V(1928, 3164, 0)); w.tick(0.1); w.engine.unlink(w.p1); w.raise('player_unloaded_from_intro_flight'); w.tick(1); check('out beside him, full weapons, can be hurt', beside(w) && !w.p2.link && !w.p2.safe && w.p2.weapons.get('m4_hybrid_grunt_optim') === 200 && w.p2.weapons.has('ninebang_grenade'), [beside(w), w.p2.safe, w.p2.weapons.get('m4_hybrid_grunt_optim')].join());
  w.move2(); w.tick(1); w.engine.enabledeathshield(w.p1, 0); w.tick(0.5); check('revive still works after the mission took the shield off', w.p1.shield === 1); w.hurt(w.p1); w.tick(1); check('player one goes down, not dead', w.down(w.p1) && !w.p1.dead); clean(w);
});
scene('berlin: air strikes', () => {
  for (const readable of [1, 0]) {
    const w = play('berlin', 'clear_roof', F); w.tick(1); if (readable) w.dvars.set('a10_strike_controls', 'points'); w.level.f.set('a10_strike_available', 1); w.tick(0.1); // the mission makes the setting only with the strikes
    const arrow = new Obj('arrow'); arrow.f.set('angles', V(-90, 0, 0)); w.level.f.set('aim_arrow', arrow); w.engine.setplayerangles(w.p1, V(10, 77, 0)); w.tick(0.2);
    check(readable ? 'setting readable: arrow left alone' : 'setting hidden: strike runs where player one looks', arrow.f.get('angles').v[1] === (readable ? 0 : 77));
    const old = new Obj('hud'), grain = new Obj('hud'), a = new Arr(); a.m.set('static_goggles', old); a.m.set('static_grain', grain); w.p1.f.set('a10_huds', a); w.raise('a10_interface_enabled'); w.tick(0.1);
    const now = w.p1.f.get('a10_huds').m; check('goggles only on his screen', old.gone && grain.gone && now.get('static_goggles').owner === w.p1 && now.get('static_grain').owner === w.p1); clean(w);
  }
});
scene('berlin: the tower comes down', () => {
  const w = play('berlin', 'building_collapse', F); w.tick(1); w.move2(); w.tick(1); w.hurt(w.p1); w.tick(1); check('player one is down', w.down(w.p1));
  w.raise('player_interacting_with_wounded_lonestar'); check('player two safe in the same step', w.p2.safe && !w.hurt(w.p2)); const rig = w.rig(w.org(w.p1)); w.engine.playerlinktodelta(w.p1, rig); w.tick(1); check('both in the scene', !w.down(w.p1) && w.p2.link === rig && w.p2.safe);
  w.tick(20); w.engine.unlink(w.p1); at(w, w.p1, 30458, 4414, 0); w.tick(0.1); const r2 = w.rig(V(30458, 4414, 0), 'player_rig_bloody'); w.engine.playerlinktodelta(w.p1, r2); w.raise('ambush_after_building_collapse_start'); w.tick(1); check('in the ruin he walks about', !w.p2.link && beside(w) && !w.p2.frozen && !w.p2.armed && w.p2.safe);
  w.engine.unlink(w.p1); w.raise('aftermath_se_complete'); w.tick(1); check('walks beside him', beside(w) && !w.p2.frozen && w.p2.armed && w.p2.safe); clean(w);
});
T.done();
