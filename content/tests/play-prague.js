'use strict';
// Eye of the Storm (prague) with player two ahead or behind: the places where the mission counts on one man. The mission's own functions run
// here (maps/prague_code, prague_plaza_script, prague_courtyard_script_code, prague_new_intro, prague_church_script, _util_carlos), with its zones, its gate
// and its sniper where they are in the map.
const T = require('../standin.js'), { parse, Obj, V, trees, list, label, check, scene, clean, done } = T;
T.zones.push('prague.ff', 'sp_prague.ff');
// What only shows or sounds: the actors get to their places at once, nobody speaks.
trees.set('maps/_anim', parse(`anim_reach_solo( who, what )\n{\n    wait 1;\n    who.origin = self.origin;\n}\nanim_loop_solo( who, what )\n{\n}\nanim_single( who, what )\n{\n    level.stabbed = 1;\n}\nanim_single_solo( who, what )\n{\n    wait 2;\n    self notify( what );\n}\nanim_generic_gravity( who, what )\n{\n    wait 1;\n}\n`));
trees.set('maps/_weather', parse('lightningflash( a, b )\n{\n}\n'));
const quiet = (file, ...names) => { const t = T.source(file), none = new Map(parse(names.map(n => n + '\n{\n}\n').join('')).functions.map(f => [label(f.name), f])); trees.set(file, { ...t, functions: t.functions.map(f => none.get(label(f.name)) ?? f) }); };
quiet('maps/_util_carlos', 'interrupt_anim_on_alert_or_damage( who )', 'follow_path_waitforplayer( where, near )');
quiet('maps/prague_church_script', 'sandman_upstairs_path()', 'new_alternet_ending()');
const SILENT = parse(['dialogue_queue( line )', 'radio_dialogue( line )', 'radio_dialogue_interupt( line )'].map(f => f + '\n{\n    wait 1.5;\n}\n').join('') +
  ['radio_dialogue_stop()', 'music_stop( time )', 'enable_cqbwalk()', 'gun_remove()', 'gun_recall()', 'deletable_magic_bullet_shield()', 'spawn_failed()', 'clear_run_anim()', 'enable_sprint()', 'disable_sprint()', 'music_play( name )'].map(f => f + '\n{\n}\n').join(''));
const NO_SPAWNER = parse('killspawner( number )\n{\n}\n').functions[0];

const FLAGS = ['start_sewers', 'player_out_of_water', '_stealth_spotted', 'spawn_alcove_guys', 'sandman_past_sewer_gate', 'pre_courtyard_ally_clean_up', 'can_shoot_player_courtyard', 'courtyard_player_moving_too_fast', 'kill_sniper_nag_lines', 'roof_start_to_stand', 'roof_all_standing', 'courtyard_combat_start', 'courtyard_air_drop', 'sniper_shot', 'fire_flare', 'sandman_announce_spotted', 'apart_blowup_window_2nd', 'start_apartments', 'start_apartment_fight', 'btr_dead_now', 'player_take_out_btr', 'player_has_rpg', 'docks_get_down', 'start_alcove', 'church_drop', 'soap_jump_back', 'church_street_clear', 'ai_run_into_the_church_from_outside'];
const inside = (p, [x0, y0, x1, y1], more = 0) => { const [x, y] = p.f.get('origin').v; return x > x0 - more && x < x1 + more && y > y0 - more && y < y1 + more; };
const WIDE = 15; // a zone notices a player as soon as any part of him is in it, and he is 30 wide
const works = z => !z.gone && z.f.get('origin').v[2] > -5000, touches = (p, z) => works(z) && inside(p, z.box, WIDE); // switched off it lies 10000 further down

