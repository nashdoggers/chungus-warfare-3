'use strict';
// The Prologue (intro), Hunter Killer (ny_harbor) and Turbulence (hijack).
const T = require('../standin.js'), { Obj, V, list, copy, text, d, check, scene, clean, beside } = T;
T.zones.push('hijack.ff', 'intro.ff', 'ny_harbor.ff', 'sp_ny_harbor.ff');
const playedGame = o => T.playedGame({ template: null, start: 'default', ...o });

// ---- my missions ----------------------------------------------------------------------------------
function mine(map, start = 'default', more) {
  const w = playedGame({
    script: map === 'hijack' ? 'hijack' : 'sp_' + map, start,
    prepare: x => {
      const E = x.engine; x.hud = []; x.zones = []; x.link = {};
      const link = (s, o, how) => { s.link = o; s.how = how; s.f.set('origin', x.org(o)); if (s.f.get('health') <= 0) x.errors.push('linked while dead'); };
      Object.assign(E, {
        gettagorigin: (s, t) => (s.tags && s.tags[t] ? V(...x.org(s).v.map((v, i) => v + s.tags[t][i])) : x.org(s)),
        setmovespeedscale(s, v) { s.speed = v; }, allowsprint(s, v) { s.sprint = v; }, allowstand(s, v) { s.stand = v; }, allowprone(s, v) { s.prone = v; }, setstance(s, v) { s.stance = v; },
        playersetgroundreferenceent(s, o) { s.tilt = o; }, istouching: (s, z) => +!!(z && z.box && z.box(x.org(s))), getvelocity: s => s.vel || V(0, 0, 0), setvelocity(s, v) { s.vel = v; },
        moveslide(s, a, b, v) { s.f.set('slidevelocity', v); }, playsound: () => undefined, playloopsound: () => undefined, getnormalizedmovement: () => V(0, 0, 0),
        playerlinktoblend: (s, o) => link(s, o, 'blend'), playerlinktodelta: (s, o, t) => link(s, o, 'delta ' + (t || '')), playerlinkto: (s, o) => link(s, o, 'to'), playerlinktoabsolute: (s, o) => link(s, o, 'absolute'),
        gettagangles: s => s.f.get('angles') || V(0, 0, 0), bullettrace(_, a, b) { const r = new T.Arr(); r.m.set('position', b); return r; }, // nothing in the way
        issentient: () => 0, setoffhandprimaryclass(s, v) { s.offhand1 = v; }, setshader(h, n) { h.shader = n; }, fadeovertime(h, t) { h.fade = t; },
      });
      const ents = E.getentarray; E.getentarray = (s, v, k) => (v === 'script_model' ? list(x.spawned.filter(o => !o.gone && o.kind === 'script_model')) : v === 'trigger_multiple_flag_set' ? list(x.zones) : ents(s, v, k));
      const del = E.delete; E.delete = s => { del(s); for (const p of [x.p1, x.p2]) if (p.link === s) { p.link = null; x.facts.push(`player ${p.n} was tied to something deleted`); } };
      const nc = E.newclienthudelem; E.newclienthudelem = (s, o) => { const h = nc(s, o); x.hud.push(h); return h; };
      if (more) more(x);
    },
    mission: x => { for (const n of ['missionfailed']) x.start('common_scripts/utility', 'flag_init', x.level, [n]); x.thread(x.fn('maps/_cw3_' + map, 'main'), x.level, []); },
  });
  for (const p of [w.p1, w.p2]) { p.f.set('angles', V(0, 90, 0)); p.vel = V(0, 0, 0); }
  const L = w.L = w.level.f;
  w.raise = n => { const has = L.get('flag') && L.get('flag').m.has(n); if (!has) w.start('common_scripts/utility', 'flag_init', w.level, [n]); w.start('common_scripts/utility', 'flag_set', w.level, [n]); };
  w.thing = (at, name, kind = 'script_model') => { const o = new Obj(kind); o.f.set('origin', at); if (name) o.f.set('animname', name); w.spawned.push(o); return o; };
  w.mark = (o, m) => { w.notify(o, 'single anim', [m]); w.settle(); };
  w.has = t => w.log.some(l => l.includes(t)); w.at = (p, x, y, z = 0) => p.f.set('origin', V(x, y, z));
  w.black = p => w.hud.find(h => h.owner === p && h.shader === 'black' && !h.gone);
  w.slideP1 = v => { w.p1.vel = v; w.start('maps/hijack_code', 'hjk_beginsliding', w.p1, []); }; w.endP1 = () => w.start('maps/hijack_code', 'hjk_endsliding', w.p1, []);
  w.go = () => { w.tick(1); w.move2(); w.tick(1); };
  return w;
}
const E0 = w => w.engine, free = p => !p.link && !p.frozen && p.armed && !p.safe, near = (w, n = 130) => d(w.org(w.p1), w.org(w.p2)) < n;
const state = p => `link ${p.link ? p.how : 'none'} frozen ${p.frozen} armed ${p.armed} safe ${p.safe}`;
const put = (w, p, o) => { w.engine.freezecontrols(p, 1); w.engine.disableweapons(p); w.engine.playerlinktoblend(p, o); }, out = (w, p) => { w.engine.unlink(p); w.engine.freezecontrols(p, 0); w.engine.enableweapons(p); };

