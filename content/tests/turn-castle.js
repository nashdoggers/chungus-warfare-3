'use strict';
// Stronghold: player two climbs between the walls and jumps to the bridge by himself. Player one's side is played by the mission's own
// scripts (maps/castle_into_wet_wall, castle_kitchen_battle, castle_courtyard_battle), the arms move along straight lines between the
// places where the real animations begin and end, with the real lengths and marks.
const T = require('../standin.js'), { V, Obj, list, text, d, trees, parse, playedGame, check, scene, clean, stage, sees } = T;
T.zones.push('castle.ff');
trees.set('maps/_audio', parse('aud_send_msg( a, b, c )\n{\n}\n'));
trees.set('maps/_wires', parse(`kitchen()
{
    common_scripts\\utility::flag_wait( "stop_peeping" );
    spot = maps\\castle_code::get_new_anim_node( "spiderclimb" );
    spot maps\\castle_kitchen_battle::player_fall();
}
`)); // what is left of the kitchen: the fall

const FLAGS = `player_landed inside_security_office entered_security_office_cage exited_prison player_entering_truck truck_goes_off_road wall_climb_start waiting_for_input
  price_climb_wait_end peephole_start player_slips stop_peeping kitchen_start jumped_to_bridge bridge_detonated re_start_water_splash_fx`.split(/\s+/);
const CLIMB = [654, 3023, 112], BRIDGE = [354, 1795, 108], from = (node, ...p) => p.map((x, i) => x - node[i]);
const org = p => p.f.get('origin'), z = p => org(p).v[2], at = (p, ...xyz) => p.f.set('origin', V(...xyz));
// The mission's zones as they are in the map: turned by 45 degrees, middle, half the height, half the width across and along the way of
// the jump. Whoever touches one with his body (30 x 30 x 70) sets its flag, tied or not.
const ZONES = { wall_climb_start: [[586, 3085, 156], 52, 44.5, 24], peephole_start: [[613, 3147, 536], 56, 36.5, 64], kitchen_start: [[609, 3143, -183.5], 48.5, 64, 81], jumped_to_bridge: [[10, 2198, 368], 16, 51.6, 79.9] };
const touches = (p, zone) => { const [m, h, a, b] = ZONES[zone], [x, y, u] = org(p).v.map((v, i) => v - m[i]), r = Math.SQRT1_2; return u + 70 > -h && u < h && Math.abs(y - x) * r < a + 30 * r && Math.abs(x + y) * r < b + 30 * r; };
// What the mission sets for a start point, in its order.
const DONE = [['ruins', 'player_landed'], ['prison_battle_flare_room', 'entered_security_office_cage'], ['bridge_crossing', 'exited_prison'], ['kitchen_battle', 'peephole_start stop_peeping'], ['interior', 'kitchen_start'], ['bridge_explode', ''], ['courtyard_battle', 'bridge_detonated']];
const ORDER = ['intro', 'ruins', 'prison_battle_flare_room', 'bridge_crossing', 'into_wet_wall', 'kitchen_battle', 'interior', 'bridge_explode', 'courtyard_battle'];
const name = p => (p.link && p.link.play ? p.link.play.move.name.split('/')[1] : '');

