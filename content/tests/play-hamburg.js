'use strict';
// Goalpost (hamburg), played on foot with two: what the mission does for player one alone and player two needs as well. The mission's own
// functions run here (maps/hamburg_code, maps/hamburg_end_streets, maps/_autosave). Everything is flat, and every shell has a free way.
const T = require('../standin.js'), { parse, Obj, Arr, V, d, list, trees, check, scene, clean, done } = T;
T.zones.push('hamburg.ff');
trees.set('maps/_audio', parse('aud_send_msg( message, more )\n{\n}\n')); // no sound here
// Player one is let go for a moment, in the same steps as in player_on_minigun_gets_shot_down (maps/hamburg_landing_zone) and in tank_crash_exit (maps/hamburg_a_to_b).
// comes_in: how sjp_launch_javelins (maps/hamburg_end_streets) waits for player one before it starts what the rest of the mission needs.
trees.set('maps/let_go', parse(`
rockets( belly )
{
    wait 1.3;
    level.player_tank maps\\_utility::ent_flag_set( "stunned_tank" );
    level.player unlink();
    wait 0.05;
    wait 0.5;
    level.player playerlinktodelta( belly, "tag_player", 1, -5, 55, 30, 32, 0 );
}

landed( hands, wreck )
{
    wait 3;
    hands delete();
    wait 0.05;
    wait 0.05;
    level.player playerlinktoblend( wreck, "tag_player", 0.3 );
}

comes_in()
{
    while ( level.streets_player_outside == 1 )
        wait 1;

    level.mission_goes_on = 1;
}
`));

const CODE = 'maps/hamburg_code', STREETS = 'maps/hamburg_end_streets';
const GUN = 'm4m203_acog_payback', ROCKETS = 'smaw_nolock';
const FLAGS = ['over_hovercrafts', 'player_unloaded', 'ramp_crash', 'tank_crash_exit', 'launch_jav_barrage', 'rooftop_javs_dead', 'can_save', 'monitor_outside_for_saves', 'disabled_saves_outside'];
// [from x, y, to x, y]: the two lines between the street (left) and the shops, as thick as in the map (triggers 1494 and 1495) and as far apart (their
// middles 56 where they run aslant, 48 at the narrowest), and as much more as half a player is wide.
const IN_LINE = [996 - 21, -5000, 1004 + 21, 5000], OUT_LINE = [942 - 21, -5000, 947 + 21, 5000];
// wide: what of that is the half player. A thing without a body of its own touches only the line itself.
const inside = (p, [x0, y0, x1, y1]) => { const [x, y] = p.f.get('origin').v; return +(x > x0 && x < x1 && y > y0 && y < y1); };

// Of all that wake in one step the game takes the newest first: who began to wait last. It puts whoever waits for a time or a message at the head of one
// list and takes from the head (OBSERVED: 25DB70, 261E10 and 2579E0 in the exe, and 20 of 20 times in the logs of two runs). The stand-in takes the oldest.
function newestFirst(w) {
  const step = w.step, notify = w.notify, move = w.move, old = () => [...w.threads].sort((a, b) => (a.since || 0) - (b.since || 0)); let n = 0;
  w.step = (t, v) => { step.call(w, t, v); t.since = ++n; };
  w.notify = (o, name, params) => { const all = w.threads; w.threads = new Set(old()); try { notify.call(w, o, name, params); } finally { w.threads = all; } };
  w.move = () => { move(); for (const t of old()) if (t.wait && t.wait.until <= w.time) { t.wait = { queued: true }; w.queue.push([t, undefined, t.wait]); } };
  w.settle = () => { for (;;) { const q = w.queue.pop(); if (q) { if (q[0].wait === q[2]) w.step(q[0], q[3] ? q[1] : undefined); continue; } const e = w.atEnd.shift(); if (!e) return; if (e[0].wait === e[1]) w.step(e[0]); } };
}

function level(start, after) {
  const w = T.playedGame({ script: 'hamburg', template: 'hamburg', start, mission: w => {
    newestFirst(w); const E = w.engine, L = w.level.f; w.hits = []; w.marks = []; w.later = [];
    const zone = (name, at) => { const o = new Obj('trigger'); o.zone = at; o.wide = 21; w.ents[name] = o; };
    zone('streets_inside_border', IN_LINE); zone('streets_outside_border', OUT_LINE); zone('sjp_outsiders_retreat', [-9000, -9000, 9000, 9000]);
    Object.assign(E, {
      istouching: (s, o) => (!o.zone ? 0 : s === w.p1 || s === w.p2 ? inside(s, o.zone) : inside(s, [o.zone[0] + o.wide, o.zone[1], o.zone[2] - o.wide, o.zone[3]])), setcanradiusdamage(s, v) { s.blast = v; }, getfractionmaxammo: (s, x) => (s.weapons.get(x) || 0) / 300,
      getweaponslistprimaries: s => list([...s.weapons.keys()].filter(x => /m4|smaw|usp/.test(x))), weaponclipsize: (_, x) => (x === GUN ? 30 : 1), setweaponammoclip(s, x, n) { (s.clips ||= {})[x] = n; },
      fireweapon(s) { w.notify(s, 'weapon_fired', []); }, anglestoup: () => V(0, 0, 1), bullettrace: () => { const a = new Arr(); a.m.set('position', w.impact); return a; }, gettagangles: () => V(0, 0, 0),
      vectornormalize: (_, a) => { const n = Math.hypot(...a.v) || 1; return V(...a.v.map(c => c / n)); }, vectortoangles: (_, a) => V(0, Math.atan2(a.v[1], a.v[0]) / T.rad, 0), vectordot: (_, a, b) => a.v.reduce((r, c, i) => r + c * b.v[i], 0), distancesquared: (_, a, b) => d(a, b) ** 2,
      randomfloatrange: (_, a, b) => (a + b) / 2, randomintrange: (_, a) => a, setdvar(_, n, v) { w.dvars.set(n, String(v)); },
      playsound(s, name, end) { if (end) w.later.push([w.time + 1000, s, end]); },
      // the engine's: full in the middle, least at the rim
      radiusdamage(_, at, range, most, least) {
        w.marks.push(at);
        for (const p of [w.p1, w.p2]) { const n = d(at, w.org(p)); if (n < range && p.blast !== 0 && !p.safe && most - (most - least) * n / range >= 100) w.hits.push(p); }
      },
    });
    for (const n of FLAGS) w.start('common_scripts/utility', 'flag_init', w.level, [n]);
    L.set('protect_player_on_fire', w.fn(CODE, 'fireweapon_player_protect')); // main() of the mission's script does it
    const fx = new Arr(); for (const n of ['tank_blast_decal_asphalt', 'tank_blast_concrete']) fx.m.set(n, 1); L.set('_effect', fx); L.set('helicopter_list', new Arr()); L.set('playervehicle', new Obj('script_vehicle')); L.set('scr_sound', new Arr()); const boom = new Arr(); boom.m.set('concrete', 'boom'); L.get('scr_sound').m.set('mortar', boom);
    w.thread(w.fn('maps/_cw3_hamburg', 'main'), w.level, []); if (after) after(w);
  } });
  const E = w.engine;
  // the mission's guns
  for (const p of [w.p1, w.p2]) { E.takeallweapons(p); E.setviewmodel(p, 'viewhands_delta'); for (const x of [GUN, ROCKETS, 'fraggrenade']) E.giveweapon(p, x); E.switchtoweapon(p, GUN); }
  const move = w.move; w.move = () => { move(); w.later = w.later.filter(([t, s, end]) => { if (t > w.time) return true; w.notify(s, end, []); return false; }); };
  // who is hit goes down, a step after the shell
  const tick = w.tick; w.tick = (n, each) => tick.call(w, n, () => { for (const p of w.hits.splice(0)) { (p.hit ||= []).push(w.time); if (!w.down(p)) w.hurt(p); } if (each) each(); });
  w.raise = n => w.start('common_scripts/utility', 'flag_set', w.level, [n]);
  w.tank = (kind, team, at) => {
    const t = new Obj('script_vehicle'); for (const [k, v] of Object.entries({ classname: 'script_vehicle_' + kind, vehicletype: kind, script_team: team, origin: at, health: 1000, riders: new Arr(), mgturret: new Arr(), turret_damage_range: 500, turret_damage_max: 1400, turret_damage_min: 710 })) t.f.set(k, v);
    w.thread(w.fn(CODE, 'shoot_explode'), t, []); w.settle(); return t;
  };
  w.shoots = (t, at) => { w.impact = at; w.thread(w.level.f.get('protect_player_on_fire'), t, []); w.settle(); w.tick(0.1); }; // as maps/hamburg_tank_ai does it
  w.walk = (p, to) => { const from = w.org(p).v; for (let i = 1; i <= 20; i++) { p.f.set('origin', V(...from.map((x, k) => x + (to.v[k] - x) * i / 20))); w.tick(0.05); } }; // in steps: a jump of player one fetches player two
  w.put = (a, b) => { w.p1.f.set('origin', a); w.tick(0.1); w.p2.f.set('origin', b); w.tick(0.1); };
  w.tick(1.2); w.move2(); w.tick(0.1); return w;
}
const times = p => (p.hit || []).length;

