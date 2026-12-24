'use strict';
// Hunter Killer (ny_harbor), the two things player two does by himself there.
// The two missile keys: he turns the second one, Sandman's. The mission's own scene runs here too (controls_scene), so its clock is the
// real one. The lengths of the animations are the ones in the level file.
// The dive: from the tunnel to the mine he rides a sled of his own behind player one.
const T = require('../standin.js'), { V, Obj, d, text, check, scene, clean, stage, sees } = T;
T.zones.push('ny_harbor.ff', 'sp_ny_harbor.ff');
const SUB = 'maps/ny_harbor_code_sub', KEY = 'ny_harbor_missle_key', NODE = V(-35888, -23997, -324), FLOOR = -300;

function start({ from = 'default', near = [300, -300] } = {}) {
  const w = T.playedGame({
    template: null, script: 'sp_ny_harbor', start: from,
    prepare: x => { stage(x); const make = x.engine.spawn; x.engine.spawn = (s, c, at) => { const o = make(s, c, at); o.f.set('code_classname', c); return o; }; x.hud = []; const E = x.engine, hud = E.newclienthudelem; E.newclienthudelem = (s, o) => { const h = hud(s, o); x.hud.push(h); return h; }; for (const n of ['showpart', 'hidepart', 'usetriggerrequirelookat', 'giveachievement']) E[n] = () => undefined; Object.assign(E, { isai: () => 0, issentient: () => 0, iswaitingonsound: () => 0 }); },
    mission: x => x.thread(x.fn('maps/_cw3_ny_harbor', 'main'), x.level, []),
  });
  const { p1, p2 } = w, L = w.L = w.level.f, E = w.engine; w.floor = () => FLOOR;
  w.raise = n => { if (!(L.get('flag') && L.get('flag').m.has(n))) w.start('common_scripts/utility', 'flag_init', w.level, [n]); w.start('common_scripts/utility', 'flag_set', w.level, [n]); };
  w.isset = n => !!(L.get('flag').m.get(n)); w.has = t => w.log.some(l => l.includes(t));
  w.put = (p, x, y) => p.f.set('origin', V(NODE.v[0] + x, NODE.v[1] + y, FLOOR));
  for (const p of [p1, p2]) p.f.set('angles', V(0, 0, 0));
  // the scene as the level file has it: names, models, lengths, sounds
  const arms = 'viewhands_player_udt';
  w.act('player_sdv_rig', 'sub_turn_key', { seconds: 9.7667, from: [319, -337, 24], to: [312, -339, 24], marks: [[0.99, 'arms_end']] }, arms);
  w.act('missile_key_player', 'sub_turn_key', { seconds: 9.7667, from: [338, -224, 65], to: [345, -343, 57], marks: [[0.6416, 'ps_harb_se_missilekeyturn']] }, KEY);
  w.act('missile_key_sandman', 'sub_turn_key', { seconds: 10.3333, from: [348, -232, 57] }, KEY);
  w.act('missile_key_panel', 'sub_turn_key', { seconds: 9.7667 }, KEY + '_box'); w.act('missile_key_panel_box', 'sub_turn_key', { seconds: 9.7667 }, KEY + '_panel');
  w.act('lonestar', 'sub_turn_key', { seconds: 6.4, from: [321, -231, 24] }); w.act('lonestar', 'sub_turn_key2', { seconds: 5.5333, from: [321, -231, 24], to: [132, -68, 24] }); w.act('generic', 'sub_turn_key_idle', { seconds: 4, from: [321, -231, 24], repeats: 1 });
  const node = w.ents.bridge_breach_loc = new Obj('script_origin'); node.f.set('origin', NODE); node.f.set('angles', V(0, 90, 0)); node.f.set('targetname', 'bridge_breach_loc');
  w.ents.sub_control_key_panel_main = E.spawn(null, 'script_model', NODE); w.ents.sub_control_key_panel_main.f.set('model', KEY + '_panel_main'); w.ents.sub_control_room_player_use = new Obj('trigger_use');
  const sandman = w.sandman = E.spawn(null, 'script_model', NODE); w.models.splice(w.models.indexOf(sandman), 1); w.models.push(sandman); sandman.model = 'sandman'; sandman.f.set('animname', 'lonestar'); L.set('sandman', sandman);
  const hands = w.hands = w.ask('maps/_utility', 'spawn_anim_model', w.level, 'player_sdv_rig', V(0, 0, 0)); hands.f.set('animname', 'player_sdv_rig'); E.hide(hands); L.set('sdv_player_arms', hands);
  const audio = new Obj('struct'); audio.f.set('message_handlers', T.list([])); L.set('_audio', audio); w.anim.f.set('notetracks', T.list([]));
  for (const n of ['sub_control_room_key_scene_ready', 'sub_control_room_player_to_controls', 'player_at_controls', 'vo_overlord_dialogue', 'sub_control_room_sandman_exit', 'vo_bridge_is_done', 'start_zodiac', 'missionfailed']) w.start('common_scripts/utility', 'flag_init', w.level, [n]);
  // the dive is over, both stand in the control room
  w.put(p1, 300, -330); w.put(p2, ...near); w.tick(1); w.move2(); w.raise('sub_breach_finished'); w.tick(1); w.put(p1, 300, -330); w.put(p2, ...near); w.tick(0.5);
  w.ours = () => w.models.filter(m => !m.gone && m.f.get('animname') === 'cw3_turn'); w.words = () => w.hud.filter(h => h.owner === p2 && !h.gone && /turn the key/.test(h.text || ''));
  w.play = () => { w.start(SUB, 'controls_scene', w.level, []); w.raise('sub_control_room_key_scene_ready'); w.raise('sub_control_room_player_to_controls'); w.tick(1); }; // Sandman waits at his key
  w.press = by => { w.notify(w.ents.sub_control_room_player_use, 'trigger', [by || p1]); w.settle(); w.zero = undefined; w.until(() => hands.play && hands.play.speed && hands.play.t > 0, 3); w.zero = w.time - hands.play.t * 9766.7; }; // one of the two presses the button at the console
  w.until = (f, most) => { for (let i = 0; i < most * 20 && !f(); i++) w.tick(0.05); return !!f(); };
  w.now = () => (w.time - w.zero) / 1000; w.to = s => { while (w.now() < s - 0.001) w.tick(0.05); }; // seconds of the scene
  w.at = () => (p2.link && p2.link.play ? p2.link.play.t * 9.7667 : -1); // the second his hands are at
  return w;
}
const state = w => { const p = w.p2; return Object.entries({ tied: p.link, frozen: p.frozen, unarmed: !p.armed, safe: p.safe, 'gun hidden': p.gunhidden, 'wrong gun': !/m4/.test(p.held), 'not seen': !sees(w.p1, p) || !p.visible, 'no crouching': p.crouch === 0 || p.prone === 0, marks: [!w.p1.link && 'cw3_own_way', 'cw3_turn', 'cw3_held', 'cw3_ride'].some(n => n && p.f.has(n)), 'things left': w.ours().length, 'a turn left': w.level.f.has('cw3_turn'), words: w.words().length, 'no Sandman': !sees(p, w.sandman) }).filter(([, v]) => v).map(([k]) => k).join(', '); };
const free = (w, what = 'he is free, armed as before, visible, nothing is left over') => check(what, state(w) === '', state(w));
const close = (w, most = 160) => d(w.org(w.p1), w.org(w.p2)) < most, about = (a, b, e = 0.11) => Math.abs(a - b) <= e;

