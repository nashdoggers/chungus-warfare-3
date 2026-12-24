'use strict';
// Return to Sender: player two jumps to the rope and slides down the slope himself (maps/_cw3_payback with maps/_cw3_turn).
// Places, lengths and ways of the animations are those of the level files. What the mission does around them is played by rope()
// and slope() below, in its order and with its pauses. The last part plays both scenes with the mission's own scripts instead.
const T = require('../standin.js'), { Obj, Arr, V, list, text, d, trees, parse, check, scene, clean, stage, sees } = T;

trees.set('maps/payback_rescue', parse('slide_fx_on( guy )\n{\n guy.dust = 1;\n}\nslide_fx_off( guy )\n{\n guy.dust = 0;\n}'));

const ROOF = 938.5, STREET = 476.4, SLOPE = 396, BOTTOM = -11.6, EDGE = [-620, -1100, ROOF], SPOT = [-611, -1110.3, 950], REF = [1388, -10200, 320];
const at = (w, p, ...xyz) => p.f.set('origin', V(...xyz)), z = (w, p) => w.org(p).v[2], out = p => (p.v[0] + 611) * -0.225 + (p.v[1] + 1110) * -0.974; // out: how far towards the rope
const FLAGS = ['chopper_in_use_by_player', 'remove_gas_mask', 'const_wallfall_screen_shake', 'chopper_final_ride', 'const_rappel_script_player_rappel', 'slide_started', 'player_in_escape_jeep', 'player_in_jeep', 'ridge_contain'];

function start(where) {
  const box = (a, b) => o => o.v.every((x, i) => x > a[i] && x < b[i]), ents = new Map();
  const w = T.playedGame({ template: null, script: 'sp_payback', start: where, prepare(w) {
    stage(w); const E = w.engine, get = E.getentarray, ground = E.isonground;
    w.ent = (name, inside, ...o) => { const t = new Obj('trigger'); t.f.set('origin', V(...o)); t.in = inside; ents.set(name, t); return t; };
    w.ent('trig_rope_jump', box([-701, -1157, 930], [-536, -1060, 1038]), -618, -1109, 986); w.ledge = w.ent('trig_rope_jump_ledge', () => 0, -629, -1153, 986); w.edge = w.ent('start_player_slide', () => 0, 1314, -9954, 448);
    for (const n of ['gas_kill_trigger_1', 'gas_kill_trigger_2', 'player_rubble_kill', 'construction_roof_trigger', 'ridge_contain']) w.ent(n, () => 1, 0, 0, 0);
    Object.assign(E, {
      getent: (_, n) => ents.get(n) || w.ents[n], getentarray: (_, v, k) => (ents.has(v) ? list([ents.get(v)]) : get(_, v, k)), getvehiclenode: () => new Obj('node'), istouching: (s, t) => +!!(t && t.in && t.in(w.org(s))),
      isonground: s => (s.air ? 0 : ground(s)), getvelocity: s => s.vel || V(0, 0, 0), setvelocity(s, v) { s.vel = v; }, playlocalsound(s, n) { w.sounds.push(`${s.n} ${n}`); }, dodamage() { }, disableweapons(s) { s.armed = 0; },
      vectordot: (_, a, b) => a.v.reduce((r, x, i) => r + x * b.v[i], 0), vectornormalize: (_, a) => { const l = Math.hypot(...a.v) || 1; return V(...a.v.map(x => x / l)); }, length: (_, a) => Math.hypot(...a.v),
    });
    const o = new Obj('struct'), key = new Arr(), names = new Arr(); o.f.set('origin', V(-593.8, -1231.3, 978)); names.m.set('const_rappel_obj', list([o])); key.m.set('targetname', names); w.level.f.set('struct_class_names', key);
  }, mission(w) { w.start('maps/_cw3_payback', 'main', w.level); } });
  const E = w.engine, L = w.level.f, { p1, p2 } = w, name = n => w.models.filter(m => !m.gone && m.f.get('animname') === n);
  for (const f of FLAGS) w.start('common_scripts/utility', 'flag_init', w.level, [f]);
  w.on = f => w.start('common_scripts/utility', 'flag_set', w.level, [f]); w.say = n => { w.notify(w.level, n, []); w.settle(); };
  const fx = new Arr(); fx.m.set('dust_kickup', 1); L.set('_effect', fx);
  // the ropes and the slope: from and to are seen from their place, already turned
  const HANDS = 'viewhands_player_yuri', down = { seconds: 3.87, from: [35, -29.2, -1.4], to: [-39.1, -129.6, -473.6] };
  for (const r of ['const_player_rig_1', 'const_player_rig_2', 'const_player_rig_ledge_1', 'const_player_rig_ledge_2']) w.act(r, 'const_rappel_player', down, HANDS);
  w.act('player_rope', 'const_rappel_player', { seconds: 3.87 }, 'rope'); w.act('player_rope', 'const_rappel_price', { seconds: 8.3 }); w.act('player_rope', 'idle', { seconds: 7.67, repeats: 1 }); w.act('price', 'const_rappel_price', { seconds: 7.07, from: [-66, 164.8, -11.4], to: [5.2, -292.4, -473.4] });
  const marks = [[2.13 / 5.83, 'slide_fx_on'], [4.93 / 5.83, 'slide_fx_off'], [5.5 / 5.83, 'gun_up']], slide = { seconds: 5.83, from: [-86.7, 260.6, 76.5], to: [278.2, -493.5, -331.6], marks };
  w.act('player_slide_arms', 'jeep_slide_escape', slide, HANDS); w.act('player_slide_legs', 'jeep_slide_escape', slide, 'viewlegs_generic'); w.act('rescue_echo_1', 'rescue_echo_1_slide', { seconds: 4.5, from: [21.1, 237.7, 69], to: [336.8, -489.6, -331.4] }); w.act('player_jeep_arms', 'end_mount', { seconds: 1.53 }, HANDS);
  const model = (n, act, place) => { const m = w.ask('maps/_utility', 'spawn_anim_model', w.level, n, V(...place)); E.animscripted(m, 'single anim', V(...place), V(0, 0, 0), L.get('scr_anim').m.get(n).m.get(act)); return m; };
  w.floor = p => (p.v[1] > -5000 ? (out(p) < 40 ? ROOF : STREET) : p.v[1] > -9950 ? SLOPE : p.v[1] < -10650 ? BOTTOM : SLOPE - (p.v[1] + 9950) * -0.582);
  Object.assign(w, { model, name, ours: () => w.models.filter(m => !m.gone && /^cw3_/.test(m.f.get('animname') || '')) });
  w.tick(1); w.move2(); w.tick(1); return w;
}
const stop = p => { p.vel = V(0, 0, 0); p.air = 0; };
// Both on the roof, the mission lets player one jump.
function roof(where = 's2_rappel') {
  const w = start(where), { p1, p2 } = w, place = new Obj('script_origin'); place.f.set('origin', V(...SPOT)); place.f.set('angles', V(0, 347, 0)); w.level.f.set('const_rappel_spot', place);
  at(w, p1, -560, -900, ROOF); at(w, p2, -620, -960, ROOF); w.tick(0.2); w.rope = w.model('player_rope', 'const_rappel_price', SPOT); w.level.f.set('rappel_rope_player', w.rope); w.say('start_rappel_sequence'); w.tick(0.2); w.say('const_rappel_player_can_jump'); w.tick(0.2); return w;
}
// A running jump at the rope.
const leap = (w, p, x = -600) => { at(w, p, x, -1115, ROOF + 25); p.angles = V(0, -86, 0); p.vel = V(0, -200, 150); p.air = 1; };
// One step of a real jump: the stand-in itself lets nobody fall.
function fall(w, p) {
  if (!p.falls || p.link) return; const o = w.org(p).v, v = p.vel.v, low = w.floor(w.org(p)); v[2] -= 40; const next = V(o[0] + v[0] * 0.05, o[1] + v[1] * 0.05, o[2] + v[2] * 0.05);
  if (next.v[2] <= w.floor(next) && o[2] >= w.floor(next)) { next.v[2] = w.floor(next); stop(p); p.falls = 0; } p.f.set('origin', next); if (low === STREET || w.floor(next) === STREET) p.lowest = Math.min(p.lowest ?? 9999, next.v[2]);
}
const jump = (w, p) => { leap(w, p); at(w, p, -610, -1125, ROOF); p.vel = V(0, -200, 250); p.falls = 1; };
// The mission from the flag on: player one is tied to his arms, 3.87 seconds, then he stands in the street. Before that two tests of
// its own: anybody on the edge while player one looks at the rope begins the scene, anybody deep beside the rope fails the mission.
function rope(w, seconds) {
  for (let n = Math.round(seconds * 20); n > 0; n--) {
    const { p1, p2 } = w, E = w.engine; for (const p of [p1, p2]) fall(w, p);
    if (!w.jumped && !w.ledge.f.has('trigger_off') && [p1, p2].some(p => out(w.org(p)) > 24 && z(w, p) > 862) && w.ask('maps/_cw3_payback', 'looks_at_the_rope', p1, w.org(p1)) > 0.5) { w.level.f.set('_id_673b', 0); w.on('const_rappel_script_player_rappel'); }
    if (!w.jumped && [p1, p2].some(p => out(w.org(p)) > 40 && z(w, p) < 830)) w.start('maps/_utility', 'missionfailedwrapper', w.level);
    w.tick(0.05);
    if (!w.jumped && w.flag('const_rappel_script_player_rappel')) {
      w.jumped = w.time; w.rig = w.model(w.level.f.get('_id_673b') ? 'const_player_rig_1' : 'const_player_rig_ledge_1', 'const_rappel_player', SPOT); E.hide(w.rig); stop(p1);
      E.enableinvulnerability(p1); E.disableweapons(p1); E.playerlinktoblend(p1, w.rig, 'tag_player', 0.1); E.animscripted(w.rope, 'single anim', V(...SPOT), V(0, 0, 0), w.level.f.get('scr_anim').m.get('player_rope').m.get('const_rappel_player')); w.say('const_rappel_player_anim_started');
    } else if (w.jumped && w.rig) {
      if (w.time - w.jumped === 100) E.show(w.rig);
      if (w.time - w.jumped >= 3900) { E.unlink(p1); E.delete(w.rig); w.rig = null; E.enableweapons(p1); E.disableinvulnerability(p1); at(w, p1, ...(w.next || [-650, -1250, STREET])); }
    }
  }
}
const ON = ['const_rappel_player', 'jeep_slide_escape'], going = p => !!(p.link && p.link.f.get('animname') === 'cw3_turn' && p.link.play.speed && ON.some(x => p.link.play.move.name.endsWith(x)));
const by = (w, step, until, most) => { let s = 0; while (s < most && !until()) { step(w, 0.05); s += 0.05; } return s; };
const free = (w, more = {}) => {
  w.tick(0.1);
  const p = w.p2, wrong = Object.entries({ tied: p.link, frozen: p.frozen, unarmed: !p.armed, 'can be hurt or not': !!p.safe !== !!more.safe, 'gun hidden': p.gunhidden, 'wrong gun': !/m4/.test(p.held), 'not seen': !sees(w.p1, p) || !p.visible, 'no crouching': p.crouch === 0 || p.prone === 0, 'own way': p.f.has('cw3_own_way') || p.f.has('cw3_turn') || p.f.has('cw3_held') }).filter(([, v]) => v).map(([k]) => k);
  check(`afterwards he is free, armed as before and visible${more.safe ? '' : ', and can be hurt'}`, !wrong.length, wrong.join(', ')); check('nothing is left over', !w.ours().length && !w.level.f.has('cw3_turn'), w.ours().map(m => m.model).join());
};
const near = (w, most = 130) => d(w.org(w.p1), w.org(w.p2)) < most, landed = w => z(w, w.p2) === STREET && !w.p2.link && w.log.some(l => /did it himself/.test(l));

