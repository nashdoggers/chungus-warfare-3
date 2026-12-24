'use strict';
// Bag and Drag, part 2 (paris_b): the clocks, the way into the van and the end with two players, one of them hurt, down or trigger-happy.
// The mission's own functions run here (maps/paris_b_code) and the game's own checkpoints (maps/_autosave). Lengths of the scenes: from the level files.
// Everything is flat, and nobody shoots unless a scene says so.
const T = require('../standin.js'), { parse, Obj, Arr, V, list, trees, check, scene, clean, done, stage } = T;
T.zones.push('paris_b.ff', 'sp_paris_b.ff');
const quiet = (file, ...names) => trees.set(file, parse(names.map(n => `${n}\n{\n}\n`).join(''))); // sound and smoke: not here
quiet('maps/_audio', 'aud_send_msg( message, more )', 'set_deathsdoor()', 'restore_after_deathsdoor()');
quiet('maps/paris_b_fx', 'fx_car_chase( van )', 'fx_car_peelout( van )');
const CODE = 'maps/paris_b_code', SAVE = 'maps/_autosave', SEAT = V(500, 0, 0);
const FLAGS = ['flag_player_in_truck', 'flag_player_held_x_to_enter_truck', 'flag_volk_escaped', 'flag_volk_boiler_room_escape', 'flag_van_climb_paired_moment', 'flag_van_climb_paired_done', 'flag_final_crash_guards_dead', 'flag_volk_ending_start', 'flag_obj_capture_volk_complete', 'game_saving', '_radiation_poisoning'];

