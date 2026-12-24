'use strict';
// Scorched Earth: player two goes down the rope after player one, and he shoots too at the last door. In both the mission's own script
// plays (maps/berlin_code), with the places from the map and the lengths, ways and marks of the real animations. What it calls for
// sound, picture and the helicopter is left out.
const T = require('../standin.js'), { Obj, Arr, V, list, text, d, parse, playedGame, check, scene, clean, stage, sees, falling } = T;
T.zones.push('berlin.ff', 'sp_berlin.ff');

const ROOF = 1408, STREET = -2, PISTOL = 'fnfiveseven_reverse_breach', at = (w, p, ...xyz) => p.f.set('origin', V(...xyz)), z = (w, p) => w.org(p).v[2];
const FLAGS = ['start_intro_fade_2_white', 'intro_start_on_path', 'player_unloaded_from_intro_flight', 'a10_interface_enabled', 'player_interacting_with_wounded_lonestar', 'ambush_after_building_collapse_start',
  'player_can_rappel', 'player_near_rappel', 'player_rappels', 'rappel_teleport_dudes', 'rappel_complete', 'reverse_breach_start', 'reverse_breach_door_blown', 'reverse_breach_complete'];
const quiet = parse('aud_send_msg( a, b )\n{\n}\n').functions[0];

function level(start, { flags = FLAGS, before, alone } = {}) {
  const w = playedGame({ template: 'berlin', script: 'berlin', start, prepare: x => {
    stage(x); const E = x.engine, L = x.level.f;
    x.floor = p => (p.v[0] < 2262 && p.v[2] > 700 ? ROOF : STREET);
    Object.assign(E, { getvelocity: () => V(0, 0, 0), length: (_, a) => Math.hypot(...a.v), issp: () => 1, setsaveddvar() { }, getaiarray: () => new Arr(), getaispeciesarray: () => new Arr(), givestartammo() { }, getweaponslistprimaries: s => list([...s.weapons.keys()].filter(n => /m4|xm25|usp|fnfive/.test(n))),
      isai: () => 0, issentient: () => 0, iswaitingonsound: () => 0, disableoffhandweapons(s) { s.grenades = 0; }, enableoffhandweapons(s) { s.grenades = 1; }, switchtoweaponimmediate: E.switchtoweapon,
      allowads(s, v) { s.sights = v; }, allowmelee(s, v) { s.melee = v; }, disableweaponswitch(s) { s.locked = 1; }, enableweaponswitch(s) { s.locked = 0; } });
    const make = E.spawn; E.spawn = (...a) => { const o = make(...a); o.f.set('code_classname', a[1]); return o; };
    // the mission's lists, map and flags
    x.anim.f.set('notetracks', new Arr());
    x.start('maps/_anim', 'init', x.level);
    const rope = { seconds: 9.267, from: [-40, 30, -15], to: [74, 29, -1424] };
    x.act('player_rig', 'rappel_player', { ...rope, marks: [[0.08, 'ps_berlin_rappel_hookin'], [0.76, 'ps_berlin_rappel_unhook']] }, 'viewhands_player_delta'); x.act('player_legs', 'rappel_player', rope, 'viewlegs_generic');
    x.act('rope_player', 'rappel_player', { seconds: 9.267 }, 'weapon_rappel_rope_long'); x.act('rope_player', 'rappel_player_idle', { seconds: 12.133 }); x.act('rope_carabiner', 'rappel_player', { seconds: 9.267 }, 'weapon_carabiner_thin_rope');
    x.act('player_rope_long_obj', 'rappel_player', { seconds: 12.133 }, 'weapon_rappel_rope_long_obj'); x.act('ai_rope', 'rappel_ai', { seconds: 12.133 }, 'weapon_rappel_rope_long');
    x.act('lone_star', 'rappel_ai', { seconds: 12.133, from: [-23, -110, -15], to: [73, -114, -1423] });
    const names = new Arr(); names.m.set('targetname', new Arr()); L.set('struct_class_names', names);
    for (const [name, ...xyz] of [['rappel_animent', 2252.2, 4257.8, 1422.5], ['rappel_player_rope_obj', 2252, 4389, 1423], ['rappel_ai_anim_ent1', 2252, 4317, 1423]]) { const s = new Obj('struct'); s.f.set('origin', V(...xyz)); s.f.set('angles', V(0, 0, 0)); names.m.get('targetname').m.set(name, list([s])); }
    L.set('reverse_breach_weapon', PISTOL); L.set('friendlyfiredisabled', 0); if (before) before(x);
  }, mission: x => {
    for (const f of flags) x.start('common_scripts/utility', 'flag_init', x.level, [f]);
    x.dvars.set('a10_strike_controls', 'points'); if (!alone) x.start('maps/_cw3_berlin', 'main', x.level);
  } });
  w.raise = f => { w.start('common_scripts/utility', 'flag_set', w.level, [f]); };
  w.raised = f => w.flag(f) === 1;
  w.ours = () => w.models.filter(m => !m.gone && m.f.get('animname') === 'cw3_turn');
  w.rig = () => w.models.find(m => !m.gone && m.f.get('animname') === 'player_rig');
  w.said = re => w.log.some(l => re.test(l));
  w.tree('maps/_audio').set('aud_send_msg', { ...quiet, file: 'maps/_audio' });
  return w;
}
const free = (w, what = 'he is free, armed as before, visible, able to crouch, and can be hurt') => {
  const p = w.p2, wrong = Object.entries({ tied: p.link, frozen: p.frozen, unarmed: !p.armed, safe: p.safe, 'gun hidden': p.gunhidden, 'wrong gun': !/m4/.test(p.held), 'the pistol': p.weapons.has(PISTOL), 'no grenades': p.grenades === 0, 'not seen': !sees(w.p1, p) || !p.visible, 'no crouching': p.crouch === 0 || p.prone === 0, 'no melee': p.melee === 0, 'no sights': p.sights === 0, 'weapon key off': p.locked === 1, 'own way': p.f.has('cw3_own_way') || p.f.has('cw3_turn') || p.f.has('cw3_held') || p.f.has('cw3_ride') }).filter(([, v]) => v).map(([k]) => k);
  check(what, !wrong.length, wrong.join(', '));
  check('nothing is left over', !w.ours().length && !w.level.f.has('cw3_turn'), w.ours().map(m => m.model).join());
};
const near = w => d(w.org(w.p1), w.org(w.p2)) < 130;
// What player one goes through, step by step: with and without our file of the mission it has to be the same.
const course = p => [p.link ? 'tied to ' + (p.link.f.get('animname') || 'the way there') : 'free', p.armed ? p.held : 'no gun', p.stance, p.crouch, p.prone, p.sights, p.melee, p.frozen, p.dead || 0, text(p.f.get('origin'))].join(' ');
const apart = (a, b) => { const i = a.findIndex((x, k) => x !== b[k]); return i < 0 && a.length === b.length ? '' : `step ${i} of ${a.length}: ${a[i]} / ${b[i]}`; };

