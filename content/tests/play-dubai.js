'use strict';
// Dust to Dust (sp_dubai) with two people: the street in the armour, the lifts, the checkpoints, the way out of the broken restaurant at its real heights, the last picture.
// The floors, the edges and the mission's trap are those of the level file. A player falls and walks as in the game (T.falling), and two who are both solid don't get
// through each other. The rest of the mission, from the split to the credits: dubai-rescue.js.
const T = require('../standin.js'), { Obj, Arr, V, list, d, text, check, scene, clean, beside, done } = T;
T.zones.push('dubai.ff', 'sp_dubai.ff');

const FLAGS = ('lobby_combat_top player_at_top_floor top_floor_lounge_combat_1 top_floor_lounge_combat_2 top_floor_lounge_combat_3 top_floor_lounge_clear end_of_credits _radiation_poisoning intro_complete player_dynamic_move_speed remove_player_juggernaut player_leaving_map player_in_elevator elevator_chopper_preattack elevator_chopper_killed elevator_chopper_crash_done replacement_elevator_in_position player_jumped_to_replacement_elevator '
  + 'player_finished_jump_to_replacement_elevator top_floor_countdown_start restaurant_destruction chopper_restaurant_strafe_run restaurant_sequence_complete restaurant_destroyed restaurant_player_falling_to_death finale_sequence_begin finale_player_jump_successful '
  + 'finale_chopper_crash_complete end_finale_showdown restaurant_destruction_player_over_ledge player_started_draw start_finale_showdown beatdown_tackle_start beatdown_start_success'
  + ' drop_player_elevator update_obj_pos_elevator_jump_complete elevator_doors_closed elevator_button_pressed elevator_initial_short_drop elevator_initial_big_drop yuri_no_juggernaut_spawned intro_truck_left update_obj_pos_exterior_on_yuri update_obj_pos_lobby_upper_floor exterior_juggernaut_paired_setup exterior_juggernaut_paired_start exterior_juggernaut_paired_complete yuri_in_elevator lobby_yuri_to_elevator top_floor_yuri_grenade_start top_floor_yuri_grenade_thrown').split(' ');
function level(start, off = []) { // off: parts of the mission file (parts(), at its top) that are switched off
  const w = T.playedGame({ script: 'sp_dubai', template: null, start, prepare: w => { w.dvars.set('cw3_checkpoints', '1'); }, mission: w => {
    const E = w.engine;
    Object.assign(E, {
      getentarray: (_, v, k) => list(k === 'classname' && v === 'player' ? [w.p1, w.p2] : v === 'script_model' ? w.spawned.filter(o => !o.gone && o.kind === v) : []), gettagangles: () => V(0, 180, 0), vectortoangles: (_, a) => V(0, Math.atan2(a.v[1], a.v[0]) / T.rad, 0),
      anglestoup: () => V(0, 0, 1), vectornormalize: (_, { v }) => { const n = Math.hypot(...v) || 1; return V(...v.map(x => x / n)); }, setstance(s, v) { s.stance = v; }, notifyonplayercommand(s, name, key) { w.keyed.push([s, name, key]); }, settext(h, t) { h.text = text(t); }, newclienthudelem: (_, o) => { const h = new Obj('hud'); h.owner = o; h.f.set('alpha', 0); w.huds.push(h); return h; },
      setviewkickscale() { }, setmovespeedscale(s, v) { s.pace = v; }, allowsprint() { }, viewkick() { }, setshader() { }, fadeovertime() { }, moveto(s, at) { s.f.set('origin', at); }, visionsetnaked() { },
    });
    w.keyed = []; w.huds = []; w.level.f.set('secondaryweapon', 'xm25'); for (const n of FLAGS) w.start('common_scripts/utility', 'flag_init', w.level, [n]);
    w.level.f.set('player_killed_ai_count', 0); w.level.f.set('_effect', new T.Arr()); w.thread(w.fn('maps/_cw3_dubai', 'main'), w.level, []); for (const n of off) w.level.f.get('cw3_parts').m.set(n, 0);
  } });
  w.raise = n => w.start('common_scripts/utility', 'flag_set', w.level, [n]); w.says = t => w.log.filter(l => l.includes(t)).length;
  w.rig = (name, at) => { const o = w.engine.spawn(null, 'script_model', at); o.f.set('animname', name); return o; };
  w.tick(0.5); w.move2(); return w;
}

