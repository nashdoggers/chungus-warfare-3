'use strict';
// Back on the Grid and Scorched Earth: scenes of player one in which player two walks about. The mission's own functions play (maps/warlord_code,
// maps/berlin_code), with the places from the map and the lengths of the real animations. What they call for sound, picture, soldiers and
// vehicles is left out or a stand-in.
const T = require('../standin.js'), { Obj, Arr, V, list, text, d, parse, playedGame, check, scene, clean, stage, sees } = T;
T.zones.push('warlord.ff', 'sp_warlord.ff', 'berlin.ff', 'sp_berlin.ff');

const FLAGS = { warlord: ['play_river_dialogue', 'river_allies_stand', 'river_dialogue', 'player_show_gun', 'obj_first_follow_price', 'church_breach_complete', 'obj_breach_warlord_room', 'obj_breach_warlord_room_started', 'breach_starting', 'warlord_standoff_complete', 'warlord_protect', 'cleanupcrew_dialogue', 'confrontation_vo_finished'],
  berlin: ['start_intro_fade_2_white', 'intro_start_on_path', 'player_unloaded_from_intro_flight', 'a10_interface_enabled', 'player_interacting_with_wounded_lonestar', 'ambush_after_building_collapse_start', 'aftermath_se_complete', 'is_intro', 'not_intro', 'intro_sequence_complete', 'game_saving', 'sandman_start_aftermath', 'player_near_ceiling_collapse', 'player_at_ceiling_collapse', 'lone_star_at_ceiling_collapse', 'ceiling_collapse_complete', 'intro_lone_star_facial_anim_complete'] };
const NOTHING = { warlord: { 'maps/warlord_fx': 'intro_player_drips_vfx water_emerge_vfx church_breach_vfx hyena_attack_fx hyena_death_fx', 'maps/_shg_common': 'multiple_dialogue_queue', 'maps/warlord_code': 'play_warlord_ending wait_for_warlord_ending switch_blurry_rotors', 'maps/warlord_utility': 'kill_no_react',
    'maps/_utility': 'activate_trigger_with_targetname disable_heat_behavior autosave_by_name magic_bullet_shield stop_magic_bullet_shield set_battlechatter disable_long_death blend_dof enable_ai_color_dontmove nextmission' },
  berlin: { 'maps/berlin_code': 'clean_up_parkway low_res_shadow_fix stop_shell_shock_wrapper blur_overlay heartbeat_rumble heartbeat_rumble_off sandman_aftermath_anim player_swivel_blur clean_up_building_collapse_ambient incoming_artillery handle_first_artillery_shot_rumble artillery_ambush artillery_ambush_hurt_player', 'maps/berlin_fx': 'falling_dust_player_hand' } };
const quiet = parse('nothing( a, b, c, d, e )\n{\n}\n').functions[0], soldier = parse('spawn_ai( a, b )\n{\n    man = spawn( "script_model", self.origin );\n    man.health = 100;\n    return man;\n}\n').functions[0], vehicle = parse('spawn_vehicle_from_targetname( a )\n{\n    return spawn( "script_model", ( 0, 0, 0 ) );\n}\n').functions[0];
const at = (w, p, ...xyz) => p.f.set('origin', V(...xyz)), apart = w => d(w.org(w.p1), w.org(w.p2));

