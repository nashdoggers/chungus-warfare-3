'use strict';
// Dust to Dust (dubai) and Down the Rabbit Hole (rescue_2).
const fs = require('fs'), path = require('path');
const T = require('../standin.js'), { Obj, Arr, V, list, text, ignored, d, check, scene, clean, beside } = T;
T.zones.push('dubai.ff', 'rescue_2.ff', 'sp_dubai.ff');
const playedGame = o => T.playedGame({ template: null, start: 'default', ...o });

// ---- my missions ----------------------------------------------------------------------------------
const FLAGS = {
  dubai: 'lobby_combat_top replacement_elevator_in_position player_at_top_floor top_floor_lounge_combat_1 top_floor_lounge_combat_2 top_floor_lounge_combat_3 top_floor_lounge_clear restaurant_player_falling_to_death intro_complete player_dynamic_move_speed remove_player_juggernaut player_leaving_map player_in_elevator elevator_chopper_preattack elevator_chopper_killed elevator_chopper_crash_done player_jumped_to_replacement_elevator player_finished_jump_to_replacement_elevator top_floor_countdown_start restaurant_destruction chopper_restaurant_strafe_run restaurant_sequence_complete finale_sequence_begin finale_player_jump_successful finale_chopper_crash_complete end_finale_showdown restaurant_destruction_player_over_ledge player_started_draw start_finale_showdown beatdown_tackle_start beatdown_start_success finale_crawl_lookup vo_finale_roof_start beatdown_failure stop_makarov_blobshadow level_end end_of_credits fadeout_at_end_done drop_player_elevator update_obj_pos_elevator_jump_complete elevator_doors_closed elevator_button_pressed elevator_initial_short_drop elevator_initial_big_drop yuri_no_juggernaut_spawned intro_truck_left update_obj_pos_exterior_on_yuri update_obj_pos_lobby_upper_floor exterior_juggernaut_paired_setup exterior_juggernaut_paired_start exterior_juggernaut_paired_complete yuri_in_elevator lobby_yuri_to_elevator top_floor_yuri_grenade_start top_floor_yuri_grenade_thrown',
  rescue_2: 'elevator_one_done_moving elevator_one_ambush cave_runner_close_door start_bay_combat hard_targets_dead player_mount_rappel player_starts_rappel start_bottom_defend cavern_run_to_heli kill_rescue_heli rescue_backup_heli_dead begin_player_shellshock start_delta_retreat cavern_player_gets_on_heli cavern_restart_snow lots_of_time start_chase bottom_breach_started cavern_drop_down cavern_door_open cavern_defend_wave_1 spawn_in_last_subs',
};
function mine(map, start = 'default', more) {
  let w;
  w = playedGame({
    script: map === 'dubai' ? 'sp_dubai' : map, start,
    prepare: x => {
      const E = x.engine; x.speed = {}; x.hud = []; x.zones = {};
      Object.assign(E, {
        gettagorigin: s => x.org(s), getplayerangles: s => s.angles, allowprone(s, v) { s.prone = v; }, allowjump(s, v) { s.jump = v; }, setviewkickscale(s, v) { s.kick = v; }, setmovespeedscale(s, v) { s.speed = v; },
        istouching: (s, z) => +!!(z.box && z.box(x.org(s))), nightvisiongogglesforceoff(s) { s.goggles = 0; }, setactionslot(s, n, v) { s.slot = v; },
        dodamage(s, n) { if (s.safe) return; const h = s.f.get('health') - n; x.facts.push(`damage ${s.n} ${Math.round(n)}`); if (h > 0) s.f.set('health', h); else x.hurt(s); },
      });
      const ents = E.getentarray; E.getentarray = (s, v, k) => (v === 'script_model' ? list(x.spawned.filter(o => !o.gone && o.kind === 'script_model')) : ents(s, v, k));
      E.getent = (s, v, k) => [...x.spawned, ...Object.values(x.zones)].find(o => !o.gone && o.f.get(k) === v) || x.ents[v];
      const del = E.delete; E.delete = s => { del(s); for (const p of [x.p1, x.p2]) if (p.link === s) p.link = null; };
      const nc = E.newclienthudelem, nh = E.newhudelem; E.newclienthudelem = (s, o) => { const h = nc(s, o); x.hud.push(h); return h; }; E.newhudelem = s => { const h = nh(s); x.hud.push(h); return h; };
      E.setshader = (h, n) => { h.shader = n; }; const fx = new Arr(); fx.m.set('yuri_muzzle_flash', 1); x.level.f.set('_effect', fx);
      E.setblur = (s, n) => { x.blur = n; }; E.visionsetnaked = (s, n) => { x.colours.push(n); }; x.colours = []; E.settenthstimer = (h, n) => { h.timer = n; }; E.setpulsefx = () => undefined; E.getlevelticks = () => x.time / 50;
      if (more) more(x);
    },
    mission: x => {
      const L = x.level.f; // the first lines of dubai's main make its flags; rescue_2 makes them after _load (here: also now, but our file must wait)
      for (const n of FLAGS[map].split(' ')) x.start('common_scripts/utility', 'flag_init', x.level, [n]);
      L.set('player_killed_ai_count', 0); L.set('secondaryweapon', 'm4m203_acog');
      x.thread(x.fn('maps/_cw3_' + map, 'main'), x.level, []);
    },
  });
  for (const p of [w.p1, w.p2]) { p.f.set('ignoreme', 0); p.f.set('angles', V(0, 90, 0)); }
  w.raise = n => { w.start('common_scripts/utility', 'flag_set', w.level, [n]); };
  w.rig = (name, at) => { const o = new Obj('script_model'); o.f.set('origin', at); o.f.set('animname', name); o.f.set('classname', 'script_model'); w.spawned.push(o); return o; };
  // the mission's own clock with the hidden setting (0 seconds), as the mission starts it when its flag comes
  w.clock = seconds => { w.raise('top_floor_countdown_start'); L().set('stopwatch', seconds); if (!seconds) { w.start('maps/dubai_finale', 'finale_makarov_escaped', w.level, []); } };
  const L = () => w.level.f;
  w.has = t => w.log.some(l => l.includes(t));
  return w;
}
const free = p => !p.link && !p.frozen && p.armed && !p.safe;

