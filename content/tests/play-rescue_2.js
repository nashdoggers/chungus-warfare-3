'use strict';
// Down the Rabbit Hole (rescue_2) with one of the two ahead, behind or on the ground: the places where the mission counts on one man, and the
// checkpoints that would fail at once. The mission's own clock, distance rule and checkpoints run here (maps/rescue_2_cavern_code,
// maps/_autosave). Flat ground, with the one drop of 128 units.
const T = require('../standin.js'), { Obj, Arr, V, list, d, check, scene, clean, stage, done } = T;
T.zones.push('rescue_2.ff');
const CODE = 'maps/rescue_2_cavern_code', FLAGS = 'elevator_one_done_moving elevator_one_ambush cave_runner_close_door start_bay_combat hard_targets_dead player_mount_rappel player_starts_rappel start_bottom_defend cavern_run_to_heli kill_rescue_heli rescue_backup_heli_dead begin_player_shellshock start_delta_retreat cavern_player_gets_on_heli cavern_restart_snow '
  + 'start_chase bottom_breach_started cavern_drop_down cavern_door_open cavern_defend_wave_1 spawn_in_last_subs start_president_chase start_cavern_rappel start_bottom_fight player_can_see_cavern_door cavern_bottom_friendlies_goto_door cavern_bottom_search lots_of_time';
const ABOVE = [9224, -1000, -8702], BELOW = [8900, -56, -8815], HUNT = [6400, -388, -8950];

function level(at = BELOW, begun = [], zones = []) {
  const w = T.playedGame({ script: 'rescue_2', template: null, start: 'cavern_start', prepare: x => {
    x.dvars.set('cw3_checkpoints', '1'); stage(x); x.saves = []; const L = x.level.f;
    x.zones = zones.map(([name, x0, x1]) => { const z = new Obj('trigger'); z.f.set('targetname', name); z.f.set('origin', V((x0 + x1) / 2, at[1], at[2])); z.box = o => o[0] >= x0 && o[0] <= x1; return z; });
    x.floor = at === ABOVE || at === BELOW ? p => (p.v[1] < -430 ? ABOVE[2] : BELOW[2]) : () => at[2];
    for (const n of ['price', 'sandman', 'truck', 'grinch', 'president']) { const o = new Obj('ai'); o.f.set('origin', V(at[0] + 50, at[1], at[2])); o.f.set('animname', n); L.set(n, o); }
    const ents = x.engine.getent;
    Object.assign(x.engine, {
      savegame: () => 0, savegamenocommit: (_, name) => { x.saves.push({ name, at: x.time, made: 0 }); return x.saves.length; }, commitsave(_, n) { x.saves[n - 1].made = x.time; }, commitwouldbevalid: () => 1, issaverecentlyloaded: () => 0, issavesuccessful: () => 1, getdescription: () => 'x',
      ismeleeing: () => 0, isfiring: () => 0, getfractionmaxammo: () => 1, getaispeciesarray: () => list([]), getaiarray: () => list([]), reconevent() { }, getnodearray: () => list([]), visionsetnaked() { }, issentient: () => 1, iswaitingonsound: () => 0,
      getent: (s, v, k) => x.zones.find(o => o.f.get(k) === v) || ents(s, v, k), istouching: (s, z) => +!!(z.box && z.box(x.org(s).v)), distance2d: (_, a, b) => Math.hypot(a.v[0] - b.v[0], a.v[1] - b.v[1]),
      dodamage(s) { x.hurt(s); }, stopmagicbulletshield() { },
    });
    for (const n of ['_extra_autosave_checks']) L.set(n, new Arr()); L.set('dopickyautosavechecks', 1); x.anim.f.set('notetracks', new Arr()); L.set('autosave_threat_check_enabled', 0);
  }, mission: x => {
    for (const n of FLAGS.split(' ')) x.start('common_scripts/utility', 'flag_init', x.level, [n]);
    for (const n of ['lots_of_time', ...begun]) x.start('common_scripts/utility', 'flag_set', x.level, [n]);
    x.level.f.set('player_killed_ai_count', 0); x.thread(x.fn('maps/_cw3_rescue_2', 'main'), x.level, []);
  } });
  for (const n of ['game_saving', '_radiation_poisoning']) w.start('common_scripts/utility', 'flag_init', w.level, [n]);
  for (const p of [w.p1, w.p2]) { p.f.set('ignoreme', 0); w.start('maps/_utility', 'ent_flag_init', p, ['player_has_red_flashing_overlay']); }
  w.raise = n => w.start('common_scripts/utility', 'flag_set', w.level, [n]); w.raise('can_save');
  w.put = (p, xyz) => p.f.set('origin', V(...xyz));
  // on foot, 200 units a second: a longer jump of player one means to our script that the mission moved him
  w.walk = (p, to) => { for (let i = 0; i < 900; i++) { const o = w.org(p).v, dx = to[0] - o[0], dy = to[1] - o[1], n = Math.hypot(dx, dy); if (n <= 10) { w.put(p, to); w.tick(0.05); return; } const x = o[0] + dx / n * 10, y = o[1] + dy / n * 10; w.put(p, [x, y, w.floor(V(x, y, o[2]))]); w.tick(0.05); } };
  w.says = t => w.log.some(l => l.includes(t)); w.failed = () => w.facts.includes('missionfailed');
  w.up = p => { w.start('maps/_laststand', 'player_laststand_revive_self', p); w.settle(); }; w.near = () => d(w.org(w.p1), w.org(w.p2)) < 130;
  w.asks = () => w.start('maps/_utility', 'autosave_by_name', w.level, ['some_place']); w.made = () => w.saves.filter(s => s.made).length;
  w.arm(); w.tick(1); w.move2(); w.put(w.p1, at); w.put(w.p2, [at[0] + 60, at[1], at[2]]); w.tick(2); return w;
}