function begin(start, more = {}) {
  const w = playedGame({ script: 'castle', template: 'castle', start, prepare: x => { stage(x); moved(x); }, mission: x => {
    const E = x.engine, L = x.level.f, nop = () => undefined;
    for (const f of FLAGS) x.start('common_scripts/utility', 'flag_init', x.level, [f]);
    for (const [from, flags] of DONE) if (ORDER.indexOf(start) >= ORDER.indexOf(from)) for (const f of flags.split(' ')) if (f) x.start('common_scripts/utility', 'flag_set', x.level, [f]);
    Object.assign(E, { nightvisiongogglesforceoff(s) { s.f.delete('nightvision_enabled'); s.goggles = 0; }, forceviewmodelanimation: nop, setactionslot: nop, playrumbleonentity: nop, earthquake: nop, playfx: nop,
      getaiarray: () => list([]), getaispeciesarray: () => list([]), getvelocity: () => V(0, 0, 0), length: (_, a) => Math.hypot(...a.v), isai: () => 0, bullettrace: (_, a, b) => { const r = list([]), s = x.floor(a); r.m.set('position', b.v[2] < s ? V(b.v[0], b.v[1], s) : b); return r; } });
    const spot = (n, p) => { const s = new Obj('struct'); s.f.set('origin', V(...p)); s.f.set('angles', V(0, 0, 0)); s.f.set('targetname', n); return [n, list([s])]; };
    const names = list([]), kinds = list([]); for (const [n, l] of [spot('spiderclimb', CLIMB), spot('castle_bridge', BRIDGE)]) names.m.set(n, l); kinds.m.set('targetname', names); L.set('struct_class_names', kinds);
    for (const n of ['spiderclimb', 'castle_bridge']) x.start('maps/castle_code', 'register_anim_node', x.level, [n]);
    x.anim.f.set('notetracks', list([])); L.set('_effect', list([])); L.get('_effect').m.set('wall_fall_dust', 1); L.set('exploderfunction', { builtin: 'nothing' }); E.nothing = nop;
    const C = (n, s, a, b, marks, repeats) => x.act('player_rig', n, { seconds: s, from: from(CLIMB, ...a), to: from(CLIMB, ...b), marks, repeats }, 'viewhands');
    C('wall_climb_start', 4.5, [624, 3047, 105], [563, 3120, 167]);
    C('wall_climb_full', 24.467, [563, 3120, 167], [548, 3120, 404], [[0.0531, 'input_right'], [0.1471, 'input_both'], [0.3106, 'input_right'], [0.4005, 'input_left'], [0.4782, 'input_right'], [0.5817, 'input_left'], [0.6253, 'input_both'], [0.891, 'input_right'], [0.9986, 'input_left']]);
    C('wall_climb_peek_start', 4.433, [548, 3120, 404], [549, 3110, 443]); C('wall_climb_peek_idle', 3.333, [549, 3110, 443], [549, 3110, 443], [], 1); C('wall_climb_peek_fall', 5.667, [549, 3110, 443], [613, 3142, -229], [[0.6824, 'wallbreak']]);
    x.act('player_rig', 'bridge_jump', { seconds: 2, from: from(BRIDGE, -20, 2237, 186), to: from(BRIDGE, 27, 2184, 183), marks: [[0.75, 'gun_up']] });
    if (more.before) more.before(x);
    if (!more.alone) x.start('maps/_cw3_castle', 'main', x.level);
  } });
  w.raise = f => w.start('common_scripts/utility', 'flag_set', w.level, [f]); w.has = t => w.log.some(l => l.includes(t));
  w.ours = () => w.models.filter(m => !m.gone && m.f.get('animname') === 'cw3_turn');
  return w;
}
// What the stand-in lacks: arms that are moved while their animation stands still (their tags go along in the same step), and moveto.
function moved(w) {
  const E = w.engine, knob = E.setanimknob, step = w.move;
  E.setanimknob = (s, m, ...a) => {
    knob(s, m, ...a); const mine = s.play, set = s.f.set;
    s.f.set = function (k, v) { set.call(this, k, v); if (k === 'origin' && s.play === mine) mine.at = V(...v.v.map((x, i) => x - m.from[i])); return this; };
  };
  E.moveto = (s, to, seconds) => { s.goes = { from: org(s), to, begun: w.time, ms: seconds * 1000 }; };
  w.move = () => {
    for (const s of w.models) if (s.goes) { const t = Math.min(1, (w.time - s.goes.begun) / s.goes.ms); s.f.set('origin', V(...s.goes.from.v.map((x, i) => x + (s.goes.to.v[i] - x) * t))); if (t === 1) s.goes = null; }
    step();
  };
}
const free = w => {
  const p = w.p2, wrong = Object.entries({ tied: p.link, frozen: p.frozen, unarmed: !p.armed, safe: p.safe, 'gun hidden': p.gunhidden, 'wrong gun': !/m4/.test(p.held), 'not seen': !sees(w.p1, p) || !p.visible, 'no crouching': p.crouch === 0 || p.prone === 0, 'own way': p.f.has('cw3_own_way') || p.f.has('cw3_turn') || p.f.has('cw3_held') }).filter(([, v]) => v).map(([k]) => k);
  check('he is free, armed as before, visible, and can be hurt', !wrong.length, wrong.join(', '));
  check('nothing is left over', !w.ours().length && !w.level.f.has('cw3_turn'), w.ours().map(m => m.model).join());
};
// What player one goes through, step by step: where he is, what plays, gun, keys, flags.
const course = (w, seconds, each) => { const r = []; w.go(seconds, () => { if (each) each(w, r.length); const p = w.p1; r.push([name(p), ...org(p).v.map(Math.round), +!!p.link, p.armed, +!!p.frozen, p.crouch, p.gunhidden || 0, ...FLAGS.map(f => w.flag(f))].join()); return false; }); return r; };
const same = (a, b) => { const i = a.findIndex((x, n) => x !== b[n]); return i < 0 && a.length === b.length ? '' : `step ${i}: ${a[i]} / ${b[i]}`; };
const near = (w, most = 130) => d(org(w.p1), org(w.p2)) < most;

