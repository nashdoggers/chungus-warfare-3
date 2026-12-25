'use strict';
// Persona Non Grata (intro) with two people who do not walk side by side: the helicopter over the last street, and the robot. The places and zones are
// those of the map, the mission's own kill rule runs here (maps/intro_code). Without walls; three floors: the street, the house, the shed below it.
const T = require('../standin.js'), { Obj, Arr, V, list, d, text, check, scene, clean, done } = T;
T.zones.push('intro.ff');

const DESK = [-5572.1, 3693.4, -520], YARD = [-5300, 4300, -388], STREET = [-5000, 3400, -260], BEHIND = [-4100, 3600, -260], FIELD = [-9400, 480, -388], SHED = [-5300, 3650, -524];
const inside = v => v[0] > -5644 && v[0] < -5052 && v[1] > 3544 && v[1] < 3880; // the room behind the door, from the level's own brushes
const box = (x0, y0, z0, x1, y1, z1) => o => { const [x, y, z] = o.v; return x + 15 > x0 && x - 15 < x1 && y + 15 > y0 && y - 15 < y1 && z + 50 > z0 && z < z1; };

function level(start = 'maars shed') {
  const w = T.playedGame({ script: 'intro', template: null, start,
    prepare: x => {
      const E = x.engine; x.zones = [];
      const zone = (at, b, f) => { const z = new Obj('trigger'); z.f.set('origin', V(...at)); z.box = box(...b); for (const [k, v] of Object.entries(f)) z.f.set(k, v); x.zones.push(z); return z; };
      x.wayIn = zone([-4288, 3592, -128], [-4304, 3456, -288, -4272, 3728, 32], { classname: 'trigger_multiple_flag_set', script_flag: 'regroup_ending_player_kill', script_flag_true: 'regroup_mi28_5_inposition' });
      zone([-4784, 3344, -232], [-4800, 2928, -352, -4768, 3760, -112], { classname: 'trigger_multiple_flag_set', script_flag: 'regroup_ending_start' });
      zone([-5160, 3560, -256], [-5680, 2944, -592, -4640, 4176, 80], { targetname: 'regroup_ending_player_in_area' }); zone([-4480, 3600, -256], [-4656, 3472, -592, -4304, 3728, 80], { targetname: 'regroup_ending_player_in_area' });
      const ents = E.getentarray;
      Object.assign(E, {
        getentarray: (s, v, k) => (v === 'script_model' ? list(x.spawned.filter(o => !o.gone && o.kind === v)) : x.zones.some(z => z.f.get(k) === v) ? list(x.zones.filter(z => z.f.get(k) === v)) : ents(s, v, k)),
        istouching: (s, z) => +!!(z && z.box && z.box(x.org(s))), playfx: () => undefined, playrumbleonentity: () => undefined, playsound: () => undefined, bullettrace: (_, a, b) => { const t = new Arr(); t.m.set('position', b); return t; },
      });
    },
    mission: x => {
      const L = x.level.f, names = new Arr(), by = new Arr(); names.m.set('targetname', by); for (const k of ['target', 'script_noteworthy', 'script_linkname']) names.m.set(k, new Arr());
      const struct = (name, at, yaw, f = {}) => { const s = new Obj('struct'); s.f.set('targetname', name); s.f.set('origin', V(...at)); s.f.set('angles', V(0, yaw, 0)); for (const [k, v] of Object.entries(f)) s.f.set(k, v); by.m.set(name, list([s])); return s; };
      struct('maars_control_mount_zoom_out', DESK, 180); x.stop = struct('pf12_auto5060', [-6946, 3296, 117], 0, { script_flag_set: 'regroup_mi28_5_inposition' }); L.set('struct_class_names', names);
      const fx = new Arr(), dirt = new Arr(); dirt.m.set('dirt', 1); fx.m.set('mortar', dirt); L.set('_effect', fx);
      x.start('common_scripts/utility', 'flag_init', x.level, ['missionfailed']); x.thread(x.fn('maps/_cw3_intro', 'main'), x.level, []);
      for (const z of x.zones) if (z.f.get('script_flag')) { const f = z.f.get('script_flag'); if (!L.get('flag').m.has(f)) x.start('common_scripts/utility', 'flag_init', x.level, [f]); z.sets = f; } // as maps/_load reads it once, right after main()
      for (const n of ['regroup_mi28_5_inposition', 'maars_control_player_controlling_maars', 'maars_control_uav_complete']) if (!L.get('flag').m.has(n)) x.start('common_scripts/utility', 'flag_init', x.level, [n]);
    },
  });
  w.floor = p => (inside(p.v) && p.v[2] < -392 ? -524 : p.v[0] > -5200 && p.v[1] < 3760 ? -260 : -388);
  w.raise = n => { w.start('common_scripts/utility', 'flag_set', w.level, [n]); w.settle(); };
  w.zoneStep = () => { for (const z of w.zones) if (z.sets && [w.p1, w.p2].some(p => z.box(w.org(p))) && (!z.f.get('script_flag_true') || w.flag(z.f.get('script_flag_true')))) w.raise(z.sets); };
  w.put = (p, at) => p.f.set('origin', V(...at)); w.put(w.p1, STREET); w.put(w.p2, [STREET[0] + 60, STREET[1], STREET[2]]);
  w.says = t => w.log.filter(l => l.includes(t)).length; w.tick(1.2); w.move2(); w.tick(0.5); return w;
}
// Walks in steps of 25, 0.1 s each: 250 units a second, as a player runs.
function walk(w, p, to, each) { const from = w.org(p).v, n = Math.ceil(d(w.org(p), V(...to)) / 25); for (let i = 1; i <= n; i++) { w.put(p, from.map((v, k) => v + (to[k] - v) * i / n)); w.tick(0.1); if (each) each(); } }
const free = p => !p.link && !p.frozen && p.armed;