// ---- the street, in the armour ---------------------------------------------------------------------------
// The street goes west: x gets smaller. Yuri at x 5000.
const street = off => { const w = level('exterior', off), yuri = new Obj('ai'); w.level.f.set('yuri', yuri); w.arm(); w.move2(); yuri.f.set('origin', V(5000, 100, 0)); w.p1.f.set('origin', V(5000, 0, 0)); w.p2.f.set('origin', V(5000, 60, 0)); w.tick(1); w.p1.f.set('adjusted_baseline', 0.5); return w; };
const heals = p => ['playerhealth_regularregendelay', 'longregentime'].map(k => p.f.get('gs').f.get(k)), same = (a, b) => a.every((x, i) => Math.abs(x - b[i]) < 1e-6);
scene('The armour heals quickly, also after somebody was down', () => {
  const w = street(), { p1, p2 } = w, usual = heals(p1), quick = [usual[0] / 4, usual[1] / 5], g = p1.f.get('gs').f;
  g.set('playerhealth_regularregendelay', quick[0]); g.set('longregentime', quick[1]); w.raise('player_dynamic_move_speed'); w.tick(1); check('both heal quickly', same(heals(p1), quick) && same(heals(p2), quick), heals(p1) + ' / ' + heals(p2)); // (player one's: the mission sets them, once)
  for (const p of [p2, p1]) { w.hurt(p); w.tick(1); check(`(player ${p.n} is down)`, w.down(p)); w.start('maps/_laststand', 'player_laststand_revive_self', p); w.tick(1); check('he is helped up: both still heal quickly', !w.down(p) && same(heals(p1), quick) && same(heals(p2), quick), heals(p1) + ' / ' + heals(p2)); }
  w.raise('remove_player_juggernaut'); w.tick(0.2); check('without the armour player two heals as usual', same(heals(p2), usual), String(heals(p2))); check('and has the light gun in his hands, like player one', p2.held === 'xm25', p2.held); clean(w);
});
scene('The armour, with a Yuri who can be seen: whoever runs ahead of him is slowed down, and only he', () => {
  const w = street(['ghost_street']), { p1, p2 } = w; w.raise('player_dynamic_move_speed'); w.tick(1); const at = (one, two, base) => { p1.f.set('origin', V(one, 0, 0)); p1.f.set('cw3_jumped', 1); p2.f.set('origin', V(two, 60, 0)); p1.f.set('adjusted_baseline', base); w.tick(3); return p2.pace; };
  let v = at(5000, 6000, 0.275); check('player one is beside Yuri, player two 1000 units behind him: full speed', v === 0.5, v); v = at(6000, 4200, 0.5); check('player one is behind, player two ahead: slow', v === 0.275, v); v = at(6000, 5190, 0.5); check('level with him: in between', v === 0.39, v);
  p2.f.set('origin', V(6000, 60, 0)); w.tick(0.05); check('it changes bit by bit', p2.pace > 0.39 && p2.pace < 0.4, p2.pace); clean(w);
});
scene('The street: one of the two is far behind', () => {
  for (const [who, x1, x2, ahead, behind] of [['player one', 6000, 2900, 'p2', 'p1'], ['player two', 2900, 6000, 'p1', 'p2']]) {
    const w = street(); w.raise('player_dynamic_move_speed'); w.tick(1); for (const [p, x] of [[w.p1, x1], [w.p2, x2]]) for (let i = 1; i <= 20; i++) { p.f.set('origin', V(5000 + (x - 5000) * i / 20, p.n * 60 - 60, 0)); w.tick(0.05); }
    const was = w.org(w[ahead]); w.tick(5); check(`${who} is behind: not at once`, d(w.org(w.p1), w.org(w.p2)) > 3000); w.tick(8); check('he is put next to the other one', beside(w), text(w.org(w[behind]))); check('and that one stays where he is', d(w.org(w[ahead]), was) < 1, text(w.org(w[ahead]))); clean(w);
  }
  const w = street(); w.raise('player_dynamic_move_speed'); w.tick(1); for (let i = 1; i <= 20; i++) { w.p2.f.set('origin', V(5000 - 135 * i, 60, 0)); w.tick(0.05); } w.hurt(w.p2); w.tick(12); check('the one ahead is down: nobody is moved', d(w.org(w.p1), w.org(w.p2)) > 2500 && w.down(w.p2)); clean(w);
});