// ---- the rope ----------------------------------------------------------------------------------------

// On the roof, the rope hangs ready. two: where player two is.
function roof(two = [2160, 4330, ROOF], more) {
  const w = level('rappel', more); at(w, w.p1, 2205, 4300, ROOF); w.tick(1); w.move2(); at(w, w.p2, ...two); w.tick(0.2);
  w.start('maps/berlin_code', 'spawn_rappel_rope', w.level, ['rappel_player_rope_obj', 'rope_player', 'rappel_player', 'player_rope_long_obj']);
  const sandman = w.ask('maps/_utility', 'spawn_anim_model', w.level, 'ai_rope'); w.sandmansRope = sandman;
  const trigger = new Obj('trigger'); w.engine.getent = (_, name) => (name === 'rappel_trigger' ? trigger : w.ents[name]); w.trigger = trigger;
  w.start('maps/berlin_code', 'player_rappel_building', w.level); w.raise('player_near_rappel'); w.tick(0.5);
  w.takes = () => { w.raise('player_rappels'); w.tick(0.05); w.notify(w.p1, 'weapon_change', []); };
  return w;
}
const lands = (w, ...xyz) => { let s = 0; while (w.p1.link && s < 20) { w.tick(0.05); s += 0.05; } if (xyz.length) at(w, w.p1, ...xyz); return s; };

scene('The rope: player one first, player two after him with the key', () => {
  const w = roof(), { p1, p2 } = w, gun = p2.held; check('nothing happens before somebody takes the rope', !p2.f.has('cw3_turn') && !p1.link && !p2.link);
  w.takes(); w.tick(0.5); const rig = w.rig(); check('the mission ties player one to its arms', !!rig && p1.link === rig && w.trigger.gone); check('player two is not pulled along', !p2.link && !p2.frozen && p2.armed && p2.safe && p2.f.get('cw3_turn') === 1);
  w.tick(1); check('he does not see player one\'s floating arms and legs', !sees(p2, rig) && sees(p1, rig) && w.models.filter(m => m.f.get('animname') === 'player_legs' && !m.gone).every(m => !sees(p2, m) && sees(p1, m))); check('but the ropes, Sandman\'s too', sees(p2, w.level.f.get('building_rope_player')) && sees(p2, w.sandmansRope) && !w.level.f.get('building_rope_player').gone);
  p2.use = 1; w.tick(3.5); check('the key does nothing while player one is still at the rail', !p2.link); p2.use = 0; w.tick(1.2); const line = w.level.f.get('cw3_turn').f.get('line'); check('then a line tells him the key', line && line.owner === p2 && /\[\{\+activate\}\]/.test(line.text), line && line.text);
  check('he waits for his key', !p2.link); p2.use = 1; w.tick(0.6); p2.use = 0; const arms = p2.link; check('he goes, with arms of his own', arms && arms !== rig && arms.model === 'viewhands_player_delta' && arms.play.move.name === 'player_rig/rappel_player', String(arms && arms.model)); check('the line is gone', line.gone);
  check('he alone sees them, his legs and the hook', w.ours().filter(m => /viewhands|viewlegs|carabiner/.test(m.model)).length === 3 && w.ours().filter(m => /viewhands|viewlegs|carabiner/.test(m.model)).every(m => sees(p2, m) && !sees(p1, m)), w.ours().map(m => m.model).join()); check('both see his rope', w.ours().some(m => m.model === 'weapon_rappel_rope_long' && sees(p1, m) && sees(p2, m)));
  const body = w.ours().find(m => /^body_delta_elite_assault_bb/.test(m.model)); check('player one sees a soldier with his body and head on the rope, not him', body && sees(p1, body) && !sees(p2, body) && !sees(p1, p2) && body.play.move.name === 'lone_star/rappel_ai', body && body.model);
  w.tick(1.5); check('player one is well below that soldier', d(w.org(p1), w.tag(body)) > 100, d(w.org(p1), w.tag(body))); check('the soldier hangs where player two hangs', Math.abs(w.tag(body).v[1] - w.org(p2).v[1]) < 20 && Math.abs(w.tag(body).v[0] - w.org(p2).v[0]) < 45 && Math.abs(w.tag(body).v[2] - w.org(p2).v[2]) < 40, `${text(w.tag(body))} ${text(w.org(p2))}`);
  lands(w); check('player one is let go by the mission', !p1.link && p1.armed && Math.abs(z(w, p1) - STREET) < 5, text(w.org(p1))); at(w, p1, 2450, 4280, STREET); check('player two still comes', p2.link === arms); w.tick(0.5); check('the mission went on without waiting for him', w.raised('rappel_complete'));
  w.tick(8); check('he is down', !p2.link && z(w, p2) === STREET && w.said(/did it himself/), `${text(w.org(p2))} ${w.log.at(-1)}`); check('near player one', d(w.org(p1), w.org(p2)) < 200, d(w.org(p1), w.org(p2))); free(w); check('the same gun', p2.held === gun);
  check('Sandman\'s rope is still there for both', !w.sandmansRope.gone && sees(p1, w.sandmansRope) && sees(p2, w.sandmansRope)); check('the sounds of the rope are his too', w.sounds.includes('berlin_rappel_hookin')); const there = text(w.org(p2)); w.tick(10); check('and nobody moves him any more', text(w.org(p2)) === there && !p2.link, text(w.org(p2))); clean(w);
});