scene('Dubai: van, armour, lift, crash, jump', () => {
  const w = mine('dubai'), E = w.engine, L = w.level.f; w.arm();
  check('models in time', ['fullbody_juggernaut', 'body_juggernaut_nogear', 'head_price_africa', 'head_fso_a'].every(m => w.facts.includes('model ' + m)));
  check('one black screen for both', L.get('black_overlay') && L.get('black_overlay').owner === null && L.get('black_overlay').f.get('alpha') === 0);
  E.freezecontrols(w.p1, 1); E.disableweapons(w.p1); w.tick(1); w.move2(); w.tick(13);
  check('van, 14 s in the dark: player two is beside him, frozen and safe', beside(w) && w.p2.frozen && w.p2.safe && !w.p2.armed);
  check('both in the armour', w.p1.model === 'fullbody_juggernaut' && w.p2.model === 'fullbody_juggernaut', w.p1.model + ' / ' + w.p2.model);
  const rig = w.rig('player_rig_juggernaut', V(200, 0, 0)); E.playerlinktoblend(w.p1, rig); w.raise('player_dynamic_move_speed'); w.tick(1);
  check('the scene is shared', w.p2.link === rig && w.p2.frozen);
  check('armour rules', w.p2.jump === 0 && w.p2.prone === 0 && w.p2.kick === 0.3 && w.hud.some(h => h.owner === w.p2 && h.shader === 'juggernaut_overlay_half' && !h.gone));
  w.tick(5); E.unlink(w.p1); E.delete(rig); E.enableweapons(w.p1); E.freezecontrols(w.p1, 0); w.raise('intro_complete'); w.tick(1);
  check('then he is free beside player one', free(w.p2) && beside(w));
  w.p1.f.set('adjusted_baseline', 0.275); w.tick(2); check('player one is slowed down, he is not (his own place counts: play-dubai.js)', w.p2.speed === 0.5, String(w.p2.speed));
  // the lift: player one walks in, player two is far behind
  w.floor = p => 292; w.p1.f.set('origin', V(-650, 140, 292)); w.p2.f.set('origin', V(-100, 80, 292)); w.raise('player_in_elevator'); w.tick(0.2);
  const o = w.org(w.p2).v; check('player two is put into the lift', o[0] > -720 && o[0] < -558 && o[1] > 52 && o[1] < 228 && d(w.org(w.p2), w.org(w.p1)) > 40, text(w.org(w.p2)));
  // player two is down when the helicopter is hit
  w.hurt(w.p2); w.tick(1); check('(player two down)', w.down(w.p2)); w.raise('elevator_chopper_killed'); w.tick(2.5);
  check('he gets up for the scene', !w.down(w.p2) && w.p2.safe && w.p1.safe);
  w.raise('elevator_chopper_crash_done'); const r2 = w.rig('player_rig_juggernaut', V(-600, 150, 292)); E.playerlinktoblend(w.p1, r2); w.tick(1); check('crash: shared scene', w.p2.link === r2);
  check('the helmet breaks', w.hud.some(h => h.owner === w.p2 && h.shader === 'juggernaut_damaged_overlay' && !h.gone) && w.hud.filter(h => h.shader === 'juggernaut_overlay_half').every(h => h.gone));
  w.raise('remove_player_juggernaut'); r2.f.set('animname', 'player_rig'); w.tick(1);
  check('armour off, two different heads', w.p1.model === 'body_juggernaut_nogear+head_price_africa' && w.p2.model === 'body_juggernaut_nogear+head_hero_yuri_a', w.p1.model + ' / ' + w.p2.model);
  check('and its rules too', w.p2.jump === 1 && w.p2.prone === 1 && w.p2.speed === 1 && w.p2.kick === 1);
  E.unlink(w.p1); E.delete(r2); w.tick(1); check('free, but nobody can be hurt', !w.p2.link && !w.p2.frozen && w.p2.safe && w.p1.safe);
  w.p2.f.set('origin', V(-600, 150, -400)); w.tick(0.3); check('out of the shaft', beside(w), text(w.org(w.p2)));
  // the jump: the arms are 90 units away until the blend is over
  const r3 = w.rig('player_rig', V(-700, 260, 292)), step = V(-660, 170, 292), half = new Obj('x'); half.f.set('origin', step); w.p1.link = half; w.tick(0.7); w.p1.link = r3; w.tick(0.5);
  check('jump: shared scene', w.p2.link === r3 && w.p2.f.get('cw3_ride') === 'scene', String(w.p2.f.get('cw3_ride')));
  w.raise('player_jumped_to_replacement_elevator'); w.tick(4); E.unlink(w.p1); E.delete(r3); w.tick(1); check('both in the second lift', beside(w) && w.p2.safe);
  E.disableinvulnerability(w.p1); w.notify(w.level, 'elevator_doors_opening', []); w.settle(); w.tick(0.2); check('at the top both can be hurt again', !w.p1.safe && free(w.p2));
  // restaurant
  w.p2.f.set('origin', V(300, 300, 292)); w.raise('chopper_restaurant_strafe_run'); w.tick(0.1); check('restaurant: player two safe and without gun', w.p2.safe && !w.p2.armed);
  const r4 = w.rig('player_rig', V(-900, 0, 292)); E.playerlinktoblend(w.p1, r4); w.tick(1); check('pulled into the scene', w.p2.link === r4); w.tick(3);
  E.unlink(w.p1); E.delete(r4); clean(w);
});

