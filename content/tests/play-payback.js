'use strict';
// Return to Sender (payback) with player two ahead, behind or on the ground: the places where the mission counts on one man. The mission's own
// functions run here (maps/payback_rescue, maps/payback_1_script_c and _d), with its zones where they are in the map. Everything is flat.
const T = require('../standin.js'), { parse, Obj, Arr, V, trees, check, scene, clean, done } = T;
T.zones.push('payback.ff', 'sp_payback.ff');
trees.set('maps/_audio', parse('aud_send_msg( message, more )\n{\n}\n')); // no sound here

// name, flag, from x, y, to x, y of the map
const KILL = 'rescue_kill_nikolai', WARN = 'rescue_player_warn';
const ZONES = [
  [KILL, , 328, -5440, 1528, -5376], [KILL, , 390, -8537, 421, -7480], [KILL, , -1304, -8512, -24, -8464], [KILL, , -1304, -8512, -1256, -7712], [KILL, , -1209, -6775, -440, -6720],
  [WARN, , 456, -5696, 1464, -5632], [WARN, , 280, -8535, 323, -7402], [WARN, , -1144, -8384, -24, -8336], [WARN, , -1144, -8384, -1096, -7712], [WARN, , -1208, -6912, -472, -6864],
  ['carry_warn', 'carry_warn', -1128, -8368, 72, -8336], ['carry_warn', 'carry_warn', -1128, -8368, -1096, -7104], ['carry_warn', 'carry_warn', -1128, -7136, 344, -7104],
  ['carry_kill', 'carry_kill', -1256, -8464, -24, -8432], ['carry_kill', 'carry_kill', -1256, -8464, -1224, -7008], ['carry_kill', 'carry_kill', -1256, -7040, 344, -7008],
  ['Player_Left_Compound_Trigger', 'Player_Left_Compound', -2054, 3548, -1391, 3788],
];
// The street, after the pickup: who is in one of these before Price or Soap makes him leave out a scene. From the map file too.
const HURRY = [
  ['soap_check_anim_ref_2', , 200, -8344, 248, -7696], ['price_check_anim_ref_2', , 304, -8368, 352, -7720], ['soap_check_anim_ref_3', , 728, -8360, 776, -7600], ['price_check_anim_ref_3', , 912, -8352, 944, -7608],
  ['soap_check_anim_ref_4', , 1080, -8232, 1824, -8184], ['price_check_anim_ref_4', , 992, -8432, 1640, -8384], ['soap_check_anim_ref_5', , 848, -9160, 1664, -9112],
];
const FLAGS = ['Player_Left_Compound', 'compound_stair_landing2', 'chopper_in_use_by_player', 'chopper_final_ride', 'player_in_escape_jeep', 'player_in_jeep', 'carry_warn', 'carry_kill', 'slide_started', 'price_at_ridge'];
const WRECK = V(-340, -7900, 0), STORM = V(772, -5100, 0), OUT = V(772, -5950, 0), INSIDE = V(-1600, 4300, 107);

