'use strict';
// Blood Brothers (prague_escape) with two people: player two ahead of the one who carries Soap, player one on the ground while Soap waits for
// him, the scenes in which player two walks about beside player one, and the black screen in the airport. The mission's own functions run here, with its zones where they are in the level file.
const T = require('../standin.js'), { parse, Obj, Arr, V, trees, check, scene, done, list } = T;
T.zones.push('patch_prague_escape.ff', 'prague_escape.ff');
trees.set('maps/_compass', parse('setupminimap( a, b )\n{\n}\n')); // no map here
trees.set('maps/test_waits', parse('for_zone( name )\n{\n    maps\\_utility::trigger_wait_targetname( name );\n    level.passed = name;\n}\n'));
const clean = w => { w.errors = w.errors.filter(e => !e.includes('maps/_anim::')); T.clean(w); }; // Price has no voice here
const seen = (o, p) => !((o.mask || 0) & p.n);

const FLAGS = ['balcony_player_fired', 'soap_picked_up', 'soap_set_down', 'event_soap_carry_done', 'player_opened_door', 'FLAG_soap_blood_fx', 'FLAG_soap_walk_blood_drip_elbow', 'FLAG_soap_walk_blood_drip_hip',
  'FLAG_soap_walk_blood_smear', 'outof_range', 'in_range', 'soap_pickedup', 'soap_on_table', 'FLAG_soap_death_started', 'scaffold_use_limp_a', 'start_betray_me_scene', 'FLAG_betray_me_scene_finished', 'begin_outro_anim'];
// [from x, y, to x, y, used up at the first touch] of the level file
const ZONES = { trigger_in_safehouse: [25734, 18997, 26562, 19828], trig_price_throw_smoke: [18030, 13909, 18909, 14201], trig_price_blows_hole_in_wall: [18752, 14272, 19536, 14848], trig_set_down_soap: [20114, 15078, 20174, 15254, 'once'], soap_carry_after_smoke_trig: [17840, 13920, 19152, 15232],
  dumpster_set_down_soap: [20342, 14848, 20408, 14912], soap_death_mission_fail_trigger: [25683, 18871, 26562, 19828] };
const inside = (p, [x0, y0, x1, y1]) => { const [x, y] = p.f.get('origin').v; return x > x0 - 15 && x < x1 + 15 && y > y0 - 15 && y < y1 + 15; };