// ---- the balcony above the first yard ----------------------------------------------------------------------
// Heights as in the map: the balcony, its two slides (only the middle of one is used here), the containers in the east, the yard, the hall behind.
const BALCONY = [5740, -7400, -8248], YARD = [5740, -6800, -8545], CONTAINER = [6470, -7500, -8310], HALL = [5700, -7900, -8650], CORRIDOR = [5500, -7980, -8264];
const balcony = () => {
  const w = level(BALCONY); w.floor = p => { const [x, y, z] = p.v; if (y < -7411 && x < 6410) return z > -8300 ? (y < -7600 ? CORRIDOR[2] : BALCONY[2]) : HALL[2]; return x > 6410 && y < -7000 && z > -8400 ? -8310 : y < -7170 ? (z > -8300 ? -8248 : -8512) : y > -6931 ? -8545 : -8248 - (y + 7170) * 297 / 239; };
  return w;
};
for (const [who, other, name] of [['p2', 'p1', 'Player two'], ['p1', 'p2', 'Player one']]) scene(`The balcony: ${name.toLowerCase()} lies there, the other one has gone down the slide`, () => {
  const w = balcony(); w.hurt(w[who]); w.tick(1); check('(he is down)', w.down(w[who])); w.walk(w[other], YARD); w.tick(25); check('the other one gets the time to come back up', w.down(w[who])); const stood = String(w.org(w[other]).v);
  w.tick(6); check('then he gets up', !w.down(w[who])); check('and is beside the other one', w.near(), String(w.org(w[who]).v)); check('with his gun', w[who].armed === 1); check('the other one was not moved', String(w.org(w[other]).v) === stood, w.org(w[other]).v); clean(w);
});
for (const [name, at] of [['in the corridor behind it', CORRIDOR], ['in the hall', HALL], ['at the shut doors of the hall', [6040, -7439.1, -8650]]]) scene(`The balcony: he lies ${name}`, () => {
  const w = balcony(); w.put(w.p2, at); w.hurt(w.p2); w.walk(w.p1, YARD); w.tick(25); check('(he is down)', w.down(w.p2)); w.tick(6); check('nobody gets back to him there either: he gets up and is beside the other one', !w.down(w.p2) && w.near(), String(w.org(w.p2).v)); clean(w);
});
scene('The balcony: his partner tries to get up over the containers', () => {
  const w = balcony(); w.hurt(w.p1); w.walk(w.p2, YARD); w.tick(5); w.put(w.p2, CONTAINER); w.tick(27); check('he need not come down again for it', !w.down(w.p1) && w.near(), String(w.org(w.p1).v)); clean(w);
});
scene('The balcony: his partner comes up in time', () => {
  const w = balcony(); w.hurt(w.p1); w.walk(w.p2, YARD); w.tick(20); w.put(w.p2, [5800, -7400, -8248]); w.tick(20); check('beside him: it is his job', w.down(w.p1)); w.up(w.p1); w.tick(3); w.hurt(w.p1); w.tick(0.5); check('(down again)', w.down(w.p1));
  w.walk(w.p2, YARD); w.tick(20); check('the time begins anew', w.down(w.p1)); w.tick(9); check('and ends as before', !w.down(w.p1)); clean(w);
});
scene('The balcony: his partner goes down late, and there are 60 seconds in all', () => {
  const w = balcony(), info = w.p1.f.get('laststand_info').f; info.set('bleedout_time_default', 60); w.hurt(w.p1); w.tick(35); w.walk(w.p2, YARD); w.tick(7); check('(he is down)', w.down(w.p1)); w.tick(13); check('he does not bleed out, he gets up', !w.down(w.p1) && !w.p1.dead && w.near(), String(info.get('bleedout_time'))); clean(w);
});
scene('The balcony: his partner steers the drone', () => {
  const w = balcony(); w.hurt(w.p1); w.walk(w.p2, YARD); w.p2.f.set('is_controlling_uav', 1); w.tick(25); check('(he is down)', w.down(w.p1)); w.tick(6); check('he gets up all the same', !w.down(w.p1)); check('and stays up there: he can go down himself', !w.near() && w.org(w.p1).v[2] === BALCONY[2], String(w.org(w.p1).v));
  w.p2.f.delete('is_controlling_uav'); w.tick(10); check('also when his partner is back', !w.near()); clean(w);
});
scene('The balcony: his partner is on a slide in that moment', () => {
  const w = balcony(); w.hurt(w.p1); w.walk(w.p2, YARD); w.tick(26); const tie = new Obj('script_origin'); tie.f.set('origin', w.org(w.p2)); w.p2.link = tie; w.p2.f.set('slidemodel', tie); w.tick(6); check('he gets up and stays up there', !w.down(w.p1) && !w.near()); w.p2.link = null; w.p2.f.delete('slidemodel'); w.walk(w.p1, [5740, -7000, -8459]); w.tick(5); check('nobody pulls him away on his way down', w.org(w.p1).v[1] === -7000, String(w.org(w.p1).v)); clean(w);
});
scene('The balcony: he gets up at the end of a slide and is on it at once', () => {
  const w = balcony(); w.hurt(w.p1); w.walk(w.p2, YARD); for (let i = 0; i < 800 && w.down(w.p1); i++) w.tick(0.05); const tie = new Obj('script_origin'); tie.f.set('origin', w.org(w.p1)); w.p1.link = tie; w.p1.f.set('slidemodel', tie); w.tick(2); check('nobody pulls him off it', !w.down(w.p1) && !w.near(), String(w.org(w.p1).v)); w.p1.link = null; clean(w);
});
scene('The balcony: both are up there, or both below', () => {
  { const w = balcony(); w.hurt(w.p2); w.tick(60); check('both up there: his partner can get to him', w.down(w.p2)); clean(w); }
  { const w = balcony(); w.walk(w.p1, YARD); w.put(w.p2, [5740, -7300, -8512]); w.hurt(w.p2); w.tick(60); check('below, also under the balcony: the same', w.down(w.p2)); clean(w); }
  { const w = balcony(); w.put(w.p2, [6040, -7439.1, -8650]); w.hurt(w.p1); w.tick(60); check('he is still in the hall and on his way up, even at its shut doors: the same', w.down(w.p1)); clean(w); }
});