function level(map, start, { before, ours = 1 } = {}) {
  const w = playedGame({ template: map, script: map, start, prepare: x => {
    stage(x); const E = x.engine, L = x.level.f, ents = E.getentarray; x.zones = [];
    x.zone = (name, cls, o, box) => { const z = new Obj('trigger'); z.f.set('origin', V(...o)); z.f.set('classname', cls); if (name) z.f.set('targetname', name); z.at = o; z.box = box; z.hits = 0; x.zones.push(z); if (name) x.ents[name] = z; return z; };
    Object.assign(E, { getvelocity: () => V(0, 0, 0), issp: () => 1, setsaveddvar() { }, getaispeciesarray: () => new Arr(), isai: () => 0, issentient: () => 0, iswaitingonsound: () => 0,
      getentarray: (_, v, k) => { const mine = x.zones.concat(x.goons || []).filter(o => o.f.get(k) === v); return mine.length ? list(mine) : ents(_, v, k); },
      disableoffhandweapons(s) { s.grenades = 0; }, enableoffhandweapons(s) { s.grenades = 1; }, allowmelee(s, v) { s.knife = v; }, meleebuttonpressed: s => s.stabs || 0, switchtoweaponimmediate: E.switchtoweapon, isthrowinggrenade: () => 0, isreloading: () => 0,
      moveto: (s, o) => { s.f.set('origin', o); }, rotateto: () => undefined });
    const make = E.spawn; E.spawn = (...a) => { const o = make(...a); o.f.set('code_classname', a[1]); return o; };
    x.anim.f.set('notetracks', new Arr()); x.start('maps/_anim', 'init', x.level);
    const names = new Arr(); names.m.set('targetname', new Arr()); L.set('struct_class_names', names);
    x.mark = (name, o, yaw) => { const s = new Obj('struct'); s.f.set('origin', V(...o)); s.f.set('angles', V(0, yaw, 0)); names.m.get('targetname').m.set(name, list([s])); };
    if (before) before(x);
  }, mission: x => {
    for (const f of FLAGS[map]) x.start('common_scripts/utility', 'flag_init', x.level, [f]);
    x.level.f.set('hint_binding_map', new Arr()); x.dvars.set('a10_strike_controls', 'points'); if (ours) x.start('maps/_cw3_' + map, 'main', x.level);
  } });
  for (const p of [w.p1, w.p2]) for (const n of ['player_has_red_flashing_overlay']) w.start('maps/_utility', 'ent_flag_init', p, [n]);
  w.start('common_scripts/utility', 'flag_init', w.level, ['_radiation_poisoning']); // the two things a checkpoint asks for
  for (const file in NOTHING[map]) for (const n of NOTHING[map][file].split(' ')) w.tree(file).set(n, { ...quiet, file });
  w.tree('maps/_audio').set('aud_send_msg', { ...quiet, file: 'maps/_audio' }); if (map === 'warlord') w.tree('maps/warlord_stealth').set('stealth_warlord', { ...quiet, file: 'maps/warlord_stealth' });
  w.raise = f => { w.start('common_scripts/utility', 'flag_set', w.level, [f]); }; w.said = re => w.log.filter(l => re.test(l)).length;
  w.code = (name, ...a) => w.start(`maps/${map}_code`, name, w.level, a);
  w.rig = (name = 'player_rig') => w.models.find(m => !m.gone && m.f.get('animname') === name);
  // The game wakes the scripts for the end of one animation before it tells the next: two ends in one step are two calls.
  const say = w.notify, each = function (...a) { w.notify = say; say.apply(w, a); w.settle(); w.notify = each; };
  const move = w.move; w.move = () => { w.notify = each; move(); w.notify = say; for (const z of w.zones) for (const p of [w.p1, w.p2]) { const a = w.org(p).v, o = w.org(z).v; if (z.box && [0, 1, 2].every(i => a[i] + [15, 15, 70][i] >= z.box[i] + o[i] - z.at[i] && a[i] - [15, 15, 0][i] <= z.box[i + 3] + o[i] - z.at[i])) { z.hits++; w.notify(z, 'trigger', [p]); } } };
  w.may_save = () => w.ask('maps/_cw3', 'may_be_saved', w.p2) !== 0;
  return w;
}
// What has to hold in every step of such a scene
const watch = (w, mortal) => { const wrong = new Set(); return { wrong, step: () => { const p = w.p2; if (!p.safe && mortal-- > 0) return; for (const [k, v] of Object.entries({ tied: p.link, frozen: p.frozen, 'has his gun': p.armed, 'has his knife': p.knife !== 0, 'has grenades': p.grenades !== 0, 'can be hurt': !p.safe, 'enemies see him': p.f.get('ignoreme') !== 1, 'player one does not see him': !sees(w.p1, p) || !p.visible, 'player one can be hurt': !w.p1.safe })) if (v) wrong.add(k); } }; };
const holds = (w, seconds, what = 'he walks about unarmed and safe, unseen by enemies, and player one sees him, in every step', mortal = 0) => { const s = watch(w, mortal); w.tick(seconds, s.step); check(what, !s.wrong.size, [...s.wrong].join(', ')); };
const ordinary = (w, what = 'then he is an ordinary player again', safe) => { const p = w.p2, wrong = Object.entries({ tied: p.link, frozen: p.frozen, unarmed: !p.armed || p.held === 'none', 'no knife': p.knife === 0, 'no grenades': p.grenades === 0, [safe ? 'mortal' : 'safe']: !!p.safe !== !!safe, 'enemies overlook him': p.f.get('ignoreme'), 'not seen': !sees(w.p1, p) || !p.visible, 'no crouching': p.crouch === 0 || p.prone === 0,
  'marks left': ['cw3_own_way', 'cw3_turn', 'cw3_held', 'cw3_ride', 'is_flying_missile'].some(k => p.f.has(k)) || w.level.f.has('cw3_walks') || w.level.f.has('cw3_turn') }).filter(([, v]) => v).map(([k]) => k); check(what, !wrong.length, wrong.join(', ')); };