function level(start) {
  const w = T.playedGame({ script: 'prague_escape', template: undefined, start, mission: w => {
    const E = w.engine, L = w.level.f; w.shots = []; w.models = []; w.huds = [];
    const thing = (kind, name, at) => { const o = new Obj(kind); o.f.set('targetname', name); o.f.set('origin', at); o.f.set('angles', V(0, 0, 0)); w.ents[name] = o; return o; };
    for (const n in ZONES) thing('trigger', n, V((ZONES[n][0] + ZONES[n][2]) / 2, (ZONES[n][1] + ZONES[n][3]) / 2, 0)).home = 1;
    thing('script_brushmodel', 'apt_wall_collapse_clip', V(19456, 14903, 47)); thing('script_origin', 'obj_set_down_soap', V(20400, 14880, 0)); thing('script_origin', 'soap_carry_fire_backup', V(17000, 13000, 0));
    if (start === 'sniper') thing('misc_turret', 'bell_tower_sniper_rifle', V(15284, 12342, 1200));
    L.set('_effect', new Arr()); L.set('objective_iterator', 0); L.set('soap', thing('actor', 'soap', V(0, 0, 0))); L.set('price', thing('actor', 'price', V(0, 0, 0)));
    const entity = E.getent, hud = E.newclienthudelem, arrays = E.getentarray;
    Object.assign(E, {
      getent: (s, v, k) => { const o = entity(s, v, k); return o && !o.gone ? o : undefined; },
      getentarray: (s, v, k) => (k === 'classname' && v === 'script_model' ? list(w.models.filter(o => !o.gone)) : k === 'targetname' && w.ents[v] && !w.ents[v].gone ? list([w.ents[v]]) : v === 'axis' ? list([]) : arrays(s, v, k)),
      istouching: (p, z) => +(!z.gone && w.on(z) && inside(p, ZONES[z.f.get('targetname')] || [0, 0, -99, -99])), distance2d: (_, a, b) => Math.hypot(a.v[0] - b.v[0], a.v[1] - b.v[1]), randomintrange: (_, a) => a, randomfloatrange: (_, a) => a,
      getaiarray: () => list([]), gettagangles: () => V(0, 0, 0), anglestoup: () => V(0, 0, 1), getturretowner: () => w.owner, magicbullet(_, n) { w.shots.push(n); }, newclienthudelem: (s, o) => { const h = hud(s, o); w.huds.push(h); return h; }, savegame() { w.saved = (w.saved || 0) + 1; },
      getweaponslistprimaries: s => list([...s.weapons.keys()].filter(x => /^(m4|xm25|usp|desert|p99|rsass)/.test(x))), allowfire() { }, setcontents: s => s.contents ?? 1,
    });
    w.on = z => z.f.get('origin').v[2] > -5000; // a zone or a wall that is switched off lies 10000 below
    w.mark = n => w.start('common_scripts/utility', 'flag_set', w.level, [n]);
    const group = new Obj('struct'); group.f.set('ai', new Arr()); L.set('_ai_group', new Arr()); L.get('_ai_group').m.set('soap_carry_enemy', group); // nobody left who could shoot: the mission takes its spare gun
    w.start('common_scripts/utility', 'flag_init', w.level, ['_radiation_poisoning']); for (const p of [w.p1, w.p2]) w.start('maps/_utility', 'ent_flag_init', p, ['player_has_red_flashing_overlay']);
    for (const n of FLAGS) w.start('common_scripts/utility', 'flag_init', w.level, [n]);
    w.thread(w.fn('maps/_cw3_prague_escape', 'main'), w.level, []);
  } });
  const move = w.move; w.move = () => {
    move();
    for (const n in ZONES) { const z = w.ents[n]; for (const p of [w.p1, w.p2]) if (!z.gone && w.on(z) && inside(p, ZONES[n])) { w.notify(z, 'trigger', [p]); if (ZONES[n][4]) z.gone = 1; } }
  };
  w.code = (file, name, ...a) => w.thread(w.fn('maps/' + file, name), w.level, a);
  w.at = (p, x, y) => (p.link ? p.link : p).f.set('origin', V(x, y, 0));
  w.over = () => w.facts.includes('missionfailed'); w.save = () => w.level.f.get('cansave');
  w.tick(1.2); w.move2(); return w;
}
// Player one carries Soap at x, y.
function carry(x, y) {
  const w = level('soap_carry'), rig = new Obj('script_model'), L = w.level.f; rig.f.set('model', 'viewhands_player_yuri_europe'); w.models.push(rig); w.rig = rig; w.p1.f.set('origin', V(x, y, 0)); rig.f.set('origin', V(x, y, 0));
  w.p1.link = rig; w.p1.f.set('m_player_rig', rig); w.engine.disableweapons(w.p1); L.set('m_carry_rig', rig); w.off = n => w.start('common_scripts/utility', 'trigger_off', w.ents[n], []);
  w.off('apt_wall_collapse_clip'); w.off('soap_carry_after_smoke_trig'); w.mark('soap_picked_up'); w.tick(0.5); return w; // as soap_carry_event_setup leaves them
}

// ---- the tower --------------------------------------------------------------------------------------------
scene('In the tower player two keeps the place at the rifle', () => {
  const w = level('sniper'), { p1, p2 } = w, hands = () => { const r = new Obj('script_model'); r.f.set('model', 'viewhands_player_yuri_europe'); r.f.set('origin', w.org(p1)); w.models.push(r); p1.link = r; return r; };
  const intro = hands(); w.tick(12); check('the intro is seen by both', p2.link === intro);
  p1.link = null; intro.gone = 1; w.owner = p1; w.tick(1); check('he does not go to the ledge beside player one', p2.link === p1, p2.link && p2.link.kind); check('he can look and shoot, and can not be hurt', !p2.frozen && p2.armed && p2.safe, `${p2.frozen} ${p2.armed} ${p2.safe}`);
  w.tick(40); check('all the time', p2.link === p1 && [...p2.weapons.keys()].join() === 'rsass_hybrid_silenced', [...p2.weapons.keys()].join());
  p2.wish = ''; p2.held = 'none'; w.tick(0.5); check('his PC puts his rifle away: not at once', p2.held === 'none', p2.held); w.tick(1); check('it comes back', p2.held === 'rsass_hybrid_silenced', p2.held);
  w.ents.bell_tower_sniper_rifle.gone = 1; const fall = hands(); w.tick(1.2); check('the fall is seen by both', p2.link === fall && p2.frozen); p1.link = null; fall.gone = 1; w.tick(1); check('after it maps/_cw3 looks after him again', !p2.link && !p2.frozen && !p2.safe && !p2.f.get('cw3_own_way'), `${!!p2.link} ${p2.frozen} ${p2.safe}`); clean(w);
});