// ---- the climb --------------------------------------------------------------------------------------
// What the mission does around it: its zones, the men in the room (a shot 60.3 seconds after they begin) and gravity.
function climb({ one = 1, two = 1, start = 'into_wet_wall', before, second = [560, 2950, 104], room = 60.3, alone, fight = 0 } = {}) {
  const w = begin(start, { alone }), { p1, p2 } = w; w.floor = p => (p.v[2] < 50 ? -232 : 104); w.first = {}; w.least = 1e9; w.passed = 0;
  w.each = () => {
    const up = p => name(p) === 'wall_climb_full';
    for (const p of [p1, p2]) {
      if (touches(p, 'peephole_start') && !w.flag('peephole_start')) { w.first.room = p.n; w.room = w.time; w.raise('peephole_start'); }
      if (touches(p, 'kitchen_start') && !w.flag('kitchen_start')) { w.first.kitchen = p.n; w.raise('kitchen_start'); }
      if (name(p) === 'wall_climb_peek_fall') w.first['fall' + p.n] ??= w.time; if (/peek_idle/.test(name(p))) w.first['hole' + p.n] ??= w.time;
    }
    if (up(p2)) { const gap = up(p1) ? z(p1) - z(p2) : 1e9; if (z(p2) > 175) w.least = Math.min(w.least, gap); if (gap < 0 && gap > -1e8) w.passed++; }
    if (w.room && room && w.time - w.room >= room * 1000 && !w.flag('player_slips')) w.raise('player_slips');
  };
  w.go = (s, until) => { for (let i = 0; i < s * 20 && !(until && until()); i++) w.tick(0.05, w.each); return w; };
  at(p1, 391, 2682, 104); w.tick(1); w.move2(); at(p1, 580, 3030, 104); w.go(0.2); at(p2, ...second); if (before) before(w); w.go(0.2);
  if (fight) { w.raise('wall_climb_start'); w.go(fight, () => p1.link || p2.link); w.early = p2.f.has('cw3_turn') || w.has('his own turn'); } // the wall went up too early: the zone counts, the climb comes after the guards
  w.thread(w.fn('maps/castle_into_wet_wall', 'player_climb_wet_wall'), w.level, []); w.thread(w.fn('maps/_wires', 'kitchen'), w.level, []);
  p1.push = one; p2.push = two; w.raise('wall_climb_start'); w.go(0.3);
  return w;
}
const over = w => !w.p2.f.has('cw3_turn') && !w.p2.link && !w.p1.link, arrive = (w, s = 130) => { w.go(s, () => over(w) && (w.top || w.first.fall2)); w.go(0.3); }, mine = w => w.p2.link && w.p2.link !== w.p1.link && w.ours().includes(w.p2.link);

scene('The climb: both go up, look through the hole and fall into the kitchen', () => {
  const w = climb(), { p1, p2 } = w; p2.f.set('nightvision_enabled', 1); p2.goggles = 1; w.go(4);
  check('player one is in his arms, player two is not pulled along', p1.link && !p2.link && !p2.f.has('cw3_ride'), p2.f.get('cw3_ride')); check('he covers him with his gun and can\'t be hurt', p2.armed && !p2.frozen && p2.safe && !w.hurt(p2));
  check('player one\'s floating arms are for player one alone', sees(p1, p1.link) && !sees(p2, p1.link)); w.go(3); check('6 seconds later he climbs in, with arms of his own', mine(w) && name(p2) === 'wall_climb_start' && sees(p2, p2.link) && !sees(p1, p2.link), name(p2));
  check('no gun, the goggles are off', !p2.armed && p2.gunhidden && p2.goggles === 0); w.go(6); check('then with his own keys, he may look around', name(p2) === 'wall_climb_full' && p2.how === 'delta' && p2.arc.join() === '30,30,25,30' && !p2.frozen, name(p2) + ' ' + p2.arc);
  const at0 = z(p2); p2.push = 0; w.go(1); const slow = z(p2) - at0; p2.push = 1; w.go(3, () => z(p2) > 230); const at1 = z(p2); w.go(1); check('forward makes him faster', z(p2) - at1 > slow * 1.2, [slow, z(p2) - at1].join());
  w.go(30, () => w.first.hole2); check('both look through the same hole', name(p1) === 'wall_climb_peek_idle' && d(org(p1), org(p2)) < 1 && p2.how === 'delta' && p2.arc.join() === '30,45,25,15', text(org(p2)));
  check('never closer than a man\'s height on the way', w.least > 60 && !w.passed, w.least); check('player one was first and began the scene in the room', w.first.room === 1);
  w.go(15); check('he waits as long as the men in the room need', /peek_idle/.test(name(p2)) && mine(w)); w.go(80, () => w.first.fall2); const late = (w.first.fall2 - w.first.fall1) / 1000; check('player one falls, player two at most three and a half seconds after him', late >= 0 && late < 3.5 && w.first.fall1 - w.room >= 60000, late);
  w.go(10, () => over(w)); w.go(0.3); check('player one opened the kitchen', w.first.kitchen === 1); check('both stand in the kitchen', near(w) && Math.abs(z(p2) + 232) < 1 && w.has('did it himself'), text(org(p2)) + ' ' + w.log.at(-1)); free(w); clean(w);
});