scene('hijack: from the start to the door that is blown open', () => {
  const w = mine('hijack', 'default', x => {
    for (const [f, k, n] of [['tarmac_level_fail', 'script_noteworthy', 'tarmac_backtrack_trigger'], ['tarmac_level_fail', 'targetname', 'end_scene_fail_trigger'], ['tarmac_level_fail', 'targetname', 'combat_scene_fail_trigger']]) { const z = new Obj('trigger'); z.f.set('script_flag', f); z.f.set(k, n); x.zones.push(z); }
  }), E = E0(w), L = w.L;
  check('both guards in time', ['body_fso_vest_a', 'head_fso_a', 'body_fso_vest_c', 'head_fso_c'].every(m => w.facts.includes('model ' + m)));
  check('two of three zones no longer fail the mission', w.zones.map(z => z.f.get('script_flag')).join() === 'cw3_backtrack,cw3_backtrack,tarmac_level_fail', w.zones.map(z => z.f.get('script_flag')).join());
  const roll = w.thing(V(0, 0, 0), '', 'script_origin'), seat = w.thing(V(0, 0, 0), '', 'script_origin'); L.set('org_view_roll', roll); E.playerlinktoabsolute(w.p1, seat); E.disableweapons(w.p1); w.go();
  check('player two sits with him, unarmed, leans with the plane', w.p2.link === w.p1 && !w.p2.armed && w.p2.tilt === roll, state(w.p2));
  E.unlink(w.p1); w.tick(1); check('beside him, unarmed, slow, no sprint', beside(w) && !w.p2.armed && !w.p2.frozen && w.p2.speed === 0.35 && w.p2.sprint === 0, state(w.p2));
  for (const n of ['debate_trigger', 'debate_trigger_b']) { const z = new Obj('trigger'); z.box = o => n === 'debate_trigger' && o.v[0] > 900; L.set(n, z); }
  w.at(w.p2, 1000, 0); w.raise('in_guard_position'); w.tick(0.2); check('player two went in first: player one is fetched', near(w) && w.org(w.p1).v[0] > 900, text(w.org(w.p1)));
  L.set('commander', w.thing(V(0, 0, 0), 'commander', 'ai')); w.raise('debate_starting'); w.tick(1); check('still unarmed', !w.p2.armed); w.mark(L.get('commander'), 'sub_cliff_ru1_hostact'); E.enableweapons(w.p1); w.tick(0.2); check('now armed', w.p2.armed === 1);
  L.set('custom_linkto_slide', 1); w.slideP1(V(100, 0, 0)); w.tick(0.2);
  check('the plane lurches: he slides by himself', w.p2.link && w.p2.link === w.p2.f.get('slidemodel') && w.p2.link !== w.p1.link, state(w.p2)); w.tick(0.4); w.endP1(); w.tick(0.2);
  check('and stands again', !w.p2.link && w.p2.f.get('slidemodel').gone && free(w.p2), state(w.p2)); w.tick(1);
  w.hurt(w.p2); w.tick(1); check('(player two is down)', w.down(w.p2)); const rig = w.thing(w.org(w.p1), 'player_rig'); put(w, w.p1, rig); w.tick(2);
  check('the door: he gets up and shares the scene', !w.down(w.p2) && w.p2.link === rig && w.p2.frozen && !w.p2.armed, state(w.p2)); w.tick(3);
  E.unlink(w.p1); E.delete(rig); E.freezecontrols(w.p1, 0); w.tick(1.3); E.enableweapons(w.p1); w.start('maps/_utility', 'blend_movespeedscale', w.p1, [0.85, 5]); w.tick(6);
  check('beside him, free, faster', beside(w) && free(w.p2) && Math.abs(w.p2.speed - 0.85) < 0.01, `${state(w.p2)} ${w.p2.speed}`); clean(w);
});