// ---- the last street --------------------------------------------------------------------------------------
// maps/intro_code 2903 to 2965: the helicopter starts, some seconds later it is there and raises the flag of its last mark, and a second after the
// mission's flag its kill rule begins.
function helicopter(w) {
  let started = -1, there = 0, rule = 0; w.zoneStep();
  return () => {
    w.zoneStep(); if (w.flag('regroup_ending_start') && started < 0) started = w.time;
    if (started >= 0 && !there && w.time - started >= 6000) { there = 1; w.raise(w.stop.f.get('script_flag_set')); }
    if (w.flag('regroup_mi28_5_inposition')) rule ||= w.time; if (rule && !w.rule && w.time - rule >= 1000) { w.rule = 1; w.start('maps/intro_code', 'regroup_ending_monitor_player_kill', w.level, []); }
  };
}
const alive = w => !w.p1.dead && !w.p2.dead && !w.facts.some(f => /dead|missionfailed/.test(f));

for (const late of [3, 12, 40]) scene(`The last street: player one is in it, player two comes ${late} seconds later`, () => {
  const w = level(), step = helicopter(w); w.put(w.p1, [-4200, 3600, -260]); w.put(w.p2, BEHIND); walk(w, w.p1, STREET, step); w.tick(late, step); walk(w, w.p2, [-4900, 3500, -260], step); w.tick(12, step);
  check('(the helicopter is there and shoots)', w.rule === 1); check('nobody dies of it', alive(w), w.facts.filter(f => /dead|failed/.test(f)).join()); clean(w);
});
scene('The last street: player two runs ahead, player one comes half a minute later', () => {
  const w = level(), step = helicopter(w); w.put(w.p1, [-3000, 3400, -260]); w.put(w.p2, BEHIND); walk(w, w.p2, STREET, step); w.tick(30, step);
  check('the helicopter waits with it', !w.rule && alive(w), w.facts.filter(f => /dead|failed/.test(f)).join()); walk(w, w.p1, [-4900, 3500, -260], step); w.tick(12, step);
  check('then it shoots, and nobody dies of the rule', w.rule === 1 && alive(w), w.facts.filter(f => /dead|failed/.test(f)).join()); clean(w);
});
scene('The last street: both together, as alone', () => {
  const w = level(), step = helicopter(w); w.put(w.p1, [-4200, 3600, -260]); w.put(w.p2, [-4150, 3600, -260]); walk(w, w.p1, STREET, () => { w.put(w.p2, w.org(w.p1).v.map((v, i) => v + (i ? 0 : 50))); step(); }); w.tick(15, step); check('it comes, it shoots, nobody dies', w.rule === 1 && alive(w)); clean(w);
});