// ---- the helicopter ------------------------------------------------------------------------------------
scene('The helicopter: no gun before the ships', () => {
  const w = level('ride_in'); w.engine.disableweapons(w.p1); w.start('maps/hamburg_landing_zone', 'landing_enableweapon', w.level);
  const seat = w.engine.spawn(null, 'script_model', V(0, 0, 900)); w.p1.link = seat; w.tick(1); check('both sit in it', w.p2.f.get('cw3_ride') === 'ride', w.p2.f.get('cw3_ride'));
  let armed = 0; w.tick(5, () => { armed += w.p2.armed; }); check('player two has no gun either', armed === 0 && !w.p1.armed, String(armed)); check('he can look around', !w.p2.frozen);
  w.raise('over_hovercrafts'); w.tick(0.2); check('then both have theirs', w.p1.armed === 1 && w.p2.armed === 1);
  w.p1.link = null; w.p1.f.set('origin', V(0, 0, 0)); w.tick(2); check('and keep them on the beach', w.p2.armed === 1 && !w.p2.frozen && !w.p2.link); clean(w);
});
scene('Another start point: his gun is not taken away', () => {
  const w = level('tank_path_bridge'); const seat = w.engine.spawn(null, 'script_model', V(0, 0, 90)); w.p1.link = seat; w.tick(2); check('on the ride he can shoot', w.p2.f.get('cw3_ride') === 'ride' && w.p2.armed === 1); clean(w);
});

// ---- shells of the tanks --------------------------------------------------------------------------------
for (const [who, kind, team] of [['an enemy tank', 't90', 'axis'], ['a tank of our own', 'm1a1_abrams', 'allies']]) scene('The shell of ' + who + ' beside both', () => {
  const w = level('beach_landing'), t = w.tank(kind, team, V(4000, 0, 0)); w.level.f.set('player_tank', w.level.f.get('playervehicle')); w.put(V(0, 0, 0), V(60, 0, 0));
  for (let i = 0; i < 5; i++) { w.shoots(t, V(100, 100, 0)); w.tick(1); }
  check('five shells fell', w.marks.length === 5, String(w.marks.length)); check('player one feels nothing', !times(w.p1) && !w.down(w.p1)); check('nor does player two', !times(w.p2) && !w.down(w.p2), times(w.p2) + ' hits');
  w.engine.radiusdamage(null, V(80, 40, 0), 60, 300, 100); w.tick(0.5); check('a grenade at his feet still hurts him', times(w.p2) === 1 && w.down(w.p2), times(w.p2) + ' hits'); clean(w);
});
scene('Two tanks fire in one step', () => {
  const w = level('beach_landing'), a = w.tank('t90', 'axis', V(4000, 0, 0)), b = w.tank('t90', 'axis', V(4000, 900, 0)); w.put(V(0, 0, 0), V(60, 0, 0)); w.impact = V(100, 100, 0);
  for (const t of [a, b]) w.thread(w.level.f.get('protect_player_on_fire'), t, []); w.settle(); w.tick(0.2); check('both shells spare him', w.marks.length === 2 && !times(w.p2), times(w.p2) + ' hits'); check('and he can be hurt again', w.p2.blast === 1); clean(w);
});
scene('The tank at the end of the street', () => {
  const w = level('hamburg_end_street'), t = w.tank('t90', 'axis', V(4000, 0, 0)); w.put(V(0, 0, 0), V(60, 0, 0)); w.level.f.set('end_enemytank', t); w.tick(0.2); w.thread(w.fn(STREETS, 'watch_player_runon'), t, []); w.tick(0.2);
  for (let i = 0; i < 4; i++) { w.impact = w.org(w.p1); w.notify(t, 'turret_on_target', []); w.settle(); w.tick(1.5); }
  check('it fired at player one', w.marks.length === 4, String(w.marks.length)); check('player one feels nothing', !times(w.p1)); check('nor does player two beside him', !times(w.p2), times(w.p2) + ' hits');
  t.f.set('health', 0); w.notify(t, 'death', []); w.settle(); w.tick(0.5); w.engine.radiusdamage(null, V(60, 50, 0), 500, 1400, 710); w.tick(0.3); check('when it is gone he can be hurt again', times(w.p2) === 1); clean(w);
});

// ---- our own tanks ----------------------------------------------------------------------------------------
// A tank rolls over the place where he is. The game's own watch over who lies there is the real one (maps/_laststand).
for (const [who, name] of [['p1', 'Player one'], ['p2', 'Player two']]) scene(name + ' lies in the way of a tank', () => {
  const rolls = team => {
    const w = level('beach_landing'), E = w.engine, touching = E.istouching, cars = [], p = w[who]; Object.assign(E, { vehicle_getarray: () => list(cars), vehicle_getspeed: s => s.speed || 0, istouching: (s, o) => (o.kind === 'script_vehicle' ? +(d(w.org(s), w.org(o)) < 120) : touching(s, o)) });
    w.put(V(0, 0, 0), V(300, 0, 0)); cars.push(new Obj('script_vehicle')); w.tick(0.3); const t = w.tank(team === 'axis' ? 't90' : 'm1a1_abrams', team, V(0, 900, 0)); cars.push(t); w.p = p; w.t = t; t.speed = 5; w.tick(1); return w;
  };
  let w = rolls('allies'); w.hurt(w.p); w.tick(1); check('(he is down)', w.down(w.p)); w.t.f.set('origin', w.org(w.p)); w.tick(3); check('our own does nothing to him', !w.p.dead && w.down(w.p) && !w.facts.includes('missionfailed'));
  w.start('maps/_laststand', 'player_laststand_revive_self', w.p); w.tick(2); check('and he can be helped up', !w.p.dead && !w.down(w.p)); clean(w);
  w = rolls('allies'); w.p.f.set('health', 1); w.notify(w.p, 'deathshield', [9999, w.t, undefined, undefined, 'MOD_CRUSH']); w.settle(); w.tick(1); check('it hits him while he stands: he goes down', !w.p.dead && w.down(w.p)); clean(w);
  w = rolls('axis'); w.hurt(w.p); w.tick(1); w.t.f.set('origin', w.org(w.p)); w.tick(1); check('one of the enemy is as deadly as before', !!w.p.dead); clean(w);
});