// What player one goes through: the same with and without our file
const course = p => [p.link ? 'tied to ' + (p.link.f.get('animname') || 'the way there') : 'free', p.armed ? p.held : 'no gun', p.frozen, p.dead || 0, text(p.f.get('origin'))].join(' ');
const differs = (a, b) => { const i = a.findIndex((x, k) => x !== b[k]); return i < 0 && a.length === b.length ? '' : `step ${i} of ${a.length}: ${a[i]} / ${b[i]}`; };
// A line on his screen, and nothing on player one's
const told = (w, p = w.p2) => { const l = p.f.get('cw3_line'); return !!l && !l.gone && /walk around/.test(l.text || ''); };

// ---- Back on the Grid: out of the water -------------------------------------------------------------------
const BED = -168, river = o => {
  const w = level('warlord', 'start_stealth_intro', { ...o, before: x => {
    x.floor = p => (p.v[1] < -5000 ? 0 : BED); at(x, x.p1, 1073.4, -3570.1, -106); at(x, x.p2, 1073.4, -3570.1, -106);
    const tie = x.engine.playerlinktodelta; x.engine.playerlinktodelta = (p, ...a) => { const was = p.f.get('origin'); tie(p, ...a); p.f.set('origin', was); p.late ??= 1; }; // the game pulls him there later
    x.mark('org_intro', [1057.5, -3554, BED], 90); const on = { from: [24, -20, 0], to: [24, -20, 0] };
    x.act('player_rig', 'water_emerge', { seconds: 21.1, ...on }, 'viewhands_player_yuri'); x.act('sniper_rifle', 'water_emerge', { seconds: 21.1, ...on }, 'viewmodel_m14ebr');
    for (const n of ['price', 'soap']) { const y = n === 'price' ? 11 : -46; x.act(n, 'water_crouch_idle', { seconds: 4, from: [64, y, 0], repeats: 1 }); x.act(n, 'water_emerge', { seconds: 28, from: [64, y, 0] }); const m = x.engine.spawn(null, 'script_model', V(1121, -3554 + y, BED)); m.f.set('animname', n); x.level.f.set(n, m); }
    x.cut = 0; const stop = x.engine.stopanimscripted; x.engine.stopanimscripted = s => { x.cut++; stop(s); };
    x.zone('interrupt_intro_anim_trigger', 'trigger_multiple', [1140, -3596, -100], [1120, -3736, -168, 1160, -3456, -32]); x.goes = x.zone(null, 'trigger_multiple', [1248, -3584, -80], [1208, -3832, -160, 1288, -3336, 0]); x.other = x.zone(null, 'trigger_multiple', [1648, -3584, -80], [1640, -3700, -168, 1700, -3400, 0]);
  } });
  const move = w.move; w.move = () => { const was = w.org(w.p1); move(); if (w.p1.link && w.p1.late-- > 0) w.p1.f.set('origin', was); };
  w.code('play_ally_intro'); w.starts = () => { w.tick(2); w.raise('river_allies_stand'); }; w.gun = () => w.raise('player_show_gun'); return w;
};
scene('Out of the water: player two walks about, and player one sees him', () => {
  const w = river(), { p1, p2 } = w; w.tick(0.1); check('the mission holds player one', p1.link === w.rig() && p1.frozen); w.tick(0.3); check('player two is beside him on the river bed at once, free', !p2.link && !p2.frozen && apart(w) > 30 && apart(w) < 100 && w.org(p2).v[2] === BED, text(w.org(p2)));
  check('upright, as player one: lying he would be under water', p2.crouch === 0 && p2.prone === 0); check('no line on the black screen', !told(w)); w.raise('river_allies_stand'); w.move2(); holds(w, 5); check('then a line on his screen alone', told(w) && !told(w, p1)); 
  const seen = n => [sees(p1, w.rig(n)), sees(p2, w.rig(n))].join(); check('he does not see the loose hands and the rifle, player one does', seen('player_rig') === 'true,false' && seen('sniper_rifle') === 'true,false', seen('player_rig') + ' ' + seen('sniper_rifle')); w.engine.show(w.rig()); w.tick(0.3); check('also after the mission has shown them to all', seen('player_rig') === 'true,false');
  const cut = w.cut; w.tick(5); check('the line goes', !told(w)); check('no checkpoint now', !w.may_save()); const n = w.models.filter(m => m.f.get('animname') === 'price')[0];
  at(w, p2, 1140, -3560, BED); w.tick(1); check('between Price and Soap: nobody breaks off how they get up', w.cut === cut && n.play.speed === 1, `${w.cut - cut} ${n.play.speed}`); at(w, p2, 1240, -3580, BED); w.tick(1); check('further ahead: they are not sent on', w.zones[0].hits === 0 && w.goes.hits === 0 && d(w.org(p2), V(1240, -3580, BED)) < 1, w.goes.hits); check('only these two zones are off', !w.other.f.has('trigger_off'));
  let far = 0; for (let i = 0; i < 40; i++) { const [x, y, z] = w.org(p2).v; at(w, p2, x + 14, y, z); w.tick(0.05, () => { far = Math.max(far, apart(w)); }); } check('at 250 he comes to a wall, step by step', far < 266 && w.org(p2).v[0] > 1300, `${far} ${text(w.org(p2))}`); const [x, y] = w.org(p2).v;
  at(w, p2, x, y, BED + 30); w.tick(0.05); at(w, p2, x + 60, y, BED + 30); w.tick(0.05); check('no jump over it, and he does not hang in the air', w.org(p2).v[2] === BED && apart(w) <= 250, text(w.org(p2)));
  at(w, p2, 1200, -3600, BED); w.tick(8); check('player one is still held, also when his hands are gone', p1.frozen && !w.rig() && !p2.armed); w.gun(); const here = text(w.org(p2)); w.tick(0.1); check('player one is free', !p1.link && !p1.frozen && p1.armed); w.tick(1); check('player two stays where he is', text(w.org(p2)) === here, here + ' / ' + text(w.org(p2))); ordinary(w); check('both can be hurt again', !p1.safe);
  check('a checkpoint is possible again', w.may_save()); at(w, p2, 1240, -3580, BED); w.tick(0.2); check('and now the zone counts', w.goes.hits > 0); check('nobody was put anywhere twice', w.said(/next to player one/) === 0); clean(w);
});
scene('Out of the water: the same for player one as without our file', () => {
  const run = ours => { const w = river({ ours }), steps = []; const each = () => steps.push(course(w.p1)); w.tick(2, each); w.raise('river_allies_stand'); w.tick(23, each); w.raise('player_show_gun'); w.tick(1, each); return steps; }, a = run(1), b = run(0); check('tied, moved and let go in the same steps', !differs(a, b), differs(a, b));
});
scene('A later start point: nothing of it', () => {
  const w = level('warlord', 'start_log_encounter', { before: x => { x.zone('interrupt_intro_anim_trigger', 'trigger_multiple', [1140, -3596, -100], null); } }); w.tick(3); check('he is beside player one, armed', !w.p2.link && apart(w) < 130 && w.p2.armed && !w.said(/walks about/)); clean(w);
});