function level(more = {}) {
  const w = T.playedGame({ script: 'sp_payback', template: 'payback', start: 's1_x', mission: w => {
    const E = w.engine, L = w.level.f, far = new Obj('trigger'); far.f.set('origin', V(0, 0, 99999)); far.box = [0, 0, 0, 0]; w.zones = [];
    for (const [name, flag, ...box] of [...ZONES, ...HURRY]) { const o = new Obj('trigger'); o.box = box; o.flag = flag; o.f.set('targetname', name); o.f.set('origin', V((box[0] + box[2]) / 2, (box[1] + box[3]) / 2, 0)); w.zones.push(o); }
    const all = v => w.zones.filter(o => o.f.get('targetname') === v), old = E.getentarray;
    const hurry = w.zones.filter(o => HURRY.some(z => z[0] === o.f.get('targetname'))); for (const o of hurry) w.start('common_scripts/utility', 'trigger_off', o, []); // maps/payback_main 50
    E.getentarray = (_, v, k) => (v === 'street_run_anim_check_triggers' ? T.list(hurry) : all(v).length ? T.list(all(v)) : k === 'classname' && v === 'player' ? old(_, v, k) : k === 'script_noteworthy' && v === 'rescue_contain_player_triggers' ? T.list(w.zones.filter(o => [KILL, WARN].includes(o.f.get('targetname')))) : k === 'classname' && v === 'script_model' ? T.list(w.spawned.filter(o => o.kind === v && !o.gone)) : new Arr());
    E.getent = (_, v) => all(v)[0] || w.ents[v] || far;
    E.distancesquared = (_, a, b) => T.d(a, b) ** 2;
    E.istouching = (p, o) => +inside(w, p, o);
    E.magicbullet = (_, gun) => { w.shots = (w.shots || 0) + 1; }; E.anglestoforward = (_, a) => V(Math.cos(a.v[1] * T.rad), Math.sin(a.v[1] * T.rad), 0);
    w.floor = () => w.ground || 0; w.level.f.set('scr_radio', new Arr()); for (const n of ['payback_pri_wheregoing', 'payback_pri_getbackhere2']) w.level.f.get('scr_radio').m.set(n, n);
    for (const n of FLAGS) w.start('common_scripts/utility', 'flag_init', w.level, [n]);
    if (more.mission) more.mission(w);
    w.thread(w.fn('maps/_cw3_payback', 'main'), w.level, []);
  } });
  w.raise = n => { if (!w.flag(n)) w.start('common_scripts/utility', 'flag_set', w.level, [n]); };
  w.code = (file, name, self = w.level, ...a) => w.thread(w.fn('maps/' + file, name), self, a);
  w.says = t => w.log.some(l => l.includes(t)); w.failed = () => w.facts.includes('missionfailed');
  w.put = (a, b) => { w.p1.f.set('origin', a); w.tick(0.2); if (b) w.p2.f.set('origin', b); w.tick(0.2); };
  const move = w.move; w.move = () => { move(); for (const p of [w.p1, w.p2]) for (const o of w.zones) if (!p.dead && inside(w, p, o)) { w.notify(o, 'trigger', [p]); if (o.flag) w.raise(o.flag); } };
  // on foot, 285 units a second
  w.walk = (p, to, stop = () => false) => { for (let i = 0; i < 600 && !p.dead && !stop(); i++) { const [x, y] = w.org(p).v, dx = to.v[0] - x, dy = to.v[1] - y, n = Math.hypot(dx, dy); if (n < 14.25) break; p.f.set('origin', V(x + dx / n * 14.25, y + dy / n * 14.25, w.ground || 0)); w.tick(0.05); } };
  w.near = () => T.d(w.org(w.p1), w.org(w.p2)) < 130;
  w.tick(1.2); w.move2(); return w;
}
// his body is 30 wide; a zone that is switched off lies 10000 lower
const inside = (w, p, o) => { const [x, y] = w.org(p).v, [x0, y0, x1, y1] = o.box; return o.f.get('origin').v[2] === 0 && x > x0 - 15 && x < x1 + 15 && y > y0 - 15 && y < y1 + 15; };

