'use strict';
// Eye of the Storm (prague) with player two ahead or behind: the places where the mission counts on one man. The mission's own functions run
// here (maps/prague_code, prague_plaza_script, prague_courtyard_script_code), with its zones, its gate and its sniper where they are in the map.
const T = require('../standin.js'), { parse, Obj, V, trees, list, label, check, scene, clean, done } = T;
T.zones.push('prague.ff', 'sp_prague.ff');
// What only shows or sounds: the actors get to their places at once, nobody speaks.
trees.set('maps/_anim', parse(`anim_reach_solo( who, what )\n{\n    wait 1;\n    who.origin = self.origin;\n}\nanim_loop_solo( who, what )\n{\n}\nanim_single( who, what )\n{\n    level.stabbed = 1;\n}\n`));
trees.set('maps/_weather', parse('lightningflash( a, b )\n{\n}\n'));
trees.set('maps/_util_carlos', parse('interrupt_anim_on_alert_or_damage( who )\n{\n}\n'));
const SILENT = parse(['dialogue_queue( line )', 'radio_dialogue( line )', 'radio_dialogue_interupt( line )'].map(f => f + '\n{\n    wait 1.5;\n}\n').join('') +
  ['radio_dialogue_stop()', 'music_stop( time )', 'enable_cqbwalk()', 'gun_remove()', 'gun_recall()', 'deletable_magic_bullet_shield()', 'spawn_failed()', 'clear_run_anim()'].map(f => f + '\n{\n}\n').join(''));
const NO_SPAWNER = parse('killspawner( number )\n{\n}\n').functions[0];

const FLAGS = ['start_sewers', 'player_out_of_water', '_stealth_spotted', 'spawn_alcove_guys', 'sandman_past_sewer_gate', 'pre_courtyard_ally_clean_up', 'can_shoot_player_courtyard', 'courtyard_player_moving_too_fast', 'kill_sniper_nag_lines', 'roof_start_to_stand', 'roof_all_standing', 'courtyard_combat_start', 'courtyard_air_drop', 'sniper_shot', 'fire_flare', 'sandman_announce_spotted', 'apart_blowup_window_2nd', 'start_apartments', 'start_apartment_fight', 'btr_dead_now', 'player_take_out_btr', 'player_has_rpg'];
const inside = (p, [x0, y0, x1, y1], more = 0) => { const [x, y] = p.f.get('origin').v; return x > x0 - more && x < x1 + more && y > y0 - more && y < y1 + more; };
const WIDE = 15; // a zone notices a player as soon as any part of him is in it, and he is 30 wide

function level(start, height = 0) {
  const w = T.playedGame({ script: 'sp_prague', template: 'prague', start, mission: w => {
    const E = w.engine; w.zones = []; w.men = [];
    w.floor = () => height;
    Object.assign(E, {
      solid(s) { s.shut = 1; }, notsolid(s) { s.shut = 0; }, connectpaths(s) { s.way = 'open'; }, disconnectpaths(s) { s.way = 'shut'; },
      getentarray: (_, v, k) => list(k === 'classname' && v === 'player' ? [w.p1, w.p2] : k === 'targetname' ? w.zones.filter(z => z.name === v && !z.gone) : []),
      getaispeciesarray: () => list(w.men.filter(m => !m.gone && !m.dead)), getaiarray: () => list(w.men.filter(m => !m.gone && !m.dead)), isai: (_, o) => +(o && o.kind === 'actor'),
      attach(s, m) { if (s.kind === 'actor') s.carries.push(m); else s.model += '+' + m; }, getattachsize: s => s.carries.length, getattachmodelname: (s, i) => s.carries[i],
      playerads: s => s.ads || 0, adsbuttonpressed: s => +!!s.ads, vectortoangles: (_, v) => V(0, Math.atan2(v.v[1], v.v[0]) * 180 / Math.PI, 0), vectordot: (_, a, b) => a.v.reduce((n, x, i) => n + x * b.v[i], 0),
      bullettrace: () => { const r = new T.Arr(); r.m.set('fraction', 1); return r; }, earthquake() { }, playfx() { }, dodamage(s, n) { if (s.kind === 'player') w.hurt(s); else w.shot(s); }, istouching: () => 0, getcurrentprimaryweapon: s => s.held, shellshock() { },
    });
    for (const n of FLAGS) w.start('common_scripts/utility', 'flag_init', w.level, [n]);
    w.zone = (name, box) => { const z = new Obj('trigger'); z.name = name; z.box = box; z.f.set('origin', V(0, 0, 0)); w.zones.push(z); return z; };
    for (const f of SILENT.functions) w.tree('maps/_utility').set(label(f.name), { ...f, file: 'maps/_utility' });
    w.tree('maps/_spawner').set('killspawner', { ...NO_SPAWNER, file: 'maps/_spawner' });
    w.gate = w.ents.sewer_gate = new Obj('script_brushmodel'); w.ents.player_at_sewer_exit = w.zone('exit', [7716, -16891, 7767, -16761]);
    w.thread(w.fn('maps/_cw3_prague', 'main'), w.level, []);
  } });
  w.start('maps/_stealth', 'main', w.level);
  const move = w.move; w.move = () => { move(); for (const z of w.zones) if (!z.gone && z.f.get('origin').v[2] > -5000) for (const p of [w.p1, w.p2]) if (!p.dead && inside(p, z.box, WIDE)) w.notify(z, 'trigger', [p]); };
  w.raise = n => w.start('common_scripts/utility', 'flag_set', w.level, [n]);
  w.put = (a, b) => { w.p1.f.set('origin', a); w.tick(0.2); w.p2.f.set('origin', b); w.tick(0.2); };
  w.walk = (p, to, seconds = 2) => { const from = p.f.get('origin').v, n = seconds * 20; for (let i = 1; i <= n; i++) { p.f.set('origin', V(...from.map((x, k) => x + (to.v[k] - x) * i / n))); w.tick(0.05); } };
  w.says = t => w.log.some(l => l.includes(t)); w.shot = m => { if (m.dead) return; m.dead = 1; m.f.set('health', 0); w.notify(m, 'death', []); w.settle(); };
  w.tick(1.2); w.move2(); return w;
}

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
  const w = square(); w.walk(w.p1, GATE); w.walk(w.p1, HALL); for (const z of w.zones) if (z.name === 'courtyard_death_trigger') z.gone = 1; w.raise('apart_blowup_window_2nd');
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
done();