scene('The climb: player one takes his time', () => {
  const w = climb({ one: 0 }), { p1, p2 } = w; w.go(45); check('he hangs at the first moment that waits for his key', name(p1) === 'wall_climb_full' && z(p1) < 185, z(p1));
  check('player two waits below him and does not climb past him', mine(w) && name(p2) === 'wall_climb_full' && z(p2) < z(p1) && !w.passed, [z(p1), z(p2)].join()); check('without a line about a key that would not help', !w.turn_line && !(w.level.f.get('cw3_turn').f.get('line') && !w.level.f.get('cw3_turn').f.get('line').gone));
  check('the room waits too', !w.flag('peephole_start')); p1.push = 1; arrive(w); check('then both arrive', w.first.room === 1 && w.first.kitchen === 1 && !w.passed && w.has('did it himself') && near(w), w.log.at(-1)); free(w); clean(w);
  const l = climb({ one: 0 }); l.go(262); check('he hangs there for more than four minutes: player two is taken along', l.p1.link && l.p2.link === l.p1.link && l.p2.f.get('cw3_ride') === 'scene' && !l.ours().length, l.log.at(-1));
  l.p1.push = 1; l.go(130, () => over(l) && z(l.p1) < 0); l.go(1); check('and stands beside him in the kitchen', near(l) && Math.abs(z(l.p2) + 232) < 1 && !l.p2.link, text(org(l.p2))); free(l); clean(l);
});

// The last mark is a step or less before the end. Mostly he slips over it; when he pulls back at the wrong moment he hangs there.
scene('The climb: player one stops at the very top', () => {
  const w = climb(), { p1, p2 } = w; w.go(60, () => name(p1) === 'wall_climb_full' && z(p1) > 395); p1.push = -1; Object.assign(p1.link.play, { t: 0.9976, speed: 0.5 }); w.go(20); check('he hangs at the last moment that waits for his key', name(p1) === 'wall_climb_full' && z(p1) > 402, z(p1));
  check('player two pushes and still stays below him', name(p2) === 'wall_climb_full' && z(p1) - z(p2) > 60, [name(p2), z(p2)].join()); check('the room waits for player one', !w.flag('peephole_start') && !w.first.hole2);
  p1.push = 1; arrive(w); check('then both arrive, player one first', w.first.room === 1 && w.first.kitchen === 1 && w.first.fall2 >= w.first.fall1 && w.has('did it himself') && near(w), w.log.at(-1)); free(w); clean(w);
});

scene('The climb: player two is slow', () => {
  const w = climb({ two: 0 }), { p2 } = w, seen = new Set(); let early = 0;
  for (let i = 0; i < 80 * 20 && !w.first.hole2; i++) { w.go(0.05); const t = w.level.f.get('cw3_turn'), line = t && t.f.get('line'); if (line) { seen.add(line.text); const left = t.f.get('stopped_until') - w.time; if (line.owner !== p2 || !(left >= 0 && left <= 2000)) early++; } }
  check('no key at all: a line tells him to hold forward, after a second, on his screen alone', [...seen].join() === 'CASTLE_HINT_CLIMB' && !early, [...seen].join() + ' ' + early); check('he goes on by himself and is there before the shot', w.first.hole2 && !w.flag('player_slips'), (w.first.hole2 - w.room) / 1000);
  check('the line is gone', !w.level.f.get('cw3_turn').f.has('line')); arrive(w); check('and falls with him', w.has('did it himself') && near(w)); free(w); clean(w);
  const s = climb({ two: -1 }); s.go(120, () => s.first.fall1); check('pulling back all the time: player one has to fall alone', name(s.p2) !== 'wall_climb_peek_idle' && mine(s), name(s.p2)); s.go(60, () => over(s)); s.go(0.3);
  check('he does not stop at the hole and comes after him', s.first.fall2 && !s.first.hole2 && near(s) && s.has('did it himself'), s.first.hole2 + ' ' + s.log.at(-1)); check('player one opened the kitchen', s.first.kitchen === 1); free(s); clean(s);
});