// ---- the remote gun ----------------------------------------------------------------------------------------
// The mission's own way out of the gun runs; the pictures, sounds and views around it do not.
function gunner() {
  const w = level({ mission: w => {
    const L = w.level.f, heli = w.heli = new Obj('script_vehicle'); heli.f.set('origin', V(9000, 0, 900)); heli.f.set('angles', V(0, 0, 0)); heli.f.set('health', 100); heli.f.set('classname', 'script_vehicle'); L.set('chopper', heli); L.set('chopper_weapon', 'hind_12.7mm');
    w.engine.isalive = (_, p) => +(p instanceof Obj && !p.dead && !p.gone && p.f.get('health') > 0); w.engine.getvehiclenode = () => { const n = new Obj('node'); n.f.set('origin', V(0, 0, 900)); n.f.set('angles', V(0, 0, 0)); return n; };
    for (const n of ['chopper_fog_brushes', '_id_65f5', 'createfxent', 'triggerfxarray']) L.set(n, new Arr()); L.set('_id_65f6', 0);
    L.set('_id_65ff', w.engine.spawn(null, 'script_origin', V(0, 0, 0))); L.set('_id_6600', w.engine.spawn(null, 'script_origin', V(0, 0, 0)));
  } });
  const { p1, heli } = w; w.put(V(3000, 4000, 0)); w.level.f.set('_id_6609', w.org(p1)); w.level.f.set('_id_660a', V(0, 90, 0)); p1.f.set('last_weapon', 'm4_hybrid_grunt_optim'); p1.f.set('_id_660c', 'stand'); p1.f.set('took_damage', 0);
  p1.link = heli; p1.f.set('origin', V(9000, 0, 900)); w.raise('chopper_in_use_by_player'); w.tick(1);
  // the mission waits for his key (maps/payback_1_script_d 132 to 138)
  trees.set('maps/cw3_testgun', parse('hold()\n{\n    level.player common_scripts\\utility::waittill_any( "exit_chopper", "chopper_strafe_end" );\n    level notify( "chopper_exit" );\n    common_scripts\\utility::flag_clear( "chopper_in_use_by_player" );\n    level.player thread maps\\payback_1_script_d::_id_660d( level.player.took_damage );\n}\n'));
  w.thread(w.fn('maps/cw3_testgun', 'hold'), w.level, []); return w;
}
scene('The remote gun: player two runs ahead into the house', () => {
  const w = gunner(), { p1, p2 } = w; check('(player one is at the gun)', p1.link === w.heli); w.p2.f.set('origin', V(3520, 4067, 0)); w.raise('compound_stair_landing2'); w.tick(2.9);
  check('player one is back on his feet before the helicopter is taken away', !p1.link && w.flag('chopper_in_use_by_player') === 0 && w.org(p1).v[0] === 3000, String(w.org(p1).v)); w.tick(3); w.heli.gone = 1; w.tick(2);
  check('and has his gun', p1.armed === 1 && !p1.frozen, `armed ${p1.armed}`); check('player two stays where he is', w.org(p2).v[0] === 3520);
});
scene('The remote gun: nobody is at it when they come up', () => { const w = level(); w.put(V(3400, 4000, 0)); w.raise('compound_stair_landing2'); w.tick(3); check('nothing of ours', !w.says('the remote gun ends')); clean(w); });

// ---- the gate of the compound ----------------------------------------------------------------------------------
scene('The compound: player two walks out of the gate', () => {
  const w = level(); w.ground = 107; w.put(INSIDE, V(-1650, 4250, 107)); w.walk(w.p2, V(-1650, 3500, 0), () => w.says('left the compound')); w.tick(0.5); check('the mission goes on', !w.flag('Player_Left_Compound')); check('he is beside player one again', w.near(), String(w.org(w.p2).v)); clean(w);
});
scene('The compound: the same while player one is at the remote gun', () => {
  const w = level(); w.ground = 107; w.put(INSIDE, V(-1650, 4250, 107)); const heli = new Obj('heli'); heli.f.set('origin', V(9000, 0, 900)); w.p1.link = heli; w.raise('chopper_in_use_by_player'); w.tick(1);
  w.walk(w.p2, V(-1650, 3500, 0), () => w.says('left the compound')); w.tick(0.5); check('the mission goes on', !w.flag('Player_Left_Compound')); check('he is inside again', w.org(w.p2).v[1] > 4080, String(w.org(w.p2).v)); clean(w);
});
scene('The compound: player one walks out', () => { const w = level(); w.ground = 107; w.put(INSIDE, V(-1650, 4350, 107)); w.walk(w.p1, V(-1650, 3500, 0), () => w.flag('Player_Left_Compound')); check('as the mission has it', w.flag('Player_Left_Compound') === 1); clean(w); });

scene('The compound: player one stands at the gate himself, whichever way he looks', () => {
  let left = 0, stuck = 0; for (const y of [3806, 3840, 3890]) for (let a = 0; a < 360; a += 45) { const w = level(); w.ground = 107; w.p1.angles = V(0, a, 0); w.put(V(-1650, 4100, 107), V(-1480, 4100, 107)); w.walk(w.p1, V(-1650, y, 107)); w.walk(w.p2, V(-1480, 3500, 0), () => w.says('left the compound')); w.tick(0.5); left += w.flag('Player_Left_Compound'); stuck += w.org(w.p2).v[1] < 3833; }
  check('player two is brought back, but never into the zone', !left && !stuck, `left ${left} still there ${stuck} of 24`);
});

