'use strict';
// Stronghold (castle): the clock at the truck, with one of two down in the fight before it. The mission's own clock runs here
// (maps/castle_courtyard_battle) and the game's own checkpoints (maps/_autosave). Nobody shoots; who gets into the truck is a flag.
const T = require('../standin.js'), { parse, Obj, Arr, V, list, trees, check, scene, clean, done } = T;
T.zones.push('castle.ff');
trees.set('maps/_audio', parse('aud_send_msg( message, more )\n{\n}\nset_deathsdoor()\n{\n}\nrestore_after_deathsdoor()\n{\n}\n')); // no sound here
const FLAGS = ['player_landed', 'inside_security_office', 'entered_security_office_cage', 'exited_prison', 'get_to_escape_truck', 'player_entering_truck', 'truck_goes_off_road', 'game_saving', '_radiation_poisoning'];

function level() {
  const w = T.playedGame({ script: 'castle', template: 'castle', start: 'courtyard_battle', prepare: w => {
    w.dvars.set('cw3_checkpoints', '1'); w.saves = []; const L = w.level.f;
    Object.assign(w.engine, {
      savegamenocommit: (_, name) => w.saves.push({ name, time: w.time, made: 0 }), commitsave(_, n) { w.saves[n - 1].made = w.time; }, commitwouldbevalid: (_, n) => +(n === w.saves.length && !w.saves[n - 1].made), issaverecentlyloaded: () => 0, issavesuccessful: () => 1,
      ismeleeing: () => 0, isfiring: () => 0, getfractionmaxammo: () => 1, getaispeciesarray: () => list([]), getaiarray: () => list([]), getstruct: () => undefined,
    });
    L.set('_extra_autosave_checks', new Arr()); L.set('dopickyautosavechecks', 1); L.set('autosave_threat_check_enabled', 0);
    const grenade = new Obj('struct'); grenade.f.set('origin', V(0, 0, 0)); L.set('struct_class_names', new Arr()); L.get('struct_class_names').m.set('targetname', new Arr()); L.get('struct_class_names').m.get('targetname').m.set('cy_magicgren_org', list([grenade]));
  }, mission: w => {
    for (const n of FLAGS) w.start('common_scripts/utility', 'flag_init', w.level, [n]);
    w.ents.spawn_courtyard_btr = new Obj('trigger'); w.thread(w.fn('maps/_cw3_castle', 'main'), w.level, []);
  } });
  w.raise = n => { w.start('common_scripts/utility', 'flag_set', w.level, [n]); w.settle(); }; w.raise('can_save');
  for (const p of [w.p1, w.p2]) w.start('maps/_utility', 'ent_flag_init', p, ['player_has_red_flashing_overlay']);
  w.start('maps/_stealth', 'main', w.level); w.start('maps/_stealth_utility', 'stealth_default', w.p1);
  w.tick(1); w.move2(); w.p1.f.set('origin', V(300, 1500, 0)); w.tick(0.2); w.p2.f.set('origin', V(360, 1500, 0)); w.tick(1);
  w.up = p => { w.start('maps/_laststand', 'player_laststand_revive_self', p); w.settle(); };
  w.made = () => w.saves.filter(s => s.made); w.ask = name => { w.start('maps/_utility', 'autosave_by_name', w.level, [name]); };
  // price_courtyard, castle_courtyard_battle 435-439: the zone, 22 seconds, the clock. He is at the truck soon after.
  w.zone = () => {
    w.thread(w.fn('maps/_utility', 'trigger_wait_targetname'), w.level, ['spawn_courtyard_btr']); w.tick(0.1); w.notify(w.ents.spawn_courtyard_btr, 'trigger', [w.p1]); w.settle(); w.began = w.time + 22000;
    w.tick(22); w.thread(w.fn('maps/castle_courtyard_battle', 'price_waiting_for_player'), w.level, []); w.tick(3); w.raise('get_to_escape_truck');
  };
  w.left = s => (w.began + 36000 - s.time) / 1000; w.failed = () => w.level.f.get('missionfailed') === 1;
  // what setup_escape_truck and price_escape do when somebody presses use
  w.truck = () => { w.notify(w.level, 'notify_player_entered_car', []); w.raise('player_entering_truck'); w.ask('escape_start'); };
  return w;
}

scene('Nobody is hurt', () => {
  const w = level(); w.ask('approaching_outer_courtyard'); w.tick(4); check('the checkpoint before the fight is made', w.made().length === 1, JSON.stringify(w.saves));
  w.zone(); w.tick(15); w.truck(); w.tick(4); check('and the one in the truck', w.made().length === 2, JSON.stringify(w.saves)); check('nothing is left switched off', !w.level.f.has('savehere')); w.tick(30); check('the clock has stopped', !w.failed()); clean(w);
});
scene('Player two is down before the fight, and gets up with seconds left', () => {
  const w = level(); w.hurt(w.p2); w.tick(0.2); check('(he is down)', w.down(w.p2)); w.ask('approaching_outer_courtyard'); w.zone(); check('(it waits)', !w.saves.length && w.flag('game_saving') === 1);
  w.tick(18); w.up(w.p2); w.tick(8); check('no checkpoint that can only fail', !w.made().length, w.made().map(s => w.left(s) + ' s left').join());
  w.truck(); w.tick(4); check('it is made when somebody is in the truck', w.made().length === 1 && !w.level.f.has('savehere'), JSON.stringify(w.saves)); w.tick(30); check('(no fail)', !w.failed()); clean(w);
});
scene('He gets up early', () => {
  const w = level(); w.hurt(w.p2); w.tick(0.2); w.ask('approaching_outer_courtyard'); w.zone(); w.tick(1); w.up(w.p2); w.tick(5);
  check('then it is made, with most of the clock left', w.made().length === 1 && w.left(w.made()[0]) > 25, JSON.stringify(w.saves)); clean(w);
});
scene('Nobody gets into the truck', () => { const w = level(); w.zone(); w.tick(40); check('the mission fails as before', w.failed()); });
scene('Started in the truck', () => {
  const w = level(); w.raise('get_to_escape_truck'); w.truck(); w.tick(60); check('checkpoints as ever', w.made().length === 1 && !w.level.f.has('savehere'), JSON.stringify(w.saves)); clean(w);
});
done();
