'use strict';
// Mind the Gap (london), played by two who are not in the same place: one upstairs and one in the docks, one at the truck and one still in the
// station, somebody shot down on the ride. The mission's and the game's own functions run here (maps/_load, maps/_laststand, maps/westminster_tunnels).
const T = require('../standin.js'), { parse, Obj, Arr, V, d, list, text, trees, check, scene, clean, done, stage } = T;
T.zones.push('london.ff');
trees.set('maps/_audio', parse('aud_send_msg( message, more )\n{\n}\n')); // no sound here

const FLAGS = ['uav_dialog_done', 'docks_assault', 'docks_truck_door_opened', 'player_mounts_car', 'player_mount_car_complete', 'riding_train_already', 'ride_without_wait', 'train_goes', 'train_crashing', 'train_crash_explode'];
const inside = (p, [x0, y0, z0, x1, y1, z1]) => { const [x, y, z] = p.f.get('origin').v; return +(x > x0 && x < x1 && y > y0 && y < y1 && z > z0 && z < z1); };
// places of the map: at the windows (734), the roof under them (a slope), the docks (456), the station (105)
const WINDOWS = V(79100, -3340, 734), DOCKS = V(78000, -3340, 456), TRUCK = V(72133, -353, 128), TAIL = V(72240, -390, 105), STATION = V(73000, -1400, 105);
const SLIDE = [78712, -3584, 609, 78928, -3096, 736];
const ground = p => { const [x] = p.v; return x < 76000 ? 105 : x > 78940 ? 734 : x > 78712 ? 630 + (x - 78712) * 60 / 228 : 456; };

function level(start, { at = V(0, 0, 0), act } = {}) {
  const w = T.playedGame({ script: 'london', template: 'london', start, prepare: w => { stage(w); }, mission: w => {
    const E = w.engine, L = w.level.f; w.vehicles = []; w.floor = ground; L.set('default_start_override', 'start_of_level'); w.anim.f.set('notetracks', new Arr()); // as animscripts\init does
    Object.assign(E, {
      vehicle_getarray: () => list(w.vehicles.filter(v => !v.gone)), vehicle_getspeed: s => s.speed || 0,
      istouching: (s, o) => (o.zone ? inside(s, o.zone) : o.speed !== undefined ? +(d(w.org(s), o.f.get('origin')) < 150) : 0),
      visionsetnakedforplayer(p, name) { p.tint = name; }, playersetexpfog(p) { p.fog = p.tint; }, playersetgroundreferenceent() { }, getfractionmaxammo: (s, x) => (s.weapons.get(x) || 0) / 300,
      // the game's: an invisible thing that slides down the slope with whoever is tied to it
      moveslide(s, _, __, speed) { s.f.set('slidevelocity', speed); s.slides = 1; }, vectortoangles: () => V(0, 0, 0), combineangles: () => V(0, 0, 0), hidepart() { }, notsolid() { }, issp: () => 1, dontinterpolate() { }, getweaponslist: s => E.getweaponslistprimaries(s),
      playerlinkto(s, o) { s.link = o; },
    });
    for (const n of FLAGS) w.start('common_scripts/utility', 'flag_init', w.level, [n]);
    const all = E.getentarray; E.getentarray = (s, v, k) => (v === undefined ? new Arr() : all(s, v, k)); // no weapon lies about
    if (act) act(w, E, L);
    w.p1.f.set('origin', at); w.thread(w.fn('maps/_cw3_london', 'main'), w.level, []);
  } });
  const move = w.move; w.move = () => { for (const s of w.spawned) if (s.slides && !s.gone) { const [x, y] = s.f.get('origin').v, [a, b] = s.f.get('slidevelocity').v, to = V(x + a / 20, y + b / 20, 0); s.f.set('origin', V(to.v[0], to.v[1], ground(to))); } move(); };
  w.raise = n => w.start('common_scripts/utility', 'flag_set', w.level, [n]); w.says = t => w.log.some(l => l.includes(t)); w.over = () => w.says('over:') || w.facts.some(f => /dead|missionfailed/.test(f));
  w.walk = (p, to, steps = 20) => { const from = w.org(p).v; for (let i = 1; i <= steps; i++) { p.f.set('origin', V(...from.map((x, k) => x + (to.v[k] - x) * i / steps))); w.tick(0.05); } }; // in steps: a jump of player one fetches player two
  w.put = (a, b) => { w.p1.f.set('origin', a); w.tick(0.2); w.p2.f.set('origin', b); w.tick(0.2); };
  w.tick(1.2); w.move2(); w.tick(1.2); return w; // in the first two seconds the game lets nobody go down
}