function level(start, height = 0, prepare) {
  const w = T.playedGame({ script: 'sp_prague', template: 'prague', start, mission: w => {
    const E = w.engine; w.zones = []; w.men = []; w.cars = []; w.hits = [];
    w.floor = () => height;
    Object.assign(E, {
      solid(s) { s.shut = 1; }, notsolid(s) { s.shut = 0; }, connectpaths(s) { s.way = 'open'; }, disconnectpaths(s) { s.way = 'shut'; },
      getentarray: (_, v, k) => list(k === 'classname' && v === 'player' ? [w.p1, w.p2] : k === 'targetname' ? w.zones.filter(z => z.f.get(k) === v && !z.gone) : k === 'script_noteworthy' ? [...w.zones, ...w.cars].filter(o => o.f.get(k) === v && !o.gone) : []),
      getaispeciesarray: () => list(w.men.filter(m => !m.gone && !m.dead)), getaiarray: () => list(w.men.filter(m => !m.gone && !m.dead)), isai: (_, o) => +(o && o.kind === 'actor'),
      attach(s, m) { if (s.kind === 'actor') s.carries.push(m); else s.model += '+' + m; }, getattachsize: s => s.carries.length, getattachmodelname: (s, i) => s.carries[i],
      playerads: s => s.ads || 0, adsbuttonpressed: s => +!!s.ads, vectortoangles: (_, v) => V(0, Math.atan2(v.v[1], v.v[0]) * 180 / Math.PI, 0), vectordot: (_, a, b) => a.v.reduce((n, x, i) => n + x * b.v[i], 0),
      bullettrace: () => { const r = new T.Arr(); r.m.set('fraction', 1); return r; }, earthquake() { }, playfx() { }, dodamage(s, n) { if (s.kind !== 'player') w.shot(s); else { w.hits.push(`${s.n}: ${n}`); w.hurt(s); } }, istouching: (s, z) => +!!(z.box && touches(s, z)), isspawner: (_, o) => +!!o.makes, getmovedelta: () => V(-40, 0, 0), getcurrentprimaryweapon: s => s.held, shellshock() { },
    });
    for (const n of FLAGS) w.start('common_scripts/utility', 'flag_init', w.level, [n]);
    w.zone = (name, box) => { const z = new Obj('trigger'); z.f.set('targetname', name); z.box = box; z.f.set('origin', V(0, 0, 0)); w.zones.push(z); return z; };
    for (const f of SILENT.functions) w.tree('maps/_utility').set(label(f.name), { ...f, file: 'maps/_utility' });
    w.tree('maps/_spawner').set('killspawner', { ...NO_SPAWNER, file: 'maps/_spawner' });
    w.gate = w.ents.sewer_gate = new Obj('script_brushmodel'); w.ents.player_at_sewer_exit = w.zone('exit', [7716, -16891, 7767, -16761]);
    if (prepare) prepare(w);
    w.thread(w.fn('maps/_cw3_prague', 'main'), w.level, []);
  } });
  w.start('maps/_stealth', 'main', w.level);
  const move = w.move; w.move = () => { move(); for (const z of w.zones) for (const p of [w.p1, w.p2]) if (!p.dead && touches(p, z)) w.notify(z, 'trigger', [p]); };
  w.raise = n => w.start('common_scripts/utility', 'flag_set', w.level, [n]);
  w.put = (a, b) => { w.p1.f.set('origin', a); w.tick(0.2); w.p2.f.set('origin', b); w.tick(0.2); };
  w.walk = (p, to, seconds = 2) => { const from = p.f.get('origin').v, n = seconds * 20; for (let i = 1; i <= n; i++) { p.f.set('origin', V(...from.map((x, k) => x + (to.v[k] - x) * i / n))); w.tick(0.05); } };
  w.says = t => w.log.some(l => l.includes(t)); w.shot = m => { if (m.dead) return; m.dead = 1; m.f.set('health', 0); w.notify(m, 'death', []); w.settle(); };
  w.tick(1.2); w.move2(); return w;
}