scene('Rope: before player one jumps', () => {
  const w = roof(), { p1, p2 } = w; check('the edge no longer counts for whoever stands on it', w.ledge.f.get('trigger_off') === 1 && w.ledge.f.get('origin').v[2] < -5000);
  p1.angles = V(0, -86, 0); at(w, p2, -620, -1140, ROOF); rope(w, 0.5); check('player two on the edge does not pull player one over', !w.jumped); check('and can stay there', w.org(p2).v[1] === -1140);
  leap(w, p2); rope(w, 0.3); check('his jump comes too early: no scene', !w.jumped && !p2.link); at(w, p2, -600, -1200, 915); rope(w, 0.1); check('he is put back on the roof', z(w, p2) === ROOF && near(w), text(w.org(p2)));
  at(w, p1, -560, -900, ROOF + 40); p1.air = 1; at(w, p2, -600, -1200, 915); rope(w, 0.1); check('also while player one is in the air himself', z(w, p2) === ROOF, text(w.org(p2))); stop(p1);
  at(w, p1, -560, -900, ROOF); rope(w, 0.1); p2.vel = V(200, 0, -500); at(w, p2, -600, -1200, 915); rope(w, 0.1); check('the third time in a row: not beside player one but to the middle of the roof, at rest, his keys do nothing for a while', z(w, p2) === ROOF && d(w.org(p2), V(-650, -1095, ROOF)) < 5 && p2.frozen && !p2.vel.v.some(x => x), `${text(w.org(p2))} ${p2.frozen} ${p2.vel.v}`); rope(w, 3.2); check('then they count again', !p2.frozen);
  at(w, p1, -620, -1140, ROOF); p1.angles = V(0, 90, 0); rope(w, 0.3); check('player one on the edge, looking away: nothing', !w.jumped); p1.angles = V(0, -86, 0); rope(w, 0.2); check('player one looks and steps off: his scene, the one for a step', w.jumped && w.level.f.get('_id_673b') === 0); clean(w);
});

scene('Rope: player two jumps after player one', () => {
  const w = roof(), { p1, p2 } = w, gun = p2.held; at(w, p2, ...EDGE); leap(w, p1); rope(w, 0.2); check('player one jumps', w.jumped && w.level.f.get('_id_673b') === 1); rope(w, 0.6);
  check('player two stands on the roof, free, with his gun and safe', !p2.link && !p2.frozen && p2.armed && p2.safe && z(w, p2) === ROOF); check('he sees player one, not his floating hands', sees(p2, p1) && !sees(p2, w.rig) && sees(p1, w.rig)); check('and the rope', sees(p2, w.rope));
  rope(w, 0.5); check('a line tells him what to do', w.log.length && w.level.f.get('cw3_turn').f.get('line').text === 'Jump to the rope or press [{+activate}]'); leap(w, p2); rope(w, 0.15); stop(p2); check('he jumps and hangs on it, while player one is still on his way', p2.link && p2.link !== w.rig && p1.link === w.rig);
  rope(w, 0.5); const ropes = w.ours().filter(m => m.model === 'rope'), body = w.ours().find(m => /^body_pmc/.test(m.model)), mine = ropes.find(m => sees(p2, m));
  check('with hands of his own that only he sees', going(p2) && sees(p2, p2.link) && !sees(p1, p2.link) && !p2.armed && p2.safe && p2.gunhidden); check('his rope moves as player one\'s did', mine && !sees(p1, mine) && mine.play.move.name === 'player_rope/const_rappel_player' && !sees(p2, w.rope), ropes.length);
  check('player one keeps his rope as long as he hangs on it', sees(p1, w.rope) && ropes.every(m => !sees(p1, m))); w.next = [-450, -1400, STREET]; rope(w, 2.6); const other = ropes.find(m => m !== mine);
  check('then player one is free and sees the rope that Price\'s way moves', !p1.link && p1.armed && !sees(p1, w.rope) && sees(p1, other) && !sees(p2, other) && other.play.move.name === 'player_rope/const_rappel_price'); check('and a soldier with player two\'s body and head on it', body && sees(p1, body) && !sees(p2, body) && /head_pmc_africa_c/.test(body.model) && !sees(p1, p2));
  check('soldier and rope at the same moment, a second ahead of his arms, at normal speed', body.play.speed === 1 && Math.abs(body.play.t * 7.07 - other.play.t * 8.3) < 0.01 && Math.abs(body.play.t * 7.07 - p2.link.play.t * 3.87 - 1) < 0.06, `${body.play.t * 7.07} ${other.play.t * 8.3} ${p2.link.play.t * 3.87}`);
  check('the sound of the way down, for him', w.sounds.includes('2 pybk_rappel_player')); const s = by(w, rope, () => landed(w), 5); check('he lands in the street where player one did', landed(w) && d(w.org(p2), V(-650, -1240, STREET)) < 2, text(w.org(p2))); check('two seconds after player one at most', s < 2, s);
  rope(w, 0.1); free(w); check('with the same gun', p2.held === gun); check('the mission\'s rope is back for both', !w.rope.gone && sees(p1, w.rope) && sees(p2, w.rope)); const spot = w.org(p2); rope(w, 3); check('and stays where he is', d(spot, w.org(p2)) < 1); clean(w);
});

scene('Rope: other ways to take it', () => {
  { const w = roof(), { p2 } = w; at(w, p2, ...EDGE); leap(w, w.p1); rope(w, 0.5); p2.use = 1; rope(w, 0.4); check('the key counts from one second behind player one on', !p2.link); rope(w, 0.6); check('then he goes', !!p2.link); p2.use = 0; rope(w, 5); check('down', landed(w), text(w.org(p2))); free(w); clean(w); }
  { const w = roof(), { p2 } = w; at(w, p2, ...EDGE); leap(w, w.p1); rope(w, 2); at(w, p2, -500, -1200, 915); rope(w, 0.2); check('he steps off the roof beside it: he gets hold of it', !!p2.link && z(w, p2) > 900, text(w.org(p2))); rope(w, 5); check('down', landed(w)); free(w); clean(w); }
  { const w = roof(), { p1, p2 } = w; leap(w, p1); rope(w, 1); let s = by(w, rope, () => !!p2.link, 30); check('he does nothing: he goes 10 seconds after player one has landed', Math.abs((w.time - w.jumped) / 1000 - 13.9) < 0.4, (w.time - w.jumped) / 1000); by(w, rope, () => landed(w), 6); check('and is down before the gate opens (18.7 seconds)', landed(w) && w.time - w.jumped < 18700, w.time - w.jumped); free(w); clean(w); }
  { const w = roof(), { p1, p2 } = w; leap(w, p1); rope(w, 0.1); at(w, p2, -640, -1180, 915); rope(w, 0.1); check('both jump at once: player two is back on the roof', w.jumped && !p2.link && z(w, p2) === ROOF, text(w.org(p2))); stop(p2); rope(w, 0.5); leap(w, p2); rope(w, 0.8); check('his next jump counts', !!p2.link); stop(p2); rope(w, 5); check('down', landed(w)); free(w); clean(w); }
  { const w = roof(), { p1, p2 } = w; at(w, p2, ...EDGE); leap(w, p1); rope(w, 0.3); p2.use = 1; rope(w, 9); check('player one stands where he lands: a free place beside him', landed(w) && near(w) && d(w.org(p1), w.org(p2)) > 40, text(w.org(p2))); p2.use = 0; free(w); clean(w); }
});

scene('Rope: with real falling', () => {
  { const w = roof(), { p2 } = w; for (let i = 0; i < 6; i++) { jump(w, p2); rope(w, 1); } check('six jumps before player one: always back on the roof, the mission does not fail', !w.facts.includes('missionfailed') && z(w, p2) === ROOF && p2.lowest > 830 && p2.lowest < ROOF, p2.lowest); clean(w); }
  { const w = roof(), { p1, p2 } = w; at(w, p1, -560, -900, ROOF + 1); Object.assign(p1, { vel: V(0, 0, 250), air: 1, falls: 1 }); p1.angles = V(0, 90, 0); jump(w, p2); rope(w, 1.5); check('also while player one hops about', !w.facts.includes('missionfailed') && z(w, p2) === ROOF && p2.lowest > 830, p2.lowest); clean(w); }
  for (const [after, hangs] of [[0, 0], [0.3, 0], [0.8, 1], [1.5, 1], [3, 1], [6, 1]]) {
    const w = roof(), { p1, p2 } = w; at(w, p2, ...EDGE); if (!after) jump(w, p2); leap(w, p1); if (after) { rope(w, after); jump(w, p2); } p2.lowest = undefined; rope(w, 1.1); const there = !!p2.link; if (!there) { jump(w, p2); rope(w, 1.1); }
    check(`${after} seconds after player one: ${hangs ? 'he gets the rope at once' : 'back on the roof, the next jump counts'}`, there === !!hangs && p2.link && !w.facts.includes('missionfailed') && !(p2.lowest < 840), `${there} ${p2.lowest} ${text(w.org(p2))}`); rope(w, 5); check('down', landed(w), text(w.org(p2))); free(w); clean(w);
  }
});