// ---- the barrage ----------------------------------------------------------------------------------------
function barrage(w) {
  const L = w.level.f, structs = new Arr(), by = new Arr(); structs.m.set('targetname', by); L.set('struct_class_names', structs);
  by.m.set('mortar_target_1', list([[200, 0], [-200, 0], [0, 200], [0, -200], [320, 100]].map(([x, y]) => { const s = new Obj('struct'); s.f.set('origin', V(x, y, 0)); s.f.set('angles', V(0, 0, 0)); return s; })));
  const area = new Obj('script_origin'); area.f.set('target', 'mortar_target_1'); area.f.set('origin', V(0, 0, 1364)); const all = new Arr(), index = new Arr(); all.m.set('mortar_area_1', area); index.push('mortar_area_1');
  L.set('streets_mortars', all); L.set('streets_mortar_index', index); L.set('active_mortar', 'mortar_area_1'); L.set('streets_player_outside', 1);
  w.raise('launch_jav_barrage'); w.start(STREETS, 'streets_trigger_targeted', w.level);
}
const on = (w, p) => w.marks.filter(m => d(m, w.org(p)) < 1).length;
scene('The barrage: player one goes down in the street', () => {
  const w = level('hamburg_end_street'); w.put(V(0, 0, 0), V(-3000, 0, 0)); barrage(w);
  for (let i = 0; i < 60 && !w.down(w.p1); i++) w.tick(0.5); check('the shells find him, as the mission wants it', w.down(w.p1) && on(w, w.p1) > 0);
  w.tick(1.2); w.marks.length = 0; w.p2.f.set('origin', V(60, 0, 0)); w.tick(15);
  check('they go on', w.marks.length > 4, String(w.marks.length)); check('but not onto him', on(w, w.p1) === 0, String(on(w, w.p1))); check('player two can stay and help him', !times(w.p2) && !w.down(w.p2), times(w.p2) + ' hits');
  w.start('maps/_laststand', 'player_laststand_revive_self', w.p1); w.tick(1); check('he is up again', !w.down(w.p1)); w.p2.f.set('origin', V(-3000, 0, 0)); w.p1.hit = []; w.marks.length = 0;
  for (let i = 0; i < 60 && !times(w.p1); i++) w.tick(0.5); check('who stays out there is found again', on(w, w.p1) > 0 && times(w.p1) > 0); clean(w);
});
scene('The barrage is over while somebody is down', () => {
  const w = level('hamburg_end_street'); w.put(V(0, 0, 0), V(-3000, 0, 0)); barrage(w); w.tick(0.5); w.hurt(w.p2); w.tick(1); check('both are spared', w.p1.blast === 0 && w.p2.blast === 0); w.raise('rooftop_javs_dead'); w.tick(1);
  w.start('maps/_laststand', 'player_laststand_revive_self', w.p2); w.tick(1); check('afterwards both can be hurt again', w.p1.blast === 1 && w.p2.blast === 1); clean(w);
});

scene('The barrage: the tank fires while somebody is down', () => {
  const w = level('hamburg_end_street'), t = w.tank('t90', 'axis', V(4000, 0, 0)); w.put(V(0, 0, 0), V(-3000, 0, 0)); barrage(w); w.level.f.set('end_enemytank', t); w.tick(0.5); w.thread(w.fn(STREETS, 'watch_player_runon'), t, []); w.hurt(w.p1); w.tick(1);
  w.impact = w.org(w.p1); w.notify(t, 'turret_on_target', []); w.settle(); w.tick(0.1); check('it fired, and both are still spared', w.marks.length > 0 && w.p1.blast === 0 && w.p2.blast === 0, w.p1.blast + ' ' + w.p2.blast); clean(w);
});

// ---- inside and outside -----------------------------------------------------------------------------------
scene('The streets: one in the shops, one outside', () => {
  const w = level('hamburg_end_street'), g = p => w.engine.getthreatbiasgroup(p), IN = V(1500, 500, 0), OUT = V(500, 500, 0); w.level.f.set('red1', new Obj('actor')); w.level.f.set('green1', new Obj('actor')); w.level.f.set('green2', new Obj('actor'));
  for (const n of ['greenend1_spawned', 'greenend2_spawned']) { w.start('common_scripts/utility', 'flag_init', w.level, [n]); w.raise(n); } for (const n of ['red1', 'green1', 'green2']) w.level.f.get(n).f.set('health', 100);
  w.put(OUT, V(560, 500, 0)); w.start(STREETS, 'handle_ally_threatbiasgroup', w.level); w.tick(1); check('both outside', g(w.p1) === 'ally_outside' && g(w.p2) === 'ally_outside', g(w.p1) + ' ' + g(w.p2));
  const wrong = (seconds, one, two) => { let n = 0; w.tick(seconds, () => { if (g(w.p1) !== one || g(w.p2) !== two) n++; }); return n; };
  const run = (p, to, pace) => { while (Math.abs(to - w.org(p).v[0]) > pace) { p.f.set('origin', V(w.org(p).v[0] + pace * Math.sign(to - w.org(p).v[0]), 500, 0)); w.tick(0.05); } }; // units in a step
  w.walk(w.p1, IN); w.start(STREETS, 'setplayerinside', w.level); w.tick(0.1); let n = wrong(5, 'ally_inside', 'ally_outside'); check('player one inside, player two is still outside, in every step', n === 0, n + ' steps wrong');
  run(w.p2, 1400, 9.5); n = wrong(3, 'ally_inside', 'ally_inside'); check('he comes in', n === 0, n + ' steps wrong');
  w.walk(w.p1, OUT); w.start(STREETS, 'setplayeroutside', w.level); w.tick(0.1); n = wrong(5, 'ally_outside', 'ally_inside'); check('player one goes out, he stays', n === 0, n + ' steps wrong');
  run(w.p2, 992, 5); n = wrong(1, 'ally_outside', 'ally_inside'); run(w.p2, 1300, 5); n += wrong(1, 'ally_outside', 'ally_inside'); check('he stops in the door and goes back in', n === 0, n + ' steps wrong');
  const lost = []; for (let from = 0; from < 16; from++) { w.p2.f.set('origin', V(900 + from, 500, 0)); w.tick(0.05); w.p2.f.set('origin', V(870 + from, 500, 0)); w.level.f.get('player').group = 'ally_outside'; run(w.p2, 700, 16); run(w.p2, 1200, 16); if (g(w.p2) !== 'ally_inside') lost.push('in ' + from); run(w.p2, 700, 16); if (g(w.p2) !== 'ally_outside') lost.push('out ' + from); }
  check('he runs in and out as fast as he can, from anywhere', !lost.length, lost.join());
  run(w.p2, 1300, 9.5); w.tick(0.2); check('(he is inside)', g(w.p2) === 'ally_inside'); w.p2.f.set('origin', V(560, 500, 0)); w.tick(0.2); check('put beside player one he has his side', g(w.p2) === 'ally_outside', g(w.p2)); clean(w);
});