function level() {
  const w = T.playedGame({ script: 'sp_paris_b', template: 'paris_b', start: 'chase', prepare: w => {
    stage(w); w.dvars.set('cw3_checkpoints', '1'); w.saves = []; const L = w.level.f, E = w.engine;
    Object.assign(E, {
      savegamenocommit: (_, name) => w.saves.push({ name, time: w.time, made: 0 }), commitsave(_, n) { w.saves[n - 1].made = w.time; }, commitwouldbevalid: (_, n) => +(n === w.saves.length && !w.saves[n - 1].made), /* a newer one makes it worthless */ issaverecentlyloaded: () => 0, issavesuccessful: () => 1,
      ismeleeing: () => 0, isfiring: () => 0, getfractionmaxammo: () => 1, getaispeciesarray: () => list([]), getaiarray: () => list([]), getvehiclespawnerarray: () => list([]),
      isswitchingweapon: () => 0, playerads: () => 0, acos: (_, v) => Math.acos(v) * 180 / Math.PI, vectordot: (_, a, b) => a.v.reduce((r, x, i) => r + x * b.v[i], 0), transformmove: (_, at) => { const a = new Arr(); a.m.set('origin', at); a.m.set('angles', V(0, 0, 0)); return a; },
      weaponfullyenabled: () => 1, animscripted(s, note, at, angles, m) { s.play = { move: m, at, t: 0, speed: 1, note }; },
    });
    L.set('_extra_autosave_checks', new Arr()); L.set('dopickyautosavechecks', 1); L.set('autosave_threat_check_enabled', 0);
  }, mission: w => {
    for (const n of FLAGS) w.start('common_scripts/utility', 'flag_init', w.level, [n]);
    w.thread(w.fn('maps/_cw3_paris_b', 'main'), w.level, []);
  } });
  w.anim.f.set('notetracks', new Arr()); // as animscripts\init does
  const L = w.level.f, thing = (animname, at = SEAT) => { const o = w.engine.spawn(null, 'script_model', at); o.f.set('animname', animname); return o; };
  w.raise = n => w.start('common_scripts/utility', 'flag_set', w.level, [n]); w.raise('can_save');
  for (const p of [w.p1, w.p2]) w.start('maps/_utility', 'ent_flag_init', p, ['player_has_red_flashing_overlay']);
  w.code = (name, self = w.level, ...a) => { const t = w.thread(w.fn(CODE, name), self, a); w.settle(); return t; };
  w.act('player_rig', 'player_enter_van', { seconds: 5.9 }, 'viewhands_player_delta'); w.act('player_rig', 'chase_ending_start', { seconds: 6.2 }); w.act('player_rig_feet', 'chase_ending_start', { seconds: 6.2 }, 'viewlegs_generic');
  w.act('volk', 'chase_ending_start', { seconds: 10.8 }); w.act('volk', 'chase_ending_end', { seconds: 4.8 }); w.act('escape_sedan', 'chase_ending_start', { seconds: 10.8 }); w.act('escape_sedan', 'chase_ending_end', { seconds: 4.8 });
  for (const s of ['player_enter_van', 'player_enter_van_glass', 'chase_ending_start']) w.act('bomb_truck', s, { seconds: 5.9 });
  L.set('bomb_truck', thing('bomb_truck')); L.set('bomb_truck_model', thing('bomb_truck'));
  for (const n of ['trigger_player_held_x_to_enter_truck', 'van_sight_blocker', 'trigger_flag_volk_escaped']) w.ents[n] = new Obj('trigger');
  w.tree('maps/paris_shared').set('scripted_sequence_recon', { ...w.fn('maps/paris_shared', 'scripted_sequence_recon'), body: [] }); // it only counts for the makers
  for (const n of ['van_glowing_doors', 'camera_shake_during_ride']) w.tree(CODE).set(n, { ...w.fn(CODE, n), body: [] }); // glass and shaking
  w.tick(1); w.move2(); w.p1.f.set('origin', V(400, 0, 0)); w.tick(0.1); w.p2.f.set('origin', V(100, 0, 0)); w.tick(1);
  w.up = p => { w.start('maps/_laststand', 'player_laststand_revive_self', p); w.settle(); };
  w.made = () => w.saves.filter(s => s.made); w.ride = () => w.p2.f.get('cw3_ride');
  // what the mission does at its three lines: the checkpoint first, then the clock
  w.clock = seconds => { w.start('maps/_utility', 'autosave_by_name', w.level, ['some_line']); w.code('escape_timer_countdown', w.level, seconds, 'too late'); w.began = w.time; };
  w.van = () => { w.code('player_enters_truck'); w.raise('flag_player_held_x_to_enter_truck'); };
  return w;
}
const sat = w => w.level.f.get('player_link_ent') && !w.models.some(m => !m.gone && m.f.get('animname') === 'player_rig'); // the way in is over