scene('Rope: player two is not ready', () => {
  { const w = roof(), { p2 } = w; at(w, p2, 1500, -300, STREET); w.floor = (f => p => (p.v[0] > 1000 ? STREET : f(p)))(w.floor); leap(w, w.p1); rope(w, 0.8); check('far below: he is left alone at first', w.org(p2).v[0] === 1500 && p2.safe); rope(w, 1); check('then he hangs on the rope', going(p2), text(w.org(p2))); rope(w, 5); check('down with player one', landed(w)); free(w); clean(w); }
  { const w = roof(), { p2 } = w; w.hurt(p2); rope(w, 0.5); check('(he is down)', w.down(p2)); leap(w, w.p1); rope(w, 1); check('he gets up', !w.down(p2)); at(w, p2, ...EDGE); p2.use = 1; rope(w, 1); check('and goes', !!p2.link); p2.use = 0; rope(w, 5); check('down', landed(w)); free(w); clean(w); }
  { const w = roof(), { p1, p2 } = w; leap(w, p1); rope(w, 5); check('(player one is in the street, player two on the roof)', !p1.link && z(w, p2) === ROOF); w.hurt(p1); rope(w, 0.5); check('player one is shot down there: player two is with him and can help', w.down(p1) && near(w) && z(w, p2) === STREET, text(w.org(p2))); check('nothing of the rope is left', !w.ours().length && sees(p1, w.rope) && sees(p2, w.rope)); clean(w); }
  { const w = roof(), { p1, p2 } = w; at(w, p2, ...EDGE); leap(w, p1); rope(w, 2); p2.use = 1; rope(w, 2.5); check('(player two is on the rope)', going(p2) && !p1.link); w.hurt(p1); rope(w, 0.5); check('the same while he is on the rope', w.down(p1) && near(w) && !p2.link); p2.use = 0; check('the ropes are as before', !w.ours().length && sees(p1, w.rope) && sees(p2, w.rope)); clean(w); }
  { const w = roof(), { p1, p2 } = w; at(w, p2, ...EDGE); w.next = [1400, -2600, STREET]; leap(w, p1); rope(w, 3); p2.use = 1; rope(w, 6); check('player one is far away already: beside him', near(w) && !p2.link, text(w.org(p2))); p2.use = 0; free(w); clean(w); }
});

scene('Rope: restart in the middle, later start points', () => {
  { const w = roof(), { p2 } = w; at(w, p2, ...EDGE); leap(w, w.p1); rope(w, 1); p2.use = 1; rope(w, 1.5); const arms = p2.link; check('(he is on the rope)', going(p2)); w.start('maps/_utility', 'missionfailedwrapper', w.level); w.tick(1); check('the mission fails: he stays there while it fades, one restart', p2.link === arms && w.facts.filter(x => x === 'missionfailed').length === 1); w.tick(3); check('then all is taken away', !w.ours().length && !w.level.f.has('cw3_turn'), w.ours().map(m => m.f.get('animname')).join()); clean(w); }
  { const w = roof(), { p2 } = w; leap(w, w.p1); rope(w, 2); w.start('maps/_utility', 'missionfailedwrapper', w.level); w.tick(4); check('it fails before he goes: nothing is left', !w.ours().length && !w.level.f.has('cw3_turn') && !p2.link); clean(w); }
  { const w = roof(), { p2 } = w; at(w, p2, ...EDGE); leap(w, w.p1); rope(w, 1); p2.use = 1; rope(w, 6); check('after the restart it works again', landed(w)); p2.use = 0; free(w); clean(w); }
  for (const s of ['s2_sandstorm', 's3_rescue']) { const w = start(s); at(w, w.p1, 0, -1410, STREET); w.tick(20); check(`${s}, after the rope: nothing happens`, !w.level.f.has('cw3_turn') && !w.ours().length && near(w)); free(w); clean(w); }
});

// The slope. Both stand at the top; player one reaches the edge.
const thing = (kind, fields) => { const o = new Obj(kind); for (const [k, v] of Object.entries(fields)) o.f.set(k, v); return o; };
function top(where = 's3_escape') { const w = start(where); at(w, w.p1, 1300, -9900, SLOPE); at(w, w.p2, 1360, -9850, SLOPE); w.tick(0.3); w.level.f.set('slide_ref', thing('struct', { origin: V(...REF), angles: V(0, 0, 0) })); return w; }
// The mission from the edge on: 5.83 seconds on the slope, then player one runs to the jeep. jeep: seconds until he is there.
function slope(w, seconds) {
  for (let n = Math.round(seconds * 20); n > 0; n--) {
    const { p1 } = w, E = w.engine;
    if (!w.begun) { w.begun = w.time; w.arms = w.model('player_slide_arms', 'jeep_slide_escape', REF); w.legs = w.model('player_slide_legs', 'jeep_slide_escape', REF); E.hide(w.arms); E.hide(w.legs); E.enableinvulnerability(p1); E.disableweapons(p1); w.on('slide_started'); }
    w.tick(0.05); const t = (w.time - w.begun) / 1000;
    if (t === 0.1) { E.playerlinktoblend(p1, w.arms, 'tag_player', 0.25); w.arms.play.t = w.legs.play.t = 0; }
    if (t === 1.05) E.show(w.legs);
    if (t === 5.95) { E.unlink(p1); E.delete(w.arms); E.delete(w.legs); E.enableweapons(p1); E.disableinvulnerability(p1); at(w, p1, ...(w.next || [1666, -10693, BOTTOM])); }
    if (w.jeep && Math.abs(t - 5.95 - w.jeep) < 0.01) {
      w.car = new Obj('script_vehicle'); w.car.f.set('origin', V(1780, -11290, 20)); w.on('player_in_escape_jeep'); w.seat = w.ask('maps/_utility', 'spawn_anim_model', w.level, 'player_jeep_arms', V(1780, -11290, 20)); w.level.f.set('jeep_player_arms', w.seat); E.linkto(w.seat, w.car); E.disableweapons(p1); E.playerlinktoblend(p1, w.seat, 'tag_player', 0.25);
    }
    if (w.car) w.car.f.set('origin', V(1780, w.org(w.car).v[1] - 20, 20));
    if (w.car && Math.abs(t - 5.95 - w.jeep - 1.55) < 0.01) { E.hide(w.seat); E.playerlinktodelta(p1, w.seat, 'tag_player'); E.enableweapons(p1); w.on('player_in_jeep'); }
  }
}
const slid = w => !w.p2.link && w.log.some(l => /did it himself/.test(l));

scene('Slope: who begins it', () => {
  const w = top(), off = () => w.edge.f.get('origin').v[2] < -5000; at(w, w.p1, 1300, -8600, SLOPE); at(w, w.p2, 1310, -9900, SLOPE); w.tick(0.2); check('player two is there first: the edge does not count yet', off());
  at(w, w.p1, 1300, -9700, SLOPE); w.tick(0.1); check('player one is near: it counts', !off() && w.edge.f.get('origin').v[2] === 448 && !w.edge.f.has('trigger_off')); at(w, w.p1, 1300, -9400, SLOPE); w.tick(0.1); check('he turns round: not any more', off()); at(w, w.p1, 1180, -9930, SLOPE); w.tick(0.1); check('at the end of the edge too', !off()); clean(w);
});

scene('Slope: player two slides down after player one', () => {
  const w = top(), { p1, p2 } = w, gun = p2.held; slope(w, 0.9); check('player one slides, player two still stands there, safe', p1.link === w.arms && !p2.link && p2.safe && p2.armed); slope(w, 0.7);
  check('a second later he slides too, with arms of his own', going(p2) && p2.link !== w.arms && !p2.armed && p2.safe); check('nobody sees these arms, as player one never sees his', !sees(p1, p2.link) && !sees(p2, p2.link)); const legs = w.ours().find(m => m.model === 'viewlegs_generic'), body = w.ours().find(m => /^body_pmc/.test(m.model));
  check('his legs come after a second', legs && !sees(p2, legs)); slope(w, 0.9); check('for him alone', sees(p2, legs) && !sees(p1, legs) && !sees(p2, w.legs) && sees(p1, w.legs)); check('player one sees the soldier with his body, as fast as he is', body && sees(p1, body) && !sees(p2, body) && !sees(p1, p2) && body.play.move.name === 'rescue_echo_1/rescue_echo_1_slide' && Math.abs(body.play.t - p2.link.play.t) < 0.02);
  check('no dust while they run', !legs.f.has('dust') && !body.f.has('dust')); slope(w, 1.3); check('then dust on both', legs.f.get('dust') === 1 && body.f.get('dust') === 1 && legs.f.get('dust_fx') === 1 && legs.f.get('dust_fx_tag') === 'j_ankle_le' && body.f.get('dust_fx_tag') === 'j_mainroot');
  const gap = w.org(p2).v[1] - w.org(p1).v[1]; check('some steps behind player one', gap > 100 && gap < 300, gap); w.next = [1700, -10800, BOTTOM]; const s = by(w, slope, () => slid(w), 6); check('he comes to the bottom himself', slid(w) && Math.abs(z(w, p2) - BOTTOM) < 1 && d(w.org(p2), V(1666, -10693, BOTTOM)) < 3, text(w.org(p2))); check('1.4 seconds after player one', Math.abs((w.time - w.begun) / 1000 - 5.95 - 1.4) < 0.2, (w.time - w.begun) / 1000 - 5.95);
  slope(w, 0.3); free(w, { safe: 1 }); check('with the same gun', p2.held === gun); check('nobody can hurt him on the way to the jeep, and nobody tries', !w.hurt(p2) && !w.down(p2) && p2.f.get('ignoreme') === 1); w.jeep = (w.time - w.begun) / 1000 - 5.95 + 1; slope(w, 2.5); check('the jeep: he shares player one\'s scene', p1.link === w.seat && p2.link === w.seat && p2.f.get('cw3_ride') === 'scene', p2.f.get('cw3_ride'));
  slope(w, 2.5); check('then he sits there with his gun', p2.f.get('cw3_ride') === 'ride' && p2.armed && p2.safe && !p2.frozen && p2.f.get('ignoreme') === 0, p2.f.get('cw3_ride')); clean(w);
});