// ---- the drop into the cavern ------------------------------------------------------------------------------
for (const [who, other, name] of [['p2', 'p1', 'Player two'], ['p1', 'p2', 'Player one']]) scene(`The drop: ${name.toLowerCase()} lies above, the other one is below`, () => {
  const w = level(ABOVE); w.hurt(w[who]); w.tick(1); check('(he is down)', w.down(w[who])); w.tick(2); check('both above: it is his partner\'s job', w.down(w[who]));
  w.walk(w[other], [9086, -420, BELOW[2]]); w.raise('cavern_drop_down'); w.tick(1.5); check('he gets up', !w.down(w[who])); check('and is beside the other one', w.near(), String(w.org(w[who]).v)); check('with his gun', w[who].armed === 1); clean(w);
});
scene('The drop: he lies below, or walks above', () => {
  const w = level(BELOW); w.raise('cavern_drop_down'); w.hurt(w.p2); w.tick(3); check('below: his partner can get to him', w.down(w.p2)); w.up(w.p2); w.tick(0.5); w.put(w.p2, ABOVE); w.tick(3); check('on his feet above: he can jump down himself', !w.near() && !w.says('nobody can get to him')); clean(w);
});

scene('The drop: the rim runs around the hole, the floor below reaches under it', () => {
  const start = () => { const w = level(BELOW), floor = w.floor; w.raise('cavern_drop_down'); w.floor = p => (p.v[1] < -150 && p.v[1] > -850 ? (p.v[2] > -8760 ? -8702 : -8830) : floor(p)); return w; };
  { const w = start(); w.put(w.p1, [9100, -500, -8830]); w.tick(1); w.put(w.p2, [9170, -350, -8702]); w.hurt(w.p2); w.tick(1.5); check('he lies on the rim, his partner stands below: he gets up', !w.down(w.p2)); check('and is beside him', w.near(), String(w.org(w.p2).v)); clean(w); }
  { const w = start(); w.put(w.p1, [8950, 0, BELOW[2]]); w.tick(1); w.put(w.p2, [9120, -650, -8830]); w.hurt(w.p2); w.tick(3); check('he lies on the floor under the rim: his partner can get to him', w.down(w.p2)); clean(w); }
});
// The yard on both sides of the cavern door is as low as the floor below. So are the rooms behind the breached door, and there y goes below -150 again.
for (const [where, spot] of [['left', [8184, -604, -8774]], ['right', [9720, -836, -8766]]]) for (const [who, other] of [['p2', 'p1'], ['p1', 'p2']]) scene(`The drop: ${who} lies in the yard ${where} of the cavern door, the other one is below`, () => {
  const w = level(ABOVE), floor = w.floor; w.floor = p => (Math.abs(p.v[0] - spot[0]) < 200 && p.v[1] > -900 && p.v[1] < -150 ? spot[2] : floor(p));
  w.put(w[who], spot); w.hurt(w[who]); w.tick(1); w.walk(w[other], [9086, -420, BELOW[2]]); w.raise('cavern_drop_down'); w.tick(1.5); check('he gets up', !w.down(w[who])); check('and is beside the other one', w.near(), String(w.org(w[who]).v)); clean(w);
});
scene('The drop: behind the breached door one lies further south than the other one stands', () => {
  const w = level([7600, 50, -8766]); w.raise('cavern_drop_down'); w.put(w.p2, [7500, -300, -8790]); w.hurt(w.p2); w.tick(3); check('his partner can get to him', w.down(w.p2)); clean(w);
});

