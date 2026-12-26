'use strict';
// Stronghold (castle): the clock at the truck, with one of two down in the fight before it, and the cart in the kitchen. The mission's own clock
// (maps/castle_courtyard_battle), its own cart (maps/castle_kitchen_battle) and the game's own checkpoints (maps/_autosave) run here. Nobody shoots; who gets into the truck is a flag.
const T = require('../standin.js'), { parse, Obj, Arr, V, list, trees, check, scene, clean, done } = T;
T.zones.push('castle.ff');
trees.set('maps/_audio', parse('aud_send_msg( message, more )\n{\n}\nset_deathsdoor()\n{\n}\nrestore_after_deathsdoor()\n{\n}\n')); // no sound here
const FLAGS = ['player_landed', 'inside_security_office', 'entered_security_office_cage', 'exited_prison', 'get_to_escape_truck', 'player_entering_truck', 'truck_goes_off_road', 'game_saving', '_radiation_poisoning', 'cart_stopped', 'flash_grenade_spawn'];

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

// ---- the cart in the kitchen -------------------------------------------------------------------------------
// The mission's own cart_clip_failsafe looks after player one. The cart stands at 933 3788.
const IN = V(933, 3788, 0), AWAY = V(700, 4000, 0), AWAY_TOO = V(640, 4000, 0);
function kitchen() {
  const w = level(), E = w.engine, clip = new Obj('script_brushmodel'); clip.f.set('origin', IN); w.ents.freezer_cart_clip = clip; w.solid = 1;
  E.solid = s => { if (s === clip) w.solid = 1; }; E.notsolid = s => { if (s === clip) w.solid = 0; };
  E.istouching = (s, p) => +(s === clip && Math.abs(w.org(p).v[0] - 933) < 40 && Math.abs(w.org(p).v[1] - 3788) < 40);
  w.put = (one, two) => { w.p1.f.set('origin', one); w.tick(0.05); w.p2.f.set('origin', two); };
  w.put(AWAY, AWAY_TOO); w.thread(w.fn('maps/castle_kitchen_battle', 'cart_clip_failsafe'), w.level, [clip]); w.tick(1); return w;
}
scene('The cart stops where player two stands', () => {
  const w = kitchen(); w.put(AWAY, IN); w.tick(1); check('(it still rolls)', w.solid === 1); w.raise('cart_stopped'); w.tick(0.1); check('he can walk out of it', w.solid === 0); w.tick(5); check('however long he takes', w.solid === 0);
  w.put(AWAY, AWAY_TOO); w.tick(0.1); check('then it is solid again', w.solid === 1); clean(w);
});
scene('Both are in it, and player one steps away first', () => {
  const w = kitchen(); w.put(IN, IN); w.raise('cart_stopped'); w.tick(2); w.put(AWAY, IN); let shut = 0; w.tick(3, () => { shut = w.solid ? shut + 1 : 0; if (shut > 1) w.shut_in = 1; }); check('it does not shut in player two', !w.shut_in && w.solid === 0);
  w.put(AWAY, AWAY_TOO); w.tick(0.1); check('then it is solid again', w.solid === 1); clean(w);
});
scene('Both are in it, and player two steps away first', () => {
  const w = kitchen(); w.put(IN, IN); w.raise('cart_stopped'); w.tick(2); w.put(IN, AWAY_TOO); w.tick(3); check('it does not shut in player one', w.solid === 0); w.put(AWAY, AWAY_TOO); w.tick(1); check('then it is solid again', w.solid === 1); clean(w);
});
scene('Nobody is in it, or player one alone', () => {
  const w = kitchen(); let calls = 0; const { solid, notsolid } = w.engine; w.raise('cart_stopped'); w.engine.solid = s => { calls++; solid(s); }; w.engine.notsolid = s => { calls++; notsolid(s); };
  w.tick(5); check('nobody touches the cart', calls === 0); w.put(IN, AWAY_TOO); w.tick(3); check('player one: the mission does it, once', w.solid === 0 && calls === 1, calls); w.put(AWAY, AWAY_TOO); w.tick(1); check('and takes it back, once', w.solid === 1 && calls === 2, calls);
  w.raise('flash_grenade_spawn'); w.put(AWAY, IN); w.tick(1); check('(they are gone from there: it is over)', calls === 2, calls); clean(w);
});
done();
