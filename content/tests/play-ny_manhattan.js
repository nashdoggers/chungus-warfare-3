'use strict';
// Black Tuesday with one player far ahead of the other in the first street. The street is 4500 units long, and maps\_cw3 fetches player two
// when he is more than 3000 units away from player one: also when he is the one ahead. Zones where they are in the map, everything is flat.
const T = require('../standin.js'), { Obj, Arr, V, list, text, d, check, scene, clean, done } = T;
T.zones.push('ny_manhattan.ff', 'sp_ny_manhattan.ff');

// flag, from x, y, to x, y of the map: any player sets it
const ZONES = [
  ['reno_tangos_ahead', -4704, -2792, -3776, -2752], ['player_advanced', -4728, -2528, -3648, -2448], ['first_combat_fallback', -5056, -1920, -3840, -1856], ['start_banker_massacre', -4768, -560, -3888, -520],
  ['broad_squad_moveup', -5088, 208, -4000, 1472], ['broad_squad_moveup', -4056, -64, -4000, 208], ['broad_hind_start', -3200, -192, -2944, 1472], ['broad_hind_strafe_setup', -3512, -1664, -2432, -448], ['15_broad_breach_go', -3528, -1560, -3264, -1200],
];
const OTHERS = ['flashbang_start', 'tiff_hummer_spawn', 'give_xm25', 'skip_paw', 'dialog_head_up_top', 'dialog_second_tier', 'thermite_planted', 'thermite_detonated', 'entering_hind', 'give_predator', 'predator_defend_complete', 'uav_enabled', 'player_can_board_blackhawk', 'player_on_hindgun', 'hind_finale_start', 'tiff_fight_02', 'uav_in_use'];
const START = V(-4266, -3617, 0), WAY = [[-4266, -1000], [-4300, -400], [-4300, 1000], [-3100, 1000], [-3100, -300], [-3396, -1380]];

const STREET = 'manhattan skip briefing'; // the start point behind the opening
function street() {
  const w = T.playedGame({ start: STREET, mission: w => {
    const E = w.engine, old = E.getentarray; E.isstring = (_, v) => +(typeof v === 'string'); E.getanimlength = () => 6; E.setactionslot = E.setweaponhudiconoverride = E.target_set = () => undefined;
    E.getentarray = (s, v, k) => (v === 'player_backtracked' || v === 'tiff_guys' || v === 'trigger_multiple_flag_set_touching' ? new Arr() : old(s, v, k)); const anims = new Arr(), tower = new Arr(); tower.m.set('collapse', 'x'); anims.m.set('tower', tower); w.level.f.set('scr_anim', anims);
    for (const n of new Set([...ZONES.map(z => z[0]), ...OTHERS])) w.start('common_scripts/utility', 'flag_init', w.level, [n]); w.start('common_scripts/utility', 'flag_set', w.level, ['uav_enabled']);
    for (const h of ['hint_thermite_detonate', 'hint_thermite_switch', 'hint_predator', 'hint_ads']) w.start('maps/_utility', 'add_hint_string', w.level, [h, h]);
    w.start('maps/_cw3_ny_manhattan', 'main', w.level);
  } });
  const move = w.move, inside = (p, z) => { const [x, y] = w.org(p).v; return x > z[1] - 15 && x < z[3] + 15 && y > z[2] - 15 && y < z[4] + 15; };
  w.move = () => { move(); for (const p of [w.p1, w.p2]) for (const z of ZONES) if (!w.flag(z[0]) && !w.down(p) && inside(p, z)) w.start('common_scripts/utility', 'flag_set', w.level, [z[0]]); };
  // on foot, 190 units a second. taken: how often somebody else moved him
  w.taken = 0; w.walk = (p, way) => { for (const [x, y] of way) for (let i = 0; i < 2000; i++) { const [a, b] = w.org(p).v, n = Math.hypot(x - a, y - b); if (n < 9.5) break; const to = V(a + (x - a) / n * 9.5, b + (y - b) / n * 9.5, 0); p.f.set('origin', to); w.tick(0.05); if (d(w.org(p), to) > 1) w.taken++; if (w.taken > 5) return; } };
  w.apart = () => Math.round(d(w.org(w.p1), w.org(w.p2))); w.said = t => w.log.filter(l => l.includes(t)).length; w.p1.f.set('origin', START); w.tick(1); w.move2(); w.p1.f.set('origin', START); w.tick(1); return w;
}