// ---- the wreck -----------------------------------------------------------------------------------------------------
// What the mission does there: the lines are off, the fight is won, the lines count (maps/payback_rescue 90 to 173)
function wreck(one, two) {
  const w = level({ mission: w => { w.level.f.set('nikolai', new Obj('actor')); w.level.f.get('nikolai').f.set('origin', V(-384, -8086, 0)); w.level.f.get('nikolai').f.set('health', 100); w.level.f.set('nikolai_use_trigger', new Obj('trigger')); } });
  w.code('payback_rescue', 'rescue_contain_player_enable', w.level, 0); w.code('payback_util', 'notify_on_trigger', w.level, KILL); w.code('payback_util', 'notify_on_trigger', w.level, WARN); w.lost = () => !!w.flag(KILL);
  w.level.f.set('rescue_init', 1); w.put(one, two); w.tick(0.3);
  w.won = () => { trees.set('maps/cw3_testwon', parse('wait_for_it()\n{\n    level waittill( "all_pre_rescue_enemies_dead" );\n    maps\\payback_rescue::rescue_contain_player_enable( 1 );\n}\n')); w.thread(w.fn('maps/cw3_testwon', 'wait_for_it'), w.level, []); w.tick(0.1); w.notify(w.level, 'all_pre_rescue_enemies_dead', []); w.tick(0.2); };
  return w;
}
for (const [who, a, b] of [['two', OUT, STORM], ['one', STORM, OUT]]) scene(`The wreck: the fight is won while player ${who} is still in the storm`, () => {
  const w = wreck(a, b), late = who === 'two' ? w.p2 : w.p1; w.won(); w.walk(late, V(772, -5600, 0)); check('he comes along and Nikolai lives', !w.lost()); w.walk(late, V(772, -5950, 0)); w.tick(0.5); check('still', !w.lost());
  w.walk(w.p1, V(772, -5300, 0), w.lost); w.tick(0.2); check('who goes back later loses him, as the mission has it', w.lost()); clean(w);
});
scene('The wreck: player two lies on the ground in the storm, player one comes back for him', () => {
  const w = wreck(OUT, STORM); w.tick(2); w.hurt(w.p2); w.tick(1); check('(he is down)', w.down(w.p2)); w.won(); w.walk(w.p1, V(740, -5130, 0)); check('player one reaches him, Nikolai lives', !w.lost() && w.near(), String(w.org(w.p1).v)); clean(w);
});
scene('The wreck: both are there when the fight is won', () => { const w = wreck(OUT, V(820, -5950, 0)); w.won(); check('nothing of ours', !w.says('still in the storm')); w.walk(w.p2, V(772, -5300, 0), () => w.says('wrong way') || w.lost()); w.tick(0.3); check('player two goes back: beside player one, Nikolai lives', !w.lost() && w.near()); clean(w); });
for (const [where, to] of [['east', V(600, -7900, 0)], ['west', V(-1400, -7900, 0)], ['south', V(-340, -8700, 0)]]) scene(`The wreck: player two walks away to the ${where}`, () => {
  const w = wreck(WRECK, V(-290, -7900, 0)); w.won(); w.walk(w.p2, to, () => w.says('wrong way') || w.lost()); w.tick(0.3); check('he is brought back at Price\'s question, Nikolai lives', !w.lost() && w.near(), String(w.org(w.p2).v)); clean(w);
});
scene('The wreck: player one walks away', () => { const w = wreck(WRECK, V(-290, -7900, 0)); w.won(); w.walk(w.p1, V(600, -7900, 0), w.lost); w.tick(0.2); check('Nikolai is lost, as the mission has it', w.lost()); clean(w); });