scene('Slope: player two is somewhere else, player one is fast', () => {
  { const w = top(), { p2 } = w; at(w, p2, 1300, -8300, SLOPE); slope(w, 1.8); check('far behind: he is on the slope with player one', going(p2) && w.org(p2).v[1] < -9900, text(w.org(p2))); slope(w, 6); check('down', slid(w)); clean(w); }
  { const w = top(), { p2 } = w; w.hurt(p2); w.tick(0.5); check('(he is down)', w.down(p2)); slope(w, 2); check('he gets up and slides', !w.down(p2) && going(p2)); slope(w, 6); check('down', slid(w)); free(w, { safe: 1 }); clean(w); }
  { const w = top(), { p1, p2 } = w; w.jeep = 1; slope(w, 7.1); check('player one jumps into the jeep while player two still slides', p1.link === w.seat && going(p2)); slope(w, 1.4); check('player two finishes and sits with him', p2.link === w.seat && p2.f.get('cw3_ride') === 'scene', `${p2.f.get('cw3_ride')} ${text(w.org(p2))}`); slope(w, 2.5); check('with his gun when player one has his', p2.f.get('cw3_ride') === 'ride' && p2.armed && p2.safe); clean(w); }
  { const w = top(), { p1, p2 } = w; w.jeep = 0.05; w.on('player_in_escape_jeep'); slope(w, 1.6); w.level.f.get('cw3_turn').f.get('scenes').m.get(0).f.set('repeats_until', 'ridge_contain'); slope(w, 8.2); check('he is late for whatever reason: when the ride begins he is in the jeep', p2.link && !w.level.f.has('cw3_turn') && p2.f.get('cw3_ride') === 'ride' && p2.armed && d(w.org(p1), w.org(p2)) < 60, `${p2.f.get('cw3_ride')} ${text(w.org(p2))}`); check('nothing is left over', !w.ours().length); clean(w); }
  { const w = top(), { p1, p2 } = w; w.next = [2000, -10500, BOTTOM]; slope(w, 6.4); check('player one leaves the way while player two still slides: as in the game', going(p2) && w.flag('ridge_contain')); clean(w); }
  { const w = top(), { p1, p2 } = w; slope(w, 8); at(w, p2, 2000, -10500, BOTTOM); w.floor = () => BOTTOM; slope(w, 0.3); check('player two leaves it after the slide: brought back', near(w) && !w.flag('ridge_contain'), text(w.org(p2))); clean(w); }
});

scene('Slope: restart in the middle', () => {
  const w = top(), { p2 } = w; slope(w, 3); const arms = p2.link; check('(he slides)', going(p2)); w.start('maps/_utility', 'missionfailedwrapper', w.level); w.tick(1); check('the mission fails: he stays there while it fades, one restart', p2.link === arms && p2.safe && w.facts.filter(x => x === 'missionfailed').length === 1); w.tick(3); check('then all is taken away', !w.ours().length && !w.level.f.has('cw3_turn')); clean(w);
  const again = top(); slope(again, 8); check('after the restart it works again', slid(again)); free(again, { safe: 1 }); clean(again);
});

// The cases the first round of tests left out.
scene('Rope: player one is down, player two stands far off', () => {
  { const w = roof(), { p1 } = w; w.tick(3); at(w, p1, -620, -1140, ROOF); p1.angles = V(0, 90, 0); w.hurt(p1); rope(w, 0.5); p1.angles = V(0, -86, 0); rope(w, 0.5); check('player one lies on the edge: no scene', w.down(p1) && !w.jumped); w.notify(p1, 'revived', []); p1.f.get('ent_flag').m.set('laststand_downed', 0); rope(w, 0.2); check('on his feet again: his scene', w.jumped); clean(w); }
  { const w = roof(), { p1, p2 } = w; at(w, p2, -60, -560, ROOF); check('(the far corner, more than 700 units away)', d(w.org(p2), V(-650, -1095, ROOF)) > 700); leap(w, p1); rope(w, 3); check('player two there still has his choice', !p2.link && z(w, p2) === ROOF, text(w.org(p2))); by(w, rope, () => landed(w), 16); check('and goes in the end', landed(w)); free(w); clean(w); }
});

scene('Slope: player one is down at the top', () => {
  const w = top(), { p1 } = w, off = () => w.edge.f.get('origin').v[2] < -5000; w.tick(3); check('(it counts)', !off()); w.hurt(p1); w.tick(0.5); check('player one is down beside it: it does not count, player two can\'t begin the slide with him lying there', w.down(p1) && off()); clean(w);
});

scene('Slope: the turn ends after the ride has begun', () => {
  const w = top(), { p2 } = w; w.jeep = 0.05; w.on('player_in_escape_jeep'); slope(w, 1.6); w.level.f.get('cw3_turn').f.get('scenes').m.get(0).f.set('repeats_until', 'ridge_contain'); slope(w, 8); check('(he sits in the jeep)', p2.f.get('cw3_ride') === 'ride'); check('no arms without a body hang in front of him', !sees(p2, w.seat) && !sees(w.p1, w.seat)); clean(w);
});

scene('Every start point', () => {
  const all = ['default', 's1_outer_compound', 's1_main_compound', 's1_interrogation', 's2_city', 's2_postambush', 's2_construction', 's2_rappel', 's2_sandstorm', 's3_rescue', 's3_escape'];
  for (const s of all) { const w = start(s); at(w, w.p1, 0, -1410, STREET); w.tick(15); check(`${s}: nothing of this happens by itself`, !w.level.f.has('cw3_turn') && !w.ours().length && !w.p2.link && !w.p2.frozen && w.p2.armed); clean(w); }
  for (const s of all.slice(0, 8)) { const w = roof(s); leap(w, w.p1); rope(w, 2); w.p2.use = 1; at(w, w.p2, ...EDGE); rope(w, 7); w.p2.use = 0; check(`${s}: the rope works`, landed(w)); free(w); clean(w); }
  for (const s of all) { const w = top(s); slope(w, 8); check(`${s}: the slope works`, slid(w)); free(w, { safe: 1 }); clean(w); }
});

// ---- with the mission's own scripts --------------------------------------------------------------------------------------------
//
// const_rappel (the rope) and new_jeep_escape_setup (the slope and the jeep) run as they are in the level file, with everything they
// start. From here: the triggers of the map, walking, jumping, falling and fall damage. A trigger counts as soon as a player's body
// touches it. Errors of the game's own scripts, which miss parts of the level here, don't count; errors of ours do.
trees.delete('maps/payback_rescue');
T.zones.push('patch_sp_payback.ff', 'sp_payback.ff', 'payback.ff');
const empty = (file, ...names) => trees.set(file, parse(names.map(n => `${n}( a, b, c, d, e )\n{\n}`).join('\n')));
empty('maps/_audio', 'aud_send_msg'); empty('maps/_sandstorm', '_id_5680'); empty('maps/payback_sandstorm_code', 'set_sandstorm_level'); empty('maps/payback_sandstorm', 'sandstorm');
trees.set('maps/_autosave', parse('_autosave_game_now( a )\n{\n level.saves = gettime();\n}'));
trees.set('maps/_vehicle', parse(['spawn_vehicle_from_targetname', 'spawn_vehicle_from_targetname_and_drive'].map(n => `${n}( name )\n{\n return [[ level.makes_jeep ]]( name );\n}`).join('\n') + '\ngopath()\n{\n self.drives = 1;\n}\nvehicle_lights_on()\n{\n}\nforce_kill()\n{\n}'));
const HANDS = 'viewhands_player_yuri', turned = (x, y) => [(x + 611) * 0.974 - (y + 1110) * 0.225, -(x + 611) * 0.225 - (y + 1110) * 0.974]; // along the edge of the roof, out over it
const onRoof = (x, y) => { const [a, o] = turned(x, y); return o < 40 && o > -700 && a > -240 && a < 620; };
const box = (a, b) => p => p[0] + 15 > a[0] && p[1] + 15 > a[1] && p[2] + 72 > a[2] && p[0] - 15 < b[0] && p[1] - 15 < b[1] && p[2] < b[2];
const slanted = (x, y, half, low, high) => { const [a, o] = turned(x, y); return p => { const [b, c] = turned(p[0], p[1]); return Math.abs(b - a) < half[0] + 18 && Math.abs(c - o) < half[1] + 18 && p[2] < high && p[2] + 72 > low; }; };
const failed = w => w.facts.includes('missionfailed'), last = (w, n = 3) => w.log.slice(-n).join(' | ');