// ---- the broken restaurant ------------------------------------------------------------------------------
// The floor hangs down to the west: x -1147 to -728, y -468 to 196, from 7605 up to 7757. North of it, past a gap, the way to the stairs. 40 units under
// it a slab of the building; west of x -1147 there is nothing. The trap is a zone from 7584 down that reacts to both players.
const SLOPE = [-1147, -728, -468, 196], LEDGE = [-830, -576, 196, 400], SLAB = [-1140, -730, -626, 280], within = (b, x, y) => x >= b[0] && x <= b[1] && y >= b[2] && y <= b[3];
const slope = x => (7537.43 + 0.3425 * x) / 0.9395 + 1, TRAP = 7584;
const PRICE = V(-1139, -174, slope(-1139)), BAR = V(-1053, -78, 7654), YURI = V(-1086, -90, 7629), EXIT = V(-690, 330, 7764); // where the scene leaves Price, Yuri's head and feet, the way to the stairs
const solid = p => (p.contents ?? 1) !== 0, bump = (p, o) => o && solid(p) && solid(o) && Math.hypot(...[0, 1].map(k => p.f.get('origin').v[k] - o.f.get('origin').v[k])) < 30 && Math.abs(p.f.get('origin').v[2] - o.f.get('origin').v[2]) < 70;
function restaurant(quiet) {
  const w = level('restaurant_destruction'), { p1, p2 } = w, E = w.engine, yuri = new Obj('ai'); let taps = 0;
  w.arm(); const fall = T.falling(w, [], 7000);
  w.floor = p => { const [x, y, z] = p.v, at = [[SLOPE, slope(x)], [LEDGE, 7764], [SLAB, 7592]].filter(([b, h]) => within(b, x, y) && h <= z + 18).map(q => q[1]); return Math.max(7000, ...at); };
  yuri.f.set('origin', YURI); yuri.f.set('animname', 'yuri'); yuri.visible = 1; w.level.f.set('yuri', yuri); w.yuri = yuri; w.trapped = [];
  E.gettagorigin = s => (s === yuri ? BAR : w.org(s));
  w.each = () => { // one step: they walk and fall, what is solid stops them, the trap looks at both
    if (w.tapping) p2.use = +(++taps % 5 < 2); // four times a second
    for (const p of [p1, p2]) p.before = w.org(p); fall();
    for (const p of [p1, p2]) if (!p.link) { const was = p.before; for (const o of [p === p1 ? p2 : p1, yuri]) if (bump(p, o) && d(w.org(p), w.org(o)) < d(was, w.org(o))) p.f.set('origin', was); }
    for (const [n, p] of [[1, p1], [2, p2]]) if (w.flag('restaurant_destroyed') && w.org(p).v[2] < TRAP && !w.trapped.includes(n)) { w.trapped.push(n); w.raise('restaurant_player_falling_to_death'); }
  };
  w.go = seconds => w.tick(seconds, w.each); w.toward = (p, at, speed) => { const o = w.org(p).v, a = Math.atan2(at.v[1] - o[1], at.v[0] - o[0]); w.keys.set(p, [Math.cos(a) * speed, Math.sin(a) * speed]); };
  for (const p of [p1, p2]) p.f.set('origin', V(-976, -200, slope(-976))); w.raise('chopper_restaurant_strafe_run'); const rig = w.rig('player_rig', V(-1000, -150, 7700)); E.playerlinktoblend(p1, rig); w.go(2);
  w.raise('restaurant_destruction_player_over_ledge'); w.go(2); if (!quiet) check('(player two is Yuri and lies under the bar)', w.says('is Yuri now') === 1 && !!p2.link && d(w.org(p2), V(BAR.v[0] - 8, BAR.v[1], BAR.v[2] - 60)) < 1, text(w.org(p2)));
  w.leaves = () => { E.unlink(p1); E.delete(rig); p1.f.set('origin', PRICE); p1.vel = [0, 0, 0]; E.takeallweapons(p1); E.giveweapon(p1, 'freerunner'); E.switchtoweapon(p1, 'freerunner'); w.raise('restaurant_sequence_complete'); w.raise('restaurant_destroyed'); };
  w.isFree = () => { w.leaves(); w.keys.set(p1, [0, 0]); w.go(0.2); p1.f.set('origin', EXIT); w.tapping = 1; w.go(9); w.tapping = p2.use = 0; }; return w;
}