// The mission's own last scenes, from the crash on, with the lengths and marks of its animations in seconds (read from the level file).
// The mission's scripts are the real ones, only what an animation does is played here.
const HOLD = 1.33, MOVES = {
  player_rig: { finale_wake: 15.33, finale_wake_idle: [HOLD], finale_crawl01: 2.67, finale_crawl01_idle: [HOLD], finale_crawl02: 3.33, finale_crawl02_idle: [HOLD], finale_crawl03: 3.67, finale_crawl03_idle: [HOLD], finale_draw: 14, finale_draw_fail: 14, finale_draw_fail_blend: [14, 14], finale_showdown: 7.5,
    beatdown_idle_1_look: 6.33, beatdown_tackle_start: 4.87, beatdown_tackle: 6.2, beatdown_choke: 8.73, beatdown_slam: 67.27, beatdown_smoking_idle: 16.73, beatdown_additive: 2.87, beatdown_fail_2: 5.67 },
  makarov: { finale_wake: 25, finale_wake_idle: [HOLD], finale_draw: 14, finale_draw_fail: 20, finale_draw_fail_blend: [20, 20, 20, 20, 20], finale_showdown: 7.5, beatdown_idle_1: 8.5, beatdown_tackle: 6.2, beatdown_choke: 8.73, beatdown_slam: 67.27, beatdown_hanging_idle: [15.6], beatdown_fail_2: 5.67 },
  deagle: { finale_draw: 7.8, finale_draw02: 6.2, finale_draw_fail: 20, finale_showdown: 7.5, beatdown_idle_1: 8.5, beatdown_tackle: 6.2, beatdown_fail_2: 5.67 }, yuri: { restaurant_idle: [9.6], finale_showdown: 7.5 },
  fx_char_light_rig: { beatdown_idle_1: 8.5, beatdown_tackle: 6.2, beatdown_choke: 8.73, beatdown_slam: 67.27 }, ropea: { beatdown_idle_1: [HOLD], beatdown_choke: 8.73, beatdown_slam: 67.27, beatdown_hanging_idle: [15.6] }, ropeb: { beatdown_choke: 8.73, beatdown_slam: 67.27, beatdown_hanging_idle: [15.6] },
  player_body: { beatdown_slam: 67.27, beatdown_smoking_idle: 16.73 }, cigar: { beatdown_slam: 67.27, beatdown_smoking_idle: 16.73 }, zippo: { beatdown_slam: 67.27 },
}, MARKS = {
  'makarov/finale_draw_fail': { stopcrawl: 8.67 }, 'deagle/finale_draw_fail': { mfire: 13.67 }, 'player_rig/finale_showdown': { slowmo_start: 2.67, slowmo_end: 4.5 }, 'makarov/beatdown_idle_1': { fail: 2.17, fire: 4.83 }, 'makarov/beatdown_fail_2': { fire: 4.67 },
  'player_rig/beatdown_tackle_start': { idle2: 3.13 }, 'player_rig/beatdown_tackle': { hint: 2.67, fail: 2.83 }, 'player_rig/beatdown_choke': { mash_start: 5.03, mash_end: 8.7 }, 'player_rig/beatdown_slam': { hint: 6.9, fail: 7.1 }, 'player_rig/beatdown_smoking_idle': { start_fade: 10.57, end_fade: 14.07, start_credits: 16.4 }, 'yuri/finale_showdown': { dropgun: 3.4 },
}, STARTS = { 'yuri/finale_showdown': [242.5, -356.1, -0.3], 'makarov/finale_showdown': [214.9, -109.6, -0.3], 'makarov/finale_wake': [60.2, -211.8, -0.3], 'makarov/finale_draw': [154.6, -94.2, -0.3], 'yuri/restaurant_idle/0': [-452.4, -457.6, -145.2] };
const NODE = V(532.5, 1.3, 8105.3), plus = (a, b) => V(...a.v.map((x, i) => x + b[i]));
const PILOT = fs.readFileSync(path.join(__dirname, '../../src/pilot.c'), 'utf8'), RHYTHM = /tap\(uint32_t key, int t\) \{ return t % (\d+) < (\d+) \?/.exec(PILOT).slice(1).map(Number); // how the test players tap a key: ms from press to press, ms down
function finale(w) {
  const E = w.engine, L = w.level.f, length = {}, all = new Arr(); L.set('scr_anim', all);
  for (const [who, moves] of Object.entries(MOVES)) {
    const a = new Arr(); all.m.set(who, a);
    for (const [k, v] of Object.entries(moves)) { const n = who + '/' + k; if (Array.isArray(v)) { a.m.set(k, list(v.map((_, i) => n + '/' + i))); v.forEach((x, i) => { length[n + '/' + i] = x; }); } else { a.m.set(k, n); length[n] = v; } }
  }
  w.trees.set('maps/_audio', { get: name => ({ name: { text: name }, file: 'maps/_audio', params: [], body: [] }) }); // sounds: nothing happens
  const place = at => { const o = new Obj('script_origin'); o.f.set('origin', at); o.f.set('angles', V(0, 0, 0)); return o; }, node = w.ents.finale_scripted_node = place(NODE);
  const begin = (at, n) => plus(at, STARTS[n] || [0, 0, 0]), goes = (s, at) => { s.f.set('origin', at); };
  const play = (s, flag, n, rate = 1, alone) => { const p = s.play && s.play.get(n); if (alone && !p) s.play = null; s.play = s.play || new Map(); if (p) p.rate = rate; else s.play.set(n, { flag, t: 0, rate }); };
  // As the engine does it: it moves an actor by "teleport" only when no player has a free line to the place or to him, wherever he
  // looks. (No walls here, but the street and the restaurant are far below the roof.)
  const sees = at => [w.p1, w.p2].some(p => Math.abs(w.org(p).v[2] - at.v[2]) < 200 && d(w.org(p), at) < 4000);
  w.refused = 0;
  Object.assign(E, {
    isai: (_, s) => +(s && s.kind === 'ai'), getstartorigin: (_, at, a, n) => begin(at, n), getstartangles: () => V(0, 0, 0), forceteleport: goes, teleport(s, at) { if (d(w.org(s), at) > 100 && (sees(at) || sees(w.org(s)))) { w.refused++; return 0; } goes(s, at); return 1; },
    stopanimscripted(s) { s.play = s.scene = null; }, animcustom(s) { s.play = s.scene = null; s.pose = s.f.get('_first_frame_anim'); }, animscripted(s, flag, at, a, n) { s.play = s.pose = null; play(s, flag, n); s.scene = begin(at, n); goes(s, s.scene); },
    getanimlength: (_, n) => length[n] ?? 0.1, getanimtime: (s, n) => { const p = s.play && s.play.get(n); return p ? p.t / length[n] : 0; }, getnotetracktimes: (_, n, mark) => list(MARKS[n] && MARKS[n][mark] !== undefined ? [MARKS[n][mark] / length[n]] : []), animhasnotetrack: () => 0,
    setflaggedanimknob(s, flag, n, weight, blend, rate) { play(s, flag, n, rate, 1); }, setflaggedanimknobrestart(s, flag, n, weight, blend, rate) { s.play = null; play(s, flag, n, rate); }, setflaggedanim(s, flag, n, weight, blend, rate) { play(s, flag, n, rate); },
    kill(s) { if (s.kind !== 'ai') throw new Error('a player killed'); s.gone = 1; w.facts.push(`dead: ${s.f.get('animname')}${s.hurtable === 0 ? ', but he can\'t be hurt' : ''}${shows(s, w.p2) ? '' : ', player two can\'t see him'}`); w.notify(s, 'death', []); },
    gettagorigin: (s, tag) => (s.kind === 'ai' && tag === 'tag_eye' ? plus(w.org(s), [0, 0, 60]) : w.org(s)),
  });
  const alive = E.isalive; E.isalive = (_, p) => (p && p.kind === 'ai' ? +!p.gone : alive(_, p));
  const move = w.move; w.move = () => {
    move();
    for (const s of w.spawned) {
      if (s.gone || !s.play) continue;
      if (s.scene) goes(s, s.scene); // an actor in a scene is where the scene has him, whatever moved him in between
      for (const [n, p] of [...s.play]) {
        const before = p.t; p.t = Math.min(length[n], p.t + 0.05 * p.rate);
        for (const [m, t] of [...Object.entries(MARKS[n] || {}), ['end', length[n]]]) if (before < t && p.t >= t - 1e-6) { w.notify(s, p.flag, [m]); w.settle(); }
      }
    }
  };
  w.man = (name, at) => { const o = new Obj('ai'); o.visible = 1; o.f.set('origin', at); o.f.set('animname', name); w.spawned.push(o); L.set(name, o); return o; };
  // Yuri after the split: he lies in the restaurant, in the mission's loop without an end
  w.lies = (yuri, at) => { const o = place(plus(at, STARTS['yuri/restaurant_idle/0'].map(x => -x))); w.thread(w.fn('maps/_anim', 'anim_loop_solo'), o, [yuri, 'restaurant_idle']); w.settle(); };
  // What the mission starts after the crash, in its order. Its Yuri comes from the street when the level starts here.
  w.crash = () => {
    const go = (n, self) => w.start('maps/dubai_finale', n, self);
    w.start('maps/_anim', 'addnotetrack_customfunction', w.level, ['yuri', 'dropgun', w.fn('maps/dubai_anim', 'finale_yuri_death'), 'finale_showdown']);
    go('monitor_button_presses', w.level); go('finale_beatdown_sequence', w.level); go('finale_crash_site_makarov_think', w.man('makarov', V(448.5, -105.5, 8102))); go('finale_crash_site_player', w.level);
    go('finale_crash_site_yuri_think', L.get('yuri') || w.man('yuri', V(5664, -256, 32)));
  };
  // The keys of a player for so many seconds: what: which ones he taps, in the rhythm of the test players; late: ms
  w.taps = (seconds, ones, twos, late = 0, each) => { const down = () => +((w.time + 50 + late) % RHYTHM[0] < RHYTHM[1]), set = v => { for (const k of ones.split(' ')) w.p1[k] = v; for (const k of twos.split(' ')) w.p2[k] = v; }; set(down()); w.tick(seconds, () => { if (each) each(); set(down()); }); set(0); };
  w.failed = () => w.facts.includes('missionfailed');
  w.until = (flag, ones, twos, most = 60, each) => { for (const end = w.time + most * 1000; !w.flag(flag) && !w.failed() && w.time < end;) w.taps(0.05, ones, twos, 0, each); };
}
const shows = (s, p) => !((s.mask || 0) & p.n);
const ours = w => { const mine = w.errors.filter(e => e.includes('maps/_cw3')); check('no error in our scripts', !mine.length, mine.slice(0, 5).join('\n      ')); }; // (the mission's own look for things the stand-in doesn't have)
const ALL = 'fire use aims'; // what the test players tap, all three together, whatever is asked
const turn = a => ((a + 540) % 360) - 180;
// The camera is 60 units above his feet. Tied so that the view turns with the thing he is tied to, it is 60 units along that thing's own up (measured in the run 2026-12-24-15-34-29).
const up = a => { const [p, y, r] = a.v.map(x => x * T.rad), [sp, cp, sy, cy, sr, cr] = [Math.sin(p), Math.cos(p), Math.sin(y), Math.cos(y), Math.sin(r), Math.cos(r)]; return V(cr * sp * cy + sr * sy, cr * sp * sy - sr * cy, cr * cp); };
const looks = p => (p.tie === 'absolute' && p.link ? p.link.f.get('angles') : p.angles), camera = p => plus(p.f.get('origin'), (p.tie === 'absolute' && p.link ? up(looks(p)) : V(0, 0, 1)).v.map(x => x * 60));
// How far his view is off the man: [to the side, up or down], and how steep it is.
const off = (p, man) => { const a = camera(p).v, b = plus(man.f.get('origin'), [0, 0, 60]).v, v = looks(p).v; return [turn(Math.atan2(b[1] - a[1], b[0] - a[0]) / T.rad - v[1]), turn(-Math.atan2(b[2] - a[2], Math.hypot(b[0] - a[0], b[1] - a[1])) / T.rad - v[0]), turn(v[0])].map(Math.abs); };

// The split in the restaurant and everything after it. begin: the start point, or nothing for the restaurant itself.
function ending(begin) {
  const w = mine('dubai', begin || 'restaurant_destruction', x => {
    const E = x.engine;
    Object.assign(E, {
      gettagangles: s => s.look || V(0, 180, 0), anglestoforward: (_, a) => { const [p, y] = a.v.map(x => x * T.rad); return V(Math.cos(p) * Math.cos(y), Math.cos(p) * Math.sin(y), -Math.sin(p)); }, vectordot: (_, a, b) => (a && b ? a.v.reduce((n, x, i) => n + x * b.v[i], 0) : 0) /* the mission asks for a tag that isn't there */, vectortoangles: (_, { v }) => V((-Math.atan2(v[2], Math.hypot(v[0], v[1])) / T.rad + 360) % 360, Math.atan2(v[1], v[0]) / T.rad, 0), moveto(s, at) { s.f.set('origin', at); }, anglestoup: (_, a) => up(a), hideviewmodel(s) { s.gunhidden = 1; }, freezecontrols(s, v) { s.frozen = +v; },
      settext(h, t) { h.text = t; }, setcandamage(s, v) { s.hurtable = v; }, viewkick(s) { s.kicked = (s.kicked || 0) + 1; }, usebuttonpressed: s => s.use || 0, adsbuttonpressed: s => s.aims || 0, attackbuttonpressed: s => s.fire || 0, hideviewmodel(s) { s.gunhidden = 1; }, showviewmodel(s) { s.gunhidden = 0; },
      setweaponammoclip(s, n, v) { s.clip = v; }, allowsprint(s, v) { s.sprint = v; }, setshader(h, n) { h.shader = n; }, playerlinktodelta(s, o, tag, share, right, left, up, down) { s.link = o; s.tie = 'delta'; s.arcs = [right, left, up, down].join(' '); s.f.set('origin', x.org(o)); },
      playerlinktoabsolute(s, o) { s.link = o; s.tie = 'absolute'; s.f.set('origin', x.org(o)); }, setslowmotion(_, from, to) { x.pace = to; },
      playlocalsound(s, n) { if (n === 'weap_usp45_fire_plr' && s === x.p2) x.shots++; }, // one shot of player two
    });
  }), E = w.engine, L = w.level.f;
  w.floor = p => (p.v[2] > 7900 ? 8105.3 : 292); for (const p of [w.p1, w.p2]) p.f.set('origin', V(0, 0, 292));
  finale(w);
  w.press = (p, key, n) => { for (let i = 0; i < n; i++) { p[key] = 1; w.tick(0.1); p[key] = 0; w.tick(0.1); } };
  w.line = () => (w.p2.f.get('cw3_hint') || {}).text; w.dark = () => { const h = w.p2.f.get('cw3_black'); return h ? h.f.get('alpha') : 0; };
  w.hands = () => { E.takeallweapons(w.p1); E.giveweapon(w.p1, 'freerunner'); E.switchtoweapon(w.p1, 'freerunner'); };
  w.start(['maps/_load', 'maps/_cheat', 'common_scripts/_utility'].find(n => { try { return w.fn(n, 'slowmo_system_init'); } catch { return false; } }), 'slowmo_system_init', w.level, []); w.pace = 1; w.shots = 0; w.speed = () => w.pace;
  w.isYuri = () => w.p2.model === 'body_juggernaut_nogear+head_hero_yuri_a';
  return w;
}

scene('Dubai: player two is Yuri, from the split to the end', () => {
  const w = ending(), { p1, p2 } = w, E = w.engine, L = w.level.f; w.arm(); w.tick(2); check('his head is asked for in time', w.facts.includes('model head_hero_yuri_a'));
  const BAR = V(-1046, -266, 292), yuri = w.man('yuri', BAR); w.lies(yuri, BAR); w.raise('chopper_restaurant_strafe_run'); const rig = w.rig('player_rig', V(-900, 0, 292)), legs = w.rig('player_body', V(-900, 0, 292)); E.playerlinktoblend(p1, rig); w.tick(3);
  check('first both see the floor go', p2.link === rig); w.raise('restaurant_destruction_player_over_ledge'); w.tick(1.5);
  check('the split: he looks out of Yuri\'s eyes', p2.link && p2.link !== rig && d(w.org(p2), V(-1054, -266, 292)) < 1 && w.dark() === 0, text(w.org(p2)));
  check('at Price', off(p2, p1)[0] < 5 && off(p2, p1)[1] < 5, off(p2, p1).join()); check('he can look around, has no gun, is safe', !p2.frozen && !p2.armed && p2.safe && p2.arcs === '70 70 50 40', p2.arcs); check('he knows who he is', /You are Yuri/.test(w.line()), w.line());
  check('he sees Price, not his floating arms and legs', p1.visible && !shows(rig, p2) && !shows(legs, p2) && shows(rig, p1)); check('and only one Yuri is there', !p2.visible && yuri.visible === 1);
  w.tick(12); check('nothing pulls him out of it', d(w.org(p2), V(-1054, -266, 292)) < 1);
  // Price goes on
  E.unlink(p1); E.delete(rig); E.delete(legs); p1.f.set('origin', V(-1104, -112, 292)); w.hands(); w.raise('restaurant_sequence_complete'); w.tick(0.1); p1.f.set('origin', V(-600, 300, 292)); w.tick(4);
  check('Price is gone, he still lies there', p2.link && !p2.armed && /pull yourself free/.test(w.line()), w.line()); w.tick(20); check('as long as he does nothing', !!p2.link);
  w.press(p2, 'use', 25); w.tick(2); check('he pulls himself free', !p2.link && !p2.frozen && w.isYuri() && p2.visible === 1 && w.dark() === 0, `${!!p2.link} ${p2.model} ${w.dark()}`);
  check('where Price stood', d(w.org(p2), V(-1104, -112, 292)) < 1, text(w.org(p2))); check('the other Yuri is out of sight', yuri.visible === 0);
  check('wounded: slow, empty hands, safe', p2.speed === 0.75 && p2.sprint === 0 && [...p2.weapons.keys()].join() === 'freerunner' && p2.safe, [...p2.weapons.keys()].join());
  check('but he can climb, and is told with which key', p2.jump !== 0 && /\+gostand/.test(w.line()), p2.jump + ' ' + w.line()); check('he is no obstacle for Price', p2.contents === 0, p2.contents);
  const floor = w.floor; p2.f.set('origin', V(-600, 300, 292)); w.tick(1.2); w.floor = p => (p.v[0] > -580 ? -2000 : 292); p2.f.set('origin', V(-570, 300, 150)); w.tick(0.2); check('he can\'t fall off (that would kill Price)', d(w.org(p2), V(-600, 300, 292)) < 1, text(w.org(p2)));
  for (let i = 0; i < 2; i++) { p2.f.set('origin', V(-570, 300, 150)); w.tick(0.3); } check('the third time in a row his keys do nothing for a while', p2.frozen && d(w.org(p2), V(-600, 300, 292)) < 1, text(w.org(p2))); w.tick(3); check('then he goes on', !p2.frozen && !p2.link); w.floor = floor;
  // the mission makes it dark for both
  L.get('black_overlay').f.set('alpha', 1); w.tick(0.1); check('while his screen is black he doesn\'t walk', p2.frozen === 1); L.get('black_overlay').f.set('alpha', 0); w.tick(0.1); check('then he goes on', p2.frozen === 0);
  // Price on the helicopter
  const heli = w.rig('player_rig', V(900, 0, 8900)); p1.link = heli; w.raise('finale_player_jump_successful'); w.tick(8); check('Price flies, he goes on by himself', !p2.link && !p2.frozen && d(w.org(p2), V(-600, 300, 292)) < 1);
  p1.link = null; heli.gone = 1; p1.f.set('origin', V(912, 64, 8105.3)); p2.f.set('origin', V(296, 354, 8105.3)); w.raise('finale_chopper_crash_complete'); w.tick(1); check('after the crash Price can\'t see him', !shows(p2, p1)); check('and there are no arrows to the partner any more', !w.flag('coop_show_constant_icon'));
  // The mission's own scripts from here on. Player two stands on the roof and sees the place where it wants its Yuri.
  w.crash(); const crawl = L.get('player_rig'), makarov = L.get('makarov'); w.taps(20, ALL, ''); check('while Price crawls he is still free', p1.link === crawl && !p2.link && !p2.frozen);
  check('(the mission can\'t bring its Yuri: the loop holds him)', d(w.org(yuri), BAR) < 1 && yuri.visible === 0, text(w.org(yuri)));
  w.until('player_started_draw', ALL, ''); w.taps(2, ALL, '');
  const PLACE = plus(NODE, STARTS['yuri/finale_showdown']), FACE = plus(PLACE, [-8, 0, 69]);
  check('the mission\'s Yuri waits where his scene begins, in its first pose', d(w.org(yuri), PLACE) < 1 && yuri.pose === 'finale_showdown', text(w.org(yuri)) + ' ' + yuri.pose);
  check('player two is in his head, above the arm with the pistol, with no gun of his own', p2.link && p2.link !== crawl && p2.tie === 'absolute' && d(camera(p2), FACE) < 1 && p2.weapons.size === 0 && p2.gunhidden && w.dark() === 0, text(camera(p2)) + ' ' + p2.tie);
  const see = off(p2, makarov); check('he looks at Makarov, and level', see[0] < 5 && see[1] < 5 && see[2] < 15, see.map(Math.round).join());
  check('he sees Price, not the loose arms of Price\'s own picture', shows(p1, p2) && !shows(crawl, p2) && shows(crawl, p1)); check('he sees Yuri\'s own arms, Price sees nobody yet', !shows(yuri, p1) && shows(yuri, p2) && !p2.visible); check('nothing slow yet, nobody asked', w.speed() === 1 && !w.has('is asked to shoot'), w.speed() + ' ' + w.has('is asked to shoot'));
  // while Yuri waits his head hangs down to one side (in the run by 20 to 30 degrees)
  yuri.look = V(20, looks(p2).v[1] - 15, 19); w.tick(0.1); const face = plus(plus(w.org(yuri), [0, 0, 60]), E.anglestoforward(null, yuri.look).v.map((x, i) => x * 8 + (i === 2 ? 9 : 0))), hangs = off(p2, makarov); check('Yuri\'s head hangs down: he still looks at Makarov, upright', hangs[0] < 5 && hangs[1] < 5 && !looks(p2).v[2], hangs.map(Math.round).join()); check('and from the place of Yuri\'s face', d(camera(p2), face) < 1, d(camera(p2), face).toFixed(1));
  // the click
  while (!w.has('is asked to shoot') && !w.flag('start_finale_showdown')) w.taps(0.05, ALL, ''); const asked = w.time; check('before the scene begins he is asked to shoot', !w.flag('start_finale_showdown') && /attack/.test(w.line()), w.line()); w.taps(0.2, ALL, ''); check('time is slow', w.speed() < 0.5, w.speed());
  w.shots = 0; w.press(p2, 'fire', 1); check('his click fires Yuri\'s pistol at once', w.shots === 1 && w.has('shoots first'), w.shots); check('Price sees Yuri now', shows(yuri, p1)); w.taps(0.1, ALL, ''); check('time runs again', w.speed() === 1, w.speed()); check('the scene has not waited for him', !w.flag('start_finale_showdown'));
  w.until('start_finale_showdown', ALL, ''); check('it begins a second after the question', w.time - asked < 1300, w.time - asked); w.tick(0.1);
  w.shots = 0; w.press(p2, 'fire', 3); check('every further click is a shot', w.shots === 3, w.shots); p2.fire = 1; w.shots = 0; w.tick(0.6); check('holding the button is one shot', w.shots === 1, w.shots); p2.fire = 0; w.tick(0.6);
  yuri.look = V(60, 0, 40); w.tick(0.4); check('hit: his view falls with Yuri\'s head', p2.link.f.get('angles').v.join() === '60,0,40', p2.link.f.get('angles').v.join()); { const at = plus(plus(w.org(yuri), [0, 0, 60]), E.anglestoforward(null, yuri.look).v.map((x, i) => x * 8 + (i === 2 ? 9 : 0))); check('the camera stays in front of the face, also when it lies on its side', d(camera(p2), at) < 1, d(camera(p2), at).toFixed(1)); } w.shots = 0; w.press(p2, 'fire', 2); check('and he can\'t shoot any more', w.shots === 0, w.shots);
  w.tick(1.2); check('the third shot: he sees himself fall', w.dark() === 0 && p2.tie === 'absolute');
  w.taps(1, 'use', ''); check('then it is dark', w.dark() === 1); check('the mission lets its Yuri die, and both see him lie there', w.facts.includes('dead: yuri') && shows(yuri, p1), w.facts.filter(x => /dead/.test(x)).join() + ' ' + yuri.mask);
  w.taps(2, 'use', ''); check('then he sees through Price\'s eyes', p2.link === crawl && w.dark() === 0 && p2.safe && p2.weapons.size === 0, `${p2.link === crawl} ${w.dark()}`); check('and sees Price\'s arms', shows(crawl, p2)); check('his keys arrive', !p2.frozen);
  clean({ errors: w.errors.filter(e => e.includes('maps/_cw3')) });
});

scene('Dubai: from the crash to the credits', () => {
  const begin = () => { const w = ending('finale_crash_site'); w.p1.f.set('origin', V(912, 64, 8105.3)); w.p2.f.set('origin', V(6588, -268, 53)); w.engine.takeallweapons(w.p1); w.raise('finale_chopper_crash_complete'); w.p2.frozen = 0; w.tick(5.3); return w; };
  let w = begin(), { p1, p2 } = w, L = w.level.f;
  check('until the two men come he waits in the dark and stands still', !p2.link && p2.frozen === 1 && w.dark() === 1 && d(w.org(p2), V(6588, -268, 53)) < 1);
  w.floor = p => (p.v[2] > 7900 ? 8105.3 : 0); p2.f.set('origin', V(5466, -247, 0)); w.crash(); const yuri = L.get('yuri'), makarov = L.get('makarov'), PLACE = plus(NODE, STARTS['yuri/finale_showdown']);
  check('(player two sees Yuri come, so the mission\'s command leaves him in the street)', w.refused > 0 && w.org(yuri).v[2] < 100, text(w.org(yuri))); w.taps(1.5, ALL, '');
  check('player two is on the roof, in Yuri\'s place, and Yuri too', d(camera(p2), plus(PLACE, [0, 0, 69])) < 9 && d(w.org(yuri), PLACE) < 1, text(camera(p2)) + ' / ' + text(w.org(yuri)));
  let see = off(p2, makarov); check('he looks at Makarov, and level', see[0] < 5 && see[1] < 5 && see[2] < 15, see.map(Math.round).join()); check('sees something, in Yuri\'s head', w.dark() === 0 && p2.tie === 'absolute' && !p2.frozen);
  let away = 0, steep = 0; w.until('start_finale_showdown', ALL, '', 60, () => { away = Math.max(away, d(camera(p2), plus(PLACE, [0, 0, 69]))); const x = off(p2, makarov); steep = Math.max(steep, x[1]); });
  check('Makarov stays in his sight', away < 9 && steep < 35, `${Math.round(away)} units off, ${Math.round(steep)} degrees`); check('he never clicked: the scene begins anyway, at normal speed', w.flag('start_finale_showdown') === 1 && w.has('is asked to shoot') && !w.has('shoots first')); w.taps(0.2, ALL, ''); check('(speed)', w.speed() === 1, w.speed()); check('and Price sees Yuri', shows(yuri, p1)); w.until('end_finale_showdown', ALL, ALL, 60);
  check('Price got to the gun in time', w.flag('player_started_draw') === 1 && !L.get('player_dies') && !w.failed());
  w.until('level_end', ALL, ALL, 120); const over = w.time / 1000; check('the test players\' keys lead to the credits', w.flag('level_end') === 1 && !w.failed(), over.toFixed(1) + ' s'); check('about 151 s after the start', Math.abs(over - 151.5) < 1.5, over.toFixed(1)); ours(w);
  check('and a test can ask for them in the console', /con_command\("cw3_pilot", pilot_command\)/.test(PILOT) && /void pilot_command\(void\)[\s\S]{0,250}"use"\)/.test(PILOT)); // (the setting alone doesn't exist there before a script makes it: the first run pressed nothing)
  // the same keys, half a beat later
  w = begin(); w.crash(); w.taps(147, ALL, ALL, RHYTHM[0] / 2 - 50); check('also when they press at another moment', w.flag('level_end') === 1 && !w.failed(), (w.time / 1000).toFixed(1) + ' s'); ours(w);
  // no keys, as in the first run in the real game: it failed there after 47.15 s
  w = begin(); w.crash(); while (!w.failed() && w.time < 60000) w.tick(0.05); check('without keys Makarov shoots Price after 47 s, player two\'s place changes nothing', w.failed() && Math.abs(w.time / 1000 - 47.15) < 0.3, (w.time / 1000).toFixed(2)); ours(w);
});