// ---- under the docks ---------------------------------------------------------------------------------------
// They swim to the east, 45 units a second. The zones as they lie in the map.
const WATER = -15100, SWIMS = 45 / 20, at = x => V(x, WATER, 0), x = p => p.f.get('origin').v[0];
function docks(one, two) {
  const w = level('new_intro'), utility = 'common_scripts/utility', flagged = (name, flag, box) => { const z = w.ents[name] = w.zone(name, box); z.f.set('script_flag', flag); w.start('maps/_load', 'flag_set_trigger', w.level, [z]); return z; };
  w.put(at(one), at(two)); flagged('docks_get_down', 'docks_get_down', [3828, -15218, 3986, -15024]); w.water = flagged('dog_spotted_trigger', '_stealth_spotted', [3292, -15214, 3800, -14820]); flagged('dog_spotted_trigger2', '_stealth_spotted', [4100, -14678, 4310, -14502]);
  for (const n of ['dog_spotted_trigger', 'dog_spotted_trigger2']) w.start(utility, 'trigger_off', w.ents[n]);
  for (const f of ['guys_spot_player', 'spotted_reactions']) w.start('maps/prague_new_intro', f, w.level);
  // As in the running game: who is in the water is seen in the very step in which a script puts the zone back to its place.
  const f = w.water.f, set = f.set.bind(f); f.set = (k, v) => { set(k, v); if (k === 'origin' && works(w.water) && [w.p1, w.p2].some(p => x(p) > 3277 && x(p) < 3815)) w.raise('_stealth_spotted'); return f; };
  w.swim = (seconds, ...who) => { for (let i = seconds * 20; i > 0; i--) { for (const p of who) p.f.set('origin', at(x(p) + SWIMS)); w.tick(0.05); } };
  w.seen = () => w.flag('_stealth_spotted') === 1; return w;
}
for (const [who, first, last] of [['player one', 'p1', 'p2'], ['player two', 'p2', 'p1']]) scene(`Under the docks: ${who} swims seven seconds ahead`, () => {
  const w = docks(...(first === 'p1' ? [3700, 3385] : [3385, 3700])), a = w[first], b = w[last];
  w.swim(8, a, b); check('the first one is past, the other one still before the dog', w.flag('docks_get_down') === 1 && x(a) > 4000 && x(b) < 3800, `${x(a)} ${x(b)}`);
  w.swim(5, a, b); check('nobody is seen, nobody dies', !w.seen() && !w.p1.dead, w.facts.filter(f => !/^model/.test(f)).join()); check('both are past, the water is deadly as the mission has it', x(b) > 3830 && works(w.water));
  b.f.set('origin', at(3700)); w.tick(0.2); check('going back is seen', w.seen()); w.tick(5); check('and deadly', !!w.p1.dead); clean(w);
});
scene('Under the docks: the first one waits for the other one right behind the dog', () => {
  const w = docks(3790, 3300); w.swim(1.5, w.p1, w.p2); w.swim(9, w.p2); check('nobody is seen while the other one comes', x(w.p1) < 3860 && x(w.p2) > 3760 && !w.seen(), `${x(w.p1)} ${x(w.p2)}`);
  w.swim(3, w.p2); check('then both are past', works(w.water) && !w.seen()); clean(w);
});
scene('Under the docks: the first one waits close behind the dog, the other one stops behind him', () => {
  const w = docks(3790, 3300); w.swim(1.5, w.p1, w.p2); w.swim(10.05, w.p2); check('(they lie one behind the other)', x(w.p1) - x(w.p2) >= 30 && x(w.p2) > 3816 && x(w.p2) < 3827, `${x(w.p1)} ${x(w.p2)}`); w.tick(1);
  w.p2.f.set('origin', at(x(w.p2) - 12)); w.tick(0.3); check('a push back does not kill him', !w.seen() && !w.p1.dead); w.swim(3, w.p1, w.p2); check('further on it is deadly behind them', works(w.water) && !w.seen()); clean(w);
});
scene('Under the docks: the dog gives the word before the first one is past', () => {
  const w = docks(3650, 3400); w.raise('docks_get_down'); w.swim(4.2, w.p1, w.p2); check('(one is past, one is not)', x(w.p1) > 3830 && x(w.p2) < 3600); w.swim(6, w.p1, w.p2); check('nobody is seen', !w.seen() && !w.p1.dead && works(w.water)); clean(w);
});
scene('Under the docks: side by side, nothing of ours', () => {
  const w = docks(3700, 3690); w.swim(3.5, w.p1, w.p2); check('(both are past)', x(w.p2) > 3830); let off = 0; for (let i = 0; i < 100; i++) { const on = works(w.water); w.tick(0.05); if (on && !works(w.water)) off++; } check('the water is deadly after four seconds and stays so', works(w.water) && !off && !w.seen()); clean(w);
});
scene('Under the docks: both stay before the dog for too long', () => {
  const w = docks(3700, 3640); w.raise('docks_get_down'); w.tick(3.9); check('four seconds to get away', !w.seen()); w.tick(0.3); check('then they are seen, as one alone', w.seen()); w.tick(5); check('and it is deadly', !!w.p1.dead); clean(w);
});