// The mission's own watch over the two lines and over player one, with both at x, side by side. corner: as at that start point, where the
// mission gives player one the group of the street and counts him as inside.
// The lines are 48 apart and not aslant: the narrowest place in the map.
const IN = [1000 - 19, -5000, 1000 + 19, 5000], OUT = [952 - 19, -5000, 952 + 19, 5000];
function shops(x = 500, corner = 0) {
  const w = level(corner ? 'hamburg_end_streetcorner' : 'hamburg_end_street'), L = w.level.f, E = w.engine, lines = [w.ents.streets_inside_border, w.ents.streets_outside_border]; [lines[0].zone, lines[1].zone] = [IN, OUT]; for (const line of lines) line.wide = 15; E.meleebuttonpressed = p => p.use || 0; w.p1.safe = w.p2.safe = 1;
  for (const n of ['red1', 'green1', 'green2']) { const o = new Obj('actor'); o.f.set('health', 100); L.set(n, o); } for (const n of ['greenend1_spawned', 'greenend2_spawned']) { w.start('common_scripts/utility', 'flag_init', w.level, [n]); w.raise(n); }
  const move = w.move; w.move = () => { move(); for (const line of lines) for (const p of [w.p1, w.p2]) if (inside(p, line.zone)) w.notify(line, 'trigger', [p]); }; for (const p of [w.p1, w.p2]) p.f.set('team', 'allies');
  w.out = () => L.get('streets_player_outside'); w.side = p => E.getthreatbiasgroup(p); w.at = p => w.org(p).v[0];
  w.goes = (p, x, pace = 9.5) => { while (w.at(p) !== x) { p.f.set('origin', V(w.at(p) + Math.max(-pace, Math.min(pace, x - w.at(p))), w.org(p).v[1], 0)); w.tick(0.05); } };
  w.jumps = p => { p.use = 1; w.tick(3.2); p.use = 0; w.tick(0.2); }; w.door = () => { w.wall = p => Math.abs(p.v[1] - 500) > 30; }; // no room to the left and right
  w.put(V(x, 500, 0), V(x + 60, 500, 0)); for (const n of ['handle_ally_threatbiasgroup', 'watch_inside_trigger', 'watch_outside_trigger']) w.start(STREETS, n, w.level); if (corner) L.set('streets_player_outside', 0); w.tick(0.2); return w;
}
scene('The barrage: player one jumps to player two in the shops', () => {
  const w = shops(), { p1, p2 } = w; w.raise('can_save'); w.goes(p2, 1500); barrage(w); w.start('maps/let_go', 'comes_in', w.level); w.tick(25);
  check('(he is outside: the shells look for him, and the mission waits)', w.out() === 1 && w.side(p2) === 'ally_inside' && on(w, p1) > 0 && !w.level.f.has('mission_goes_on'), `${w.out()} ${on(w, p1)}`);
  w.jumps(p1); check('(he is beside player two)', d(w.org(p1), w.org(p2)) < 100 && w.at(p2) === 1500, String(w.at(p1))); check('he counts as inside', w.out() === 0 && w.side(p1) === 'ally_inside' && w.side(p2) === 'ally_inside', `${w.out()} ${w.side(p1)}`);
  w.tick(2); check('the mission goes on', w.level.f.has('mission_goes_on')); w.marks.length = 0; w.tick(20); check('and no shell falls on him under the roof', w.marks.length > 3 && on(w, p1) === 0, `${on(w, p1)} of ${w.marks.length}`); clean(w);
});
scene('The barrage: player one jumps out to player two in the street', () => {
  const w = shops(), { p1, p2 } = w; w.raise('can_save'); w.raise('monitor_outside_for_saves'); w.goes(p1, 1500); w.goes(p2, 1400); w.goes(p2, 560); check('(he is inside)', w.out() === 0 && w.side(p1) === 'ally_inside'); w.jumps(p1);
  check('he counts as outside, with all that follows', w.at(p1) < 700 && w.out() === 1 && w.side(p1) === 'ally_outside' && w.side(p2) === 'ally_outside' && !w.flag('can_save'), `${w.out()} ${w.side(p1)}`);
  w.goes(p1, 1500); check('back in on foot, as without us', w.out() === 0 && !!w.flag('can_save')); clean(w);
});
scene('The streets: a jump through the narrowest door', () => {
  const run = (who, from, to, facing) => { const w = shops(), jumps = who === 1 ? w.p1 : w.p2, stays = who === 1 ? w.p2 : w.p1; w.goes(stays, to); w.goes(jumps, from); w.door(); stays.angles = V(0, facing, 0); const was = w.at(jumps); w.jumps(jumps); w.far = w.at(jumps) - was; w.now = w.at(jumps); return w; };
  let w = run(1, 932, 1085, 0); check('player one, less than 100 units', w.far > 86 && w.far < 100 && w.now > 1019 && w.out() === 0, `${w.far} units, ${w.out()}`); clean(w);
  w = run(2, 932, 1085, 0); check('player two', w.far > 86 && w.far < 100 && w.side(w.p2) === 'ally_inside', `${w.far} units, ${w.side(w.p2)}`); clean(w);
  w = run(1, 800, 970, 180); check('player two stands on the outer line, and the free spot is behind him', w.now > 1019 && w.out() === 0, `${w.now} ${w.out()}`); clean(w);
  w = run(1, 1200, 940, 0); check('or before him, in the street', w.now < 933 && w.out() === 1, `${w.now} ${w.out()}`); w.wall = () => false; w.goes(w.p1, 950); check('the next line he steps on tells the side again', w.out() === 1); w.goes(w.p1, 1100); check('and the next', w.out() === 0); clean(w);
});
// The lines as they are in the map: [how far apart, half as thick the inner one, the outer one, half a player] - twice along the axes, once aslant.
for (const [apart, thickIn, thickOut, wide] of [[48, 4, 4, 15], [64, 4, 4, 15], [56, 4.1, 2.3, 21.2]]) scene(`The streets: the other one stands in the door or beside it, the lines are ${apart} apart`, () => {
  const w = shops(), { p1, p2 } = w, [lineIn, lineOut] = [w.ents.streets_inside_border, w.ents.streets_outside_border], out = 952, wrong = [[], []]; let n = 0; w.door();
  for (const [line, at, half] of [[lineIn, out + apart, thickIn], [lineOut, out, thickOut]]) { line.zone = [at - half - wide, -5000, at + half + wide, 5000]; line.wide = wide; }
  const clear = x => (x < lineOut.zone[0] ? 1 : x > lineIn.zone[2] ? 0 : undefined); // where he is, unless he is on a line or between them: there his next step tells
  // stands: came from there and stopped at that place. jumps: in the street or in the shop before. Both walk there, so the mission and we count them as we should.
  for (const stands of [p1, p2]) for (const from of [860, 1100]) for (let to = out - 32; to <= out + apart + 32; to += 4) for (const facing of [0, 180]) for (const before of [780, 1180]) {
    const jumps = stands === p1 ? p2 : p1; w.goes(p1, 860, 14); w.goes(p2, 860, 14); for (const [p, x] of [[stands, from], [stands, to], [jumps, before]]) w.goes(p, x, 14);
    stands.angles = V(0, facing, 0); w.ask('maps/_cw3', 'move_beside', jumps, stands); if (jumps === p1) p1.f.set('cw3_jumped', 1); w.tick(0.15); const now = clear(w.at(jumps)); n++;
    if (now !== undefined && (jumps === p1 ? w.out() !== now : w.side(p2) !== (now ? 'ally_outside' : 'ally_inside'))) wrong[+(jumps === p2)].push(`${from} to ${to}, ${before} to ${w.at(jumps)}`);
  }
  check('player one is counted where he is', n > 200 && !wrong[0].length, `${wrong[0].length} of ${n / 2}: ${wrong[0].slice(0, 3).join('; ')}`); check('player two as well', !wrong[1].length, `${wrong[1].length} of ${n / 2}: ${wrong[1].slice(0, 3).join('; ')}`); clean(w);
});
scene('The barrage: player two came in, stopped in the door and turned round', () => {
  const w = shops(), { p1, p2 } = w; w.goes(p2, 976); barrage(w); w.start('maps/let_go', 'comes_in', w.level); w.tick(2); w.door(); p2.angles = V(0, 180, 0); w.goes(p1, 780); w.jumps(p1);
  check('(player one gets the spot behind him, in the shop, and touches no line)', w.at(p1) > 1019, String(w.at(p1))); w.tick(2); check('he counts as inside, and the mission goes on', w.out() === 0 && w.level.f.has('mission_goes_on'), String(w.out())); clean(w);
});
for (const [who, other] of [['p1', 'p2'], ['p2', 'p1']]) scene('The streets: ' + (who === 'p1' ? 'player one' : 'player two') + ' stands in the door, and the other one is near', () => {
  const w = shops(), jumps = w[who], stays = w[other]; w.goes(stays, 1130); w.goes(jumps, 976); check('(he is between the lines, and came from the street)', w.side(jumps) === 'ally_outside'); w.wall = p => Math.hypot(p.v[0] - w.at(stays) + 96, p.v[1] - 500) > 30; w.jumps(jumps);
  check('a jump of 58 units counts too', w.at(jumps) === 1034 && w.side(jumps) === 'ally_inside' && w.out() === 0, `${w.at(jumps)} ${w.side(jumps)}`); check('nothing of ours is left there', !w.spawned.some(o => o.kind === 'script_origin' && !o.gone)); clean(w);
});
scene('The streets: one jump after the other', () => {
  const w = shops(), { p1, p2 } = w; w.goes(p2, 1500); w.jumps(p2); check('player two jumps out to player one', w.at(p2) < 700 && w.out() === 1 && w.side(p2) === 'ally_outside', w.side(p2)); w.goes(p1, 1500); w.jumps(p1);
  check('player one, who went in, jumps out to him', w.at(p1) < 700 && w.out() === 1 && w.side(p1) === 'ally_outside', `${w.out()} ${w.side(p1)}`); clean(w);
});
scene('The streets: the mission moves player one', () => {
  const w = shops(), { p1, p2 } = w; w.goes(p2, 1500); p1.f.set('origin', V(500, 4000, 0)); w.tick(1); check('he keeps his side, and player two has it beside him', w.out() === 1 && w.side(p1) === 'ally_outside' && w.side(p2) === 'ally_outside' && w.at(p2) < 700, `${w.out()} ${w.side(p2)}`); clean(w);
});
scene('The streets: nobody jumps', () => {
  const w = shops(), { p1, p2 } = w; w.goes(p2, 1040); w.goes(p1, 915); let wrong = 0; w.tick(5, () => { p1.f.set('origin', V(915, 500 + Math.abs(w.time / 50 % 16 - 8) * 14, 0)); if (w.out() !== 1 || w.side(p1) !== 'ally_outside') wrong++; });
  check('player one runs along the shops, player two is behind the window: each keeps his side', !wrong && w.side(p2) === 'ally_inside', wrong + ' steps wrong'); clean(w);
});
scene('The streets: begun at the corner, in the shops', () => {
  const w = shops(1500, 1); w.goes(w.p2, 1900); w.jumps(w.p1); check('after a jump he is still inside', w.at(w.p1) > 1800 && w.out() === 0, `${w.at(w.p1)} ${w.out()}`); clean(w);
});