// w.solid = 1: the same with what the rest leaves out, because it decides whether a jump gets to the rope. A strip 5 units high and 8 wide
// runs along the edge of that roof (read from the level file), bodies are 15 units around, and nobody walks through the other player.
// In the air a jump keeps its speed, and held keys add to it slowly. "The edge of the roof" below compares this with a recorded run.
const STRIP = { from: 24.7, to: 32.7, top: ROOF + 5 }, onStrip = out => out + 15 > STRIP.from && out - 15 < STRIP.to;
const under = (o, a) => (a[2] > STRIP.top - 0.5 && onStrip(turned(a[0], a[1])[1]) ? STRIP.top : o.floor(a));
function glide(w, o, p, other) {
  const v = p.vel, keys = p.frozen || w.down(p) ? [0, 0] : p.walk || [0, 0], fast = Math.hypot(...keys), clip = (x, y) => { const into = v[0] * x + v[1] * y; if (into > 0) { v[0] -= x * into; v[1] -= y * into; } };
  for (let i = 0; i < 25; i++) { // 2 ms each
    const a = w.org(p).v, stands = v[2] <= 0 && a[2] <= under(o, a) + 0.5;
    if (stands) { [v[0], v[1], v[2]] = [...keys, 0]; if (p.hop && !p.frozen && !w.down(p) && p.jump !== 0) v[2] = 250; p.hop = 0; } else { v[2] -= 1.6; if (fast) { const [x, y] = keys.map(k => k / fast), more = Math.min(fast - v[0] * x - v[1] * y, fast * 0.002); if (more > 0) { v[0] += x * more; v[1] += y * more; } } }
    const next = () => [a[0] + v[0] * 0.002, a[1] + v[1] * 0.002, a[2] + v[2] * 0.002]; let b = next();
    if (b[2] < STRIP.top && b[2] > ROOF - 1 && onStrip(turned(b[0], b[1])[1])) { if (stands) b[2] = STRIP.top; else if (turned(a[0], a[1])[1] < STRIP.from) { clip(-0.225, -0.974); b = next(); } }
    const c = w.org(other).v, r = Math.hypot(c[0] - b[0], c[1] - b[1]); if (r < 30 && r > 0 && !other.dead && !other.link && Math.abs(c[2] - b[2]) < 70) { const x = (c[0] - b[0]) / r, y = (c[1] - b[1]) / r; clip(x, y); b[0] = c[0] - x * 30; b[1] = c[1] - y * 30; }
    const low = under(o, b); if (b[2] < low && a[2] >= low - 0.5 || stands && v[2] <= 0 && Math.abs(low - a[2]) < 6) { b[2] = low; if (v[2] < 0) v[2] = 0; } p.f.set('origin', V(...b));
  }
}
// where: the start point. o: triggers [name, kind of name, place, box], floor(p), places of the players, structs. ours: with our file or without it.
function real(where, o, ours = 1) {
  const ents = [];
  const w = T.playedGame({ template: null, script: 'sp_payback', start: where, prepare(w) {
    stage(w); const E = w.engine, L = w.level.f, none = () => undefined, get = E.getentarray, all = () => [...w.spawned, ...ents].filter(x => !x.gone), org = x => x.f.get('origin');
    const thing = (kind, f, more) => { const x = new Obj(kind); for (const [k, v] of Object.entries(f)) x.f.set(k, v); ents.push(Object.assign(x, more)); };
    for (const [name, key, place, inside] of o.triggers) thing('trigger', { [key]: name, origin: V(...place), classname: 'trigger_multiple' }, { inside, home: place[2] });
    for (const n of o.things || []) thing('spawner', { targetname: n, origin: V(0, 0, 9000) });
    if (o.spot) thing('script_origin', { targetname: 'const_rappel_spot', origin: V(...SPOT), angles: V(0, 347, 0) });
    w.touches = (p, t) => !!(t && !t.gone && t.inside && org(t).v[2] === t.home && t.inside(org(p).v));
    w.soldier = n => { const x = new Obj('ai'); for (const [k, v] of Object.entries({ origin: V(-500, -700, ROOF), angles: V(0, 0, 0), code_classname: 'actor', classname: 'actor', health: 100, team: 'allies', finished_spawning: 1 })) x.f.set(k, v); if (n) { x.f.set('animname', n); L.set(n, x); } w.models.push(x); return x; };
    const person = x => +!!(x && (x.kind === 'ai' || x.kind === 'player')), free = E.unlink;
    Object.assign(E, {
      getent: (_, v, k) => all().find(x => x.f.get(k) === v), getentarray: (_, v, k) => { const l = all().filter(x => x.f.get(k) === v); return l.length && k !== 'classname' ? list(l) : get(_, v, k); }, getnode: () => { const n = new Obj('node'); n.f.set('origin', V(-500, -800, ROOF)); n.f.set('radius', 32); return n; }, getvehiclenode: () => new Obj('node'),
      istouching: (s, t) => +(t.kind === 'player' ? w.touches(t, s) : w.touches(s, t)), isonground: s => +(s.n === 1 && Math.abs(org(s).v[2] - (w.solid ? under(o, org(s).v) : o.floor(org(s).v))) < 1), playerphysicstrace: (_, a, b) => { const low = o.floor([b.v[0], b.v[1], a.v[2]]); return b.v[2] < low ? V(b.v[0], b.v[1], Math.min(low, a.v[2])) : b; },
      getvelocity: s => V(...(s.vel || [0, 0, 0])), setvelocity(s, v) { s.vel = [...v.v]; }, unlink(s) { free(s); if (s === w.p1) s.frozen = 0; }, // the mission itself never gives him his controls back after the slope
      playlocalsound: none, dodamage: none, magicbullet: none, missile_createrepulsorent: none, playfxontag: none, stopfxontag: none, setgoalpos: none, setgoalnode: none, clearenemy: none, getdvarfloat: () => 0, getmovedelta: () => V(0, 0, 0), worldpointinreticle_circle: () => 0, allowjump(s, v) { s.jump = v; },
      vectordot: (_, a, b) => a.v.reduce((r, x, i) => r + x * b.v[i], 0), vectornormalize: (_, a) => { const l = Math.hypot(...a.v) || 1; return V(...a.v.map(x => x / l)); }, length: (_, a) => Math.hypot(...a.v), distancesquared: (_, a, b) => d(a, b) ** 2,
      isai: (_, x) => +!!(x && x.kind === 'ai'), issentient: (_, x) => person(x), getaiarray: () => list([]), getaispeciesarray: () => list([]), stalingradspawn: () => w.soldier(), dospawn: () => w.soldier(), spawnfailed: () => 0,
      makes_jeep: (_, n) => { const x = new Obj('script_vehicle'); for (const [k, v] of Object.entries({ origin: V(...(n === 'escape_jeep_1' ? [1767, -11301, -12] : [1900, -11330, -12])), angles: V(0, 245, 0), targetname: n, classname: 'script_vehicle' })) x.f.set(k, v); x.speed = 0; w.spawned.push(x); return x; },
    });
    const names = list([]), kinds = list([]); for (const [n, place, yaw] of o.structs) { const s = new Obj('struct'); s.f.set('origin', V(...place)); s.f.set('angles', V(0, yaw, 0)); s.f.set('targetname', n); names.m.set(n, list([s])); } kinds.m.set('targetname', names); L.set('struct_class_names', kinds); L.set('makes_jeep', { builtin: 'makes_jeep' });
  }, mission(w) { if (ours) w.start('maps/_cw3_payback', 'main', w.level); } });
  const { p1, p2 } = w, L = w.level.f; w.ents = {};
  w.on = f => w.start('common_scripts/utility', 'flag_set', w.level, [f]); w.say = n => { w.notify(w.level, n, []); w.settle(); };
  for (const f of ['chopper_in_use_by_player', 'remove_gas_mask', 'chopper_final_ride', 'move_allies_to_construction_roof', 'on_construction_roof', ...(o.flags || [])]) w.start('common_scripts/utility', 'flag_init', w.level, [f]);
  w.start('maps/payback_streets_const', 'init_construction_flags', w.level); w.start('maps/payback_rescue', 'init_flags_rescue', w.level);
  for (const n of ['scr_face', 'scr_sound', 'scr_animsound', 'scr_notetrack', '_effect']) if (!L.has(n)) L.set(n, new Arr()); L.get('_effect').m.set('dust_kickup', 1); w.anim.f.set('notetracks', new Arr()); L.set('triggerfxarray', new Arr()); L.set('_id_6711', 0); L.set('createfxent', new Arr()); L.set('ps3', 0); const group = new Obj('struct'), groups = new Arr(); group.f.set('ai', new Arr()); groups.m.set('const_rooftop_pressure', group); L.set('_ai_group', groups);
  w.floor = p => o.floor(p.v); w.put = (p, x, y) => { p.f.set('origin', V(x, y, o.floor([x, y, 2000]))); p.vel = [0, 0, 0]; p.walk = [0, 0]; }; w.wrong = () => w.errors.filter(e => /maps\/_cw3/.test(e));
  w.ours = () => w.models.filter(m => !m.gone && /^cw3_/.test(m.f.get('animname') || '')); w.named = n => w.models.find(m => !m.gone && m.f.get('animname') === n);
  // One step: the scripts, then walking and falling, then the triggers.
  const step = () => {
    if (w.play) w.play(); w.tick(0.05);
    for (const p of [p1, p2]) {
      const v = p.vel ||= [0, 0, 0]; if (p.link || p.dead) { p.vel = [0, 0, 0]; continue; } if (w.solid) { glide(w, o, p, p === p1 ? p2 : p1); continue; } const a = w.org(p).v, stands = v[2] <= 0 && a[2] <= o.floor(a) + 0.5, go = p.frozen || w.down(p) ? [0, 0] : p.walk || [0, 0];
      if (stands) { if (v[2] < -550 && !p.safe) w.hurt(p); [v[0], v[1], v[2]] = [...go, 0]; if (p.hop && !p.frozen && !w.down(p) && p.jump !== 0) v[2] = 250; p.hop = 0; }
      if (!stands || v[2] > 0) v[2] -= 40; const b = [a[0] + v[0] * 0.05, a[1] + v[1] * 0.05, a[2] + v[2] * 0.05], low = o.floor([b[0], b[1], a[2]]); if (b[2] < low || stands && v[2] <= 0 && Math.abs(low - a[2]) < 20) b[2] = low; p.f.set('origin', V(...b)); if (b[2] < ROOF - 5) p.lowest = Math.min(p.lowest ?? 9999, b[2]);
    }
    for (const t of ents) for (const p of [p1, p2]) if (t.inside && !p.dead && w.touches(p, t)) { const n = t.f.get('script_noteworthy'); if (/ledge/.test(n) && !w.flag(n)) w.on(n); w.notify(t, 'trigger', [p]); }
    for (const c of w.spawned) if (c.f.get('drives')) { c.speed = Math.min(721, c.speed + 9); const a = w.org(c).v; c.f.set('origin', V(a[0] - 0.021 * c.speed, a[1] - 0.045 * c.speed, a[2])); }
    w.settle();
  };
  w.go = (seconds, until) => { for (let n = Math.round(seconds * 20); n > 0 && !(until && until()); n--) step(); return w; };
  o.acts(w); w.tick(0.2); w.move2(); w.tick(0.2); w.put(p1, ...o.places[0]); w.put(p2, ...o.places[1]); w.go(3); return w;
}
const toward = (w, p, x, y, speed) => { const a = w.org(p).v, l = Math.hypot(x - a[0], y - a[1]) || 1; p.walk = [(x - a[0]) / l * speed, (y - a[1]) / l * speed]; };
// Is player two himself again? ride: in the jeep.
const himself = (w, more = {}) => { const { p1, p2 } = w, apart = d(w.org(p1), w.org(p2)); return Object.entries({ tied: !more.ride && p2.link, frozen: p2.frozen, unarmed: !p2.armed || p2.gunhidden, down: w.down(p2), 'can be hurt or not': !!p2.safe !== !!more.safe, 'not seen': !more.ride && apart > 31 && (!sees(p1, p2) || !p2.visible), 'no crouching': p2.crouch === 0 || p2.prone === 0, 'own way': p2.f.has('cw3_own_way') || p2.f.has('cw3_turn') || p2.f.has('cw3_held'), 'something is left over': w.ours().length || w.level.f.has('cw3_turn'), 'the mission failed': failed(w), 'no ride': more.ride && p2.f.get('cw3_ride') !== 'ride', 'error in our script': w.wrong()[0] }).filter(x => x[1]).map(x => x[0]).join(', '); };
const chance = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

