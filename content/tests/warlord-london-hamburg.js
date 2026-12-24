'use strict';
// Back on the Grid (warlord), Mind the Gap (london) and Goalpost (hamburg).
const T = require('../standin.js'), { parse, LOG, Obj, Arr, V, list, text, d, trees, playedGame, check, scene, clean, beside } = T;


const stub = (name, code) => trees.set(name, parse(code));
stub('maps/warlord_stealth', 'stealth_warlord()\n{\n    self.hides = 1;\n    self waittill( "never" );\n}\n');
function game3(map, setup) {
  const seen = []; let w;
  w = playedGame({ script: 'sp_' + map, mission: w => {
    const E = w.engine, L = w.level.f; w.seen = seen;
    E.delete = s => { s.gone = 1; for (const p of [...w.spawned, w.p1, w.p2, w.level.f.get('player'), w.level.f.get('player2')]) if (p && p.link === s) p.link = null; };
    E.getentarray = (_, v, k) => list(k === 'classname' && v === 'player' ? [w.p1, w.p2] : k === 'classname' && v === 'script_model' ? w.spawned.filter(o => o.kind === v && !o.gone) : []);
    E.gettagorigin = s => { if (s.kind === 'script_model' && s.notag) throw new Error('no such tag'); return s.f.get('origin'); };
    for (const n of ['visionsetthermalforplayer', 'thermalvisionon', 'thermalvisionoff', 'lerpfov', 'playersetstreamorigin', 'playerclearstreamorigin', 'visionsetnakedforplayer', 'closepopupmenu', 'shellshock', 'playersetgroundreferenceent', 'disableoffhandweapons', 'enableoffhandweapons', 'visionsetnaked'])
      E[n] = (s, ...a) => { seen.push([n, s && s.n, ...a]); };
    E.vectortoangles = () => V(0, 0, 0); E.moveto = (s, o) => { s.f.set('origin', o); }; E.rotateto = () => undefined;
    E.playerlinkto = (s, o) => { s.link = o; s.f.set('origin', o.f.get('origin')); };
    E.getstance = s => s.stance || 'stand'; E.setstance = (s, x) => { s.stance = x; };
    E.getfractionmaxammo = (s, x) => (s.weapons.get(x) || 0) / 300; E.notifyonplayercommand = (s, n, c) => { (s.cmds ??= {})[c] = n; };
    if (setup) setup(w, L);
    w.thread(w.fn('maps/_cw3_' + map, 'main'), w.level, []);
  } });
  const E = w.engine;
  w.rig = (name, at) => { const r = E.spawn(null, 'script_model', at); if (name) r.f.set('animname', name); return r; };
  w.tie = (p, o) => { p.link = o; p.f.set('origin', o.f.get('origin')); }; w.untie = p => { p.link = null; };
  w.setflag = (n, v = 1) => { let f = w.level.f.get('flag'); f.m.set(n, v); w.notify(w.level, v ? n : n + '_x', []); w.settle(); };
  w.ride = () => w.p2.f.get('cw3_ride'); w.says = t => w.log.some(l => l.includes(t)); w.held = () => !!w.p2.f.get('cw3_held');
  w.saw = (n, p) => seen.filter(s => s[0] === n && s[1] === p).length;
  return w;
}
const tell = w => { if (LOG) console.log('    mode ' + w.ride() + ' held ' + w.held() + ' safe ' + w.p1.safe + w.p2.safe); };

scene('All three: scenes and rides', () => {
  for (const m of ['warlord', 'london', 'hamburg']) {
    const w = game3(m, (w, L) => L.set('start_point', 'x')); w.tick(1.2); w.move2();
    check(m + ': both on foot, side by side', beside(w) && !w.held(), text(w.org(w.p2)));
    check(m + ': both have a body', w.p1.model !== '' || w.p1.f.has('cw3_body'), w.p1.model);
    for (let i = 0; i < 300; i++) w.rig(i % 2 ? 'crate' : undefined, V(i, 0, 0)).notag = 1; // models without that tag: asking them would stop the script
    const r = w.rig('player_rig', V(5000, 0, 90)); w.tie(w.p1, r); w.p1.stance = 'crouch'; w.tick(1);
    check(m + ': arms found, player two is in the scene', w.ride() === 'scene' && w.held() && w.p2.link === r, w.ride()); check(m + ': same stance', w.p2.stance === 'crouch'); check(m + ': nobody can be hurt in it', !w.hurt(w.p1) && !w.hurt(w.p2));
    const seat = w.rig(undefined, V(5000, 0, 90)); seat.notag = 1; w.tie(w.p1, seat); w.engine.delete(r); w.tick(0.6);
    check(m + ': the scene becomes a ride', w.ride() === 'ride' && !w.held() && w.p2.link === w.p1, w.ride()); check(m + ': he can be hurt again', w.p1.safe === 0 && w.p2.safe === 0);
    const r2 = w.rig('player_rig', V(5000, 0, 90)); w.tie(w.p1, r2); w.tick(0.7); check(m + ': and a scene again', w.ride() === 'scene' && w.p2.link === r2, w.ride());
    const r3 = w.rig('player_rig', V(5000, 60, 90)); w.tie(w.p1, r3); w.tick(0.7); check(m + ': the next arms', w.ride() === 'scene' && w.p2.link === r3);
    w.untie(w.p1); w.p1.f.set('origin', V(5000, 0, 0)); w.tick(1.5); check(m + ': back on his feet', beside(w) && !w.ride() && !w.held() && w.p2.armed === 1); clean(w);
  }
});