scene('The rope: player one still stands where it ends', () => {
  const w = roof(), { p1, p2 } = w; w.takes(); p2.use = 1; lands(w); w.tick(9); check('player two gets a free spot beside him', !p2.link && z(w, p2) === STREET && d(w.org(p1), w.org(p2)) > 40 && near(w), text(w.org(p2))); free(w); clean(w);
});

// What happened in the game, in the run of 2026-12-23: he waited on the roof, ran over the parapet and was put back 398 times in 22
// seconds, each time with the speed of his fall and at last to a ledge outside, which he had only fallen past. The way to the edge and
// the heights of roof and parapet are measured there, the ledge is DERIVED from where he was put.
const EDGE = [[-1e4, 2249, -1e4, 1e4, ROOF], [2249, 2265, -1e4, 1e4, 1460], [2265, 2293, -1e4, 1e4, 1424]];
const WAY = [[2206, 4367, 1408], [2208.7, 4362.3, 1408], [2216.2, 4322.8, 1408], [2216.7, 4280.4, 1408], [2216.3, 4255.9, 1408], [2222.4, 4284.6, 1408], [2226.4, 4318.2, 1435], [2237.1, 4349.4, 1463], [2264.4, 4362.9, 1460.1]]; // every quarter of a second
function overTheEdge(after) { // after: his keys once he has gone over it, [x, y]
  const w = roof(WAY[0]), { p1, p2 } = w, fall = falling(w, EDGE, STREET); w.takes(); w.tick(5.5, fall); let i = 0;
  w.tick(WAY.length * 0.25, () => { fall(); i++; const k = Math.min(WAY.length - 1, Math.floor(i / 5)); if (i % 5 === 0) { at(w, p2, ...WAY[k]); p2.vel = [0, 0, 0]; } }); w.puts = 0; w.low = 1e9; w.outside = 0;
  at(w, p2, 2266, 4362, 1459); p2.vel = [360, -110, -20]; w.keys.set(p2, after); w.fall = () => { const free = !p2.link; fall(); if (free && !p2.link) { w.low = Math.min(w.low, z(w, p2)); if (w.org(p2).v[0] > 2249) w.outside++; } }; return w;
}
scene('The rope: he runs over the edge while he waits', () => {
  { // and lets the keys go
    const w = overTheEdge([0, 0]), { p1, p2 } = w; w.tick(1.5, w.fall); check('put back once, and that is the end of it', w.puts === 1 && !p2.link, w.puts); check('onto the roof, not onto the parapet or the ledge outside', Math.abs(z(w, p2) - ROOF) < 1.5 && w.org(p2).v[0] < 2240, text(w.org(p2)));
    check('where he had stood for a while', w.org(p2).v[0] <= 2217, text(w.org(p2))); check('at rest', Math.hypot(...p2.vel) < 1, p2.vel.join()); check('never far down', w.low > ROOF - 140, w.low); check('free, with his gun', !p2.frozen && p2.armed); w.tick(10, w.fall); check('ten seconds later still once', w.puts === 1, w.puts); clean(w);
  }
  { // and keeps running
    const w = overTheEdge([250, 0]), { p1, p2 } = w, t = w.time; let went; w.tick(40, () => { w.fall(); if (p2.link && !went) went = w.time; }); const falls = w.log.filter(l => /fell, back/.test(l)).length;
    check('three falls, then it ends', falls === 3 && w.puts < 10, falls + ' ' + w.puts); check('held where his turn begins', w.said(/falls again and again, held/)); check('and it begins by itself, without a key', went && w.said(/did it himself/), String(went)); check('he is down in the street, free', Math.abs(z(w, p2) - STREET) < 2 && !p2.link, text(w.org(p2))); clean(w);
  }
  { // the words
    const w = roof([2100, 4600, ROOF]), { p2 } = w; w.takes(); w.tick(7); const said = () => { const l = w.level.f.get('cw3_turn').f.get('line'); return l && !l.gone && l.text; }; check('far from the rope: go there, no word of a key', said() === 'Go to the rope to follow player one', String(said()));
    p2.use = 1; w.tick(0.3); check('the key does nothing there', !p2.link); p2.use = 0; at(w, p2, 2205, 4300, ROOF); w.tick(0.1); check('at the rope: the key', said() === 'Press [{+activate}] at the rope to follow player one', String(said())); clean(w);
  }
});

