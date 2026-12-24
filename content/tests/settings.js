'use strict';
// Settings that the game's scripts make themselves. In co-op the game hides them, also from the script that wrote them a line before; src/scripts.c shows
// them again (its own test: src/test/test_scripts.c). Here the game's own scripts run with that, and once as the game has it: so this test can see the fault.
const T = require('../standin.js'), { Obj, Arr, V, list, playedGame, check, scene, clean, done } = T;
T.zones.push('dubai.ff', 'sp_dubai.ff', 'ny_harbor.ff', 'sp_ny_harbor.ff');

// as the game has it: whatever scripts write, they get the default of their own call
const hide = w => { const E = w.engine, mine = n => /^(coop|specialops|start|cw3_.*)$/.test(n); for (const [n, to] of [['getdvar', v => v], ['getdvarint', v => parseInt(v) || 0], ['getdvarfloat', v => parseFloat(v) || 0]]) { const read = E[n]; E[n] = (s, name, other = '') => (mine(name) ? read(s, name, other) : to(T.text(other))); } };

scene('Dust to Dust: the lift goes up', () => {
  const ride = hidden => {
    const w = playedGame({ script: 'sp_dubai', template: null, mission: () => {} }), L = w.level.f, moves = []; if (hidden) hide(w);
    const thing = (kind, at) => { const o = new Obj('script_model'); o.f.set('classname', kind); o.f.set('origin', at); return o; }, cabin = thing('script_brushmodel', V(0, 0, 0)), wall = thing('script_model', V(0, 40, 0)), zone = () => thing('trigger_multiple', V(0, 0, 50));
    w.engine.moveto = (o, ...a) => { moves.push([o, ...a]); }; w.engine.issp = () => 1;
    const lift = new Obj('struct'), e = new Arr(), housing = new Arr(); lift.f.set('e', e); e.m.set('housing', housing); e.m.set('floor1_pos', V(0, 0, 960));
    for (const [k, v] of Object.entries({ mainframe: list([cabin, wall]), door_trigger: zone(), inside_trigger: zone(), left_door: thing('script_brushmodel', V(-20, 0, 0)), right_door: thing('script_brushmodel', V(20, 0, 0)) })) housing.m.set(k, v);
    w.start('common_scripts/_elevator', 'elevator_update_global_dvars', w.level); w.tick(2); // it reads them again every second
    w.start('common_scripts/_elevator', 'elevator_move', lift, [1]); w.tick(0.1);
    return { w, moves, cabin, numbers: ['accel', 'decel', 'speed', 'innerdoorspeed', 'outterdoorspeed', 'waittime'].map(n => L.get('elevator_' + n)) };
  };
  const now = ride(false), go = now.moves.find(m => m[0] === now.cabin); clean(now.w);
  check('its numbers are numbers', now.numbers.join() === '0.2,0.2,96,14,16,6', JSON.stringify(now.numbers));
  check('the cabin gets a place and three good times: 960 units in 10 seconds, 2 to get going, 2 to stop', now.moves.length === 4 && go && go.length === 5 && go[1].v.join() === '0,0,960' && go.slice(2).map(n => Math.round(n * 1000) / 1000).join() === '10,2,2', JSON.stringify(go && go.slice(1)));
  const old = ride(true); check('(as the game has it, it does not move: script errors)', old.w.errors.some(l => /_elevator/.test(l)) && !old.moves.some(m => m.slice(1).every(a => a !== undefined)), `${old.w.errors.length} errors, ${JSON.stringify(old.moves.map(m => m.slice(1)))}`);
});

scene("Dust to Dust: the mission's own clock for Makarov", () => {
  const clock = hidden => {
    const w = playedGame({ script: 'sp_dubai', template: null, start: 'top_floor', mission: () => {} }), E = w.engine; if (hidden) hide(w); w.fails = 0;
    for (const n of ['top_floor_countdown_start', 'chopper_restaurant_strafe_run']) w.start('common_scripts/utility', 'flag_init', w.level, [n]);
    E.setdvar(null, 'makarov_escaping_time_left', '3.5'); w.start('maps/dubai_code', 'top_floor_countdown', w.level); w.start('common_scripts/utility', 'flag_set', w.level, ['top_floor_countdown_start']); return w.level.f.get('stopwatch');
  };
  check('3 and a half minutes', clock(false) === 210, clock(false)); check('(as the game has it: none, he escapes at once)', clock(true) === 0, clock(true));
});

scene('Hunter Killer: whoever gets into the boat is told how to drive it', () => {
  const w = playedGame({ script: 'sp_ny_harbor', template: null, start: 'default', mission: () => {} }), E = w.engine, L = w.level.f, told = [], show = E.settext, boat = new Obj('script_vehicle');
  for (const n of ['trigger_hint_string', 'trigger_hint_func']) L.set(n, new Arr()); for (const n of ['zodiac_drive', 'zodiac_attack', 'zodiac_reverse']) w.start('maps/_utility', 'add_hint_string', w.level, [n, n, undefined]);
  for (const [k, v] of [['origin', V(0, 0, 0)], ['angles', V(0, 0, 0)], ['veh_speed', 0], ['model', 'boat']]) boat.f.set(k, v); E.settext = (o, t) => { told.push(t); return show && show(o, t); };
  E.setdvar(null, 'scr_zodiac_test', 1); // as escape_on_zodiacs in maps/ny_harbor does, always. (The boat has no animations here: script errors, they come after it)
  w.start('vehicle_scripts/_zodiac_drive', '_id_68b9', boat, [1, 1]); w.tick(0.5); w.notify(boat, 'vehicle_mount', [w.p1]); w.settle(); w.tick(3.5); check('after 3 seconds', told.join() === 'zodiac_drive', told.join());
});

scene('What stays empty on purpose, defaults, first values', () => {
  const E = playedGame({ mission: () => {} }).engine;
  E.setdvarifuninitialized(null, 'breach_requires_friendlies_in_position', '1'); E.setdvarifuninitialized(null, 'pip_enabled', 1); E.setdvar(null, 'aa_deaths', 1);
  check('a breach brings the squad to the door, no small picture in the gunship', E.getdvar(null, 'breach_requires_friendlies_in_position') === '' && E.getdvarint(null, 'pip_enabled', 0) === 0 && E.getdvar(null, 'aa_deaths') === '');
  E.setdvarifuninitialized(null, 'hostage_missionfail', '0'); check('a first value counts', E.getdvar(null, 'Hostage_MissionFail') === '0'); E.setdvar(null, 'hostage_missionfail', '1'); E.setdvarifuninitialized(null, 'hostage_missionfail', '0'); check('and only the first', E.getdvarint(null, 'hostage_missionfail') === 1);
  check('one that nobody wrote gives the default of the call, or nothing', E.getdvarint(null, 'never', 3) === 3 && E.getdvar(null, 'never') === '' && E.getdvarfloat(null, 'never') === 0);
});
done();
