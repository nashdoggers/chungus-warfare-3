'use strict';
// Iron Lady (paris_ac130) with two people: the three tanks at the bridge. Two gunners shoot at them, the first hit brings both down, and on the ground two tanks
// are left for the Javelin. Played with the mission's own scripts: player one's gun, the look at each shell, the fall, the hunt for the last two. The rest of
// the mission: prague-gunship.js.
const T = require('../standin.js'), { Obj, Arr, V, list, text, check, scene, clean, done, rad } = T;
T.zones.push('patch_paris_ac130.ff', 'paris_ac130.ff');
const SZ = 'maps/paris_ac130_slamzoom', AC = 'vehicle_scripts/_ac130', D = o => o.f.get('origin'), arr = o => { const a = new Arr(); for (const [k, v] of Object.entries(o)) a.m.set(k, v); return a; };
const FLAGS = 'slamzoom_complete FLAG_courtyard_slamzoom_out_finished player_on_board_littlebird player_on_dshk_turret FLAG_ac130_player_in_ac130 FLAG_ac130_clear_to_engage FLAG_ac130_change_weapons_enabled FLAG_ac130_change_vision_enabled bridge_tanks_spawned player_shot_tank humvee_crashed player_has_javelin 2_tanks_left 1_tank_left all_tanks_destroyed'.split(' ');
const TANKS = [[-20797, 11464], [-19108, 9913], [-17596, 8248]], PLANE = [-19000, 3000, 6000]; // the tanks: the level file's places. The gunship: STAND-IN
const FLIGHT = 1000, NAMES = ['ac130_105mm_alt2', 'ac130_40mm_alt2', 'ac130_25mm_alt2']; // a shell's way down, in ms. GUESS
const minus = (a, b) => a.map((x, i) => x - b[i]), size = a => Math.hypot(...a);
const forward = a => { const [p, y] = a.v.map(x => x * rad); return [Math.cos(p) * Math.cos(y), Math.cos(p) * Math.sin(y), -Math.sin(p)]; }, angles = v => V(Math.atan2(-v[2], Math.hypot(v[0], v[1])) / rad, Math.atan2(v[1], v[0]) / rad, 0);
const ground = (a, b) => { const k = a[2] > 0 && b[2] < 0 ? a[2] / (a[2] - b[2]) : 1; return a.map((x, i) => x + (b[i] - x) * k); }; // the ground is at 0