// ---- the gate of the sewer --------------------------------------------------------------------------------
const SEWER = V(7100, -15520, -304), PAST_GATE = V(7640, -15600, -304), EXIT = V(7740, -16820, -152);
function sewer() {
  const w = level('sewer_traverse', -304), gate = w.gate; w.start('maps/prague_code', 'sewer_gate', w.level); w.shut = () => gate.shut === 1 && gate.visible === 1 && gate.way === 'shut'; w.open = () => gate.shut === 0 && gate.visible === 0 && gate.way === 'open';
  w.put(SEWER, V(7060, -15520, -304)); check('it is open at first', w.open()); w.raise('sandman_past_sewer_gate'); return w;
}
for (const [who, first, last] of [['player two', 'p2', 'p1'], ['player one', 'p1', 'p2']]) scene(`The sewer gate: ${who} is ahead`, () => {
  const w = sewer(); w.walk(w[first], PAST_GATE); w.walk(w[first], EXIT); w.raise('spawn_alcove_guys'); w.tick(1);
  check('the other one is not locked in', w.open(), `solid ${w.gate.shut}, ${w.gate.way}`); w.tick(5); check('it waits for him', w.open());
  w.walk(w[last], PAST_GATE); w.tick(1); check('it shuts behind both', w.shut(), `solid ${w.gate.shut}, ${w.gate.way}`); clean(w);
});
scene('The sewer gate: both are through', () => {
  const w = sewer(); w.walk(w.p1, PAST_GATE); w.walk(w.p2, V(7640, -15650, -304)); w.walk(w.p1, EXIT); w.raise('spawn_alcove_guys'); w.tick(1); check('it shuts as the mission wants it', w.shut() && !w.says('opens again')); clean(w);
});

// ---- the square --------------------------------------------------------------------------------------------
const SQUARE = V(14270, -12500, 0), IN_ZONE = V(14270, -12290, 0), GATE = V(14270, -12030, 0), HALL = V(14400, -11650, 0);
function square() {
  const w = level('plaza'); for (const b of [[13904, -12384, 14640, -12192], [14640, -12384, 14800, -11936], [14800, -12080, 15280, -11936]]) w.zone('courtyard_death_trigger', b);
  w.ents.courtyard_kill_player_early = w.zone('early', [14736, -13360, 15901, -11975]); const at = w.ents.player_infrontof_apartment_gate = w.zone('player_infrontof_apartment_gate', [14200, -12140, 14342, -11918]);
  w.put(SQUARE, V(14220, -12500, 0)); w.level.f.set('_effect', list([])); w.level.f.get('_effect').m.set('tank_impact_exaggerated', 1);
  for (const f of ['player_death_trigger', 'player_death_trigger', 'tank_near_miss_player', 'tank_near_miss_player']) w.start('maps/prague_plaza_script', f, w.level); w.tick(0.1); // the mission starts both twice
  w.at = at; return w;
}
for (const [who, first, last] of [['player one', 'p1', 'p2'], ['player two', 'p2', 'p1']]) scene(`The house at the square: ${who} is first`, () => {
  const w = square(); w.walk(w[first], GATE); w.tick(1); check('the other one is still outside', inside(w[last], [14000, -12600, 14600, -12400]));
  w.walk(w[last], IN_ZONE, 1); w.tick(1); check('he crosses the zone before the gate, nobody dies', !w.p1.dead && !w.facts.includes('missionfailed'), w.facts.filter(f => !/^model/.test(f)).join());
  w.walk(w[last], V(14270, -12100, 0), 1); w.walk(w[first], HALL, 1); w.tick(1); check('both are in', !w.p1.dead);
  w.walk(w.p1, GATE, 1); w.walk(w.p1, IN_ZONE, 1); w.tick(1); check('going back is deadly, as the mission has it', !!w.p1.dead); clean(w);
});
for (const [who, first, last] of [['player one', 'p1', 'p2'], ['player two', 'p2', 'p1']]) scene(`The house at the square: ${who} is first, the other one stops on the threshold`, () => {
  const w = square(); w.walk(w[first], GATE); w.walk(w[last], IN_ZONE, 1); w.walk(w[last], V(14270, -12183, 0), 1); w.tick(1);
  check('the zone still touches him, nobody dies', !w.p1.dead && !w.facts.includes('missionfailed')); w.walk(w[last], V(14270, -12100, 0), 1); w.tick(1); check('both are in', !w.p1.dead); clean(w);
});
scene('The house at the square: one is upstairs before the other is in', () => {
  const w = square(); w.walk(w.p1, GATE); w.walk(w.p1, HALL); for (const z of w.zones) if (z.f.get('targetname') === 'courtyard_death_trigger') z.gone = 1; w.raise('apart_blowup_window_2nd');
  w.walk(w.p2, IN_ZONE, 1); w.walk(w.p2, GATE, 1); w.tick(1); check('nobody dies', !w.p1.dead); clean(w);
});