// Every half second of the two real animations, computed from the level file: player one's eyes and the hip of the soldier.
const EYES = [[2212, 4288, 1467], [2229, 4288, 1476], [2239, 4288, 1469], [2236, 4288, 1471], [2227, 4285, 1474], [2230, 4285, 1478], [2239, 4285, 1480], [2243, 4285, 1494], [2264, 4291, 1479], [2300, 4289, 1401], [2353, 4287, 1189], [2364, 4287, 810], [2319, 4287, 627], [2351, 4287, 413], [2315, 4287, 308], [2303, 4287, 167], [2328, 4287, 75], [2326, 4287, 49], [2326, 4287, 57]];
const HIP = [[2220, 4290, 1439], [2224, 4293, 1442], [2224, 4293, 1444], [2254, 4298, 1484], [2316, 4293, 1454], [2283, 4293, 1321], [2338, 4293, 1236], [2306, 4293, 1051], [2321, 4293, 987], [2332, 4293, 819], [2289, 4293, 732], [2341, 4293, 597], [2277, 4293, 460], [2356, 4293, 335], [2285, 4293, 106], [2301, 4293, 43], [2312, 4293, 32], [2307, 4295, 33], [2316, 4281, 33]];
const along = (way, s) => { const i = Math.min(way.length - 2, Math.max(0, Math.floor(s * 2))), t = Math.min(1, Math.max(0, s * 2 - i)); return V(...way[i].map((x, k) => x + (way[i + 1][k] - x) * t)); };
scene('The rope: the soldier never stands in player one\'s face', () => {
  for (const [gun, least] of [[0.05, 500], [1, 500], [2.5, 60]]) { // seconds until player one's gun is away; the mission waits 2 at most
    const w = roof(), { p1, p2 } = w; p2.use = 1; w.raise('player_rappels'); let one, soldier, near = 1e9, tied = 0;
    for (let i = 0; i < 300 && (p1.link || i < 10); i++) { w.tick(0.05); if (p1.link) tied += 0.05; if (Math.abs(tied - gun) < 0.01) w.notify(p1, 'weapon_change', []), w.settle(); const rig = w.rig(), b = w.ours().find(m => /^body_delta/.test(m.model)); if (one === undefined && rig && rig.play.speed) one = w.time; if (soldier === undefined && b) soldier = w.time; if (soldier !== undefined && p1.link) near = Math.min(near, d(along(EYES, (w.time - one) / 1000), along(HIP, (w.time - soldier) / 1000))); }
    check(`his gun is away after ${Math.min(2, gun)} s: they are never closer than ${least}`, near > least && near < 1e9, near); clean(w);
  }
});

// The plane itself: fly-berlin.js. Here only that the rope ends it.
scene('The rope: he flies the plane of a strike when player one takes it', () => {
  const w = roof(), { p1, p2 } = w, E = w.engine, move = w.move, here = text(w.org(p2)); w.move = () => { const body = p2.how === 'view' && w.org(p2); move(); if (body) p2.f.set('origin', body); };
  Object.assign(E, { playerlinkweaponviewtodelta(s, o) { s.link = o; s.how = 'view'; }, attackbuttonpressed: () => 0, angleclamp180: (_, a) => a }); const flies = () => p2.how === 'view' && !!p2.link;
  w.notify(p1, 'airstrike_called', []); w.tick(0.5); p2.use = 1; w.tick(0.1); p2.use = 0; w.level.f.set('a10_dynamic', E.spawn(null, 'script_model', V(0, 0, 3000))); w.tick(1); check('(he flies)', flies() && p2.gunhidden === 1 && text(w.org(p2)) === here);
  w.takes(); w.tick(0.1); p2.how = null; check('out of the plane at once, on the roof, and his turn at the rope has begun', p2.link === null && z(w, p2) === ROOF && near(w) && !p2.gunhidden && !p2.f.has('cw3_flew_solid') && p2.f.get('cw3_turn') === 1 && w.level.f.has('cw3_turn'), `${text(w.org(p2))} ${p2.gunhidden}`); check('made solid again by us or left to the one who made him so', p2.contents !== 0 || p2.f.has('cw3_solid')); w.tick(0.4); check('player one goes as always', p1.link === w.rig());
  w.tick(6); check('the line tells him the key of the rope', /at the rope/.test(w.level.f.get('cw3_turn').f.get('line')?.text)); check('and no other', !p2.f.get('cw3_line') || p2.f.get('cw3_line').gone); p2.use = 1; w.tick(0.6); check('he goes', !!p2.link); lands(w, 2450, 4280, STREET); w.tick(9); check('he is down in the street', !p2.link && Math.abs(z(w, p2) - STREET) < 2 && w.said(/did it himself/), text(w.org(p2))); free(w); clean(w);
});

scene('The rope: player two is far away', () => {
  { const w = roof([1100, 5500, ROOF]), { p1, p2 } = w; w.takes(); w.tick(8); check('at the other end of the roof: nobody moves him', w.org(p2).v[0] === 1100 && !p2.link && !p2.frozen && p2.armed); lands(w, 2450, 4280, STREET); w.tick(15); check('15 seconds after player one is down he still can', w.org(p2).v[0] === 1100 && p2.f.get('cw3_turn') === 1);
    at(w, p2, 2190, 4300, ROOF); p2.use = 1; w.tick(1); check('he comes and goes down', p2.link && p2.link !== p1.link); w.tick(9.5); check('down, near player one', !p2.link && z(w, p2) === STREET && d(w.org(p1), w.org(p2)) < 200, text(w.org(p2))); free(w); clean(w); }
  { const w = roof([1100, 5500, ROOF]), { p1, p2 } = w; w.takes(); lands(w, 2450, 4280, STREET); w.tick(22); check('he never comes: beside player one after 20 seconds', near(w) && z(w, p2) === STREET && !p2.link, text(w.org(p2))); free(w); clean(w); }
  { const w = roof(), { p1, p2 } = w; w.takes(); p2.use = 1; lands(w, 2992, 1552, STREET); w.tick(9); check('player one has run on to the bridge: beside him', near(w) && !p2.link, text(w.org(p2))); free(w); clean(w); }
});