scene('Dubai: player two\'s keys in the last fight', () => {
  const w = ending('finale_crash_site'), L = w.level.f, { p1, p2 } = w; w.p1.f.set('origin', V(912, 64, 8105.3)); w.p2.f.set('origin', V(6588, -268, 53)); w.engine.takeallweapons(p1); w.raise('finale_chopper_crash_complete'); w.tick(5.3); w.crash();
  w.until('start_finale_showdown', 'fire', ''); w.tick(3.2); w.press(p1, 'use', 2); check('Price himself begins to get up', L.get('player_beatdown_started') === 1 && !w.flag('beatdown_start_success') && !w.failed());
  for (let i = 0; i < 60 && p2.link !== L.get('player_rig'); i++) w.tick(0.05); check('player two watches in time, and is told the key', p2.link === L.get('player_rig') && /Help Price up/.test(w.line()), w.line());
  w.press(p2, 'use', 1); check('one press is not enough', !w.flag('beatdown_start_success')); w.press(p2, 'use', 1); check('two of his presses count like Price\'s', !!w.flag('beatdown_start_success')); w.until('beatdown_tackle_start', '', '');
  check('Price is on his feet', !!w.flag('beatdown_tackle_start') && !w.failed()); check('(the fight asks for no aim and fire yet)', L.get('buttonmashhits') === undefined);
  w.taps(8, 'use', ALL); check('keys before their time do nothing, and no error', !w.failed()); ours(w); for (let i = 0; i < 200 && L.get('choke_hint_active') === undefined && !w.failed(); i++) w.taps(0.05, 'use', '');
  w.taps(1, '', ALL); check('he is told to aim and fire', /aim and fire/.test(w.line()), w.line()); check('both keys count', L.get('buttonmashhits') === 3); w.taps(4, '', ALL); check('player two strangles Makarov for him', !w.failed() && L.get('choke_hint_active') === undefined);
  w.until('level_end', 'use', '', 120); check('and it ends well', !!w.flag('level_end') && !w.failed()); ours(w);
  // Price does not press: player two's keys don't count yet
  { const w = ending('finale_crash_site'), lines = new Set(); w.p1.f.set('origin', V(912, 64, 8105.3)); w.p2.f.set('origin', V(6588, -268, 53)); w.engine.takeallweapons(w.p1); w.raise('finale_chopper_crash_complete'); w.tick(5.3); w.crash(); w.until('start_finale_showdown', 'fire', '');
    const end = w.time + 20000; while (!w.failed() && w.time < end) { w.tick(0.05); lines.add(w.line()); } check('as long as only Price\'s key counts, player two is told to tell him', [...lines].some(l => /Tell him to press use/.test(l)) && ![...lines].some(l => /Help Price up/.test(l)), [...lines].join(' | ')); }
});