// ---- the sniper on the roof -------------------------------------------------------------------------------
const FENCE = V(12066, -13800, 0), ROOF = V(12608, -12279, 0);
function courtyard() {
  const w = level('courtyard'), L = w.level.f, code = f => w.start('maps/prague_courtyard_script_code', f, w.level);
  const man = (name, at) => { const m = new Obj('actor'); m.carries = []; m.f.set('origin', at); m.f.set('health', 100); m.f.set('script_noteworthy', name); m.f.set('team', 'axis'); m.f.set('a', new Obj('struct')); w.men.push(m); return m; };
  w.ents.detect_damage_clear_stealth = w.box = new Obj('trigger'); w.box.f.set('origin', V(0, 0, 0)); w.ents.rooftop_takedown = new Obj('script_origin'); w.ents.rooftop_takedown.f.set('origin', ROOF); w.ents.prague_stop_5 = new Obj('trigger'); w.ents.prague_stop_5.f.set('origin', V(0, 0, 0));
  L.set('sandman', man('soap', V(12000, -13700, 0))); w.tree('maps/_utility').set('spawn_targetname', { ...parse('spawn_targetname( name )\n{\n    return level.friend;\n}\n').functions[0], file: 'maps/_utility' }); w.friend = man('friend', ROOF); L.set('friend', w.friend);
  w.put(FENCE, V(12110, -13800, 0)); for (const f of ['courtyard_beg_player_ignore', 'damage_trigger_clear_stealth', 'conversation_2', 'delay_flare']) code(f);
  w.raise('pre_courtyard_ally_clean_up'); w.sniper = man('rooftop_takedown_guy', V(12555, -12113, 0)); w.start('maps/prague_courtyard_script_code', 'rooftop_knife_kill', w.sniper); w.tick(6);
  // aims at him or away; a bullet to the roof crosses the box between the fence and the roof and sets it off
  w.aim = (p, on) => { const a = p.f.get('origin').v, b = ROOF.v; p.angles = V(0, on ? Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI : -90, 0); p.ads = on ? 1 : 0; };
  w.fire = () => { w.notify(w.box, 'damage', [50]); w.settle(); w.shot(w.sniper); }; return w;
}
const goesOn = w => w.flag('kill_sniper_nag_lines') === 1 && w.flag('roof_start_to_stand') === 1 && w.flag('sniper_shot') === 1;
scene('The sniper on the roof: player two aims and shoots', () => {
  const w = courtyard(); check('the mission waits', w.flag('kill_sniper_nag_lines') === 0 && w.sniper.carries.includes('weapon_binocular')); w.aim(w.p2, 1); w.tick(1); w.fire(); w.tick(8);
  check('player one does not die for it', !w.p1.dead && w.flag('can_shoot_player_courtyard') === 0); w.tick(8); check('the attack begins', goesOn(w), FLAGS.filter(n => w.flag(n)).join()); clean(w);
});
scene('The sniper on the roof: player two hits him at once, and nobody notices', () => {
  const w = courtyard(); w.shot(w.sniper); w.tick(16); check('the attack begins', goesOn(w), FLAGS.filter(n => w.flag(n)).join()); clean(w);
});
scene('The sniper on the roof: player two only aims, then player one does', () => {
  const w = courtyard(); w.aim(w.p2, 1); w.tick(1); check('his aim counts', w.flag('kill_sniper_nag_lines') === 1); w.aim(w.p1, 1); w.tick(2); check('the friend still comes', w.level.f.get('stabbed') === 1 && w.level.f.get('attacker') === w.friend); w.tick(12); check('the attack begins', goesOn(w) && !w.p1.dead); clean(w);
});
scene('The sniper on the roof: player one aims, as alone', () => {
  const w = courtyard(); w.aim(w.p2, 0); w.aim(w.p1, 1); w.tick(2); check('the friend comes, nothing of ours', w.level.f.get('stabbed') === 1 && !w.says('has the sniper')); w.tick(14); check('the attack begins', goesOn(w) && !w.p1.dead); clean(w);
});
scene('The sniper on the roof: a glance is not enough, and a hasty shot is discovered', () => {
  const w = courtyard(); w.aim(w.p2, 1); w.tick(0.3); w.aim(w.p2, 0); w.tick(1); check('a glance does not count', w.flag('kill_sniper_nag_lines') === 0); w.fire(); w.tick(8); check('as alone: player one dies', !!w.p1.dead); clean(w);
});

