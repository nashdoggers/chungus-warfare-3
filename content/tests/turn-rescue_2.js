'use strict';
// Down the Rabbit Hole (rescue_2): the rope into the mine. Player one's way down is the mission's own function, read from the test copy
// and played here, with the game's own animation and checkpoint scripts. Player two's is maps/_cw3_rescue_2 with maps/_cw3_turn.
const T = require('../standin.js'), { Obj, V, list, text, d, check, scene, clean, stage, sees } = T;
T.zones.push('rescue_2.ff');

const FLAGS = 'elevator_one_done_moving elevator_one_ambush cave_runner_close_door start_bay_combat hard_targets_dead player_mount_rappel player_starts_rappel start_bottom_defend cavern_run_to_heli kill_rescue_heli rescue_backup_heli_dead begin_player_shellshock start_delta_retreat cavern_player_gets_on_heli cavern_restart_snow lots_of_time start_chase bottom_breach_started cavern_drop_down cavern_door_open cavern_defend_wave_1 spawn_in_last_subs';
const MARK = [5203.5, 686, -9258], TOP = -9262, GROUND = -12847, CODE = 'maps/rescue_2_cavern_code';
// Where the feet are, measured in the animations of rescue_2.ff together with the mark of the level: [part, x, y, z]
const HOOK = [[0, 5244, 655, -9274], [0.1, 5257, 647, -9254], [0.3, 5256, 668, -9258], [0.5, 5256, 633, -9244], [0.6, 5215, 628, -9242], [0.7, 5243, 656, -9234], [0.8, 5191, 669, -9251], [0.9, 5179, 657, -9270], [1, 5178, 661, -9271]];
const DOWN = [[0, 5178, 661, -9271], [0.1, 5158, 661, -9285], [0.2, 5170, 659, -9440], [0.3, 5173, 669, -9772], [0.4, 5161, 661, -10222], [0.5, 5170, 663, -10748], [0.6, 5167, 669, -11313], [0.7, 5164, 659, -11884], [0.8, 5166, 660, -12430], [0.85, 5165, 661, -12683], [0.865, 5165, 661, -12759], [0.884, 5164, 661, -12847], [1, 5179, 660, -12848]];
const SQUAD = [[0, 0, 0, 0], [0.1, -40, -3, -54], [0.2, 34, -8, -329], [0.3, -16, 8, -754], [0.4, -4, -6, -1232], [0.5, 44, 1, -1784], [0.6, 12, 22, -2379], [0.7, 10, 2, -3005], [0.8, 27, 4, -3566], [0.82, 27, 4, -3588], [1, 35, 4, -3589]];
// A way with corners in place of the straight one of the stand-in, which asks for "from + ( to - from ) * part"
const bend = (move, keys, from) => {
  const at = t => { let i = 0; while (i < keys.length - 2 && keys[i + 1][0] <= t) i++; const [a, b] = [keys[i], keys[i + 1]], r = (t - a[0]) / (b[0] - a[0]); return [1, 2, 3].map(k => a[k] + (b[k] - a[k]) * r - from[k - 1]); };
  move.from = Object.assign(at(0), { map: part => at(part(0, 3)) }); move.to = [0, 0, 0, 1];
};
const put = (p, ...xyz) => p.f.set('origin', V(...xyz)), at = (w, p) => w.org(p).v;