// The rope. Up to the moment when Price has told them to jump; player one may jump about 1.5 seconds later.
const ROPE = { spot: 1, places: [[-560, -900], [-620, -960]], floor: p => (onRoof(p[0], p[1]) && p[2] >= ROOF - 1 ? ROOF : STREET), things: ['soap_into_sandstorm'],
  triggers: [['trig_rope_jump', 'script_noteworthy', [-618, -1109, 986], slanted(-618, -1109, [77, 32], 934, 1038)], ['trig_rope_jump_2', 'script_noteworthy', [-657, -1100, 986], slanted(-657, -1100, [35, 32], 934, 1038)], ['trig_rope_jump_ledge', 'script_noteworthy', [-629, -1153, 986], slanted(-629, -1153, [77, 6], 934, 1038)],
    ['trig_rope_jump_ledge_2', 'script_noteworthy', [-668, -1144, 986], slanted(-668, -1144, [36, 6], 934, 1038)], ['kill_trig_rope_jump', 'script_noteworthy', [-690, -1330, 774], slanted(-690, -1330, [440, 200], 718, 830)], ['construction_roof_trigger', 'targetname', [-456, -814, 1070], p => p[2] > 928],
    ...['strconst_fallkill', 'gas_kill_trigger_1', 'gas_kill_trigger_2', 'player_rubble_kill', 'ridge_contain', 'start_player_slide', 'const_rooftop_vol', 'const_rooftop_pressure_trigger', 'soap_const_rooftop_cover', 'sslight_01', 'street_light_gate', 'sstorm_entrance_gate', 'gate_rig', 'allies_into_sandstorm'].map(n => [n, 'targetname', [0, 0, 9000], () => 0])],
  structs: [['const_rappel_obj', [-593.8, -1231.3, 978], 347], ['struct_rope_jump_alt_lookspot', [-615, -1246, 978], 347], ['gate_origin', [0, 0, 0], 0], ['heli_tower', [0, 0, 0], 0]], flags: ['slide_started', 'player_in_escape_jeep', 'player_in_jeep', 'ridge_contain', 'trig_rope_jump_ledge', 'trig_rope_jump_ledge_2'],
  acts(w) {
    const to = [-39.1, -129.6, -473.6], marks = [[0.931, 'gun_up']], rope = 'payback_const_rappel_rope'; for (const [n, from] of [['1', [35, -29.2, -1.4]], ['ledge_1', [35, -29.2, -1.4]], ['2', [-34, -20, -1.4]], ['ledge_2', [-34, -20, -1.4]]]) w.act('const_player_rig_' + n, 'const_rappel_player', { seconds: 3.87, from, to, marks }, HANDS);
    w.act('player_rope', 'const_rappel_player', { seconds: 3.87 }, rope); w.act('player_rope', 'const_rappel_price', { seconds: 8.3 }); w.act('player_rope', rope + '_idle_1', { seconds: 7.67, repeats: 1 }); w.act('soap_rope', 'const_rappel_soap', { seconds: 11.27 }, rope); w.act('soap_rope', rope + '_idle_2', { seconds: 7.7, repeats: 1 });
    w.act('price', 'const_rappel_price', { seconds: 7.07, from: [-66, 164.8, -11.4], to: [5.2, -292.4, -473.4], marks: [[0.066, 'gun_2_chest'], [0.6509, 'gun_2_hand']] }); w.act('price', 'const_rappel_end_price', { seconds: 21 }); w.act('soap', 'const_rappel_soap', { seconds: 21.93, marks: [[0.8511, 'fire']] });
    for (const n of ['price', 'soap', 'chopper']) w.soldier(n); const s = new Obj('struct'); s.f.set('origin', V(0, 0, 0)); w.level.f.set('heli_tower_struct', s);
  } };
const armed = w => w.level.f.has('killtrig'); // the mission's zone beside the rope counts
function realRoof({ ours = 1, told = 1 } = {}) {
  const w = real('s2_rappel', ROPE, ours); w.thread(w.fn('maps/payback_streets_const', 'const_rappel'), w.level, []); w.settle(); w.go(1); if (!told) return w;
  w.say('start_rappel_sequence'); w.go(told); w.notify(w.level.f.get('price'), 'goal', []); w.settle(); w.go(0.1); return w;
}
// He runs over the edge at the rope. hop: he jumps before it.
function over(w, p, { from = [-600, -960], speed = 220, hop = 1 } = {}) { w.put(p, ...from); toward(w, p, -594, -1231, speed); p.angles = V(0, Math.atan2(-1231 - from[1], -594 - from[0]) * 180 / Math.PI, 0); w.doing ||= {}; w.doing[p.n] = () => { if (p.link) { p.walk = [0, 0]; delete w.doing[p.n]; } else if (hop && turned(...w.org(p).v)[1] > 8) { p.hop = 1; hop = 0; } else if (turned(...w.org(p).v)[1] > 60) p.walk = [0, 0]; }; w.play = () => Object.values(w.doing).forEach(f => f()); }
const gets = (w, how) => { w.go(6, () => armed(w)); over(w, w.p1, how); w.go(6, () => w.p1.link || failed(w)); return w.time; };
const RIG = w => ['1', '2', 'ledge_1', 'ledge_2'].map(n => w.named('const_player_rig_' + n)).find(m => m === w.p1.link);

scene('Real rope: player one\'s course', () => {
  // The same steps with and without our file, and whatever player two does. Without it only stepping off works offline.
  const course = (ours, two) => { const w = realRoof({ ours }); w.go(6, () => armed(w)); over(w, w.p1, { speed: 120, hop: 0 }); w.go(6, () => w.p1.link); const t = w.time, l = []; if (two) two(w); for (let i = 0; i < 440; i++) { w.go(0.05); const { p1 } = w, a = w.org(p1).v; l.push([!!p1.link, !!p1.armed, !!p1.safe, !!p1.frozen, p1.jump, ...a.map(x => Math.round(x)), sees(p1, w.level.f.get('rappel_rope_player')) || !!ours, w.flag('const_rappel_player_finished') || 0].join()); } w.t = t; return [w, l]; };
  const [a, without] = course(0), [b, idle] = course(1), [c, quick] = course(1, w => { w.p2.use = 1; }), [e, hurt] = course(1, w => { w.hurt(w.p2); });
  const differ = l => l.findIndex((x, i) => x !== without[i]); check('(he hangs on the rope, 3.9 seconds, and has his gun in the street)', a.p1.armed && !a.p1.link && without[30].startsWith('true') && without.filter(x => x.startsWith('true')).length === 77, without.filter(x => x.startsWith('true')).length);
  check('with our file it is the same for 22 seconds', differ(idle) < 0, `${differ(idle)}: ${without[differ(idle)]} / ${idle[differ(idle)]}`); check('also when player two follows at once', differ(quick) < 0 && c.log.some(l => /did it himself/.test(l)), `${differ(quick)}: ${quick[differ(quick)]}`); check('also when player two is down', differ(hurt) < 0, `${differ(hurt)}: ${hurt[differ(hurt)]}`);
  for (const w of [b, c, e]) check('player two is down there too', !himself(w) && z(w, w.p2) === STREET, `${himself(w)} ${text(w.org(w.p2))}`);
  const w = realRoof(); gets(w); check('player one can also jump', RIG(w) && !failed(w), last(w)); check('no error in our scripts', ![a, b, c, e, w].some(x => x.wrong().length), w.wrong()[0]);
});

// What the edge does to a jump, and that it keeps nobody from the rope. The first part is the run 2026-12-23-23-01-45 (OBSERVED): the test
// script put player one 1 unit before the strip and threw him at the rope from there. The strip took his speed before he was above it,
// and player two, whom _cw3 had put beside him because he had been moved 312 units at once, stopped the rest. Five times the same.
scene('Real rope: the edge of the roof', () => {
  const roof = () => { const w = realRoof(); w.go(6, () => armed(w)); w.solid = 1; w.put(w.p2, -640, -1000); return w; };
  const thrown = (w, x, y) => { w.put(w.p1, x, y); w.p1.angles = V(0, -85, 0); w.p1.vel = [24, -220, 250]; };
  { const w = roof(), { p1, p2 } = w, off = []; let fast = 0; thrown(w, -606, -1120); w.put(p2, -558.3, -1114.8);
    for (const [steps, ...was] of [[4, -592.42, -1123.68, 974.2], [5, -584.36, -1131.39, 972.47], [5, -581.98, -1138.09, 943.62]]) { for (let i = 0; i < steps; i++) { w.go(0.05); fast = Math.max(fast, Math.hypot(p1.vel[0], p1.vel[1])); } off.push(d(w.org(p1), V(...was))); }
    check('the jump of that run goes where it went there, to 3 units', off.every(x => x < 3), off.map(x => x.toFixed(1)).join(' ')); check('slower than the 115 that a jump needs, so it does not count', fast < 80 && !p1.link, fast); w.go(2); check('he stands at the edge and nothing goes wrong', !p1.link && !failed(w) && !w.down(p1) && z(w, p1) === STRIP.top, text(w.org(p1))); clean({ errors: w.wrong() }); }
  { const w = roof(); thrown(w, -606, -1080); w.go(0.5); check('the same from 40 units before the strip: he is above it in time and gets the rope', RIG(w) && !failed(w), text(w.org(w.p1))); }
  // With keys, as a player: he runs, presses jump somewhere and holds forward.
  { const bad = [], how = new Set(); for (const speed of [130, 190, 285]) for (const x of [-660, -606, -560]) for (const hop of [-20, 0, 8, 9.6, 12, 25, 99]) { const w = roof(), { p1 } = w; w.put(p1, x, -960); toward(w, p1, -594, -1231, speed); p1.angles = V(0, Math.atan2(p1.walk[1], p1.walk[0]) * 57.3, 0); let left = 1; w.play = () => { if (left && !p1.link && turned(...w.org(p1).v)[1] > hop) { p1.hop = 1; left = 0; } }; w.go(4, () => p1.link || failed(w)); if (!p1.link || failed(w)) bad.push([speed, x, hop].join('/')); else how.add(w.level.f.get('_id_673b')); if (w.wrong().length) bad.push(w.wrong()[0]); }
    check('63 ways to run at it, with a jump anywhere or none: he gets the rope each time', !bad.length, bad.join(' ')); check('both as a jump and as a step off the roof', how.has(1) && how.has(0), [...how].join()); }
  { const w = roof(), { p1 } = w; w.put(p1, -606, -1121); p1.angles = V(0, -85, 0); toward(w, p1, -594, -1231, 190); p1.hop = 1; w.go(3, () => p1.link || failed(w)); check('he stands before the strip and presses forward and jump together: he gets it', p1.link && !failed(w), text(w.org(p1))); }
  { const w = roof(), { p1, p2 } = w; w.put(p2, -601, -1120); w.put(p1, -606, -1000); p1.angles = V(0, -87, 0); toward(w, p1, -601, -1231, 190); w.go(3, () => p1.link || failed(w)); check('player two stands in the way: player one gets past him or stands behind him, nothing fails', !failed(w) && !w.down(p1), text(w.org(p1))); if (!p1.link) { w.put(p1, -660, -1000); toward(w, p1, -650, -1231, 190); p1.angles = V(0, -70, 0); w.go(3, () => p1.link || failed(w)); } check('and gets the rope beside him', p1.link && !failed(w), text(w.org(p1))); }
});