// ---- the street before the church --------------------------------------------------------------------------
const revive = (w, p, by) => { by.f.set('origin', V(...p.f.get('origin').v.map((c, i) => c + (i === 0 ? 40 : 0)))); const prompt = w.spawned.find(o => o.link === p); by.use = 1; w.notify(prompt, 'trigger', [by]); w.settle(); w.tick(3); by.use = 0; };
const STREET = V(20309, -7069, 0), AHEAD = V(22049, -5872, 0);
// Five cars, each made from a thing of the same name. They come up behind Soap once he runs on to the church.
function church(cars) {
  const w = level('church'), L = w.level.f, soap = new Obj('actor'), node = (name, target) => { const n = w.ents[name] = new Obj('script_origin'); n.f.set('origin', STREET); n.f.set('angles', V(0, 0, 0)); if (target) n.f.set('target', target); return n; };
  soap.f.set('origin', STREET); soap.f.set('health', 100); soap.f.set('animname', 'delta'); L.set('sandman', soap); L.set('scr_anim', new T.Arr()); L.get('scr_anim').m.set('delta', new T.Arr()); L.get('scr_anim').m.get('delta').m.set('hunted_pronehide_jumpback', new Obj('animation'));
  for (const n of ['church_run_drop', 'church_run_drop_jumpback', 'enter_church_path_two']) node(n); node('pre_enter_church_path', 'the_next'); const next = node('the_next');
  for (const at of cars) { const made = new Obj('script_vehicle'), from = new Obj('script_vehicle'); from.makes = 1; from.f.set('last_spawned_vehicle', made); for (const o of [made, from]) { o.f.set('origin', at); o.f.set('code_classname', 'script_vehicle'); o.f.set('script_noteworthy', 'back_up_vehicle'); w.cars.push(o); } }
  w.put(STREET, V(20360, -7069, 0)); for (const f of ['church_drop', 'soap_jump_back', 'church_street_clear']) w.raise(f); w.start('maps/prague_church_script', 'church_run_two', w.level);
  w.downs = 0; const n = w.notify; w.notify = function (o, name, a) { if (o === w.p1 && name === 'player_downed') w.downs++; return n.call(this, o, name, a); };
  w.runs = () => { for (let i = 0; i < 400 && !w.flag('ai_run_into_the_church_from_outside'); i++) { w.notify(next, 'trigger', [soap]); w.settle(); w.tick(0.05); } check('(Soap runs on)', w.flag('ai_run_into_the_church_from_outside') === 1); }; return w;
}
const FAR = V(19836, -4020, 0), NEAR = V(20758, -6847, 0);
scene('The church street: the cars catch player one', () => {
  const w = church([FAR, FAR, FAR, NEAR, NEAR]); w.runs(); w.tick(1.9); check('not before the mission looks for them', !w.hits.length); w.tick(0.5); check('he goes down, as the mission wants it', w.down(w.p1) && !w.p1.dead && w.hits.includes('1: 70'), w.hits.join());
  w.tick(2); revive(w, w.p1, w.p2); w.tick(1); check('he is helped up', !w.down(w.p1)); w.hits.length = 0; w.tick(15); check('and it is over', !w.hits.length && !w.down(w.p1) && w.downs === 1, `${w.hits.length} hits, ${w.downs} times down`);
  for (const c of w.cars) c.f.set('origin', NEAR); w.tick(5); check('also when another car comes by', !w.hits.length && w.downs === 1, `${w.hits.length} hits, ${w.downs} times down`); clean(w);
});
scene('The church street: a car comes to him later', () => {
  const w = church([FAR]); w.runs(); w.tick(6); check('far away it does nothing', !w.hits.length && !w.down(w.p1)); for (const c of w.cars) c.f.set('origin', NEAR); w.tick(0.3); check('near him it does', w.down(w.p1)); clean(w);
});
scene('The church street: player one is ahead, player two is not', () => {
  const w = church([NEAR]); w.p1.f.set('origin', AHEAD); w.runs(); w.tick(8); check('nobody is hurt, as before', !w.hits.length && !w.down(w.p1) && !w.down(w.p2), w.hits.join()); clean(w);
});