// ---- the way with Soap ------------------------------------------------------------------------------------
for (const [name, before, there, text] of [['trig_price_throw_smoke', [17900, 13700], [18400, 14050], 'the cough scene'], ['trig_price_blows_hole_in_wall', [18600, 14100], [19100, 14600], 'the hole in the wall']])
  scene(`Player two is ahead: ${text}`, () => {
    const w = carry(...before), L = w.level.f; w.code('test_waits', 'for_zone', name); w.at(w.p2, ...there); w.tick(1); check('does not begin for him', L.get('passed') !== name);
    w.at(w.p1, there[0] - 10, there[1]); w.tick(0.2); check('but as soon as player one is there', L.get('passed') === name); clean(w);
  });
scene('The hands that carry Soap', () => {
  const w = carry(17000, 13000), seen = p => !(w.rig.mask & p.n); w.tick(0.5); check('player two does not see them beside the body', !seen(w.p2) && seen(w.p1), w.rig.mask);
  w.engine.show(w.rig); w.tick(0.3); check('nor after the mission has shown them again', !seen(w.p2), w.rig.mask); w.mark('event_soap_carry_done'); w.tick(1.5); check('but looks through them in the next scene', w.p2.link === w.rig && seen(w.p2), w.rig.mask); clean(w);
});
scene('Beside Soap player two keeps a gun in his hands', () => {
  const w = carry(17000, 13000), { p2 } = w; w.tick(10); w.engine.takeallweapons(p2); for (const x of ['m4m203_reflex', 'deserteagle']) w.engine.giveweapon(p2, x); /* until then maps/_cw3 copies player one's guns */ w.tick(0.5); p2.wish = ''; p2.held = 'none'; w.tick(1.5); check('his PC puts it away: it comes back', p2.held === 'm4m203_reflex', p2.held); w.engine.switchtoweapon(p2, 'deserteagle'); w.tick(2); check('he may take the other one', p2.held === 'deserteagle', p2.held);
  w.hurt(p2); w.tick(1); p2.held = 'none'; w.tick(1.5); check('nobody hands him one on the ground', w.down(p2) && p2.held === 'none', p2.held); clean(w);
});
scene("After Soap's cough player two can still shoot, player one can not", () => {
  const w = carry(18400, 14050), { p1, p2 } = w; w.tick(1); w.start('maps/_utility', 'enableplayerweapons', p1, [0]); w.tick(0.5); check('the mission disarms both, he is armed again', p2.armed && p2.held !== 'none' && !p1.armed, `${p2.armed} ${p2.held} ${p1.armed}`);
  w.hurt(p1); w.tick(1); check('player one is down', w.down(p1)); w.start('maps/_laststand', 'player_laststand_revive_self', p1); w.tick(2); check('player one is up and has no gun beside Soap', !w.down(p1) && !p1.armed && p2.armed, `${w.down(p1)} ${p1.armed} ${p2.armed}`);
  p1.link = null; w.tick(0.1); w.start('maps/_utility', 'enableplayerweapons', p1, [1]); w.mark('event_soap_carry_done'); w.tick(1); check('both are armed when Soap is set down', p1.armed && p2.armed, `${p1.armed} ${p2.armed}`); clean(w);
});
scene('The other hands of the cough scene', () => {
  const w = carry(18400, 14050), { p1, p2 } = w, cough = new Obj('script_model'); w.tick(0.5); cough.f.set('model', 'viewhands_player_yuri_europe'); cough.f.set('origin', w.org(p1)); w.models.push(cough); // as in soap_stop_cough_blood: the first hands are hidden, others take their place
  w.engine.hide(w.rig); p1.link = cough; w.level.f.set('m_cough_rig', cough); w.tick(0.5); check('player two does not see them either', !(cough.mask & p1.n) && (cough.mask & p2.n) > 0, cough.mask);
  cough.gone = 1; w.level.f.delete('m_cough_rig'); w.engine.show(w.rig); p1.link = w.rig; w.tick(0.5); check('and the first ones are for player one alone again', (w.rig.mask | 0) === p2.n, w.rig.mask); clean(w);
});
scene('Player two is ahead: the house does not shut in front of player one', () => {
  const w = carry(18950, 14850), wall = w.ents.apt_wall_collapse_clip; w.code('prague_escape_soap_carry', 'soap_set_down_at_dumpster'); w.tick(0.3); w.at(w.p2, 19600, 15150); w.tick(0.2);
  w.at(w.p2, 20144, 15160); w.tick(1); check('the wall is open, nothing is saved', !w.on(wall) && !w.saved, `${w.on(wall)} ${w.saved}`);
  w.at(w.p1, 19700, 15000); w.tick(1); check('also when he is in the house', !w.on(wall)); w.at(w.p1, 20130, 15160); w.tick(0.2); check('it shuts behind him, and the mission saves', w.on(wall) && w.saved === 1, `${w.on(wall)} ${w.saved}`); clean(w);
});
scene('Player two went through the last place before the mission asks', () => {
  const w = carry(18950, 14850), wall = w.ents.apt_wall_collapse_clip; w.at(w.p2, 19500, 15150); w.tick(0.2); w.at(w.p2, 20144, 15160); w.tick(0.3); w.at(w.p2, 19400, 15100); w.code('prague_escape_soap_carry', 'soap_set_down_at_dumpster'); w.tick(1);
  check('it is not used up', !w.on(wall)); w.at(w.p1, 20130, 15160); w.tick(0.2); check('player one uses it', w.on(wall)); clean(w);
});
scene('The shots after the smoke are for player one', () => {
  const w = carry(18400, 14050); w.thread(w.fn('maps/prague_escape_soap_carry', 'soap_carry_damage_trig_think'), w.ents.soap_carry_after_smoke_trig, []); w.tick(3); check('nothing before the mission switches it on', !w.shots.length);
  w.at(w.p1, 19400, 14900); w.at(w.p2, 18900, 14700); w.tick(0.2); w.start('common_scripts/utility', 'trigger_on', w.level, ['soap_carry_after_smoke_trig', 'targetname']); w.tick(5); check('player two may stand there', w.shots.length <= 1, w.shots.length);
  const n = w.shots.length; w.at(w.p1, 18900, 14800); w.tick(3); check('player one not', w.shots.length >= n + 2, w.shots.length); clean(w);
});