scene('hijack: zero gravity, player one down when it starts', () => {
  const w = mine('hijack', 'pre_zero_g'), E = E0(w), L = w.L; const roll = w.thing(V(0, 0, 0)); L.set('org_view_roll', roll); w.go(); check('speed 0.85', w.p2.speed === 0.85);
  w.hurt(w.p1); w.tick(1); check('(player one is down)', w.down(w.p1)); w.raise('zero_g_trig'); w.tick(0.3); check('he gets up', !w.down(w.p1)); E.disableweapons(w.p1); w.tick(0.3);
  const rig = w.thing(V(0, 0, 0), 'test_body'); L.set('zerog_player_rig', rig); E.playerlinktoblend(w.p1, rig); w.tick(1);
  const seat = w.p2.link, by = () => Math.round(Math.hypot(...w.org(seat).v.map((v, i) => v - w.org(rig).v[i]))); check('player two flies the same path 45 units from him, leans with it', !!seat && seat !== rig && by() === 45 && w.p2.tilt === rig && w.p2.frozen, state(w.p2)); w.mark(rig, 'people_fly_up'); w.tick(2.6);
  check('can look and shoot', w.p2.link === seat && w.p2.armed && !w.p2.frozen); w.hurt(w.p2); w.tick(0.5); check('bullets do not bring him down', !w.down(w.p2)); rig.f.set('origin', V(400, 0, 0)); w.tick(5);
  w.mark(rig, 'player_hit_floor'); E.enabledeathshield(w.p1, 0); E.disableweapons(w.p1); w.tick(1); check('hits the floor', w.p2.frozen && !w.p2.armed && w.p2.tilt === roll);
  w.mark(rig, 'end'); E.unlink(w.p1); E.delete(rig); E.enableweapons(w.p1); w.tick(1); check('stands beside player one, free', beside(w) && free(w.p2) && w.p2.sprint === 1, state(w.p2) + text(w.org(w.p2)));
  check('never tied to something deleted', !w.facts.some(f => /deleted/.test(f))); w.hurt(w.p1); w.tick(1); check('player one can go down again', w.down(w.p1) && !w.p1.dead); clean(w);
});

scene('hijack: the crash and the way out', () => {
  const w = mine('hijack', 'crash'), E = E0(w), L = w.L; const roll = w.thing(V(0, 0, 0)); L.set('org_view_roll', roll); w.go();
  w.at(w.p2, -29100, 0); w.at(w.p1, -28800, 0); w.raise('player_is_in_crash_room'); w.tick(0.3); check('the one behind is put through the door', near(w) && w.org(w.p1).v[0] < -29000, text(w.org(w.p1)));
  w.hurt(w.p2); w.tick(1); w.raise('start_plane_crash_aisle_2'); w.tick(0.5); check('who is down gets up', !w.down(w.p2)); const g = w.thing(V(-29100, 0, 0)); L.set('groundent', g); w.tick(1); E.playerlinktodelta(w.p1, g); w.tick(0.5);
  check('tied to the falling cabin, armed', w.p2.link === g && w.p2.armed && !w.p2.frozen && w.p2.tilt === g, state(w.p2)); check('no bullet hits the other one there', w.p1.contents === 0 && w.p2.contents === 0, `${w.p1.contents} ${w.p2.contents}`); w.tick(10); w.raise('crash_throw_player'); E.disableweapons(w.p1); const t = w.thing(V(-29100, 0, 0)); E.playerlinktoblend(w.p1, t); w.tick(0.4);
  check('thrown', w.p2.frozen && !w.p2.armed); w.raise('stop_managing_crash_player'); L.set('black_overlay', E.newclienthudelem(0, w.p1)); L.get('black_overlay').f.set('alpha', 1); w.tick(0.3);
  const b = w.black(w.p2); check('black for player two as well', b && b.f.get('alpha') === 1, String(b && b.f.get('alpha'))); w.tick(3); const ref = w.thing(V(0, 0, 0)); L.set('ground_ref_ent', ref); w.tick(7); L.get('black_overlay').f.set('alpha', 0);
  const rig = w.thing(V(9000, 3800, 0), 'player_rig'); E.playerlinktodelta(w.p1, rig); w.tick(1); check('he walks about while player one is helped up, unarmed', !w.p2.link && !w.p2.frozen && !w.p2.armed && w.p2.safe && near(w) && b.f.get('alpha') === 0 && w.p2.tilt === ref && w.p2.speed === 0.4, state(w.p2)); w.tick(5);
  E.unlink(w.p1); E.delete(rig); w.raise('player_on_feet_post_crash'); w.tick(1); check('beside him, unarmed, very slow', beside(w) && !w.p2.armed && !w.p2.frozen && !w.p2.safe && w.p2.speed === 0.2, state(w.p2) + ' ' + w.p2.speed);
  w.raise('player_exit_plane_1'); w.tick(3.2); check('0.24', w.p2.speed === 0.24); w.raise('player_exit_plane_3'); w.tick(5); check('0.35, still unarmed', w.p2.speed === 0.35 && !w.p2.armed); w.tick(7); check('armed after 11 s', w.p2.armed === 1);
  L.set('tarmac_player_move_speed', 0.6); w.raise('player_exit_plane_4'); w.tick(0.3); check('as fast as player one', w.p2.speed === 0.6);
  L.set('custom_linkto_slide', 1); w.slideP1(V(0, 400, 0)); w.tick(0.1); w.endP1(); w.tick(0.2); check('the blast throws him too, then he stands', !w.p2.link && free(w.p2), state(w.p2));
  w.notify(w.level, 'stop_drunk_walk', []); w.tick(0.8); check('level again', w.p2.tilt === undefined); w.notify(w.level, 'commander_react_to_combat', []); w.tick(0.2); check('full speed', w.p2.speed === 1);
  w.raise('start_tarmacend_combat'); w.tick(0.2); check('grenade slots, empty', w.p2.offhand1 === 'frag' && w.p2.offhand === 'flash' && w.p2.weapons.get('fraggrenade') === 0); w.tick(1); w.hurt(w.p2); w.tick(1); check('can go down again', w.down(w.p2)); clean(w);
});