scene('The restaurant: Price runs straight to the stairs', () => {
  const w = restaurant(); w.leaves(); const from = w.time; while (w.org(w.p1).v[1] < 190 && w.time - from < 10000) { w.toward(w.p1, V(-745, 330, 0), 190); w.each && w.go(0.05); if (Math.hypot(w.org(w.p1).v[0] + 1086, w.org(w.p1).v[1] + 90) < 40) w.yuri.contents = 0; } // (out of a soldier the game lets him walk: only player two counts here)
  check('nothing he can\'t see stops him: he is at the other end in time', w.time - from < 4500, `${((w.time - from) / 1000).toFixed(1)} s, at ${text(w.org(w.p1))}`); check('(player two still lies there)', !!w.p2.link && !w.p2.visible);
});
scene('The restaurant: player two taps and gets free', () => {
  const w = restaurant(); w.isFree(); check('he is free after a few seconds', w.says('pulled himself free') === 1 && !w.p2.link && !w.p2.frozen, w.log.slice(-3).join(' / '));
  check('stands where Price stood', d(w.org(w.p2), PRICE) < 3, text(w.org(w.p2))); check('Price does not get stuck on him either', !solid(w.p2)); check('the Yuri he can\'t see is no obstacle', !solid(w.yuri) && !w.yuri.visible);
  const from = w.time; while (w.org(w.p2).v[1] < 190 && w.time - from < 15000) { w.toward(w.p2, V(-745, 330, 0), 142); w.go(0.05); } check('he walks up to the stairs', w.time - from < 6000, `${((w.time - from) / 1000).toFixed(1)} s, at ${text(w.org(w.p2))}`);
  check('nobody was in the trap', !w.trapped.length); w.raise('player_started_draw'); w.tick(0.2); check('for the last scene he is solid again', solid(w.p2)); clean(w);
});
scene('The restaurant: he jumps at the lower edge', () => {
  for (const x of [-1139, -1125]) {
    const w = restaurant(1), p = w.p2; w.isFree(); p.f.set('origin', V(x, -174, slope(x))); w.keys.set(p, [0, 0]); w.go(0.3); const was = w.says('fell, back on firm');
    for (let i = 0; i < 4; i++) { p.vel = [0, 0, 250]; p.f.set('origin', V(x, -174, w.org(p).v[2] + 3)); w.go(1); } check(`${x + 1147} units from it: four jumps on the spot are no falls, and his keys still work`, w.says('fell, back on firm') === was && !p.frozen, w.says('fell, back on firm') - was);
    let low = 9999; p.vel = [-142, 0, 250]; w.keys.set(p, [-142, 0]); w.go(2.5, 0); w.keys.set(p, [0, 0]); w.go(1); low = w.org(p).v[2]; check('a jump over the edge: he is put back before the trap', !w.trapped.length && low > 7600 && w.says('fell, back on firm') > was, low); clean(w);
  }
});
scene('The restaurant: Price is told to go on alone', () => {
  const w = restaurant(1), line = () => w.huds.find(h => h.owner === w.p1 && !h.gone && /Run/.test(h.text || '')); w.leaves(); w.go(0.5); check('there is a line for him at once', !!line()); w.go(5); check('and it goes away', !line()); clean(w);
});
scene('The restaurant: player two still knows his key after a checkpoint is loaded', () => {
  const w = restaurant(1), all = []; w.engine.settext = (h, t) => { h.text = text(t); if (h.owner === w.p2) all.push([w.time, h.text]); }; w.leaves(); w.go(30);
  // What was on the server's list at the checkpoint is not sent again (26AFB0 in the exe), whatever moment the checkpoint is from
  const late = []; for (let t = w.time - 26000; t < w.time - 4000; t += 500) { const known = new Set(all.filter(q => q[0] <= t).map(q => q[1])), next = all.find(q => q[0] > t && !known.has(q[1]) && /pull yourself free/.test(q[1])); late.push(next ? (next[0] - t) / 1000 : 99); }
  check('he sees the line again after 2 seconds at most', Math.max(...late) <= 2.1, Math.max(...late)); check('and it always looks the same', new Set(all.map(q => q[1].replace(/\^\d/g, '')).filter(t => /pull/.test(t))).size === 1); clean(w);
});
scene('The restaurant: player two never pulls himself free', () => {
  const w = restaurant(); w.leaves(); w.go(80); const line = w.p2.f.get('cw3_hint'); check('the line with the key stays as long as he lies there', !!w.p2.link && /pull yourself free/.test(line.text) && line.f.get('alpha') === 1, line.text + ' ' + line.f.get('alpha')); clean(w);
});
scene('The start point behind the restaurant', () => {
  const w = level('restaurant_exit'), { p1, p2 } = w; w.arm(); const fall = T.falling(w, [], 7000); w.floor = p => (p.v[0] < -1147 ? 7000 : slope(p.v[0])); for (const p of [p1, p2]) p.f.set('origin', V(-1000, -100, slope(-1000))); p1.f.set('cw3_jumped', 1); w.tick(3, fall); const h = w.org(p2).v[2]; p2.f.set('origin', V(-1150, -174, 7600)); let low = 9999; w.tick(3, () => { fall(); low = Math.min(low, w.org(p2).v[2]); }); check('the edge is guarded there too: he does not fall into the trap', low > TRAP && w.org(p2).v[2] > 7600, `${h} -> ${low}, ${text(w.org(p2))}`);
});
scene('The roof: player two is there first', () => {
  for (const [apart, comes] of [[200, 1], [60, 0]]) { const w = level('finale_chopper_sequence'); w.arm(); w.tick(2); w.p2.f.set('origin', V(296, 354, 0)); w.p1.f.set('origin', V(296 - apart, 354, 0)); const was = w.org(w.p1); w.raise('finale_sequence_begin'); w.tick(1.2); check(comes ? 'player one is 200 units behind: brought to him, or the helicopter is gone' : 'player one is beside him: nobody is moved', comes ? beside(w) && w.says('brought to the roof') === 1 : d(w.org(w.p1), was) < 1, text(w.org(w.p1))); clean(w); }
});
// He runs in one direction from different places and does not let go of the key.
for (const [place, at] of [['where Price stood', [-1139, -174]], ['in the middle', [-1000, -100]], ['near the south edge', [-1060, -440]], ['near the north edge', [-1060, 170]], ['high up, near the north edge', [-880, 170]]])
  scene('The restaurant: he runs off, ' + place, () => {
    const bad = [];
    for (let a = 0; a < 360; a += 45) {
      const w = restaurant(1), k = [Math.cos(a * T.rad) * 142, Math.sin(a * T.rad) * 142]; w.isFree(); w.p2.f.set('origin', V(at[0], at[1], slope(at[0]))); w.p2.vel = [0, 0, 0]; w.go(1.3); w.keys.set(w.p2, k); w.go(8); w.keys.set(w.p2, [0, 0]); w.go(4);
      const z = w.org(w.p2).v[2]; if (w.trapped.length || z < 7600) bad.push(`${a} degrees: ${w.trapped.length ? 'the trap springs, Price dies' : 'down in the pit for good, at ' + Math.round(z)}`); if (w.errors.length) clean(w);
    }
    check('in none of eight directions does the trap spring, and he never stays down in the pit', !bad.length, bad.join(', '));
  });