scene('The rope: other ways', () => {
  { const w = roof(), { p1, p2 } = w; at(w, p1, 2000, 4400, ROOF); p2.use = 1; w.takes(); w.tick(1); check('player two uses it first: player one goes, as the mission wants it', p1.link === w.rig() && !p2.link); w.tick(6); check('and he follows', p2.link && p2.link !== p1.link); lands(w, 2450, 4280, STREET); w.tick(9); check('both are down', z(w, p2) === STREET && !p2.link); free(w); clean(w); }
  { const w = roof(), { p1, p2 } = w; w.tick(1); w.hurt(p2); w.tick(1); check('(player two is down)', w.down(p2)); w.takes(); w.tick(1); check('he gets up when player one takes the rope', !w.down(p2) && !p2.link && p2.armed); p2.use = 1; w.tick(7); check('and goes', !!p2.link); lands(w, 2450, 4280, STREET); w.tick(9); check('down', z(w, p2) === STREET); free(w); clean(w); }
  { const w = roof(), { p1, p2 } = w; w.takes(); w.tick(3); at(w, p2, 2320, 4400, 900); w.tick(0.2); check('he falls off the roof while he waits: back up', z(w, p2) === ROOF, text(w.org(p2))); clean(w); }
  { const w = roof(), { p1, p2 } = w; w.takes(); p2.use = 1; lands(w, 2450, 4280, STREET); check('(he is on the rope)', !!p2.link); w.hurt(p1); w.tick(0.5); check('player one is shot down below: player two is with him and can help', w.down(p1) && near(w) && !p2.link, text(w.org(p2))); free(w); clean(w); }
});

scene('The rope: for player one all is as without us', () => {
  const run = (alone, use) => { const w = roof(undefined, { alone }), steps = []; w.p2.use = use; w.takes(); for (let i = 0; i < 400; i++) { w.tick(0.05); steps.push(course(w.p1)); } return [w, steps]; };
  const [w, with_us] = run(0, 1), [, idle] = run(0, 0), [, before] = run(1, 0); check('(he went down)', before.some(x => /tied to player_rig/.test(x)) && /^free (alt_)?m4/.test(before.at(-1)) && w.raised('rappel_complete'), before.at(-1)); check('player two follows him', !apart(with_us, before), apart(with_us, before)); check('player two does nothing at all', !apart(idle, before), apart(idle, before));
});

scene('The rope: player one is shot on the way', () => {
  { const w = roof(), { p1, p2 } = w; w.takes(); w.tick(7); check('(he is hit on the rope)', w.hurt(p1) && w.down(p1) && !!p1.link); lands(w); w.tick(1); check('at the bottom player two is with him', w.down(p1) && near(w) && !p2.link, text(w.org(p2))); free(w); clean(w); }
  { const w = roof(), { p1, p2 } = w; w.tick(1); w.hurt(p1); w.tick(1); check('(he is down on the roof)', w.down(p1)); w.takes(); w.tick(1); check('player two takes the rope: player one gets up and goes', !w.down(p1) && p1.link === w.rig()); p2.use = 1; lands(w, 2450, 4280, STREET); w.tick(9); check('both are down', z(w, p2) === STREET && w.said(/did it himself/)); free(w); clean(w); }
});

scene('The rope: the mission fails and begins again', () => {
  const w = roof(), { p2 } = w; w.takes(); p2.use = 1; w.tick(7.5); const arms = p2.link; check('(he is on the rope)', !!arms); w.start('maps/_utility', 'missionfailedwrapper', w.level); w.tick(1); check('he hangs there, safe, while it fades', p2.link === arms && p2.safe && p2.frozen); check('one restart for both', w.facts.filter(f => f === 'missionfailed').length === 1);
  w.tick(3); check('then everything is taken away', !w.ours().length && !w.level.f.has('cw3_turn')); clean(w);
  const again = roof(); again.takes(); again.p2.use = 1; lands(again, 2450, 4280, STREET); again.tick(9); check('after the restart it works again', again.said(/did it himself/) && z(again, again.p2) === STREET); free(again); clean(again);
});

scene('Start points', () => {
  for (const start of ['rappel_complete', 'clear_bridge', 'emerge']) {
    const w = level(start); at(w, w.p1, 2644, 4254, STREET); if (start === 'rappel_complete') w.raise('rappel_complete'); w.tick(30); check(start + ': no rope any more, he stands beside player one', near(w) && !w.p2.link && !w.p2.f.has('cw3_turn') && !w.ours().length, text(w.org(w.p2))); free(w); clean(w);
  }
  const w = level('rappel', { flags: FLAGS.filter(f => f !== 'player_rappels') }); w.tick(2); w.start('common_scripts/utility', 'flag_init', w.level, ['player_rappels']); w.tick(1); check('the trigger is set up late: no error, he waits', !w.p2.f.has('cw3_turn')); clean(w);
});

// ---- the last door -----------------------------------------------------------------------------------

const BERLIN = 'maps/berlin_code', DOOR_FLAGS = ['reverse_breach_ready', 'trigger_start_reverse_breach', 'exfil_hallway_dudes_dead', 'breach_weapon_drawn', 'reverse_breach_player_back_in_business', 'reverse_breach_getup_slowmo_start'];
const nothing = (w, file, ...names) => { for (const n of names) w.tree(file).set(n, { ...parse(n + '( a, b, c, d, e, f )\n{\n}\n').functions[0], file }); };
const gives = (w, name, value) => w.tree(BERLIN).set(name, { ...parse(`${name}()\n{\n    return ${value};\n}\n`).functions[0], file: BERLIN });