scene('intro: opening, robot, slide, river', () => {
  const w = mine('intro'), E = E0(w), L = w.L; const rig = w.thing(V(0, 0, 0), 'player_rig'); L.set('player_rig', rig); L.set('black_overlay', E.newclienthudelem(0, w.p1)); L.get('black_overlay').f.set('alpha', 1); put(w, w.p1, rig); w.go();
  check('pistol, bodies', L.get('coop_incap_weapon') === 'deserteagle' && /loyalist_d/.test(w.p1.model) && /africa_assault_a/.test(w.p2.model)); check('the opening is shared, in the dark', w.p2.link === rig && w.black(w.p2).f.get('alpha') === 1, state(w.p2));
  L.get('black_overlay').f.set('alpha', 0); w.tick(1); check('both see', w.black(w.p2).f.get('alpha') === 0); out(w, w.p1); E.delete(rig); w.tick(1); check('beside him, free', beside(w) && free(w.p2), state(w.p2));
  const rig2 = w.thing(V(0, 0, 0), 'player_rig'); L.set('player_rig', rig2); put(w, w.p1, rig2); w.tick(2); check('at the desk together', w.p2.link === rig2);
  w.raise('maars_control_player_controlling_maars'); w.tick(0.2); check('player two is free at once', free(w.p2), state(w.p2)); const bot = w.thing(V(-3000, 500, 0)), drone = w.thing(V(0, 0, 0), 'yuri'); L.set('player_drone', drone); w.engine.unlink(w.p1); E.playerlinktodelta(w.p1, bot); L.get('black_overlay').f.set('alpha', 1); w.tick(2);
  check('and stays there, sees, armed; player one is not seen on the robot', free(w.p2) && !w.p1.visible && w.black(w.p2).f.get('alpha') === 0 && d(w.org(w.p1), w.org(w.p2)) > 2000, state(w.p2)); L.get('black_overlay').f.set('alpha', 0); w.hurt(w.p1); w.hurt(w.p2); w.tick(1); check('nobody goes down', !w.down(w.p1) && !w.down(w.p2)); w.tick(20);
  E.delete(drone); L.delete('player_drone'); E.unlink(w.p1); w.at(w.p1, 0, 0); E.playerlinktoblend(w.p1, rig2); w.tick(1); out(w, w.p1); E.delete(rig2); w.tick(1); check('both visible, close, can go down', w.p1.visible && w.p2.visible && near(w, 300) && !w.p1.f.get('saved_by_armor') && !w.p1.f.get('is_controlling_uav'), `${w.p1.visible} ${w.p2.visible} ${text(w.org(w.p1))} ${text(w.org(w.p2))} ${w.p1.f.get('saved_by_armor')} ${w.p1.f.get('is_controlling_uav')} ${w.log.slice(-4).join(' | ')}`); 
  w.at(w.p2, 900, 0); const r3 = w.thing(V(1000, 0, 0), 'player_rig'); L.set('player_rig', r3); put(w, w.p1, r3); w.tick(2); check('the falling building is shared', w.p2.link === r3, state(w.p2)); w.tick(7);
  E.unlink(w.p1); const s = w.thing(V(1000, 0, 0), '', 'script_origin'); w.p1.f.set('slidemodel', s); E.playerlinktodelta(w.p1, s); for (let i = 0; i < 40; i++) { s.f.set('origin', V(1000 + i * 20, 0, 0)); r3.f.set('origin', V(1000, i * 30, 0)); w.tick(0.05); }
  check('he slides with player one, not with the hands', w.p2.link === w.p1 && w.p2.frozen, state(w.p2)); E.unlink(w.p1); w.p1.f.delete('slidemodel'); w.notify(w.p1, 'stop_sliding', []); w.settle(); w.tick(1); check('a pipe stops him: both wait', w.p2.link === w.p1 && !w.down(w.p1));
  E.playerlinktoblend(w.p1, r3); w.tick(0.3); check('back in the scene', w.p2.link === r3 && !w.p2.f.get('is_controlling_uav'), state(w.p2)); const wh = E.newclienthudelem(0, w.p1); wh.f.set('alpha', 1); L.set('white_overlay', wh); w.tick(0.3); check('white for both at the end', w.hud.some(h => h.owner === w.p2 && h.shader === 'white' && h.f.get('alpha') === 1)); clean(w);
});

