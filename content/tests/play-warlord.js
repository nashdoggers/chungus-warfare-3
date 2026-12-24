'use strict';
// Back on the Grid (warlord) with player two ahead or behind: the places where the mission counts on one man. The mission's own functions
// run here (maps/warlord_code), with its zones and doors where they are in the map. Everything is flat.
const T = require('../standin.js'), { parse, Obj, Arr, V, trees, check, scene, clean, done } = T;
T.zones.push('warlord.ff', 'sp_warlord.ff');
trees.set('maps/_audio', parse('aud_send_msg( message, more )\n{\n}\n')); // no sound here
trees.set('maps/warlord_stealth', parse('stealth_warlord()\n{\n    self waittill( "never" );\n}\n'));

const FLAGS = ['river_house_burn_execution_setup', 'flag_player_first_beat', 'start_inf_door_open', 'advance_player_at_combat', 'warlord_advance', 'player_technical_drivein', 'inf_factory_breach_done', 'advance_done', 'advance_combat_complete', 'mortar_in_use', 'player_boarding_technical', 'technical_combat_complete'];
// [from x, y, to x, y] of the map: the zones that raise a flag for either player
const ZONES = { flag_player_first_beat: [726, 786, 1364, 1416], advance_player_at_combat: [7035, 2667, 7485, 3052], player_technical_drivein: [6569, 5209, 7060, 5727] };
const YARD = [6341, 4980, 6574, 5198]; // trig_at_technical_combat, asks who it is
const IN_HOUSE = V(1000, 40, 0), PAST_HOUSE = V(1040, 1000, 0), BEFORE_TOWER = V(3700, 2900, 0), AT_FACTORY = V(7200, 2850, 0);

function level() {
  const w = T.playedGame({ script: 'sp_warlord', template: 'warlord', start: 'x', mission: w => {
    const E = w.engine, L = w.level.f; w.doors = [];
    E.rotateto = (s, to, seconds) => { s.turns = { to, at: w.time + seconds * 1000 }; };
    E.connectpaths = s => { s.way = 'open'; }; E.disconnectpaths = s => { s.way = 'shut'; };
    E.getentarray = (_, v, k) => T.list(k === 'classname' && v === 'player' ? [w.p1, w.p2] : k === 'classname' && v === 'script_model' ? w.spawned.filter(o => o.kind === v && !o.gone) : []);
    for (const [name, at] of [['river_house_door', V(973, 116, -55)], ['sniper_door', V(4015, 2950, -44)]]) {
      const o = new Obj('script_brushmodel'); o.f.set('origin', at); o.f.set('angles', V(0, 0, 0)); o.way = 'shut'; w.ents[name] = o; w.doors.push(o);
    }
    w.ents.trig_at_technical_combat = new Obj('trigger'); L.set('hint_binding_map', new Arr());
    for (const n of ['price', 'soap']) { const o = new Obj('actor'); o.f.set('at_technical_area', 1); L.set(n, o); }
    for (const n of FLAGS) w.start('common_scripts/utility', 'flag_init', w.level, [n]);
    w.thread(w.fn('maps/_cw3_warlord', 'main'), w.level, []);
  } });
  const inside = (p, [x0, y0, x1, y1]) => { const [x, y] = w.org(p).v; return x > x0 && x < x1 && y > y0 && y < y1; };
  w.raise = n => { if (!w.flag(n)) w.start('common_scripts/utility', 'flag_set', w.level, [n]); };
  const move = w.move; w.move = () => {
    move();
    for (const o of w.doors) if (o.turns && w.time >= o.turns.at) { o.f.set('angles', o.turns.to); o.turns = null; w.notify(o, 'rotatedone', []); }
    for (const p of [w.p1, w.p2]) { for (const n in ZONES) if (inside(p, ZONES[n])) w.raise(n); if (inside(p, YARD)) w.notify(w.ents.trig_at_technical_combat, 'trigger', [p]); }
  };
  w.put = (a, b) => { w.p1.f.set('origin', a); w.tick(0.2); w.p2.f.set('origin', b); w.tick(0.2); };
  w.code = (name, self = w.level, ...a) => w.thread(w.fn('maps/warlord_code', name), self, a);
  w.angle = o => o.f.get('angles').v[1]; w.says = t => w.log.some(l => l.includes(t));
  w.tick(1.2); w.move2(); return w;
}