scene('A player is down when a scene begins', () => {
  const w = game3('warlord', (w, L) => L.set('start_point', 'x')); w.tick(1.2); w.move2(); w.tick(1); w.hurt(w.p2); w.tick(1); check('player two is down', w.down(w.p2));
  const blink = w.rig(undefined, V(0, 0, 0)); w.tie(w.p1, blink); w.tick(0.3); w.untie(w.p1); w.tick(0.5); check('a short turn of the camera does not help him up', w.down(w.p2));
  const r = w.rig('player_rig', V(3000, 0, 0)); w.tie(w.p1, r); w.tick(3); check('the scene does', !w.down(w.p2) && w.ride() === 'scene' && w.p2.link === r, String(w.ride())); check('and he is safe in it', w.p2.safe === 1);
  w.untie(w.p1); w.tick(1.5); check('and stands again', beside(w)); clean(w);
});

scene('Back on the Grid', () => {
  const w = game3('warlord', (w, L) => { L.set('start_point', 'start_stealth_intro'); L.set('hint_binding_map', new Arr()); });
  w.tick(0.3); w.p1.f.set('_stealth', new Obj('struct')); w.tick(1); w.move2();
  check('player two hides too', w.p2.f.get('hides') === 1); check('no hints that ask for keys', w.level.f.get('hint_binding_map').m.get('crouch').m.size === 0 && w.level.f.get('hint_binding_map').m.get('prone').m.size === 0);
  w.p1.f.set('in_stab_animation', 1); const r = w.rig('player_rig', V(500, 0, 0)), own = w.org(w.p2); w.tie(w.p1, r); w.tick(3); check('the knife: player two stays where he is', !w.ride() && !w.held() && d(own, w.org(w.p2)) < 1);
  w.engine.delete(r); w.p1.f.delete('in_stab_animation'); w.p1.f.set('origin', V(40, 0, 0)); w.tick(1); check('and can go on', !w.held() && !w.p2.f.has('is_flying_missile'));
  for (const n of ['player_boarding_technical', 'player_on_technical', 'technical_combat_complete', 'mortar_in_use']) w.setflag(n, 0);
  const t = w.rig('player_rig', V(1000, 0, 60)), gun = w.rig(undefined, V(1000, 0, 60)); gun.notag = 1; w.setflag('player_boarding_technical'); w.tie(w.p1, t); w.tick(2); check('getting on the technical is a scene', w.ride() === 'scene');
  w.tie(w.p1, gun); w.engine.delete(t); w.tick(1); check('on the gun it is a ride', w.ride() === 'ride' && !w.held() && w.p2.armed === 1); check('nobody can be hurt', !w.hurt(w.p1) && !w.hurt(w.p2));
  w.untie(w.p1); const k = w.rig('player_rig', V(1000, 200, 0)); w.tie(w.p1, k); w.tick(1); check('thrown off: a scene', w.ride() === 'scene' && w.p2.link === k); w.engine.delete(k); w.notify(w.level, 'turret_finished', []); w.settle(); w.tick(2);
  check('both on foot, still safe', beside(w) && w.p1.safe && w.p2.safe); w.p1.shield = 0; w.tick(5); check('then not any more', !w.p1.safe && !w.p2.safe); check('and he goes down instead of dying', w.p1.shield === 1);
  const at = w.org(w.p2), m = w.rig('player_rig', V(1100, 200, 0)); w.setflag('mortar_in_use'); w.tie(w.p1, m); w.tick(5); check('the mortar: player two is free', !w.ride() && !w.held() && d(at, w.org(w.p2)) < 1 && w.p2.armed === 1);
  check('player one safe, player two not', !w.hurt(w.p1) && w.p2.safe === 0); w.setflag('mortar_in_use', 0); w.tick(1); check('while he gets up from it: still free', !w.ride()); w.engine.delete(m); w.tick(1); check('all as before', !w.ride() && !w.held() && !w.p1.safe);
  clean(w);
});

