'use strict';
// Hunter Killer inside the submarine and on the way out of it, with one player far ahead, behind or on the ground. The mission's own functions
// for the 15 seconds and for the way into the boat run here (maps/ny_harbor_code_zodiac), with its zones where they are in the map. The
// floors are as high as the zones; everything between them is flat, and nobody climbs.
const T = require('../standin.js'), { parse, Obj, Arr, V, trees, list, text, d, check, scene, clean, done, stage } = T;
T.zones.push('ny_harbor.ff', 'sp_ny_harbor.ff');
trees.set('maps/_audio', parse('aud_send_msg( message, more )\n{\n}\naud_register_msg_handler( who )\n{\n}\n')); // no sound here

// flag, from x, y, to x, y of the map: any player sets it. The last two only count when the ones before them are set
const ZONES = [
  ['trigger_barracks_entrance', -39518, -23879, -39097, -23628], ['sandman_paired_kill', -38694, -23801, -38602, -23785], ['sub_objective_breach', -37734, -23919, -37579, -23805], ['vo_missile_room_2', -36786, -24081, -36746, -23629], ['sub_breach_sandman_to_postion', -36262, -24161, -36038, -23969],
  ['obj_capturesub_complete', -35870, -23917, -35762, -23785, 'sub_control_room_sandman_exit'], ['sub_exit_player_going_out_hatch', -35870, -23917, -35762, -23785, 'sub_control_room_sandman_exit'], ['get_on_zodiac', -35474, -23605, -35307, -23443, 'obj_capturesub_complete'],
];
const FLAGS = ['sub_breach_finished', 'breach_started', 'breach_done', 'player_at_controls', 'player_on_boat', 'chinook_success', 'sub_control_room_sandman_exit', 'start_zodiac', 'missionfailed', 'player_off_path', 'autosave_pre_carrier', 'player_too_slow', 'player_going_too_slow', 'player_going_fast_enough', 'chinook_clean_entry', 'switch_chinook', 'pause_zodiac_fail', 'start_opening_missile_doors', 'game_saving', 'destroy_ally_zodiac', 'start_exit_path_align', 'start_boat_crash', 'zodiac_gate0'];
const LADDER = V(-39495, -23857, 0), WAY = [[-39100, -23745], [-38650, -23793], [-38600, -24090], [-38000, -23850], [-37656, -23862], [-36766, -23860], [-36180, -24040]], OUT = [[-35816, -23850], [-35390, -23520]];

function submarine(from = 'capture_sub') {
  const w = T.playedGame({ template: null, script: 'sp_ny_harbor', start: from, prepare: x => { stage(x); x.level.f.set('_audio', new Obj('struct')); }, mission: x => { for (const n of new Set([...FLAGS, ...ZONES.map(z => z[0])])) x.start('common_scripts/utility', 'flag_init', x.level, [n]); x.thread(x.fn('maps/_cw3_ny_harbor', 'main'), x.level, []); } });
  const { p1, p2 } = w, L = w.L = w.level.f, move = w.move; for (const p of [p1, p2]) p.f.set('angles', V(0, 0, 0));
  w.raise = n => { if (!w.flag(n)) w.start('common_scripts/utility', 'flag_set', w.level, [n]); }; w.said = t => w.log.some(l => l.includes(t)); w.apart = () => Math.round(d(w.org(p1), w.org(p2)));
  const inside = (p, z) => { const [x, y] = w.org(p).v; return x > z[1] - 15 && x < z[3] + 15 && y > z[2] - 15 && y < z[4] + 15; };
  w.move = () => { move(); for (const p of [p1, p2]) for (const z of ZONES) if (!w.flag(z[0]) && (!z[5] || w.flag(z[5])) && !w.down(p) && inside(p, z)) w.raise(z[0]); };
  w.taken = 0; w.walk = (p, way, stop = () => false) => { for (const [x, y] of way) for (let i = 0; i < 2000 && !stop(); i++) { const [a, b] = w.org(p).v, n = Math.hypot(x - a, y - b); if (n < 9.5) break; const to = V(a + (x - a) / n * 9.5, b + (y - b) / n * 9.5, 0); p.f.set('origin', to); w.tick(0.05); if (d(w.org(p), to) > 1) w.taken++; if (w.taken > 5) return; } };
  w.act('player_sdv_rig', 'exit_to_zodiac', { seconds: 4, from: [1700, 350, -20], to: [1795, 390, -160] }, 'viewhands_player_udt'); const hands = w.hands = w.ask('maps/_utility', 'spawn_anim_model', w.level, 'player_sdv_rig', V(0, 0, 0)); hands.f.set('animname', 'player_sdv_rig'); w.engine.hide(hands); L.set('sdv_player_arms', hands);
  w.stand = (a, b) => { p1.f.set('origin', a); w.tick(1); p1.f.set('origin', a); p2.f.set('origin', b); w.tick(0.5); }; w.tick(1); w.move2(); w.raise('sub_breach_finished'); w.tick(1); return w;
}