// ---- the clocks of the hunt ----------------------------------------------------------------------------------
const hunt = () => { const w = level(HUNT); w.level.f.get('scr_radio'); w.raise('start_chase'); w.thread(w.fn(CODE, 'chase_timer'), w.level, []); w.settle(); return w; };
scene('The hunt: a checkpoint asked for in time, but somebody is on the ground', () => {
  const w = hunt(); w.hurt(w.p2); w.tick(1); w.thread(w.fn(CODE, 'autosave_if_safe'), w.level, ['chase']); w.tick(48); check('(nothing is saved while he lies there)', !w.made() && w.down(w.p2)); w.up(w.p2); w.tick(8);
  check('none with 3 seconds left', !w.made() && !w.failed(), JSON.stringify(w.saves)); const next = w.time; w.raise('start_president_chase'); w.tick(7); check('but at the start of the next stretch', w.made() === 1, JSON.stringify(w.saves));
  check('and it was written down there, not with the last seconds of the old clock in it', w.saves.filter(s => s.made).every(s => s.at >= next), `${next} ${JSON.stringify(w.saves.at(-1))}`); check('the mission has not failed', !w.failed()); clean(w);
});
scene('The hunt: checkpoints as before', () => {
  { const w = hunt(); w.thread(w.fn(CODE, 'autosave_if_safe'), w.level, ['chase']); w.tick(4); check('both well and time enough: made at once', w.made() === 1); w.tick(57); check('and the clock still counts', w.failed()); clean(w); }
  { const w = hunt(); w.tick(31); check('(second half of the clock)', !w.flag('lots_of_time')); w.raise('bottom_breach_started'); w.tick(1); w.asks(); w.tick(4); check('after the breach the clock is no reason any more', w.made() === 1); clean(w); }
  for (const late of [10, 40]) {
    const w = hunt(); for (const n of ['start_president_chase', 'start_cavern_rappel', 'player_mount_rappel', 'start_bottom_fight', 'player_can_see_cavern_door', 'cavern_bottom_friendlies_goto_door', 'cavern_bottom_search']) { w.tick(1); w.raise(n); }
    w.tick(late); w.raise('bottom_breach_started'); w.tick(10); // the mission's own question, it looks at the clock's flag
    for (const n of ['cavern_defend', 'run_to_heli']) { const before = w.made(); w.thread(w.fn(CODE, 'autosave_if_safe'), w.level, [n]); w.tick(5); check(`the floor goes ${late} s into the last clock: checkpoint ${n} is made`, w.made() === before + 1 && !w.failed()); } clean(w);
  }
  { const w = level(HUNT); w.start('common_scripts/utility', 'flag_clear', w.level, ['lots_of_time']); w.asks(); w.tick(4); check('nor before the hunt', w.made() === 1); clean(w); }
});