// start: the start point. checkpoints: the game may make one. ours 0: without the file of this mission, to compare.
function level(start = 'cavern_top_rappel', { checkpoints = 0, arms = 1, ours = 1 } = {}) {
  const w = T.playedGame({
    script: 'rescue_2', template: null, start,
    prepare: x => {
      if (checkpoints) x.dvars.set('cw3_checkpoints', '1');
      stage(x); x.zones = []; x.saves = []; x.trigger = new Obj('trigger'); x.trigger.f.set('target', 'at_the_rope'); const E = x.engine, L = x.level.f;
      x.floor = p => (p.v[0] > 5200 && p.v[2] > -9500 ? TOP : GROUND);
      Object.assign(E, {
        getent: (_, v, k) => [...x.spawned, ...x.zones].find(o => !o.gone && o.f.get(k) === v), getnode: () => undefined, getvehiclenode: () => undefined, issentient: () => 0, iswaitingonsound: () => 0, getaiarray: () => list([]), isai: () => 0, allowjump() { },
        disableoffhandweapons(p) { p.nogrenades = 1; }, enableoffhandweapons(p) { p.nogrenades = 0; },
        istouching: () => 0, visionsetnaked() { }, setsaveddvar() { }, objective_onentity() { }, objective_position() { }, objective_setpointertextoverride() { }, earthquake() { }, randomfloatrange: (_, a, b) => (a + b) / 2,
        savegamenocommit: () => { x.saves.push({ time: x.time, on: [x.p1, x.p2].map(p => !!p.link), made: 0 }); return x.saves.length; }, commitsave(_, n) { x.saves[n - 1].made = x.time; }, commitwouldbevalid: () => 1, issaverecentlyloaded: () => 0, issavesuccessful: () => 1, getdescription: () => '',
        ismeleeing: () => 0, isfiring: () => 0, getfractionmaxammo: () => 1, getaispeciesarray: () => list([]), reconevent() { },
      });
      const thing = (name, kind = 'script_model') => { const o = new Obj(kind); o.f.set('targetname', name); o.f.set('origin', V(5207, 618, -9259)); o.mask = 0; x.zones.push(o); return o; };
      x.bar = thing('player_rappel_bar'); x.rail = thing('player_rappel_bar_normal'); thing('at_the_rope', 'script_origin'); L.set('player_rope_trigger', x.trigger);
      const mark = x.mark = new Obj('struct'), marks = new T.Arr(), named = new T.Arr(); for (const [k, v] of [['origin', V(...MARK)], ['angles', V(0, 270, 0)], ['script_delay', 0.6], ['targetname', 'player_rappel_node']]) mark.f.set(k, v); named.m.set('player_rappel_node', list([mark])); marks.m.set('targetname', named); L.set('struct_class_names', marks);
      for (const n of ['scr_face', 'scr_sound', 'scr_animsound', 'scr_notetrack', '_extra_autosave_checks']) L.set(n, new T.Arr()); L.set('getnodefunction', { builtin: 'getnode' }); x.anim.f.set('notetracks', new T.Arr()); L.set('dopickyautosavechecks', 1); L.set('price', new Obj('ai')); const audio = new Obj('struct'), zones = new Obj('struct'); zones.f.set('current_zone', 'rescue_2_cavern'); audio.f.set('zone_mgr', zones); L.set('_audio', audio); L.set('autosave_threat_check_enabled', 0);
      const S = { hook: 5.367, down: 8.933 };
      bend(x.act('player_rig', 'rappel_1', { seconds: S.hook, marks: [[0.13, 'ps_berlin_rappel_hookin']] }, arms && 'viewhands_player_yuri_europe'), HOOK, MARK); bend(x.act('player_rig', 'rappel_2', { seconds: S.down }), DOWN, MARK);
      for (const [who, model] of [['player_legs', 'viewlegs_generic'], ['carabiner', 'weapon_carabiner_thin_rope'], ['rope', 'weapon_rappel_rope_long']]) { x.act(who, 'rappel_1', { seconds: S.hook }, model); x.act(who, 'rappel_2', { seconds: S.down }); }
      bend(x.act('generic', 'rappel', { seconds: 9.167 }), SQUAD, [0, 0, 0]);
    },
    mission: x => { for (const n of FLAGS.split(' ')) x.start('common_scripts/utility', 'flag_init', x.level, [n]); x.level.f.set('player_killed_ai_count', 0); if (ours) x.thread(x.fn('maps/_cw3_rescue_2', 'main'), x.level, []); },
  });
  const E = w.engine, L = w.level.f, { p1, p2 } = w;
  for (const p of [p1, p2]) p.f.set('ignoreme', 0);
  w.raise = n => w.start('common_scripts/utility', 'flag_set', w.level, [n]); w.raise('lots_of_time');
  w.start('common_scripts/utility', 'flag_init', w.level, ['game_saving']); w.start('common_scripts/utility', 'flag_init', w.level, ['_radiation_poisoning']);
  if (checkpoints) { w.raise('can_save'); for (const p of [p1, p2]) w.start('maps/_utility', 'ent_flag_init', p, ['player_has_red_flashing_overlay']); }
  // time goes by; a player who is let go above the ground falls to it
  w.go = (seconds, each) => { for (let n = Math.round(seconds * 20); n > 0; n--) { w.tick(0.05); if (w.began && !p1.link && at(w, p1)[2] > w.floor(w.org(p1)) && at(w, p1)[0] < 5200) { w.let_go_at ??= at(w, p1)[2]; put(p1, 5165, 661, GROUND); } if (each) each(); } };
  w.until = (what, most) => { let s = 0; while (s < most && !what()) { w.go(0.05); s += 0.05; } return s; };
  // the mission's own functions: from the use key on the rope to player one on the ground
  w.ready = () => { w.start(CODE, 'cavern_player_rappel', w.level); w.go(0.1); };
  w.takes = who => { w.began = w.time; w.notify(w.trigger, 'trigger', [who]); w.settle(); w.rig = p1.link; };
  w.since = () => (w.time - w.began) / 1000;
  w.ours = () => w.models.filter(m => !m.gone && m.f.get('animname') === 'cw3_turn'); w.soldier = () => w.ours().find(m => /^body_/.test(m.model));
  w.own = () => !!p2.link && p2.link.f.get('animname') === 'cw3_turn'; w.plays = () => p2.link && p2.link.play && p2.link.play.move.name;
  w.has = t => w.log.some(l => l.includes(t));
  w.arm(); w.go(1); w.move2(); if (/rappel$/.test(start)) { put(p1, 5240, 600, TOP); w.go(0.5); put(p2, 5290, 560, TOP); } w.go(0.5);
  return w;
}
const free = (w, what = 'afterwards he is free, armed as before, visible, and can be hurt') => {
  const p = w.p2, wrong = Object.entries({ tied: p.link, frozen: p.frozen, unarmed: !p.armed, 'without grenades': p.nogrenades, safe: p.safe, 'gun hidden': p.gunhidden, 'wrong gun': !/m4/.test(p.held), 'not seen': !sees(w.p1, p) || !p.visible, 'no crouching': p.crouch === 0 || p.prone === 0, 'own way': p.f.has('cw3_own_way') || p.f.has('cw3_turn') || p.f.has('cw3_held') }).filter(([, v]) => v).map(([k]) => k);
  check(what, !wrong.length, wrong.join(', ')); check('nothing is left over, checkpoints are allowed again', !w.ours().length && !w.level.f.has('cw3_turn') && !w.level.f.has('cansave'));
};
const near = w => d(w.org(w.p1), w.org(w.p2)) < 130, high = (w, p) => at(w, p)[2];