// ---- the clocks --------------------------------------------------------------------------------------------
const late = (w, s) => (s.time - w.began) / 1000;
scene('A clock starts and both are well', () => {
  const w = level(); w.raise('flag_volk_boiler_room_escape'); w.clock(50); w.tick(4); check('the checkpoint is made at once', w.made().length === 1 && late(w, w.made()[0]) < 0.1, JSON.stringify(w.saves)); clean(w);
});
scene('Somebody goes down in the 50 seconds and is revived late', () => {
  const w = level(); w.raise('flag_volk_boiler_room_escape'); w.hurt(w.p2); w.tick(0.2); check('(he is down)', w.down(w.p2)); w.clock(50); w.tick(38); w.up(w.p2); w.tick(7);
  check('no checkpoint with seconds left', !w.made().length, w.made().map(s => 50 - late(w, s) + ' s left').join()); w.clock(45); w.tick(4); check('the next clock begins with one', w.made().length === 1 && late(w, w.made()[0]) >= 0 && late(w, w.made()[0]) < 1, JSON.stringify(w.saves)); clean(w);
});
scene('He is revived early', () => {
  { const w = level(); w.raise('flag_volk_boiler_room_escape'); w.hurt(w.p2); w.tick(0.2); w.clock(50); w.tick(12); w.up(w.p2); w.tick(5); check('then it is made: more than half of the 50 seconds are left', w.made().length === 1 && late(w, w.made()[0]) < 20, JSON.stringify(w.saves)); clean(w); }
  { const w = level(); w.hurt(w.p2); w.tick(0.2); w.clock(30); w.tick(12); w.up(w.p2); w.tick(5); check('in the 30 seconds that is too late already', !w.made().length, JSON.stringify(w.saves)); clean(w); }
});
scene('One still waits when somebody opens the van', () => {
  const w = level(); w.raise('flag_volk_boiler_room_escape'); w.engine.isfiring = s => +(s === w.p2); w.clock(45); w.tick(25); check('(it waits, player two shoots all the time)', !w.saves.length && w.flag('game_saving')); w.van(); w.tick(12);
  check('the mission gets its own in the seat', w.made().some(s => s.name === 'save_now'), JSON.stringify(w.saves)); clean(w);
});
scene('One still waits, and on the ride they shoot with short breaks', () => {
  const w = level(), gap = () => w.time % 2000 < 1500, own = () => w.made().filter(s => s.name === 'save_now').length; w.raise('flag_volk_boiler_room_escape'); w.engine.isfiring = s => +(s === w.p2); w.clock(45); w.tick(25); w.van(); w.engine.isfiring = s => +(s === w.p1 && gap());
  w.tick(12); check('the one from the yard does not spoil the one in the seat', own() === 1, JSON.stringify(w.saves)); w.raise('flag_van_climb_paired_moment'); w.tick(3); w.raise('flag_van_climb_paired_done'); w.thread(w.fn('maps/_utility', 'delaythread'), w.level, [1, w.fn(CODE, 'force_save')]);
  w.tick(3.5); check('nor the one after the climber', own() === 2, JSON.stringify(w.saves)); w.tick(1); check('and nothing is left switched off', !w.level.f.has('savehere')); w.engine.isfiring = () => 0; w.tick(4); check('then it is made, as in the game', w.made().length === 3, JSON.stringify(w.saves)); clean(w);
});
scene('The clock runs out', () => { const w = level(); w.clock(45); w.tick(46); check('the mission fails as before', w.facts.includes('missionfailed') || w.level.f.get('missionfailed') === 1); });

// ---- into the van ------------------------------------------------------------------------------------------
scene('Both are well at the van', () => {
  const w = level(); w.van(); w.tick(2); check('player two shares the way in', w.ride() === 'scene' && !w.p2.armed && !!w.p2.link, w.ride()); let s = 0; while (!sat(w) && s < 10) { w.tick(0.05); s += 0.05; } check('(player one has his gun)', w.p1.armed && !!w.p1.link);
  w.tick(0.5); check('half a second later player two has his too, on the seat, although the van still stands', w.ride() === 'ride' && !!w.p2.armed && !w.p2.frozen && w.p2.link === w.p1, `${w.ride()} armed ${w.p2.armed} frozen ${w.p2.frozen} tied ${!!w.p2.link}`); check('as safe as player one until the checkpoint is made', !!w.p1.safe && !!w.p2.safe && !w.made().length); w.tick(2); check('(it is made)', w.made().length === 1, JSON.stringify(w.saves)); w.tick(3); check('and it stays like that, but he can be hurt again', w.ride() === 'ride' && w.p2.armed && !w.p2.safe && !w.p1.safe); clean(w);
});
scene('Player two lies on the ground when player one opens the van', () => {
  const w = level(); w.p2.f.set('origin', V(-900, 0, 0)); w.hurt(w.p2); w.tick(1); check('(he is down)', w.down(w.p2)); w.van(); w.tick(2.5); check('he gets up and comes along', !w.down(w.p2) && !w.p2.dead && w.ride() === 'scene' && !w.p2.armed, `down ${w.down(w.p2)} ${w.ride()}`);
  w.tick(8); check('and shoots from the seat', !w.down(w.p2) && w.ride() === 'ride' && !!w.p2.armed && !w.p2.frozen, w.ride()); check('the checkpoint in the seat is made', w.made().length === 1, JSON.stringify(w.saves)); w.tick(120); check('two minutes later he is alive', !w.p2.dead); clean(w);
});
scene('Player one lies on the ground when player two opens it', () => {
  const w = level(); w.hurt(w.p1); w.tick(1); check('(he is down)', w.down(w.p1)); w.van(); w.tick(2); check('he gets up, without a gun in the scene', !w.down(w.p1) && !w.p1.armed && !!w.p1.link, `down ${w.down(w.p1)} armed ${w.p1.armed}`); check('and nobody can hurt him on the way in, as the mission wants it', !!w.p1.safe && !sat(w));
  w.tick(8); check('both sit and shoot', sat(w) && !!w.p1.armed && !!w.p2.armed && w.ride() === 'ride', w.ride()); clean(w);
});
scene('Player two is hurt when player one opens it', () => {
  const w = level(); w.p2.f.set('health', 20); w.van(); w.tick(12); check('the checkpoint in the seat is made all the same', w.made().length === 1, JSON.stringify(w.saves)); clean(w);
});
scene('Nobody is tied: nobody gets up by himself', () => { const w = level(); w.hurt(w.p2); w.tick(20); check('he waits for player one', w.down(w.p2)); clean(w); });