// Player one stands at the door, Sandman is ready. w.pulls(): somebody presses use. w.goes( until, { right, left, each } ): so many
// seconds after the mission's animation has begun; right and left: when somebody shoots that man.
function door(more = {}) {
  const w = level('reverse breach', { ...more, flags: [...FLAGS, ...DOOR_FLAGS], before: x => {
    const E = x.engine; x.floor = () => 576; x.soldiers = []; const isai = (_, o) => +(o instanceof Obj && o.kind === 'actor');
    Object.assign(E, { isai, issentient: isai, getaiarray: (_, team) => list(x.soldiers.filter(a => !a.dead && (!team || a.f.get('team') === team))), getweaponarray: () => new Arr(), teleport(s, to) { s.f.set('origin', to); }, playerlinkto: E.playerlinktodelta,
      stalingradspawn(s) { const a = new Obj('actor'); a.name = s.name; a.mask = 0; for (const [k, v] of Object.entries({ origin: s.f.get('origin'), angles: V(0, 0, 0), health: 100, team: 'axis', classname: 'actor', code_classname: 'actor', accuracy: 1, a: new Obj('struct') })) a.f.set(k, v); x.soldiers.push(a); x.models.push(a); return a; } });
    const L = x.level.f, structs = L.get('struct_class_names').m.get('targetname').m; for (const [name, ...xyz] of [['reverse_breach_anim_point', 30096, 8176, 580], ['reverse_breach_destroyed', 30138, 8219, 576]]) { const s = new Obj('struct'); s.f.set('origin', V(...xyz)); s.f.set('angles', V(0, 0, 0)); structs.set(name, list([s])); }
  } }), E = w.engine, L = w.level.f, { p1, p2 } = w;
  nothing(w, 'maps/berlin_fx', 'heli_endinterior'); nothing(w, BERLIN, 'handle_lone_star_getup_and_end', 'handle_reverse_breach_getup_and_end'); nothing(w, 'common_scripts/utility', 'exploder'); nothing(w, 'maps/_anim', 'anim_reach_solo');
  nothing(w, 'maps/_utility', 'spawn_failed', 'vision_set_fog_changes', 'set_goal_pos', 'set_goal_radius', 'anim_stopanimscripted', 'lerp_fov_overtime'); gives(w, 'spawn_reverse_breach_heli', 'level.the_heli'); gives(w, 'spawn_reverse_breach_heli_actors', '[]');
  const thing = (kind, name, ...xyz) => { const o = new Obj(kind); o.name = name; o.mask = 0; for (const [k, v] of Object.entries({ origin: V(...xyz), angles: V(0, 0, 0), classname: kind, code_classname: kind, model: name, animname: name })) o.f.set(k, v); w.models.push(o); return o; };
  const team = ['lone_star', 'essex', 'truck'].map((n, i) => { const o = thing('script_model', n, 30000, 8200 + 50 * i, 576); L.set(n, o); return o; }); L.set('heroes', list(team)); L.set('the_heli', thing('script_vehicle', 'heli', 30300, 8000, 600)); L.set('slowmo', new Obj('struct')); for (const k of ['speed_norm', 'speed_slow', 'lerp_time_in', 'lerp_time_out']) L.get('slowmo').f.set(k, 1);
  const ents = { reverse_breach_enemy_right: thing('spawner', 'right', 30172, 8112, 580), reverse_breach_enemy_left: thing('spawner', 'left', 30200, 8152, 580), reverse_breach_trig: thing('trigger', 'use', 30064, 8223, 640), reverse_breach_door_collision: thing('brush', 'wall', 30117, 8199, 624), reverse_breach_door_test: thing('script_model', 'door', 30131, 8223, 576) }, getent = E.getent; E.getent = (s, n, k) => ents[n] || getent(s, n, k);
  // lengths, ways and marks as in the level file
  const lies = [-130, 86, -33]; w.act('player_rig', 'reverse_breach', { seconds: 5.5, from: [-54, 59, -5], to: lies, marks: [[0.2848, 'door_breach'], [0.7758, 'draw_pistol'], [0.9515, 'weapon_pullout']] }); w.act('player_rig', 'reverse_breach_idle', { seconds: 0.05, from: lies, repeats: 1 }); w.act('player_rig', 'reverse_breach_getup', { seconds: 8.467, from: lies, to: [254, -124, -4] });
  for (const [who, model] of [['reverse_breach_player_body', 'body'], ['reverse_breach_gun', 'gun'], ['breach_door_model', 'door']]) w.act(who, who === 'breach_door_model' ? 'breach' : 'reverse_breach', { seconds: 5.5 }, model); w.act('reverse_breach_player_body', 'reverse_breach_idle', { seconds: 2.2, repeats: 1 }); w.act('reverse_breach_player_body', 'reverse_breach_getup', { seconds: 2.6 });
  for (const [scene, seconds, repeats] of [['reverse_breach', 5.5], ['reverse_breach_guy_enter', 1.4], ['reverse_breach_stand_idle', 2.5, 1], ['reverse_breach_idle', 2.2, 1]]) w.act('lone_star', scene, { seconds, repeats }); w.act('heli', 'reverse_breach_idle', { seconds: 2.2, repeats: 1 });
  w.act('generic', 'reverse_breach_enemy_right', { seconds: 4.367, from: [90, 58, 8], to: [16, 55, 29] }); w.act('generic', 'reverse_breach_enemy_left', { seconds: 3.833, from: [12, -23, 29], to: [-18, -9, 29] });
  for (const [mark, f] of [['weapon_pullout', 'reverse_breach_weapon_pullout'], ['door_breach', 'reverse_breach_door_breach'], ['draw_pistol', 'reverse_breach_draw_pistol']]) w.start('maps/_anim', 'addnotetrack_customfunction', w.level, ['player_rig', mark, w.fn(BERLIN, f), 'reverse_breach']);
  at(w, p1, 30050, 8230, 576); w.tick(1); w.move2(); w.tick(more.soon ? 1 : 12); w.raise('exfil_hallway_dudes_dead'); w.start(BERLIN, 'monitor_reverse_breach', w.level); w.tick(2);
  w.pulls = () => { w.raise('trigger_start_reverse_breach'); w.begun = w.time + 500; w.gun = p2.held; }; // the mission moves player one there for half a second first
  w.shoots = name => { const a = w.soldiers.find(a => a.name === name && !a.dead); if (!a) return; a.dead = 1; a.f.set('health', 0); w.notify(a, 'death', [p1, 'MOD_PISTOL_BULLET', PISTOL]); w.settle(); };
  w.goes = (until, { right = 1e9, left = 1e9, each } = {}) => { while ((w.time - w.begun) / 1000 < until - 0.001) { w.tick(0.05); const s = (w.time - w.begun) / 1000 + 0.001; if (s >= right) w.shoots('right'); if (s >= left) w.shoots('left'); if (each) each(s); } };
  w.done = () => w.raised('reverse_breach_player_back_in_business');
  return w;
}
const ended = w => { check('the mission goes on', w.raised('reverse_breach_complete') && w.done() && !w.p1.dead && !w.facts.includes('missionfailed')); check('player two is beside player one', near(w) && !w.p1.link, text(w.org(w.p2))); free(w); check('with the same gun', w.p2.held === w.gun, w.p2.held); clean(w); };