// ---- Back on the Grid: the last door ----------------------------------------------------------------------
const ROOM = 937, church = o => {
  const w = level('warlord', 'start_confrontation', { ...o, before: x => {
    x.floor = () => ROOM; at(x, x.p1, 3276, 8684, ROOM); x.mark('org_warlord_standoff', [3191, 8680, ROOM], 0); x.level.f.set('confrontation_weapon', 'usp');
    const start = { seconds: 3.3, from: [60, 31, 0], to: [-11, -88, 0] }, end = { seconds: 5.7, from: [-11, -88, 0], to: [11, -93, 0] }; x.act('player_rig', 'warlord_standoff_new', start, 'viewhands_player_yuri'); x.act('player_legs', 'warlord_standoff_new', start, 'viewlegs_generic');
    x.act('player_rig', 'warlord_standoff_loop', { seconds: 3, from: [-11, -88, 0], repeats: 1 }); x.act('player_rig', 'warlord_standoff_end', end); x.act('beretta', 'warlord_standoff_end', { seconds: 5.7 }, 'weapon_beretta');
    for (const [n, s] of [['dog', ['new', 'loop', 'end']], ['warlord', ['new']], ['price', ['new']]]) for (const k of s) x.act(n, 'warlord_standoff_' + k, { seconds: k === 'new' ? 3.5 : k === 'loop' ? 3 : 5.7, repeats: k === 'loop' });
    x.act('crate', 'warlord_ending', { seconds: 26 }, 'crate'); x.act('mi17', 'mi17_idle', { seconds: 5, repeats: 1 }); x.act('pallet', 'pallet_idle', { seconds: 5, repeats: 1 }, 'pallet');
    for (const n of ['price', 'soap']) { const m = x.engine.spawn(null, 'script_model', V(3318, 8622, ROOM)); m.f.set('animname', n); x.level.f.set(n, m); }
    x.zone('trig_warlord_breach', 'trigger_use', [3226, 8653, 973], null); for (const n of ['warlord', 'warlord_hyena']) { const s = new Obj('spawner'); s.f.set('origin', V(3137, 8451, ROOM)); x.ents[n] = s; }
    x.goons = [[2866, 8332], [2909, 8421]].map(a => { const s = new Obj('spawner'); s.f.set('targetname', 'standoff_goons'); s.f.set('origin', V(...a, ROOM)); return s; });
  } });
  w.tree('maps/_utility').set('spawn_ai', { ...soldier, file: 'maps/_utility' }); w.tree('maps/_vehicle').set('spawn_vehicle_from_targetname', { ...vehicle, file: 'maps/_vehicle' }); w.tree('maps/_anim').set('anim_reach_solo', { ...quiet, file: 'maps/_anim' });
  w.code('warlord_confrontation'); w.raise('church_breach_complete'); w.tick(1); w.move2(); w.tick(0.5); w.opens = () => { w.notify(w.ents.trig_warlord_breach, 'trigger', [w.p1]); w.settle(); }; return w;
};
scene('The last door: player two walks about, and player one sees him', () => {
  const w = church(), { p1, p2 } = w; at(w, p2, 3330, 8760, ROOM); w.tick(0.5); ordinary(w, '(before it he has his gun)'); w.opens(); w.tick(0.05); check('his gun and his knife are away and nobody can hurt him before the door is open', !p2.armed && p2.knife === 0 && p2.grenades === 0 && p2.safe === 1); check('told at once', told(w));
  w.tick(0.5); holds(w, 5); check('he stays where he was', d(w.org(p2), V(3330, 8760, ROOM)) < 1, text(w.org(p2))); check('player one is in it', p1.link === w.rig());
  const seen = n => [sees(p1, w.rig(n)), sees(p2, w.rig(n))].join(); check('he does not see the loose arms and legs, player one does', seen('player_rig') === 'true,false' && seen('player_legs') === 'true,false', seen('player_rig') + ' ' + seen('player_legs')); check('no checkpoint now', !w.may_save());
  at(w, p2, 3000, 8500, ROOM); p2.stabs = 1; holds(w, 1, 'out in the yard as well'); check('his knife key does not count', !w.flag('warlord_standoff_complete') && d(w.org(p2), V(3000, 8500, ROOM)) < 1); p2.stabs = 0;
  const [x0] = w.org(p2).v; for (let i = 0; i < 40; i++) { const [x, y, z] = w.org(p2).v; at(w, p2, x - 14, y, z); w.tick(0.05); } check('not further than 300 from player one: the two soldiers are beyond', apart(w) <= 300 && w.org(p2).v[0] > 2890 && w.org(p2).v[0] < x0, text(w.org(p2)));
  p1.stabs = 1; w.tick(0.1); p1.stabs = 0; check('player one\'s does', w.flag('warlord_standoff_complete') === 1); holds(w, 5); check('and not the pistol', seen('beretta') === 'true,false', seen('beretta')); const here = text(w.org(p2)); w.tick(1.5); check('player one is free', !p1.link && w.flag('warlord_protect') === 1 && !w.rig()); check('player two stays where he is', text(w.org(p2)) === here, text(w.org(p2))); w.tick(1); ordinary(w); check('both can be hurt again', !p1.safe); clean(w);
});
scene('The last door: player one is taken away from player two', () => {
  const w = church(), { p2 } = w; at(w, p2, 3486, 8890, ROOM); w.tick(0.5); w.opens(); w.tick(4); const was = apart(w); check('(further than the wall by now)', was > 330 && w.org(p2).v[0] === 3486, was); for (let i = 0; i < 12; i++) { const [x, y, z] = w.org(p2).v; at(w, p2, x - 10, y - 10, z); w.tick(0.05); } check('he can follow', apart(w) < was - 100, apart(w)); clean(w);
});
scene('The last door while player two is far away, and down', () => {
  let w = church(); at(w, w.p2, 4100, 9000, ROOM); w.tick(0.2); w.opens(); w.tick(0.7); check('he is brought to it', apart(w) > 30 && apart(w) < 120, text(w.org(w.p2))); clean(w);
  w = church(); at(w, w.p2, 3330, 8760, ROOM); w.tick(2); w.hurt(w.p2); w.tick(1); check('(he is down)', w.down(w.p2), `${w.p2.safe} ${w.p2.shield} ${w.p2.dead}`); w.opens(); w.tick(0.3); check('he gets up', !w.down(w.p2)); holds(w, 3, 'then all as if he had stood, but for one step: a second later the game makes him mortal', 1); w.tick(3); w.p1.stabs = 1; w.tick(0.1); w.p1.stabs = 0; w.tick(8); check('(player one is free)', !w.p1.link && w.flag('warlord_protect') === 1); ordinary(w, 'and afterwards the enemies see him again'); clean(w);
});
scene('The last door: player two opens it, player one is far behind', () => {
  const w = church(), { p1, p2 } = w, pull = w.engine.playerlinktoblend; let late; at(w, p1, 3900, 8900, ROOM); w.tick(0.5); at(w, p2, 3280, 8690, ROOM); w.tick(0.3); w.engine.playerlinktoblend = (...a) => { late = () => pull(...a); };
  w.opens(); w.tick(0.35); check('at once: no gun, nobody can hurt him, still at the door', !p2.armed && p2.knife === 0 && p2.safe === 1 && w.org(p2).v[0] === 3280, text(w.org(p2))); check('(player one is pulled there)', !!late); late(); w.engine.playerlinktoblend = pull; w.tick(0.5);
  check('he was not put back to where player one came from', w.org(p2).v[0] < 3400 && apart(w) < 300, text(w.org(p2))); check('told', told(w)); holds(w, 2); clean(w);
});
scene('The last door: player one does nothing', () => { const w = church(); at(w, w.p2, 3330, 8760, ROOM); w.opens(); w.tick(14); check('after 10 seconds he is dead, as alone, and both start again', w.p1.dead === 1 && !!w.level.f.get('cw3').f.get('over')); });
scene('The last door: the same for player one as without our file', () => {
  const run = ours => { const w = church({ ours }), steps = [], each = () => steps.push(course(w.p1)); at(w, w.p2, 3330, 8760, ROOM); w.opens(); w.tick(6, each); w.p1.stabs = 1; w.tick(0.1, each); w.p1.stabs = 0; w.tick(8, each); return steps; }, a = run(1), b = run(0); check('tied, moved and let go in the same steps', !differs(a, b), differs(a, b));
});