// ---- after the man who climbs in ----------------------------------------------------------------------------
scene('Player two is hurt when the climber is dead', () => {
  const w = level(); w.van(); w.tick(12); const n = w.made().length; w.raise('flag_van_climb_paired_moment'); w.tick(3); w.p2.f.set('health', 20); w.p1.f.set('health', 20);
  w.raise('flag_van_climb_paired_done'); w.thread(w.fn('maps/_utility', 'delaythread'), w.level, [1, w.fn(CODE, 'force_save')]); w.tick(1.5); check('both are safe', !!w.p1.safe && !!w.p2.safe); w.tick(3); check('the checkpoint is made', w.made().length === n + 1, JSON.stringify(w.saves));
  w.tick(2); check('then he can be hurt again', !w.p2.safe); clean(w);
});

// ---- the end ------------------------------------------------------------------------------------------------
scene('The last scene and the black after it', () => {
  const w = level(), L = w.level.f; w.van(); w.tick(12); const own = (n, at) => { const o = w.engine.spawn(null, 'script_model', at); o.f.set('animname', n); return o; };
  const volk = own('volk', V(560, 0, 0)); volk.f.set('health', 5); L.set('volk', volk); L.set('escape_sedan_model', own('escape_sedan', V(700, 0, 0)));
  for (const n of ['chase_ending_moment_frenchie', 'chase_ending_moment_lone_star']) w.tree(CODE).set(n, { ...w.fn(CODE, n), body: [] }); // the two soldiers
  w.tree('maps/_utility').set('nextmission', { ...w.fn('maps/_utility', 'nextmission'), body: [] });
  w.raise('flag_final_crash_guards_dead'); w.tick(1); check('(no gun when the guards are dead)', !w.p2.armed); w.code('chase_ending_moment'); const begin = w.time, since = () => (w.time - begin) / 1000; w.tick(2); check('player two shares it', w.ride() === 'scene', w.ride());
  w.tick(6); check('then both stand there with their guns', !w.p1.link && !w.p2.link && !!w.p1.armed && !!w.p2.armed && !w.p2.frozen, `${w.ride()} ${w.p2.armed}`); while (since() < 20 && !w.p1.frozen) w.tick(0.05); check('(the screen is black, the mission takes player one\'s gun)', Math.abs(since() - 15.6) < 0.4 && !w.p1.armed, since());
  w.tick(0.1); check('player two\'s too', !w.p2.armed && !!w.p2.frozen && !!w.p2.safe, `armed ${w.p2.armed} frozen ${w.p2.frozen}`); w.tick(8); check('until the next mission', !w.p2.armed && !!w.p2.frozen && !w.facts.includes('missionfailed')); clean(w);
});
done();