scene('The climb: player two is somewhere else', () => {
  const far = climb({ second: [-2000, 1500, 104] }); far.go(5); check('far away: left alone at first', !far.p2.link && org(far.p2).v[0] === -2000); far.go(2); check('then he is at the wall', mine(far)); arrive(far); check('and arrives', near(far) && far.has('did it himself')); free(far); clean(far);
  const down = climb({ before: w => { w.go(1); w.hurt(w.p2); w.go(1); check('(he is down)', w.down(w.p2)); } }); down.go(1.5); check('down: he gets up', !down.down(down.p2)); arrive(down); check('and arrives', near(down) && down.has('did it himself')); free(down); clean(down);
  const first = climb({ before: w => { at(w.p1, 391, 2500, 104); at(w.p2, 590, 3080, 104); } }); first.go(4); check('he is first in the gap: it is still player one\'s scene, he comes after him', first.p1.link && !first.p2.link); arrive(first); check('and arrives', first.first.room === 1 && near(first)); free(first); clean(first);
});

scene('The climb: the wall was blown up too early', () => {
  const w = climb({ fight: 40 }); check('somebody is in the gap while the guards still fight: nothing begins', !w.early, w.log.at(-1)); w.go(8); check('they are dead, player one climbs: player two has his own climb after all', mine(w), w.p2.f.get('cw3_ride')); arrive(w); check('and arrives', near(w) && w.has('did it himself'), w.log.at(-1)); free(w); clean(w);
});

scene('The climb: something goes wrong', () => {
  const w = climb(), { p1, p2 } = w; w.go(120, () => w.first.fall2); w.go(10, () => !p1.link); w.hurt(p1); w.go(0.3); check('player one is shot down in the kitchen: player two is with him and can help', w.down(p1) && near(w), text(org(p2))); free(w); clean(w);
  const n = climb({ room: 0 }); n.go(118, () => !mine(n) && n.first.hole2); n.go(0.3); check('nothing happens in the room: he does not fall through a whole wall', !n.flag('kitchen_start') && n.p2.link === n.p1.link && n.p2.f.get('cw3_ride') === 'scene', n.log.at(-1)); n.raise('player_slips'); n.go(15, () => over(n)); n.go(1); check('and comes down with player one', near(n) && !n.p2.link); free(n); clean(n);
  const r = climb(); r.go(15); check('(both climb)', mine(r) && r.p1.link); const arms = r.p2.link; r.start('maps/_utility', 'missionfailedwrapper', r.level); r.go(1); check('the mission fails: he hangs there until it is dark, safe', r.p2.link === arms && r.p2.safe); r.go(3); check('one restart for both, nothing is left', r.facts.filter(x => x === 'missionfailed').length === 1 && !r.ours().length && !r.level.f.has('cw3_turn'), r.facts.filter(x => x === 'missionfailed').length); clean(r);
  const again = climb(); arrive(again); check('after the restart it works again', near(again) && again.has('did it himself')); free(again); clean(again);
});

scene('The climb: player one alone in the kitchen, or gone', () => {
  const slow = () => { const w = climb({ two: -1, room: 30 }); w.go(120, () => w.first.fall1 && !w.p1.link); w.go(1); check('(player one is down, player two still climbs)', mine(w) && name(w.p2) === 'wall_climb_full', name(w.p2)); w.p2.push = 1; return w; };
  const w = slow(); w.hurt(w.p1); w.go(0.3); check('player one is shot down there: player two is with him at once', w.down(w.p1) && near(w) && !w.p2.link && Math.abs(z(w.p2) + 232) < 1, text(org(w.p2))); free(w); clean(w);
  const far = slow(); at(far.p1, 700, 4700, -232); far.go(40, () => over(far)); far.go(0.5); check('player one is far ahead: player two is put beside him', near(far) && !far.p2.link, text(org(far.p2))); free(far); clean(far);
});

scene('The climb: player one\'s part does not change', () => {
  const before = course(climb({ alone: 1 }), 105); check('(he goes through all of it)', /wall_climb_full/.test(before.join()) && /peek_fall/.test(before.join()) && /^,613,3142/.test(before.at(-1)), before.at(-1));
  for (const [how, two] of [['pushes', 1], ['does nothing', 0], ['pulls back', -1]]) { const w = climb({ two }); check('player two ' + how + ': the same, step by step', !same(before, course(w, 105)), same(before, course(climb({ two }), 105))); }
});

scene('The climb: the mission fails at any moment', () => {
  const left = []; for (const s of [0.1, 3, 6.3, 6.8, 9, 14, 30, 45, 85, 88, 91, 96, 99]) { const w = climb(); w.go(s); w.start('maps/_utility', 'missionfailedwrapper', w.level); w.go(4); if (w.facts.filter(x => x === 'missionfailed').length !== 1 || w.ours().length || w.level.f.has('cw3_turn') || w.errors.length) left.push(s + ' s ' + w.errors.join()); }
  check('one restart each time, nothing is left', !left.length, left.join(' | '));
});