// ---- Soap waits in the bar --------------------------------------------------------------------------------
const SAT = [24160, 18444], BAR = [26003, 19529], OUT = [25600, 19529]; // (OUT: before the door)
function square() {
  const w = level('defend'); w.at(w.p1, ...SAT); w.at(w.p2, SAT[0] + 60, SAT[1]); w.at(w.level.f.get('soap'), ...SAT); w.tick(1.5);
  w.code('prague_escape_code', 'monitor_player_distance', 1200); w.code('prague_escape_medic', 'soap_death_mission_fail_1'); w.code('prague_escape_medic', 'soap_death_mission_fail_2'); w.tick(0.5); return w;
}
const bar = w => w.at(w.level.f.get('soap'), ...BAR);
scene('Soap is far away while player one lies on the ground', () => {
  const w = square(); w.hurt(w.p1); w.tick(1); check('he is down', w.down(w.p1)); bar(w); w.tick(40); check('nothing fails, and he waits for player two', !w.over() && w.down(w.p1), `${w.over()} ${w.down(w.p1)}`);
  w.start('maps/_laststand', 'player_laststand_revive_self', w.p1); w.tick(5); w.at(w.p1, 25500, 19000); w.tick(1); w.at(w.p1, ...SAT); w.tick(12); check('the clock starts again later', w.flag('outof_range') === 1); w.tick(10); check('and still counts for a man on his feet', w.over()); clean(w);
});
scene('Soap is taken to the bar while player one lies on the ground', () => {
  const w = square(); w.hurt(w.p1); w.tick(8); check('until then player two has to help him', w.down(w.p1)); w.mark('soap_pickedup'); w.tick(0.5); check('then he gets up', !w.down(w.p1) && !w.p1.dead); bar(w); w.tick(3); check('no checkpoint while a clock runs', w.save() === 0, w.save());
  w.hurt(w.p1); w.tick(1); check('down again', w.down(w.p1)); w.mark('soap_on_table'); w.tick(4.6); check('up again after five seconds', !w.down(w.p1)); w.tick(8); check('no checkpoint on his way', w.save() === 0 && !w.over(), w.save());
  w.at(w.p1, ...BAR); w.tick(1); check('in the bar in time, now one can be made', !w.over() && w.save() === 1, `${w.over()} ${w.save()}`); w.tick(9); check('not in the last seconds', w.save() === 0); w.mark('FLAG_soap_death_started'); w.tick(1); check('again when the scene has begun', w.save() === 1); w.tick(30); check('nothing fails', !w.over()); clean(w);
});
scene('Player one is in the bar before Soap is carried there', () => {
  const w = square(); w.at(w.p1, ...BAR); w.tick(1); check('he is too far away, no checkpoint', w.flag('outof_range') === 1 && w.save() === 0, w.save());
  w.notify(w.level, 'end_fail_monitor', []); w.mark('soap_pickedup'); w.tick(1); check('the mission stops that clock: one can be made', w.save() === 1, w.save()); w.tick(20); bar(w); w.mark('soap_on_table'); w.tick(2); check('also when Soap is there', !w.over() && w.save() === 1, `${w.over()} ${w.save()}`); clean(w);
});
scene('The mission stops the clock for the distance and begins it again', () => {
  const w = square(); w.at(w.p1, ...BAR); w.tick(1); w.notify(w.level, 'end_fail_monitor', []); w.tick(1); w.code('prague_escape_code', 'monitor_player_distance', 1200); w.tick(1); check('he is still away: nothing counts yet', w.save() === 1, w.save());
  w.at(w.p1, ...SAT); w.tick(1); w.at(w.p1, ...BAR); w.tick(1); check('the next one counts', w.save() === 0, w.save()); w.tick(20); check('and ends the mission', w.over()); clean(w);
});
scene('Nobody comes to the bar', () => { const w = square(); w.mark('soap_pickedup'); w.at(w.level.f.get('soap'), 25000, 18900); w.mark('soap_on_table'); w.tick(19); check('not yet', !w.over()); w.tick(2); check('the mission fails as it should', w.over()); clean(w); });