scene('Both turn their key: player two presses in time', () => {
  const w = start(), { p1, p2 } = w, gun = p2.held; w.play(); w.press(); const spot = w.org(p2);
  w.to(1.5); check('the throw: player one is tied, player two watches it freely with his gun', p1.link === w.hands && !p2.link && p2.armed && !p2.frozen && d(spot, w.org(p2)) < 1 && sees(p2, w.sandman), state(w));
  let least = 9, steps = 0; while (w.now() < 2.6) { w.tick(0.05); if (p2.link) { steps++; least = Math.min(least, w.at()); } } const mine = p2.link; check('not one step with the hands still at the beginning', steps > 5 && least > 1.8, `${steps} steps, ${least}`);
  check('then he has hands of his own', mine && mine !== w.hands && mine.model === w.hands.model && p2.gunhidden && p2.safe);
  const by = mine.play.at.v.map((v, i) => v - w.hands.play.at.v[i]); check('at the second keyhole: as far from player one\'s hands as the two holes are apart, turned with the room', about(by[0], -111.9) && about(by[1], 2.6) && about(by[2], 0.6), by.join());
  check('they move in time with player one\'s, the catch is left out', about(w.at(), w.hands.play.t * 9.7667), `${w.at()} ${w.hands.play.t * 9.7667}`);
  const key = w.ours().find(m => m.model === KEY); check('with a key of his own in them', key && about(key.play.t * 9.7667, w.at()) && sees(p2, key) && !sees(p1, key));
  check('he does not see Sandman, in whose place he stands; player one sees Sandman and not him', !sees(p2, w.sandman) && sees(p1, w.sandman) && !sees(p1, p2)); check('player one\'s scene stays his: hands and keys', sees(p1, w.hands) && !sees(p2, w.hands) && !sees(p1, mine) && w.models.filter(m => /^missile_key_/.test(m.f.get('animname')) && !m.gone).every(m => sees(p1, m)));
  check('he can look around, to the right as far as player one', p2.how === 'delta' && p2.arc.join() === '120,60,45,30' && !p2.frozen, `${p2.how} ${p2.arc}`);
  w.to(3.5); check('no line on his screen before Sandman counts', !w.words().length); w.to(4.1); check('his hand rests at the key', about(w.at(), 3.6, 0.03) && mine.play.speed === 0, w.at()); w.to(4.5); check('now there is one, for him alone', w.words().length === 1);
  p2.use = 1; w.tick(0.1); p2.use = 0; w.tick(0.05); check('he presses: the line goes, the key waits for the word', !w.words().length && about(w.at(), 3.6, 0.03)); w.to(5.8); check('still', about(w.at(), 3.6, 0.03));
  w.to(6.2); check('both turn at the same moment', about(w.at(), w.hands.play.t * 9.7667, 0.16) && mine.play.speed === 1, `${w.at()} ${w.hands.play.t * 9.7667}`); check('in the log', w.has('turned the second key'));
  w.to(7.4); check('one sound for both', w.sounds.filter(s => s === 'harb_se_missilekeyturn').length === 1, w.sounds.filter(s => /missilekey/.test(s)).length); check('his hand stays there', about(w.at(), 6.7, 0.03) && mine.play.speed === 0 && about(key.play.t * 9.7667, 6.7, 0.03)); w.to(8.4); check('until Sandman has left', p2.link === mine);
  w.to(8.8); check('player one is still at his button', p1.link === w.hands); free(w, 'player two is free already'); check('stands on the floor beside the console', w.org(p2).v[2] === FLOOR && close(w) && p2.held === gun, text(w.org(p2))); check('he does not see player one\'s floating hands', !sees(p2, w.hands));
  const there = w.org(p2); w.to(10.1); check('not pulled into the end of player one\'s scene', p1.link && !p2.link && d(there, w.org(p2)) < 1); w.to(10.5); check('player one is free after 10.23 seconds, as without us', !p1.link && p1.armed); check('and the keys are gone', !w.models.some(m => m.model === KEY && !m.gone));
  w.tick(3); free(w, 'both go on'); check('player two stays where he stood', d(there, w.org(p2)) < 1); check('the mission went on by itself', w.isset('sub_control_room_sandman_exit')); w.put(p1, 900, 9000); w.tick(1); check('later _cw3 fetches him as always', close(w)); clean(w);
});