// ---- the door that is blown up ---------------------------------------------------------------------------------
scene('The cavern door: no checkpoint beside it', () => {
  const w = level([8700, -1500, -8766]); w.raise('spawn_in_last_subs'); w.asks(); w.tick(4); check('player one 440 units from the door: none', !w.made()); w.put(w.p1, [8000, -1848, -8800]); w.tick(4); check('he goes back: made', w.made() === 1); clean(w);
  const v = level([8700, -1500, -8766]); v.raise('spawn_in_last_subs'); v.raise('cavern_door_open'); v.asks(); v.tick(4); check('the door is open: made', v.made() === 1); clean(v);
});

// ---- through the floor ------------------------------------------------------------------------------------------
// The mission's own function, from the key at the charge until player one stands on the floor below.
function breach(helpless) {
  const w = level([8600, 760, -12580], ['cavern_drop_down', 'start_chase']), L = w.level.f, E = w.engine, TOP = -12580, LOW = -12748, ents = E.getent, call = (f, n, s, ...a) => w.start(f, n, s, a);
  const thing = (name, z, more = {}) => { const o = new Obj('script_model'); o.f.set('targetname', name); o.f.set('origin', V(8622, 753, z)); for (const k in more) o.f.set(k, more[k]); o.mask = 0; w.zones.push(o); return o; };
  w.floor = p => (w.open || p.v[2] < TOP - 40 ? LOW : TOP); call('common_scripts/utility', 'flag_init', w.level, 'breaching_on'); call('common_scripts/utility', 'flag_init', w.level, 'no_mercy'); call('maps/_load', 'slowmo_system_init', w.level);
  L.set('breachenemies_active', 3); E.no_pictures = () => undefined; L.set('exploderfunction', { builtin: 'no_pictures' }); thing('floor_exploder', TOP);
  w.key = thing('cavern_president_breach_player_trigger', TOP); const charge = thing('floor_breach_charge', TOP, { animname: 'semtexbelt', o_model: thing('o', TOP) }); w.models.push(charge); L.set('floor_breach_charge', charge);
  thing('cavern_president_breach_player_node', TOP, { target: 'below' }); for (const n of ['below', 'price_breach_teleport', 'sandman_breach_teleport']) thing(n, LOW);
  w.act('player_rig', 'floor_breach', { seconds: 3 }, 'viewhands_player_yuri_europe'); w.act('semtexbelt', 'floor_breach', { seconds: 3 }, 'mil_semtex_belt');
  for (const n of ['slabs', 'front_slabs', 'packs']) { L.set(n, new Arr()); L.get(n).push(thing(n, TOP)); }
  let fall; Object.assign(E, { getent: (s, v, k) => w.zones.find(o => !o.gone && o.f.get(k) === v) || ents(s, v, k), allowstand() { }, moveto(o, to, seconds) { if (o.f.get('animname') === 'player_rig') { fall = { o, z: to.v[2] - w.org(o).v[2], left: seconds }; w.open = 1; } } });
  w.down1 = 0; w.armed = 0; w.together = 0;
  w.fall = seconds => { for (let i = 0; i < seconds * 20; i++) { w.tick(0.05); if (w.p1.link) { w.down1 += w.down(w.p1); w.together += w.p2.link === w.p1; if (!fall) w.armed += w.p1.armed; }
    if (fall && fall.left > 0) { fall.left -= 0.05; const at = fall.o.play.at; fall.o.play.at = V(at.v[0], at.v[1], at.v[2] + fall.z / 30); if (fall.left <= 0) w.notify(fall.o, 'movedone', []); } } };
  w.thread(w.fn(CODE, 'cavern_pres_breach'), w.level, []); w.tick(0.2); if (helpless) { w.hurt(helpless(w)); w.tick(1); } return Object.assign(w, { LOW });
}
for (const [who, other, name] of [['p1', 'p2', 'Player one'], ['p2', 'p1', 'Player two']]) scene(`Through the floor in the mission's own function: ${name.toLowerCase()} is on the ground, the other one sets it off`, () => {
  const w = breach(x => x[who]); check('(he is down)', w.down(w[who])); w.notify(w.key, 'trigger', [w[other]]); w.settle(); w.fall(1); check('he gets up', !w.down(w[who]));
  w.fall(8); check('player one never fell lying there', w.down1 <= 1, w.down1); check('and had no gun in his hands before the floor broke', w.armed <= 5, w.armed); check('player two fell with him', w.together > 60, w.together);
  check('both stand below with their guns', !w.p1.link && !w.p2.link && w.near() && [w.p1, w.p2].every(p => Math.abs(w.org(p).v[2] - w.LOW) < 1 && !w.down(p) && p.armed && !p.frozen), String([w.org(w.p1).v, w.org(w.p2).v])); check('the mission goes on', w.flag('start_bottom_defend') && !w.failed());
  const ours = w.errors.filter(l => /_cw3/.test(l)); check('no error in our scripts (the room itself is not here, the mission misses its things)', !ours.length, ours.join('\n      '));
});