scene('ny_harbor: sled, submarine, bridge', () => {
  const w = mine('ny_harbor', 'default', x => { for (let i = 0; i < 2; i++) { const z = new Obj('trigger'); z.f.set('script_flag', 'player_sub_backtrack'); x.zones.push(z); } }), E = E0(w), L = w.L; const arms = w.thing(V(0, 0, 0), 'player_sdv_rig'); L.set('sdv_player_arms', arms);
  check('the zones on the way out', w.zones.every(z => z.f.get('script_flag') === 'cw3_backtrack') && L.get('flag').m.has('player_sub_backtrack')); E.freezecontrols(w.p1, 1); w.go(); check('on the sled from the beginning', w.p2.link === arms && w.p2.frozen && w.p2.safe && !w.p2.armed, state(w.p2));
  for (let i = 0; i < 30; i++) { arms.f.set('origin', V(i * 200, 0, 0)); w.at(w.p1, i * 200, 0); w.tick(0.5); } check('stays there', w.p2.link === arms && near(w, 30)); E.playerlinktoblend(w.p1, arms); w.tick(3); w.raise('sub_breach_finished'); out(w, w.p1); w.tick(1); check('on the submarine beside him, free', beside(w) && free(w.p2), state(w.p2));
  w.hurt(w.p1); w.tick(1); check('(player one is down)', w.down(w.p1)); w.at(arms, 6100, 50); E.playerlinktoblend(w.p1, arms); w.tick(1.5); check('player two uses the ladder: both go down it', !w.down(w.p1) && w.p2.link === arms && !w.p1.armed, state(w.p2) + ' / ' + state(w.p1)); out(w, w.p1); w.tick(1);
  let changed = 0; w.p1.f.set('x', 1); const n = w.notify; w.notify = function (o, name, p) { if (o === w.p1 && name === 'weapon_change') changed++; return n.call(this, o, name, p); }; w.hurt(w.p2); w.tick(1); w.raise('breach_started'); w.tick(1); check('at the door who is down gets up, safe', !w.down(w.p2) && w.p2.safe, state(w.p2)); w.tick(1.3); check('player one had no gun to put away: goes on', changed === 1, String(changed)); E.playerlinktoblend(w.p1, arms); w.tick(2); w.raise('breach_done'); out(w, w.p1); w.tick(1.2); check('free again', free(w.p2), state(w.p2)); clean(w);
});

