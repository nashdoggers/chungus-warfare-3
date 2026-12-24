'use strict';
// Down the Rabbit Hole (rescue_2), the yard: both have the drone and its missiles on a key, one steers at a time. The game's own scripts for the drone, its
// picture, checkpoints and going down run here (maps/_remotemissile, _predator2, _autosave, _laststand, rescue_2_code). Simple stand-ins: keys, the hands
// that take half a second to change a weapon, and a missile that flies for 3 seconds.
const T = require('../standin.js'), { Obj, Arr, V, list, d, check, scene, clean, stage, done } = T;
T.zones.push('rescue_2.ff');
const CODE = 'maps/rescue_2_code', U = 'common_scripts/utility', DRONE = 'remote_missile_detonator', COLOURS = 'rescue_2', SPOT = [7559, -1839, -8741];
const FLAGS = 'elevator_one_done_moving elevator_one_ambush cave_runner_close_door start_bay_combat hard_targets_dead player_mount_rappel player_starts_rappel start_bottom_defend cavern_run_to_heli kill_rescue_heli rescue_backup_heli_dead begin_player_shellshock start_delta_retreat cavern_player_gets_on_heli cavern_restart_snow '
  + 'start_chase bottom_breach_started cavern_drop_down cavern_door_open cavern_defend_wave_1 spawn_in_last_subs start_president_chase start_cavern_rappel start_bottom_fight player_can_see_cavern_door cavern_bottom_friendlies_goto_door cavern_bottom_search lots_of_time player_has_predator_drones uav_in_use courtyard_cleared start_yard_one';
const NOTHING = 'thermalvisionon thermalvisionoff visionsetthermalforplayer visionsetmissilecam playersetexpfog setexpfog remotecamerasoundscapeon remotecamerasoundscapeoff earthquake physicsexplosionsphere target_setoffscreenshader target_setshader target_showtoplayer target_hidefromplayer setweaponhudiconoverride precacheshellshock setvalue reconevent stopsounds playloopsound forceteleport setgoalpos setlookatentity musicstop';