// ---- the doors ------------------------------------------------------------------------------------------
const DOORS = [
  { name: 'river_house_door', behind: IN_HOUSE, ahead: PAST_HOUSE, open: 170, flag: 'river_house_burn_execution_setup', opens: 'delayed_door_open_slow_wide', shuts: 'close_river_door' },
  { name: 'sniper_door', behind: BEFORE_TOWER, ahead: AT_FACTORY, open: 110, flag: 'start_inf_door_open', opens: 'delayed_door_open_slow', shuts: 'wait_to_close_sniper_door' },
];
for (const D of DOORS) {
  // what the mission does when Price opens it
  const opened = w => { const door = w.ents[D.name]; w.raise(D.flag); w.thread(w.fn('maps/warlord_utility', D.opens), door, [0.75]); w.code(D.shuts, door); w.tick(6); return door; };

  scene(D.name + ': player two is ahead', () => {
    const w = level(); w.put(D.behind, V(D.behind.v[0] + 48, D.behind.v[1], 0)); const door = opened(w); check('Price has opened it', w.angle(door) === D.open, w.angle(door));
    w.p2.f.set('origin', D.ahead); w.tick(1.5); check('player one, still behind it, is not locked in', w.angle(door) === D.open && door.way === 'open', w.angle(door) + ' ' + door.way);
    w.p1.f.set('origin', D.ahead); w.tick(5); check('it stays open', w.angle(door) === D.open, w.angle(door)); clean(w);
  });
  scene(D.name + ': player one is ahead', () => {
    const w = level(); w.put(D.behind, V(D.behind.v[0] + 48, D.behind.v[1], 0)); const door = opened(w);
    for (let x = 1; x <= 20; x++) { w.p1.f.set('origin', V(...D.behind.v.map((v, i) => v + (D.ahead.v[i] - v) * x / 20))); w.tick(0.05); } // in steps: a jump would fetch player two
    w.tick(1.5); check('player two is not locked in', w.angle(door) === D.open && door.way === 'open', w.angle(door) + ' ' + door.way); clean(w);
  });
  scene(D.name + ': both are through', () => {
    const w = level(); w.put(D.behind, V(D.behind.v[0] + 48, D.behind.v[1], 0)); const door = opened(w); const [x, y] = D.ahead.v; w.put(V(x, y - 300, 0), V(x + 60, y - 300, 0)); w.p1.f.set('origin', D.ahead); w.tick(2);
    check('it shuts as the mission wants it', w.angle(door) === 0 && !w.says('opens again'), w.angle(door)); clean(w);
  });
}
scene('river_house_door: player one is ahead while it is still opening, player two at the wall beside it', () => {
  const w = level(), D = DOORS[0], [x, y] = D.behind.v, door = w.ents[D.name]; w.put(D.behind, V(948, -24, 0)); w.raise(D.flag); w.thread(w.fn('maps/warlord_utility', D.opens), door, [0.75]); w.code(D.shuts, door); w.tick(1.5);
  for (let i = 1; i <= 20; i++) { w.p1.f.set('origin', V(x + (D.ahead.v[0] - x) * i / 20, y + (D.ahead.v[1] - y) * i / 20, 0)); w.tick(0.05); } w.tick(4); check('it ends open all the same', w.angle(door) === D.open && door.way === 'open', w.angle(door) + ' ' + door.way); clean(w);
});
scene('A later start point: the doors were never opened', () => {
  const w = level(); w.put(PAST_HOUSE, IN_HOUSE); w.raise('advance_player_at_combat'); w.tick(3); check('they stay as they are', w.doors.every(o => w.angle(o) === 0 && o.way === 'shut') && !w.says('opens again')); clean(w);
});

// ---- the truck -------------------------------------------------------------------------------------------
const SHANTY = V(6300, 4900, 0), FIRST = V(6500, 5100, 0), SECOND = V(6700, 5400, 0);
scene('The truck: player two is first', () => {
  const w = level(); w.put(SHANTY, V(6348, 4900, 0)); w.raise('inf_factory_breach_done'); w.raise('warlord_advance'); w.code('monitor_advance_skip'); w.tick(0.5);
  w.p2.f.set('origin', FIRST); w.tick(0.3); check('the first zone does not count for him', w.flag('advance_done') === 0); w.p2.f.set('origin', SECOND); w.tick(0.5);
  w.p1.f.set('origin', FIRST); w.tick(0.5); w.p1.f.set('origin', V(6660, 5400, 0)); w.tick(1); check('the truck comes', w.flag('advance_done') === 1); clean(w);
});
scene('The truck: player one is first', () => {
  const w = level(); w.put(SHANTY, V(6348, 4900, 0)); w.raise('inf_factory_breach_done'); w.raise('warlord_advance'); w.code('monitor_advance_skip'); w.tick(0.5);
  w.p1.f.set('origin', FIRST); w.tick(0.2); check('as the mission has it', w.flag('advance_done') === 1); w.p1.f.set('origin', SECOND); w.tick(1); check('nothing of ours', !w.says('was first at the truck')); clean(w);
});
scene('The truck: the squad is still in the factory', () => {
  const w = level(); w.put(SHANTY, V(6348, 4900, 0)); w.raise('warlord_advance'); w.code('monitor_advance_skip'); w.tick(0.5); w.p2.f.set('origin', SECOND); w.tick(2); check('it does not come yet', w.flag('advance_done') === 0);
  w.raise('inf_factory_breach_done'); w.tick(0.5); check('then it does', w.flag('advance_done') === 1); clean(w);
});

// ---- the mortar ------------------------------------------------------------------------------------------
const mortar = w => { const m = w.engine.spawn(null, 'script_model', V(500, 0, 0)); m.f.set('animname', 'player_rig'); w.raise('mortar_in_use'); w.p1.link = m; w.p1.f.set('origin', V(500, 0, 0)); };
scene('Player one is held at the mortar, player two goes down', () => {
  const w = level(); mortar(w); w.tick(2); w.hurt(w.p2); w.tick(1); check('he is down', w.down(w.p2)); w.tick(2.5); check('not up at once', w.down(w.p2));
  w.tick(3); check('then he gets up by himself', !w.down(w.p2) && !w.p2.dead); w.tick(1.5); w.hurt(w.p2); w.tick(1); check('and can go down again', w.down(w.p2)); w.tick(6); check('and up again', !w.down(w.p2));
  check('player one still sits there', !!w.p1.link && !w.p2.link); clean(w);
});
scene('He lay on the ground already when player one took the mortar', () => {
  const w = level(); w.tick(2); w.hurt(w.p2); w.tick(2); check('he is down', w.down(w.p2)); mortar(w); w.tick(7); check('he gets up', !w.down(w.p2) && !w.p2.dead && !w.p2.link); clean(w);
});
scene('Player one is free: he has to revive player two himself', () => {
  const w = level(); w.tick(2); w.hurt(w.p2); w.tick(20); check('nobody helps him up', w.down(w.p2)); clean(w);
});
done();