scene('Dubai: Yuri is slow, or the level starts later', () => {
  let w = ending(); w.arm(); w.tick(2); const BAR = V(-1046, -266, 292), yuri = w.man('yuri', BAR); w.lies(yuri, BAR); const rig = w.rig('player_rig', V(-900, 0, 292)); w.engine.playerlinktoblend(w.p1, rig); w.raise('restaurant_destruction_player_over_ledge'); w.tick(5); w.engine.unlink(w.p1); w.engine.delete(rig); w.raise('restaurant_sequence_complete'); w.tick(30);
  w.p1.f.set('origin', V(912, 64, 8105.3)); w.raise('finale_chopper_crash_complete'); w.crash(); w.taps(33, ALL, ''); check('never pulled himself free: he still gets to the last scene, on the roof', w.p2.tie === 'absolute' && d(camera(w.p2), plus(plus(NODE, STARTS['yuri/finale_showdown']), [0, 0, 69])) < 9, w.p2.tie + ' ' + text(camera(w.p2)));
  check('and so does the mission\'s Yuri', d(w.org(yuri), plus(NODE, STARTS['yuri/finale_showdown'])) < 1, text(w.org(yuri))); ours(w);
  w = ending('finale_chopper_sequence'); w.arm(); w.hands(); w.tick(2); check('start on the roof: Yuri beside Price', w.isYuri() && beside(w) && !w.p2.link && w.p2.held === 'freerunner', w.p2.model + ' ' + w.p2.held); clean(w);
  w = ending('finale_beatdown'); w.engine.takeallweapons(w.p1); w.tick(1); check('start after his death: Price\'s view', w.p2.safe && w.p2.weapons.size === 0 && w.has('watches the end')); clean(w);
  w = ending('finale_crash_site'); w.raise('end_finale_showdown'); w.tick(1.5); check('Yuri is gone already: nobody waits for him', w.has('watches the end')); clean(w);
});