for (const [where, out] of [['east', V(600, -7900, 0)], ['west', V(-1400, -7900, 0)], ['south', V(-340, -8700, 0)], ['alley', V(-700, -6400, 0)]]) for (const who of ['p1', 'p2']) scene(`The wreck: the fight is won while player ${who[1]} is outside, ${where}`, () => {
  const w = who === 'p1' ? wreck(out, WRECK) : wreck(WRECK, out); w.won(); w.walk(w[who], V(-290, -7900, 0)); w.tick(0.5); check('he comes back and Nikolai lives', !w.lost()); check('both are there', w.near()); w.walk(w.p1, out, w.lost); w.tick(0.2); check('from then on the lines count', w.lost()); clean(w);
});
// Two places that lie behind a line although they are on the wreck's side of it by their numbers. Their only way back crosses it.
const walks = (w, p, way) => { for (const [x, y] of way) w.walk(p, V(x, y, 0), w.lost); w.tick(0.5); };
const ALLEY = [[-300, -5800], [-600, -6100], [-700, -6600], [-700, -6950], [-400, -7300], [-290, -7900]], ROOM = [[-1150, -7560], [-1200, -7660], [-1356, -7690], [-1356, -7900], [-900, -7900], [-290, -7900]];
for (const [where, way, first] of [['the north east end of the alley', ALLEY, [-700, -6400]], ['the room with the window in the west', ROOM, [-1500, -7900]]]) for (const who of ['p1', 'p2']) scene(`The wreck: player ${who[1]} is in ${where}`, () => {
  const start = ([x, y]) => (who === 'p1' ? wreck(V(x, y, 0), WRECK) : wreck(WRECK, V(x, y, 0)));
  let w = start(way[0]); w.won(); walks(w, w[who], way.slice(1)); check('the fight is won meanwhile: he comes back and Nikolai lives', !w.lost() && w.near(), String(w.org(w[who]).v)); w.walk(w.p1, V(600, -7900, 0), w.lost); w.tick(0.2); check('from then on the lines count', w.lost()); clean(w);
  w = start(first); w.won(); walks(w, w[who], way); check('he only passes through it on his way back: the same', !w.lost() && w.near(), String(w.org(w[who]).v)); clean(w);
});
scene('The wreck: both are on the square, next to the wall of the alley, when the fight is won', () => { for (const [x, y] of [[-336, -6280], [-280, -6200], [-250, -6170], [-380, -6500]]) { const w = wreck(V(x, y, 0), V(x + 50, y, 0)); w.won(); check(`${x} ${y}: nothing of ours`, !w.says('stays open')); clean(w); } });
scene('The wreck: both are in the storm when the fight is won, player two goes ahead', () => {
  const w = wreck(STORM, V(820, -5100, 0)); w.won(); w.walk(w.p2, V(772, -5950, 0)); w.tick(0.3); check('nobody pulls him back', w.org(w.p2).v[1] < -5900 && !w.lost(), String(w.org(w.p2).v)); w.walk(w.p1, V(772, -6000, 0)); w.walk(w.p1, V(772, -5300, 0), w.lost); w.tick(0.2); check('and when both have passed it the line counts', w.lost()); clean(w);
});
scene('The wreck: player two comes to the line in the alley, where Price asks nothing', () => { const w = wreck(WRECK, V(-290, -7900, 0)); w.won(); w.p2.f.set('origin', V(-700, -6400, 0)); w.tick(0.2); w.walk(w.p2, V(-700, -7000, 0), () => w.says('wrong way') || w.lost()); w.tick(0.3); check('he is brought back, Nikolai lives', !w.lost() && w.near(), String(w.org(w.p2).v)); clean(w); });
// player one close to a line, player two at the question beside him: every way player one can look
const rim = (one, from, to, more) => { const lost = w => w.lost() || more && w.flag('carry_kill'); let bad = 0, away = 0; for (let a = 0; a < 360; a += 45) { const w = wreck(one, from); w.p1.angles = V(0, a, 0); w.won(); if (more) more(w); w.walk(w.p2, to, () => w.says('wrong way') || lost(w)); w.tick(0.5); bad += +!!lost(w); away += +(Math.abs(w.org(w.p2).v[0]) > 400 || w.org(w.p2).v[1] < -8445 || w.org(w.p2).v[1] > -7000); } return [bad, away]; };
const carried = w => { for (const n of ['soap', 'price']) { const o = new Obj('actor'); o.f.set('origin', V(-300, -8000, 0)); w.level.f.set(n, o); } picked(w); w.tick(0.3); };
scene('Player one stands before a line himself when player two is brought back', () => {
  for (const [where, one, from, to, more] of [['east', V(365, -7900, 0), V(200, -7800, 0), V(600, -7800, 0)], ['south', V(-340, -8440, 0), V(-500, -8250, 0), V(-500, -8700, 0)], ['west', V(-1230, -7900, 0), V(-1000, -7800, 0), V(-1400, -7800, 0)],
    ['south, with Nikolai', V(-340, -8405, 0), V(-500, -8250, 0), V(-500, -8700, 0), carried], ['north, with Nikolai', V(-340, -7070, 0), V(-300, -7300, 0), V(-300, -6800, 0), carried]]) { const [bad, away] = rim(one, from, to, more); check(`${where}: never onto the line, and inside`, !bad && !away, `${bad} on the line, ${away} outside, of 8`); }
});
scene('Player one stands before the question himself: player two is not held there', () => {
  let held = 0, lost = 0, n = 0; for (const [at, dx, dy, more] of [[i => V(260 - i, -7900, 0), -1, 0], [i => V(-600, -8300 + i, 0), 0, 1], [i => V(-1060 + i, -7900, 0), 1, 0], [i => V(-600, -8300 + i, 0), 0, 1, carried], [i => V(-340, -7170 - i, 0), 0, -1, carried]]) for (const i of [0, 20]) for (let a = 0; a < 360; a += 45) {
    const one = at(i), [x, y] = one.v, w = wreck(one, V(x + dx * 60, y + dy * 60, 0)), often = () => w.log.filter(l => l.includes('wrong way')).length; w.p1.angles = V(0, a, 0); w.won(); if (more) more(w); w.p1.f.set('origin', one);
    w.walk(w.p2, V(x - dx * 400, y - dy * 400, 0), () => often() || w.lost()); w.tick(1); n++; held += +(often() !== 1 && often() !== 2); lost += +!!(w.lost() || more && w.flag('carry_kill')); }
  check('moved once or twice, then he is free', !held && !lost, `held ${held}, lost ${lost} of ${n}`);
});
scene('Player one jumps when player two is at the question', () => { const w = wreck(WRECK, V(-290, -7900, 0)); w.won(); w.walk(w.p2, V(200, -7900, 0)); w.p1.f.set('origin', V(-340, -7900, 40)); w.walk(w.p2, V(600, -7900, 0), () => w.lost() || w.says('wrong way')); w.tick(0.2); check('he does not get to the line', !w.lost() && w.org(w.p2).v[0] < 0, String(w.org(w.p2).v)); clean(w); });