scene('The rope: player one, then player two', () => {
  const w = level(), { p1, p2 } = w, gun = p2.held; let gap = 999, tied = 0, armed, spots = 0;
  check('(both stand at the rope, free)', !p2.link && p2.armed && !p2.safe && near(w)); w.ready(); w.takes(p1); w.go(0.3);
  check('player one takes the rope as the mission has it', p1.link && p1.link.f.get('animname') === 'player_rig' && !p1.armed);
  w.go(1); check('player two is not pulled along: he stands there with his gun, safe', !p2.link && !p2.frozen && p2.armed && p2.safe && at(w, p2)[0] === 5290);
  check('he sees player one himself, not his floating hands, legs and hook', sees(p2, p1) && !sees(p2, w.rig) && w.models.filter(m => !m.gone && ['player_legs', 'carabiner'].includes(m.f.get('animname'))).every(m => !sees(p2, m) && sees(p1, m)));
  check('but the rope', w.models.some(m => m.f.get('animname') === 'rope' && sees(p2, m) && sees(p1, m)));
  w.until(() => w.own(), 10); check('four seconds after player one he hooks himself in', Math.abs(w.since() - 4.1) < 0.2 && w.plays() === 'player_rig/rappel_1', `${w.since()} ${w.plays()}`);
  const arms = p2.link; w.go(0.4); check('with hands that he alone sees, his gun is away', sees(p2, arms) && !sees(p1, arms) && arms !== w.rig && arms.model === 'viewhands_player_yuri_europe' && !p2.armed && p2.gunhidden && p2.safe);
  check('his own legs and hook, and a rope for both', ['viewlegs_generic', 'weapon_carabiner_thin_rope'].every(n => w.ours().some(m => m.model === n && sees(p2, m) && !sees(p1, m))) && w.ours().some(m => m.model === 'weapon_rappel_rope_long' && sees(p2, m) && sees(p1, m)), w.ours().map(m => m.model).join());
  check('player one sees him stand at the rail', sees(p1, p2) && !w.soldier());
  let grenades = 0; const watch = () => { if (!p2.nogrenades) grenades++; if (armed === undefined && w.flag('player_starts_rappel')) armed = p2.armed; if (p1.link && p2.link) gap = Math.min(gap, d(w.org(p1), w.org(p2))); if (p2.link === p1.link) tied = 1; if (at(w, p1).join() === at(w, p2).join()) spots = 1; };
  while (w.plays() !== 'player_rig/rappel_2' && w.since() < 20) { w.go(0.05); watch(); }
  check('his gun was away before the president comes out below', armed === 0, String(armed)); check('and since the use key he can\'t throw a grenade: it would go off beside him', !grenades, grenades); check('the way down begins 9.8 seconds after player one took the rope', Math.abs(w.since() - 9.8) < 0.2, w.since());
  check('now he can look around as far as player one', p2.how === 'delta' && p2.arc.join() === '20,20,40,40' && !p2.frozen, String(p2.arc)); w.go(0.1);
  const s = w.soldier(); check('player one sees a soldier with his body on the rope instead of him', s && s.model === 'body_delta_elite_snow_assault_aa+head_delta_elite_d' && s.play.move.name === 'generic/rappel' && sees(p1, s) && !sees(p1, p2) && !sees(p2, s), s && s.model);
  let off = 0; while (p1.link && w.since() < 30) { w.go(0.05); watch(); if (p2.link && s.play.t < 0.8) off = Math.max(off, Math.abs(s.f.get('origin').v[2] + (s.play.move.from.map((x, i) => x + (s.play.move.to[i] - x) * s.play.t)[2]) - high(w, p2)) || 0); }
  check('the mission lets player one go after 13.7 seconds, 90 units above the ground', Math.abs(w.since() - 13.8) < 0.25 && w.let_go_at - GROUND > 60 && w.let_go_at - GROUND < 110, `${w.since()} ${w.let_go_at - GROUND}`);
  check('the two never hang in one place', gap > 40 && !tied && !spots, gap.toFixed(0)); check('player two is still on his way', w.own() && high(w, p2) > GROUND + 900, high(w, p2));
  put(p1, 5700, 700, GROUND); w.until(() => !p2.link, 10);
  check('he arrives about four seconds after player one', Math.abs(w.since() - 17.9) < 0.3, w.since()); check('on the ground, where the rope ends', high(w, p2) === GROUND && Math.abs(at(w, p2)[0] - 5165) < 5 && Math.abs(at(w, p2)[1] - 661) < 5, text(w.org(p2)));
  check('he did it himself', w.has('did it himself') && !w.has('cut short')); free(w); check('with the same gun', p2.held === gun);
  const spot = w.org(p2); w.go(3); check('nobody moves him afterwards', d(spot, w.org(p2)) < 1, text(w.org(p2)));
  w.go(9); const left = w.models.filter(m => !m.gone && m.model !== 'tag_origin'); check('the mission has taken away its own things', !left.length, left.map(m => m.model).join()); clean(w);
  // the next scene of the mission is a ride: he sits where player one sits, with his gun
  put(p1, 8600, 753, GROUND); put(p2, 8650, 753, GROUND); const floor = w.engine.spawn(0, 'script_model', V(8622, 753, GROUND)); floor.f.set('animname', 'player_rig'); w.engine.playerlinktoblend(p1, floor); w.go(1); check('through the floor later: a ride as before', p2.link === p1 && p2.armed && !p2.frozen); w.engine.unlink(p1); w.go(1); check('and beside him after it', near(w) && !p2.link); clean(w);
});