scene('Inside: the host stands still at the ladder, player two goes on alone', () => {
  const w = submarine(), { p1, p2 } = w; w.stand(LADDER, V(-39450, -23857, 0)); w.walk(p2, WAY.slice(0, 4)); check('1500 units ahead of a resting friend nobody is moved', w.taken === 0 && d(w.org(p1), LADDER) < 1, `${w.taken}, ${text(w.org(p1))}`);
  w.walk(p2, WAY.slice(4)); check('player two gets to the door of the bridge, nobody touches him', w.taken === 0 && d(w.org(p2), V(-36180, -24040, 0)) < 20, `moved ${w.taken} times, at ${text(w.org(p2))}, ${w.log.slice(-2).join()}`);
  w.tick(12); check('nor while he waits there', d(w.org(p2), V(-36180, -24040, 0)) < 20, `${text(w.org(p2))} ${w.log.slice(-2).join()}`); check('the host was brought along', w.apart() < 1600 && w.said('player0 brought along'), `${w.apart()} ${w.log.slice(-2).join()}`); clean(w);
});
scene('Inside: player two stands still at the ladder', () => { const w = submarine(), { p1 } = w; w.stand(LADDER, V(-39450, -23857, 0)); w.walk(p1, WAY); check('the host walks undisturbed', w.taken === 0 && d(w.org(p1), V(-36180, -24040, 0)) < 20, text(w.org(p1))); check('player two was brought along', w.apart() < 1600 && w.said('player1 brought along'), w.apart()); clean(w); });
scene('Inside: player one is on the ground at the ladder', () => {
  const w = submarine(), { p1, p2 } = w; w.stand(LADDER, V(-39450, -23857, 0)); w.hurt(p1); w.tick(1); check('(he is down)', w.down(p1)); w.walk(p2, WAY.slice(0, 5)); w.tick(1); check('he stays there: his partner can walk back', d(w.org(p1), LADDER) < 1 && w.taken === 0, text(w.org(p1)));
  w.start('maps/_laststand', 'player_laststand_revive_self', p1); w.tick(1); check('up again: now he is brought along', w.apart() < 130 && !w.down(p1), w.apart()); clean(w);
});