// ---- let go for a moment ----------------------------------------------------------------------------------
// The tank with both on its gun. begin: which function of maps/let_go runs. Gives the steps in which player two was out of his ride or put somewhere.
function letGo(shift, begin) {
  const w = level('tank_path_bridge'), E = w.engine, t = new Obj('tank'), rigs = [], stunned = new Arr(), rig = (name, z) => { const r = E.spawn(null, 'script_model', V(2000, 0, z)); r.f.set('animname', name); rigs.push(r); return r; };
  E.getentarray = (_, v, k) => list(k !== 'classname' ? [] : v === 'player' ? [w.p1, w.p2] : v === 'script_model' ? rigs.filter(r => !r.gone) : []); E.gettagorigin = s => w.org(s);
  E.delete = s => { s.gone = 1; for (const p of [w.p1, w.p2]) if (p.link === s) p.link = null; };
  t.f.set('origin', V(2000, 0, 80)); t.f.set('health', 1000); t.f.set('turret_mini', new Obj('turret')); stunned.m.set('stunned_tank', 0); t.f.set('ent_flag', stunned); w.level.f.set('player_tank', t); w.p1.link = t; w.tick(2 + shift * 0.05);
  const on = w.p2.f.get('cw3_ride') === 'ride', last = begin(w, rig), logged = w.log.length; let out = 0; w.tick(3.5, () => { if (!w.p2.f.has('cw3_ride')) out++; });
  return { w, ok: on && !out && !w.log.slice(logged).some(l => l.includes('next to player one')) && w.p2.f.get('cw3_ride') === 'scene' && w.p2.link === last, out };
}
for (const [name, begin] of [
  ['The rockets: he stays with player one when both are shaken', (w, rig) => { const belly = rig('player_rig', 60); w.thread(w.fn('maps/let_go', 'rockets'), w.level, [belly]); return belly; }],
  ['The tank has come down: he stays in it', (w, rig) => { const hands = rig('m1a1_player_hands', 44); w.raise('ramp_crash'); w.p1.link = hands; w.tick(1); w.raise('tank_crash_exit'); const wreck = rig('player_rig', 20); w.thread(w.fn('maps/let_go', 'landed'), w.level, [hands, wreck]); return wreck; }],
]) scene(name, () => {
  const bad = []; for (let shift = 0; shift < 4; shift++) { const r = letGo(shift, begin); if (!r.ok) bad.push(`begun ${shift} steps later: ${r.out} steps out of it, then ${r.w.p2.f.get('cw3_ride')}`); if (shift === 3) clean(r.w); }
  check('whichever of our threads comes first', !bad.length, bad.join('; '));
});

// ---- ammunition ------------------------------------------------------------------------------------------
scene('On the tank and out of the wreck', () => {
  const w = level('tank_path_bridge'), saves = () => w.ask('maps/_autosave', 'autosaveammocheck', w.p2), t = new Obj('tank'); t.f.set('origin', V(0, 0, 80)); t.f.set('health', 1000);
  const none = p => { for (const x of p.weapons.keys()) p.weapons.set(x, 0); };
  w.tick(10); none(w.p2); w.tick(3); check('on foot nobody gives him any', w.p2.weapons.get(GUN) === 0); check('and the game would make no checkpoint', saves() === 0, String(saves()));
  t.f.set('turret_mini', new Obj('turret')); w.level.f.set('player_tank', t); w.p1.link = t; w.tick(3); check('on the tank his gun is filled up', w.p2.weapons.get(GUN) === 300, String(w.p2.weapons.get(GUN))); check('not the rockets', w.p2.weapons.get(ROCKETS) === 0); check('so checkpoints are made', saves() === 1);
  w.p2.weapons.set(GUN, 100); w.tick(3); check('not more often than he needs it', w.p2.weapons.get(GUN) === 100);
  t.f.delete('turret_mini'); w.tick(1); none(w.p2); w.engine.takeallweapons(w.p1); w.tick(2); w.notify(w.level, 'player_on_his_way_out', []); w.settle(); w.tick(0.2);
  check('out of the wreck with everything full', [GUN, ROCKETS, 'fraggrenade'].every(x => w.p2.weapons.get(x) === 300) && w.p2.clips[GUN] === 30, [...w.p2.weapons].join(' ')); check('and a checkpoint can be made', saves() === 1); clean(w);
});