scene('ny_harbor: boat, crash, helicopter', () => {
  const w = mine('ny_harbor', 'escape_on_zodiacs'), E = E0(w), L = w.L; const arms = w.thing(V(0, 0, 0), 'player_sdv_rig'); L.set('sdv_player_arms', arms); w.go(); check('starts beside player one', beside(w) && free(w.p2), state(w.p2));
  E.playerlinktoblend(w.p1, arms); w.tick(2); check('the way into the boat is shared', w.p2.link === arms); const boat = w.thing(V(0, 0, 0)); boat.tags = { tag_passenger: [-40, -20, 0] }; L.set('escape_zodiac', boat); E.unlink(w.p1); w.p1.f.set('_id_692e', 1); E.playerlinktodelta(w.p1, boat); E.linkto = (s, o, tag, by) => { s.link = o; s.by = [tag, by.v[2]].join(); }; const sits = o => !!w.p2.link && w.p2.link.link === o && w.p2.link.by === 'tag_passenger,6'; w.raise('player_on_boat'); w.tick(0.3);
  { const hide = E.hideonclient, who = []; E.hideonclient = (s, p) => { who.push(`${s === w.p1 ? 'one' : s === w.p2 ? 'two' : 'a thing'} for ${p === w.p2 ? 'two' : 'one'}`); return hide(s, p); }; w.tick(0.5); E.hideonclient = hide;
    check('the driver, who would cover half of his picture, is hidden from player two in every step, and nobody else is hidden', who.length >= 9 && who.every(x => x === 'one for two'), `${who.length} ${[...new Set(who)]}`); }
  check('his own seat, armed, looks over the driver\'s hands', sits(boat) && w.p2.armed && !w.p2.frozen && w.p2.stance === 'stand', state(w.p2));
  { const solid = w.p1.contents ?? 1, aim = yaw => { w.p2.f.set('angles', V(10, yaw, 0)); w.p2.angles = V(10, yaw, 0); w.tick(0.2); return w.p1.contents ?? 1; }; check('his bullets fly through the driver when he aims at him', aim(27) === 0 && aim(5) === 0, `${aim(27)} ${aim(5)}`); check('else enemies can hit the driver', aim(90) === solid && aim(207) === solid, `${aim(90)} ${aim(207)}`); aim(27); } for (let i = 0; i < 40; i++) { w.at(boat, i * 300, 0); w.tick(0.25); } check('stays in the boat', sits(boat) && w.p2.armed === 1);
  w.hurt(w.p2); w.tick(0.5); check('he can not go down here', !w.down(w.p2)); const fx = w.thing(w.org(boat)); fx.tags = boat.tags; L.set('escape_zodiac_fx', fx); w.p1.f.set('_id_692e', 0); E.unlink(w.p1); E.playerlinktodelta(w.p1, fx); w.at(boat, -5000, 0); w.tick(0.3); check('the crash: over to the copy', sits(fx)); w.tick(8);
  w.p1.f.set('_id_692e', 1); E.unlink(w.p1); w.at(boat, 20000, 0); E.playerlinktodelta(w.p1, boat); w.tick(0.3); check('and back', sits(boat)); w.tick(5); w.raise('chinook_success'); w.p1.f.set('_id_692e', 0); w.at(arms, 20000, 0); E.unlink(w.p1); E.playerlinktoblend(w.p1, arms); w.tick(1);
  check('the driver is solid again', (w.p1.contents ?? 1) !== 0, w.p1.contents); check('the flight home is shared', w.p2.link === arms && w.p2.frozen && !w.p2.armed && w.p2.stance === 'stand', state(w.p2)); w.tick(3); E.delete(boat); check('not tied to the old boat', !w.facts.some(f => /deleted/.test(f))); w.raise('view_8'); w.tick(6.2); check('black at the end', w.hud.some(h => h.owner === w.p2 && h.shader === 'black' && h.f.get('alpha') === 1)); clean(w);
});

scene('ny_harbor: player one is hit in the boat', () => {
  const w = mine('ny_harbor', 'escape_on_zodiacs'), E = E0(w), L = w.L; L.set('sdv_player_arms', w.thing(V(0, 0, 0), 'player_sdv_rig')); w.go(); const boat = w.thing(V(0, 0, 0)); boat.tags = { tag_passenger: [-40, -20, 0] }; L.set('escape_zodiac', boat); w.p1.f.set('_id_692e', 1); E.playerlinktodelta(w.p1, boat); w.raise('player_on_boat'); w.tick(1);
  w.hurt(w.p1); w.tick(1); check('he dies, both start again', w.p1.dead && w.facts.includes('missionfailed')); clean(w);
});
T.done();