scene('Player one goes down as without our script', () => {
  const way = ours => { const w = level('cavern_top_rappel', { ours }), { p1 } = w, steps = []; w.ready(); w.takes(p1);
    w.go(16, () => { const l = p1.link; steps.push([at(w, p1).map(x => x.toFixed(1)).join(' '), l && l.f.get('animname'), l && l.play.move.name, l && l.play.t.toFixed(3), l && p1.how, l && String(p1.arc), l && sees(p1, l), 'gun ' + p1.armed + p1.held, 'frozen ' + p1.frozen, 'safe ' + p1.safe, 'crouch ' + p1.crouch + p1.prone, 'starts ' + w.flag('player_starts_rappel'), w.models.filter(m => !m.gone && /^(player_legs|carabiner|rope)$/.test(m.f.get('animname')) && sees(p1, m)).length].join(', ')); });
    return { w, steps }; };
  const a = way(1), b = way(0), i = a.steps.findIndex((x, n) => x !== b.steps[n]); check('(player two shares his seat without it)', !b.w.own() && !b.w.has('own turn') && a.w.own());
  check('every step of 16 seconds is the same: place, view, hands, gun, what he may do', a.steps.length === 320 && i < 0, i + ': ' + a.steps[i] + '\n      ' + b.steps[i]); check('(and he did go down)', a.steps[0].includes('rappel_1') && a.steps[200].includes('rappel_2') && a.steps[319].startsWith('5165.0 661.0 -12847.0'), a.steps[319]);
});