// ---- the big gun of the tank --------------------------------------------------------------------------------
// The tank with both on it. Its gun turns as in the game (30 degrees a second, 30 up, 15 down), the ground is flat, tanks and walls are boxes. The mission's
// gunner is the real one (maps/hamburg_tank_ai), and so is what a shell does (shoot_explode in maps/hamburg_code).
const AI = 'maps/hamburg_tank_ai', PIVOT = 76, TURN = 30, sub = (a, b) => a.map((x, i) => x - b[i]), len = a => Math.hypot(...a), clip = (x, a, b) => Math.min(b, Math.max(a, x)), half = a => ((a % 360) + 540) % 360 - 180;
const fwd = a => { const [p, y] = a.v.map(x => x * T.rad); return [Math.cos(p) * Math.cos(y), Math.cos(p) * Math.sin(y), -Math.sin(p)]; }, to = v => V(Math.atan2(-v[2], Math.hypot(v[0], v[1])) / T.rad, Math.atan2(v[1], v[0]) / T.rad, 0), rec = o => { const a = new Arr(); for (const [k, v] of Object.entries(o)) a.m.set(k, v); return a; };
function ride({ start = 'tank_path_bridge', off = 0, mount = 1, crew = 2 } = {}) {
  const w = level(start, off ? w => w.level.f.set('cw3_big_gun', 0) : null), E = w.engine, L = w.level.f; Object.assign(w, { boxes: [], fired: [], ai: { allies: [], axis: [] }, huds: [] });
  const where = (s, tag) => { const o = w.org(s).v; if (!s.gun || !/flash|barrel/.test(tag)) return V(...o); const f = fwd(s.gun); return V(...o.map((x, i) => x + f[i] * (tag === 'tag_flash' ? 240 : 83) + (i === 2 ? PIVOT : 0))); };
  const trace = (a, b, not) => { // the first box or the ground between two points
    if (a.v[2] < 0) return rec({ position: a, fraction: 0, surfacetype: 'asphalt', normal: V(0, 0, 1) }); // begun in the ground
    const from = a.v, way = sub(b.v, from); let best = from[2] > 0 && b.v[2] < 0 ? from[2] / (from[2] - b.v[2]) : 1, hit;
    for (const x of w.boxes) { if (x.o === not || x.gone || (x.o && x.o.gone)) continue; const at = x.o ? w.org(x.o).v : [0, 0, 0]; let t0 = 0, t1 = 1; for (let i = 0; i < 3; i++) { const lo = x.lo[i] + at[i] - from[i], hi = x.hi[i] + at[i] - from[i]; if (Math.abs(way[i]) < 1e-9) { if (lo > 0 || hi < 0) t1 = -1; continue; } const p = lo / way[i], q = hi / way[i]; t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q)); } if (t0 <= t1 && t0 < best) { best = t0; hit = x; } }
    return rec({ position: V(...from.map((x, i) => x + way[i] * best)), fraction: best, surfacetype: 'asphalt', normal: V(0, 0, 1), ...(hit && hit.o ? { entity: hit.o } : {}) }); };
  Object.assign(E, {
    anglestoforward: (_, a) => V(...fwd(a)), vectortoangles: (_, a) => to(a.v), acos: (_, x) => Math.acos(x) / T.rad, angleclamp180: (_, a) => half(a), distancesquared: (_, a, b) => d(a, b) ** 2, lengthsquared: (_, a) => len(a.v) ** 2,
    gettagorigin: where, gettagangles: (s, tag) => s.gun && /flash|barrel|turret/.test(tag) ? s.gun : s.f.get('angles') || V(0, 0, 0), bullettrace: (_, a, b, chars, not) => trace(a, b, not), getcentroid: s => V(...w.org(s).v.map((x, i) => x + (i === 2 ? 50 : 0))), getfxvisibility: () => 1, randomint: (_, n) => n >> 1, vehicle_getspeed: () => 0,
    getaiarray: (_, team) => list(w.ai[team] || []), isai: (_, o) => +(o.kind === 'actor'), setturrettargetvec(s, v) { if (!s.aim || s.aim.v !== v) s.told = 0; s.aim = { v }; }, setturrettargetent(s, o, v) { s.aim = { o, v }; s.told = 0; }, clearturrettarget(s) { s.aim = null; },
    fireweapon(s) { w.fired.push({ s, at: w.time, hit: trace(where(s, 'tag_flash'), V(...where(s, 'tag_flash').v.map((x, i) => x + fwd(s.gun)[i] * 99999)), s).m.get('position') }); w.notify(s, 'weapon_fired', []); },
    attackbuttonpressed: s => +!!s.fire, adsbuttonpressed: s => +!!s.ads, lerpfov(s, v) { s.fov = v; }, settext(s, t) { s.text = t; }, newclienthudelem: (_, o) => { const h = new Obj('hud'); h.owner = o; w.huds.push(h); return h; }, isfiring: () => 0,
  });
  const soldier = (team, at, on) => { const o = new Obj('actor'); for (const [k, v] of Object.entries({ health: 100, origin: at, classname: 'actor_' + team })) o.f.set(k, v); o.link = on; w.ai[team].push(o); return o; }; w.soldier = soldier;
  w.vehicle = (kind, team, at) => { const t = w.tank(kind, team, V(...at)); t.f.set('code_classname', 'script_vehicle'); t.f.set('angles', V(0, 0, 0)); t.f.delete('mgturret'); t.gun = V(0, 0, 0); w.boxes.push({ o: t, lo: [-130, -75, 0], hi: [130, 75, 95] }); w.start('maps/_utility', 'ent_flag_init', t, ['stunned_tank']); t.f.set('modeldummyon', 0); t.f.set('target_min_range', 0); (w.all ||= []).push(t); return t; };
  const move = w.move; w.move = () => { move(); for (const s of [...w.ai.allies, ...w.ai.axis]) if (s.link) s.f.set('origin', w.org(s.link));
    for (const t of w.all || []) { if (!t.aim) continue; const goal = to(sub(t.aim.o ? w.org(t.aim.o).v.map((x, i) => x + t.aim.v.v[i]) : t.aim.v.v, w.org(t).v.map((x, i) => x + (i === 2 ? PIVOT : 0)))).v, now = t.gun.v, by = TURN / 20, p = clip(goal[0], -30, 15), dy = half(goal[1] - now[1]);
      t.gun = V(now[0] + clip(p - now[0], -by, by), now[1] + clip(dy, -by, by), 0); if (!t.told && Math.abs(p - t.gun.v[0]) < 0.05 && Math.abs(half(goal[1] - t.gun.v[1])) < 0.05) { t.told = 1; w.notify(t, 'turret_on_target', []); } } };
  w.look = (at, p = w.p2) => { p.angles = to(sub(at, E.geteye(p).v)); }; w.at = f => f.hit.v, w.mine = () => w.fired.filter(f => f.s === w.abrams); w.near = (f, at, n = 70) => len(sub(f.hit.v, at)) < n;
  w.cross = () => w.huds.filter(h => h.text === '+' && !h.gone && h.owner === w.p2); w.line = () => { const h = w.huds.filter(h => h.text !== undefined && h.text !== '+' && !h.gone && h.owner === w.p2).at(-1); return h ? h.text || '' : ''; };
  // the mission: its flags, its tanks, its gunner
  for (const n of ['tank_blast_asphalt', 'tank_blast_decal_asphalt']) L.get('_effect').m.set(n, 1);
  for (const n of ['prep_garage_ramp', 'player_in_tank', 'player_ready_for_minigun_death']) w.start('common_scripts/utility', 'flag_init', w.level, [n]); const none = new Obj('struct'); none.f.set('array', new Arr()); L.set('drones', rec({ allies: none, axis: none })); w.start(AI, 'init_tank_ai_globals', w.level);
  w.abrams = w.vehicle('m1a1_abrams_minigun', 'allies', [0, 0, 0]); w.abrams.f.set('origin', V(0, 0, 0)); L.set('player_tank', w.abrams); L.set('hero_tank', undefined); for (let i = 0; i < crew; i++) soldier('allies', V(0, 0, 0), w.abrams);
  w.gunner = (t = w.abrams) => { w.start(AI, 'turret_attack_think_hamburg', t); }; w.gunner();
  w.mount = () => { w.abrams.f.set('turret_mini', w.mini = new Obj('misc_turret')); w.mini.f.set('origin', V(0, 0, 90)); w.p1.link = w.abrams; w.raise('player_in_tank'); };
  w.tap = () => { w.p2.fire = 1; w.tick(0.1); w.p2.fire = 0; }; w.t90 = at => { const t = w.vehicle('t90_tank_woodland', 'axis', at); w.start(AI, 'turret_attack_think_hamburg', t); t.f.set('script_turret', 0); t.f.set('health', 20000); return t; };
  if (mount) { w.mount(); w.tick(1); } return w;
}
const OPEN = [3000, 1500, 0], gone = t => !!t.dead;