// ---- the robot -------------------------------------------------------------------------------------------
// maps/intro_code 3536 to 3608 and maps/intro_maars 117 to 188: somebody uses the desk, player one is pulled there, then sits in the robot while Yuri
// stays at the desk; at the end he is put back at the desk and gets up in a second.
function robot(two, one = [-5590, 3693, -524]) {
  const w = level(), E = w.engine; w.put(w.p1, one); w.tick(0.1); w.put(w.p2, two); w.tick(0.3);
  w.seat = () => { const s = new Obj('script_origin'); s.f.set('origin', w.org(w.p1)); w.spawned.push(s); E.playerlinktodelta(w.p1, s); E.freezecontrols(w.p1, 1); E.disableweapons(w.p1); w.raise('maars_control_player_controlling_maars'); w.tick(2.7); s.f.set('origin', V(-5615.5, 3693.5, -542.5)); w.tick(0.05);
    const yuri = new Obj('actor'); yuri.f.set('origin', V(-5615.5, 3693.5, -524)); w.L.set('player_drone', yuri); w.yuri = yuri; const gun = new Obj('script_origin'); gun.f.set('origin', V(-5900, 3780, -500)); w.spawned.push(gun); E.playerlinktodelta(w.p1, gun); w.gun = gun; w.tick(2); };
  w.lose = () => { w.raise('maars_control_uav_complete'); w.tick(0.2); w.yuri.gone = 1; w.L.delete('player_drone'); w.p1.link = null; const s = new Obj('script_origin'); s.f.set('origin', V(...DESK)); w.spawned.push(s); E.playerlinktodelta(w.p1, s); w.tick(1); w.p1.link = null; w.put(w.p1, [DESK[0], DESK[1], -524]); E.freezecontrols(w.p1, 0); E.enableweapons(w.p1); w.tick(0.5); };
  w.L = w.level.f; return w;
}
scene('The robot: player two beside it sees his own picture and has enemies of his own', () => {
  const w = robot(YARD), E = w.engine, hidden = [], target = new Obj('script_origin'), dvars = []; w.L.set('player_ugv_target', target);
  const men = [300, 700, 1100, 1400, 4000].map(x => { const m = new Obj('actor'); m.f.set('origin', V(YARD[0] + x, YARD[1], YARD[2])); m.f.set('favoriteenemy', w.p1); m.goal = target; m.f.set('team', 'axis'); return m; });
  E.getaiarray = () => list(men.filter(m => !m.gone)); E.clearentitytarget = s => { s.goal = null; }; E.setentitytarget = (s, t) => { s.goal = t; }; E.target_hidefromplayer = (_, o, p) => { hidden.push([o, p]); };
  const box = new Obj('script_model'); men[0].f.set('has_target_shader', 1); men[0].f.set('target_box_model', box); men[1].f.set('has_target_shader', 1); w.L.set('maars_targets', list([men[0], men[1], men[2]]));
  w.seat(); w.put(w.p2, YARD); w.tick(3); const two = () => men.map(m => +(m.f.get('favoriteenemy') === w.p2)).join('');
  check('the three nearest fight him', two() === '11100' && men.slice(0, 3).every(m => !m.goal), two()); check('the others the robot', men[3].f.get('favoriteenemy') === w.p1 && men[3].goal === target);
  check('he sees no box of the robot', hidden.some(h => h[0] === box && h[1] === w.p2) && hidden.some(h => h[0] === men[1]) && !hidden.some(h => h[0] === men[0] || h[0] === men[2] || h[1] !== w.p2), hidden.length);
  men[0].gone = 1; w.tick(1.2); check('one falls, the next comes', two() === '11110', two()); w.put(w.p2, [YARD[0] + 5000, YARD[1], YARD[2]]); w.tick(1.2); check('he walks away: they turn back to the robot', men[1].f.get('favoriteenemy') === w.p1 && men[1].goal === target && men[4].f.get('favoriteenemy') === w.p2, two());
  w.lose(); w.tick(2); men[2].f.set('favoriteenemy', w.p1); men[2].f.set('cw3_fights_two', undefined); men[2].f.set('origin', w.org(w.p2)); w.tick(2); check('after the robot nobody is ordered about', men[2].f.get('favoriteenemy') === w.p1); clean(w);
});
scene('The robot: whose bullets harm it, and why the mission failed', () => {
  const w = robot(YARD), L = w.L; L.set('player_ugv_health', 600); L.set('player_ugv_health_max_health', 600); w.seat();
  const hit = (n, by) => { L.set('player_ugv_health', L.get('player_ugv_health') - n); w.notify(w.p1, 'damage', [n, by, V(1, 0, 0), V(0, 0, 0), 'MOD_RIFLE_BULLET']); w.tick(0.1); return L.get('player_ugv_health'); }, enemy = new Obj('actor');
  check('an enemy harms it', hit(100, enemy) === 500, L.get('player_ugv_health')); check('player two does not', hit(150, w.p2) === 500, L.get('player_ugv_health')); L.set('player_ugv_health', 580); w.notify(w.p1, 'damage', [90, w.p2]); w.tick(0.1); check('nor does he mend it', L.get('player_ugv_health') === 600);
  const lines = () => [w.p1, w.p2].map(p => [p.f.get('cw3_says'), !!p.f.get('cw3_line') && p.f.get('cw3_line').f.get('sort') >= 1000].join()).join(' / ');
  w.notify(w.level, 'friendlyfire_mission_fail', []); w.raise('missionfailed'); w.tick(0.3); check('both read why', lines() === ['Friendly fire: one of you shot a friend.,true', 'Friendly fire: one of you shot a friend.,true'].join(' / '), lines());
});
// maps/intro_maars: ugvinvul writes its own line, on player one's screen alone. The others only write a name (what else can end a mission: general.js)
for (const hidden of [0, 1]) scene('The robot is destroyed' + (hidden ? ', and the name of the reason can\'t be read' : ''), () => {
  const w = robot(YARD), E = w.engine, set = E.setdvar, lines = []; w.seat(); w.tick(1); for (const n of ['maars_death', 'maars_fail_on_death']) w.start('common_scripts/utility', 'flag_init', w.level, [n]); w.raise('maars_fail_on_death');
  E.settext = (h, t) => { lines.push([h.owner && h.owner.n, T.plain(t)]); }; if (hidden) E.setdvar = (s, n, v) => { if (n !== 'ui_deadquote') set(s, n, v); };
  w.L.set('player_ugv_health', 0); w.start('maps/intro_maars', 'ugvinvul', w.p1, [0, 1]); w.tick(3); const on = n => lines.filter(l => l[0] === n).map(l => l[1]).join(' / ');
  check('player one reads it once, from the mission', on(1) === 'INTRO_UGV_DEATH_QUOTE', on(1)); check('player two reads it once, from us', on(2) === 'The robot was destroyed.', on(2)); check('(and it is a failed mission)', w.facts.includes('missionfailed')); clean(w);
});
for (const [what, name, says] of [['the man at the desk is dead', 'INTRO_UGV_YURI_DEATH_QUOTE', 'Player one was killed at the desk of the robot.'], ['it ran over a friend', 'INTRO_UGV_KILLTEAM_DEATH_QUOTE', 'The robot ran over a friend.']])
  scene('The robot, and the mission fails: ' + what, () => {
    const w = robot(YARD); w.seat(); w.engine.setdvar(undefined, 'ui_deadquote', name); w.start('maps/_utility', 'missionfailedwrapper', w.level, []); w.tick(0.3);
    const read = [w.p1, w.p2].map(p => p.f.get('cw3_says') || ''); check('both read it', w.facts.includes('missionfailed') && read.every(t => t === says), read.join(' / ')); clean(w);
  });