scene('The remote gun is player one\'s alone', () => {
  const w = start('s2_rappel'), { p1, p2 } = w, E = w.engine, GUN = 'remote_chopper_gunner', own = [...p2.weapons.keys()]; E.giveweapon(p1, GUN); w.tick(1); check('(from a start point where he has it at once player two gets a copy)', p2.weapons.has(GUN), [...p2.weapons.keys()].join());
  w.tick(13); check('it is taken from him again', !p2.weapons.has(GUN), [...p2.weapons.keys()].join()); check('and nothing else, he holds his gun', own.every(x => p2.weapons.has(x)) && /m4/.test(p2.held), p2.held); check('player one keeps it', p1.weapons.has(GUN));
  check('the mission finds a gun to give him back when the helicopter is hit', p1.weapons.has(p1.f.get('last_weapon')) && p1.f.get('last_weapon') !== GUN, p1.f.get('last_weapon')); p1.f.set('last_weapon', 'usp'); w.tick(3); check('what the mission has noted itself stays', p1.f.get('last_weapon') === 'usp'); clean(w);
});

scene('Real rope: player two jumps, falls and stands about before player one', () => {
  { const bad = []; for (let x = -224; x <= -192; x += 8) for (let y = -1284; y <= -1236; y += 12) { if (onRoof(x, y)) continue; const w = realRoof(); w.go(6, () => armed(w)); w.p2.f.set('origin', V(x, y, 960)); w.p2.vel = [0, 0, -100]; w.go(1.2); if (failed(w) || w.down(w.p2) || z(w, w.p2) !== ROOF) bad.push(`${x},${y}`); } check('he falls past the end of the zone beside the rope: put back everywhere', !bad.length, bad.join(' ')); }
  { const bad = []; for (let s = 0.1; s < 3.4; s += 0.15) { const w = realRoof({ told: 0.1 }); w.go(s, () => failed(w)); w.p2.f.set('origin', V(-600, -1250, 930)); w.p2.vel = [0, -50, -200]; w.go(4); if (failed(w) || w.down(w.p2) || z(w, w.p2) !== ROOF) bad.push(s.toFixed(2)); } check('he falls at any moment around the one when that zone begins to count: put back', !bad.length, bad.join(' ')); }
  { const w = realRoof(); w.go(6, () => armed(w)); w.p1.angles = V(0, -95, 0); w.put(w.p1, -600, -1000); for (const x of [-690, -660, -630, -600, -560]) { w.put(w.p2, x, -1110 - (24 + (x + 611) * 0.225) / 0.974); w.go(0.5); } check('he stands on the edge while player one looks at the rope: nothing begins', !w.p1.link && !failed(w)); clean({ errors: w.wrong() }); }
  { const w = realRoof({ told: 0.1 }), { p1, p2 } = w; w.put(p2, 200, -900); p2.f.set('origin', V(200, -900, STREET)); w.hurt(p2); w.go(0.05); w.go(0.6); check('he has fallen off another side and lies in the street: up again, on the roof', !w.down(p2) && z(w, p2) === ROOF, text(w.org(p2))); w.go(1); check('with his gun', !himself(w), himself(w)); check('player one is where he was', d(w.org(p1), V(-560, -900, ROOF)) < 1); }
  { const w = realRoof({ told: 0.1 }), { p1 } = w; p1.f.set('origin', V(-600, -1300, STREET)); w.hurt(p1); w.go(1); check('player one falls before the zone counts and lies there: nobody can get him up again, the mission ends', p1.dead || failed(w), last(w)); }
  { const w = realRoof(), { p1, p2 } = w; w.go(6, () => armed(w)); w.put(p1, -300, -700); w.hurt(p1); w.go(1); check('player one lies on the roof: it goes on, player two can help him', w.down(p1) && !failed(w) && !p1.dead && !w.down(p2)); }
});

scene('Real rope: the mission ends at any moment', () => {
  const bad = []; for (let s = 0; s < 20; s += 1.3) { const w = realRoof(); gets(w); w.go(s); w.p2.use = s % 2 > 1 ? 1 : 0; w.go(0.5); w.start('maps/_utility', 'missionfailedwrapper', w.level); w.go(4); if (w.ours().length || w.level.f.has('cw3_turn') || w.facts.filter(x => x === 'missionfailed').length !== 1 || w.wrong().length) bad.push(s.toFixed(1)); }
  check('one restart, nothing is left over', !bad.length, bad.join(' '));
});

// Player two does what comes to his mind: walks, jumps, crouches, presses use, throws himself off the roof, gets shot.
scene('Real rope: player two does anything', () => {
  const bad = [], seen = { himself: 0, beside: 0, 'player one shot': 0 };
  for (let n = 0; n < 60; n++) {
    const r = chance(n), w = realRoof({ told: 0.1 + r() * 2 }), { p1, p2 } = w, wrong = []; let next = 0, stop = 0;
    const act = () => { if (p2.link || w.down(p2)) return; if (w.time > next) { next = w.time + 300 + r() * 2500; const k = r(), a = w.org(p2).v; p2.use = +(k < 0.15); p2.stance = k > 0.9 ? 'crouch' : 'stand'; p2.walk = [0, 0]; if (!stop && k > 0.3) toward(w, p2, ...(k > 0.6 && a[2] > 900 ? [-624 + r() * 60, -1231] : [a[0] + r() * 2 - 1, a[1] + r() * 2 - 1]), 60 + r() * 220); p2.angles = V(0, Math.atan2(p2.walk[1], p2.walk[0]) * 57.3, 0); } if (stop) return; if (r() < 0.06) p2.hop = 1; if (!w.down(p1) && r() < 0.004) w.hurt(p2); };
    w.doing = { two: act }; w.play = act; w.go(r() * 5); if (failed(w)) wrong.push('failed before player one\'s jump'); if (p1.link) wrong.push('player one was pulled over');
    if (!wrong.length) {
      const t = gets(w, { from: [-560 - r() * 100, -960], speed: 160 + r() * 100, hop: +(r() < 0.7) }), shot = r() < 0.25 && 4000 + r() * 14000; if (!p1.link) wrong.push('player one does not get the rope'); else { w.go(5, () => !p1.link); if (w.time - t !== 3900 || d(w.org(p1), V(-650, -1240, STREET)) > 3) wrong.push(`player one: ${w.time - t} ms, ${text(w.org(p1))}`); }
      if (shot) { w.go(20, () => w.time - t > shot); const mid = p2.f.has('cw3_turn'); w.hurt(p1); stop = 1; next = 0; w.go(1.2); seen['player one shot']++; if (!failed(w) && mid && d(w.org(p1), w.org(p2)) > 140) wrong.push('player one is down, player two is not there'); }
      w.go(25, () => w.time - t > 20000); stop = 1; next = 0; w.go(1.5); if (!(shot && failed(w))) { const h = himself(w); if (h && !(w.down(p2) && /^down(, can be hurt or not)?$/.test(h))) wrong.push(h); if (z(w, p2) !== STREET) wrong.push('still up there'); } seen[w.log.some(l => /did it himself/.test(l)) ? 'himself' : 'beside']++;
      const line = w.level.f.get('rappel_rope_player'); if (!failed(w) && (!sees(p1, line) || !sees(p2, line))) wrong.push('the rope is hidden');
    }
    if (w.wrong().length) wrong.push(w.wrong()[0]); if (wrong.length) bad.push(`${n}: ${wrong.join('; ')} (${last(w, 2)})`);
  }
  check('60 times: he never stops the mission or player one, and is himself again in the street', !bad.length, bad.slice(0, 4).join('\n')); check('with all kinds of ends', seen.himself > 30 && seen.beside > 3 && seen['player one shot'] > 5, JSON.stringify(seen));
});

// The slope.
const HILL = { places: [[1300, -9300], [1360, -9250]], floor: p => (p[1] > -9950 ? SLOPE : p[1] < -10650 ? BOTTOM : SLOPE + (p[1] + 9950) * 0.5823), things: ['escape_jeep_1_driver', 'escape_jeep_2_driver', 'escape_jeep_1_gunner', 'escape_jeep_2_gunner', 'nikolai_jeep_escape'],
  triggers: [['start_player_slide', 'targetname', [1314, -9954, 448], box([1156, -9992, 256], [1472, -9916, 640])], ['ridge_contain', 'targetname', [2096, -10720, 68], box([1896, -11408, -192], [2296, -10032, 328])], ['ridge_contain', 'targetname', [744, -11160, 68], box([488, -11856, -192], [1000, -10464, 328])], ['ridge_contain', 'targetname', [1632, -11616, 68], box([968, -11856, -192], [2296, -11376, 328])],
    ['player_enter_jeep_trigger', 'targetname', [1792, -11176, -16], p => Math.hypot(p[0] - 1792, p[1] + 11176) < 52 && p[2] < 123 && p[2] + 72 > -16], ...['strconst_fallkill', 'construction_roof_trigger', 'gas_kill_trigger_1', 'gas_kill_trigger_2', 'player_rubble_kill'].map(n => [n, 'targetname', [0, 0, 9000], () => 0])],
  structs: [['slide_ref', REF, 0]], flags: ['const_rappel_script_player_rappel', 'final_technicals', 'winning', 'jeep_escape_rpg_1', 'jeep_escape_rpg_2', 'jeep_escape_rpg_3'],
  acts(w) {
    const marks = [[0.3657, 'slide_fx_on'], [0.8457, 'slide_fx_off'], [0.9429, 'gun_up']], way = { seconds: 5.83, from: [-86.7, 260.6, 76.5], to: [278.2, -493.5, -331.6], marks }; w.act('player_slide_arms', 'jeep_slide_escape', way, HANDS); w.act('player_slide_legs', 'jeep_slide_escape', way, 'viewlegs_generic'); w.act('rescue_echo_1', 'rescue_echo_1_slide', { seconds: 4.5, from: [21.1, 237.7, 69], to: [336.8, -489.6, -331.4] }); w.act('player_jeep_arms', 'end_mount', { seconds: 1.53 }, HANDS);
    for (const [who, ...l] of [['escape_jeep_1_driver', 'escape_jeep_1_driver_loop*'], ['escape_jeep_2_driver', 'escape_jeep_2_driver_loop*'], ['escape_jeep_1_gunner', 'escape_jeep_1_gunner_shoot_loop*', 'escape_jeep_1_gunner_sit_down', 'escape_jeep_1_gunner_passenger_loop*'], ['escape_jeep_2_gunner', 'escape_jeep_2_gunner_shoot_loop*', 'escape_jeep_2_gunner_sit_down', 'escape_jeep_2_gunner_rear_loop*'], ['price', 'jeep_slide_escape', 'price_jeep_shoot_loop*', 'price_jeep_sit_down', 'price_back_jeep_loop*'], ['soap', 'jeep_slide_escape', 'soap_jeep_shoot_loop*', 'soap_jeep_shoot_loop_2*', 'soap_jeep_sit_down', 'soap_back_jeep_loop*'], ['nikolai_jeep_escape', 'jeep_slide_escape', 'nikolai_passenger_loop*']]) for (const n of l) w.act(who, n.replace('*', ''), { seconds: n.endsWith('escape') ? 9 : 3, repeats: +n.endsWith('*') });
    w.soldier('price'); w.soldier('soap'); w.level.f.set('nikolai', w.soldier());
  } };