// ---- from the keys to the boat -------------------------------------------------------------------------------
// The clock of 15 seconds starts when the first one is in the hatch, and ends when the first one is at the boat.
trees.set('maps/cw3_testexit', parse('run()\n{\n    common_scripts\\utility::flag_wait( "obj_capturesub_complete" );\n    wait 0.5;\n    thread maps\\ny_harbor_code_zodiac::sub_deck_fail();\n    wait 2;\n    common_scripts\\utility::flag_set( "start_zodiac" );\n    common_scripts\\utility::flag_wait( "get_on_zodiac" );\n    maps\\ny_harbor_code_zodiac::play_exit_to_zodiac();\n}\nhint()\n{\n    maps\\_utility::add_hint_string( "hint_zodiac", "steer", ::no );\n}\nno()\n{\n    return 0;\n}\n'));
function exit() {
  const w = submarine('bridge_breach'), { p1, p2, L } = w, E = w.engine, make = (at, name) => { const o = E.spawn(null, 'script_model', at); if (name) o.f.set('animname', name); return o; };
  for (const n of ['teleport', 'animcustom', 'allowedstances', 'linktoblendtotag', 'moveto', 'rotateto', 'delaycall', 'dontinterpolate', 'getmuzzlepos', 'playrumbleonentity']) if (!E[n]) E[n] = () => undefined;
  w.ents.sub_board_anim_node = make(V(-37186, -23857, 0)); const boat = make(V(-35387, -23457, 0), 'escape'); w.boat = boat; L.set('escape_zodiac', boat); L.set('ally_zodiac', make(V(-36462, -23265, 0))); const man = make(V(-35400, -23457, 0), 'lonestar'); L.set('sandman', man); man.f.set('a', new Obj('struct'));
  const legs = w.ask('maps/_utility', 'spawn_anim_model', w.level, 'player_sdv_rig', V(0, 0, 0)); legs.f.set('animname', 'player_sdv_rig'); L.set('sdv_player_legs', legs); w.act('zodiac', 'exit_to_zodiac', { seconds: 4 }, 'vehicle_zodiac_boat'); w.act('lonestar', 'exit_to_zodiac', { seconds: 4 });
  w.anim.f.set('notetracks', list([])); E.vehicle_getspeed = () => 50; E.anglestoup = () => V(0, 0, 1); E.useby = (s, p) => { w.facts.push('player ' + p.n + ' drives'); p.link = s; p.f.set('origin', w.org(s)); }; w.start('maps/cw3_testexit', 'hint', w.level, []); w.raise('sub_control_room_sandman_exit'); w.start('maps/cw3_testexit', 'run', w.level, []); w.tick(0.2); return w;
}
const ROOM = V(-35551, -23700, 0);
const aboard = (w, what) => { w.tick(8); check(what, w.facts.includes('player 1 drives') && w.flag('player_on_boat') && w.p1.link === w.boat && !!w.p2.link && w.p2.link !== w.boat && w.p2.link.link === w.boat && !w.down(w.p1) && !w.down(w.p2) && w.p2.armed === 1 && !w.p2.frozen, `${w.facts.slice(-3)} ${w.log.slice(-3)}`); w.tick(5); check('the 15 seconds are met', !w.facts.includes('missionfailed')); clean(w); };
scene('The way out: player two is at the boat before player one has left the bridge', () => { const w = exit(), { p2 } = w; w.stand(ROOM, V(-35700, -23850, 0)); w.walk(p2, OUT, () => w.flag('get_on_zodiac')); check('(he is there)', w.flag('get_on_zodiac')); aboard(w, 'both are in the boat, player one drives'); });
scene('The way out: player two stays on the bridge', () => { const w = exit(), { p1 } = w; w.stand(V(-35700, -23850, 0), ROOM); w.walk(p1, OUT, () => w.flag('get_on_zodiac')); aboard(w, 'both are in the boat, player one drives'); });
scene('The way out: player one is on the ground below', () => { const w = exit(), { p1, p2 } = w; w.stand(ROOM, V(-35700, -23850, 0)); w.hurt(p1); w.tick(0.2); check('(he is down)', w.down(p1)); w.walk(p2, OUT, () => w.flag('get_on_zodiac')); aboard(w, 'both are in the boat, player one drives'); });
scene('The way out: nobody goes to the boat', () => { const w = exit(), { p2 } = w; w.stand(ROOM, V(-35700, -23850, 0)); w.walk(p2, OUT.slice(0, 1)); w.tick(14); check('14 seconds after the first one was in the hatch nothing has failed', !w.facts.includes('missionfailed')); w.tick(3); check('then the mission ends, as alone', w.facts.includes('missionfailed') || w.flag('missionfailed') || w.level.f.get('missionfailed')); clean(w); });
done();
