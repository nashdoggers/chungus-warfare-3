'use strict';
// Black Tuesday past the first street: straggler zones, the exchange, the helicopter ride.
const T = require('../standin.js'), { Obj, Arr, V, list, text, d, playedGame, check, scene, clean, beside } = T;
T.zones.push('ny_manhattan.ff', 'sp_ny_manhattan.ff');

const FLAGS = 'flashbang_start 15_broad_breach_go tiff_hummer_spawn give_xm25 skip_paw dialog_head_up_top dialog_second_tier thermite_planted thermite_detonated entering_hind give_predator predator_defend_complete predator_player_ranaway obj_predator_given uav_reloading uav_enabled player_can_board_blackhawk player_on_hindgun hind_finale_start tiff_fight_02 predator_missile_launch_allowed uav_in_use uav_collecting_stats'.split(' ');
function manhattan(before) {
  const zones = {}; let w0;
  const w = playedGame({ mission: w => {
    w0 = w; const E = w.engine, old = E.getentarray, oldent = E.getent;
    const zone = (o) => { const z = new Obj('trigger'); for (const [k, v] of Object.entries(o)) z.f.set(k, v); return z; };
    zones.back = [1, 2, 3].map(() => zone({ targetname: 'player_backtracked' }));
    zones.street = zone({ script_flag: 'broad_player_kill' }); zones.burn = zone({ script_flag: 'thermite_burn' }); zones.fall = zone({ script_flag: 'jammer_destruct_kill' }); zones.warn = zone({ script_flag: 'backtrack_warn' }); zones.other = zone({ script_flag: 'something' });
    zones.hind = zone({}); const tower = new Obj('model'); tower.f.set('origin', V(0, 0, 0));
    E.getentarray = (s, v, k) => v === 'player_backtracked' ? list(zones.back) : v === 'trigger_multiple_flag_set_touching' ? list([zones.other, zones.warn, zones.street, zones.burn, zones.fall]) : v === 'tiff_guys' ? list([]) : old(s, v, k);
    E.getent = (s, v, k) => v === 'player_at_hind' ? zones.hind : v === 'jamming_tower' ? tower : oldent(s, v, k);
    E.istouching = (s, z) => +(z.who === s || Array.isArray(z.who) && z.who.includes(s));
    E.magicbullet = () => { w.facts.push('rocket'); }; E.dodamage = (s, n) => { w.facts.push(`hurt ${s.n} ${n}`); if (s.safe) return; const h = s.f.get('health') - n; if (h > 0) s.f.set('health', h); else w.hurt(s); };
    E.getanimlength = () => 6; E.isstring = (s, v) => +(typeof v === 'string'); E.issentient = (s, v) => +(v.kind === 'player'); E.isai = () => 0; E.playrumbleonentity = E.setweaponhudiconoverride = E.setactionslot = E.target_set = E.allowprone = E.allowcrouch = E.allowsprint = E.setangles = E.lerpviewangleclamp = E.playsoundasmaster = () => undefined;
    E.setactionslot = (s, n, a, b) => { s.slot = s.slot || {}; s.slot[n] = a ? b : ''; };
    E.getammocount = (s, x) => s.weapons.get(x) ?? 0; E.notifyonplayercommand = () => undefined; E.anglestoforward = E.anglestoforward; E.randomfloatrange = (s, a, b) => (a + b) / 2;
    E.sin = E.cos = () => 0; E.vectortoangles = () => V(0, 0, 0); E.moveto = () => undefined;
    w.level.f.set('scr_anim', (() => { const a = new Arr(), t = new Arr(); t.m.set('collapse', 'x'); a.m.set('tower', t); return a; })());
    w.level.f.set('c4_weaponname', 'thermite'); w.level.f.set('remote_missile_targets', new Arr()); w.level.f.set('uav_struct', new Obj('struct'));
    for (const n of FLAGS) w.start('common_scripts/utility', 'flag_init', w.level, [n]);
    w.start('common_scripts/utility', 'flag_set', w.level, ['uav_enabled']);
    for (const h of ['hint_thermite_detonate', 'hint_thermite_switch', 'hint_predator', 'hint_ads']) w.start('maps/_utility', 'add_hint_string', w.level, [h, h]);
    if (before) before(w, zones);
    w.start('maps/_cw3_ny_manhattan', 'main', w.level);
  } });
  w.zones = zones; w.raise = n => w.start('common_scripts/utility', 'flag_set', w.level, [n]); w.lower = n => w.start('common_scripts/utility', 'flag_clear', w.level, [n]);
  w.said = t => w.log.some(l => l.includes(t)); w.tick(1); w.move2(); w.tick(1); return w;
}
scene('dead soldier', () => {
  for (const start of ['intro', 'default', 'jammer']) {
    const man = new Obj('model'), wreck = new Obj('model'), place = new Obj('place'), knife = new Obj('model'), rifle = new Obj('model'); man.model = 'body'; place.f.set('origin', V(5, 6, 7)); place.f.set('angles', V(0, 90, 0)); let posed = '', time = -1;
    const w = manhattan(w => { const old = w.engine.getent; w.level.f.set('start_point', start); w.engine.getent = (s, v, k) => v === 'humvee_deadguy' ? man : v === 'intro_humvee' ? wreck : v === 'sewer_exit_scripted_node' ? place : v === 'intro_knife' ? knife : v === 'intro_m4' ? rifle : old(s, v, k);
      const tree = new Arr(); tree.m.set('humvee_deadguy', 'tree'); tree.m.set('intro_humvee', 'wrecktree'); w.level.f.set('scr_animtree', tree); const anims = new Arr(); anims.m.set('dead_idle', 'lying'); w.level.f.get('scr_anim').m.set('humvee_deadguy', anims); const crash = new Arr(); crash.m.set('ny_intro', 'crashing'); w.level.f.get('scr_anim').m.set('intro_humvee', crash);
      w.engine.useanimtree = (s, t) => { if (s === man || s === wreck) s.tree = t; }; w.engine.setanimtime = (s, x, t) => { if (s === wreck && x === 'crashing') time = t; }; w.engine.getstartorigin = (_, o) => o; w.engine.getstartangles = (o, a) => a; w.engine.stopanimscripted = () => undefined; w.engine.setanimknob = (s, x) => { if (s === man) posed = x; }; });
    const does = start === 'jammer'; check(start + (does ? ': head and pose' : ': left to the mission'), does ? /head_rangers_b/.test(man.model) && man.tree === 'tree' && posed === 'lying' : man.model === 'body' && !posed, man.model + ' ' + man.tree + ' ' + posed + ' ' + w.errors.slice(-3).join()); 
    check(start + (does ? ': wreck as after the opening' : ': wreck left to the mission'), does ? wreck.tree === 'wrecktree' && time === 1 : !wreck.tree && time === -1, wreck.tree + ' ' + time); check(start + (does ? ': knife and rifle of the opening hidden' : ': knife and rifle left to the mission'), [knife, rifle].every(x => does ? x.visible === 0 : x.visible !== 0), knife.visible + ' ' + rifle.visible); if (does) clean(w); } });