// first: whose gun is asked first in a step
function bridge({ first = 'p2' } = {}) {
  const w = T.playedGame({ script: 'paris_ac130', start: 'start_bridge', mission: w => {
    const E = w.engine, L = w.level.f; Object.assign(w, { shells: [], tanks: [], javelins: [], targets: new Set(), falls: 0 }); // falls: how often the mission opens the car for one
    const gun = (weapon, overlay) => { const s = new Obj('struct'); s.f.set('weapon', weapon); s.f.set('name', weapon); s.f.set('overlay', overlay); s.f.set('_id_5c3a', 0); s.f.set('_id_5c3b', 0); s.f.set('shader_width', 256); s.f.set('shader_height', 256); return s; }, nop = () => { };
    for (const n of 'setshader playfxontag playfx playloopsound stoploopsound playrumbleonentity shellshock stopshellshock thermalvisionon thermalvisionoff setblurforplayer visionsetnakedforplayer visionsetthermalforplayer lerpfov lerpviewangleclamp earthquake playrumblelooponentity stoprumble'.split(' ')) E[n] = nop;
    Object.assign(E, {
      getentarray: ((old) => (_, v, k) => v === 'bridge_tanks' ? list(w.tanks.filter(t => !t.gone)) : v === 'bridge_javelin' ? list(w.javelins) : v === 'script_model' ? list(w.spawned.filter(o => !o.gone && o.kind === v)) : old(_, v, k))(E.getentarray),
      isspawner: () => 0, getdvarint: ((old) => (s, n, v) => n === 'mission_fail_enabled' ? v : old ? old(s, n, v) : v)(E.getdvarint), gettagangles: s => s.f.get('angles') || V(0, 0, 0), attackbuttonpressed: s => s.fire || 0, getnormalizedmovement: () => V(0, 0, 0), setviewmodel(s, m) { s.hands = m; },
      getplayerangles: s => s.target ? angles(minus(D(s.target).v, E.geteye(s).v)) : V(0, 0, 0), anglestoforward: (_, a) => V(...forward(a)), lengthsquared: (_, a) => size(a.v) ** 2, squared: (_, x) => x * x, vectornormalize: (_, a) => V(...a.v.map(x => x / (size(a.v) || 1))),
      bullettrace: (_, a, b) => arr({ position: V(...ground(a.v, b.v)), fraction: 1, surfacetype: 'dirt' }),
      magicbullet(_, n, a, b) { const s = new Obj('shell'); s.f.set('origin', a); s.f.set('angles', angles(minus(b.v, a.v))); w.shells.push({ s, n, to: b.v, at: w.time }); return s; },
      hideviewmodel(s) { s.gunhidden = 1; }, showviewmodel(s) { s.gunhidden = 0; }, target_set(s) { w.targets.add(s); }, target_remove(s) { w.targets.delete(s); }, target_istarget: s => +w.targets.has(s),
      moveto(s, at, seconds) { s.moving = { at, t: w.time + seconds * 1000 }; if (s === w.clip && at.v[2] < 0) w.falls++; }, kill(s) { if (s.dead) return; s.dead = 1; s.f.set('health', 0); w.notify(s, 'death', []); },
      playerlinktodelta(s, o) { s.link = o; s.f.set('origin', D(o)); }, linkto(s, o) { s.link = o; },
    });
    for (const n of FLAGS) w.start('common_scripts/utility', 'flag_init', w.level, [n]);
    // the screen of the gunship: prague-gunship.js looks at it
    Object.assign(E, { setvalue: nop, moveovertime: nop, target_getarray: () => list([...w.targets]), target_showtoplayer: nop, target_hidefromplayer: nop, playlocalsound: nop, isarray: (_, x) => +!!(x && x.m && !x.f) });
    for (const [k, v] of Object.entries({ huditem: arr({}), ac130_hud_mode_fontscale: 2.5, ac130_hud_misc_fontscale: 2, ac130_hud_weapon_fontscale: 1.5, ac130_hud_data_fontscale: 1, ac130_thermal_grain: 0.15, ac130_enhanced_grain: 0.15 })) L.set(k, v);
    const plane = new Obj('plane'); plane.f.set('origin', V(...PLANE)); w.plane = plane;
    for (const [k, v] of Object.entries({ ac130_default_fov: 65, ac130_current_fov: 55, ac130_current_right_arc: 0, ac130_current_left_arc: 0, ac130_thermal_shock: 'ac130', ac130_enhanced_shock: 'ac130_enhanced', ac130_thermal_blur: 0, ac130_enhanced_blur: 0, ac130_thermal_vision_set: 'a', ac130_enhanced_vision_set: 'b',
      ac130_weapon: list(NAMES.map(n => gun(n, 'r'))), ac130_player_view_controller: plane, coop_ac130_vehicle: plane, _id_5c10: plane, ac130player: w.p1, current_weapon: NAMES[1], ac130_weapon_tag_offset: arr({ forward: 0, up: 0, right: 0 }),
      weapon_enemy_close_distance: arr(Object.fromEntries(NAMES.map(n => [n, 1]))), weapon_cooldown_active: arr(Object.fromEntries(NAMES.map(n => [n, 0]))), _id_5c1b: arr(Object.fromEntries(NAMES.map(n => [n, 0]))), _id_5c1a: arr(Object.fromEntries(NAMES.map(n => [n, n.includes('40') ? 0.45 : 0]))),
      weapon_enemy_near_death_distance: arr({ [NAMES[0]]: 1, [NAMES[1]]: 12, [NAMES[2]]: 75 }), _id_5c21: arr({ [NAMES[0]]: 1, [NAMES[1]]: 12, [NAMES[2]]: 75 }), weapon_ready_to_fire: arr({ [NAMES[0]]: 5.95, [NAMES[1]]: 3.5, [NAMES[2]]: 2.5 }) })) L.set(k, v);
    const place = at => { const o = new Obj('struct'); o.f.set('origin', V(...at)); o.f.set('angles', V(0, 0, 0)); return o; }, car = [-21500, 12500, 0]; w.clip = place(car); w.clip.kind = 'script_brushmodel'; w.ents.hummer_exit_clip = w.clip; w.ents.hummer_exit = place(car);
    L.set('struct_class_names', arr({ targetname: arr(Object.fromEntries('crash_fire new_player_start player_bridge_start'.split(' ').map(n => [n, list([place(car)])]))) }));
    L.set('_effect', arr(Object.fromEntries('FX_ac130_coop_muzzleflash_105mm FX_ac130_coop_muzzleflash_40mm FX_ac130_coop_muzzleflash_25mm FX_gaz_on_fire FX_t72_death_explosion FX_cloud_single'.split(' ').map((n, i) => [n, i + 1]))));
    for (const p of [w.p1, w.p2]) p.f.set('ignoreme', 0);
    L.set('start_point', 'start_bridge'); w.thread(w.fn('maps/_cw3_paris_ac130', 'main'), w.level, []);
  } });
  w.raise = n => w.start('common_scripts/utility', 'flag_set', w.level, [n]); w.says = t => w.log.filter(l => l.includes(t)).length;
  const { p1, p2 } = w, E = w.engine;
  w.move = () => {
    for (const o of [w.clip, ...w.spawned]) if (o.moving && w.time >= o.moving.t) { o.f.set('origin', o.moving.at); o.moving = null; w.notify(o, 'movedone', []); }
    for (const p of [p1, p2]) { if (p.link && p.link.gone) p.link = null; if (p.link) p.f.set('origin', D(p.link)); } for (const o of w.spawned) if (o.link && !o.gone) o.f.set('origin', D(o.link)); };
  for (const [i, at] of TANKS.entries()) { const t = new Obj('tank' + (i + 1)); t.f.set('origin', V(...at, 0)); t.f.set('code_classname', 'script_vehicle'); t.f.set('health', 21000); t.f.set('deathfx_ent', new Obj('smoke')); w.tanks.push(t); }
  p1.link = w.plane; E.takeallweapons(p1); E.enableinvulnerability(p1);
  if (first === 'p1') w.start(AC, 'weapon_fire', w.level, []);
  w.raise('FLAG_ac130_player_in_ac130'); w.raise('FLAG_ac130_clear_to_engage'); w.tick(1);
  if (first === 'p2') w.start(AC, 'weapon_fire', w.level, []);
  // what a shell does when it lands: a tank with the mission's low health dies, one that stands there as before only if it is a shell of those that kill
  w.each = () => { for (const x of w.shells) if (!x.done && !x.s.gone && w.time - x.at >= FLIGHT) { x.done = 1; for (const t of w.tanks) if (!t.dead && !t.gone && size(minus(D(t).v, x.to)) < 200 && (x.kills || t.f.get('health') === 10000)) E.kill(t); } };
  w.go = seconds => w.tick(seconds, w.each);
  w.crash = () => { w.raise('humvee_crashed'); w.start(SZ, 'mission_fail_timer', w.level, [45, 'player_shot_tank']); for (const t of w.tanks) w.start(SZ, 'did_player_shoot_me', t, []); w.start(SZ, 'setup_javelin_objectives', w.level, []); w.settle(); };
  w.shoot = (p, tank) => { p.target = tank; p.fire = 1; }; w.hold = () => { p1.fire = p2.fire = 0; }; return w;
}
const left = w => w.tanks.filter(t => !t.dead).length, ours = w => w.errors.filter(e => /_cw3/.test(e)), failed = w => !!w.level.f.get('missionfailed');
// On the ground: whoever has the Javelin fires at what the mission shows him as a target, every three seconds. Says what is wrong at the end, if anything is.
function hunt(w, who = 'p1') {
  w.raise('player_has_javelin');
  for (let i = 0; i < 20 && !w.flag('all_tanks_destroyed'); i++) { w.go(3); for (const t of w.targets) if (!t.dead) { w.notify(t, 'damage', [500, w[who], , , , , , , , 'javelin']); w.settle(); break; } }
  const was = left(w); w.go(5); return failed(w) ? 'the mission fails' : !w.flag('all_tanks_destroyed') ? `the mission waits for ever, ${was} tanks left, ${w.targets.size} of them a target` : was ? was + ' tanks left' : '';
}
const step = (w, n) => w.go(n * 0.05), none = new Obj('street'); none.f.set('origin', V(-19000, 6000, 0));