// ---- Soap dies, and Price hits player one -----------------------------------------------------------------
scene('Soap dies: player two walks about, and player one sees him', () => {
  const w = square(); bar(w); w.at(w.p1, ...BAR); w.at(w.p2, BAR[0] + 80, BAR[1]); w.tick(1); w.mark('soap_pickedup'); w.mark('soap_on_table'); w.tick(1);
  const hands = at => { const r = new Obj('script_model'); r.f.set('model', 'viewhands_player_yuri'); r.f.set('origin', at); w.models.push(r); w.p1.link = r; return r; };
  w.mark('FLAG_soap_death_started'); const rig = hands(w.org(w.p1)); w.tick(1.5);
  check('he is not tied to anything and can walk', !w.p2.link && !w.p2.frozen && !w.p2.f.get('cw3_ride'), `${!!w.p2.link} ${w.p2.frozen}`); check('his gun is down', !w.p2.armed, w.p2.armed); check('player one sees him', w.p2.visible !== 0 && w.p1.visible !== 0, `${w.p1.visible} ${w.p2.visible}`);
  check('he does not see the loose hands', !seen(rig, w.p2) && seen(rig, w.p1)); rig.mask = 0; w.tick(0.2); check('also after the mission has shown them to all', !seen(rig, w.p2));
  w.at(w.p2, BAR[0] - 150, BAR[1] + 200); w.tick(10); check('wherever he goes in the bar he stays there', Math.abs(w.org(w.p2).v[0] - BAR[0] + 150) < 1 && !w.p2.link);
  w.at(w.p2, BAR[0] - 900, BAR[1]); w.tick(3.5); check('out on the square he is put back', Math.hypot(w.org(w.p2).v[0] - BAR[0], w.org(w.p2).v[1] - BAR[1]) < 300, w.org(w.p2).v.join());
  w.p1.link = null; rig.gone = 1; w.tick(1); check('then he is an ordinary player again', w.p2.armed && !w.p2.safe && w.p2.f.get('is_controlling_uav') === undefined, `${w.p2.armed} ${w.p2.safe}`);
  w.mark('player_opened_door'); const next = hands(w.org(w.p1)); w.tick(2); check('at the door as well', !w.p2.link && !w.p2.frozen && w.p2.visible !== 0 && !seen(next, w.p2));
  next.f.set('origin', V(BAR[0] + 9000, BAR[1], 0)); w.at(w.p1, BAR[0] + 9000, BAR[1]); w.p1.link = next; w.tick(2); check('in the memory after it he is with player one', w.p2.link === next, `${!!w.p2.link} ${w.org(w.p2).v.join()}`); check('nothing failed', !w.over()); clean(w);
});
scene('Player two lays Soap on the table before player one is there', () => {
  let w = square(); bar(w); w.at(w.p1, BAR[0] - 1800, BAR[1]); w.tick(0.5); w.at(w.p2, BAR[0] + 60, BAR[1]); w.tick(0.3); w.mark('soap_pickedup'); w.mark('soap_on_table'); w.tick(0.2); w.mark('FLAG_soap_death_started'); w.tick(0.1);
  check('at once: safe, his gun down, and still at the table', !w.p2.armed && !!w.p2.safe && w.org(w.p2).v[0] === BAR[0] + 60, w.org(w.p2).v.join()); w.tick(0.15);
  const r = new Obj('script_model'); r.f.set('model', 'viewhands_player_yuri'); r.f.set('origin', V(...BAR, 0)); w.models.push(r); w.at(w.p1, ...BAR); w.p1.link = r; w.tick(1); check('player one is pulled to him, not he to the square', w.org(w.p2).v[0] === BAR[0] + 60 && !w.p2.link, w.org(w.p2).v.join()); clean(w);
  w = square(); bar(w); w.at(w.p1, ...BAR); w.tick(0.5); w.at(w.p2, ...OUT); w.tick(0.3); w.mark('soap_pickedup'); w.mark('soap_on_table'); w.tick(0.2); w.mark('FLAG_soap_death_started'); w.tick(1); check('whoever stands before the door when it shuts is brought in', Math.hypot(w.org(w.p2).v[0] - BAR[0], w.org(w.p2).v[1] - BAR[1]) < 120, w.org(w.p2).v.join()); clean(w);
});
scene('Soap dies while player two is far away', () => {
  const w = square(); bar(w); w.at(w.p1, ...BAR); w.tick(0.3); w.mark('soap_pickedup'); w.mark('soap_on_table'); w.at(w.p2, BAR[0] - 1500, BAR[1]); w.mark('FLAG_soap_death_started'); w.tick(1); check('he is brought to it', Math.hypot(w.org(w.p2).v[0] - BAR[0], w.org(w.p2).v[1] - BAR[1]) < 120, w.org(w.p2).v.join()); clean(w);
});