// ---- the jump between the lifts -------------------------------------------------------------------------
scene('The lifts: player two is no obstacle for the jump', () => {
  const w = level('elevator'), { p1, p2 } = w, E = w.engine; w.arm(); w.floor = () => 292; const put = (p, x, y) => p.f.set('origin', V(x, y, 292)); put(p1, -650, 140); put(p2, -620, 180); w.raise('player_in_elevator'); w.tick(1);
  check('on the way up both are solid', solid(p1) && solid(p2)); w.raise('elevator_chopper_killed'); w.tick(0.5); const rig = w.rig('player_rig_juggernaut', V(-600, 150, 292)); E.playerlinktoblend(p1, rig); w.raise('elevator_chopper_crash_done'); w.tick(2);
  E.unlink(p1); E.delete(rig); put(p1, -632, 190); w.tick(0.5); put(p2, -632, 100); w.tick(0.5); check('he stands in the way, and player one gets through', !solid(p2), String(p2.contents));
  put(p1, -632, 104); w.tick(0.3); put(p1, -632, 190); w.tick(0.5); check('also after they were in each other', !solid(p2) && solid(p1), `${p1.contents} ${p2.contents}`); w.raise('replacement_elevator_in_position'); w.tick(0.5); check('until he jumps', !solid(p2));
  const jump = w.rig('player_rig', V(-564, 0, 292)); E.playerlinktoblend(p1, jump); w.tick(1); w.raise('player_jumped_to_replacement_elevator'); w.tick(3); E.unlink(p1); E.delete(jump); w.tick(1); check('then both are solid again', solid(p1) && solid(p2), `${p1.contents} ${p2.contents}`); clean(w);
});
const lift = off => { const w = level('elevator', off), yuri = new Obj('ai'), his = new T.Arr(), all = new T.Arr(); his.m.set('elevator_press_button', 'press'); all.m.set('yuri', his); w.level.f.set('scr_anim', all); yuri.f.set('animname', 'yuri'); w.arm(); w.move2(); w.floor = () => 292; yuri.f.set('origin', V(-600, 205, 292)); w.level.f.set('yuri', yuri); w.yuri = yuri; w.p1.f.set('origin', V(-600, 100, 292)); w.tick(1); w.p2.f.set('origin', V(-650, 150, 292)); w.tick(0.5); return w; };
scene('The lifts: player two is in it first', () => {
  const w = lift(), { p1, p2 } = w; p1.f.set('origin', V(-300, 0, 292)); w.tick(1); p1.f.set('origin', V(300, 0, 292)); w.tick(0.05); p1.f.set('cw3_jumped', 1); p2.f.set('origin', V(-561, 144, 292)); w.tick(1); const was = w.org(p2); w.raise('player_in_elevator'); w.tick(1);
  const [x, y] = w.org(p1).v; check('player one is put into it', x > -720 && x < -558 && y > 36 && y < 244, text(w.org(p1))); check('player two stays where he stood', d(w.org(p2), was) < 1, text(w.org(p2))); clean(w);
});
scene('The lifts: a Yuri who can be seen walks into player two', () => {
  const w = lift(['ghost_street']), { p2 } = w; p2.speed3 = null; w.raise('player_in_elevator'); w.tick(0.5); check('(55 units away: nothing)', !p2.speed3); w.yuri.f.set('origin', V(-650, 170, 292)); w.tick(0.1); const v = p2.speed3 && p2.speed3.v; check('he is pushed away from him, as the mission does with player one', v && v[1] === -200 && !v[0] && !v[2], v && v.join()); clean(w);
});
scene('The lifts: the helicopter is not shot down', () => {
  const ride = () => { const w = lift(); w.raise('player_in_elevator'); w.tick(1); for (const o of [w.yuri, w.p1, w.p2]) { const [x, y] = w.org(o).v; o.f.set('origin', V(x, y, 5200)); } w.floor = () => 5200; return w; }, failed = w => w.facts.includes('missionfailed');
  let w = ride(); w.tick(5); check('player one still stands: it goes on', !failed(w)); w.hurt(w.p1); w.tick(0.5); check('he goes down: lost, as for one player, and not after two minutes on the ground', failed(w), w.facts.slice(-3).join()); clean(w);
  w = ride(); w.hurt(w.p2); w.tick(3); check('player two is down: player one can still help him', !failed(w)); clean(w);
  w = ride(); w.raise('elevator_chopper_killed'); w.tick(1); w.p1.safe = 0; w.engine.enableinvulnerability = () => undefined; w.hurt(w.p1); w.tick(3); check('shot down: whatever happens then does not end the mission', !failed(w)); clean(w);
});
scene('The lifts: player two crouches when the helicopter hits', () => {
  const w = lift(), { p1, p2 } = w; w.raise('player_in_elevator'); w.tick(0.5); p2.stance = 'crouch'; w.raise('elevator_chopper_killed'); w.tick(0.5); check('(he may crouch until then)', p2.stance === 'crouch'); const rig = w.rig('player_rig_juggernaut', V(-600, 150, 292)); w.engine.playerlinktoblend(p1, rig); w.raise('elevator_chopper_crash_done'); w.tick(1); check('in the scene he stands: it is seen from player one\'s height', p2.link === rig && p2.stance === 'stand', p2.stance); clean(w);
});