scene('zones', () => { const w = manhattan(); check('way back is free', w.zones.back.every(z => z.gone)); check('renamed', w.zones.street.f.get('script_flag') === 'cw3_broad_player_kill' && w.zones.other.f.get('script_flag') === 'something' && w.flag('broad_player_kill') === 0);
  check('running ahead tells nobody to turn around', w.zones.warn.f.get('script_flag') === 'cw3_backtrack_warn' && w.flag('backtrack_warn') === 0, String(w.zones.warn.f.get('script_flag'))); clean(w); });
scene('gather', () => {
  const w = manhattan(); w.p1.f.set('origin', V(-2296, -1640, 0)); w.p2.f.set('origin', V(-2296, 700, 0)); w.tick(1); w.p2.f.set('origin', V(-2296, 700, 0)); w.raise('flashbang_start'); w.tick(1);
  check('p2 brought', beside(w), text(w.org(w.p2)) + w.log.slice(-3)); w.p1.f.set('origin', V(-2700, -2700, 0)); w.tick(1); w.p2.f.set('origin', V(-956, -2756, 0)); w.tick(0.2); w.raise('tiff_hummer_spawn'); w.tick(1);
  check('p1 brought', beside(w) && w.org(w.p1).v[0] > -1200, text(w.org(w.p1)) + text(w.org(w.p2)) + w.log.slice(-3)); clean(w); });