for (const who of ['p2', 'p1']) scene(`At the bridge: player ${who === 'p2' ? 'two' : 'one'} hits a tank`, () => {
  const w = bridge(); w.crash(); w.shoot(w.p1, none); w.shoot(w.p2, none); w.go(3); check('(shells into the street change nothing, both go on)', w.falls === 0 && w.shells.length > 8 && !!w.flag('FLAG_ac130_clear_to_engage'), `${w.falls} ${w.shells.length}`);
  w.hold(); w.go(1); w.shoot(w[who], w.tanks[1]); w.go(4); w.hold(); check('one fall, two tanks are left', w.falls === 1 && left(w) === 2 && !!w.flag('2_tanks_left'), `${w.falls} falls, ${left(w)} tanks`);
  check('both are on the ground and armed', !w.p1.link && !w.p2.link && w.p2.armed && w.p2.held === 'm4m203_reflex', `${w.p2.held}`); const bad = hunt(w, who); check('his Javelin ends both, the mission goes on', !bad, bad); check('no error in our script', !ours(w).length, ours(w).slice(0, 3).join(' / '));
});

// The mission stops player one's gun 0.15 seconds after the hit. Every way to hit two tanks in that time: who comes first, by how many steps, whose gun is asked first in a step.
for (const [a, b] of [['p1', 'p2'], ['p2', 'p1']]) scene(`At the bridge: each at his own tank, player ${a === 'p1' ? 'one' : 'two'} a moment earlier`, () => {
  const twice = [], stuck = [], errors = [];
  for (const first of ['p1', 'p2']) for (let gap = 0; gap < 5; gap++) for (const [i, k] of [[0, 1], [1, 2], [2, 0]]) {
    const w = bridge({ first }), name = `${gap} steps, tanks ${i + 1} and ${k + 1}`; w.crash(); w.go(1); w.shoot(w[a], w.tanks[i]); step(w, gap); w.shoot(w[b], w.tanks[k]); w.go(1); w.hold(); w.go(3);
    if (w.falls !== 1 || left(w) !== 2) twice.push(`${name}: ${w.falls} falls, ${left(w)} tanks`); const bad = hunt(w); if (bad) stuck.push(`${name}: ${bad}`); errors.push(...ours(w));
  }
  check('one fall and two tanks left, in all 30 cases', !twice.length, `${twice.length} not, e.g. ${twice[0]}`); check('and the mission goes on', !stuck.length, `${stuck.length} not, e.g. ${stuck[0]}`); check('no error in our script', !errors.length, errors.slice(0, 3).join(' / '));
});