scene('He does nothing', () => {
  const w = start(), { p1, p2 } = w; w.play(); w.press(); w.to(7.4); check('the line stands there, his hand waits', w.words().length === 1 && about(w.at(), 3.6, 0.03), w.at()); w.to(8.1); check('the key turns by itself, heard on its own', !w.words().length && w.at() > 5.9 && w.sounds.includes('harb_se_missilekeyturn') && w.has('turned by itself'), w.at());
  w.to(8.8); free(w); w.to(10.5); check('the scene ends in time', !p1.link && close(w)); clean(w);
});

scene('He presses late, or holds the key down all the time', () => {
  const w = start(), { p2 } = w; w.play(); w.press(); w.to(6.8); p2.use = 1; w.tick(0.1); check('late: it turns at once', about(w.at(), 5.9, 0.12) && w.has('turned the second key'), w.at()); w.to(7.75); check('the whole turn is seen', about(w.at(), 6.7, 0.06), w.at()); w.to(8.8); p2.use = 0; free(w); clean(w);
  const x = start(); x.play(); x.p2.use = 1; x.press(x.p2); x.to(6.5); check('the press that began the scene does not count', x.words().length === 1 && about(x.at(), 3.6, 0.03)); x.p2.use = 0; x.tick(0.1); x.p2.use = 1; x.tick(0.1); check('a new one does', x.has('turned the second key')); x.p2.use = 0; x.to(8.8); free(x); clean(x);
});

scene('Player two is far away, on the ground, or slow', () => {
  const w = start({ near: [-2400, 900] }); w.play(); w.press(); w.to(1.5); check('far away he stays there at first', w.org(w.p2).v[0] < NODE.v[0] - 2000); w.to(3); check('then he stands at the key', w.p2.link && about(w.at(), 3, 0.12) && close(w)); w.to(8.8); free(w); clean(w);
  const x = start({ near: [200, -200] }); x.hurt(x.p2); x.tick(1); check('(player two is down)', x.down(x.p2)); x.play(); x.press(); x.to(3.2); check('he gets up and is at the key', !x.down(x.p2) && x.p2.link && x.ours().length === 2); x.to(8.8); check('up afterwards too', !x.down(x.p2)); free(x); clean(x);
  const y = start({ near: [200, -200] }); y.hurt(y.p1); y.tick(1); check('(player one is down, player two presses the button)', y.down(y.p1)); y.play(); y.press(y.p2); y.to(3.2); check('player one gets up, both are at their keys', !y.down(y.p1) && y.p1.link === y.hands && y.p2.link && y.p2.link !== y.hands); y.to(10.6); free(y); check('both free', !y.p1.link); clean(y);
  const z = start(); z.p2.throws = 1; z.p2.stance = 'crouch'; z.play(); z.press(); z.to(4.6); check('with a grenade in his hand and crouched he comes later, in time with the scene', z.p2.link && about(z.at(), 3.6, 0.03) && z.words().length === 1, z.at()); z.p2.throws = 0; z.to(8.4); check('(at the key)', !!z.p2.link); z.to(8.8); free(z, 'it does not end later'); clean(z);
});

// OBSERVED in run 2026-12-23-23-01-45: his hands hold him at -35657 -23667.5, the console's wall for players keeps everybody at -23688, and his turn was cut
// short with "no firm ground". The space between the two chairs before it goes back to -23704 (DERIVED from the map).
scene('The console is solid where his hands hold him', () => {
  const w = start(); w.play(); w.press(); w.to(5); const at = w.org(w.p2).v, deep = o => o.v[1] - at[1]; w.wall = o => Math.abs(o.v[0] - at[0]) < 60 && deep(o) > -20.5 && deep(o) < 60; w.p2.use = 1; w.tick(0.1); w.p2.use = 0;
  w.to(8.8); check('he ends before it, by himself', w.has('did it himself') && !w.has('cut short'), w.log.slice(-3).join(' | ')); const end = w.org(w.p2); check('free to walk, between the chairs', !w.wall(end) && deep(end) > -37 && Math.abs(end.v[0] - at[0]) < 8 && end.v[2] === FLOOR, `${deep(end)} ${text(end)}`); free(w); check('player one is still at his button', w.p1.link === w.hands); w.to(10.5); w.tick(1); check('and he stays there', d(end, w.org(w.p2)) < 1 && close(w)); clean(w);
});