scene('The climb: start points behind it', () => {
  const k = begin('kitchen_battle'); k.floor = p => (p.v[2] < 50 ? -232 : 104); at(k.p1, 614, 3144, 507); const zone = () => { if (touches(k.p1, 'wall_climb_start') && !k.flag('wall_climb_start')) { k.fell = 1; k.raise('wall_climb_start'); } };
  k.thread(k.fn('maps/_wires', 'kitchen'), k.level, []); k.tick(1.5, zone); check('kitchen_battle: the fall comes at once, he shares it', k.p1.link && k.p2.link === k.p1.link, k.log.at(-1)); k.tick(3, zone); check('player one falls through the zone of the climb: that does not begin it', k.fell && k.p2.link === k.p1.link && !k.p2.f.has('cw3_turn'), k.log.at(-1));
  k.tick(3, zone); check('and stands beside player one', near(k) && !k.p2.link && !k.has('his own turn')); k.move2(); free(k); clean(k);
  const u = begin('into_wet_wall'); u.tick(1); u.raise('wall_climb_start'); u.tick(8); check('the flag alone, nobody is tied: nothing happens', !u.p2.link && !u.p2.f.has('cw3_turn') && !u.has('his own turn')); clean(u);
  const i = begin('interior'); i.floor = () => -232; at(i.p1, 772, 3898, -232); i.tick(1); i.raise('wall_climb_start'); i.tick(8); check('interior: somebody walks into the gap, nobody is tied: nothing happens', !i.p2.link && !i.p2.f.has('cw3_turn') && !i.has('his own turn')); free(i); clean(i);
});

// ---- the jump ---------------------------------------------------------------------------------------
// The balcony is at 384, the broken bridge at 96, on it a car whose roof is at 183. Both fall like in the game.
const EDGE = [-60, 2275, 384];
function balcony({ start = 'bridge_explode', one = EDGE, two = [-110, 2300, 384], car = 183, alone } = {}) {
  const w = begin(start, { alone }), { p1, p2 } = w, speed = new Map(); w.top = [];
  w.floor = p => (p.v[1] - p.v[0] > 2273 && p.v[2] > 350 ? 384 : p.v[2] > 175 && Math.abs(p.v[0] - 10) < 60 && Math.abs(p.v[1] - 2195) < 60 ? car : 96);
  w.engine.playerphysicstrace = (_, a, b) => { const f = w.floor(a); return b.v[2] < f && a.v[2] >= f ? V(b.v[0], b.v[1], f) : b; }; // stops at the first floor below, so on the car
  w.each = () => {
    for (const p of [p1, p2]) {
      if (p.link) { speed.set(p, 0); if (p === p2 && w.ours().includes(p.link)) w.top.push(z(p)); continue; }
      const f = w.floor(org(p)); if (z(p) > f + 1) { speed.set(p, (speed.get(p) || 0) + 40); const [x, y, h] = org(p).v; at(p, x, y, Math.max(f, h - speed.get(p) / 20)); } else speed.set(p, 0);
      if (touches(p, 'jumped_to_bridge') && !w.flag('jumped_to_bridge')) { w.who = p.n; w.raise('jumped_to_bridge'); }
    }
  };
  w.go = (s, until) => { for (let i = 0; i < s * 20 && !(until && until()); i++) w.tick(0.05, w.each); return w; };
  w.start('maps/_stealth', 'main', w.level); w.start('maps/_stealth_utility', 'stealth_default', p1);
  at(p1, ...one); w.go(1); w.move2(); at(p1, ...one); at(p2, ...two); w.go(0.2); w.raise('bridge_detonated'); w.thread(w.fn('maps/castle_courtyard_battle', 'player_jump'), p1, []); w.settle();
  w.drops = (p, x = -10, y = 2215) => at(p, x, y, 382);
  return w;
}
const line = w => { const t = w.level.f.get('cw3_turn'), l = t && t.f.get('line'); return l && !l.gone ? l : null; };

