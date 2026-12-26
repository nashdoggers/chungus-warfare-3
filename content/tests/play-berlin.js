'use strict';
// Scorched Earth (berlin): the tanks that shoot player one, the launchers for the one on the bridge, and a fall from the roof, with two players and revive. The mission's own rules run
// here (maps/berlin_code), with its zones where they are in the map. Everything is flat.
// STAND-IN for one thing nobody has seen in the game: whether the shield that revive needs catches "kill". Played both ways.
const T = require('../standin.js'), { parse, Obj, Arr, V, list, trees, check, scene, clean, done } = T;
T.zones.push('berlin.ff', 'sp_berlin.ff');
trees.set('maps/_audio', parse('aud_send_msg( message, more )\n{\n}\nset_deathsdoor()\n{\n}\nrestore_after_deathsdoor()\n{\n}\n')); // no sound here
const FLAGS = ['start_intro_fade_2_white', 'intro_start_on_path', 'player_unloaded_from_intro_flight', 'a10_interface_enabled', 'ambush_after_building_collapse_start', 'tank_killed_player', 'player_rappels', 'kill_player_sniper', 'player_interacting_with_wounded_lonestar', 'reverse_breach_start', 'reverse_breach_complete', 'game_saving',
  'player_sees_bridge_battle', 'stop_rpg_glow', 'bridge_rpg_picked_up', 'bridge_one_tank_destroyed', 'rus_all_tanks_dead'];
// [from x, y, z, to x, y, z] of the map
const ZONES = {
  tank1_fire_at_player_volume: [968, -368, -96, 2384, -8, 80], trig_bridge_kill_player: [1040, -312, -96, 1984, -64, 80],
  last_stand_kill_player: [29712, 8676, 8, 30304, 9262, 184], last_stand_kill_player_trig: [29824, 8856, 8, 30144, 9112, 176],
  street: [1088, 5760, -64, 1344, 6528, 352], // one of the 20 around the building
};
// the slanted sides of two of them, from the middle of the zone: [direction x, y, middle, half]
const SIDES = {
  last_stand_kill_player: [30008, 8969, [0.4961, 0.8682, -4.8, 213.3], [-0.8779, 0.4789, -2.4, 223.5], [0.8533, -0.5214, -7.9, 223.4]],
  last_stand_kill_player_trig: [29984, 8984, [0.4789, 0.8779, -1.9, 64.5], [-0.8944, 0.4472, 0, 150.3], [0.8682, -0.4961, -3.5, 150.3]],
};
const OUTER = V(2200, -200, 0), INNER = V(1500, -200, 0), SAFE = V(1500, 300, 0), LAST_OUTER = V(29760, 8900, 10), LAST_INNER = V(29980, 8980, 10), LAST_SAFE = V(29980, 8400, 10), ROOF = V(1200, 5000, 0), STREET = V(1200, 6000, 0);

function level({ shield = true, start = 'clear_bridge' } = {}) {
  const w = T.playedGame({ script: 'sp_berlin', template: 'berlin', start, mission: w => {
    const E = w.engine, kill = E.kill; w.shots = 0;
    E.kill = s => { if (s === w.p1) w.shots++; if (shield && s.shield && !s.dead) w.hurt(s); else kill(s); };
    for (const n in ZONES) { const o = new Obj('trigger'); o.f.set('origin', V(0, 0, 0)); o.box = ZONES[n]; o.sides = SIDES[n]; if (o.sides) { o.f.set('origin', V(o.sides[0], o.sides[1], 92)); o.at = [o.sides[0], o.sides[1], 92]; } w.ents[n] = o; }
    E.istouching = (s, o) => +w.touches(s, o); E.fireweapon = () => { w.fired = (w.fired || 0) + 1; }; E.setturrettargetent = () => undefined;
    for (const n of FLAGS) w.start('common_scripts/utility', 'flag_init', w.level, [n]);
    w.thread(w.fn('maps/_cw3_berlin', 'main'), w.level, []);
  } });
  w.touches = (p, o) => { const a = w.org(p).v, z = w.org(o).v.map((x, i) => x - (o.at || [0, 0, 0])[i]), b = o.box; return !!b && [0, 1, 2].every(i => a[i] + [16, 16, 72][i] >= b[i] + z[i] && a[i] - [16, 16, 0][i] <= b[i + 3] + z[i])
    && (o.sides || []).slice(2).every(([x, y, m, h]) => Math.abs((a[0] - o.at[0]) * x + (a[1] - o.at[1]) * y - m) <= h + 16 * (Math.abs(x) + Math.abs(y))); };
  w.raise = n => { if (!w.flag(n)) w.start('common_scripts/utility', 'flag_set', w.level, [n]); };
  const move = w.move; w.move = () => { move(); for (const p of [w.p1, w.p2]) for (const n in ZONES) if (w.touches(p, w.ents[n])) { if (n === 'street') w.raise('kill_player_sniper'); else w.notify(w.ents[n], 'trigger', [p]); } };
  w.put = (a, b) => { w.p1.f.set('origin', a); w.tick(0.1); w.p2.f.set('origin', b); w.tick(0.1); };
  w.code = (name, ...a) => w.thread(w.fn('maps/berlin_code', name), w.level, a);
  w.up = p => { w.start('maps/_laststand', 'player_laststand_revive_self', p); w.settle(); };
  w.tank = () => { const o = new Obj('script_vehicle'); o.f.set('health', 1000); o.f.set('origin', V(0, -2000, 0)); return o; };
  w.failed = () => w.level.f.get('missionfailed') === 1; w.over = () => !!w.level.f.get('cw3').f.get('over');
  w.bridge = () => w.code('bridge_kill_player', w.tank()); // bridge_tank_battle, berlin_code 2782
  w.last = () => { const t = w.tank(); w.level.f.set('last_stand_tanks', list([t])); w.code('last_stand_player_fail', t); }; // setup_defend_sequence, 4997
  w.tree('maps/berlin_code').set('last_stand_tank_join_sequenced_fire', { ...w.fn('maps/berlin_code', 'last_stand_tank_join_sequenced_fire'), body: [] }); // the tank shoots at the house again
  w.tick(1); w.move2(); w.put(SAFE, V(1560, 300, 0)); w.tick(1); return w;
}