// The trucks as maps/westminster_tunnels::player_ride makes them. gone: the invisible ones drive off
function trucks(w) {
  const make = (at, speed) => { const o = new Obj('script_vehicle'); o.f.set('origin', at); o.f.set('truckjunk', new Arr()); o.speed = speed; w.vehicles.push(o); return o; }, L = w.level.f;
  const truck = make(TRUCK, 0), spot = w.engine.spawn(null, 'script_model', TRUCK); spot.f.set('script_noteworthy', 'player_spot'); spot.f.set('model', 'truck'); truck.f.get('truckjunk').push(spot);
  L.set('player_truck', truck); L.set('player_truck_ghost', make(TRUCK, 0)); L.set('friend_truck', make(V(72557, -26, 128), 0)); L.set('friend_truck_ghost', make(V(72557, -26, 128), 0)); const use = w.ents.truck_load_use_trigger = new Obj('trigger'); use.f.set('origin', TAIL); w.thread(w.fn('maps/westminster_tunnels', 'truck_trigger_by_use'), use, []); return truck;
}
const mounts = (w, who) => { w.notify(w.ents.truck_load_use_trigger, 'trigger', [who]); w.settle(); }; // he presses use at it
const ride = (start, two = V(72230, -330, 105), waits) => { // waits: the train is still there
  const w = level(start, { at: TAIL, act: (w, E, L) => { w.act('player_mount_truck', 'truck_mount', { seconds: 2.5 }, 'viewhands_player_sas'); L.set('scr_animtree', L.get('scr_animtree') || new Arr()); L.set('level_callback', new Arr()); } });
  w.truck = trucks(w); w.put(TAIL, two); if (!waits) w.raise('train_goes'); w.thread(w.fn('maps/westminster_tunnels', 'player_uses_truck'), w.level, [w.truck, 'x']); w.settle(); return w;
};

// ---- the warehouse --------------------------------------------------------------------------------------
// maps/_load starts this for whoever comes onto the roof. toward: how he runs, in units per second
function jumps(w, p, toward) {
  const zone = new Obj('trigger'); zone.zone = SLIDE; zone.f.set('script_accel', 5); w.engine.getvelocity = () => V(...toward); p.f.set('origin', V(78900, -3150, ground(V(78900, 0, 0))));
  w.thread(w.fn('maps/_load', 'slidetriggerplayerthink'), p, [zone]); w.settle();
}
for (const [how, toward] of [['straight out', [-170, 0, 0]], ['along the wall', [-125, -260, 0]]]) scene('Player one slides down the roof, ' + how + '; player two fights in the docks', () => {
  const w = level('docks_assault', { at: WINDOWS }); w.raise('docks_assault'); w.put(WINDOWS, DOCKS); w.p2.angles = V(0, 200, 0); jumps(w, w.p1, toward); check('player one slides', w.p1.link && !!w.p1.link.slides);
  let away = 0, seconds = 0, tied = 0; for (let i = 0; i < 60 && w.p1.link; i++) { w.tick(0.05); seconds += 0.05; away = Math.max(away, d(w.org(w.p2), DOCKS)); tied += +!!w.p2.link; }
  check('long enough for a ride of maps/_cw3', seconds > 0.8, seconds.toFixed(2) + ' s'); w.p1.f.set('origin', V(78690, w.org(w.p1).v[1], 600)); w.tick(0.05); w.p1.f.set('origin', V(78650, w.org(w.p1).v[1], 456)); w.tick(2); away = Math.max(away, d(w.org(w.p2), DOCKS));
  check('player two is left where he is', !away && !tied && !w.says('joined a ride'), `${Math.round(away)} units, tied in ${tied} steps`); check('and looks where he looked', w.p2.angles.v[1] === 200 && w.p2.armed === 1); clean(w);
});
scene('Both jump out together', () => {
  const w = level('docks_assault', { at: WINDOWS }); w.raise('docks_assault'); w.put(WINDOWS, V(79100, -3280, 734)); jumps(w, w.p1, [-170, 0, 0]); w.tick(0.2); jumps(w, w.p2, [-170, 0, 0]); const own = w.p2.link; check('player two has his own slide', own && !!own.slides);
  let other = 0; for (let i = 0; i < 60 && w.p2.link; i++) { w.tick(0.05); if (w.p2.link && w.p2.link !== own) other++; } check('and keeps it to its end', !other && !w.p2.link && own.gone && !w.p2.f.get('cw3_ride') && w.p2.armed === 1, other + ' steps tied to something else'); clean(w);
});
scene('Player two lies shot down in the docks while player one slides', () => {
  const w = level('docks_assault', { at: WINDOWS }); w.raise('docks_assault'); w.put(WINDOWS, DOCKS); w.hurt(w.p2); w.tick(1); check('he is down', w.down(w.p2)); jumps(w, w.p1, [-170, 0, 0]); w.tick(3); check('the slide does not help him up', w.down(w.p2) && !w.p1.link); clean(w);
});