const place = w => text(w.org(w.p2)), in_the_room = w => inside(w.org(w.p2).v) && w.org(w.p2).v[2] < -500;
for (const [where, at] of [['the street', STREET], ['the house above the desk', [-5500, 3700, -388]], ['the yard', YARD], ['just outside the door', [-5570, 3930, -388]], ['far behind', [-2600, 2536, -260]]])
  scene('The robot: player one takes it while player two is in ' + where, () => {
    const w = robot(at); w.seat(); check('he is on the right side of the door', in_the_room(w), place(w)); check('free, not in the chair', free(w.p2) && d(w.org(w.p2), w.org(w.yuri)) > 60, `${place(w)} ${d(w.org(w.p2), w.org(w.yuri))}`);
    check('it is said once', w.says('player two is put beside the desk') === 1); w.tick(9); check('and stays there although player one is far away', in_the_room(w), place(w)); clean(w);
  });
scene('The robot: player two stands in the room', () => {
  const w = robot(SHED), gun = 'm4_hybrid_grunt_optim'; w.p1.weapons.set(gun, 7); w.p2.weapons.set(gun, 7); w.seat(); check('nobody moves him', d(w.org(w.p2), V(...SHED)) < 1 && free(w.p2), place(w)); check('his gun is full: out there nobody drops one', w.p2.weapons.get(gun) > 200 && w.p1.weapons.get(gun) === 7, w.p2.weapons.get(gun)); clean(w);
});
scene('The robot: player two presses use, player one is still in the yard', () => {
  const w = robot([-5590, 3693, -524], YARD); w.seat(); check('player two makes room', in_the_room(w) && d(w.org(w.p2), w.org(w.yuri)) > 60 && free(w.p2), `${place(w)} ${d(w.org(w.p2), w.org(w.yuri))}`); check('player one steers', w.p1.link === w.gun); clean(w);
});
for (const [where, at] of [['at the helicopter', FIELD], ['half the way', [-8000, 2600, -388]]]) scene(`The robot is lost: player two is ${where}`, () => {
  const w = robot(SHED); w.seat(); w.put(w.p2, at); w.tick(20); check('(he stays there as long as it runs)', d(w.org(w.p2), V(...at)) < 1, place(w)); w.raise('maars_control_uav_complete'); w.tick(0.1);
  check('he is beside the desk before player one is', in_the_room(w), place(w)); w.lose(); w.tick(1); check('both are there, free, seen, can go down', d(w.org(w.p1), w.org(w.p2)) < 130 && d(w.org(w.p1), w.org(w.p2)) > 30 && free(w.p1) && free(w.p2) && w.p1.visible && w.p2.visible && !w.p2.f.get('saved_by_armor') && !w.p1.f.get('is_controlling_uav'), `${text(w.org(w.p1))} ${place(w)}`);
  w.tick(12); check('and he is not moved again', w.says('player two is put beside the desk') === 1); clean(w);
});
// ---- the Prologue -----------------------------------------------------------------------------------------
// Player one is Soap on the stretcher, tied to his arms (player_rig). Price stands and walks beside it; between two shots he is suddenly somewhere else.
function prologue(start = 'intro') {
  const w = level(start); Object.assign(w.engine, { gettagangles: s => s.f.get('angles'), anglestoup: () => V(0, 0, 1), angleclamp180: (_, a) => a - 360 * Math.round(a / 360) }); const thing = (name, at) => { const o = new Obj('script_model'); o.f.set('origin', V(...at)); o.f.set('angles', V(0, 0, 0)); o.mask = 0; w.level.f.set(name, o); return o; };
  Object.assign(w, { price: thing('price', [-9000, 600, -640]), body: thing('playerbody', [-9000, 640, -660]), rig: thing('player_rig', [-9000, 645, -650]) });
  w.engine.vectortoangles = (_, a) => V(-Math.atan2(a.v[2], Math.hypot(a.v[0], a.v[1])) * 57.29578, Math.atan2(a.v[1], a.v[0]) * 57.29578, 0);
  w.soap = at => { w.body.f.set('origin', V(...at)); const h = w.spawned.find(o => o.model === 'head_hero_soap'); if (h) h.f.set('origin', V(...at)); };
  w.p1.link = w.rig; w.put(w.p1, [-9000, 645, -650]); w.tick(0.2);
  w.eyes = () => { const v = w.org(w.p2).v; return [v[0], v[1], v[2] + 60]; }; w.off = () => d(V(...w.eyes()), w.org(w.price)); return w;
}
const YAW = w => w.p2.link && w.p2.link.f.get('angles').v[1], PITCH = w => w.p2.link && w.p2.link.f.get('angles').v[0];
scene('The Prologue: player two sees it as Price', () => {
  const w = prologue(); check('he is where Price has his eyes', w.off() < 16, w.off()); check('tied, without a gun, and he can look around', w.p2.link && w.p2.link !== w.rig && !w.p2.frozen && !w.p2.armed, [w.p2.frozen, w.p2.armed]);
  check('nothing is written on the black screen', !w.p2.f.get('cw3_line')); check('it is said once', w.says('is Price beside the stretcher') === 1);
  const head = w.spawned.find(o => o.model === 'head_hero_soap'); check("Soap has a head, and player one doesn't see it before his eyes", head && !head.gone && head.link === w.body && head.mask === w.p1.n, head && head.mask);
  check("Price doesn't see the hands of player one's picture", w.rig.mask === w.p2.n, w.rig.mask); check('nor either of them the other player', !w.p1.visible && !w.p2.visible);
  let worst = 0; for (let i = 0; i < 60; i++) { const v = w.org(w.price).v; w.price.f.set('origin', V(v[0] + 10, v[1], v[2])); w.soap([v[0] + 10 + Math.min(30, i), v[1] + 40, v[2] - 20]); w.tick(0.05); worst = Math.max(worst, w.off()); }
  check('he goes along when Price walks', worst < 30, worst); check('and his picture stays on Soap, down there', YAW(w) > 45 && YAW(w) < 66 && PITCH(w) > 25 && PITCH(w) < 50, [YAW(w), PITCH(w)].join());
  w.price.f.set('origin', V(-750, 2840, 300)); w.soap([-780, 2800, 250]); w.tick(0.1); check('the next shot: he is there at once', w.off() < 16, w.off()); check('and looks at Soap', Math.abs(YAW(w) + 127) < 2 && PITCH(w) === 50, [YAW(w), PITCH(w)].join());
  w.tick(3); check('with the first picture he is told who he is', w.p2.f.get('cw3_says') === 'You are Captain Price.' && w.p2.f.get('cw3_line').f.get('foreground') === 1 && !w.p1.f.get('cw3_line'), w.p2.f.get('cw3_says'));
  w.tick(4.5); check('the words are gone', !w.p2.f.get('cw3_line')); w.body.gone = 1; w.level.f.delete('playerbody'); w.tick(0.2); check('the head goes with the body', head.gone);
  clean(w);
});
scene('Persona Non Grata from its beginning: nobody is Price', () => { const w = prologue('intro transition'); check('player two shares the scene as before', !w.p2.f.get('cw3_own_way') && w.says('is Price') === 0); clean(w); });
done();