scene('No room beside the console', () => {
  const w = start(); w.play(); w.press(); w.to(5); const at = w.org(w.p2); w.wall = p => d(p, at) < 90 && d(p, w.org(w.p1)) > 60; w.to(8.8); check('he sees the end through player one\'s eyes, with the hands', w.p2.link === w.hands && sees(w.p2, w.hands) && sees(w.p2, w.sandman) && !w.ours().length, state(w)); w.to(10.4); w.tick(1); free(w); check('and stands beside him', close(w, 130)); clean(w);
});

scene('Player one dies, and the checkpoint before it', () => {
  const w = start(); w.play(); w.press(); w.to(5); w.engine.kill(w.p1); w.tick(1); check('the mission is over, player two still hangs where he was', !!w.p2.link && w.facts.includes('missionfailed')); w.tick(3); check('everything is taken away', !w.ours().length && !w.words().length); clean(w);
  // the checkpoint is from before the door of the bridge: the same scene from the beginning
  const x = start({ from: 'bridge_breach' }); x.play(); x.tick(5); check('nothing happens before the button is pressed', !x.p2.link && !x.p2.f.has('cw3_own_way') && sees(x.p2, x.sandman)); x.press(); x.to(4.5); x.p2.use = 1; x.tick(0.1); x.p2.use = 0; x.to(8.8); check('played again it is the same', x.has('turned the second key')); free(x); clean(x);
});

scene('Start points after the scene', () => {
  for (const from of ['escape_on_zodiacs', 'exit_flight']) { const w = start({ from }); w.raise('start_zodiac'); w.tick(15); check(`${from}: no key, no words`, !w.ours().length && !w.words().length && !w.p2.f.has('cw3_own_way') && sees(w.p2, w.sandman)); clean(w); }
});

scene('The hands of player one do not move', () => {
  const w = start(); w.raise('player_at_controls'); w.engine.playerlinktoblend(w.p1, w.hands, 'tag_player', 0.3); w.tick(6); check('player two sees the scene through his eyes, as before', w.p2.link === w.hands && w.has('no second key'), state(w)); w.engine.unlink(w.p1); w.put(w.p1, 300, -330); w.tick(1); free(w); clean(w);
});
// ---- the sled --------------------------------------------------------------------------------------
function dive({ from = 'default' } = {}) {
  const w = T.playedGame({
    template: null, script: 'sp_ny_harbor', start: from,
    prepare: x => {
      stage(x); const E = x.engine;
      // half the way in one step: what is left of a movement of 0.1 seconds when the next one is ordered
      Object.assign(E, { moveto(s, at) { s.f.set('origin', V(...x.org(s).v.map((v, i) => v + (at.v[i] - v) / 2))); }, rotateto(s, a) { x.turns.push(Math.max(...a.v.map((v, i) => Math.abs(v - s.f.get('angles').v[i])))); s.f.set('angles', a); }, angleclamp180: (_, v) => ((((v + 180) % 360) + 360) % 360) - 180 }); x.turns = []; E.setcontents = (s, v) => { const was = s.solid ?? 33554432; s.solid = v; return was; }; const knob = E.setanimknob; E.setanimknob = (s, m, weight, blend, rate) => { knob(s, m, weight, blend, rate); s.pace = rate; };
      x.act('player_sdv_rig', 'sdv_idle', { seconds: 5, repeats: 1 }, 'viewhands_player_udt'); x.act('generic', 'wetsub_idle', { seconds: 4 }); x.act('generic', 'wetsub_fwd', { seconds: 2 });
    },
    mission: x => x.thread(x.fn('maps/_cw3_ny_harbor', 'main'), x.level, []),
  });
  const { p1, p2 } = w, L = w.L = w.level.f, E = w.engine; w.floor = () => FLOOR;
  w.raise = n => { if (!(L.get('flag') && L.get('flag').m.has(n))) w.start('common_scripts/utility', 'flag_init', w.level, [n]); w.start('common_scripts/utility', 'flag_set', w.level, [n]); };
  const his = w.his = new Obj('script_vehicle'); for (const [k, v] of Object.entries({ origin: V(0, 0, -1500), angles: V(0, 0, 0), veh_speed: 0 })) his.f.set(k, v); L.set('player_sdv', his);
  const hands = w.hands = w.ask('maps/_utility', 'spawn_anim_model', w.level, 'player_sdv_rig', V(0, 0, 0)); E.linkto(hands, his); hands.f.set('animname', 'player_sdv_rig'); L.set('sdv_player_arms', hands);
  for (const p of [p1, p2]) p.f.set('angles', V(0, 0, 0)); w.tick(1); w.move2(); E.playerlinktodelta(p1, hands, 'tag_player'); w.tick(0.5);
  w.way = [w.org(his)]; w.paces = []; w.far = 0; w.flashes = 0;
  const off = p => Math.min(...w.way.slice(1).map((b, i) => { const a = w.way[i].v, ab = b.v.map((v, k) => v - a[k]), n = ab.reduce((x, v) => x + v * v, 0), t = n ? Math.max(0, Math.min(1, ab.reduce((x, v, k) => x + v * (p[k] - a[k]), 0) / n)) : 0; return Math.hypot(...p.map((v, k) => v - a[k] - ab[k] * t)); })); // how far beside player one's way
  // player one drives: where to in degrees (he turns 90 of them in a second), units per second, seconds
  const short = v => ((v % 360) + 540) % 360 - 180; w.yaw = 0;
  w.drive = (to, speed, seconds) => { for (let i = 0; i < seconds * 20; i++) { w.yaw = short(w.yaw + Math.max(-4.5, Math.min(4.5, short(to - w.yaw)))); const a = w.yaw * Math.PI / 180, was = w.org(p2); his.f.set('origin', V(...w.org(his).v.map((v, k) => v + [Math.cos(a), Math.sin(a), 0][k] * speed / 20))); his.f.set('angles', V(0, w.yaw, 0)); his.f.set('veh_speed', speed / 17.6); w.way.push(w.org(his)); w.tick(0.05); w.paces.push(d(was, w.org(p2))); if (w.sled() && (sees(p2, p1) || sees(p1, p2))) w.flashes++; if (w.sled()) w.far = Math.max(w.far, off(w.org(p2).v)); } };
  w.ours = () => w.models.filter(m => !m.gone && (m.f.get('animname') === 'cw3_sled' || /blackshadow/.test(m.model) || (m.link === his && m !== hands))); w.sled = () => w.models.find(m => !m.gone && /blackshadow/.test(m.model || '')); w.gap = () => d(w.org(his), w.org(p2)); w.behind = () => w.gap() > 120 && w.gap() < 130 + 0.12 * 300; // 130, and the tenth of a second that his sled is late
  w.has = t => w.log.some(l => l.includes(t)); w.shared = () => p2.link === hands && p2.solid !== 0 && p2.frozen && p2.safe && !p2.armed && !w.ours().length && sees(p2, hands);
  return w;
}