scene('Player one is shot on the rope', () => {
  for (const [when, where] of [[2, 'at the rail'], [7, 'at the top'], [12, 'far down'], [13.6, 'just before the ground']]) {
    const w = level(), { p1, p2 } = w; w.ready(); w.takes(p1); w.go(when); w.engine.disableinvulnerability(p1); check(`(${where}, ${when} s: he goes down)`, w.hurt(p1) && w.down(p1)); let down = 0, gun = 0; w.until(() => { if (w.down(p1)) down++; if (p1.link && p1.armed) gun++; return !p1.link; }, 20);
    check('nobody can help him there: he gets up at once', !w.down(p1) && down <= 2, down); check('without a gun on the rope: the president runs below', gun <= 2, gun); check('the mission lets him go at the same moment', Math.abs(w.since() - 13.8) < 0.25, w.since());
    w.go(2); check('at the bottom he is armed, with a gun of his own, and can be hurt', p1.armed && /m4/.test(p1.held) && !p1.weapons.has('usp') && !p1.safe && !p1.frozen, p1.held); w.until(() => !p2.link, 10); w.go(0.1); check('player two comes down himself all the same', w.has('did it himself') && high(w, p2) === GROUND && !w.facts.includes('missionfailed')); free(w); clean(w);
  }
  { const w = level(), { p1 } = w; w.ready(); w.takes(p1); w.go(10); w.engine.kill(p1); w.settle(); w.go(5); check('he is killed on the way: one restart, nothing is left', w.facts.filter(x => x === 'missionfailed').length === 1 && !w.ours().length); clean(w); }
});

scene('The soldier lands where player two lands', () => {
  const w = level(), { p1, p2 } = w; w.ready(); w.takes(p1); w.until(() => w.soldier(), 15); const s = w.soldier(), place = () => w.tag(s).v; let worst = 0;
  while (p2.link && w.since() < 25) { w.go(0.05); if (p2.link && !s.gone) worst = Math.max(worst, Math.abs(place()[2] - high(w, p2))); if (!s.gone) w.last = place(); }
  check('he is as fast as the hands, 350 units at most between them', worst < 350, worst.toFixed(0)); check('and stands there when they touch the ground', d(V(...w.last), V(5165, 661, GROUND)) < 15, w.last.map(x => x.toFixed(0)).join());
  w.go(0.1); check('player two stands there himself then', !p2.link && sees(p1, p2) && s.gone); free(w); clean(w);
});

scene('Player two is somewhere else, or somebody is down', () => {
  { const w = level(), { p1, p2 } = w; w.ready(); put(p2, 5600, -200, TOP); w.takes(p1); w.go(3.9); check('far away: he walks around until it is his turn', !p2.link && at(w, p2)[1] === -200); w.go(0.5); check('then he is at the rope', w.own() && d(w.org(p2), V(5244, 655, -9274)) < 60, text(w.org(p2))); w.go(16); check('and down', w.has('did it himself') && high(w, p2) === GROUND); free(w); clean(w); }
  { const w = level(), { p1, p2 } = w; w.ready(); w.hurt(p2); w.go(1); check('(player two is down)', w.down(p2)); w.takes(p1); w.go(1); check('he gets up', !w.down(p2)); w.go(3.8); check('and goes', w.own() && !p2.armed && p2.safe); w.go(16); check('down', w.has('did it himself')); free(w); clean(w); }
  { const w = level(), { p1, p2 } = w; w.ready(); w.hurt(p1); w.go(1); check('(player one is down, player two presses use at the rope)', w.down(p1)); w.takes(p2); w.go(0.5); check('player one gets up and hangs on the rope', !w.down(p1) && p1.link === w.rig); let gun = 0; w.go(12, () => { if (p1.link && p1.armed) gun++; }); check('his gun stays away on it', gun <= 1, gun); check('player two comes after him', w.own()); w.go(8); check('both are down, armed', w.has('did it himself') && p1.armed && !p1.link); free(w); clean(w); }
  { const w = level(), { p1, p2 } = w; w.ready(); w.hurt(p1); w.go(4); w.takes(p2); w.go(0.1); check('(player one gets up for it, in this moment player two is shot down)', !w.down(p1) && w.hurt(p2) && w.down(p2)); w.go(0.5); let grenades = 0; check('he gets up as well, safe', !w.down(p2) && p2.safe && !w.facts.includes('missionfailed')); w.until(() => { if (!p2.nogrenades) grenades++; return w.own(); }, 6); check('the game gives him his grenades back then: they are taken again', !grenades && w.own(), grenades); w.go(16); check('both are down', w.has('did it himself') && p1.armed); free(w); clean(w); }
  { const w = level(), { p1, p2 } = w; w.ready(); w.takes(p1); w.go(2); put(p2, 5150, 600, -9400); w.go(0.1); check('he falls into the shaft before his turn: back up', high(w, p2) === TOP, text(w.org(p2))); w.go(18); check('and down on the rope', w.has('did it himself')); free(w); clean(w); }
});