scene('The big gun: he does nothing', () => {
  const play = off => { const w = ride({ off }), t = w.t90([4000, 800, 0]); w.tick(40); return { w, t, shots: w.mine().map(f => f.at + ':' + f.hit.v.map(Math.round)).join(' ') }; }, one = play(1), two = play(0);
  check('the crew destroys the T90', gone(two.t) && two.w.mine().length > 0, two.shots); check('as without this part, shell for shell', one.shots === two.shots, one.shots + ' | ' + two.shots); check('the text says what his key does', /\[\{\+attack\}\]/.test(two.w.line()), two.w.line()); check('he has the cross', two.w.cross().length === 1 && !two.w.p2.armed);
  check('switched off: his own gun, no cross, no text', one.w.p2.armed === 1 && !one.w.cross().length && !one.w.line()); clean(one.w); clean(two.w);
});
scene('The big gun: he fires where he looks', () => {
  const w = ride(), t = w.t90([4000, -900, 0]); w.tick(0.2); w.start(AI, 'stop_turret_attack_think_hamburg', w.abrams); w.look(OPEN); w.tap(); check('not before the barrel is there', !w.mine().length); w.tick(4); check('one press, one shell, where he looks', w.mine().length === 1 && w.near(w.mine()[0], OPEN), w.mine().map(f => f.hit.v.map(Math.round)).join(' '));
  check('its damage comes from there', w.marks.length === 1 && len(sub(w.marks[0].v, OPEN)) < 70); w.look([4000, -900, 50]); w.p2.fire = 1; w.tick(6); check('the T90 he looks at is gone', gone(t)); w.look(OPEN); w.tick(4); w.fired.length = 0; w.tick(40);
  const gaps = w.mine().slice(1).map((f, i) => f.at - w.mine()[i].at); check('held down: a shell every 4.5 to 5.5 seconds', gaps.length > 5 && gaps.every(g => g >= 4500 && g <= 5600), gaps.join()); check('all where he looks', w.mine().every(f => w.near(f, OPEN))); check('and the text is gone, he knows by now', w.line() === '', w.line()); check('nobody on the tank is hurt', !times(w.p1) && !times(w.p2)); clean(w);
});
scene('The big gun: he looks higher than the barrel goes', () => {
  const w = ride(); w.start(AI, 'stop_turret_attack_think_hamburg', w.abrams); w.boxes.push({ lo: [1200, -900, 0], hi: [1300, 900, 1800] }); w.p2.angles = V(-36, 0, 0); w.p2.fire = 1; w.tick(6); check('it goes off when it moves no more', w.mine().length === 1 && w.at(w.mine()[0])[0] === 1200, String(w.mine().length)); w.p2.angles = V(60, 40, 0); w.fired.length = 0; w.tick(2); check('at his feet he reads why not', /own soldiers/.test(w.line()), w.line()); w.tick(9); check('and none comes', !w.mine().length); clean(w);
});
scene('The big gun: our own soldiers', () => {
  const w = ride(), man = w.soldier('allies', V(OPEN[0] + 450, OPEN[1], 0)); w.start(AI, 'stop_turret_attack_think_hamburg', w.abrams); w.look(OPEN); w.p2.fire = 1; w.tick(9); check('no shell within 500 units of one', !w.mine().length); check('and he reads why', /own soldiers/.test(w.line()) && w.cross()[0].f.get('color').v[1] < 0.5, w.line()); man.f.set('origin', V(OPEN[0] + 560, OPEN[1], 0)); w.tick(0.5); check('one step farther and it fires', w.mine().length === 1);
  const low = { lo: [1400, 660, 0], hi: [1500, 800, 74] }; w.boxes.push(low); man.f.set('origin', V(1450, 900, 0)); w.fired.length = 0; w.look([3000, 1500, 30]); w.p2.f.set('origin', V(0, 0, 0)); const E = w.engine, eye = E.geteye; E.geteye = s => V(...eye(s).v.map((x, i) => x + (i === 2 ? 60 : 0))); w.look([3000, 1500, 30]); w.tick(9); check('nor when only the barrel would hit the wall beside him', !w.mine().length, w.mine().map(f => f.hit.v.map(Math.round)).join(' ')); E.geteye = eye; low.gone = 1; man.f.set('origin', V(9000, 9000, 0));
  const hero = w.vehicle('m1a1_abrams_minigun', 'allies', [2500, -1500, 0]); w.look([2500, -1500, 50]); w.p2.fire = 0; w.tick(0.1); w.p2.fire = 1; w.tick(8); check('nor at the other tank of our own', !w.mine().length && !gone(hero)); clean(w);
});
scene('The big gun: the crew takes over again', () => {
  const w = ride(), t = w.t90([4000, -900, 0]); w.look(OPEN); w.tick(0.1); w.tap(); w.tick(4); check('(he has fired)', w.mine().some(f => w.near(f, OPEN))); w.fired.length = 0; w.tick(5); check('not at once', !w.mine().length); w.tick(12); check('some seconds later it fires at the T90', w.mine().length > 0 && w.mine().every(f => !w.near(f, OPEN, 500)) && gone(t), w.mine().map(f => f.hit.v.map(Math.round)).join(' ')); clean(w);
  const v = ride(), u = v.t90([4000, -900, 0]); v.soldier('allies', V(...OPEN)); v.look(OPEN); v.p2.fire = 1; v.tick(30); check('also when he holds the key and may not fire', gone(u)); clean(v);
  const s = ride(); s.start(AI, 'stop_turret_attack_think_hamburg', s.abrams); s.look(OPEN); s.tap(); s.tick(6); check('(where the mission has no gunner)', s.mine().length === 1 && !!s.abrams.aim); s.tick(8); check('the gun is let go as well', !s.abrams.aim && !s.abrams.f.has('cw3_manned')); clean(s);
});
const tooSoon = w => w.mine().slice(1).some((f, i) => f.at - w.mine()[i].at < 4450);
scene('The big gun: he takes it while the crew is about to fire', () => { // at soldiers the crew aims for seconds until the shell is in. The second aim is so close to one that its last shot would still go off
  const wrong = [], few = [], quick = [];
  for (const aim of [OPEN, [4000, -300, 0]]) for (let n = 0; n < 8; n++) { const w = ride(); if (aim === OPEN) w.t90([4000, -900, 0]); else { w.soldier('axis', V(4000, -900, 0)); w.engine.randomint = (_, n) => n === 220 ? 20 : n >> 1; } w.engine.kill = () => { }; w.tick(5 + n * 0.6); w.look(aim); w.p2.fire = 1; const at = w.time, all = w.mine; w.tick(9); if (tooSoon(w)) quick.push(n); if (all()[0].at > at) few.push('the crew had not fired ' + n); w.mine = () => all().filter(f => f.at > at); const bad = w.mine().filter(f => f.at > at + 50 && !w.near(f, aim, 90)); if (bad.length) wrong.push(n); if (w.mine().filter(f => w.near(f, aim, 90)).length < 1) few.push(n); if (n === 7) clean(w); }
  check('no shell of the crew any more, whenever he does', !wrong.length, 'begun at ' + wrong.join()); check('and his come', !few.length, few.join()); check('not sooner than the tank can load', !quick.length, quick.join());
});
// Every way in which the mission starts, stops or turns its gunner (put_player_on_tank and unpause_all_tanks, tank_garage_thread, cannon_target_aim, ram_office).
scene('The big gun: the mission starts its gunner anew while he has it', () => {
  const w = ride(), t = w.t90([4000, -900, 0]); w.engine.kill = () => { }; w.look(OPEN); w.p2.fire = 1; w.tick(6); w.fired.length = 0; const wrong = []; let turned = 0;
  for (const [name, does] of Object.entries({ again: () => w.gunner(), twice: () => { w.gunner(); w.gunner(); }, 'all stopped, all started': () => { w.start(AI, 'pause_all_tanks', w.level); w.start(AI, 'unpause_all_tanks', w.level); }, 'another aim': () => { w.start('maps/hamburg_code', 'set_cannon_target_origin', w.level, [w.abrams, V(0, 5000, 100)]); }, stopped: () => w.start(AI, 'stop_turret_attack_think_hamburg', w.abrams), 'turned ahead': () => w.start(AI, 'turret_reset', w.abrams), 'and started': () => w.gunner() })) {
    w.abrams.f.set('origin', V(w.org(w.abrams).v[0] + 120, 0, 0)); w.tick(0.1); w.look(OPEN); does(); const n = w.fired.length; w.tick(10, () => { if (w.abrams.aim && w.abrams.aim.o) turned++; }); const f = w.mine().slice(n); if (f.length !== 2 || f.some(x => !w.near(x, OPEN))) wrong.push(name + ': ' + f.map(x => x.hit.v.map(Math.round)).join(' ')); }
  check('every shell is his, and they come as before', !wrong.length, wrong.join('; ')); check('and nobody else turns the gun', turned === 0, turned + ' steps'); w.p2.fire = 0; w.fired.length = 0; w.tick(25); check('then the crew goes on', w.mine().length > 1 && w.mine().every(f => !w.near(f, OPEN, 500)), String(w.mine().length)); clean(w);
});
scene('The big gun: the tank waits for a T90 that he does not shoot at', () => {
  const w = ride(), t = w.t90([4000, -900, 0]); w.look(OPEN); w.p2.fire = 1; w.tick(20); check('(it stands, he shoots elsewhere)', !gone(t) && w.mine().length > 3); w.tick(20); check('the crew shoots it', gone(t)); check('no two shells sooner than the tank can load', !tooSoon(w), w.mine().map(f => f.at).join()); w.fired.length = 0; w.p2.fire = 0; w.tick(0.1); w.p2.fire = 1; w.tick(6); check('and he can go on', w.mine().length > 0 && w.mine().every(f => w.near(f, OPEN))); clean(w);
  const quick = []; for (let n = 0; n < 3; n++) { const q = ride(); q.t90([4000, -900, 0]); q.engine.kill = () => { }; q.start(AI, 'stop_turret_attack_think_hamburg', q.abrams); q.abrams.gun = V(0, 90 + n * 15, 0); q.look([4000, -300, 0]); q.gunner(); q.p2.fire = 1; q.tick(33); if (tooSoon(q)) quick.push(n); if (!q.log.some(l => /the crew helps/.test(l))) quick.push('no help ' + n); } check('nor when he fired a moment before', !quick.length, quick.join());
  const v = ride(), u = v.t90([4000, -900, 0]); v.p2.fire = 1; v.tick(40, () => { v.abrams.f.set('origin', V(v.org(v.abrams).v[0] + 5, 0, 0)); u.f.set('origin', V(v.org(v.abrams).v[0] + 4000, -900, 0)); v.look([v.org(v.abrams).v[0] + 3000, 1500, 0]); }); check('while it drives nobody takes it from him', !gone(u) && v.mine().length > 6 && !v.log.some(l => /the crew/.test(l)), String(v.mine().length)); clean(v);
});
// What he has to have afterwards: his guns, his view, his picture, his place, and he can be hurt.
const own = w => [[w.p2.armed === 1, 'no guns'], [!w.cross().length, 'the cross'], [(w.p2.fov ?? 65) === 65, 'zoomed in'], [!(w.mini.mask & 2), 'player one\'s minigun hidden'], [!w.p2.frozen, 'held'], [!/big gun|crew|soldiers/.test(w.line()), 'the text ' + w.line()], [!w.abrams.f.has('cw3_manned') && w.abrams.f.get('script_turret') === 1, 'the crew has no gun'], [w.p2.blast !== 0, 'no shell can hurt him']].filter(([ok]) => !ok).map(([, x]) => x).join(', ');
scene('The big gun: player one\'s minigun and hands are not before his eyes', () => {
  const w = ride(); check('hidden from player two alone', w.mini.mask === 2, String(w.mini.mask)); w.engine.show(w.mini); w.tick(0.1); check('also when the mission shows it again', w.mini.mask === 2); w.p2.ads = 1; w.tick(0.1); check('aiming zooms', w.p2.fov === 30 && w.p1.fov === undefined); w.p2.ads = 0; w.tick(0.1); check('and back', w.p2.fov === 65); clean(w);
});
scene('The big gun: the rockets', () => {
  const w = ride({ start: 'tank_path_blackout' }), E = w.engine, rigs = [], old = E.getentarray; E.getentarray = (_, v, k) => k === 'classname' && v === 'script_model' ? list(rigs.filter(r => !r.gone)) : old(_, v, k); E.delete = s => { s.gone = 1; for (const p of [w.p1, w.p2]) if (p.link === s) p.link = null; };
  w.look(OPEN); w.p2.fire = 1; w.p2.ads = 1; w.tick(5); check('(he has it, and zooms)', w.abrams.f.get('cw3_manned') === 1 && w.p2.fov === 30);
  const aim = V(0, 9000, 300); w.start('maps/_utility', 'ent_flag_set', w.abrams, ['stunned_tank']); w.start(AI, 'pause_all_tanks', w.level); w.engine.setturrettargetvec(w.abrams, aim); w.fired.length = 0; w.tick(0.2); check('the flag alone switches it off', !w.cross().length && w.abrams.aim.v === aim); w.p1.link = null;
  w.tick(0.5); const belly = E.spawn(null, 'script_model', V(0, 0, 60)); belly.f.set('animname', 'player_rig'); rigs.push(belly); w.p1.link = belly; w.tick(10); check('no shell in the daze, though he holds the key', !w.mine().length); check('the gun turns where the mission wants it', !!w.abrams.aim && w.abrams.aim.v === aim); w.p2.ads = 0;
  check('he shares the picture of player one, with the minigun', w.p2.f.get('cw3_ride') === 'scene' && !(w.mini.mask & 2) && !w.cross().length && w.p2.fov === 65 && w.abrams.f.get('script_turret') === 1);
  E.delete(belly); w.mount(); w.gunner(); w.start('maps/_utility', 'ent_flag_clear', w.abrams, ['stunned_tank']); w.start(AI, 'unpause_all_tanks', w.level); w.tick(3); check('back on the tank he sits at it again', w.cross().length === 1 && !w.p2.armed); check('the held key alone takes nothing', !w.abrams.f.has('cw3_manned')); w.p2.fire = 0; w.look(OPEN); w.tick(0.1); w.tap(); w.tick(5); check('a press does', w.mine().length === 1 && w.near(w.mine()[0], OPEN)); clean(w);
});
scene('The big gun: the ramp', () => {
  const w = ride({ start: 'hamburg_garage_pre_ramp' }); w.look(OPEN); w.p2.fire = 1; w.p2.ads = 1; w.tick(4); const aim = V(9000, 0, 300); w.raise('prep_garage_ramp'); w.start(AI, 'stop_turret_attack_think_hamburg', w.abrams); w.engine.setturrettargetvec(w.abrams, aim); w.fired.length = 0; w.tick(6);
  check('the mission turns the gun, and it is silent', w.abrams.aim.v === aim && !w.mine().length); check('he has everything back', !own(w), own(w));
  w.raise('ramp_crash'); w.p1.link = null; w.tick(0.5); w.abrams.f.delete('turret_mini'); w.level.f.set('player_tank', undefined); w.abrams.gone = 1; w.p1.f.set('origin', V(-7000, 13000, 0)); w.raise('tank_crash_exit'); w.tick(0.5); w.notify(w.level, 'player_on_his_way_out', []); w.tick(4); check('on foot behind the crash as well', !own(w), own(w)); check('and he can be hurt', !w.p2.safe && !w.p1.safe); check('beside player one', T.beside(w)); w.fired.length = 0; w.tap(); check('his key fires his own gun', !w.mine().length && w.p2.armed === 1); clean(w);
});
scene('The big gun: the tank is gone in the middle of it', () => {
  const w = ride(); w.look(OPEN); w.p2.fire = 1; w.tick(3); w.abrams.f.delete('turret_mini'); w.p1.link = null; w.level.f.set('player_tank', undefined); w.tick(3); check('he has everything back', !own(w), own(w)); check('beside player one', T.beside(w)); clean(w);
});
scene('The big gun: player two is down when it begins', () => {
  const w = ride({ mount: 0 }), t = w.t90([4000, -900, 0]); w.tick(2); w.hurt(w.p2); w.tick(0.5); check('(down)', !!w.down(w.p2)); w.mount(); w.tick(0.3); check('no gun for him yet', !w.cross().length); w.tick(3); check('he is helped up and sits at it', !w.down(w.p2) && w.cross().length === 1 && !w.p2.armed); w.tick(30); check('the crew did its work', gone(t)); clean(w);
});
scene('The big gun: he goes down at it after all', () => {
  const w = ride(), t = w.t90([4000, -900, 0]); w.look(OPEN); w.p2.fire = 1; w.tick(3); w.p2.safe = 0; w.hurt(w.p2); w.tick(0.5); check('(down)', !!w.down(w.p2)); check('the crew has the gun', !w.abrams.f.has('cw3_manned') && w.abrams.f.get('script_turret') === 1 && !w.cross().length); w.tick(30); check('and the mission goes on', gone(t));
});
scene('The big gun: the mission fails in it', () => {
  const w = ride(); w.look(OPEN); w.p2.fire = 1; w.tick(3); w.start('maps/_cw3', 'mission_over', w.level, ['a test', 'This is why.']); w.tick(2); check('the reason stands there, without the cross', w.line() === 'This is why.' && !w.cross().length, w.line()); w.fired.length = 0; w.tick(10); check('and no shell comes any more', !w.mine().length); clean(w);
});
scene('The big gun: at every start point', () => {
  const wrong = [], errors = [];
  for (const start of ['tank_path_bridge', 'tank_path_blackout', 'hamburg_garage', 'hamburg_garage_post_entrance', 'hamburg_garage_pre_ramp', 'hamburg_garage_ramp']) { const w = ride({ start }); w.look(OPEN); w.p2.fire = 1; w.tick(4); if (w.mine().length !== 1 || !w.near(w.mine()[0], OPEN)) wrong.push(start); errors.push(...w.errors); }
  for (const start of ['ride_in', 'beach_landing', 'hot_buildings', 'tank_path_pre_bridge', 'hamburg_end_ramp', 'hamburg_end_street', 'hamburg_end_streetcorner', 'hamburg_end_nest', 'hamburg_end_ambush', 'hamburg_end']) { const w = ride({ start, mount: 0 }); w.raise('over_hovercrafts'); if (start.startsWith('hamburg_end')) w.level.f.set('player_tank', undefined); w.start(AI, 'stop_turret_attack_think_hamburg', w.abrams); w.look(OPEN); w.p2.fire = 1; w.tick(4); if (w.mine().length || w.cross().length || w.p2.armed !== 1 || w.line()) wrong.push(start); errors.push(...w.errors); }
  check('on the tank he has it, before and behind his own gun', !wrong.length, wrong.join()); check('no script error in any', !errors.length, errors.slice(0, 3).join(' | '));
});
scene('The big gun: a checkpoint while he fires', () => {
  const w = ride(); w.look(OPEN); w.p2.fire = 1; w.tick(3); check('nothing about him forbids one', w.ask('maps/_autosave', 'autosaveammocheck', w.p2) === 1 && w.ask('maps/_autosave', 'autosaveplayercheck', w.p2, 1) === 1); clean(w);
});
done();