// ---- the checkpoints ------------------------------------------------------------------------------------
// The game's own script writes them (maps/_autosave), and the mission's asks for them. Not in here: whether the game can load them, that needs two real copies.
function saving(start, stopwatch) {
  const w = level(start), E = w.engine, L = w.level.f, { p1, p2 } = w; w.arm(); w.saves = []; w.start('common_scripts/utility', 'flag_init', w.level, ['game_saving']);
  Object.assign(E, { savegamenocommit: (_, name) => { w.saves.push({ time: w.time, made: 0, well: [p1, p2].every(p => !p.link && !p.frozen && p.armed && !w.down(p) && [...p.weapons.keys()].some(x => /m4|xm25/.test(x)) && !p.f.get('cw3_held') && !p.f.get('cw3_ride')) }); return w.saves.length; }, commitsave(_, n) { w.saves[n - 1].made = w.time; },
    commitwouldbevalid: () => 1, issaverecentlyloaded: () => 0, issavesuccessful: () => 1, ismeleeing: () => 0, isfiring: s => +!!s.fires, getfractionmaxammo: () => 1, getaispeciesarray: () => list([]), getnodearray: () => list([]), setpulsefx() { }, settenthstimer() { } });
  L.set('_extra_autosave_checks', new Arr()); L.set('dopickyautosavechecks', 1); L.set('autosave_threat_check_enabled', 0); for (const p of [p1, p2]) w.start('maps/_utility', 'ent_flag_init', p, ['player_has_red_flashing_overlay']); w.raise('can_save'); w.move2(); w.tick(1); w.saves.length = 0;
  w.asks = name => w.start('maps/_utility', 'autosave_by_name', w.level, [name]); w.made = () => w.saves.filter(s => s.made); w.shoots = on => { p2.fires = on; };
  w.clock = seconds => { L.set('stopwatch', seconds); w.ends = w.time + seconds * 1000; w.raise('top_floor_countdown_start'); w.start('maps/dubai_code', 'top_floor_autosaves', w.level); }; w.left = s => (w.ends - s.time) / 1000; w.until = left => w.tick((w.ends - w.time) / 1000 - left); // until so many seconds are left
  return w;
}
const lefts = w => w.made().map(s => Math.round(w.left(s))).join();
scene('Checkpoints: the lobby, at the top of the escalators', () => {
  const w = saving('lobby'); w.shoots(1); w.raise('lobby_combat_top'); w.tick(20); check('not while somebody shoots', !w.made().length); w.shoots(0); w.tick(4); check('then one', w.made().length === 1, w.saves.length); check('both stand there, free, with their guns', w.made().every(s => s.well)); clean(w);
});
scene('Checkpoints: none in the lifts from which nobody comes back alive', () => {
  let w = saving('elevator'); w.shoots(1); w.asks('the_one_before'); w.tick(3); w.raise('player_in_elevator'); w.tick(19); w.raise('elevator_chopper_preattack'); w.tick(1); w.shoots(0); w.tick(20); check('none while the helicopter shoots at them, also when nobody shoots back', !w.made().length, w.saves.length); w.raise('elevator_chopper_killed'); w.tick(4); check('but when it is down', w.made().length === 1); clean(w);
  w = saving('elevator'); w.raise('player_in_elevator'); w.raise('elevator_chopper_preattack'); w.raise('elevator_chopper_killed'); w.shoots(1); w.asks('elevator_jump_start'); w.tick(6); w.raise('replacement_elevator_in_position'); w.tick(0.5); w.shoots(0); w.tick(6); check('none in the seconds for the jump', !w.made().length, w.saves.length); w.raise('player_jumped_to_replacement_elevator'); w.raise('player_finished_jump_to_replacement_elevator'); w.tick(4); check('but in the second lift', w.made().length === 1); clean(w);
});
scene('Checkpoints: in the lift, before the helicopter comes', () => {
  // 3.5 s after the flag the doors are shut and there is nobody left to shoot at, the helicopter comes 15.5 s later (run 2026-12-24-16-36-48)
  const w = saving('elevator'); w.shoots(1); w.asks('before_the_lift'); w.tick(15); w.raise('player_in_elevator'); w.tick(3.5); check('(they shot until the doors were shut: none yet)', !w.made().length); w.shoots(0); w.tick(15.5); check('the one that was asked for before the lift is made on the way up', w.made().length === 1, w.saves.length); check('both stand there, free, with their guns', w.made().every(s => s.well));
  w.raise('elevator_chopper_preattack'); w.tick(1); w.asks('another'); w.tick(12); check('none any more when the helicopter is there', w.made().length === 1, w.made().length); w.raise('elevator_chopper_killed'); w.tick(4); check('but when it is down', w.made().length === 2, w.made().length); clean(w);
});
scene('Checkpoints: player two alone shoots before the jump', () => {
  for (const [on, of, joins] of [[10, 40, 1], [120, 120, 1], [120, 120, 0]]) {
    const w = saving('elevator'), { p1, p2 } = w, E = w.engine; w.floor = () => 292; for (const p of [p1, p2]) p.f.set('origin', V(-650 + p.n * 50, 150, 292)); w.raise('player_in_elevator'); w.raise('elevator_chopper_preattack'); w.raise('elevator_chopper_killed'); w.tick(0.5); const rig = w.rig('player_rig_juggernaut', V(-600, 150, 292)); E.playerlinktoblend(p1, rig); w.raise('elevator_chopper_crash_done'); w.tick(1); E.unlink(p1); E.delete(rig); E.disableweapons(p1); p1.f.set('origin', V(-600, 150, 292)); w.tick(0.5); check('(after the crash player two is on his own feet)', !p2.link && !p2.frozen);
    let n = 0; const fires = () => { p2.fires = +(p2.armed && n++ % of < on); }; fires(); w.asks('elevator_jump_start'); w.tick(6, fires); w.raise('replacement_elevator_in_position'); w.tick(1, fires); check(`he would shoot ${on / 20} of every ${of / 20} s: it is made before the 7 seconds begin`, w.made().length === 1, w.saves.length + ' tries');
    const jump = w.rig('player_rig', V(-564, 0, 292)); E.playerlinktoblend(p1, jump); if (joins) w.tick(1); w.raise('player_jumped_to_replacement_elevator'); w.tick(joins ? 3 : 0.2); E.unlink(p1); E.delete(jump); w.tick(1); check('after the jump he has his gun again' + (joins ? '' : ', also when he did not see it from inside'), p2.armed && p2.held !== 'none', p2.armed + ' ' + p2.held); clean(w);
  }
});
scene('Checkpoints: the end of the lounge', () => {
  const made = [];
  for (const gap of [4, 6, 7, 8, 9, 10, 11, 12, 14]) {
    const w = saving('elevator'); w.clock(240); w.tick(11); w.raise('player_at_top_floor'); w.asks('top_floor_start'); w.tick(12); w.raise('top_floor_lounge_combat_1'); w.tick(8); w.raise('top_floor_lounge_combat_2'); w.tick(6); w.raise('top_floor_lounge_combat_3'); w.tick(gap); const from = w.time; w.raise('top_floor_lounge_clear'); w.tick(20); made.push(w.made().filter(s => s.time >= from).length); clean(w);
  }
  check('one when it is clear, however long the last wave took, and not two', made.join() === '1,1,1,1,1,1,1,1,1', made.join());
  const w = saving('elevator'); w.clock(240); w.shoots(1); w.tick(11); w.raise('player_at_top_floor'); w.tick(5); for (const f of ['top_floor_lounge_combat_1', 'top_floor_lounge_combat_2', 'top_floor_lounge_combat_3']) w.raise(f); w.tick(5); w.until(40); w.raise('top_floor_lounge_clear'); w.until(20); w.shoots(0); w.tick(8); check('(still asked for when the floor falls: too little time was left)', !w.made().length && !!w.flag('game_saving'));
  const from = w.time; w.raise('chopper_restaurant_strafe_run'); w.tick(7.15); w.thread(w.fn('maps/_utility', 'autosave_now'), w.level, [1]); w.settle(); w.tick(3); check('that one does not stand in the way of the mission\'s own in the falling restaurant', w.made().some(s => s.time - from >= 7100), w.made().map(s => (s.time - from) / 1000).join()); clean(w);
});
scene('Checkpoints: the start point with one minute on the clock', () => {
  const w = saving('restaurant_entrance'); w.clock(60); w.asks('restaurant_entrance'); w.tick(15); check('there is one', w.made().length >= 1 && w.left(w.made()[0]) > 30, lefts(w)); const n = w.made().length; w.shoots(1); w.asks('late'); w.until(28); w.shoots(0); w.tick(10); check('but none with less than 30 seconds left', w.made().length === n, lefts(w)); clean(w);
});
scene('Checkpoints: the top floor', () => {
  let w = saving('elevator'); w.clock(240); w.shoots(1); w.tick(11); w.raise('player_at_top_floor'); w.asks('top_floor_start'); w.tick(1); w.shoots(0); w.tick(12); check('somebody shot in the lift until the doors were open: one is made up for', w.made().length === 1 && w.left(w.made()[0]) > 200, lefts(w)); check('both stand there, free, with their guns', w.made().every(s => s.well)); clean(w);
  w = saving('elevator'); w.clock(240); w.tick(11); w.raise('player_at_top_floor'); w.asks('top_floor_start'); w.tick(12); const n = w.made().length; w.raise('top_floor_lounge_combat_1'); w.tick(10); w.raise('top_floor_lounge_combat_2'); w.tick(12); check('a quick pair that holds its fire gets the mission\'s own, and not one more', n === 2 && w.made().length === 3, lefts(w)); clean(w);
  w = saving('elevator'); w.clock(240); w.tick(11); w.raise('player_at_top_floor'); w.asks('top_floor_start'); w.tick(12); w.shoots(1); w.until(160); const before = w.made().length; w.raise('top_floor_lounge_combat_1'); w.tick(15); w.raise('top_floor_lounge_combat_2'); w.tick(5); w.shoots(0); w.tick(5); check('a slow pair, too late for the mission\'s own: one in the lounge', w.made().length === before + 1 && w.left(w.made().at(-1)) >= 120, lefts(w)); check('both stand there, free, with their guns', w.made().every(s => s.well)); clean(w);
});
scene('Checkpoints: none when there is too little time left', () => {
  const late = (from, flags, what, some) => { const w = saving('elevator'); w.clock(240); w.shoots(1); w.tick(11); w.raise('player_at_top_floor'); w.tick(5); for (const f of flags) w.raise(f); w.until(from); const n = w.made().length; w.shoots(0); w.tick(7); check(what, w.made().length - n === some, lefts(w)); return w; }, lounge = ['top_floor_lounge_combat_1', 'top_floor_lounge_combat_2'];
  let w = late(110, lounge, 'the lounge is not half done, 110 seconds left', 0); clean(w); late(130, lounge, '130 seconds left: yes', 1); late(80, [...lounge, 'top_floor_lounge_combat_3'], 'the last wave, 80 seconds left', 0); late(100, [...lounge, 'top_floor_lounge_combat_3'], '100 seconds left: yes', 1); w = late(25, [...lounge, 'top_floor_lounge_combat_3', 'top_floor_lounge_clear'], 'the lounge is clear, 25 seconds left', 0);
  w.raise('chopper_restaurant_strafe_run'); w.tick(0.2); check('in the restaurant they are allowed again', w.level.f.get('savehere') === undefined); w = late(50, [...lounge, 'top_floor_lounge_combat_3', 'top_floor_lounge_clear'], '50 seconds left: yes', 1); clean(w);
});
scene('Checkpoints: the one in the falling restaurant', () => {
  const w = saving('restaurant_destruction'); w.raise('chopper_restaurant_strafe_run'); const rig = w.rig('player_rig', V(0, 0, 0)); w.engine.playerlinktoblend(w.p1, rig); w.tick(6.3); w.start('common_scripts/utility', 'flag_clear', w.level, ['can_save']); w.tick(0.2); // two seconds without, because of the one in the lounge
  w.thread(w.fn('maps/_utility', 'autosave_now'), w.level, [1]); w.settle(); w.tick(3); check('it is made, whatever the lounge has left behind', w.made().length === 1, w.saves.length); w.raise('restaurant_player_falling_to_death'); w.start('common_scripts/utility', 'flag_clear', w.level, ['can_save']); w.tick(0.2); check('but none when player one falls to his death', !w.flag('can_save')); clean(w);
});