// ---- player two walks about in player one's scenes ----------------------------------------------------------
// Player one hangs on new hands at x, y, z, as the mission makes them for each scene. What he hung on before is gone.
function hangs(w, x, y, z, model = 'viewhands_player_yuri_europe') {
  const r = new Obj('script_model'); r.f.set('model', model); r.f.set('origin', V(x, y, z)); if (w.p1.link) w.p1.link.gone = 1; for (const p of [w.p1, w.p2]) if (p.link && p.link.gone) p.link = null;
  w.models.push(r); w.p1.link = r; w.floor = () => z; return r;
}
const away = (w, x, y) => Math.hypot(w.org(w.p2).v[0] - x, w.org(w.p2).v[1] - y), puts = (w, x, y) => w.p2.f.set('origin', V(x, y, w.floor()));
const free = w => !w.p2.link && !w.p2.frozen && !w.p2.f.get('cw3_ride'), harmless = w => !w.p2.armed && !!w.p2.safe, line = w => { const l = w.p2.f.get('cw3_line'); return !!l && !l.gone; };
const always = (w, seconds, ok) => { let good = true; w.tick(seconds, () => { good = good && ok(); }); return good; };

const GARAGE = [4215, 5770, -240], CRAWL = [3874, 3682, -246];
scene('Makarov shoots player one in the garage: player two walks about, and player one sees him', () => {
  const w = level('flashback_nuke'), { p1, p2 } = w, armsOfYuri = 'viewhands_player_yuri_airport'; w.engine.takeallweapons(p1); const desert = hangs(w, -21436, 20180, 1408); w.tick(2); check('in the desert both are in one scene', p2.link === desert && p2.f.get('cw3_held') === 1);
  w.mark('start_betray_me_scene'); w.tick(1); check('nothing changes before player one is in the garage', p2.link === desert && p2.f.get('is_controlling_uav') === undefined);
  const rig = hangs(w, ...GARAGE, armsOfYuri); w.tick(0.3); check('there he is beside player one, not in him', away(w, ...GARAGE) > 40 && away(w, ...GARAGE) < 120, away(w, ...GARAGE)); check('he is not tied to anything and can walk', free(w), `${!!p2.link} ${p2.frozen}`);
  check('player one sees him', p2.visible !== 0); check('he does not see the loose hands', !seen(rig, p2) && seen(rig, p1)); rig.mask = 0; w.tick(0.2); check('also after the mission has shown them to all', !seen(rig, p2)); check('he reads that he can walk', line(w));
  puts(w, GARAGE[0] - 150, GARAGE[1] - 400); check('no gun, and nothing hurts him', always(w, 10, () => harmless(w) && p2.f.get('cw3_held') === 1) && !w.hurt(p2), `${p2.armed} ${p2.safe} ${p2.f.get('cw3_held')}`); check('wherever he goes in the garage he stays there', free(w) && away(w, GARAGE[0] - 150, GARAGE[1] - 400) < 1); check('the line is gone', !line(w));
  puts(w, GARAGE[0], GARAGE[1] - 900); w.tick(2.5); check('a moment too far away does no harm', away(w, ...GARAGE) > 800); w.tick(1); check('then he is put back', away(w, ...GARAGE) < 120, away(w, ...GARAGE));
  p1.link = null; w.tick(4); p1.f.set('origin', V(GARAGE[0] + 1500, GARAGE[1], -240)); w.tick(0.5); check('only the mission ends it, not where player one is or hangs', p2.f.get('is_controlling_uav') === 1 && free(w)); p1.link = rig; w.tick(1);
  w.mark('FLAG_betray_me_scene_finished'); const crawl = hangs(w, ...CRAWL, armsOfYuri); check('he gets no gun when it is over', always(w, 2, () => harmless(w) && p2.f.get('cw3_held') === 1)); check('and crawls to the lift with player one', p2.link === crawl && p2.frozen === 1, `${!!p2.link} ${p2.frozen}`);
  p1.link = null; crawl.gone = 1; w.engine.giveweapon(p1, 'p99_airport_flashback'); w.tick(2); check('later he is armed with player one', p2.weapons.has('p99_airport_flashback') && p2.armed === 1 && !p2.safe && !p2.frozen && free(w), `${[...p2.weapons.keys()].join()} ${p2.armed} ${p2.safe} ${p2.frozen}`); clean(w);
});