scene('What player two can do in the four seconds, or not do', () => {
  { const w = level(), { p1, p2 } = w; w.ready(); w.go(30); check('nobody takes the rope: nothing happens, both are free', !w.ours().length && !w.log.some(l => /own turn/.test(l)) && !p1.link); free(w); clean(w); }
  { const w = level(), { p1, p2 } = w; w.ready(); w.takes(p1); w.go(30); check('both do nothing at all: player two is down, beside player one and not in him', w.has('did it himself') && !p2.link && near(w) && d(w.org(p1), w.org(p2)) > 40 && high(w, p2) === GROUND, text(w.org(p2))); free(w); clean(w); }
  { const w = level(), { p1, p2 } = w; w.ready(); w.takes(p1); w.go(3.9); p2.throws = 1; w.go(0.3); check('he holds a grenade when his turn comes: his gun is away', !p2.armed && !p2.link); w.until(() => w.own(), 5); check('and he hangs on the rope before the president comes out', w.own() && !w.flag('player_starts_rappel'), w.since()); p2.throws = 0; w.go(16); check('and gets down', w.has('did it himself')); free(w); clean(w); }
  { const w = level(), { p1, p2 } = w; w.ready(); w.hurt(p1); w.go(1); const prompt = w.spawned.find(o => o.link === p1); put(p2, 5230, 610, TOP); p2.use = 1; w.notify(prompt, 'trigger', [p2]); w.settle(); w.go(0.5); check('(he helps player one up beside the rope)', w.down(p1) && p2.frozen); w.takes(p2); w.go(1); check('the same key takes the rope: player one is up and hangs on it, player two is free', !w.down(p1) && p1.link === w.rig && !p1.armed && !p2.frozen && p2.armed && !p2.link); p2.use = 0; w.go(18); check('both get down, armed', w.has('did it himself') && p1.armed && !p1.frozen); free(w); clean(w); }
});

scene('Player one does not wait', () => {
  { const w = level(), { p1, p2 } = w; w.ready(); w.takes(p1); w.until(() => !p1.link, 20); put(p1, 6700, 700, GROUND); w.until(() => !p2.link, 10); check('he is 1500 units ahead: player two lands at the rope all the same', w.has('did it himself') && Math.abs(at(w, p2)[0] - 5165) < 5, text(w.org(p2))); free(w); clean(w); }
  { const w = level(), { p1, p2 } = w; w.ready(); w.takes(p1); w.until(() => !p1.link, 20); check('(player two is on the rope)', w.own()); w.engine.disableinvulnerability(p1); w.hurt(p1); w.go(0.3); check('player one is shot down at the bottom: player two is with him and can help', w.down(p1) && near(w) && high(w, p2) === GROUND, text(w.org(p2))); free(w); clean(w); }
  { const w = level(), { p1, p2 } = w; w.ready(); w.takes(p1); w.go(6); w.engine.delete(p2.link); w.go(0.8); check('something takes player two\'s hands away: he shares player one\'s way', p2.link === w.rig && p2.f.get('cw3_ride') === 'scene', p2.f.get('cw3_ride')); w.until(() => !p1.link, 20); w.go(1); check('and stands beside him at the bottom', near(w)); free(w); clean(w); }
});