// ---- forbidden places --------------------------------------------------------------------------------------
const HURTS = [20228, -6824, 21189, -5813], KILLS = [19921, -6497, 21239, -5466], SIDE = V(20700, -6700, 0), DEEP = V(20700, -5600, 0);
function side() {
  const w = level('church', 0, w => { w.zone('damage_trigger', HURTS); const z = w.zone('death_trigger', KILLS); z.f.set('script_delay', 1); w.later = w.zone('death_trigger', [12000, -14190, 12229, -14091]); w.later.f.set('script_noteworthy', 'long_convoy_death'); });
  w.start('maps/_util_carlos', 'init_common_triggers', w.level); for (const z of w.engine.getentarray(null, 'damage_trigger', 'targetname').m.values()) w.start('maps/_util_carlos', 'damage_trigger', z); // as the mission does after _load
  w.start('common_scripts/utility', 'trigger_off', w.later); w.put(STREET, V(20360, -7069, 0)); return w;
}
for (const [who, there, other, n, m] of [['player two', 'p2', 'p1', 2, 1], ['player one', 'p1', 'p2', 1, 2]]) {
  scene(`The side street: ${who} walks into the zone that hurts`, () => {
    const w = side(); w.walk(w[there], SIDE, 1); w.tick(1.5); check('it hurts him', w.hits.includes(n + ': 50') && w.down(w[there]), w.hits.join()); check('and not the other one', !w.hits.some(h => h[0] === String(m)) && !w.down(w[other]), w.hits.join());
    w.hits.length = 0; w.tick(3); check('nothing more while he is down', !w.hits.length && !w[there].dead); w[there].f.set('origin', STREET); revive(w, w[there], w[other]); w.tick(5); check('back in the street he is well', !w.down(w[there]) && !w.hits.length); clean(w);
  });
  scene(`The side street: ${who} walks on into the zone that kills`, () => {
    const w = side(); w[there].f.set('origin', DEEP); w.tick(0.8); check('a second to turn round', !w[there].dead); w.tick(0.5); check('it kills him, not the other one', w[there].dead && !w[other].dead); check('and says who', w.level.f.get('cw3').f.get('over') === 1 && w.p1.f.get('cw3_says') === `Player ${n === 1 ? 'one' : 'two'} is dead.`, w.p1.f.get('cw3_says')); clean(w);
  });
}
for (const [who, there, other, m] of [['player two', 'p2', 'p1', 1], ['player one', 'p1', 'p2', 2]]) scene(`The side street: ${who} lies in the zone that hurts, the other one comes for him`, () => {
  const w = side(); w.walk(w[there], SIDE, 1); w.tick(1.5); check('(he is down)', w.down(w[there])); w.hits.length = 0;
  w.walk(w[other], V(20740, -6700, 0), 2); w.tick(3); check('who comes to help is not hurt', !w.hits.length && !w.down(w[other]), w.hits.join());
  revive(w, w[there], w[other]); check('he helps him up', !w.down(w[there])); w.tick(1.1); check('then the zone hurts again who stays', w.hits.includes(m + ': 50'), w.hits.join()); clean(w);
});
scene('The side street: both are in it', () => {
  const w = side(); w.p1.f.set('origin', SIDE); w.p2.f.set('origin', V(20760, -6700, 0)); w.tick(0.2); check('it hurts both', w.hits.includes('1: 50') && w.hits.includes('2: 50'), w.hits.join()); clean(w);
});
scene('A zone the mission switches on later', () => {
  const w = side(), there = V(12100, -14140, 0); w.put(V(12100, -14300, 0), there); w.tick(1); check('off it does nothing', !w.p2.dead && w.later.f.get('script_noteworthy') === 'long_convoy_death');
  w.start('common_scripts/utility', 'trigger_on', w.later); w.tick(0.2); check('on it kills who is there', w.p2.dead && !w.p1.dead); clean(w);
});
done();