// ---- the tank on the bridge --------------------------------------------------------------------------------
scene('The bridge: player two is close to the tank, player one far behind him', () => {
  const w = level(); w.bridge(); w.put(OUTER, INNER); w.tick(4); check('player one is not shot for it', !w.shots && !w.down(w.p1) && !w.p1.dead, w.shots); clean(w);
});
scene('The bridge: player one is close to the tank', () => {
  const w = level(); w.bridge(); w.put(INNER, SAFE); w.tick(0.5); check('he is shot, as alone', w.shots > 0 && w.down(w.p1)); w.tick(3); check('once, not again and again while he lies there', w.shots === 1, w.shots);
  w.p2.f.set('origin', V(1540, -200, 0)); w.tick(2); check('nor when player two comes to help', w.shots === 1 && !w.down(w.p2), w.shots); w.up(w.p1); w.tick(3); check('he has time to leave', w.shots === 1 && !w.down(w.p1), w.shots);
  w.put(SAFE, V(1560, 300, 0)); w.tick(6); check('(both away)', !w.over()); w.put(INNER, SAFE); w.tick(0.5); check('the next time he is shot again', w.shots === 2 && w.down(w.p1), w.shots); clean(w);
});
scene('The bridge: he stays there after he was revived', () => {
  const w = level(); w.bridge(); w.put(INNER, V(1540, -200, 0)); w.tick(1); w.up(w.p1); w.tick(6); check('he is shot again', w.shots === 2 && w.down(w.p1), w.shots); clean(w);
});
scene('The bridge: the shield does not catch it', () => {
  const w = level({ shield: false }); w.bridge(); w.put(INNER, SAFE); w.tick(1); check('he is dead and both start again', w.p1.dead === 1 && w.over());
});