scene('street', () => {
  const w = manhattan(); w.zones.street.who = w.p2; w.tick(2); w.zones.street.who = null; w.tick(1); check('a warning first', !w.facts.includes('rocket')); w.zones.street.who = w.p2; w.tick(6);
  check('p2 goes down there, not p1', w.down(w.p2) && !w.down(w.p1) && w.facts.filter(x => x === 'rocket').length === 1 && !w.facts.some(x => /hurt 1/.test(x)), w.facts.slice(-4).join()); check('mission goes on', !w.facts.includes('missionfailed'));
  w.zones.street.who = [w.p1, w.p2]; w.tick(6); check('who comes to help him is spared', !w.down(w.p1) && w.facts.filter(x => x === 'rocket').length === 1 && !w.facts.some(x => /hurt 1/.test(x)), w.facts.slice(-4).join());
  w.start('maps/_laststand', 'player_laststand_revive_self', w.p2); w.tick(2); check('he is up again', !w.down(w.p2)); check('both have time to get out', !w.facts.some(x => /hurt 1/.test(x)) && w.facts.filter(x => x === 'rocket').length === 1); w.zones.street.who = null; w.tick(4); check('out: nothing more happens', !w.down(w.p1) && !w.down(w.p2) && w.facts.filter(x => x === 'rocket').length === 1); w.zones.street.who = w.p1; w.tick(5); check('the same for p1', w.down(w.p1) && !w.down(w.p2), w.facts.slice(-4).join()); clean(w); });
scene('charge', () => {
  const w = manhattan(); w.tick(11); w.engine.giveweapon(w.p2, 'thermite'); w.p2.held = 'thermite'; w.raise('thermite_planted'); w.tick(1); check('knows the planter', w.said('player1 planted')); w.tick(6); check('told how to set it off', w.p2.f.get('current_global_hint') === 'hint_thermite_detonate', String(w.p2.f.get('current_global_hint')));
  const hint = p => String(p.f.get('current_global_hint')); w.p2.held = 'm4'; w.tick(4); check('another weapon in his hand: told how to get it back', hint(w.p2) === 'hint_thermite_switch', hint(w.p2)); w.start('maps/_utility', 'display_hint', w.level, ['hint_thermite_switch']); w.tick(0.5); check('p1 has no detonator, nobody asks him for it', hint(w.p1) !== 'hint_thermite_switch', hint(w.p1)); w.hurt(w.p2); w.tick(3); check('down: nobody asks him for it', w.down(w.p2) && hint(w.p2) !== 'hint_thermite_switch', hint(w.p2)); w.start('maps/_laststand', 'player_laststand_revive_self', w.p2); w.tick(1); w.p2.held = 'm4'; w.tick(3); check('up again: asked at once', hint(w.p2) === 'hint_thermite_switch', hint(w.p2)); w.p2.held = 'thermite'; w.tick(7); check('in his hand again: told how to set it off', hint(w.p2) === 'hint_thermite_detonate', hint(w.p2)); w.engine.takeweapon(w.p2, 'thermite'); w.tick(2);
  check('gets it back', w.p2.weapons.has('thermite')); w.zones.burn.who = w.p1; w.raise('thermite_detonated'); w.tick(1); check('burns p1', w.facts.some(x => /hurt 1 40/.test(x))); w.zones.burn.who = null; w.zones.fall.who = w.p2; w.tick(5);
  check('p2 down under the tower, beside p1', w.down(w.p2) && beside(w), w.log.slice(-3).join()); clean(w); });