for (const [who, other] of [['p1', 'p2'], ['p2', 'p1']]) scene(`${who === 'p1' ? 'Player one' : 'Player two'} is shot down at the windows, the other one is in the docks`, () => {
  const w = level('docks_assault', { at: WINDOWS }), a = w[who], b = w[other]; w.raise('docks_assault'); w.put(WINDOWS, V(79100, -3280, 734)); w.tick(0.5);
  w.walk(b, V(78800, -3300, ground(V(78800, 0, 0)))); w.walk(b, DOCKS); b.angles = V(0, 200, 0); w.hurt(a); w.tick(1.5); check('he lies up there', w.down(a) && w.org(a).v[0] > 79000);
  w.tick(3); check('the other one is neither moved nor turned', d(w.org(b), DOCKS) < 1 && b.angles.v[1] === 200, Math.round(d(w.org(b), DOCKS)) + ' units, looks to ' + b.angles.v[1]); const n = d(w.org(a), w.org(b)); check('then he lies beside the other one', w.org(a).v[2] === 456 && n < 130 && n > 30, Math.round(n) + ' units'); check('still down, and the mission goes on', w.down(a) && !w.over()); w.tick(5); check('nobody helps him up but the other one', w.down(a)); clean(w);
});
scene('Both are upstairs: nobody is moved', () => {
  const w = level('docks_assault', { at: WINDOWS }), at = V(79400, -3280, 734); w.raise('docks_assault'); w.put(WINDOWS, at); w.hurt(w.p2); w.tick(6); check('he stays where he lies', w.down(w.p2) && d(w.org(w.p2), at) < 1); clean(w);
});
scene('Player one is shot down on the roof while he slides, player two is still at the windows', () => {
  const w = level('docks_assault', { at: WINDOWS }); w.raise('docks_assault'); w.put(WINDOWS, V(79100, -3280, 734)); jumps(w, w.p1, [-170, 0, 0]); w.tick(0.3); w.hurt(w.p1); w.tick(2.5); w.p1.f.set('origin', V(78650, w.org(w.p1).v[1], 456)); w.tick(5);
  check('he lies in the docks, where the other one gets to by himself', w.down(w.p1) && !w.p1.link && w.org(w.p1).v[2] === 456 && d(w.org(w.p2), V(79100, -3280, 734)) < 1 && !w.over(), text(w.org(w.p1)) + ' ' + text(w.org(w.p2))); clean(w);
});
scene('The loading bay under the warehouse belongs to the docks', () => { // its wall stands at 79016, a player is 15 thick
  const w = level('docks_assault', { at: DOCKS }), at = V(79001, -4110, 464); w.raise('docks_assault'); w.floor = p => (p.v[0] > 78700 ? 464 : 456); w.put(DOCKS, at); w.hurt(w.p2); w.tick(6); check('he stays where he lies', w.down(w.p2) && d(w.org(w.p2), at) < 1, text(w.org(w.p2))); clean(w);
});
scene('Both are in the docks: nobody is moved', () => {
  const w = level('docks_assault', { at: DOCKS }), at = V(77500, -3340, 456); w.raise('docks_assault'); w.put(DOCKS, at); w.hurt(w.p2); w.tick(6); check('he stays where he lies', w.down(w.p2) && d(w.org(w.p2), at) < 1); clean(w);
});