scene('Mind the Gap, a later start point', () => {
  const w = game3('london', (w, L) => { L.set('start_point', 'docks_assault_streets'); L.set('default_start_override', 'start_of_level'); }); check('held at first', w.held()); w.tick(1.2);
  check('then free at once', beside(w) && !w.held()); w.tick(2); check('with his grenades', w.saw('disableoffhandweapons', 2) === 0); clean(w);
});
scene('Mind the Gap: the drone', () => {
  let U, I; const w = game3('london', (w, L) => { L.set('start_point', 'start_of_level'); L.set('default_start_override', 'start_of_level'); });
  const eye = w.rig(undefined, V(0, 0, 9000)); U = new Obj('uav'); U.f.set('view_controller', eye); const ef = new Arr(); ef.m.set('focus_on_player', 0); U.f.set('ent_flag', ef); I = new Obj('struct'); I.f.set('ground_origin', V(0, 0, 0)); I.f.set('ground_angles', V(0, 90, 0));
  for (const n of ['uav_slamzoom', 'uav_dialog_done', 'docks_assault', 'player_mounts_car', 'train_crashing', 'train_crash_explode']) w.setflag(n, 0);
  w.tie(w.p1, eye); w.level.f.set('intro_controller', I); w.level.f.set('uav', U); w.tick(20);
  check('player two looks through it', w.p2.link === eye && w.held() && !w.ride() && w.saw('thermalvisionon', 2) === 1, w.log.at(-1));
  ef.m.set('focus_on_player', 1); w.notify(U, 'focus_on_player', []); w.settle(); w.tick(1); w.level.f.delete('intro_controller'); w.setflag('uav_slamzoom'); w.untie(w.p1); w.p1.f.set('origin', V(0, 0, 0)); w.tick(1); check('he falls', w.p2.link && w.p2.link !== eye && w.p2.link.kind === 'script_origin');
  w.tick(3); w.move2(); check('and stands beside player one', beside(w) && !w.held(), text(w.org(w.p2))); check('normal sight again', w.saw('thermalvisionoff', 2) === 1 && w.saw('visionsetnakedforplayer', 2) === 1);
  w.setflag('uav_dialog_done'); w.tick(0.5); check('the question is closed', w.saw('closepopupmenu', 1) === 2);
  const off = w.saw('disableoffhandweapons', 2); check('no grenades yet', off > 5); w.p1.f.set('ignoreme', 1); w.setflag('docks_assault'); w.tick(1); check('grenades, and not a target', w.saw('enableoffhandweapons', 2) >= 1 && w.p2.f.get('ignoreme') === 1); w.p1.f.set('ignoreme', 0); w.tick(1); check('a target again', w.p2.f.get('ignoreme') === 0);
  const up = w.rig('player_mount_truck', V(9000, 0, 50)); w.level.f.set('groundent', w.rig(undefined, V(9000, 0, 50))); w.p1.f.set('attackeraccuracy', 0.4); w.setflag('player_mounts_car'); w.tie(w.p1, up); w.tick(1); check('into the truck: a scene', w.ride() === 'scene' && w.p2.link === up);
  const bed = w.rig(undefined, V(9000, 0, 50)); bed.notag = 1; w.tie(w.p1, bed); w.engine.delete(up); w.p2.weapons.set('m4_hybrid_grunt_optim', 20); w.tick(2);
  check('in the truck: a ride', w.ride() === 'ride' && !w.held()); check('the view turns with it', w.saw('playersetgroundreferenceent', 2) === 1); check('new ammunition', w.p2.weapons.get('m4_hybrid_grunt_optim') === 300); check('hard to hit like player one', w.p2.f.get('attackeraccuracy') === 0.4);
  w.setflag('train_crashing'); w.tick(1); check('the crash hurts nobody', !w.hurt(w.p1) && !w.hurt(w.p2) && w.p2.f.get('ignoreme') === 1); const c = w.rig('player_rig_tunnel_crash', V(9000, 30, 50)); w.tie(w.p1, c); w.tick(1); check('and is a scene', w.ride() === 'scene' && w.p2.link === c);
  clean(w);
});