scene('The last door: a pistol for both', () => {
  const w = door(), { p1, p2 } = w; check('Sandman is ready, both can be hurt', w.raised('reverse_breach_ready') && !p2.safe && !p1.safe && p2.armed); w.pulls(); w.tick(0.05); check('nobody can be hurt from the first moment on', p1.safe && p2.safe);
  w.goes(1); const arms = w.rig(); check('player two shares player one\'s view before the blast', p1.link === arms && p2.link === arms && p2.f.get('cw3_ride') === 'scene' && p2.frozen && !p2.armed && !w.raised('reverse_breach_door_blown')); w.goes(1.7); check('the blast', w.raised('reverse_breach_door_blown') && p2.link === arms && p2.safe);
  w.goes(5.1); check('the two men are there', w.soldiers.length === 2); check('no gun as long as player one has none', !p2.armed && !p2.weapons.has(PISTOL) && !p1.weapons.has(PISTOL)); w.goes(5.4);
  check('player one has the pistol', p1.held === PISTOL && p1.armed); check('player two too, in the same place', p2.held === PISTOL && p2.armed && p2.link === arms, `${p2.held} ${p2.armed}`); check('he aims himself, as far as player one can', !p2.frozen && p2.how === 'delta' && p2.arc.join() === '50,50,25,5' && p1.arc.join() === '50,50,25,5');
  check('only the pistol, upright, safe', p2.grenades === 0 && p2.locked === 1 && p2.melee === 0 && p2.sights === 0 && p2.stance === 'stand' && p2.crouch === 0 && p2.safe); check('shooting a friend no longer fails the mission', w.level.f.get('friendlyfiredisabled') === 1); w.goes(8); check('it stays like that', p2.armed && !p2.frozen && p2.held === PISTOL && p2.link === arms && p2.safe && p1.safe && !w.hurt(p1) && !w.hurt(p2));
  w.goes(9.2, { right: 8.1, left: 8.5 }); check('both men are dead: he watches how player one is helped up', w.raised('reverse_breach_complete') && p2.link === arms && p2.how === 'blend' && p2.frozen && !p2.armed && p2.safe && !p2.weapons.has(PISTOL)); check('player one is protected by nobody any more', !p1.safe);
  w.goes(16); check('to the end', p2.link === arms && p1.link === arms && !w.done()); w.goes(19); ended(w);
});
scene('The last door: for player one all is as without us', () => {
  for (const [what, right, left] of [['both men are shot late', 7, 8], ['one after the other', 6.6, 12], ['nobody shoots', 1e9, 1e9]]) {
    const run = alone => { const w = door({ alone }), steps = []; w.pulls(); w.goes(alone && right > 100 ? 14 : 13.9, { right, left, each: () => steps.push(course(w.p1)) }); return steps.slice(0, 270); };
    const a = run(0), b = run(1); check(what, a.length > 260 && !apart(a, b), apart(a, b));
  }
});
scene('The last door: a man is shot while he still walks in', () => {
  { const w = door({ alone: 1 }); w.pulls(); w.goes(15, { right: 5.5, left: 5.5 }); check('(the mission alone does not count him and kills player one)', w.p1.dead === 1 && !w.raised('reverse_breach_complete') && w.level.f.get('reverse_breach_enemies_dead') === 0); }
  for (const [what, right, left] of [['both at once', 5.4, 5.4], ['one after the other', 6.2, 5.6], ['the right one early, the left one late', 5.6, 9], ['the left one early, the right one late', 9, 5.6], ['in the last moment', 5.6, 13.6]]) { const w = door(); w.pulls(); w.goes(Math.max(right, left) + 0.3, { right, left }); check(what + ': counted', w.raised('reverse_breach_complete')); w.goes(Math.max(right, left) + 12); ended(w); }
  { const w = door(); w.pulls(); w.goes(12, { right: 5.6 }); check('only one is dead: not over yet', !w.raised('reverse_breach_complete')); w.goes(17, { right: 1 }); check('then the time runs out', w.p1.dead === 1 && w.facts.filter(f => f === 'missionfailed').length === 1); clean(w); }
  { const w = door(), other = new Obj('actor'); for (const [k, v] of Object.entries({ origin: V(30000, 8300, 576), health: 100, team: 'axis' })) other.f.set(k, v); w.soldiers.push(other); w.pulls(); w.goes(6, { right: 5.5, left: 5.5 }); check('somebody left over in the hallway does not matter', w.raised('reverse_breach_complete')); w.goes(18); ended(w); }
});
scene('The last door: nobody shoots', () => {
  const w = door(), { p1, p2 } = w; w.pulls(); w.goes(5.4); check('(both have the pistol)', p2.held === PISTOL && p1.held === PISTOL); w.goes(14); check('just before the time is up nothing protects player one from the mission', !p1.safe && p2.safe && !p1.dead); w.goes(14.3); check('player one dies, the mission starts again for both', p1.dead === 1); w.tick(3); check('one restart', w.facts.filter(f => f === 'missionfailed').length === 1, w.facts.filter(f => f === 'missionfailed').length); clean(w);
  const again = door(); again.pulls(); again.goes(5.4); check('after the restart he has it again', again.p2.held === PISTOL && again.p2.armed); again.goes(20, { right: 7, left: 7 }); ended(again);
  // the shield that revive needs may catch the mission's kill
  { const w = door(), { p1 } = w; w.engine.kill = s => { if (s.dead) return; if (s.shield && !s.safe) w.hurt(s); }; w.pulls(); w.goes(14.4); check('the shield catches it: (player one is only down)', w.down(p1) && !p1.dead && !!p1.link); w.goes(15); check('the mission starts again all the same', w.facts.filter(f => f === 'missionfailed').length === 1); clean(w); }
  { const w = door(); w.dvars.set('cw3_god', '1'); w.engine.kill = () => { }; w.pulls(); w.goes(20); check('a test with cw3_god goes on', !w.facts.includes('missionfailed') && !w.p1.dead); w.goes(32, { right: 20, left: 20 }); check('when somebody shoots', w.done()); clean(w); }
});
scene('The last door: his PC keeps the old gun in his hands', () => {
  const w = door(), { p2 } = w; p2.stubborn = 1; w.pulls(); w.goes(5.6); check('(he does not have the pistol)', p2.held !== PISTOL); w.goes(6.5); p2.stubborn = 0; w.goes(7.1); check('it is asked for again', p2.held === PISTOL && p2.armed, p2.held); w.goes(20, { right: 8, left: 8 }); ended(w);
});
scene('The last door: he gets back the gun he had', () => {
  const w = door(), { p2 } = w; w.engine.giveweapon(p2, 'usp'); w.engine.switchtoweapon(p2, 'usp'); w.tick(1); w.pulls(); check('(his second gun)', w.gun === 'usp'); w.goes(5.4); check('the pistol', p2.held === PISTOL); w.goes(20, { right: 7, left: 7 }); check('the second gun again, and the first is still there', p2.held === 'usp' && p2.armed && p2.weapons.has('m4_hybrid_grunt_optim') && !p2.weapons.has(PISTOL), p2.held); clean(w);
});
scene('The last door: player two is late, down or somewhere else', () => {
  { const w = door(), { p2 } = w; at(w, p2, 27000, 9500, 576); w.pulls(); w.goes(1); check('far away: he is in the scene before the blast', p2.link === w.rig()); w.goes(5.4); check('and has the pistol', p2.held === PISTOL); w.goes(20, { right: 7, left: 7 }); ended(w); }
  { const w = door(), { p2 } = w; w.hurt(p2); w.tick(1); check('(he is down)', w.down(p2)); w.pulls(); w.gun = 'm4_hybrid_grunt_optim'; w.goes(5.4); check('down: he gets up and has the pistol', !w.down(p2) && p2.held === PISTOL && p2.armed); w.goes(20, { right: 7, left: 7 }); ended(w); }
  { const w = door(), { p1 } = w; w.hurt(p1); w.tick(1); check('(player one is down, player two opens the door)', w.down(p1)); w.pulls(); w.goes(5.4); check('player one gets up and has the pistol, player two too', !w.down(p1) && p1.held === PISTOL && w.p2.held === PISTOL && p1.safe); w.goes(20, { right: 7, left: 7 }); ended(w); }
  { const w = door(), { p2 } = w; w.pulls(); w.goes(5.1, { right: 3, left: 3 }); check('both men die before anybody has a pistol: he only watches', w.raised('reverse_breach_complete') && !p2.armed && p2.link === w.rig() && !p2.weapons.has(PISTOL)); w.goes(17); ended(w); }
  { const w = door(), { p1, p2 } = w; w.pulls(); const link = w.engine.playerlinktoblend; w.goes(7, { right: 7, left: 7 }); w.engine.playerlinktoblend = (s, ...a) => (s === p1 ? undefined : link(s, ...a)); w.engine.unlink(p1); w.goes(10); check('player one is let go at once: he is not left in the scene', near(w) && !p2.link && !p1.link); free(w); clean(w); }
  { const w = door(), { p2 } = w; p2.f.set('cw3_own_way', 1); w.pulls(); w.goes(6); check('he is not in the scene at all: no pistol, but safe', !p2.link && !p2.weapons.has(PISTOL) && p2.safe); w.goes(8, { right: 7, left: 7 }); p2.f.delete('cw3_own_way'); w.goes(20); ended(w); }
  { const w = door({ soon: 1 }), { p2 } = w; w.pulls(); w.goes(5.4); check('right after the start of the level: he has the pistol', p2.held === PISTOL && p2.armed); w.goes(20, { right: 7, left: 7 }); ended(w); }
});
scene('The last door: the mission fails in the middle', () => {
  for (const when of [0.3, 3, 6]) { const w = door(), { p2 } = w; w.pulls(); w.goes(when); w.start('maps/_utility', 'missionfailedwrapper', w.level); w.goes(when + 6); check(`after ${when} s: one restart, he stays safe`, w.facts.filter(f => f === 'missionfailed').length === 1 && p2.safe && p2.frozen && !p2.dead); clean(w); }
});
T.done();
