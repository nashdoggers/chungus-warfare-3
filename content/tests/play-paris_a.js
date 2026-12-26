'use strict';
// Bag and Drag (paris_a): player two is down when player one takes the manhole, the way into the next mission; and the ledge between the roofs. The rest of this mission: payback-paris.js.
const T = require('../standin.js'), { V, Obj, Arr, d, check, scene, clean, done, stage } = T;
T.zones.push('paris_a.ff', 'sp_paris_a.ff');
T.trees.set('maps/_audio', T.parse('aud_send_msg( message, more )\n{\n}\n')); // no sound here

function level(start = 'sewer_entrance') {
  const w = T.playedGame({ script: 'sp_paris_a', template: 'paris_a', start, prepare: w => { stage(w); w.engine.getaiarray = () => T.list([]); }, mission: w => {
    for (const n of ['flag_little_bird_landed', 'flag_bookstore_spray_moment', 'flag_dialogue_ac130_player_has_strobe', 'flag_courtyard_2_combat_finished']) w.start('common_scripts/utility', 'flag_init', w.level, [n]);
    w.thread(w.fn('maps/_cw3_paris_a', 'main'), w.level, []);
  } });
  w.act('player_rig', 'player_manhole', { seconds: 12, to: [0, 0, -60] }, 'viewhands_player_delta'); w.tick(1); w.move2(); w.p1.f.set('origin', V(300, 0, 0)); w.tick(1);
  // what the mission does when somebody presses use at the manhole: move_manhole, from the player's scene on
  w.manhole = () => {
    const rig = w.ask('maps/_utility', 'spawn_anim_model', w.level, 'player_rig', V(0, 0, 0)), E = w.engine; w.ask('maps/paris_shared', 'player_control_off', w.p1, 0); E.playerlinktoblend(w.p1, rig, 'tag_player', 0.5);
    E.animscripted(rig, 'single anim', V(0, 0, 0), V(0, 0, 0), w.level.f.get('scr_anim').m.get('player_rig').m.get('player_manhole')); w.settle(); return rig;
  };
  return w;
}
scene('Player two lies on the ground when player one takes the manhole', () => {
  const w = level(); w.p2.f.set('origin', V(-900, 0, 0)); w.hurt(w.p2); w.tick(1); check('(he is down)', w.down(w.p2)); const rig = w.manhole(); w.tick(2);
  check('he gets up and comes along', !w.down(w.p2) && !w.p2.dead && w.p2.f.get('cw3_ride') === 'scene' && w.p2.link === rig && !w.p2.armed, `down ${w.down(w.p2)} ${w.p2.f.get('cw3_ride')}`); w.tick(9); check('until the next mission', w.p2.link === rig && !w.p2.dead); clean(w);
});
scene('Both are well', () => { const w = level(), rig = w.manhole(); w.tick(2); check('player two shares it', w.p2.link === rig); check('and nobody had to get up', !w.log.some(l => /gets up/.test(l))); clean(w); });
scene('Nobody is tied', () => { const w = level(); w.hurt(w.p2); w.tick(20); check('he waits for player one', w.down(w.p2)); clean(w); });
// The ledge between the roofs, at its place in the map, with the mission's own guide (player_shimmy). Player two is ahead at the stairs, where the mission ends that guide.
const LEDGE = [[7176, 2188, 1360], [7064, 2200, 1360], [7000, 2196, 1360], [6964, 2212, 1360], [6907, 2253, 1360]], STAIRS = V(6272, 1294, 1360);
function ledge() {
  const w = level('stairwell'), E = w.engine, L = w.level.f, by = [new Arr(), new Arr()], all = new Arr(); w.floor = () => 1360; L.set('struct_class_names', all); ['script_noteworthy', 'targetname'].forEach((k, i) => all.m.set(k, by[i]));
  LEDGE.forEach((at, i) => { const s = new Obj('struct'), last = i === LEDGE.length - 1; s.f.set('origin', V(...at)); s.f.set('angles', V(50, 270, 0)); if (!last) s.f.set('target', 'l' + (i + 1)); if (!i || last) s.f.set('script_angles', V(0, 100, 0)); by[i ? 1 : 0].m.set(i ? 'l' + i : 'struct_player_shimmy_start', T.list([s])); });
  Object.assign(E, { vectordot: (_, a, b) => a.v.reduce((r, x, i) => r + x * b.v[i], 0), vectornormalize: (_, a) => { const n = Math.hypot(...a.v) || 1; return V(...a.v.map(x => x / n)); }, anglestoup: () => V(0, 0, 1), vectortoangles: () => V(0, 0, 0), combineangles: (_, a, b) => V(...a.v.map((x, i) => x + b.v[i])), getplayerviewheight: () => 60, allowsprint(s, v) { s.sprint = v; }, moveto(s, at) { s.f.set('origin', at); } });
  w.start('common_scripts/utility', 'flag_init', w.level, ['flag_dialogue_watch_your_step']); for (const p of [w.p1, w.p2]) p.f.set('origin', V(7300, 2188, 1360)); w.tick(1); w.p2.f.set('origin', STAIRS); w.tick(0.2);
  w.start('maps/paris_a_code', 'player_shimmy', w.level); w.tick(1); w.p1.f.set('origin', V(7170, 2188, 1360)); w.tick(0.05); return w;
}
const free = p => !p.link && !p.frozen && p.armed === 1 && !p.f.has('cw3_ride') && !p.f.has('cw3_held');
scene('The ledge: player two gets to the stairs as player one steps onto it', () => {
  const wrong = [], errors = [];
  for (let step = 0; step < 13; step++) {
    const w = ledge(), { p1, p2 } = w; if (!p1.link || p1.armed || p1.crouch !== 0) wrong.push('(not on the ledge)'); w.tick(step * 0.05); w.notify(w.level, 'player_shimmy_stop', []); w.settle(); w.tick(3); errors.push(...w.errors);
    if (!free(p1) || !free(p2) || !p1.crouch || !p1.prone || !p1.sprint || d(w.org(p1), w.org(p2)) > 130 || step < 11 && d(w.org(p2), STAIRS) > 1) wrong.push(`${step} steps on it: ${free(p1)} ${free(p2)} ${w.org(p1).v} | ${w.org(p2).v}`);
  }
  check('both are free there, whenever it is', !wrong.length, wrong.join('; ')); check('no script error', !errors.length, errors.slice(0, 3).join(' | '));
});
scene('The ledge: player two comes to the stairs in a jump', () => {
  const w = ledge(); w.p2.f.set('origin', V(6272, 1294, 1390)); w.notify(w.level, 'player_shimmy_stop', []); w.settle(); w.tick(0.3); check('player one is let go at once', free(w.p1)); w.p2.f.set('origin', STAIRS); w.tick(0.3);
  check('and beside him as soon as he stands', d(w.org(w.p1), STAIRS) < 100 && d(w.org(w.p2), STAIRS) < 1 && free(w.p1) && free(w.p2), w.org(w.p1).v + ' | ' + w.org(w.p2).v); clean(w);
});
// While somebody is down maps\_cw3 ties nobody, so then player two can get to the stairs at any time.
scene('The ledge: player one lies on it, shot down, when the guide ends', () => {
  const w = ledge(); w.tick(0.2); w.hurt(w.p1); w.tick(4); check('(he is down and tied, player two is free)', w.down(w.p1) && !!w.p1.link && !w.p2.link); w.notify(w.level, 'player_shimmy_stop', []); w.settle(); w.tick(1);
  check('he lies beside player two, who can help him', w.down(w.p1) && !w.p1.link && !w.p1.dead && d(w.org(w.p1), STAIRS) < 100 && d(w.org(w.p2), STAIRS) < 1, w.org(w.p1).v + ' | ' + w.org(w.p2).v);
  w.start('maps/_laststand', 'player_laststand_revive_self', w.p1); w.tick(2); check('then both go on', !w.down(w.p1) && free(w.p1) && free(w.p2)); clean(w);
});
scene('The ledge: nobody is ahead', () => {
  const w = ledge(); w.tick(2); check('the guide keeps player one, and player two comes along', !!w.p1.link && w.p2.f.get('cw3_ride') === 'ride', w.p2.f.get('cw3_ride')); clean(w);
});
scene('The ledge: player one is not on it when the guide ends', () => {
  const w = level('stairwell'); w.tick(1); w.p1.f.set('origin', V(-900, 0, 0)); w.tick(0.2); w.p2.f.set('origin', V(900, 0, 0)); w.tick(0.2); w.notify(w.level, 'player_shimmy_stop', []); w.settle(); w.tick(1);
  check('nobody is moved', d(w.org(w.p1), V(-900, 0, 0)) < 1 && d(w.org(w.p2), V(900, 0, 0)) < 1, w.org(w.p1).v + ' | ' + w.org(w.p2).v); clean(w);
});
done();