scene('The host stands still at the start, player two goes on alone', () => {
  const w = street(), { p1, p2 } = w; check('(both at the start)', w.apart() < 130, w.apart()); w.walk(p2, WAY.slice(0, 1)); check('1500 units ahead of a resting friend nobody is moved', w.taken === 0 && d(w.org(p1), START) < 1, `${w.taken}, ${text(w.org(p1))}`);
  w.walk(p2, WAY.slice(1)); check('player two gets to the door of 15 Broad, nobody takes him back', w.taken === 0 && d(w.org(p2), V(-3396, -1380, 0)) < 20, `moved ${w.taken} times, at ${text(w.org(p2))}, ${w.log.slice(-2).join()}`);
  w.tick(1); check('the host was brought along', w.apart() < 1500 && w.said('player0 brought along') >= 1, `${w.apart()} ${w.log.slice(-2).join()}`); clean(w);
});
scene('Player two stands still at the start, the host goes on alone', () => {
  const w = street(), { p1, p2 } = w; w.walk(p1, WAY); check('the host walks undisturbed', w.taken === 0 && d(w.org(p1), V(-3396, -1380, 0)) < 20, text(w.org(p1))); w.tick(1); check('player two was brought along', w.apart() < 1500, w.apart()); clean(w);
});
scene('Both walk, one a few steps behind', () => {
  const w = street(), { p1, p2 } = w; w.p1.f.set('origin', V(-4266, -1500, 0)); w.tick(1); w.p2.f.set('origin', V(-4266, -600, 0)); w.tick(1); const at = text(w.org(p1)); w.walk(p2, WAY.slice(1, 2)); check('900 units behind: he may walk by himself', text(w.org(p1)) === at && w.taken === 0 && !w.said('brought along'), text(w.org(p1)) + w.log.slice(-2).join()); clean(w);
});
scene('Player one is on the ground far behind', () => {
  const w = street(), { p1, p2 } = w; w.walk(p2, WAY.slice(0, 1)); w.hurt(p1); w.tick(1); check('(he is down)', w.down(p1)); w.walk(p2, WAY.slice(1, 2)); w.tick(1); check('he stays there, and nobody takes player two back: he can walk to him', d(w.org(p1), START) < 1 && w.taken === 0, `${text(w.org(p1))} ${w.taken}`); clean(w);
});
// ---- the opening in the crashed car ---------------------------------------------------------------------
// The mission's side of it as in its own script: player one tied to his arms for 46 s, the missiles after 23.9, freed on the street at the end.
// start: what the host asked for. "" is the way it goes after the Prologue, and what a mission without the switch gets.
// The start point comes from the game's own handle_starts, as in _load: it begins before "load_finished" and writes at the end of that step.
const ONES_END = V(-4172, -3634, 0), EYE = p => [p.v[0], p.v[1], p.v[2] + 60];
const STARTS = ['Intro', 'Manhattan Skip Briefing', '15 Broad', 'Tiffanys', 'Stock Exchange', 'Jammer', 'Hind Ride', 'Hind Finale'];
function car(start) {
  const w = T.playedGame({ prepare: w => {
    T.stage(w); w.dvars.set('start', start); w.level.f.delete('start_point');
    const notify = w.notify; w.notify = function (o, n, p) { if (o === w.level && n === 'load_finished') { w.notify = notify; w.thread(w.fn('maps/_load', 'handle_starts'), w.level, []); } return notify.call(this, o, n, p); };
  }, mission: w => {
    const E = w.engine, old = E.getentarray, L = w.level.f, nothing = w.fn('maps/_cw3', 'nothing'); L.set('start_functions', new Arr()); L.set('start_arrays', new Arr()); for (const s of STARTS) w.start('maps/_utility', 'add_start', w.level, [s, nothing, s, nothing]);
    E.isstring = (_, v) => +(typeof v === 'string'); E.setactionslot = E.setweaponhudiconoverride = E.target_set = () => undefined;
    E.getentarray = (s, v, k) => (v === 'player_backtracked' || v === 'tiff_guys' || v === 'trigger_multiple_flag_set_touching' ? new Arr() : old(s, v, k));
    w.man = new Obj('model'); w.man.mask = 0; w.ents.humvee_deadguy = w.man; w.huds = []; w.saved = {}; w.blur = null;
    for (const n of ['newclienthudelem', 'newhudelem']) { const make = E[n]; E[n] = (_, p) => { const h = make(_, p); h.text = ''; w.huds.push(h); return h; }; }
    E.setshader = (h, x) => { h.shader = x; }; E.setsaveddvar = (_, n, v) => { w.saved[n.toLowerCase()] = v; }; E.setblur = (_, v) => { w.blur = v; };
    for (const n of new Set([...ZONES.map(z => z[0]), ...OTHERS, 'obj_follow_to_hind_given', 'out_of_sewer'])) w.start('common_scripts/utility', 'flag_init', w.level, [n]);
    for (const h of ['hint_thermite_detonate', 'hint_thermite_switch', 'hint_predator', 'hint_ads']) w.start('maps/_utility', 'add_hint_string', w.level, [h, h]);
    w.arms = E.spawn(null, 'script_model', V(-4210, -3637, -153)); w.legs = E.spawn(null, 'script_model', V(0, 0, 0)); E.hide(w.arms); E.hide(w.legs); L.set('player_arms', w.arms); L.set('player_legs', w.legs);
    w.start('maps/_cw3_ny_manhattan', 'main', w.level);
  } });
  const { p1, p2, engine: E } = w, raise = n => w.start('common_scripts/utility', 'flag_set', w.level, [n]);
  w.said = t => w.log.some(l => l.includes(t)); w.line = p => { const h = p.f.get('cw3_line'); return h && !h.gone ? h.text : ''; };
  w.black = p => w.huds.some(h => h.owner === p && !h.gone && h.shader === 'black' && h.f.get('alpha') > 0); w.eye = () => EYE(w.org(p2)).map(Math.round).join(' ');
  w.point = w.level.f.get('start_point'); w.next = () => { const n = car(w.dvars.get('start')); clean(n); return n; }; // the level started again with what is in the setting now
  if (w.point !== 'intro') { w.tick(2); return w; }
  E.freezecontrols(p1, 1); E.disableweapons(p1); E.playerlinktoblend(p1, w.arms); w.tick(4); raise('obj_follow_to_hind_given'); w.tick(0.5); E.show(w.arms); E.show(w.legs); // the scene begins here, second 0
  w.rest = () => { w.tick(23.9); w.notify(w.arms, 'single anim', ['start_missiles']); w.tick(46.1 - 23.9); w.arms.f.set('origin', ONES_END); w.tick(0.05); E.hide(w.arms); E.hide(w.legs); E.unlink(p1); E.enableweapons(p1); E.freezecontrols(p1, 0); raise('out_of_sewer'); };
  return w;
}