// ---- close to the president -------------------------------------------------------------------------------------
function defence() {
  const w = level([8800, 760, -12748], ['cavern_drop_down', 'start_chase', 'bottom_breach_started']), kill = w.engine.kill, { president, price } = Object.fromEntries(w.level.f);
  w.models.push(price); for (const n of ['rescue_pri_yurigetbackhere', 'rescue_pri_whereareyougoing']) w.act('price', n, { seconds: 1.5 }); // what he calls
  w.engine.kill = s => { if (s === president) { w.shot = 1; w.notify(s, 'death', []); } else kill(s); };
  w.raise('cavern_defend_wave_1'); w.thread(w.fn(CODE, 'cavern_defend_stay_close'), w.level, []); w.tick(1); return w;
}
scene('The last stand: player one is far away and somebody is down', () => {
  { const w = defence(); w.walk(w.p1, [7600, 760, -12748]); w.tick(17); check('(alone and well he is too far: the president dies, as in the mission)', w.shot === 1); }
  { const w = defence(); w.put(w.p2, [7600, 760, -12748]); w.hurt(w.p2); w.tick(1); w.walk(w.p1, [7650, 760, -12748]); w.tick(25); check('he helps player two: the president lives', !w.shot && w.down(w.p2)); w.up(w.p2); w.tick(20); check('both up, player one was not back yet: no new count', !w.shot); w.walk(w.p1, [8800, 760, -12748]); w.tick(1); w.walk(w.p1, [7600, 760, -12748]); w.tick(17); check('he was back once and goes again: the rule counts', w.shot === 1); }
  { const w = defence(); w.walk(w.p1, [7600, 760, -12748]); w.tick(3); w.hurt(w.p1); w.tick(20); check('he lies there himself: the president lives', !w.shot && w.down(w.p1)); }
});
scene('The last stand: no checkpoint while the president is about to die', () => {
  const w = defence(); w.walk(w.p1, [7600, 760, -12748]); w.tick(1); w.asks(); w.tick(6); check('too far: none', !w.made()); w.walk(w.p1, [8800, 760, -12748]); w.tick(5); check('back: made', w.made() === 1); clean(w);
});
scene('The last stand: too far while the other one jumps', () => {
  const w = level([8800, 760, -12748], ['cavern_drop_down', 'start_chase', 'bottom_breach_started'], [['defend_player_damage_trigger', 7000, 7400], ['defend_player_kill_trigger', 6500, 6999]]);
  w.raise('start_bottom_defend'); w.tick(1.5); let air = 1; w.floor = p => (air && p.v[0] > 8000 ? -12800 : -12748); w.put(w.p2, [6800, 760, -12748]); w.tick(1.2); check('he is not struck down', !w.down(w.p2)); air = 0; w.tick(2.5); check('and is back as soon as the other one lands', w.near(), String(w.org(w.p2).v)); clean(w);
});
done();