// Shells that were fired before the tanks could be hurt, and land after. Whether one destroys a tank in the game is a GUESS.
const late = (w, who, tank) => { w.shoot(w[who], tank); step(w, 2); w.hold(); for (const x of w.shells) x.kills = 1; };
for (const n of [1, 2]) scene(`At the bridge: ${n === 1 ? 'a late shell of player two destroys a second tank' : 'late shells of both destroy the other two'}`, () => {
  const w = bridge(); late(w, 'p2', w.tanks[2]); if (n === 2) late(w, 'p1', w.tanks[0]); w.crash(); step(w, 3); w.shoot(w.p1, w.tanks[1]); w.go(5); w.hold(); check(`(${2 - n} left, one fall)`, left(w) === 2 - n && w.falls === 1, `${left(w)} ${w.falls}`);
  const bad = hunt(w, 'p2'); check('the mission goes on', !bad, bad); check('no error in our script', !ours(w).length, ours(w).slice(0, 3).join(' / '));
});
scene('At the bridge: the first hit is on a wreck', () => {
  const w = bridge(); late(w, 'p2', w.tanks[0]); w.crash(); w.go(1.5); check('(a late shell has destroyed it, nobody fell)', left(w) === 2 && !w.falls); w.shoot(w.p1, w.tanks[0]); w.go(4); w.hold(); check('(they fall)', w.falls === 1 && !!w.flag('slamzoom_complete'));
  w.go(50); check('the mission does not fail later', !failed(w)); const bad = hunt(w); check('and goes on', !bad, bad); check('no error in our script', !ours(w).length, ours(w).slice(0, 3).join(' / '));
});
// In the air: the mission's tanks and armoured cars die only when the mission hears of a hit, and of the shells that land in one step it hears only the first (the engine
// tells player one about each without letting a script run in between: OBSERVED in the exe; that the others get lost: DERIVED, and so it is in the stand-in).
// ways: how the landed shells of a step are ordered in the engine. The tank hears with the mission's own function; it makes a sound with each hit it counts.
const MC = 'maps/paris_ac130_code';
function air({ gun1 = 2, gun2 = 1, last = false } = {}) {
  const w = bridge(), E = w.engine, tank = w.tanks[1]; w.counted = 0; w.landed = 0;
  E.playsound = (s, n) => { if (/exp_ac130_(40|105)mm_metal/.test(n)) w.counted++; }; E.dodamage = s => E.kill(s); E.stopfxontag = () => { }; E.getdvarfloat = () => 0;
  w.level.f.get('_effect').m.set('FX_t72_damaged_smoke', 9); tank.f.set('shots_to_kill_40mm', 1000); tank.f.set('health', 9999); for (const n of ['FLAG_t72_killed_by_40mm', 'FLAG_t72_killed_by_105mm']) w.start('maps/_utility', 'ent_flag_init', tank, [n]);
  w.start(MC, 'enemy_t72_monitor_ac130_fire', tank, []); w.level.f.set('current_weapon', NAMES[gun1]); w.p2.f.set('cw3_gun', gun2);
  w.each = () => { const now = w.shells.filter(x => !x.done && w.time - x.at >= FLIGHT); if (last) now.reverse(); for (const x of now) { x.done = 1; const at = V(...x.to); if (!x.n.includes('25') && size(minus(D(tank).v, x.to)) < 128) w.landed++; w.notify(x.s, 'explode', [at]); w.notify(w.p1, 'projectile_impact', [x.n, at, 500]); } };
  return w;
}
scene('In the air: one gunner holds the 25 mm gun, the other one hits a tank with the 40 mm gun', () => {
  const wrong = [], errors = []; let all = 0, told = 0;
  for (const last of [false, true]) for (const who of ['p1', 'p2']) {
    const w = air({ last, gun1: who === 'p1' ? 2 : 1, gun2: who === 'p1' ? 1 : 2 }), big = who === 'p1' ? 'p2' : 'p1'; w.shoot(w[who], none); step(w, 3); w.shoot(w[big], w.tanks[1]); w.go(20); w.hold(); w.go(2);
    if (w.counted !== w.landed || w.landed < 15) wrong.push(`${who} holds the 25 mm, ${w.landed} hits, the mission counts ${w.counted}`); all += w.landed; told += w.says('a hit went unheard'); errors.push(...ours(w)); }
  check('the mission counts every hit, and each once', !wrong.length, wrong.join(' / ')); check(`(of ${all} hits it would have missed ${told})`, told > 5, `${told}`); check('no error in our script', !errors.length, errors.slice(0, 3).join(' / '));
});
scene('In the air: a direct hit of the 105 mm gun while the other one holds the 25 mm gun', () => {
  const alive = []; for (const last of [false, true]) for (let n = 0; n < 6; n++) { const w = air({ last, gun2: 0 }); w.shoot(w.p1, none); step(w, 10 + n); w.shoot(w.p2, w.tanks[1]); step(w, 1); w.p2.fire = 0; w.go(2); if (!w.tanks[1].dead) alive.push(`${last ? 'last' : 'first'} ${n}`); }
  check('destroys the tank, in all 12 cases', !alive.length, `${alive.length} times it does not: ${alive.join(', ')}`);
});
scene('In the air: both hold the 40 mm gun and hit the same spot', () => {
  const wrong = []; let told = 0; for (const last of [false, true]) { const w = air({ last, gun1: 1, gun2: 1 }); w.shoot(w.p1, w.tanks[1]); w.shoot(w.p2, w.tanks[1]); w.go(20); w.hold(); w.go(2); if (w.counted !== w.landed || w.landed < 30 || ours(w).length) wrong.push(`${w.landed} hits, the mission counts ${w.counted} ${ours(w)[0] || ''}`); told += w.says('a hit went unheard'); }
  check('the mission counts both, also when they land in the same step', !wrong.length && told > 1, `${wrong.join(' / ')}, told again ${told}`);
});
scene('In the air: three big shells and a small one land in the same step', () => {
  for (const last of [false, true]) { const w = air({ last }); w.go(0.5); const E = w.engine, at = D(w.tanks[1]).v; for (const [i, n] of [NAMES[2], NAMES[1], NAMES[1], NAMES[1]].entries()) { const s = E.magicbullet(undefined, n, D(w.plane), V(at[0] + i * 8, at[1], 0)); w.notify(w.p1, 'missile_fire', [s, n]); w.settle(); } w.go(3); check(`all three count (the small one is told ${last ? 'last' : 'first'})`, w.counted === 3, `${w.counted}`); }
  const w = air(); w.go(0.5); w.notify(w.p1, 'missile_fire', [w.engine.magicbullet(undefined, 'javelin', D(w.plane), D(w.tanks[0])), 'javelin']); w.notify(w.p1, 'missile_fire', [undefined, NAMES[0]]); w.settle(); w.go(3); check('a shell of another weapon or one that does not exist: nothing is told', !w.says('a hit went unheard') && !ours(w).length, ours(w)[0]);
});
// Shells on houses. The mission counts them for one gunner with these functions of its own: a third of the limit for a 105 mm shell, a seventh for a 40 mm one, less for each
// enemy who dies, nothing after 6 seconds without a change. That a shell explodes and the house feels it in the same step: DERIVED, so both orders are tried.
// early: the mission starts its count before it switches it on (from the beginning), or in the same step after it (from the later start points).
// carFirst: the enemies who die are there before the count starts, so in each step the mission looks at them first.
function houses({ early = true, feltFirst = false, carFirst = false } = {}) {
  const w = air(), E = w.engine, L = w.level.f, house = new Obj('trigger'), AT = [-19000, 6000, 0]; house.f.set('origin', V(...AT)); L.set('mission_fail_points', 0); L.set('max_mission_fail_points', 1000);
  for (const n of ['FLAG_building_trigger_mission_failed_on', 'FLAG_chase_started']) w.start('common_scripts/utility', 'flag_init', w.level, [n]);
  const counts = () => { w.start(MC, 'building_trigger_mission_failed', house, []); w.start(MC, 'monitor_mission_fail_points', w.level, []); }, on = () => w.raise('FLAG_building_trigger_mission_failed_on');
  const enemy = what => { const o = new Obj(what), alive = E.isalive; E.isalive = (s, p) => (p === o ? +!o.dead : alive(s, p)); w.start(MC, what === 'man' ? 'monitor_ai_mission_fail_points' : 'monitor_vehicle_mission_fail_points', o, []); return o; }, there = carFirst ? { car: enemy('car'), man: enemy('man') } : {};
  w.tick(0.5); if (early) { counts(); w.tick(1); on(); } else { on(); counts(); } w.tick(0.5);
  w.each = () => { for (const x of w.shells.filter(x => !x.done && w.time - x.at >= FLIGHT)) { x.done = 1; const at = V(...x.to), felt = () => { if (size(minus(AT, x.to)) < 200) w.notify(house, 'damage', [x.n.includes('105') ? 1000 : 400, w.p1, V(0, 0, -1), at, 'MOD_PROJECTILE']); };
    if (feltFirst) felt(); w.notify(x.s, 'explode', [at]); w.notify(w.p1, 'projectile_impact', [x.n, at, 500]); if (!feltFirst) felt(); } };
  // gun: 0 the 105 mm one, 1 the 40 mm one. Player one's shells come from the engine, player two's from our script.
  w.at = (who, gun = 0, to = AT) => { const o = new Obj('spot'); o.f.set('origin', V(...to)); if (who === 'p2') { w.p2.target = o; w.p2.f.set('cw3_gun', gun); w.start('maps/_cw3_paris_ac130', 'fire', w.p2, []); } else w.notify(w.p1, 'missile_fire', [E.magicbullet(undefined, NAMES[gun], D(w.plane), V(...to)), NAMES[gun]]); w.settle(); };
  w.dies = what => { const o = there[what] || enemy(what); w.go(0.1); o.dead = 1; w.go(0.1); };
  w.read = () => [w.p1, w.p2].map(p => p.f.get('cw3_says')).join(' / '); return w;
}
const EVERY = [{}, { early: false }, { feltFirst: true, carFirst: true }, { early: false, carFirst: true }], each_way = (what, fn) => { const wrong = []; for (const way of EVERY) { const w = houses(way), bad = fn(w) || ours(w)[0]; if (bad) wrong.push(JSON.stringify(way) + ' ' + bad); } check(what, !wrong.length, wrong.slice(0, 2).join(' / ')); };
const shells = (w, who, n, gun = 0) => { for (let i = 0; i < n; i++) { for (const p of who) w.at(p, gun); w.go(0.4); } w.go(1.2); };
const WORDS = 'Too many shells hit the houses.';
scene('Shells on houses: one gunner alone, as the mission has it', () => {
  for (const [who, name] of [['p1', 'player0'], ['p2', 'player1']]) for (const [gun, last] of [[0, 3], [1, 7]])
    each_way(`player ${who === 'p1' ? 'one' : 'two'}: ${last - 1} shells of ${gun ? 40 : 105} mm are forgiven, the next one is not`, w => { shells(w, [who], last - 1, gun); if (failed(w)) return 'too early'; shells(w, [who], 1, gun); return !failed(w) ? 'never' : !w.says(name + ' hit too many houses') ? 'the wrong gunner' : w.read() !== WORDS + ' / ' + WORDS ? w.read() : ''; });
});
scene('Shells on houses: two gunners do not reach the limit sooner than one', () => {
  each_way('two big shells of each are forgiven, one after the other', w => { shells(w, ['p1'], 2); w.go(0.2); shells(w, ['p2'], 2); return failed(w) ? 'it fails' : ''; });
  // the mission hears only one of the two, as with the tanks: half of it for each
  each_way('five of each in the same step too, the sixth pair is not', w => { shells(w, ['p1', 'p2'], 5); if (failed(w)) return 'too early'; shells(w, ['p1', 'p2'], 1); return failed(w) ? '' : 'never'; });
  each_way('six of 40 mm of each too', w => { shells(w, ['p1', 'p2'], 6, 1); return failed(w) ? 'it fails' : ''; });
  each_way('the shells of one into the street change nothing for the other', w => { for (let i = 0; i < 2; i++) { w.at('p1', 0); w.go(0.2); w.at('p2', 0, [-25000, 0, 0]); w.go(0.5); } w.go(1); if (failed(w)) return 'too early'; w.at('p1', 0); w.go(1.2); return failed(w) && w.says('player0 hit too many houses') ? '' : 'never'; });
});
scene('Shells on houses: what makes the count smaller', () => {
  each_way('after six seconds it starts again, for each by his own clock', w => { shells(w, ['p1'], 2); w.go(2); shells(w, ['p2'], 1); w.go(3); shells(w, ['p1'], 2); if (failed(w)) return 'it fails'; shells(w, ['p1'], 1); return failed(w) ? '' : 'never'; });
  each_way('a car that dies counts for both', w => { shells(w, ['p1'], 2); shells(w, ['p2'], 2); w.dies('car'); w.at('p1'); w.go(0.2); w.at('p2'); w.go(1.2); if (failed(w)) return 'it fails'; w.at('p2'); w.go(1.2); return failed(w) ? '' : 'never'; });
  each_way('it does not get below nothing', w => { w.dies('car'); w.dies('man'); shells(w, ['p1'], 3); return failed(w) ? '' : 'the dead are saved up'; });
  each_way('from the last drive on nobody counts, as before', w => { w.raise('FLAG_chase_started'); w.go(0.2); w.level.f.set('mission_fail_points', 5); w.go(1); return w.level.f.get('mission_fail_points') === 5 ? '' : 'ours goes on'; });
});
done();