const SCAFFOLD = [15464, 11841, -97];
const fallen = down => { const w = level('scaffold'), { p2 } = w; w.tick(1.5); if (down) { w.hurt(p2); w.tick(1); check('he lies on the ground', w.down(p2)); } const fall = hangs(w, 15480, 11900, -80); w.tick(2); w.mark('scaffold_use_limp_a'); const rig = hangs(w, ...SCAFFOLD); w.p1.f.set('m_player_rig', rig); return { w, fall, rig, p1: w.p1, p2 }; };
const carries = (w, rig) => { w.level.f.set('m_carry_rig', rig); w.mark('soap_picked_up'); };
scene('Player one lies under the scaffold: player two walks about until Soap is carried', () => {
  const { w, rig, p1, p2 } = fallen(); w.tick(0.3); check('he is beside player one, not in him', away(w, ...SCAFFOLD) > 40 && away(w, ...SCAFFOLD) < 120, away(w, ...SCAFFOLD)); check('he is not tied to anything and can walk', free(w), `${!!p2.link} ${p2.frozen}`); check('player one sees him, and he does not see the loose hands', p2.visible !== 0 && !seen(rig, p2) && seen(rig, p1));
  puts(w, SCAFFOLD[0] - 180, SCAFFOLD[1]); check('no gun, and nothing hurts him', always(w, 20, () => harmless(w)) && !w.hurt(p2)); check('near player one he may stand where he likes', free(w) && away(w, SCAFFOLD[0] - 180, SCAFFOLD[1]) < 1);
  puts(w, SCAFFOLD[0] + 400, SCAFFOLD[1]); w.tick(1.4); check('from the street with the tank he is put back soon', away(w, ...SCAFFOLD) < 120, away(w, ...SCAFFOLD));
  puts(w, SCAFFOLD[0] - 180, SCAFFOLD[1]); w.tick(0.2); carries(w, rig); w.tick(0.3); check('Soap is on the shoulder: he stays where he is', free(w) && away(w, SCAFFOLD[0] - 180, SCAFFOLD[1]) < 1, away(w, ...SCAFFOLD)); check('and has his guns', always(w, 3, () => p2.armed === 1) && p2.held === 'm4m203_reflex', `${p2.armed} ${p2.held}`);
  check('he goes his own way beside Soap, not on player one', p2.f.get('is_controlling_uav') === 1 && free(w)); check('and can be hurt again', !p2.safe && w.hurt(p2), p2.safe); clean(w);
});
scene('The scene pulls player one into the spot where player two was put', () => {
  const { w, rig, p2 } = fallen(); w.tick(0.3); const [x, y] = w.org(p2).v; rig.f.set('origin', V(x + 6, y - 9, SCAFFOLD[2])); w.p1.f.set('origin', V(x + 6, y - 9, SCAFFOLD[2])); w.tick(0.3); check('he stands beside him again, not in him', away(w, x + 6, y - 9) > 40 && away(w, x + 6, y - 9) < 120, away(w, x + 6, y - 9));
  puts(w, x + 6, y + 4); w.tick(0.3); check('where he walks himself he stays', away(w, x + 6, y + 4) < 1, away(w, x + 6, y + 4));
  puts(w, x + 406, y - 9); w.tick(1.5); check('put back he comes to the new place', away(w, x + 6, y - 9) > 40 && away(w, x + 6, y - 9) < 120, away(w, x + 6, y - 9)); clean(w);
});
scene('Player two is down when the scaffold has fallen', () => {
  const { w, p2 } = fallen(1); w.tick(0.3); check('he is helped up', !w.down(p2) && !p2.dead && free(w)); let steps = 0; w.tick(3, () => { steps += !harmless(w); }); check('the game gives him his gun after a second: it is gone one step later', steps <= 1 && harmless(w) && !w.down(p2), `${steps} ${p2.armed} ${p2.safe}`);
  p2.f.set('health', 100); /* he heals */ w.code('_autosave', '_autosave_game_now_nochecks'); w.tick(0.1); check('the mission can make its checkpoint', w.saved === 1, w.saved); clean(w);
});
scene('A line for player two is not left behind when Soap is picked up early', () => { const { w, rig, p2 } = fallen(); w.tick(1); check('he reads that he can walk', line(w)); carries(w, rig); w.tick(0.3); check('it is gone, he is armed', !line(w) && p2.armed === 1); clean(w); });
scene('Somebody who was never near is still brought to the one who carries Soap', () => { const w = level('soap_carry'); puts(w, 15000, 9000); const rig = hangs(w, 17000, 13000, 0); w.tick(0.2); carries(w, rig); w.tick(0.3); check('he is beside player one', away(w, 17000, 13000) < 120, away(w, 17000, 13000)); clean(w); });