scene('The opening: player two in the driver\'s seat of the crashed car', () => {
  const w = car('intro'), { p1, p2 } = w; w.tick(2);
  check('his eyes are where the driver has his', w.eye() === '-4258 -3627 -96', w.eye()); check('he looks around by himself, all the way round', p2.how === 'delta' && !p2.frozen && p2.arc.slice(0, 2).join() === '180,180' && p2.link !== w.arms, `${p2.how} ${p2.frozen} ${p2.arc}`);
  check('no weapon, nothing hurts him', !p2.armed && p2.safe === 1); check('he can\'t crouch: his eyes would sink', p2.crouch === 0 && p2.prone === 0);
  check('he does not see the dead soldier in his seat, player one does', w.man.mask === 2, w.man.mask); check('nor player one\'s legs, which stay behind; his arms he does see', w.legs.mask === 2 && w.arms.mask === 0, `${w.legs.mask} ${w.arms.mask}`);
  w.arms.f.set('origin', V(-4176, -3653, -34)); w.tick(18); check('player one climbs out, he stays where he is', w.eye() === '-4258 -3627 -96' && p2.link !== w.arms, w.eye()); check('and the mission still has player one', p1.link === w.arms); clean(w);
});
scene('The opening: out on the street, then beside player one', () => {
  const w = car('intro'), { p1, p2, engine: E } = w; let dark = -1, out = -1, back = -1; w.tick(23.9); w.notify(w.arms, 'single anim', ['start_missiles']);
  for (let t = 23.9; t < 46.1; t += 0.05) { w.tick(0.05); if (dark < 0 && w.black(p2)) dark = t; if (out < 0 && w.eye() === '-4129 -3612 -56') out = t; if (out > 0 && back < 0 && !w.black(p2)) back = t; }
  check('player one has landed, Sandman still sits on the car (37.3)', dark > 35 && out > dark && back > out && back < 37.3, `${dark.toFixed(1)} ${out.toFixed(1)} ${back.toFixed(1)}`); check('only his screen was dark', !w.huds.some(h => h.owner === p1 && h.shader === 'black'));
  check('he sees the dead soldier again', w.man.mask === 0); check('still no weapon: player one gets his only now', !p2.armed && !p2.frozen && p2.how === 'delta'); check('the way was watched to its end', w.dvars.get('cw3_skip') === undefined);
  p1.use = 1; w.arms.f.set('origin', ONES_END); w.tick(0.1); check('(a line stands there at the end)', /Waiting/.test(w.line(p1))); E.unlink(p1); E.enableweapons(p1); E.freezecontrols(p1, 0); w.start('common_scripts/utility', 'flag_set', w.level, ['out_of_sewer']); w.tick(1);
  check('free beside player one, armed', !p2.link && T.beside(w) && p2.armed && !p2.frozen && !p2.safe && p2.crouch === 1 && p2.prone === 1, `${text(w.org(p2))} ${p2.armed} ${p2.safe}`); check('the two see each other again', p1.visible && p2.visible && w.flag('coop_show_constant_icon') === 1);
  check('no line is left', !w.line(p1) && !w.line(p2) && !w.black(p2)); check('a new start of the level begins on the street', w.next().point === STREET && w.dvars.get('start') === STREET, w.dvars.get('start'));
  p1.use = p2.use = 1; w.tick(3); check('the key skips nothing any more', w.dvars.get('cw3_skip') === undefined); clean(w);
  const n = w.next().next(); check('and the one after that', n.point === STREET && n.p2.how !== 'delta' && !n.line(n.p1), n.point); // three quick failures in a row
});
scene('The opening: both hold the use key', () => {
  const w = car('intro'), { p1, p2 } = w, skipped = () => w.dvars.get('cw3_skip') === '1'; check('both are told', /Both hold/.test(w.line(p1)) && /Both hold/.test(w.line(p2)), w.line(p1)); check('over the black screen', [p1, p2].every(p => p.f.get('cw3_line').f.get('foreground') === 1));
  w.tick(20); check('the line goes after 20 s', !w.line(p1) && !w.line(p2), w.line(p1)); p1.use = 1; w.tick(5); check('player one alone: nothing', !skipped()); check('he waits, the other one is asked', /Waiting/.test(w.line(p1)) && /wants to skip/.test(w.line(p2)), `${w.line(p1)} | ${w.line(p2)}`);
  p1.use = 0; p2.use = 1; w.tick(5); check('player two alone: nothing', !skipped() && /Waiting/.test(w.line(p2)) && /wants to skip/.test(w.line(p1)), `${w.line(p1)} | ${w.line(p2)}`);
  p1.use = 1; w.tick(0.8); check('both, but too short', !skipped()); p1.use = 0; w.tick(0.1); p1.use = 1; w.tick(0.8); check('it counts from the start again', !skipped()); w.tick(0.4); check('both for a second: the host is asked for a new start', skipped());
  const n = w.next(); check('it begins on the street, without the opening', n.point === STREET && !n.said('crashed car') && !n.p2.link && !n.line(n.p1), `${n.point}, ${w.dvars.get('start')}`); check('both screens are dark until then', w.black(p1) && w.black(p2)); check('the mission\'s settings are back', w.saved.compass === 1 && w.saved.ammocounterhide === 0 && w.saved.hud_showstance === 1 && w.saved.actionslotshide === 0 && w.blur === 0, JSON.stringify(w.saved));
  w.tick(6); check('no new start came: the screens are back, the opening goes on', !w.black(p1) && !w.black(p2) && p2.how === 'delta'); w.rest(); w.tick(1); check('to its end', !p2.link && T.beside(w)); clean(w);
});
scene('The opening: both skip in its last seconds, and no new start comes', () => {
  const w = car('intro'), { p1, p2 } = w; w.tick(23.9); w.notify(w.arms, 'single anim', ['start_missiles']); w.tick(19.6); p1.use = p2.use = 1; w.tick(1.2); p1.use = p2.use = 0; check('(both have skipped, second 44.7)', w.dvars.get('cw3_skip') === '1' && w.black(p1) && w.black(p2));
  w.tick(1.4); w.start('common_scripts/utility', 'flag_set', w.level, ['out_of_sewer']); w.engine.unlink(p1); w.tick(5); check('the scene is over: nobody is left in the dark', w.said('the opening is over') && !w.black(p1) && !w.black(p2), `${w.black(p1)} ${w.black(p2)}`); clean(w);
});
scene('The opening: one holds use and melee, the jump key of maps/_cw3', () => {
  const w = car('intro'), { p1, p2 } = w; w.engine.meleebuttonpressed = p => p.melee || 0; w.tick(21);
  for (const [p, other] of [[p1, p2], [p2, p1]]) { p.use = p.melee = 1; w.tick(4); check(`player ${p === p1 ? 'one' : 'two'} reads that he waits for his partner to skip`, /Waiting/.test(w.line(p)) && /wants to skip/.test(w.line(other)), w.line(p)); p.use = p.melee = 0; w.tick(0.2); check('and nothing any more when he lets go', !w.line(p) && !w.line(other), w.line(p)); }
  clean(w);
});
scene('The opening after the Prologue and with Switch: nobody asked for a start point', () => {
  const w = car(''), { p1, p2 } = w; w.tick(2); check('player two sits in the car and looks around', p2.link && p2.link !== w.arms && !p2.frozen, p2.how); check('both read how to skip it', /to skip/.test(w.line(p1)) && /to skip/.test(w.line(p2)), w.line(p1));
  check('a new start of the level begins on the street', w.dvars.get('start') === STREET, w.dvars.get('start')); p1.use = p2.use = 0; w.rest(); w.tick(1); check('beside player one after it', !p2.link && T.beside(w)); clean(w);
});
done();