// ---- with Nikolai on his back ------------------------------------------------------------------------------------------
function picked(w) { w.notify(w.level, 'rescue_picking_up_nikolai', []); w.engine.disableweapons(w.p1); w.code('payback_rescue', 'carry_warn_and_kill_trigs'); w.code('payback_rescue', 'rescue_contain_player_enable', w.level, 0); w.tick(0.2); }
function running(one = WRECK, two = V(-290, -7900, 0)) {
  const w = wreck(one, two); for (const [n, x] of [['soap', 200], ['price', 250]]) { const o = new Obj('actor'); o.f.set('origin', V(x, -8000, 0)); w.level.f.set(n, o); } w.won(); return w;
}
for (const who of ['p1', 'p2']) scene(`Nikolai is picked up while player ${who[1]} lies on the ground`, () => {
  const w = running(); w.hurt(w[who]); w.tick(1); check('(he is down)', w.down(w[who])); picked(w); w.tick(0.5); check('he gets up at once', !w.down(w[who]) && !w[who].dead); if (who === 'p1') check('without a gun, he carries Nikolai', !w.p1.armed); clean(w);
});
scene('He is helped up at the pickup: the scene goes on as the mission has it', () => {
  const w = running(), E = w.engine, p = w.p1; w.hurt(p); w.tick(1); const rig = E.spawn(null, 'script_origin', V(-384, -8086, 0)); E.enableinvulnerability(p); p.f.set('ignoreme', 1); picked(w); p.link = rig; let mortal = 0, armed = 0;
  w.tick(0.4); for (let i = 0; i < 80; i++) { w.tick(0.05); mortal += +!p.safe; armed += +!!p.armed; } check('nobody can hurt him in it', mortal <= 2, mortal); check('no gun in his hands', !armed, armed); check('the enemies leave him alone, as before', p.f.get('ignoreme') === 1); E.disableinvulnerability(p); p.link = null; w.tick(1); check('after it he can be hurt', !p.safe); clean(w);
});
scene('Player one is helping player two up when he takes Nikolai', () => {
  const w = running(), { p1, p2 } = w; w.hurt(p2); w.tick(1); p1.use = 1; w.notify(w.spawned.find(o => o.link === p2), 'trigger', [p1]); w.settle(); w.tick(0.5); check('(he is at it)', w.down(p2) && !p1.armed, `armed ${p1.armed}`); picked(w); p1.use = 0; w.tick(2); check('player two is up', !w.down(p2)); check('player one has no gun on the way', !p1.armed); clean(w);
});
for (const who of ['p1', 'p2']) scene(`Player ${who[1]} goes down in the street with Nikolai`, () => {
  const w = running(); picked(w); w.code('payback_rescue', 'keep_up_or_die'); w.tick(1); w.hurt(w[who]); w.tick(0.6); check('he is down', w.down(w[who]));
  for (let i = 0; i < 60; i++) { for (const n of ['soap', 'price']) { const o = w.level.f.get(n), [x, y] = o.f.get('origin').v; o.f.set('origin', V(x + 11, y, 0)); } if (!w.down(w.p1)) w.p1.f.set('origin', V(w.org(w.p1).v[0] + 10.7, w.org(w.p1).v[1], 0)); w.tick(0.05); }
  check('he gets up before Price and Soap are too far', !w.down(w[who]) && !w.p1.dead && !w.failed()); if (who === 'p1') { check('without a gun', !w.p1.armed); check('and the enemies do not aim at him, as before', w.p1.f.get('ignoreme') === 1); } w.raise('slide_started'); w.tick(1); clean(w);
});
for (const [where, to] of [['back north', V(-340, -6800, 0)], ['west', V(-1400, -7900, 0)], ['south', V(-340, -8700, 0)]]) scene(`After the pickup player two goes ${where}`, () => {
  const w = running(); picked(w); w.tick(1); w.walk(w.p2, to, () => w.says('wrong way') || w.flag('carry_kill')); w.tick(0.5); check('he is back beside player one, the mission goes on', !w.flag('carry_kill') && !w.failed() && w.near(), String(w.org(w.p2).v)); clean(w);
});
scene('After the pickup player one goes back', () => { const w = running(); picked(w); w.tick(1); w.walk(w.p1, V(-340, -6800, 0), () => w.flag('carry_kill')); w.tick(0.5); check('the mission fails, as it does alone', w.failed()); });
// The scene at the pickup: the mission ties player one to it in the same moment and lets him go at its end
const zones_on = w => { for (const o of w.engine.getentarray(null, 'street_run_anim_check_triggers', 'script_noteworthy').m.values()) w.start('common_scripts/utility', 'trigger_on', o, []); };
function tied(w) { w.code('payback_rescue', 'health_mods'); const rig = w.engine.spawn(null, 'script_origin', V(-384, -8086, 0)); w.engine.enableinvulnerability(w.p1); w.notify(w.level, 'rescue_picking_up_nikolai', []); w.p1.link = rig; w.p1.f.set('origin', V(-384, -8086, 0)); w.engine.disableweapons(w.p1); w.code('payback_rescue', 'carry_warn_and_kill_trigs'); w.code('payback_rescue', 'rescue_contain_player_enable', w.level, 0); }
function let_go(w) { w.engine.disableinvulnerability(w.p1); w.p1.link = null; w.tick(1); }
scene('Nikolai is picked up while player two comes running from the square', () => {
  let failed = 0, left = 0, apart = 0, n = 0; for (const v of [190, 285]) for (let y = -6880; y >= -7160; y -= 20) {
    const w = running(WRECK, V(-340, -6500, 0)); w.p2.f.set('origin', V(-340, y, 0)); w.move(); tied(w); for (let i = 0; i < 80; i++) { if (!w.p2.link) w.p2.f.set('origin', V(-340, w.org(w.p2).v[1] - v / 20, 0)); w.tick(0.05); }
    let_go(w); n++; failed += +w.failed(); left += w.flag('carry_warn') + w.flag('carry_kill'); apart += +!w.near(); }
  check('the mission goes on, both are together', !failed && !apart, `failed ${failed}, apart ${apart} of ${n}`); check('no line has counted yet', !left, left);
  const go = () => { const w = running(WRECK, V(-340, -6500, 0)); w.p2.f.set('origin', V(-340, -7020, 0)); w.move(); tied(w); w.tick(4); let_go(w); return w; };
  let w = go(); w.walk(w.p2, V(-340, -6800, 0), () => w.says('wrong way') || w.failed()); w.tick(0.5); check('later he comes to the question: brought back as always', !w.failed() && w.says('wrong way') && w.near()); clean(w);
  w = go(); w.walk(w.p1, V(-340, -6800, 0), () => w.flag('carry_kill')); w.tick(0.5); check('player one goes back there: the mission fails, as it does alone', w.failed());
});
scene('With Nikolai player two runs ahead of Price and Soap', () => {
  const w = running(), names = HURRY.map(z => z[0]), seen = () => names.filter(n => w.flag(n)).join(), way = [[1300, -7950], [1300, -9300]], go = p => { for (const [x, y] of way) w.walk(p, V(x, y, 0)); w.tick(0.2); };
  for (const n of names) w.code('payback_util', 'notify_on_trigger', w.level, n); w.p2.f.set('origin', V(224, -8000, 0)); zones_on(w); picked(w); w.tick(0.5); check('he already stands in the first zone when they are switched on: it does not count', !seen(), seen()); go(w.p2); check('(he is down the street)', w.org(w.p2).v[1] < -9200, String(w.org(w.p2).v)); check('they play all their scenes and do not leave player one behind', !seen(), seen());
  go(w.p1); check('player one ahead of them: they leave them out, as the mission has it', seen() === names.join(), seen()); clean(w);
});
const TOUGH = { invultime_onshield: 2, invultime_preshield: 2, invultime_postshield: 2, longregentime: 500, playerhealth_regularregendelay: 500, regenrate: 0.1, worthydamageratio: 0.01 };
const tough = (w, p) => Object.keys(TOUGH).filter(k => Math.abs(w[p].f.get('gs').f.get(k) - TOUGH[k]) > 1e-6).join();
for (const who of ['p1', 'p2']) scene(`With Nikolai both are tougher, also after player ${who[1]} was on the ground`, () => {
  let w = running(); w.hurt(w[who]); w.tick(1); check('(he is down)', w.down(w[who])); tied(w); w.tick(1); check('at the pickup', !w.down(w[who]) && !tough(w, 'p1') && !tough(w, 'p2'), `one ${tough(w, 'p1')} two ${tough(w, 'p2')}`); clean(w);
  w = running(); tied(w); w.tick(4); let_go(w); w.hurt(w[who]); w.tick(0.5); check('(he is down)', w.down(w[who])); w.tick(2); check('in the street', !w.down(w[who]) && !tough(w, 'p1') && !tough(w, 'p2'), `one ${tough(w, 'p1')} two ${tough(w, 'p2')}`); clean(w);
});
scene('Player one gets up right at the slope and slides at once', () => {
  let mortal = 0, after = 0; for (const wait of [0.05, 0.2, 0.5, 0.9]) {
    const w = running(); picked(w); w.tick(2); w.hurt(w.p1); for (let i = 0; i < 60 && w.down(w.p1); i++) w.tick(0.05); w.tick(wait); w.engine.enableinvulnerability(w.p1); w.raise('slide_started'); w.tick(0.1); w.p1.link = w.engine.spawn(null, 'script_origin', w.org(w.p1));
    for (let i = 0; i < 116; i++) { w.tick(0.05); mortal += +!w.p1.safe; } let_go(w); after += +!w.p1.safe; }
  check('nobody can hurt him on the way down', mortal <= 4, mortal); check('at its foot the protection ends, as the mission has it', after === 4, after);
});
scene('At the jeep player one lies on the ground, player two steps in', () => {
  const w = level(); w.raise('slide_started'); w.tick(1); w.hurt(w.p1); w.tick(1); check('(he is down)', w.down(w.p1)); w.raise('player_in_escape_jeep'); w.tick(0.3); check('he gets up for the ride', !w.down(w.p1) && !w.p1.dead);
  const p = w.p1; let mortal = 0, armed = 0; for (let i = 0; i < 60; i++) { w.tick(0.05); mortal += +!p.safe; armed += +!!p.armed; } check('no gun while he climbs in', armed <= 4, armed); w.engine.enableweapons(p); w.raise('player_in_jeep'); for (let i = 0; i < 60; i++) { w.tick(0.05); mortal += +!p.safe; } check('nobody can hurt him from there to the end, as in the mission', mortal <= 2 && w.p2.safe, mortal); check('and he has his gun', p.armed === 1); clean(w);
});
done();