// ---- the truck -------------------------------------------------------------------------------------------
scene('The ride: both are shot at all the way', () => {
  const w = ride('train_start'); w.tick(1); mounts(w, w.p2); w.tick(5); check('both are on the truck', !!w.p1.link && w.p2.f.get('cw3_ride') === 'ride' && w.flag('player_mount_car_complete') === 1, String(w.p2.f.get('cw3_ride')));
  w.truck.speed = 40; let hits = 0, downs = 0; for (let i = 0; i < 180 && !w.over(); i++) { for (const p of [w.p1, w.p2]) { if (w.hurt(p)) hits++; } w.tick(1); downs += +(w.down(w.p1) || w.down(w.p2)); }
  check('three minutes, and nobody goes down', !hits && !downs, `${hits} hits, down ${downs} times`); check('the mission goes on', !w.over(), w.log.at(-1)); check('player two has his gun', w.p2.armed === 1 && !w.p2.frozen); w.raise('train_crashing'); w.tick(1); check('nor in the crash', !w.hurt(w.p1) && !w.hurt(w.p2)); clean(w);
});
scene('Shot down beside the truck, and the other one climbs on', () => {
  const w = ride('train_start'); w.tick(1); w.hurt(w.p2); w.tick(1); check('he is down', w.down(w.p2)); mounts(w, w.p1); w.tick(5); w.truck.speed = 40; w.tick(2); check('both ride, nobody is left lying', !w.down(w.p2) && w.p2.f.get('cw3_ride') === 'ride' && !w.over()); clean(w);
});
scene('Player one lies shot down beside the truck, and player two climbs on', () => {
  const w = ride('train_start'); w.tick(1); w.hurt(w.p1); w.tick(1); check('he is down', w.down(w.p1)); mounts(w, w.p2); w.tick(5); w.truck.speed = 40; w.tick(3); check('both ride, nobody is left lying', !w.down(w.p1) && !!w.p1.link && w.p2.f.get('cw3_ride') === 'ride' && !w.over(), w.log.at(-1)); check('nobody can be hurt', !w.hurt(w.p1) && !w.hurt(w.p2)); clean(w);
});
for (const who of ['p1', 'p2']) scene(`The invisible trucks leave while ${who === 'p1' ? 'player one' : 'player two'} lies shot down beside the real one`, () => {
  const w = ride('train_start'); w.tick(1); w.hurt(w[who]); w.tick(1); w.level.f.get('player_truck_ghost').speed = 5; w.level.f.get('friend_truck_ghost').speed = 5; w.tick(3); check('that does not kill him', w.down(w[who]) && !w[who].dead && !w.over(), w.log.at(-1)); clean(w);
});
scene('A truck that everybody sees still runs him over', () => {
  const w = ride('train_start'); w.tick(1); w.hurt(w.p2); w.tick(1); w.truck.speed = 5; w.tick(1); check('as the game has it', w.over()); clean(w);
});

// ---- colours ----------------------------------------------------------------------------------------------
for (const [who, other] of [['p2', 'p1'], ['p1', 'p2']]) scene(`${who === 'p1' ? 'Player one' : 'Player two'} is still in the station when the other one climbs on`, () => {
  const w = ride('train_start'), zone = (p, name) => w.start('maps/_utility', 'vision_set_fog_changes', p, [name, 5]); w.put(who === 'p1' ? STATION : TAIL, who === 'p1' ? TAIL : STATION); zone(w[who], 'london_docks'); zone(w[other], 'westminster_tunnel');
  mounts(w, w[other]); w.tick(3); check('both see the tunnel in its colours', w.p1.tint === 'westminster_tunnel' && w.p2.tint === 'westminster_tunnel', w.p1.tint + ' ' + w.p2.tint); clean(w);
});
scene('Player two runs through the zone with the colours of the docks when player one climbs on', () => {
  const w = ride('train_start'), zone = (p, name) => w.start('maps/_utility', 'vision_set_fog_changes', p, [name, 5]), GATE = [72192, -832, 0, 73040, -688, 336]; // entity 2741 of the level file: gives them in every step
  w.put(TAIL, V(72600, -760, 105)); zone(w.p1, 'westminster_tunnel'); mounts(w, w.p1); w.tick(3, () => { for (const p of [w.p1, w.p2]) if (inside(p, GATE)) zone(p, 'london_docks'); });
  check('he sees the tunnel in its colours, too', w.p2.f.get('cw3_ride') && w.p1.tint === 'westminster_tunnel' && w.p2.tint === 'westminster_tunnel', w.p1.tint + ' ' + w.p2.tint); clean(w);
});
scene('A start point outside', () => {
  const w = ride('train_start_outside'); for (const p of [w.p1, w.p2]) w.start('maps/_utility', 'vision_set_fog_changes', p, ['westminster_tunnel_outside', 0]);
  w.raise('riding_train_already'); w.raise('player_mounts_car'); w.tick(2); check('both ride', !!w.p1.link && w.p2.f.get('cw3_ride') === 'ride', String(w.p2.f.get('cw3_ride'))); check('keeps its own colours', w.p1.tint === 'westminster_tunnel_outside' && w.p2.tint === 'westminster_tunnel_outside', w.p1.tint + ' ' + w.p2.tint); clean(w);
});
done();