// ---- Scorched Earth: waking up in the ruin ----------------------------------------------------------------
const RUIN = [31264, 3024, 0], ruin = (start, o) => {
  const w = level('berlin', start, { ...o, before: x => {
    x.floor = p => (p.v[1] < -5000 ? 1072 : 0); x.mark('aftermath_anim_org', [32296, 2952, 0], 0); x.mark('scripted_artillery_spot', [31524, 3744, 2], 0); x.level.f.set('lone_star', x.engine.spawn(null, 'script_model', V(31216, 3264, 0)));
    x.act('player_rig_bloody', 'aftermath', { seconds: 14.7, from: [-1046, 16, -47], to: [-996, 100, -16] }, 'viewhands_player_delta_dirty'); x.act('berlin_sgt_down_recovery_wires', 'bahn_tower_parts', { seconds: 5 }, 'wires');
    x.north = x.zone(null, 'trigger_multiple', [31252, 3324, 144], [30776, 3316, -16, 31728, 3332, 304]);
  } });
  // as the mission does it, in one step: berlin 494..513, berlin_code 3849 and berlin 744..752
  w.wakes = () => { w.p1.link = null; w.engine.setorigin(w.p1, V(...RUIN)); w.engine.setplayerangles(w.p1, V(0, 90, 0)); w.engine.disableweapons(w.p1); w.code('aftermath_se'); w.code('aftermath_ambush'); w.settle(); }; return w;
};
const wakes_up = w => {
  const { p1, p2 } = w; w.tick(0.5); check('player two is beside him at once, free', !p2.link && !p2.frozen && apart(w) > 30 && apart(w) < 110 && Math.abs(w.org(p2).v[1] - RUIN[1]) < 100, text(w.org(p2))); check('player one is in the scene', p1.link === w.rig('player_rig_bloody'));
  holds(w, 5); check('a line on his screen alone', told(w) && !told(w, p1)); check('he does not see the loose hands, player one does', sees(p1, w.rig('player_rig_bloody')) && !sees(p2, w.rig('player_rig_bloody'))); check('no checkpoint now', !w.may_save());
  at(w, p2, 31200, 3200, 0); holds(w, 2); check('wherever he goes in the ruin he stays there', d(w.org(p2), V(31200, 3200, 0)) < 1); for (let i = 0; i < 40; i++) { const [x, y, z] = w.org(p2).v; at(w, p2, x, y + 14, z); w.tick(0.05); } check('but not into the zone in the north', w.north.hits === 0 && w.org(p2).v[1] > 3200, `${w.north.hits} ${text(w.org(p2))}`);
  const here = text(w.org(p2)); w.tick(6); check('player one is on his feet', !p1.link && !p1.frozen && !w.rig('player_rig_bloody')); check('player two stays where he is', text(w.org(p2)) === here, here + ' / ' + text(w.org(p2))); w.tick(0.5); ordinary(w, 'he has his gun again, and the shells do not hurt him yet', 1); check('a checkpoint is possible again', w.may_save()); w.tick(8); check('after 22 seconds he can be hurt', !p2.safe);
};
scene('The ruin: the mission begins with it', () => {
  const w = ruin('intro', {}); at(w, w.p1, 3744, -12704, 1072); at(w, w.p2, 3744, -12704, 1072); w.wakes(); w.tick(0.05); w.move2(); wakes_up(w); check('nobody was put anywhere twice', w.said(/next to player one/) === 0); w.raise('start_intro_fade_2_white'); w.tick(0.5); check('white: player two is safe', w.p2.safe); clean(w);
});
scene('The ruin: again, after the tower', () => {
  const w = ruin('intro', {}); w.code('reset_after_intro'); w.wakes(); w.tick(30); w.raise('start_intro_fade_2_white'); w.raise('intro_sequence_complete'); w.raise('player_unloaded_from_intro_flight'); w.tick(1); check('(the mission has not taken back that player one is on his feet)', w.flag('aftermath_se_complete') === 1 && !w.flag('ambush_after_building_collapse_start'));
  at(w, w.p1, 224, 2696, 0); w.tick(1.5); w.move2(); const rig = w.engine.spawn(null, 'script_model', V(300, 2700, 0)); rig.f.set('animname', 'player_rig'); w.engine.playerlinktodelta(w.p1, rig); w.raise('player_interacting_with_wounded_lonestar'); w.tick(3); check('the tower is a scene for both', w.p2.link === rig && w.p2.frozen);
  w.engine.delete(rig); w.raise('not_intro'); w.wakes(); wakes_up(w); clean(w);
});
scene('The ruin: the same for player one as without our file', () => {
  const run = ours => { const w = ruin('intro', { ours }), steps = [], each = () => steps.push(course(w.p1)); w.wakes(); w.tick(24, each); return steps; }, a = run(1), b = run(0); check('tied, moved and let go in the same steps', !differs(a, b), differs(a, b));
});
scene('Both files have the same text for it', () => {
  const part = m => { const s = require('fs').readFileSync(require('path').join(__dirname, `../src/maps/_cw3_${m}.gsc`), 'utf8').replace(/\r/g, ''), a = s.indexOf('// ---- player two walks about in a scene'); return a < 0 ? '' : s.slice(a, s.indexOf('\n// ----', a)); };
  check('word for word', part('warlord').length > 1000 && part('warlord') === part('berlin'));
});
T.done();