const CELLAR = [26353, 18699, -227];
for (const [name, start] of [['at its own start point', 'outro'], ['after the airport', 'flashback_airport'], ['after the whole way from the square', 'defend']])
  scene(`Price holds the pistol to player one's head, ${name}: player two walks about`, () => {
    const w = level(start), { p1, p2 } = w; if (start === 'defend') for (const n of ['FLAG_soap_death_started', 'player_opened_door']) { w.mark(n); w.tick(4); } w.engine.takeallweapons(p1); const emt = hangs(w, 3874, 1200, 0); w.tick(2); check('before it both are in one scene', p2.link === emt); w.mark('begin_outro_anim'); w.tick(0.5); check('nothing changes before player one is in the cellar', p2.link === emt);
    const rig = hangs(w, ...CELLAR); w.tick(0.3); check('there he is beside player one, not in him', away(w, ...CELLAR) > 40 && away(w, ...CELLAR) < 120, away(w, ...CELLAR)); check('he can walk, and player one sees him', free(w) && p2.visible !== 0); check('he does not see the loose hands', !seen(rig, p2) && seen(rig, p1));
    w.engine.giveweapon(p1, 'p99_airport_flashback'); check('no gun to the very end, also when player one has one', always(w, 9, () => harmless(w) && p2.f.get('cw3_held') === 1), `${p2.armed} ${p2.safe} ${p2.f.get('cw3_held')}`);
    puts(w, CELLAR[0], CELLAR[1] + 600); w.tick(1.4); check('up in the bar he is put back', away(w, ...CELLAR) < 120, away(w, ...CELLAR)); w.tick(3); check('nothing failed, he is still free', free(w) && !w.over()); clean(w);
  });

// ---- the airport ------------------------------------------------------------------------------------------
scene('The black screen in the airport', () => {
  const w = level('flashback_airport'), L = w.level.f, rig = new Obj('script_model'); rig.f.set('model', 'viewhands_player_yuri_airport'); rig.f.set('origin', w.org(w.p1)); w.models.push(rig); w.p1.link = rig; w.tick(1.5); check('both are in the scene', w.p2.link === rig);
  const his = () => { const h = w.huds.filter(h => h.owner === w.p2 && h.f.get('sort') === -1).at(-1); return h ? h.f.get('alpha') : 0; };
  check('clear at first', his() === 0); w.code('prague_escape_flashback_airport_code', 'fade_out', 0.5); w.tick(0.2); check('black for player two as well', his() === 1, his()); w.code('prague_escape_flashback_airport_code', 'fade_in', 1.25); w.tick(0.2); check('and clear again', his() === 0, his());
  w.p1.link = null; rig.gone = 1; w.tick(1); w.code('prague_escape_flashback_airport_code', 'fade_out', 0.5); w.tick(0.2); check('on his own feet his screen is his own', his() === 0, his()); clean(w);
});
done();