function yard({ off, late, start = 'yard_two' } = {}) {
  const w = T.playedGame({ script: 'rescue_2', template: null, start, prepare: x => {
    x.dvars.set('cw3_checkpoints', '1'); x.dvars.set('vision_set_current', COLOURS); stage(x); x.floor = () => SPOT[2]; x.saves = []; x.huds = []; x.shots = []; x.targets = new Set(); const L = x.level.f, E = x.engine;
    for (const n of ['price', 'sandman', 'truck', 'grinch', 'president']) { const o = new Obj('ai'); o.f.set('origin', V(SPOT[0] + 50, SPOT[1], SPOT[2])); o.f.set('animname', n); o.f.set('a', new Obj('struct')); L.set(n, o); }
    for (const n of NOTHING.split(' ')) E[n] = E[n] || (() => undefined);
    const hud = E.newclienthudelem, unlink = E.unlink, ents = E.getent; for (const p of [x.p1, x.p2]) Object.assign(p, { slots: {}, binds: new Map(), can: {}, tint: COLOURS });
    Object.assign(E, {
      savegame: () => 0, savegamenocommit: (_, name) => { x.saves.push({ name, at: x.time, made: 0, steered: [x.p1, x.p2].some(p => p.f.get('using_uav')) }); return x.saves.length; }, commitsave(_, n) { x.saves[n - 1].made = x.time; }, commitwouldbevalid: () => 1, issaverecentlyloaded: () => 0, issavesuccessful: () => 1,
      ismeleeing: () => 0, isfiring: () => 0, getfractionmaxammo: () => 1, getaispeciesarray: () => list([]), getnodearray: () => list([]), issentient: () => 1, iswaitingonsound: () => 0, isai: (_, o) => +(o && o.kind === 'ai'),
      getent: (s, v, k) => (v === 'predator_drone_control' ? x.desk ||= new Obj('trigger') : ents(s, v, k)), distance2d: (_, a, b) => Math.hypot(a.v[0] - b.v[0], a.v[1] - b.v[1]), vehicle_getspeed: () => 60,
      bullettrace: () => { const a = new Arr(); a.m.set('position', V(...SPOT)); return a; },
      newclienthudelem: (s, o) => { const h = hud(s, o); x.huds.push(h); return h; }, target_set(_, o) { x.targets.add(o); }, target_remove(_, o) { x.targets.delete(o); },
      // keys and hands
      notifyonplayercommand(p, name, key) { p.binds.set(key, [...new Set([...(p.binds.get(key) || []), name])]); }, setactionslot(p, n, kind, what) { p.slots[n] = kind === 'weapon' ? what : ''; }, disableweaponswitch(p) { p.stuck = 1; }, enableweaponswitch(p) { p.stuck = 0; }, enableoffhandweapons(p) { p.nade = 1; }, disableoffhandweapons(p) { p.nade = 0; },
      switchtoweapon(p, g) { if (p.weapons.has(g)) { p.wish = g; p.due = x.time + 500; } }, switchtoweaponimmediate(p, g) { if (p.weapons.has(g)) { p.wish = g; p.due = x.time + 50; } }, enableweapons(p) { p.armed = 1; }, getweaponslist: p => list([...p.weapons.keys()].filter(n => /m4|xm25|usp/.test(n))),
      allowstand(p, v) { p.can.stand = v; }, allowcrouch(p, v) { p.can.crouch = v; }, allowprone(p, v) { p.can.prone = v; },
      // eyes
      visionsetnaked(_, v) { x.p1.tint = x.p2.tint = v; }, visionsetnakedforplayer(p, v) { p.tint = v; }, playerlinkweaponviewtodelta(p, o) { p.view = o; }, unlink(p) { p.view = null; unlink(p); }, cameralinkto(p, o) { p.camera = o; }, cameraunlink(p) { p.camera = null; }, controlslinkto(p, o) { p.steers = o; }, controlsunlink(p) { p.steers = null; },
      magicbullet(_, weapon, from, to, by) { const o = E.spawn(null, 'script_origin', from); x.shots.push({ weapon, by, o, at: x.time + 3000 }); return o; },
    });
    if (late) E.getcurrentweapon = p => p.held; // the engine may still name what he had when his hands are already going down
    for (const n of ['_extra_autosave_checks', 'global_spawn_functions']) L.set(n, new Arr()); L.get('global_spawn_functions').m.set('axis', new Arr()); L.set('dopickyautosavechecks', 1); x.anim.f.set('notetracks', new Arr()); L.set('autosave_threat_check_enabled', 0); L.set('lvl_visionset', COLOURS); L.set('remote_missile_targets', new Arr());
    const audio = new Obj('struct'); audio.f.set('message_handlers', list([])); L.set('_audio', audio);
  }, mission: x => {
    for (const n of FLAGS.split(' ')) x.start(U, 'flag_init', x.level, [n]); x.start(U, 'flag_set', x.level, ['lots_of_time']);
    const L = x.level.f; for (const [k, v] of [['vision_uav', 'mine_exterior'], ['uav_missile_override', 'remote_missile_snow'], ['uav_missle_start_forward_distance', -800], ['uav_missle_start_right_distance', 0], ['player_killed_ai_count', 0]]) L.set(k, v); // rescue_2.gsc 12 to 54
    x.start('maps/_remotemissile', 'init', x.level); x.start('maps/_predator2', 'main', x.level); x.thread(x.fn('maps/_cw3_rescue_2', 'main'), x.level, []); if (off) L.set('cw3_both_fly', 0);
  } });
  const L = w.level.f, E = w.engine, tick = w.tick; for (const n of ['game_saving', '_radiation_poisoning']) w.start(U, 'flag_init', w.level, [n]);
  for (const p of [w.p1, w.p2]) { p.f.set('ignoreme', 0); w.start('maps/_utility', 'ent_flag_init', p, ['player_has_red_flashing_overlay']); }
  w.raise = n => w.start(U, 'flag_set', w.level, [n]); w.raise('can_save'); w.put = (p, xyz) => p.f.set('origin', V(...xyz));
  w.tick = n => tick.call(w, n, () => {
    for (const p of [w.p1, w.p2]) if (p.wish && p.armed && !p.dead && p.held !== p.wish && w.time >= p.due && p.weapons.has(p.wish)) { p.held = p.wish; w.notify(p, 'weapon_change', [p.held]); }
    for (const s of w.shots) if (s.by && !s.o.gone && w.time >= s.at) { if (w.time === s.at) { if (s.by.camera) w.notify(s.by, 'predicted_projectile_impact', [V(...SPOT), 0]); /* only while he looks from it: DERIVED from the exe, 13C9A1 */ } else { w.notify(s.by, 'projectile_impact', ['remote_missile_snow', V(...SPOT), 200]); E.delete(s.o); } }
    w.settle();
  });
  w.press = (p, key) => { const slot = /^\+actionslot (\d)$/.exec(key), what = slot && p.slots[slot[1]]; for (const n of p.binds.get(key) || []) w.notify(p, n, []); if (what && p.armed && !p.stuck && !p.frozen) E.switchtoweapon(p, what); w.settle(); };
  w.takes = p => w.press(p, '+actionslot 4'); w.open = p => p.slots[4] === DRONE; w.line = p => { const h = p.f.get('cw3_line'); return h && !h.gone ? h.text || '' : ''; };
  w.looks = p => !!p.view && p.f.get('is_controlling_uav') === 1; w.flies = p => !!p.camera && p.steers === p.camera; w.out = p => !p.f.get('using_uav');
  w.up = p => { w.start('maps/_laststand', 'player_laststand_revive_self', p); w.settle(); }; w.says = t => w.log.some(l => l.includes(t)); w.asks = () => w.start('maps/_utility', 'autosave_by_name', w.level, ['some_place']); w.made = () => w.saves.filter(s => s.made); w.near = () => d(w.org(w.p1), w.org(w.p2)) < 130;
  // what is wrong with a player who has left the drone: '' when he has everything back
  w.missing = p => Object.entries({ 'his gun': p.held === p.had && p.armed === 1, 'his hands': !p.gunhidden, 'his keys': !p.frozen && !p.stuck, 'his grenades': p.nade !== 0, 'his legs': ['stand', 'crouch', 'prone'].every(n => p.can[n] !== 0), 'his eyes': !p.view && !p.camera && !p.steers, 'his colours': p.tint === COLOURS,
    'his screen': !p.f.get('uav_huds'), 'being hurt': !p.safe && p.shield === 1, 'his body': p.model === p.wore && !(p.contents === 0), 'peace': w.out(p) && !p.f.get('is_controlling_uav') && !p.f.get('is_flying_missile') }).filter(([, ok]) => !ok).map(([n]) => n).join(', ');
  // the mission's own things: the drone over the yard, the body for player one that nobody shows, and the function that gives the drone
  w.arm(); w.tick(1); w.move2(); w.put(w.p1, SPOT); w.put(w.p2, [SPOT[0] + 60, SPOT[1], SPOT[2]]);
  for (const n of ['uav', 'uavrig']) { const o = E.spawn(null, 'script_model', V(6000, -3000, -6000)); o.f.set('code_classname', 'script_vehicle'); L.set(n, o); } L.get('uav_struct').f.set('view_cone', 12); w.thread(w.fn(CODE, 'reaper_player_model'), w.level, []); w.settle(); w.body = w.spawned.find(o => o.model === 'body_delta_elite_snow_assault_ab');
  w.give = () => { w.start(CODE, 'give_player_predator_drone', w.level); w.settle(); }; w.shotdown = () => { w.raise('spawn_in_last_subs'); w.thread(w.fn(CODE, 'yard_two_battle_door_dialogue'), w.level, []); w.settle(); };
  w.act('sandman', 'rescue_snd_tookoutuav', { seconds: 1 }); w.tick(2); for (const p of [w.p1, w.p2]) Object.assign(p, { wore: p.model, had: p.held }); return w;
}
const given = (...a) => { const w = yard(...a); w.give(); w.tick(0.3); return w; };
const fly = (w, p) => { w.takes(p); w.tick(2.5); };
const mine = w => { const bad = w.errors; check('no script error', !bad.length, bad.slice(0, 4).join('\n      ')); };
module.exports = { yard, given, fly };