scene('drone', () => {
  const w = manhattan(); w.tick(11); w.raise('give_predator'); w.tick(1); check('told how to call it', w.p2.f.get('current_global_hint') === 'hint_predator'); check('p2 has it', w.p2.weapons.has('remote_missile_detonator') && w.p2.slot[4] === 'remote_missile_detonator'); w.engine.giveweapon(w.p1, 'remote_missile_detonator'); w.start('maps/_remotemissile', 'set_remotemissile_actionslot', w.p1);
  w.p1.f.set('using_uav', 1); w.tick(0.5); check('p2 has to wait', w.p2.slot[4] === ''); w.p2.f.set('using_uav', 1); let out = 0; const n = w.notify.bind(w); w.notify = (o, e, p) => { if (o === w.p2 && e === 'force_out_of_uav') out++; n(o, e, p); }; w.tick(0.1); check('both at once: the later one is sent out', out > 0); w.p2.f.set('using_uav', 0);
  w.p1.f.set('using_uav', 0); w.tick(0.2); check('then he can', w.p2.slot[4] === 'remote_missile_detonator' && w.p1.slot[4] === 'remote_missile_detonator');
  // the two faults found in Down the Rabbit Hole (drone-rescue_2.js plays them in full), and the drone that comes back with a revive
  w.engine.getweaponslist = p => list([...p.weapons.keys()].filter(n => /m4|xm25|usp/.test(n)));
  for (const p of [w.p1, w.p2]) { const gun = [...p.weapons.keys()].find(g => /m4|xm25|usp/.test(g)); p.f.set('last_weapon', gun); p.held = 'remote_missile_detonator'; w.tick(0.7); const soon = p.held; w.tick(1); check('pressed too early: he does not stay with the control in his hands', soon === 'remote_missile_detonator' && p.held === gun, `${soon} ${p.held}`); }
  w.p2.f.set('using_uav', 1); w.tick(0.2); w.p1.slot[4] = 'remote_missile_detonator'; w.tick(0.5); const open = w.p1.slot[4]; w.notify(w.level, 'stop_remotemissile_radio_reminder', []); w.tick(0.2); check('the mission opens the key of the other one: closed again', open !== '' && w.p1.slot[4] === '', `${open} ${w.p1.slot[4]}`); w.p2.f.set('using_uav', 0); w.tick(0.2);
  w.p2.f.set('preincap_weapon', 'remote_missile_detonator'); w.tick(0.2); check('revived he has his gun, not the drone', w.p2.f.get('preincap_weapon') === w.p2.f.get('last_weapon'), w.p2.f.get('preincap_weapon'));
  w.p1.f.set('origin', V(-1500, 1500, 0)); w.p2.f.set('origin', V(-1150, 3000, 0)); w.tick(0.2); w.p2.f.set('origin', V(-1150, 3000, 0)); w.raise('predator_player_ranaway'); w.tick(12); check('runaway brought back', beside(w) && !w.facts.includes('missionfailed'), text(w.org(w.p2)) + w.log.slice(-3)); w.raise('predator_defend_complete'); w.tick(1); check('taken away', w.p2.slot[4] === '' && w.p1.slot[4] === ''); clean(w); });