function realSlope({ ours = 1 } = {}) { const w = real('s3_escape', HILL, ours); for (const n of ['start_player_slide', 'ridge_contain']) w.thread(w.fn('maps/payback_util', 'notify_on_trigger'), w.level, [n]); w.thread(w.fn('maps/payback_rescue', 'new_jeep_escape_setup'), w.level, []); w.settle(); w.go(0.5); return w; }
const slides = (w, speed = 220) => { w.put(w.p1, 1300, -9700); w.p1.walk = [0, -speed]; w.go(4, () => w.p1.link || failed(w)); w.p1.walk = [0, 0]; return w.time; };
const boards = (w, wait = 0) => { w.go(7, () => !w.p1.link || failed(w)); w.go(wait); const old = w.play; w.play = () => { if (old) old(); if (!w.p1.link) toward(w, w.p1, 1792, -11176, 285); }; w.go(6, () => w.p1.link || failed(w)); w.play = old; const t = w.time; w.go(3, () => w.flag('player_in_jeep') || failed(w)); w.go(1); return t; };

scene('Real slope: player one\'s course', () => {
  const course = (ours, two) => { const w = realSlope({ ours }); if (two) two(w); slides(w); const l = [], at = () => { const { p1 } = w; l.push([!!p1.link, !!p1.armed, !!p1.safe, !!p1.frozen, ...w.org(p1).v.map(x => Math.round(x)), +!!w.flag('player_in_escape_jeep'), +!!w.flag('player_in_jeep')].join()); }; let run = 0; const old = w.play; w.play = () => { if (old) old(); at(); if (!w.p1.link && w.time > 9000 && !w.flag('player_entering_jeep')) toward(w, w.p1, 1792, -11176, 285); }; w.go(12); return [w, l]; };
  const [a, without] = course(0), differ = l => l.findIndex((x, i) => x !== without[i]); check('(down the slope and into the jeep, with his gun)', !failed(a) && a.flag('player_in_jeep') && a.p1.armed && !!a.p1.link, without.at(-1));
  for (const [name, two] of [['player two does nothing', 0], ['player two is far behind', w => w.put(w.p2, 1300, -9000)], ['player two is down there first', w => w.put(w.p2, 1650, -10900)], ['player two is down', w => w.hurt(w.p2)]]) { const [w, l] = course(1, two || undefined); check(`the same with our file, ${name}`, differ(l) < 0, `${differ(l)}: ${without[differ(l)]} / ${l[differ(l)]}`); check('and he sits in the jeep with his gun', !himself(w, { safe: 1, ride: 1 }) && d(w.org(w.p1), w.org(w.p2)) < 60, `${himself(w, { safe: 1, ride: 1 })} ${last(w)}`); check('without arms in front of him', !sees(w.p2, w.level.f.get('jeep_player_arms'))); }
});

scene('Real slope: player one is down, or is quick', () => {
  { const w = realSlope(), { p1, p2 } = w; w.put(p1, 1300, -9750); w.put(p2, 1360, -9750); w.go(0.3); w.hurt(p1); w.go(0.5); p2.walk = [0, -250]; w.go(1); p2.walk = [0, 0]; w.go(1); check('player one lies at the top, player two runs over the edge: no slide', w.down(p1) && !w.flag('slide_started') && !p1.link); check('no error in our scripts', !w.wrong().length, w.wrong()[0]); }
  { const w = realSlope(); slides(w); w.go(7, () => !w.p1.link); w.p1.f.set('origin', V(1792, -11176, BOTTOM)); const t = w.time; w.go(3, () => w.flag('player_in_jeep')); check('from the foot of the slope to the ride 1.6 seconds at least: that is the least player two has', w.time - t >= 1500 && w.time - t < 1800, w.time - t); w.go(1); check('and it is enough: he slides to the end and sits there', !himself(w, { safe: 1, ride: 1 }) && w.log.some(l => /did it himself/.test(l)), `${himself(w, { safe: 1, ride: 1 })} ${last(w)}`); }
});

// The mission wants one in the step in which player one is let go at the foot of the slope. Player two is still on his way down then.
scene('Real slope: the checkpoint at the foot of it', () => {
  const small = trees.get('maps/_autosave'); trees.delete('maps/_autosave'); // here the game's own, with content/patches/270.json
  for (const [jeep, shoots] of [[0, 0], [1, 0], [0, 12]]) { // 15 seconds after his slide the mission shoots player one if he is not in the jeep
    let foot = 0; const w = realSlope(), { p1, p2 } = w, saves = [], E = w.engine; w.dvars.set('cw3_checkpoints', '1'); w.start('common_scripts/utility', 'flag_clear', w.level, ['disable_autosaves']); w.start('maps/_autosave', 'main', w.level); w.start('common_scripts/utility', 'flag_init', w.level, ['_radiation_poisoning']);
    for (const p of [p1, p2]) w.start('maps/_utility', 'ent_flag_init', p, ['player_has_red_flashing_overlay']); w.level.f.set('dopickyautosavechecks', 1); w.level.f.set('autosave_threat_check_enabled', 0);
    Object.assign(E, { savegamenocommit: () => { saves.push({ time: w.time, turn: w.level.f.has('cw3_turn'), falls: !p2.link && w.org(p2).v[2] > BOTTOM + 5 }); return saves.length; }, commitsave(_, n) { saves[n - 1].made = w.time; }, commitwouldbevalid: () => 1, issaverecentlyloaded: () => 0, issavesuccessful: () => 1, ismeleeing: () => 0, isfiring: p => +(p === p1 && foot && w.time < foot + shoots * 1000), getfractionmaxammo: () => 1, reconevent() { } });
    slides(w); w.go(7, () => !p1.link); foot = w.time; w.go(0.1); check('(player one is down, player two still slides, the mission has asked)', !p1.link && going(p2) && saves.length === 1 && saves[0].turn, JSON.stringify(saves)); if (jeep) boards(w); w.go(7); const made = saves.filter(x => x.made);
    check(`it is not made of that moment but of a later one${jeep ? ', also when player one runs to the jeep at once' : ''}`, made.length === 1 && !made[0].turn && !made[0].falls, JSON.stringify(saves)); check(`whoever loads it has time for the jeep${shoots ? ', also when player one shoots all the time' : ''}`, made.length === 1 && made[0].time - foot < 4000, JSON.stringify(saves)); if (shoots) { w.go(12, () => failed(w)); check('(who does not go there is shot 15 seconds after the slide)', failed(w) && w.time - foot > 14900 && w.time - foot < 15500, w.time - foot); } check('no error in our scripts', !w.wrong().length, w.wrong()[0]);
  }
  trees.set('maps/_autosave', small);
});

scene('Real slope: the mission ends at any moment', () => {
  const bad = []; for (let s = 0; s < 11; s += 0.9) { const w = realSlope(); slides(w); w.go(s); w.start('maps/_utility', 'missionfailedwrapper', w.level); w.go(4); if (w.ours().length || w.level.f.has('cw3_turn') || w.facts.filter(x => x === 'missionfailed').length !== 1 || w.wrong().length) bad.push(s.toFixed(1)); } check('one restart, nothing is left over', !bad.length, bad.join(' '));
});

scene('Real slope: player two does anything', () => {
  const bad = [], seen = { himself: 0, jeep: 0, shot: 0 };
  for (let n = 0; n < 60; n++) {
    const r = chance(1000 + n), w = realSlope(), { p1, p2 } = w, wrong = []; let next = 0, stop = 0; w.put(p2, 1100 + r() * 500, r() < 0.3 ? -9930 : r() < 0.3 ? -10700 - r() * 500 : -9000 - r() * 850); if (r() < 0.2) w.hurt(p2);
    w.play = () => { if (p2.link || w.down(p2)) return; if (w.time > next) { next = w.time + 300 + r() * 2000; const a = w.org(p2).v, k = r(); p2.walk = [0, 0]; if (!stop && k < 0.85) toward(w, p2, ...(k < 0.4 ? [1792, -11176] : [a[0] + r() * 2 - 1, a[1] + r() * 2 - 1]), 100 + r() * 185); p2.stance = r() < 0.2 ? 'crouch' : 'stand'; } if (!stop && r() < 0.004) w.hurt(p2); };
    w.go(r() * 3); if (w.flag('slide_started')) wrong.push('the slide began without player one'); const t = slides(w, 150 + r() * 130);
    if (!p1.link) wrong.push('player one does not slide'); else {
      w.go(7, () => !p1.link || failed(w)); if (w.time - t !== 5800 || d(w.org(p1), V(1666, -10693, BOTTOM)) > 3) wrong.push(`player one: ${w.time - t} ms, ${text(w.org(p1))}`);
      if (r() < 0.2) { w.go(r() * 3); w.hurt(p1); stop = 1; next = 0; w.go(1.2); seen.shot++; if (!w.down(p1)) wrong.push('(player one is not down)'); if (!failed(w) && d(w.org(p1), w.org(p2)) > 900) wrong.push('player one is down, player two is not there'); }
      else { boards(w, r() * 5); seen.jeep++; const h = himself(w, { safe: 1, ride: 1 }); if (h) wrong.push(h); if (sees(p2, w.level.f.get('jeep_player_arms'))) wrong.push('arms in the jeep'); }
    }
    if (w.log.some(l => /did it himself/.test(l))) seen.himself++; if (w.wrong().length) wrong.push(w.wrong()[0]); if (wrong.length) bad.push(`${n}: ${wrong.join('; ')} (${last(w, 2)})`);
  }
  check('60 times: he never stops the mission or player one, and sits in the jeep with his gun', !bad.length, bad.slice(0, 4).join('\n')); check('with all kinds of ends', seen.himself > 40 && seen.jeep > 30 && seen.shot > 4, JSON.stringify(seen));
});
T.done();