// ---- after the crash ------------------------------------------------------------------------------------
scene('No arrow to the partner in the last scenes, wherever the level starts', () => {
  for (const [start, flags] of [['finale_crash_site', ['finale_chopper_crash_complete']], ['finale_beatdown', ['end_finale_showdown', 'beatdown_tackle_start']], ['finale_ending', ['end_of_credits']]]) { const w = level(start); for (const f of flags) w.raise(f); w.tick(3); w.raise('coop_show_constant_icon'); w.tick(1); check(start, !w.flag('coop_show_constant_icon')); clean(w); }
  const w = level('finale_chopper_sequence'); w.tick(3); w.raise('coop_show_constant_icon'); w.tick(1); check('(before the crash there is one)', !!w.flag('coop_show_constant_icon')); clean(w);
});

// ---- after the credits ----------------------------------------------------------------------------------
scene('The last picture waits for a key', () => {
  for (const pressed of [1, 0]) {
    const w = level('finale_ending'), { p1, p2 } = w; w.engine.takeallweapons(p1); let on = 0; w.tick(1); const go = w.level.f.get('player'), notify = w.notify; w.notify = function (o, n, a) { if (o === go && n === 'tospecops') on = on || w.time; return notify.call(this, o, n, a); };
    w.raise('end_of_credits'); const from = w.time; w.tick(6.4); check('(the mission shows its pictures)', !on); w.tick(0.5); const line = w.huds.find(h => h.owner === p2 && /CONTINUE_TO_SPECIAL_OPS/.test(h.text || '')); check('player two gets the same line', !!line && !line.gone); const key = w.keyed.find(k => k[0] === p2 && k[2] === '+gostand');
    if (pressed) { w.tick(3); check('nothing happens by itself', !on); check('(his jump key says something)', !!key); w.notify(p2, key ? key[1] : '', []); w.settle(); w.tick(0.1); check('his key ends the picture for both', !!on); } else { w.tick(31); check('nobody presses anything: after half a minute it goes on', on - from > 30000 && on - from < 38000, (on - from) / 1000); }
    check('and the line is gone', !!line && line.gone === 1); clean(w);
  }
});
done();