scene('Dubai: the clock', () => {
  const failed = w => w.facts.filter(x => x === 'missionfailed').length, shown = w => w.hud.find(h => h.timer !== undefined && !h.gone);
  let w = mine('dubai'); w.arm(); w.move2(); w.tick(16); w.raise('intro_complete'); w.raise('player_finished_jump_to_replacement_elevator'); w.tick(4); check('mission can still fail until then', !failed(w)); w.clock(0); w.tick(0.4);
  check('the 0 second clock does not fail the mission', !failed(w) && w.level.f.get('missionfailed') === 0 && w.blur === 0, String(w.blur));
  check('ours runs: 240 s', shown(w) && shown(w).timer === 240 && w.level.f.get('stopwatch') === 240); w.tick(238); check('238 s later all is well', !failed(w)); w.tick(3); check('241 s later Makarov is gone', failed(w) === 1, String(failed(w))); clean(w);
  w = mine('dubai', 'top_floor'); w.tick(0.01); w.clock(0); w.tick(1); check('start point top_floor: 210 s', !failed(w) && shown(w) && shown(w).timer === 210, w.log.join(' / ')); w.level.f.set('lvl_visionset', 'dubai'); w.raise('chopper_restaurant_strafe_run'); w.raise('restaurant_destruction'); w.tick(3.2);
  check('colours come back after the explosion', w.colours.at(-1) === 'dubai', w.colours.join()); w.tick(230); check('in the restaurant the clock is over', !failed(w)); clean(w);
  w = mine('dubai', 'restaurant_entrance'); w.tick(0.01); w.clock(0); w.tick(1); check('start point restaurant_entrance: 60 s', !failed(w) && shown(w) && shown(w).timer === 60); w.tick(61); check('then it fails', failed(w) === 1); clean(w);
  w = mine('dubai', 'top_floor', x => { x.dvars.set('makarov_escaping_time_left', '3.5'); }); w.tick(0.01); w.clock(210); w.tick(1); check('setting can be read: ours stays away', !shown(w) && !w.has('the clock runs')); clean(w);
});