scene('The jump: one after the other', () => {
  const w = balcony(), { p1, p2 } = w; w.drops(p1); w.go(0.5); check('player one falls off the balcony and the mission ties him', p1.link && w.who === 1); w.go(1); check('player two stays up there, free, with his gun and safe', !p2.link && z(p2) === 384 && p2.armed && !p2.frozen && p2.safe && !p2.f.has('cw3_ride'));
  check('a line tells him to jump, on his screen alone', line(w) && line(w).owner === p2 && /Jump down/.test(line(w).text)); at(p2, -40, 2250, 384); p2.use = 1; w.go(0.5); check('the use key is for the guns that lie there', !p2.link && z(p2) === 384); p2.use = 0;
  w.go(4); check('player one is down', !p1.link && z(p1) < 190 && p1.armed, text(org(p1))); at(p1, 100, 2050, 96); w.go(2); check('he still has time', !p2.link && z(p2) === 384);
  w.drops(p2); w.go(1.5, () => p2.link); const up = z(p2); check('he drops off the edge as player one did: his own arms catch him up there', mine(w) && up > 325, up); w.go(0.6); check('and go down with him in half a second, no jump in the picture', z(p2) < 190 && w.top.every((h, i) => !i || w.top[i - 1] - h < 40 && w.top[i - 1] - h >= -1), w.top.map(Math.round).join());
  check('the line is gone', !line(w)); check('no gun while he lands, safe', !p2.armed && p2.safe && name(p2) === 'bridge_jump'); w.go(3, () => !p2.link); w.go(0.3); check('he stands on the car, by himself', w.has('did it himself') && d(org(p2), V(27, 2184, 183)) < 5, text(org(p2))); free(w); clean(w);
});

scene('The jump: wherever he drops off, however he stands', () => {
  // from the balcony to the car no step of his may be longer than a fall: 30 units in 50 ms
  const jumps = (more, how) => { const w = balcony(more), { p2 } = w; w.drops(w.p1); w.go(4); at(w.p1, 100, 2050, 96); how(w); let was = null, most = 0; w.go(6, () => { const p = org(p2); if (was) most = Math.max(most, d(p, was)); was = p; return w.has('did it himself'); }); w.go(0.3); return [w, most]; };
  const ok = (what, [w, most]) => { check(what, w.has('did it himself') && most < 30 && z(w.p2) === 183, [Math.round(most), w.log.at(-1)].join()); free(w); clean(w); };
  for (const [x, y] of [[-75, 2170], [-88, 2165], [50, 2300], [95, 2235], [10, 2120]]) ok(`at ${x} ${y}`, jumps({}, w => w.drops(w.p2, x, y)));
  ok('crouched', jumps({}, w => { w.p2.stance = 'crouch'; w.drops(w.p2); })); ok('with a grenade in his hand', jumps({}, w => { w.p2.throws = 1; w.drops(w.p2); w.go(1); w.p2.throws = 0; }));
  const e = balcony({ two: [-50, 2262, 384] }); e.drops(e.p1); e.go(5); check('at the very edge he is not pulled down', !e.p2.link && z(e.p2) === 384 && line(e), text(org(e.p2))); clean(e);
});

scene('The jump: player one\'s part does not change', () => {
  const run = (more, each) => { const w = balcony(more); w.drops(w.p1); return course(w, 8, each); }, before = run({ alone: 1 });
  check('(he goes through all of it)', /bridge_jump/.test(before.join()), before.at(-1)); check('player two stays up: the same, step by step', !same(before, run()), same(before, run()));
  const jumps = (w, i) => { if (i === 20) w.drops(w.p2); }; check('player two jumps after him: the same', !same(before, run({}, jumps)), same(before, run({}, jumps)));
});

scene('The jump: together, or player two first', () => {
  const t = balcony(); t.drops(t.p1); t.drops(t.p2, -40, 2230); t.go(1); check('both at once: he is not put back up', mine(t) && t.p1.link && !t.has('fell, back')); arrive(t, 5); check('both are down', t.has('did it himself') && near(t) && z(t.p2) < 190, text(org(t.p2))); free(t); clean(t);
  const f = balcony({ one: [-600, 2000, 384] }); f.floor = (o => p => (p.v[0] < -200 ? 384 : o(p)))(f.floor); f.drops(f.p2); f.go(0.6); check('player two first: the mission takes player one for it as always', f.who === 2 && f.p1.link); f.go(0.6); check('and player two jumps himself', mine(f)); arrive(f, 5); check('both are down', f.has('did it himself') && near(f), text(org(f.p2))); free(f); clean(f);
  const g = balcony({ car: 96 }); g.drops(g.p1); g.go(1); g.drops(g.p2); arrive(g, 5); check('without a car below he lands on the bridge', g.has('did it himself') && z(g.p2) === 96, text(org(g.p2))); free(g); clean(g);
});