scene('The dive: a sled of his own behind player one', () => {
  const w = dive(), { p1, p2 } = w; check('from the beginning in player one\'s seat', w.shared()); w.drive(0, 100, 1); check('still there while the mission shows the tunnel', w.shared()); w.raise('player_sdv_moving'); w.drive(0, 100, 1); check('and until there is room behind player one', w.shared(), w.gap());
  w.drive(0, 300, 2); const mine = p2.link; check('then he sits on his own, 130 units behind', mine && mine.f.get('animname') === 'cw3_sled' && mine.link === w.sled() && w.behind(), w.gap()); check('he can look around, but not crouch, unarmed, and can\'t be hurt', p2.crouch === 0 && p2.prone === 0 && !p2.frozen && !p2.armed && p2.safe && !w.hurt(p2) && p2.how === 'delta' && p2.arc.slice(0, 4).join() === '110,110,60,45', String(p2.arc));
  const diver = w.ours().find(m => m.link === w.his); check('he sees his sled, his hands and a diver on player one\'s sled', w.ours().length === 3 && w.ours().every(m => sees(p2, m)) && diver && /body_hero_sandman/.test(diver.model) && diver.play.move.name === 'generic/wetsub_fwd' && diver.pace === 1, w.ours().map(m => m.model).join());
  check('not player one himself, who sits there upright, nor his hands', !sees(p2, p1) && !sees(p2, w.hands)); check('player one sees nothing of all this', w.ours().every(m => !sees(p1, m)) && !sees(p1, p2) && sees(p1, w.hands));
  check('player one can drive through him', p2.solid === 0 && p1.solid !== 0); w.engine.show(w.hands); w.tick(0.1); check('also when the mission shows the hands again', !sees(p2, w.hands) && sees(p1, w.hands));
  w.drive(0, 300, 1); w.paces = []; w.drive(0, 300, 2); check('he moves as evenly as player one', w.paces.every(s => about(s, 15, 1.5)), `${Math.min(...w.paces)} to ${Math.max(...w.paces)}`); w.drive(0, 170, 1); w.paces = []; w.drive(0, 170, 2); check('also when he is slow', w.paces.every(s => about(s, 8.5, 1)), `${Math.min(...w.paces)} to ${Math.max(...w.paces)}`); w.turns = []; w.drive(90, 300, 2); w.drive(170, 300, 2); w.drive(-150, 200, 2); w.drive(30, 320, 3); check('through every bend on player one\'s own way', w.far < 3, w.far);
  check('not one step in which they see each other\'s upright body', w.flashes === 0, w.flashes); check('and turns the short way round', Math.max(...w.turns) < 20, Math.max(...w.turns)); w.drive(30, 0, 1); check('player one stops, so does he', about(w.gap(), 130, 22) && w.paces.at(-1) < 0.5, w.gap()); check('the diver in front of him keeps his legs straight and only kicks slower: with bent knees he looks upside down from behind', diver.play.move.name === 'generic/wetsub_fwd' && diver.pace > 0 && diver.pace < 0.5, `${diver.play.move.name} ${diver.pace}`);
  for (let i = 0; i < 60; i++) w.drive(i % 2 ? 90 : -90, 12, 0.5); check('31 seconds of waiting for the submarine: player one drifts, he does not creep up', w.gap() > 105, w.gap()); w.drive(210, 200, 3); check('player one turns back and passes him', !!w.sled() && w.gap() < 480 && w.gap() > 100, w.gap());
  w.notify(w.level, 'entering_mine_plant', []); w.tick(0.1); check('at the mine he is back in player one\'s seat', w.shared() && p2.crouch === 1 && p2.prone === 1); w.drive(0, 200, 3); check('and stays there', w.shared()); w.raise('submine_planted'); w.engine.unlink(p1); p1.f.set('origin', V(500, 0, FLOOR)); w.raise('sub_breach_finished'); w.tick(1);
  check('on the submarine he is free beside player one', !p2.link && !p2.frozen && p2.armed && !p2.safe && p2.solid === 33554432 && close(w) && sees(p1, p2) && sees(p2, p1)); clean(w);
});