// ---- the launchers on the bridge ---------------------------------------------------------------------------
// The mission's own destroy_tanks_objective. Five launchers lie there, one of them is marked.
function launchers() {
  const w = level(), E = w.engine, L = w.level.f, marked = new Obj('weapon_rpg_player'); for (const [k, v] of [['origin', V(2923.9, 238.3, -6)], ['model', 'weapon_rpg7'], ['classname', 'weapon_rpg_player']]) marked.f.set(k, v);
  w.ents.bridge_rpg = marked; E.getweaponslistprimaries = s => list([...s.weapons.keys()].filter(x => /m4|xm25|usp|rpg/.test(x))); E.getammocount = (s, x) => s.weapons.get(x) ?? 0; E.getcurrentprimaryweapon = s => s.held; E.getweaponhidetags = () => list([]);
  w.marked = marked; w.target = w.tank(); L.set('objective_count', 1); L.set('tanks_killed', 0);
  w.battle = () => { L.set('rus_tanks', list([w.target])); w.code('destroy_tanks_objective', list([w.target])); w.raise('player_sees_bridge_battle'); w.tick(2); }; // bridge_tank_battle, berlin_clear_bridge
  w.takes = (p, shots = 2) => { E.giveweapon(p, 'rpg_player'); p.weapons.set('rpg_player', shots); E.switchtoweapon(p, 'rpg_player'); w.tick(0.2); };
  w.destroyed = () => { w.target.dead = 1; w.target.f.set('health', 0); w.notify(w.target, 'death', []); w.settle(); };
  w.goes_on = () => w.flag('rus_all_tanks_dead') === 1 && w.flag('bridge_one_tank_destroyed') === 1; return w;
}
scene('The launchers: player two takes one that is not marked', () => {
  const w = launchers(); w.battle(); check('(the mission waits for a launcher)', !w.flag('bridge_rpg_picked_up')); w.takes(w.p2); check('it counts, the mission looks at the tank', w.flag('bridge_rpg_picked_up') === 1 && !w.goes_on());
  w.tick(3); w.destroyed(); w.tick(1); check('he destroys the tank and the mission goes on', w.goes_on()); check('it was counted once', w.level.f.get('tanks_killed') === 1); clean(w);
});
scene('The launchers: the tank is destroyed while nobody holds one', () => {
  const w = launchers(); w.battle(); w.destroyed(); w.tick(1); check('the mission goes on', w.goes_on()); check('it was counted once', w.level.f.get('tanks_killed') === 1); clean(w);
});
scene('The launchers: the tank is gone before anybody sees the battle', () => {
  const w = launchers(); w.target.gone = 1; w.battle(); check('the mission goes on', w.goes_on()); clean(w);
});
scene('The launchers: nobody has one, or an empty one', () => {
  const w = launchers(); w.raise('player_sees_bridge_battle'); w.tick(3); check('no battle yet: nothing happens', !w.flag('stop_rpg_glow') && !w.flag('bridge_one_tank_destroyed'));
  w.battle(); w.tick(10); check('the marked one goes on glowing', !w.flag('stop_rpg_glow') && !w.flag('bridge_rpg_picked_up')); w.takes(w.p2, 0); w.tick(3); check('also when player two has an empty one', !w.flag('stop_rpg_glow')); check('and the tank is not counted', !w.flag('bridge_one_tank_destroyed') && !w.flag('rus_all_tanks_dead')); clean(w);
});
scene('The launchers: player one has one, or somebody takes the marked one', () => {
  for (const how of [w => w.takes(w.p1), w => { w.marked.gone = 1; w.tick(0.2); }]) { const w = launchers(); w.battle(); how(w); check('the mission looks at the tank, as before', w.flag('bridge_rpg_picked_up') === 1); w.tick(2); w.destroyed(); w.tick(1); check('and goes on when it is destroyed', w.goes_on() && w.level.f.get('tanks_killed') === 1); clean(w); }
});

// ---- the last stand ----------------------------------------------------------------------------------------
scene('The last stand: player one was shot on the bridge and revived', () => {
  const w = level(); w.bridge(); w.put(INNER, SAFE); w.tick(1); w.up(w.p1); w.put(SAFE, V(1560, 300, 0)); w.notify(w.level, 'rus_all_tanks_dead', []); w.tick(6);
  w.put(LAST_SAFE, V(30040, 8400, 10)); w.last(); w.tick(1); w.put(LAST_OUTER, LAST_SAFE); w.tick(2); check('the mission does not fail at the edge of the zone', !w.failed()); w.put(LAST_SAFE, V(30040, 8400, 10)); w.tick(1); clean(w);
});
scene('The last stand: player two is in the zone', () => {
  const w = level(); w.last(); w.put(LAST_OUTER, LAST_INNER); w.tick(4); check('no fail while player one is only at its edge', !w.failed()); w.p1.f.set('origin', LAST_INNER); w.tick(0.5); check('player one in it: the mission fails, as alone', w.failed());
});

scene('The last stand: player one is beside the slanted zone, inside the box around it', () => {
  const w = level(), corner = V(30084, 9084, 10); w.last(); w.put(corner, LAST_INNER); check('(only the outer zone has him)', w.touches(w.p1, w.ents.last_stand_kill_player) && !w.touches(w.p1, w.ents.last_stand_kill_player_trig)); w.tick(4); check('no fail because of player two', !w.failed()); clean(w);
});

// ---- the roof ----------------------------------------------------------------------------------------------
const roof = o => { const w = level({ start: 'sniper', ...o }); w.put(ROOF, V(1260, 5000, 0)); w.code('kill_player_triggers', 'kill_player_sniper', 'player_rappels'); w.tick(1); return w; }; // berlin 308, 321, 632
scene('The roof: player one falls into the street', () => { const w = roof(); w.p1.f.set('origin', STREET); w.tick(0.5); check('(he lies there, player two is on the roof)', w.down(w.p1)); w.tick(2); check('both start again', w.over()); });
scene('The roof: player two falls', () => { const w = roof(); w.p2.f.set('origin', STREET); w.tick(2.5); check('both start again', w.over()); });
scene('The roof: player two falls and the landing hurts him in the same moment', () => { // revive lets only one of them go down then
  const w = roof(); w.p2.f.set('origin', STREET); w.hurt(w.p2); w.tick(0.5); check('(he lies there, player one stands on the roof)', w.down(w.p2) && !w.down(w.p1) && !w.p1.dead); w.tick(2); check('both start again', w.over());
});
scene('The roof: the shield does not catch it', () => { const w = roof({ shield: false }); w.p1.f.set('origin', STREET); w.tick(2.5); check('both start again', w.p1.dead === 1 && w.over()); });
scene('Started behind the rope', () => { const w = level(); w.put(STREET, V(1260, 6000, 0)); w.tick(4); check('the street is no fall', w.flag('kill_player_sniper') === 1 && !w.over()); clean(w); });
done();