scene('The mission gives the drone to player one', () => {
  for (const [name, seconds] of [['yard_two, 3 seconds after the start', 0], ['yard_one, later', 22]]) {
    const w = yard({ start: name.split(',')[0] }); w.tick(seconds); check(`${name}: nobody has it before`, !w.open(w.p1) && !w.open(w.p2) && !w.line(w.p2)); w.give(); w.tick(0.3);
    check('both have it on the key', w.open(w.p1) && w.open(w.p2)); check('and in their pockets', [w.p1, w.p2].every(p => p.weapons.has(DRONE) && p.held === p.had && /m4/.test(p.had))); check('both read which key', [w.p1, w.p2].every(p => /\[\{\+actionslot 4\}\].*drone/.test(w.line(p))), `${w.line(w.p1)} | ${w.line(w.p2)}`);
    check('player two is marked in the picture, too', !!w.level.f.get('remote_missile_targets').m.get('player1')); w.tick(8); check('after 8 seconds the line goes', !w.line(w.p1) && !w.line(w.p2)); w.tick(20); check('it stays on the key while neither does anything', w.open(w.p1) && w.open(w.p2) && !w.line(w.p2)); mine(w);
  }
});

const NAME = { p1: 'player one', p2: 'player two' }, PAIRS = [['p2', 'p1'], ['p1', 'p2']], KEYS = /\[\{\+attack\}\].*\[\{\+gostand\}\]/, GUARD = /Your partner steers the drone/;
for (const [me, other] of PAIRS) scene(`One missile, steered by ${NAME[me]}`, () => {
  const w = given(), p = w[me], q = w[other], at = w.org(p).v.join(); w.tick(9); fly(w, p); check('he looks through the drone', w.looks(p) && p.tint === 'mine_exterior' && !!p.f.get('uav_huds')); check('he reads how to fire and how to leave', KEYS.test(w.line(p)), w.line(p)); check('the other one reads what to do', GUARD.test(w.line(q)), w.line(q));
  check('and has no key for it now', !w.open(q)); check('nobody touches the key of the one who steers', w.open(p)); w.takes(q); w.tick(1.5); check('so it does nothing', w.out(q) && q.held === q.had && w.looks(p)); w.press(p, '+attack'); w.tick(0.5);
  check('the missile is his', w.shots.length === 1 && w.shots[0].by === p && w.shots[0].weapon === 'remote_missile_snow'); check('he sees and steers from it', w.flies(p) && p.camera === w.shots[0].o); check('nothing is written over the picture', !w.line(p), w.line(p)); let read = 0; for (let i = 0; i < 90; i++) { w.tick(0.05); read += KEYS.test(w.line(p)); } check('also not when it is over', !read, read);
  check('he has everything back', !w.missing(p), w.missing(p)); check('and stands where he stood', w.org(p).v.join() === at); check('the other one never lost anything', !w.missing(q), w.missing(q)); check('for the next one both wait', !w.open(p) && !w.open(q) && !w.line(p) && !w.line(q)); w.takes(p); w.takes(q); w.tick(1); check('no key brings it earlier', w.out(p) && w.out(q));
  w.tick(7); check('12 seconds after the shot both have the key again', w.open(p) && w.open(q)); check('and read it', /actionslot/.test(w.line(p)) && /actionslot/.test(w.line(q))); w.tick(3.5); check('for a shorter time', !w.line(p) && !w.line(q)); fly(w, q); check('they swap', w.looks(q) && w.out(p) && !w.open(p)); w.press(q, '+attack'); w.tick(5); check('his missile, and everything back', w.shots.length === 2 && w.shots[1].by === q && !w.missing(q), w.missing(q));
  check('the body the mission has for player one was never seen', w.body.mask === 3 && !w.flag('uav_in_use'), `${w.body.mask} ${w.flag('uav_in_use')}`); mine(w);
});
for (const [me, other] of PAIRS) scene(`${NAME[me]} leaves the drone without a shot`, () => {
  const w = given(), p = w[me], q = w[other]; fly(w, p); w.press(p, '+gostand'); w.tick(1.6); check('he has everything back', !w.missing(p), w.missing(p)); check('nothing was fired', !w.shots.length); check('both can call it at once', w.open(p) && w.open(q)); fly(w, q); check('the other one does', w.looks(q) && !w.open(p)); mine(w);
});
for (const [me, other] of PAIRS) scene(`${NAME[me]} leaves the drone and presses its key again too early`, () => {
  for (const early of [0.05, 0.25, 0.45]) {
    const w = given(), p = w[me], q = w[other]; fly(w, p); w.press(p, '+gostand'); for (let i = 0; i < 60 && !w.out(p); i++) w.tick(0.05); w.tick(early); check(`${early} s: (it is still in his hands)`, w.out(p) && p.held === DRONE, p.held); w.takes(p); w.tick(3); check('he has his gun and all the rest', !w.missing(p), w.missing(p)); w.tick(3); check('it stays so', !w.missing(p) && !w.missing(q), w.missing(p)); fly(w, p); check('and the key works again', w.looks(p)); mine(w);
  }
  const w = given(), p = w[me]; fly(w, p); w.press(p, '+gostand'); for (let i = 0; i < 60 && !w.out(p); i++) w.tick(0.05); w.tick(0.2); w.takes(p); w.shotdown(); w.tick(3); check('also when the drone is shot down in that moment', !w.missing(p) && !w.open(p), w.missing(p)); mine(w);
  const v = given(); fly(v, v[me]); v.tick(20); check('who steers is left alone', v.looks(v[me]) && !v.says('still held the drone')); mine(v);
});
// The mission counts his dead over the radio and only then gives him the key back. Another voice on the radio holds that up.
for (const [me, other] of PAIRS) scene(`The radio is busy when ${NAME[me]} has fired`, () => {
  const w = given(), p = w[me], q = w[other], E = w.engine, L = w.level.f, tick = w.tick, talk = []; let picture; const set = E.setdvar; E.setdvar = (s, n, v) => { if (n === 'ui_remotemissile_playernum') picture = v; return set(s, n, v); };
  E.issentient = (_, o) => +(o.kind === 'ai' || o === p || o === q); E.playsound = (s, n, end) => { talk.push([w.time + (n === 'long' ? 12000 : 1000), s, end]); }; w.tick = n => { for (let i = 0; i < Math.round(n * 20); i++) { tick(0.05); for (const t of talk.filter(t => t[0] <= w.time)) { talk.splice(talk.indexOf(t), 1); if (t[2]) w.notify(t[1], t[2], []); } } };
  L.set('uav_radio_initialized', 1); for (const n of ['long', 'uav_3_kills', 'uav_online', 'uav_online_repeat']) L.get('scr_radio').m.set(n, n); fly(w, p); w.press(p, '+attack'); w.tick(2.8); L.get('uav_killstats').m.set('ai', 3); w.start('maps/_utility', 'radio_dialogue', w.level, ['long']); w.tick(10);
  check('(both have the key again, his voice still waits)', w.open(p) && w.open(q) && talk.length === 1); fly(w, q); check('the other one steers', w.looks(q) && !w.open(p)); let opened = 0; for (let i = 0; i < 120; i++) { w.tick(0.05); opened += w.open(p); } check('the voice is done: the key stays shut', opened <= 1 && !talk.length, opened + ' steps'); w.takes(p); w.tick(2); check('so nobody disturbs the one who steers', w.looks(q) && w.out(p) && p.held === p.had && picture === (q === w.p1 ? 1 : 2), String(picture)); w.press(q, '+gostand'); w.tick(2); check('then both have it again', w.open(p) && w.open(q)); mine(w);
});
scene('Both press in the same moment', () => {
  const w = given(), { p1, p2 } = w; w.takes(p1); w.takes(p2); w.tick(0.6); check('(both have it in their hands)', !w.out(p1) && p2.held === DRONE); w.tick(2); check('one steers', w.looks(p1)); check('the other one has everything back', !w.missing(p2), w.missing(p2)); check('and reads that he has to help', GUARD.test(w.line(p2)), w.line(p2)); check('his key waits', !w.open(p2)); w.press(p1, '+attack'); w.tick(5); check('no trouble for the first one', !w.missing(p1), w.missing(p1)); mine(w);
  const v = given(); v.takes(v.p2); v.tick(0.3); v.takes(v.p1); v.tick(0.8); check('player two a little earlier: he steers', !v.out(v.p2)); v.tick(2); check('and player one has everything back', v.looks(v.p2) && !v.missing(v.p1), v.missing(v.p1)); mine(v);
});
for (const [me, other] of PAIRS) scene(`${NAME[me]} is hit while he steers`, () => {
  { const w = given(), p = w[me]; fly(w, p); w.notify(p, 'damage', [20]); w.tick(1.2); check('in the drone: thrown out, with everything', !w.missing(p), w.missing(p)); check('it is free', w.open(w[other]) && w.open(p)); mine(w); }
  { const w = given(), p = w[me]; fly(w, p); w.press(p, '+attack'); w.tick(1); w.notify(p, 'damage', [20]); w.tick(1); check('on the missile: thrown out, the missile flies on', !p.camera && !p.view && p.tint === COLOURS && !w.shots[0].o.gone); check('he can shoot and walk at once', ['', 'his legs'].includes(w.missing(p)), w.missing(p)); w.tick(1.5); check('and has everything back when it has gone off (the game lets him kneel only then)', w.shots[0].o.gone && !w.missing(p), w.missing(p)); w.tick(9.5); check('12 seconds after the shot both have the key', w.open(w[other]) && w.open(p)); mine(w); }
});
for (const late of [0, 1]) for (const [me, other] of PAIRS) scene(`${NAME[me]} is shot down while he steers${late ? ', and his hands are slow' : ''}`, () => {
  for (const shot of [0, 1]) {
    const w = given({ late }), p = w[me], q = w[other], what = shot ? 'on the missile' : 'in the drone'; fly(w, p); if (shot) { w.press(p, '+attack'); w.tick(1); } w.hurt(p); w.tick(2.5); check(`${what}: he lies there with his pistol and his own eyes`, w.down(p) && p.held === 'usp' && !p.view && !p.camera && p.tint === COLOURS && !p.frozen, `${p.held} ${p.tint}`); check('he has no key and nothing to read', !w.open(p) && !w.line(p), w.line(p)); if (!shot) check('the other one can call it', w.open(q));
    w.up(p); w.tick(3); if (/m4|xm25/.test(p.held)) p.had = p.held; /* revive may give him his other gun, as always */ check('up again: his gun, not the drone', w.out(p) && !w.missing(p), `${p.held}, ${w.missing(p)}`); w.tick(9); check('and the key', w.open(p) && w.open(q)); fly(w, p); check('it still works', w.looks(p)); clean(w);
  }
});
for (const [me, other] of PAIRS) scene(`${NAME[me]} has fired and is shot down before the next missile is ready`, () => {
  const w = given(), p = w[me]; fly(w, p); w.press(p, '+attack'); w.tick(6); w.hurt(p); w.tick(8); check('the next one is ready: the other one has the key, he has not', w.down(p) && w.open(w[other]) && !w.open(p)); w.up(p); w.tick(0.3); check('up again he has it', w.open(p)); clean(w);
});
scene('Player two is on the ground when it begins', () => {
  const w = yard(), { p1, p2 } = w; w.hurt(p2); w.tick(1); w.give(); w.tick(2); check('he lies there without a key and without words', w.down(p2) && !w.open(p2) && !w.line(p2) && p2.held === 'usp'); check('player one has it', w.open(p1) && /actionslot/.test(w.line(p1))); fly(w, p1); check('and it works', w.looks(p1)); check('nobody asks the one on the ground to help him', !w.line(p2), w.line(p2)); w.press(p1, '+gostand'); w.tick(1.5); w.up(p2); w.tick(1.5); check('up again he has the key and reads it', w.open(p2) && /actionslot/.test(w.line(p2)), w.line(p2)); fly(w, p2); check('and steers', w.looks(p2)); clean(w);
});
scene('Player one is on the ground when it begins', () => {
  const w = yard(), { p1, p2 } = w; w.hurt(p1); w.tick(1); w.give(); w.tick(2); check('player two can steer', w.open(p2) && !w.open(p1)); fly(w, p2); w.press(p2, '+attack'); w.tick(5); check('and has everything back', w.shots.length === 1 && !w.missing(p2), w.missing(p2)); w.up(p1); w.tick(9); check('later both can', w.open(p1) && w.open(p2)); clean(w);
});
for (const me of ['p1', 'p2']) scene(`The mission fails: ${NAME[me]} dies`, () => {
  { const w = given(), pilot = w[me === 'p1' ? 'p2' : 'p1']; fly(w, pilot); w.engine.kill(w[me]); w.tick(1); check('while the other one steers: the mission is over', w.facts.includes('missionfailed')); check('and he reads why', /dead/.test(w.line(pilot)), w.line(pilot)); w.tick(15); check('nothing of ours comes after it', /dead/.test(w.line(pilot)), w.line(pilot)); mine(w); }
  { const w = given(); fly(w, w[me]); w.engine.kill(w[me]); w.tick(5); check('while he steers himself', w.facts.includes('missionfailed')); mine(w); }
  { const w = yard(); w.engine.kill(w[me]); w.tick(1); w.give(); w.tick(5); check('before the drone comes: nothing begins', w.facts.includes('missionfailed') && !w.says('can call the drone')); mine(w); }
});
scene('Checkpoints', () => {
  { const w = given(); w.asks(); w.tick(4); check('nobody steers: made as always', w.made().length === 1); mine(w); }
  for (const [me] of PAIRS) {
    const w = given(), p = w[me]; fly(w, p); w.asks(); w.tick(6); check(`${NAME[me]} steers: none`, !w.made().length && w.looks(p), JSON.stringify(w.saves)); w.press(p, '+gostand'); w.tick(5); check('he has left: made', w.made().length === 1); check('and it was written down after that', w.made().every(s => !s.steered), JSON.stringify(w.made())); w.tick(5); fly(w, w.p2); w.press(w.p2, '+attack'); w.tick(5); check('the drone goes on after it', !w.missing(w.p2) && w.shots.length === 1); mine(w);
  }
  { const w = given(); w.asks(); w.tick(0.3); check('(one is written down)', w.saves.length === 1 && !w.made().length); w.takes(w.p2); w.tick(4); check('he takes the drone in the seconds in which the game still looks: none', !w.made().length, JSON.stringify(w.saves)); mine(w); }
  { const w = given(); fly(w, w.p2); w.asks(); w.tick(0.3); w.press(w.p2, '+gostand'); w.tick(1); const n = w.saves.length; w.tick(5); check('written down while he still steered: that one never counts', n > 0 && w.made().length === 1 && w.made().every(s => !s.steered), JSON.stringify(w.saves)); mine(w); }
});
for (const [me, other] of PAIRS) scene(`The last cars come and the drone is shot down, ${NAME[me]} steers it`, () => {
  for (const shot of [0, 1]) {
    const w = given(), p = w[me]; fly(w, p); if (shot) { w.press(p, '+attack'); w.tick(1); } w.shotdown(); w.tick(shot ? 3 : 2); check(`${shot ? 'on the missile' : 'in the drone'}: he has everything back`, !w.missing(p), w.missing(p)); check('nobody has a key or words any more', !w.open(w.p1) && !w.open(w.p2) && !w.line(w.p1) && !w.line(w.p2), w.line(w.p2)); w.tick(12); for (const q of [p, w[other]]) w.takes(q); w.tick(3); check('our part is over', w.says('the drone is gone')); check('nor later, and the key does nothing', !w.open(w.p1) && !w.open(w.p2) && w.out(w.p1) && w.out(w.p2) && !w.missing(w.p2)); w.asks(); w.tick(4); check('checkpoints are made', w.made().length === 1); clean(w);
  }
});
scene('The drone is shot down and nobody steers it', () => {
  const w = given(); w.shotdown(); w.tick(0.5); check('both keys are gone, and the words', !w.open(w.p1) && !w.open(w.p2) && !w.line(w.p1) && !w.line(w.p2), w.line(w.p2)); clean(w);
  const v = given(); fly(v, v.p2); v.press(v.p2, '+attack'); v.tick(6); v.shotdown(); v.tick(12); check('between two missiles: no key comes back', !v.open(v.p1) && !v.open(v.p2) && !v.missing(v.p2)); clean(v);
  const u = yard(); u.level.f.set('uav_is_destroyed', 1); u.raise('spawn_in_last_subs'); u.tick(1); u.give(); u.tick(3); check('they were faster than the drone: nothing for player two', !u.open(u.p2) && !u.line(u.p2) && !u.says('can call the drone')); clean(u);
});
scene('Start points after the yard', () => { const w = yard({ start: 'cavern_start' }); w.raise('cavern_door_open'); w.tick(30); check('no drone, no key, no words', !w.p2.slots[4] && !w.line(w.p2) && !w.says('drone')); clean(w); });
for (const [me, other] of PAIRS) scene(`${NAME[me]} calls it and does nothing`, () => {
  const w = given(), p = w[me], q = w[other]; fly(w, p); w.tick(8.5); check('the words go', !w.line(p) && !w.line(q), w.line(p)); w.tick(45); check('for a minute it is his', w.looks(p) && !w.open(q)); w.tick(8); check('then the other one can have it', w.open(q) && w.out(p)); check('he has everything back', !w.missing(p), w.missing(p)); fly(w, q); check('and does', w.looks(q)); mine(w);
});
scene('He fires in the last seconds of his minute', () => { const w = given(), { p2 } = w; fly(w, p2); w.tick(56.5); w.press(p2, '+attack'); w.tick(2.5); check('the missile stays his to its end', w.flies(p2)); w.tick(2); check('and everything comes back', !w.missing(p2), w.missing(p2)); mine(w); });
scene('The mission switches the drone off and on', () => { const w = given(); w.start('maps/_remotemissile', 'disable_uav', w.level, [0]); w.tick(0.2); check('off: no key, no words', !w.open(w.p1) && !w.open(w.p2) && !w.line(w.p2)); w.start('maps/_remotemissile', 'enable_uav', w.level, [0]); w.tick(0.2); check('on: both keys', w.open(w.p1) && w.open(w.p2)); mine(w); });
scene('Player one goes on while player two steers', () => {
  for (const [far, name] of [[200, 'a few steps'], [1500, 'far']]) { const w = given(); fly(w, w.p2); const at = w.org(w.p2).v.join(); for (let i = 0; i < far / 10; i++) { w.put(w.p1, [SPOT[0], SPOT[1] - 10 * i, SPOT[2]]); w.tick(0.05); } check(`${name}: nobody pulls him out of the drone`, w.looks(w.p2) && w.org(w.p2).v.join() === at); w.press(w.p2, '+gostand'); w.tick(3); check(far > 300 ? 'after it he stands beside player one' : 'after it he stands where he stood', far > 300 ? w.near() : w.org(w.p2).v.join() === at, String(w.org(w.p2).v)); check('with everything', !w.missing(w.p2), w.missing(w.p2)); mine(w); }
});
scene('Somebody else writes in the same line', () => { const w = given(); w.start('maps/_cw3', 'words', w.p2, ['Keep holding']); w.tick(9); check('it is not taken away', w.line(w.p2) === 'Keep holding', w.line(w.p2)); mine(w); });
scene('Switched off: as in the campaign', () => {
  const w = given({ off: 1 }), { p1, p2 } = w; w.tick(2); check('player one has it, player two has not', w.open(p1) && !w.open(p2)); check('no words', !w.line(p1) && !w.line(p2) && !w.says('can call the drone')); fly(w, p1); w.press(p1, '+attack'); w.tick(5); check('player one steers a missile', w.shots.length === 1 && w.shots[0].by === p1 && !w.missing(p1), w.missing(p1)); w.tick(8); check('and gets the key back', w.open(p1) && !w.open(p2)); w.asks(); w.tick(4); check('checkpoints as always', w.made().length === 1); mine(w);
});
done();