// Two on the stairs behind the roof. The mission's own watch over the flag runs here, and its own question whether the words go away.
function stairs() {
  const w = manhattan(w => { for (const [hint, ends] of [['hint_backtrack', 'should_break_hint_backtrack'], ['hint_hind_dmg_predator', 'should_break_hind_dmg_hint']]) w.start('maps/_utility', 'add_hint_string', w.level, [hint, hint, w.fn('maps/ny_manhattan', ends)]); w.start('common_scripts/utility', 'flag_init', w.level, ['predator_hind_dead']); }), at = (p, y) => p.f.set('origin', V(p === w.p1 ? -1150 : -1100, y, 0));
  w.thread(w.fn('maps/ny_manhattan_code_intro', 'backtrack_warn'), w.level, []); w.told = () => [w.p1, w.p2].map(p => +(p.f.get('current_global_hint') === 'hint_backtrack')).join(''); w.failed = () => w.facts.includes('missionfailed');
  w.go = (one, two) => { at(w.p1, one); w.tick(0.05); at(w.p2, two); }; w.tick(11); w.go(1500, 1500); w.raise('give_predator'); w.tick(31); return w; // the words about the drone are gone
}
scene('the stairs behind the roof', () => {
  let w = stairs(); check('both on the roof: no words', w.told() === '00', w.told()); w.go(1500, 3000); w.tick(5); check('one on the stairs: no words, he is brought back later', w.told() === '00', w.told());
  w.go(3000, 3000); w.tick(1); check('both there: both read that they have to turn back', w.told() === '11', w.told()); w.tick(8); check('still, and the mission goes on', w.told() === '11' && !w.failed(), w.told());
  w.go(1500, 3000); w.tick(2); check('one is back in time: no words any more, the mission goes on', w.told() === '00' && !w.failed(), w.told()); w.tick(10); check('the other one is brought to him', w.org(w.p2).v[1] < 2400 && !w.failed(), text(w.org(w.p2)));
  w.go(3000, 3000); w.tick(1); check('the next time the same', w.told() === '11', w.told()); w.raise('predator_defend_complete'); w.tick(2); check('the fight is won: no words any more', w.told() === '00' && w.flag('backtrack_warn') === 0, w.told()); clean(w);
  w = stairs(); w.go(3000, 3000); w.tick(9.4); check('ten seconds, as alone', !w.failed()); let last = 9.4; while (!w.failed() && last < 12) { w.tick(0.05); last += 0.05; } check('then the mission fails', w.failed() && last < 10.6, String(last));
  w = stairs(); w.go(3000, 3000); w.tick(last - 0.1); check('(just before that)', !w.failed()); w.raise('predator_defend_complete'); w.tick(3); check('won in the last half second: won', !w.failed() && w.told() === '00', w.told()); clean(w);
  // He shoots at the helicopter with his rifle. The mission tells player one for 30 seconds to use the drone, no other line comes onto his screen.
  w = stairs(); w.go(1500, 1500); w.tick(1); const line = () => String(w.p1.f.get('current_global_hint')); w.start('maps/_utility', 'display_hint', w.level, ['hint_hind_dmg_predator']); w.tick(1); check('player one shoots at the helicopter: told to use the drone, as alone', line() === 'hint_hind_dmg_predator', line());
  w.go(3000, 3000); w.tick(1); check('both on the stairs: he reads at once that he has to turn back', w.told() === '11', w.told() + ' ' + line()); w.go(1500, 1500); w.tick(1); check('back: no words', w.told() === '00', w.told()); clean(w);
  // The mission's own watch lives for a moment at the start of the part (READ) and may have raised the flag just before we count.
  w = stairs(); w.tick(0.05); w.go(3000, 3000); w.raise('backtrack_warn'); w.tick(1); check('the mission has raised the flag first: player two reads it too', w.told() === '11', w.told()); clean(w); });