scene('Checkpoints and the restart', () => {
  const w = level('cavern_top_rappel', { checkpoints: 1 }), { p1, p2 } = w; w.ready(); w.takes(p1); w.until(() => !p1.link, 20); w.go(2); check('the mission asks for a checkpoint when player one lands: not while player two hangs on the rope', w.own() && !w.saves.length, JSON.stringify(w.saves));
  w.until(() => !p2.link, 10); w.go(4); const made = w.saves.filter(s => s.made); check('it is made when both are down', made.length === 1 && !made[0].on.includes(true), JSON.stringify(w.saves)); free(w); clean(w);
  { const w = level('cavern_top_rappel', { checkpoints: 1 }), { p1, p2 } = w; w.ready(); w.start('maps/_utility', 'autosave_by_name', w.level, ['earlier']); w.go(1); check('(another checkpoint is on its way when player one takes the rope)', w.saves.length === 1 && !w.saves[0].made); w.takes(p1); w.until(() => w.has('did it himself'), 25); check('it is not made while one of them hangs there', p1.armed && !w.saves.some(s => s.made)); w.go(4); const made = w.saves.filter(s => s.made); check('but after it', made.length === 1 && !made[0].on.includes(true), JSON.stringify(w.saves)); free(w); clean(w); }
  // a restart in the middle
  const r = level(); r.ready(); r.takes(r.p1); r.go(12); check('(both hang on the rope)', r.p1.link && r.own()); const arms = r.p2.link; r.start('maps/_utility', 'missionfailedwrapper', r.level); r.go(1); check('the mission fails: one restart for both', r.facts.filter(x => x === 'missionfailed').length === 1); check('he stays where he hangs, safe', r.p2.link === arms && r.p2.safe); r.go(3); check('then everything of ours is gone', !r.ours().length); clean(r);
  const early = level(); early.ready(); early.takes(early.p1); early.go(2); early.start('maps/_utility', 'missionfailedwrapper', early.level); early.go(4); check('it fails before his turn: nothing is left either', !early.ours().length && !early.level.f.has('cw3_turn')); clean(early);
  const again = level(); again.ready(); again.takes(again.p1); again.go(19); check('after the restart he goes down as before', again.has('did it himself')); free(again); clean(again);
});

scene('Start points after the rope, and a rope without his hands', () => {
  { const w = level('cavern_top_fight'), { p1, p2 } = w; put(p1, 5240, 600, TOP); w.go(0.5); put(p2, 5290, 560, TOP); w.go(0.5); w.ready(); w.takes(p1); w.go(19); check('from the start point before it he goes down as well', w.has('did it himself') && high(w, p2) === GROUND); free(w); clean(w); }
  for (const s of ['cavern_bottom_fight', 'cavern_bottom_breach', 'cavern_bottom_pres_defend', 'cavern_bottom_pres_heli']) { const w = level(s), { p1, p2 } = w; put(p1, 5268, 846, GROUND); w.go(5); check(s + ': no rope, he is free beside player one', !p2.link && !w.has('own turn') && !w.ours().length && near(w), text(w.org(p2))); free(w); clean(w); }
  for (const hurt of [0, 1]) {
  const w = level('cavern_top_rappel', { arms: 0 }), { p1, p2 } = w; w.level.f.get('scr_model').m.set('player_rig', undefined); w.level.f.get('scr_model').m.delete('player_rig');
  if (hurt) { w.hurt(p2); w.go(1); check('(player two is down)', w.down(p2)); }
  w.raise('player_mount_rappel'); w.go(0.3); check('without the hands nothing is taken from either of them', !p1.link && p1.armed && !p2.nogrenades && p2.armed && !w.down(p2)); const rig = w.engine.spawn(0, 'script_model', V(5244, 655, -9274)); rig.f.set('animname', 'player_rig'); w.engine.playerlinktoblend(p1, rig); w.go(1); check('the hands are missing: he shares player one\'s way as before', p2.link === rig && p2.frozen && w.has('no own turn'), w.log.at(-1)); w.raise('player_starts_rappel'); w.go(1); w.engine.delete(rig); put(p1, 5165, 661, GROUND); w.go(1); check('and is beside him then', near(w)); free(w); clean(w);
  }
});
T.done();