scene('Dubai: bodies with all joints', () => {
  const w = mine('dubai', 'top_floor', x => { x.dvars.set('cw3_bodies', '1'); }); w.arm(); w.tick(1); check('all names with cw3_, asked for in time', w.p2.model === 'cw3_body_juggernaut_nogear+head_hero_yuri_a' && w.facts.includes('model cw3_body_juggernaut_nogear') && w.facts.includes('model cw3_fullbody_juggernaut'), w.p2.model); clean(w);
});

scene('Dubai: late start points', () => {
  let w = mine('dubai', 'top_floor'); w.arm(); w.tick(1); check('no armour, Yuri\'s face', /nogear\+head_hero_yuri/.test(w.p2.model) && free(w.p2), w.p2.model); clean(w);
  w = mine('dubai', 'finale_ending'); w.engine.takeallweapons(w.p1); w.tick(1); check('last scene: still', w.p2.frozen && w.p2.safe && w.p2.weapons.size === 0); clean(w);
  
});

const zone = (w, name, x0, x1) => { const z = new Obj('trigger'); z.f.set('origin', V((x0 + x1) / 2, 0, 0)); z.f.set('targetname', name); z.box = o => o.v[0] >= x0 && o.v[0] <= x1; w.zones[name] = z; return z; };
scene('rescue_2: lift, doors, breach, rope', () => {
  let gun; const w = mine('rescue_2', 'default', x => { zone(x, 'defend_player_damage_trigger', 1000, 1100); zone(x, 'defend_player_kill_trigger', 900, 999); zone(x, 'cavern_bottom_player_upstairs', 2000, 2200); zone(x, 'ai_use_red_cnodes_r9', 0, 1);
    gun = new Obj('gun'); gun.f.set('script_noteworthy', 'cavern_turret'); gun.f.set('origin', V(0, 0, 0)); gun.f.set('usable_turret_trigger', new Obj('use')); x.zones.gun = gun; }), E = w.engine, L = w.level.f; w.arm();
  w.tick(1); w.move2(); check('lift: beside player one, frozen', beside(w) && w.p2.frozen); w.tick(3);
  w.floor = () => 3000; for (const p of [w.p1, w.p2]) p.f.set('origin', V(w.org(p).v[0], w.org(p).v[1], 3000)); w.tick(3); check('free after 6.4 s, no jumping', free(w.p2) && beside(w) && w.p2.jump === 0);
  w.p2.f.set('origin', V(0, 48, 2000)); w.tick(0.2); check('left behind: back in the lift', beside(w), text(w.org(w.p2)));
  w.raise('elevator_one_ambush'); w.tick(0.2); check('nobody is hurt in the fall', w.p1.safe && w.p2.safe); w.raise('elevator_one_done_moving'); E.disableinvulnerability(w.p1); w.tick(0.2); check('then both can be hurt, player two may jump', !w.p1.safe && free(w.p2) && w.p2.jump === 1);
  L.set('lvl_visionset', 'mine_cave_b'); w.tick(0.1); L.set('lvl_visionset', ''); w.tick(0.1); check('colours are put back', w.colours.join() === 'mine_cave_b' && L.get('lvl_visionset') === 'mine_cave_b', w.colours.join());
  check('the mounted gun is off', gun.f.get('usable_turret_trigger').gone === 1);
  w.p1.f.set('ignoreme', 1); w.tick(0.3); check('ignored together', w.p2.f.get('ignoreme') === 1); w.p1.f.set('ignoreme', 0); w.tick(0.3); check('and attacked together', w.p2.f.get('ignoreme') === 0);
  w.p1.f.set('origin', V(6000, -10900, 3000)); w.tick(1); w.p2.f.set('origin', V(5900, -9600, 3000)); w.raise('cave_runner_close_door'); w.tick(7); check('door still open: nothing', !beside(w)); w.tick(0.6); check('locked in: fetched', beside(w), text(w.org(w.p2)));
  w.p1.f.set('origin', V(5900, -8000, -8560)); w.floor = () => -8560; w.tick(1); w.p2.f.set('origin', V(6000, -7300, -8560)); w.raise('start_bay_combat'); w.tick(14); check('out through the big doors: fetched', beside(w), text(w.org(w.p2)));
  w.zones.ai_use_red_cnodes_r9 && w.notify(w.zones.ai_use_red_cnodes_r9, 'trigger', []); w.settle(); w.p2.f.set('nightvision_enabled', 1); w.tick(18); check('goggles off', w.p2.goggles === 0 && w.p2.slot === '');
  // breach: the mission ties each to his own arms, 110 units apart
  const a = w.rig('active_breacher_rig', V(5900, -8000, -8560)), b = w.rig('passive_breacher_rig', V(6010, -8000, -8560)); w.notify(w.level, 'breaching', []); w.settle(); w.p1.link = a; w.p2.link = b; w.tick(4);
  check('breach: each at his own place', w.p1.link === a && w.p2.link === b); w.notify(w.level, 'sp_slowmo_breachanim_done', []); w.settle(); w.p1.link = w.p2.link = null; w.tick(1); check('and free after it, not moved', free(w.p2) && d(w.org(w.p2), V(6010, -8000, -8560)) < 1);
  // rope: a scene; floor: a ride
  const r = w.rig('player_rig', V(5200, 680, -9250)); w.raise('player_mount_rappel'); w.p1.link = r; w.tick(1); check('rope: shared scene', w.p2.link === r && w.p2.frozen); w.raise('player_starts_rappel'); w.tick(2);
  w.p1.link = null; E.delete(r); w.p1.f.set('origin', V(5200, 680, -12840)); w.floor = () => -12840; w.tick(1); check('down there beside player one', beside(w) && free(w.p2));
  const f = w.rig('player_rig', V(8622, 753, -12580)); w.p1.link = f; w.tick(1); check('through the floor: a ride with his gun', w.p2.link === w.p1 && w.p2.armed && !w.p2.frozen); w.p1.link = null; E.delete(f); w.floor = () => 0; w.p1.f.set('origin', V(8622, 753, 0)); w.tick(1); check('beside him again', beside(w));
  // the defence
  w.raise('start_bottom_defend'); w.p1.f.set('origin', V(1300, 0, 0)); w.tick(1.2); w.p2.f.set('origin', V(1050, 0, 0)); w.facts.length = 0; w.tick(1.1);
  check('the zone hurts player two alone', w.facts.some(x => x.startsWith('damage 2')) && !w.facts.some(x => x.startsWith('damage 1')), w.facts.join());
  w.p2.f.set('health', 100); w.p2.f.set('origin', V(950, 0, 0)); w.tick(1.1); check('too far: back beside player one', beside(w), text(w.org(w.p2)));
  w.raise('kill_rescue_heli'); w.p2.f.set('origin', V(2100, 0, 0)); w.tick(0.6); check('upstairs is given up: back beside player one', beside(w)); clean(w);
});