scene('The jump: player two does not come', () => {
  const w = balcony(), { p1, p2 } = w; w.drops(p1); w.go(3, () => p1.link); w.go(3); at(p1, 100, 2000, 96); w.go(18); check('he has 20 seconds', !p2.link && z(p2) === 384); w.go(3); check('then he is put beside player one', near(w) && z(p2) === 96, text(org(p2))); free(w); clean(w);
  const far = balcony({ two: [-3000, 1500, 384] }); far.floor = (o => p => (p.v[0] < -1000 ? 384 : o(p)))(far.floor); at(far.p2, -2500, 1500, 384); far.drops(far.p1); far.go(3, () => far.p1.link); far.go(3); at(far.p1, 300, 900, 96); far.go(21); check('far away, and player one is far ahead: the same', near(far) && z(far.p2) === 96, text(org(far.p2))); free(far); clean(far);
  const e = balcony(); e.drops(e.p1); e.go(2); at(e.p2, -400, 1800, 382); e.go(0.7); check('he falls off somewhere else: back up', z(e.p2) === 384 && e.has('fell, back'), text(org(e.p2))); clean(e);
  const o = balcony(); o.drops(o.p1); o.go(4); at(o.p1, 100, 2050, 96); for (let i = 0; i < 3; i++) { at(o.p2, -400, 1800, 382); o.go(0.7); } o.go(1); check('three times in a row: his jump begins by itself', mine(o), o.log.at(-1)); arrive(o, 6); check('and he is down', o.has('did it himself') && z(o.p2) < 190, text(org(o.p2))); free(o); clean(o);
  const s = balcony(); s.drops(s.p1); s.go(3, () => s.p1.link); s.go(3); at(s.p1, 100, 2000, 96); s.go(1); s.hurt(s.p1); s.go(0.3); check('player one is shot down on the bridge: he is with him at once', s.down(s.p1) && near(s) && z(s.p2) === 96, text(org(s.p2))); free(s); clean(s);
  const h = balcony(); h.go(1); h.hurt(h.p2); h.go(1); check('(he is down)', h.down(h.p2)); h.drops(h.p1); h.go(1.5); check('he is down when player one jumps: he gets up', !h.down(h.p2)); h.drops(h.p2); arrive(h, 5); check('and jumps', h.has('did it himself')); h.go(1); free(h); clean(h);
});

scene('The jump: restart and later start points', () => {
  const left = []; for (const s of [0, 0.1, 0.2, 0.3, 0.5, 0.7, 1, 1.5, 2.2, 2.6, 3]) { const w = balcony(); w.drops(w.p1); w.go(0.5); w.drops(w.p2); w.go(s); w.start('maps/_utility', 'missionfailedwrapper', w.level); w.go(4); if (w.facts.filter(x => x === 'missionfailed').length !== 1 || w.ours().length || w.level.f.has('cw3_turn') || w.errors.length) left.push(s + ' s ' + w.errors.join()); }
  check('the mission fails at any moment: one restart, nothing is left', !left.length, left.join(' | '));
  const seat = begin('courtyard_battle'); seat.floor = () => 96; at(seat.p1, 306, 1640, 96); seat.tick(1); seat.raise('player_entering_truck'); const rig = seat.engine.spawn(null, 'script_model', V(306, 1640, 96)); seat.engine.playerlinktodelta(seat.p1, rig, 'tag_player', 1, 0, 0, 0, 0); seat.raise('jumped_to_bridge'); seat.tick(2); check('in the truck the flag of the jump means nothing', !seat.p2.f.has('cw3_turn') && !seat.has('his own turn')); clean(seat);
  const w = balcony(); w.drops(w.p1); w.go(1); w.drops(w.p2); w.go(0.5); check('(both are on their way)', mine(w)); w.start('maps/_utility', 'missionfailedwrapper', w.level); w.go(4); check('the mission fails: one restart, nothing is left', w.facts.filter(x => x === 'missionfailed').length === 1 && !w.ours().length && !w.level.f.has('cw3_turn')); clean(w);
  const b = balcony(); b.drops(b.p1); b.go(1); b.start('maps/_utility', 'missionfailedwrapper', b.level); b.go(4); check('it fails while he is on the balcony: nothing is left', !b.ours().length && !b.level.f.has('cw3_turn')); clean(b);
  const c = begin('courtyard_battle'); c.floor = () => 96; at(c.p1, 306, 1640, 96); c.tick(1); c.move2(); c.tick(5); check('courtyard_battle: nothing of it happens', !c.p2.link && !c.p2.f.has('cw3_turn') && near(c) && !c.has('his own turn')); free(c); clean(c);
  const t = balcony(); t.drops(t.p1); t.go(3); at(t.p1, 300, 1600, 96); t.raise('player_entering_truck'); t.go(0.3); check('the truck leaves: player two does not stay on the balcony', near(t) && !t.p2.f.has('cw3_turn'), text(org(t.p2))); clean(t);
});
T.done();