scene('Goalpost', () => {
  const w = game3('hamburg', (w, L) => L.set('start_point', 'ride_in')); check('the pistol that is loaded here', w.level.f.get('coop_incap_weapon') === 'usp');
  const heli = w.rig(undefined, V(0, 0, 900)); heli.notag = 1; w.tie(w.p1, heli); w.tick(2); w.move2(); check('the helicopter is a ride', w.ride() === 'ride'); w.untie(w.p1); w.p1.f.set('origin', V(0, 0, 0)); w.tick(1); check('both on the beach', beside(w));
  for (const n of ['ramp_crash', 'tank_crash_exit']) w.setflag(n, 0);
  const T = new Obj('tank'); T.f.set('origin', V(2000, 0, 80)); const ef = new Arr(); ef.m.set('stunned_tank', 0); T.f.set('ent_flag', ef); w.level.f.set('player_tank', T);
  const up = w.rig('player_rig', V(2000, 0, 80)), hands = w.rig('m1a1_player_hands', V(2000, 0, 80)); w.tie(w.p1, up); w.tick(1); check('onto the tank: a scene', w.ride() === 'scene' && w.p2.link === up);
  T.f.set('turret_mini', new Obj('turret')); T.kind = 'tank'; w.engine.delete(up); w.tie(w.p1, T); w.tick(1); check('on the gun: a ride, though its hands lie there', w.ride() === 'ride' && !w.held(), w.ride()); check('nobody can be hurt', !w.hurt(w.p1) && !w.hurt(w.p2)); 
  w.engine.disableinvulnerability(w.p1); w.tick(0.1); check('also when the mission takes it away', w.p1.safe === 1);
  ef.m.set('stunned_tank', 1); w.untie(w.p1); w.tick(0.6); check('hit: he stays with player one', w.ride() === 'ride' && w.p2.link === w.p1 && w.saw('shellshock', 2) === 1); const belly = w.rig('player_rig', V(2000, 0, 60)); w.tie(w.p1, belly); w.p1.stance = 'crouch'; w.tick(1); check('inside: a scene', w.ride() === 'scene' && w.p2.link === belly && w.p2.stance === 'crouch', w.ride());
  w.engine.delete(belly); w.tie(w.p1, T); w.p1.stance = 'stand'; ef.m.set('stunned_tank', 0); w.tick(1); check('back on the gun', w.ride() === 'ride' && w.p2.link === w.p1);
  w.setflag('ramp_crash'); w.engine.delete(hands); const fall = w.rig('m1a1_player_hands', V(2000, 0, 44)); w.tie(w.p1, fall); w.tick(1); check('the fall: a scene', w.ride() === 'scene' && w.p2.link === fall, w.ride());
  T.gone = 1; w.level.f.delete('player_tank'); w.setflag('tank_crash_exit'); w.engine.delete(fall); const out = w.rig('player_rig', V(2000, 0, 20)); w.tie(w.p1, out); w.tick(1); check('the wreck: a scene', w.ride() === 'scene' && w.p2.link === out); check('the shock for both', w.saw('shellshock', 2) === 2);
  let pressed = 0; const n = w.notify; w.notify = function (o, e, p) { if (o === w.p1 && e === 'exit_tank_button') pressed++; return n.call(this, o, e, p); }; check('use is his to press', w.p2.cmds['+activate'] === 'cw3_climb_out'); w.notify(w.p2, 'cw3_climb_out', []); w.settle(); check('player two may open the hatch', pressed === 1);
  w.notify(w.level, 'player_on_his_way_out', []); w.settle(); w.notify(w.p2, 'cw3_climb_out', []); w.settle(); check('only once', pressed === 1); w.notify = n;
  w.engine.delete(out); w.p1.f.set('origin', V(2000, 0, 0)); w.tick(1.5); check('both on foot, can be hurt', beside(w) && !w.p1.safe && !w.p2.safe && !w.p1.f.has('stayinvulnerable'));
  w.notify(w.level, 'breaching', []); w.settle(); const a = w.rig('active_breacher_rig', V(2100, 0, 0)), b = w.rig('passive_breacher_rig', V(2100, 60, 0)); w.tie(w.p1, a); w.tie(w.p2, b); w.tick(5); check('the last door: each keeps his own arms', w.p2.link === b && !w.ride() && !w.held()); w.untie(w.p1); w.untie(w.p2); w.notify(w.level, 'sp_slowmo_breachanim_done', []); w.settle(); w.tick(1); check('and both go on', !w.held() && !w.ride() && !w.p2.f.has('is_flying_missile') && d(w.org(w.p2), V(2100, 60, 0)) < 1);
  clean(w);
});
scene('Goalpost behind the crash', () => {
  const w = game3('hamburg', (w, L) => { L.set('start_point', 'hamburg_end_street'); }); w.setflag('ramp_crash', 0); w.setflag('tank_crash_exit'); w.tick(1.2); w.move2(); check('on foot, no shock', beside(w) && w.saw('shellshock', 2) === 0); check('mortal', !w.p1.safe && !w.p2.safe); clean(w);
});
T.done();
