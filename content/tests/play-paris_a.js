'use strict';
// Bag and Drag (paris_a): player two is down when player one takes the manhole, the way into the next mission. The rest of this mission: payback-paris.js.
const T = require('../standin.js'), { V, check, scene, clean, done, stage } = T;
T.zones.push('paris_a.ff', 'sp_paris_a.ff');

function level() {
  const w = T.playedGame({ script: 'sp_paris_a', template: 'paris_a', start: 'sewer_entrance', prepare: w => { stage(w); w.engine.getaiarray = () => T.list([]); }, mission: w => {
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
done();