scene('ride and end', () => {
  const w = manhattan(), seat = {}, E = w.engine, link = E.linkto, tie = E.playerlinktodelta; E.linkto = (s, o, tag, at) => { if (at) seat.at = [tag, ...at.v]; link(s, o, tag, at); }; E.playerlinktodelta = (s, o, ...a) => { if (s === w.p2) seat.view = a; tie(s, o, ...a); }; E.allowcrouch = (s, v) => { s.crouch = v; }; E.setstance = (s, v) => { s.stance = v; };
  w.p2.stance = 'crouch'; w.tick(11); w.raise('give_predator'); w.tick(1); w.raise('predator_defend_complete'); w.raise('player_can_board_blackhawk'); w.tick(1); w.hurt(w.p2); w.tick(1); const arms = new Obj('arms'), hind = new Obj('hind'); arms.f.set('origin', V(-1400, 1100, 1504)); hind.f.set('origin', V(-1400, 1090, 1504)); hind.f.set('angles', V(0, 0, 0)); w.level.f.set('player_arms', arms); w.level.f.set('player_hind', hind);
  w.raise('entering_hind'); w.engine.playerlinktoblend(w.p1, arms); w.tick(1); check('down when boarding: up again, in the scene', !w.down(w.p2) && w.p2.link === arms, w.log.slice(-3).join()); w.tick(2); w.engine.playerlinktodelta(w.p1, hind); w.raise('player_on_hindgun'); w.tick(2);
  check('own seat, armed, safe', w.p2.link && w.p2.link !== arms && w.p2.link !== w.p1 && w.p2.link.link === hind && w.p2.armed && !w.p2.frozen && w.p2.safe && w.p1.safe, `${w.p2.armed} ${w.p2.frozen} ${w.p2.safe} ` + w.log.slice(-3).join()); hind.f.set('origin', V(4000, 0, 1500)); w.tick(20); check('stays there', d(w.org(w.p2), w.org(w.p1)) < 100 && /m4|xm25/.test(w.p2.held), w.p2.held);
  // Run 2026-12-24-01-52-02: player one swung 104 units away with his gun, and player two was tied to him for the rest of the ride.
  const gun = new Obj('gun'); gun.f.set('origin', V(4000, 150, 1500)); w.engine.playerlinktodelta(w.p1, gun); w.tick(3); check('player one swings away with his gun: player two keeps his seat', d(w.org(w.p2), w.org(w.p1)) > 100 && w.p2.link && w.p2.link.link === hind && !w.said('joined a ride'), w.log.slice(-3).join()); w.engine.playerlinktodelta(w.p1, hind); w.tick(1);
  w.p2.held = 'none'; w.tick(2); check('empty hands: his gun comes back', /m4|xm25/.test(w.p2.held), w.p2.held);
  // The numbers are from the helicopter's own mesh: from there he looks out of the open door, not at the post beside it, and stands in no soldier.
  check('behind the gun, in the middle', String(seat.at) === 'tag_player,-32,0,-7' && w.p2.stance === 'stand' && w.p2.crouch !== 0, seat.at + ' ' + w.p2.stance + ' ' + w.p2.crouch); check('his view turns with the helicopter and stays at the door', seat.view[0] === 'tag_origin' && seat.view[1] === 1 && seat.view.slice(2).every(a => a >= 30 && a <= 60), String(seat.view));
  check('the helicopter can be lost until the last enemy is hit', !hind.f.get('godmode')); w.notify(w.level, 'finale_playing', []); w.settle(); check('and not after that', hind.f.get('godmode') === 1); w.p2.stance = 'crouch';
  w.engine.unlink(w.p1); w.engine.playerlinktoblend(w.p1, arms); w.raise('hind_finale_start'); w.tick(1); check('last scene', w.p2.link === arms && !w.p2.armed, w.log.slice(-3).join()); check('at player one\'s height', w.p2.stance === 'stand' && w.p2.crouch === 0); w.tick(28); check('still there', w.p2.link === arms); clean(w); console.log(w.log.join('\n')); });
scene('player one is down when player two boards', () => {
  const w = manhattan(); w.tick(11); w.raise('player_can_board_blackhawk'); w.hurt(w.p1); w.tick(1); check('p1 is down', w.down(w.p1)); const arms = new Obj('arms'), hind = new Obj('hind'); arms.f.set('origin', V(-1400, 1100, 1504)); hind.f.set('origin', V(-1400, 1090, 1504)); hind.f.set('angles', V(0, 0, 0)); w.level.f.set('player_arms', arms); w.level.f.set('player_hind', hind);
  w.raise('entering_hind'); for (const x of [...w.p1.weapons.keys()]) w.engine.takeweapon(w.p1, x); w.engine.playerlinktoblend(w.p1, arms); w.tick(3); check('p1 up again, both in, mission goes on', !w.down(w.p1) && w.p2.link === arms && !w.facts.includes('missionfailed'), w.log.slice(-3).join()); w.engine.playerlinktodelta(w.p1, hind); w.raise('player_on_hindgun'); w.tick(3); check('seated', w.p2.link && w.p2.link.link === hind && !w.p2.frozen, w.log.slice(-2).join()); console.log('  errors: ' + w.errors.join(' | ')); });
T.done();