scene('rescue_2: the end', () => {
  const w = mine('rescue_2', 'cavern_bottom_pres_heli'), E = w.engine; w.arm(); w.tick(1); w.move2(); w.tick(1); w.hurt(w.p2); w.tick(1); check('(player two down)', w.down(w.p2));
  w.raise('rescue_backup_heli_dead'); w.tick(2.5); check('gets up', !w.down(w.p2)); w.raise('begin_player_shellshock'); w.p1.f.set('ignoreme', 1); w.tick(0.2); check('still and safe', w.p2.frozen && w.p2.safe && w.p1.safe && w.p2.f.get('ignoreme') === 1);
  const v7 = w.rig('player_rig', V(5758, 733, 0)), v24 = w.rig('player_rig', V(5700, 733, 0)); w.p1.f.set('origin', V(5758, 733, 0)); w.p1.link = v7; w.tick(1); check('first arms', w.p2.link === v7);
  w.p1.link = v24; w.tick(0.3); check('second arms', w.p2.link === v24 && w.p2.frozen);
  w.raise('start_delta_retreat'); w.p1.link = v7; E.takeallweapons(w.p1); E.giveweapon(w.p1, 'm4_grunt'); E.enableweapons(w.p1); E.switchtoweapon(w.p1, 'm4_grunt'); w.tick(1);
  check('then a ride: same gun, own eyes, safe', w.p2.link === w.p1 && !w.p2.frozen && w.p2.armed && w.p2.safe && [...w.p2.weapons.keys()].join() === 'm4_grunt' && w.p2.held === 'm4_grunt', [...w.p2.weapons.keys()].join() + ' ' + w.p2.held);
  w.p1.link = v24; w.raise('cavern_player_gets_on_heli'); w.tick(1); check('into the helicopter without gun', !w.p2.armed && w.p2.link === w.p1); w.tick(6); check('and with it again', w.p2.armed);
  w.raise('cavern_restart_snow'); w.tick(6); check('white for him too', w.hud.some(h => h.owner === w.p2 && h.shader === 'white' && h.f.get('alpha') === 1)); clean(w);
});
T.done();