// The exe turns his view with the sled he is tied to, sideways and up and down, and tilts the picture with it. Where he looks at first, and a
// lean of his own, only a script can say: a lean stays for the whole drive.
scene('The dive: where he looks', () => {
  const w = dive(), { p2 } = w, E = w.engine, set = w.his.f.set.bind(w.his.f), looks = [], ties = [], turn = E.setplayerangles, tie = E.playerlinktodelta; let lean = 0, nose = 0;
  w.his.f.set = (k, v) => set(k, k === 'angles' ? V(nose, v.v[1], lean) : v);
  E.setplayerangles = (p, a) => { if (p === p2) looks.push({ at: a.v, free: !p.link }); return turn(p, a); }; E.playerlinktodelta = (p, ...more) => { if (p === p2) ties.push(more); return tie(p, ...more); };
  w.raise('player_sdv_moving'); nose = 12; lean = 25; w.drive(40, 300, 2); const sled = w.sled(), first = looks[0]; check('(on his sled, which leans as player one\'s did)', !!sled && about(sled.f.get('angles').v[2], 25, 0.1), sled && text(sled.f.get('angles')));
  check('he begins straight along his sled, also up and down', looks.length === 1 && first.free && first.at[0] === 12 && about(first.at[1], 40, 5), JSON.stringify(looks)); check('without a lean of his own', first && first.at[2] === 0, JSON.stringify(looks));
  const [to, joint, share, right, left, up, down, exact] = ties.at(-1); check('tied so that he is turned with the sled fully and can look 110 degrees to each side', ties.length === 1 && to.link === sled && joint === 'tag_player' && share === 1 && right === 110 && left === 110 && up === 60 && down === 45 && exact === 1, ties.length);
  lean = -30; w.drive(170, 300, 3); w.drive(-60, 200, 3); check('on the way no script turns his head', looks.length === 1 && ties.length === 1, `${looks.length}, ${ties.length}`); clean(w);
});

scene('The dive: what else can happen', () => {
  const w = dive(); w.raise('player_sdv_moving'); w.drive(0, 300, 2); check('(on his sled)', !!w.sled()); for (let i = 0; i < 400; i++) w.drive(i * 40, 160, 0.5); check('player one goes round in circles for minutes', w.gap() < 200 && w.org(w.p2).v.every(Number.isFinite), w.gap()); w.drive(0, 300, 2); check('and off again', !!w.sled() && w.behind(), w.gap());
  const made = [], make = w.engine.spawnstruct; w.engine.spawnstruct = () => { const s = make(); made.push(s); return s; }; w.his.f.set('origin', V(20000, 0, -1500)); w.tick(0.1); w.drive(0, 300, 2); w.paces = []; for (let i = 0; i < 300; i++) w.drive(w.yaw + 90, 60, 0.5); const rides = made.filter(s => s.f.has('track')), most = Math.max(...rides.map(s => s.f.get('track').m.size)); // 38 units wide, player two never gets 130 behind
  check('also on the spot, for two and a half minutes: he waits there, the list of points stays short', !!w.sled() && w.gap() < 200 && rides.length > 0 && most <= 302 && w.paces.slice(100).every(s => s < 15), `${w.gap()}, ${most} points, ${Math.max(...w.paces.slice(100))}`); w.paces = []; w.turns = []; w.drive(w.yaw + 180, 300, 3); check('and off again without a leap, his picture does not whirl round', w.behind() && Math.max(...w.paces) < 45 && Math.max(...w.turns) <= 20, `${w.gap()}, ${Math.max(...w.paces)}, ${Math.max(...w.turns)}`);
  w.his.f.set('origin', V(9000, 9000, -2000)); w.tick(0.1); check('the mission sets player one down elsewhere: back into his seat', w.shared()); w.drive(0, 300, 1.5); check('and on a new sled after a while', !!w.sled() && w.ours().length === 3 && w.behind(), w.gap()); w.L.delete('player_sdv'); w.tick(0.1); check('player one\'s sled is gone: his seat', w.shared()); clean(w);
  const x = dive({ from: 'plant_mine_on_sub' }); x.raise('player_sdv_moving'); x.drive(0, 300, 2); check('the start point near the submarine: the same', !!x.sled()); x.engine.kill(x.p1); x.tick(1); check('player one dies: player two stays where he is until it is black', x.facts.includes('missionfailed') && !!x.p2.link); clean(x);
  const y = dive(); y.notify(y.level, 'entering_mine_plant', []); y.raise('player_sdv_moving'); y.drive(0, 300, 2); check('no sled any more once the mine is there', y.shared() && !y.has('on his own sled')); clean(y);
  const z = dive({ from: 'capture_sub' }); z.raise('player_sdv_moving'); z.drive(0, 300, 2); check('a start point after the dive: no sled', !z.sled() && !z.has('sled')); clean(z);
});

// The mission's own scripts color the picture here: the fog list of the level, player one's color under water, the change at the mine.
scene('The dive: the color of the water', () => {
  const SDV = 'maps/ny_harbor_code_sdv', PALE = '0 549', DARK = '377 1100';
  const painted = from => {
    const w = dive({ from }), { p1, p2 } = w, both = f => { f(p1); f(p2); }, fog = (near, half) => Math.round(near) + ' ' + Math.floor(half); w.fog = p => p.fog; w.tint = p => p.tint;
    Object.assign(w.engine, { setexpfog: (_, near, half) => both(p => { p.fog = fog(near, half); }), playersetexpfog(p, near, half) { p.fog = fog(near, half); }, visionsetnaked: (_, v) => both(p => { p.tint = v; }), visionsetnakedforplayer(p, v, time) { p.tint = v; p.slowest = Math.max(p.slowest || 0, time || 0); }, visionsetnakedforplayer_lerp(p, a, b) { p.tint = a + ' to ' + b; } });
    w.L.set('water_z', -360); const audio = new Obj('struct'); audio.f.set('message_handlers', T.list([])); w.L.set('_audio', audio);
    for (const n of ['leaving_tunnel', 'leaving_tunnel_visionchange', 'submine_planted', 'detonate_sub', 'sub_breach_finished']) w.start('common_scripts/utility', 'flag_init', w.level, [n]);
    w.start('maps/createart/ny_harbor_fog', 'main', w.level); w.start(SDV, 'setup_viewdependent_fog_vision', w.level); w.start(SDV, 'submine_waitfor_trigger', w.level); return w;
  };
  const w = painted('default'), { p1, p2 } = w; w.start(SDV, 'wait_for_vd_fogvision', w.level); w.raise('player_sdv_moving'); w.drive(0, 200, 1.5);
  for (const p of [p1, p2]) w.start('maps/_utility', 'vision_set_fog_changes', p, ['ny_harbor_tunnel_ent', 10]); w.drive(0, 200, 1); check('(in the tunnel both have its pale fog, player two is on his sled)', w.fog(p1) === PALE && w.fog(p2) === PALE && !!w.sled(), `${w.fog(p1)}, ${w.fog(p2)}`);
  p1.slowest = p2.slowest = 0; w.raise('leaving_tunnel_visionchange'); w.drive(0, 300, 6); check('it changes slowly, for him as for player one', p1.slowest === 5 && p2.slowest === 5, `${p1.slowest}, ${p2.slowest}`); check('outside both have the color of the open water', w.fog(p1) === DARK && w.fog(p2) === DARK && w.tint(p2) === w.tint(p1), `${w.fog(p1)}, ${w.fog(p2)}, ${w.tint(p2)}`);
  p2.angles = V(-60, 0, 0); w.drive(0, 300, 0.2); check('each by where he looks himself', /top/.test(w.tint(p2)) && w.tint(p1) !== w.tint(p2), `${w.tint(p1)}, ${w.tint(p2)}`);
  w.notify(w.level, 'entering_mine_plant', []); w.tick(1); w.raise('submine_planted'); const same = () => [p1, p2].every(p => w.tint(p) === 'ny_harbor_underwater_sub_explode' && w.fog(p) === '0 491'); check('at the mine the mission\'s next color is there for both', same(), `${w.tint(p1)}, ${w.tint(p2)}`); w.tick(2); check('and stays', same(), `${w.tint(p1)}, ${w.tint(p2)}`); clean(w);
  const x = painted('plant_mine_on_sub'); x.p2.fog = PALE; x.thread(x.fn(SDV, 'viewdependent_fog_vision_update'), x.p1, []); x.tick(0.2); check('the start point near the submarine: at once', x.fog(x.p1) === DARK && x.fog(x.p2) === DARK, x.fog(x.p2)); clean(x);
  const y = painted('capture_sub'); y.thread(y.fn(SDV, 'viewdependent_fog_vision_update'), y.p1, []); y.p2.fog = 'his own'; y.tick(1); check('a start point after the dive: his picture is left alone', y.fog(y.p2) === 'his own'); clean(y);
});
// The mission's own flashes run here: the welding torch at the beginning, the explosions under the submarine, the way out of the water.
// In co-op a script gets "" for vision_set_current, and the exe does nothing with an empty name (6D480, 62DC0).
scene('The dive: a flash ends', () => {
  const FX = 'maps/ny_harbor_fx', SDV = 'maps/ny_harbor_code_sdv', WHITE = /flash|player_surfacing/;
  const lit = (from, mended, alone) => { // alone: one player, without us, where the setting can be read
    const w = dive({ from }), E = w.engine, read = E.getdvar; w.seen = []; w.asked = 0; E.randomfloat = (_, most) => most / 2;
    E.getdvar = (s, n) => (n === 'vision_set_current' && !alone ? (w.asked++, '') : read(s, n)); E.visionsetnaked = (_, v, time) => { if (v) w.seen.push([w.time, v, time]); }; E.visionsetnakedforplayer = E.visionsetnakedforplayer_lerp = () => {};
    for (const n of ['setblur', 'sethuddynlight', 'earthquake', 'playfxontag', 'setexpfog', 'playersetexpfog', 'playrumbleonentity']) E[n] = () => {};
    const audio = new Obj('struct'); audio.f.set('message_handlers', T.list([])); w.L.set('_audio', audio); const effects = new T.Arr(); for (const n of ['sub_surfacing_explosion1', 'sub_surfacing_explosion2', 'sub_surfacing_explosion3', 'nyharbor_propwash_surfacing_player']) effects.m.set(n, 1); w.L.set('_effect', effects); w.tick(0.1); if (!mended) { audio.f.set('message_handlers', T.list([])); w.notify(w.level, 'player_through_water', []); w.settle(); }
    w.start('maps/createart/ny_harbor_fog', 'main', w.level); w.last = () => w.seen.at(-1)[1]; w.white = () => { let ms = 0; w.seen.forEach(([t, v], i) => { if (WHITE.test(v)) ms += (w.seen[i + 1] || [w.time])[0] - t; }); return ms; }; return w;
  };
  const torch = (mended, alone) => { const w = lit('default', mended, alone); w.start(FX, 'intro_vision_reveal', w.level); w.start(FX, 'torch_contrast', w.level); w.tick(20); return w; };
  const old = torch(false); check('(without our part the torch leaves both in the flash)', old.asked === 2 && old.last() === 'generic_flash' && old.white() > 12000, `${old.last()}, ${old.white()} ms`);
  const w = torch(true), flashes = w.seen.filter(e => e[1] === 'generic_flash'), back = w.seen.filter(e => e[2] === 0.4); check('the torch flashes twice, each time for one step', flashes.length === 2 && back.length === 2 && w.white() === 100, `${flashes.length}, ${w.white()} ms`);
  check('then the colours of the tunnel are back, as fast as the mission wants them', back.every(e => e[1] === 'ny_harbor_intro') && w.last() === 'ny_harbor_intro', w.last()); const one = torch(false, true); check('exactly as when playing alone, to the step', JSON.stringify(one.seen) === JSON.stringify(w.seen), JSON.stringify(one.seen)); clean(w);

  const deep = (mended, alone) => {
    const w = lit('plant_mine_on_sub', mended, alone), L = w.L; for (const n of ['submine_planted', 'detonate_sub', 'submine_detonated']) w.start('common_scripts/utility', 'flag_init', w.level, [n]);
    for (const n of ['mine_sub_model', 'russian_cine_sub']) L.set(n, w.engine.spawn(null, 'script_model', V(0, 0, 0))); w.ents.harbor_underwater_geo = w.engine.spawn(null, 'script_model', V(0, 0, 0)); w.start(FX, 'cine_sub_surfacing_explosions', w.level); w.start(FX, 'player_surfacing_vfx', w.level);
    L.set('water_z', -360); w.start(SDV, 'setup_viewdependent_fog_vision', w.level); w.start(SDV, 'submine_waitfor_trigger', w.level); w.thread(w.fn(SDV, 'viewdependent_fog_vision_update'), w.p1, []); w.tick(1); w.raise('submine_planted'); w.tick(5); w.raise('detonate_sub'); w.tick(0.5); w.first = w.last(); w.tick(5); w.third = w.last(); w.tick(2.5); return w;
  };
  const was = deep(false); check('(without our part the first explosion does as well)', was.first === 'ny_harbor_undrwtr_explo_flash_light' && was.white() > 7000, `${was.first}, ${was.white()} ms`);
  const x = deep(true), DEEP = 'ny_harbor_underwater_sub_explode', light = x.seen.filter(e => /flash_light/.test(e[1])).length; check('three explosions, the water is back after each', light === 3 && x.first === DEEP && x.third === DEEP && x.white() < 1700, `${light}, ${x.first}, ${x.third}, ${x.white()} ms`); check('and after the way up', x.seen.some(e => /player_surfacing/.test(e[1])) && x.last() === DEEP, x.last());
  const two = deep(false, true); check('the same colours in the same order as alone, at most a step later', two.seen.map(e => e[1]).join() === x.seen.map(e => e[1]).join() && two.seen.every((e, i) => x.seen[i][0] - e[0] >= 0 && x.seen[i][0] - e[0] <= 50), JSON.stringify([two.seen, x.seen]));
  const n = x.seen.length; x.raise('player_through_water'); x.p1.f.set('viewdependent_vision_enabled', 0); x.tick(0.2); x.p1.f.set('viewdependent_vision_enabled', 1); x.tick(1); check('out of the water this part has ended', x.seen.length === n); clean(x);
});
T.done();
