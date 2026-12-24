'use strict';
// Player two's script in Black Tuesday and everywhere: places, bodies, weapons, going down, restarts.
const T = require('../standin.js'), { Arr, B, S, print, decompile, game, World, Obj, V, copy, label, text, d, source, playedGame, check, scene, clean, beside, falling } = T;

scene('Start on foot (Manhattan Skip Briefing)', () => {
  const w = playedGame();
  check('player two waits, frozen and safe', w.p2.frozen && w.p2.safe && !w.p2.armed);
  check('intel is gone', w.intel.every(t => t.gone) && Object.values(w.ents).every(o => o.gone));
  check('revive is on', w.level.f.get('laststand_type') === 1 && w.flag('laststand_on') === 1);
  w.p1.f.set('origin', V(500, 500, 0)); w.tick(1); w.move2(); w.tick(1);
  check('he stands next to player one', beside(w), text(w.org(w.p2)));
  check('he can move, shoot and be hurt', !w.p2.frozen && w.p2.armed && !w.p2.safe);
  check('same weapons, no left-over', ['m4_hybrid_grunt_optim', 'fraggrenade', 'ninebang_grenade', 'xm25'].every(x => w.p2.weapons.has(x)) && !w.p2.weapons.has('flash_grenade'), [...w.p2.weapons.keys()].join());
  check('same ammo', w.p2.weapons.get('m4_hybrid_grunt_optim') === 1500);
  check('gun in hand', /m4/.test(w.p2.held), w.p2.held);
  check('hands and flash grenades', w.p2.hands === 'viewhands_delta_shg' && w.p2.offhand === 'flash');
  check('both have a body', /body_delta/.test(w.p1.model) && /body_delta/.test(w.p2.model) && w.p1.model !== w.p2.model, w.p1.model + ' / ' + w.p2.model);
  check('same threat group', w.p2.group === 'player_squad_broad');
  check('both visible', w.p1.visible && w.p2.visible);
  w.tick(12); w.engine.giveweapon(w.p1, 'usp'); w.engine.takeweapon(w.p1, 'xm25'); w.tick(1);
  check('later each keeps his own weapons', !w.p2.weapons.has('usp') && w.p2.weapons.has('xm25'));
  clean(w);
});

scene('A file for one mission (maps/_cw3_<map>)', () => {
  let when = -1, held, over; const w = playedGame({ mission: w => { when = w.time; held = w.p2.frozen; over = w.level.f.has('cw3') && w.level.f.get('laststand_type'); w.level.f.set('coop_incap_weapon', 'fnfiveseven'); } });
  check('its main() runs once, in the first frame, after ours', when === 0 && held === 1 && over === 1, `${when} ${held} ${over}`);
  check('what it sets wins', w.level.f.get('coop_incap_weapon') === 'fnfiveseven'); clean(w);
  const calls = (() => { const [n, b] = B.missionCall(game, 'maps/_cw3_ny_manhattan'), f = S.open(S.unpack(b)).functions.find(f => label(f.name) === 'main'), own = B.zoneScripts(game, 'sp_ny_manhattan.ff').get(n), was = S.open(own).functions.find(f => label(f.name) === 'main'); return { n, more: f.ins.length - was.ins.length, first: print(decompile(S.open(S.unpack(b)))).split('\n').find(l => l.includes(';')) }; })();
  check('the mission\'s own script names it first', calls.n === 'maps/sp_ny_manhattan' && /cw3_mission = .*_cw3_ny_manhattan::main;/.test(calls.first), JSON.stringify(calls));
});

scene('Bodies with all joints (cw3_bodies, src/bodies.c)', () => {
  const w = playedGame({ bodies: 1 }); w.tick(1);
  check('both wear the copy that fits the player animations', [w.p1, w.p2].every(p => /^cw3_body_delta_\w+\+head_delta/.test(p.model)), w.p1.model + ' / ' + w.p2.model);
  check('it is registered in time', ['aa', 'bb'].every(x => w.facts.includes('model cw3_body_delta_elite_assault_' + x))); clean(w);
});

scene('Down, revived, both down', () => {
  const w = playedGame(); w.tick(1); w.move2(); w.tick(1);
  check('player two can be hurt', w.hurt(w.p2)); w.tick(1);
  check('he is down, not dead', w.down(w.p2) && !w.p2.dead);
  check('with a pistol', w.p2.held === 'usp' && w.p2.armed, w.p2.held);
  const prompt = w.spawned.find(o => o.link === w.p2); check('player one gets the revive prompt', prompt && prompt.usable);
  w.p1.use = 1; w.notify(prompt, 'trigger', [w.p1]); w.settle(); w.tick(3); w.p1.use = 0; w.tick(2);
  check('he is up again', !w.down(w.p2) && !w.p2.dead && w.p2.f.get('health') === 100);
  check('with his rifle, free to move and shoot', /m4/.test(w.p2.held) && w.p2.armed && !w.p2.frozen && !w.p2.safe, `${w.p2.held} ${w.p2.armed} ${w.p2.frozen} ${w.p2.safe}`);
  check('the pistol is gone again', !w.p2.weapons.has('usp')); w.tick(3);
  w.hurt(w.p1); w.tick(1); check('player one down', w.down(w.p1) && !w.p1.dead);
  check('the mission goes on', !w.facts.includes('missionfailed')); w.tick(2);
  w.hurt(w.p2); w.tick(1); check('both down ends the mission once', w.facts.filter(x => x === 'missionfailed').length === 1, w.facts.slice(-3).join());
  clean(w);
});

scene('Bleeding out', () => {
  const w = playedGame(); w.tick(1); w.move2(); w.tick(1); w.hurt(w.p1); w.tick(100); check('still time', !w.p1.dead); w.tick(30);
  check('ends the mission', w.p1.dead && w.facts.includes('missionfailed')); clean(w);
});

scene('The ride at the beginning (Intro)', () => {
  const w = playedGame(), arms = new Obj('arms'); arms.f.set('origin', V(-3000, 100, 40)); w.level.f.set('player_arms', arms);
  w.engine.freezecontrols(w.p1, 1); w.engine.disableweapons(w.p1); w.engine.playerlinktoblend(w.p1, arms); w.tick(2); w.move2();
  check('player two is in the same scene', w.p2.link === arms && w.p2.frozen && !w.p2.armed && w.p2.safe);
  check('bodies are hidden', !w.p1.visible && !w.p2.visible); check('no arrow to the partner in the shared picture', !w.flag('coop_show_constant_icon'));
  for (let i = 0; i < 30; i++) { arms.f.set('origin', V(-3000 + i * 100, 100, i > 27 ? 0 : 40)); w.tick(1); }
  check('he stays with it', w.p2.link === arms && d(w.org(w.p1), w.org(w.p2)) < 1);
  w.engine.unlink(w.p1); w.engine.enableweapons(w.p1); w.engine.freezecontrols(w.p1, 0); w.tick(1.5);
  check('out next to player one', !w.p2.link && beside(w), text(w.org(w.p2)));
  check('the arrow is back', w.flag('coop_show_constant_icon') === 1); check('free, armed, visible', !w.p2.frozen && w.p2.armed && !w.p2.safe && w.p2.visible && w.p1.visible && /m4/.test(w.p2.held), w.p2.held);
  // from a scene into a seat, as at the helicopter
  const hind = new Obj('hind'); hind.f.set('origin', V(5000, 0, 900)); arms.f.set('origin', V(4900, 0, 0));
  w.engine.playerlinktoblend(w.p1, arms); w.tick(1); check('next scene', w.p2.link === arms);
  w.engine.playerlinktodelta(w.p1, hind); w.tick(1); check('then he rides with player one and can shoot', w.p2.link === w.p1 && w.p2.armed && !w.p2.frozen && !w.p2.safe);
  hind.f.set('origin', V(9000, 0, 900)); w.tick(1); check('all the way', d(w.org(w.p1), w.org(w.p2)) < 1);
  clean(w);
});

scene('Somebody goes down in a scene or on a ride', () => {
  const start = () => { const w = playedGame(), arms = new Obj('arms'); arms.f.set('origin', V(100, 0, 0)); w.tick(2); w.p1.f.set('origin', V(100, 0, 0)); w.move2(); w.tick(2); const E = w.engine;
    return { w, arms, E, scene: () => { w.level.f.set('player_arms', arms); E.freezecontrols(w.p1, 1); E.disableweapons(w.p1); E.playerlinktoblend(w.p1, arms); }, over: () => { E.unlink(w.p1); E.enableweapons(w.p1); E.freezecontrols(w.p1, 0); } }; };
  { // revived less than a second before the scene: the game's revive must not undo what the scene did to him
    const { w, arms, scene: begin, over } = start(); w.hurt(w.p2); w.tick(1); w.thread(w.fn('maps/_laststand', 'player_laststand_revive_self'), w.p2, []); w.tick(0.2);
    check('player two is up again', !w.down(w.p2)); begin(); w.tick(0.9); check('and in the scene', w.p2.link === arms);
    let held = true; for (let i = 0; i < 30; i++) { w.tick(0.1); held = held && w.p2.safe && !w.p2.armed; } check('he stays safe and unarmed all the time', held);
    over(); w.tick(1.5); check('after it he is free, armed and can be hurt', !w.p2.frozen && w.p2.armed && !w.p2.safe && !w.p2.link); clean(w);
  }
  { // shot on a ride that ends before he is up
    const { w, arms, E } = start(); E.playerlinktodelta(w.p1, arms); w.tick(1); check('player two rides along', w.p2.link === w.p1); w.hurt(w.p2); w.tick(0.5); check('he is shot down on it', w.down(w.p2));
    E.unlink(w.p1); w.tick(1); check('at the end he is untied and to be seen', !w.p2.link && w.p2.visible && w.p1.visible); for (let i = 0; i < 8; i++) { w.p1.f.set('origin', V(200 + i * 100, 0, 0)); w.tick(0.2); } check('player one can walk away from him', d(w.org(w.p1), w.org(w.p2)) > 500, text(w.org(w.p2))); clean(w);
  }
  { // player one is down when the scene ends: player two is the only one who can help
    const { w, arms, scene: begin, over } = start(); begin(); w.tick(1); check('player two is held in the scene', w.p2.frozen && !w.p2.armed); w.hurt(w.p1); w.tick(0.5); check('player one is down', w.down(w.p1));
    over(); w.tick(1.5); check('player two is let go beside him', !w.p2.frozen && w.p2.armed && !w.p2.link && w.p2.visible && beside(w), text(w.org(w.p2))); clean(w);
  }
});

scene('Checkpoints of the missions', () => {
  const off = playedGame(); off.tick(1); check('off when this build can\'t load them on both PCs', off.flag('disable_autosaves') === 1); clean(off);
  const on = playedGame({ prepare: w => w.dvars.set('cw3_checkpoints', '1') }); on.tick(1); check('on when it can', !on.flag('disable_autosaves')); clean(on);
});

scene('Staying together', () => {
  const w = playedGame(); w.tick(2); w.p2.f.set('origin', V(800, 0, 0)); w.tick(2);
  check('walking apart is allowed', d(w.org(w.p2), V(800, 0, 0)) < 1);
  w.p1.f.set('origin', V(20000, 0, 0)); w.tick(0.5); check('a teleport takes both', beside(w), text(w.org(w.p2)));
  w.p2.f.set('origin', V(26000, 0, 0)); w.tick(6); check('some patience when far apart', !beside(w)); w.tick(4); check('then he is fetched', beside(w));
  w.p1.f.set('origin', V(0, 0, 500)); w.tick(1); check('not into the air', w.org(w.p2).v[2] === 0 && !beside(w)); w.p1.f.set('origin', V(0, 0, 0)); w.tick(0.5); check('but as soon as player one lands', beside(w));
  w.p1.f.set('is_controlling_uav', 1); const drone = new Obj('drone'); drone.f.set('origin', V(0, 9000, 4000)); const was = w.org(w.p1), own = w.org(w.p2); w.p1.link = drone; w.tick(3);
  w.p1.link = null; w.p1.f.set('origin', was); w.p1.f.delete('is_controlling_uav'); w.tick(1); check('a drone flight moves nobody', d(own, w.org(w.p2)) < 1);
  clean(w);
});

scene('The jump key: use and melee together for three seconds', () => {
  const w = playedGame(), E = w.engine, line = new Map(), hold = (p, on) => { p.use = on; p.knife = on; }, shown = p => (line.get(p) && !line.get(p).gone ? line.get(p).text : '');
  const hud = E.newclienthudelem; E.newclienthudelem = (_, p) => { const h = hud(_, p); line.set(p, h); return h; }; E.destroy = h => { h.gone = 1; }; E.settext = (h, t) => { h.text = t; }; E.meleebuttonpressed = p => p.knife || 0;
  w.tick(2); w.move2(); w.p2.f.set('origin', V(800, 0, 0)); w.tick(1);
  hold(w.p1, 1); w.tick(2); check('not at once, and he is told', d(w.org(w.p1), V(0, 0, 0)) < 1 && /^Keep holding/.test(shown(w.p1)) && !shown(w.p2), shown(w.p1));
  w.tick(1.5); check('player one goes to player two', beside(w) && w.org(w.p1).v[0] > 600, text(w.org(w.p1))); check('player two is moved by nobody', d(w.org(w.p2), V(800, 0, 0)) < 1, text(w.org(w.p2))); check('the line is gone', !shown(w.p1));
  w.p2.f.set('origin', V(1600, 0, 0)); w.tick(5); check('once for each time he holds them', w.org(w.p1).v[0] < 900, text(w.org(w.p1))); hold(w.p1, 0); w.tick(0.2);
  w.p1.f.set('origin', V(1610, 900, 0)); w.tick(0.5); check('a jump of the mission still takes both', beside(w), text(w.org(w.p2)));
  w.p2.f.set('origin', V(1610, 2000, 0)); hold(w.p2, 1); w.tick(3.5); check('player two goes to player one', beside(w) && w.org(w.p2).v[1] < 1100, text(w.org(w.p2))); hold(w.p2, 0); w.tick(0.2);
  w.p2.f.set('origin', V(1610, 2000, 0)); w.p2.use = 1; w.tick(5); w.p2.use = 0; w.p2.knife = 1; w.tick(5); check('one key alone does nothing', !beside(w)); hold(w.p2, 0); w.tick(0.2);
  hold(w.p2, 1); w.tick(2); hold(w.p2, 0); w.tick(0.1); check('let go too early: nothing, and no line', !beside(w) && !shown(w.p2)); hold(w.p2, 1); w.tick(2); check('the time begins again', !beside(w)); hold(w.p2, 0); w.tick(0.2);
  w.p1.f.set('origin', V(1610, 900, 300)); hold(w.p2, 1); w.tick(4); check('not into the air', !beside(w)); w.p1.f.set('origin', V(1610, 900, 0)); w.tick(0.2); check('but as soon as the other one lands', beside(w)); hold(w.p2, 0); w.tick(0.2);
  w.p2.f.set('origin', V(1610, 2000, 0)); const drone = new Obj('arms'); drone.f.set('origin', V(1610, 900, 0)); E.isusingturret = p => +(p === w.p1); hold(w.p2, 1); w.tick(5); check('not to somebody at a gun, and he is told', !beside(w) && /can't jump/.test(shown(w.p2)), shown(w.p2));
  E.isusingturret = () => 0; w.tick(2); check('then not at once either', !beside(w)); w.tick(1); check('it goes on when it is possible', beside(w)); hold(w.p2, 0); w.tick(0.2);
  w.p2.f.set('origin', V(1610, 2000, 0)); w.tick(0.2); w.hurt(w.p1); w.tick(1); hold(w.p2, 1); w.tick(5); check('not while somebody is down', w.down(w.p1) && !beside(w) && /can't jump/.test(shown(w.p2)), shown(w.p2)); hold(w.p2, 0); clean(w);
});

scene('The jump key: they are told about it', () => {
  const w = playedGame(), E = w.engine, line = new Map(), shown = p => (line.get(p) && !line.get(p).gone ? line.get(p).text : '');
  const hud = E.newclienthudelem; E.newclienthudelem = (_, p) => { const h = hud(_, p); line.set(p, h); return h; }; E.destroy = h => { h.gone = 1; }; E.settext = (h, t) => { h.text = t; };
  w.tick(2); w.move2(); w.p2.f.set('origin', V(1500, 0, 0)); w.tick(15); w.p2.f.set('origin', V(300, 0, 0)); w.tick(2); w.p2.f.set('origin', V(1500, 0, 0)); w.tick(15); check('not while they come back again and again', !shown(w.p1) && !shown(w.p2));
  w.tick(7); check('after 20 seconds apart, both', [w.p1, w.p2].every(p => /^Stuck\? Hold .*activate.*melee/.test(shown(p))), shown(w.p1)); w.tick(8); check('for 8 seconds', !shown(w.p1) && !shown(w.p2)); w.tick(60); check('once', !shown(w.p1) && !shown(w.p2)); clean(w);
});

// The game's own functions do the work here (maps/_utility), only the last two commands are caught.
scene('Light and fog: player two has what a scene gives player one', () => {
  const seen = new Map(), fog = new Map(), fade = new Map(), inside = new Set(), key = (p, z) => `${p.n} ${z === zone}`, zone = new Obj('trigger_multiple_visionset'), slope = new Obj('trigger_multiple_visionset'), zones = new Arr();
  zone.f.set('script_visionset', 'cellar'); slope.f.set('script_visionset_start', 'dawn'); slope.f.set('script_visionset_end', 'noon'); zones.push(zone); zones.push(slope);
  const w = playedGame({ prepare: w => { const E = w.engine, old = E.getentarray; E.getentarray = (s, v, k) => (v === 'trigger_multiple_visionset' ? zones : old(s, v, k)); E.istouching = (p, z) => +inside.has(key(p, z));
    E.visionsetnakedforplayer = (p, n, t) => { seen.set(p, n); fade.set(p, t); }; E.playersetexpfog = (p, near) => { fog.set(p, near); };
    const all = new Arr(); [['sewer', 1], ['town', 2], ['cellar', 3], ['dawn', 4], ['noon', 5], ['flare', 6]].forEach(([n, near]) => { const s = new Obj('struct'); for (const k of ['halfwaydist', 'red', 'green', 'blue', 'maxopacity', 'transitiontime']) s.f.set(k, 1); s.f.set('startdist', near); all.m.set(n, s); }); w.level.f.set('vision_set_fog', all); w.level.f.set('lvl_visionset', 'town'); } });
  const { p1, p2 } = w, light = (p, n) => { w.start('maps/_utility', 'vision_set_fog_changes', p, [n, 1]); w.tick(0.2); }, at = (p, z, on) => inside[on ? 'add' : 'delete'](key(p, z)); w.tick(2); w.move2();
  check('nothing by itself', !seen.size, [...seen.values()].join()); light(p1, 'sewer'); check('a scene: both, the light and the fog', seen.get(p2) === 'sewer' && fog.get(p2) === 1, `${seen.get(p2)} ${fog.get(p2)}`);
  w.dvars.set('vision_set_current', 'flare'); light(p1, 'flare'); check('also what the whole mission has just now', seen.get(p2) === 'flare', seen.get(p2)); w.dvars.set('vision_set_current', '');
  w.tick(2.5); at(p1, zone, 1); light(p1, 'cellar'); check('a zone player one walks into: not player two, he is not there', seen.get(p1) === 'cellar' && seen.get(p2) === 'flare', seen.get(p2)); at(p1, zone, 0);
  at(p1, slope, 1); light(p1, 'dawn'); light(p1, 'noon'); check('nor a zone that changes on the way through', seen.get(p2) === 'flare', seen.get(p2)); at(p1, slope, 0);
  at(p1, zone, 1); at(p2, zone, 1); light(p1, 'cellar'); check('but when both are in it', seen.get(p2) === 'cellar', seen.get(p2)); at(p1, zone, 0); at(p2, zone, 0);
  light(p2, 'town'); check('what player two walks through is his alone', seen.get(p1) === 'cellar', seen.get(p1)); p1.f.set('origin', V(20000, 0, 0)); w.tick(0.5); check('put beside player one he sees what is there', beside(w) && seen.get(p2) === 'cellar' && fog.get(p2) === 3, seen.get(p2));
  p2.f.set('cw3_own_way', 1); light(p1, 'sewer'); check('not while he looks out of a plane or a drone', seen.get(p1) === 'sewer' && seen.get(p2) === 'cellar', seen.get(p2)); p2.f.delete('cw3_own_way'); w.tick(0.2); check('but when he is back', seen.get(p2) === 'sewer', seen.get(p2));
  w.tick(2.5); w.start('maps/_utility', 'vision_set_fog_changes', p1, ['flare', 8]); w.tick(0.2); check('as slowly as player one', seen.get(p2) === 'flare' && fade.get(p2) === 8, `${seen.get(p2)} ${fade.get(p2)}`);
  at(p1, zone, 1); light(p1, 'cellar'); check('a flash ends for both, also when player one is in a zone by then', seen.get(p2) === 'cellar', seen.get(p2)); at(p1, zone, 0);
  light(p1, 'sewer'); w.tick(1); light(p2, 'town'); at(p1, zone, 1); light(p1, 'cellar'); check('not when player two has walked on by then', seen.get(p2) === 'town', seen.get(p2));
  w.level.f.set('lvl_visionset', 'noon'); w.tick(0.2); p1.f.set('origin', V(-20000, 0, 0)); w.tick(0.5); check('(put beside player one)', beside(w)); check('in a zone player one has its light, whatever all have got since', seen.get(p2) === 'cellar', seen.get(p2)); at(p1, zone, 0);
  light(p2, 'town'); p1.f.set('origin', V(20000, 0, 0)); w.tick(0.5); check('a light for everybody is newer than the one player one had before', beside(w) && seen.get(p2) === 'noon', seen.get(p2));
  light(p1, 'sewer'); check('and what a scene gives player one after it is newer again', seen.get(p2) === 'sewer', seen.get(p2));
  const n = playedGame({ prepare: w => { w.engine.visionsetnakedforplayer = p => { seen.set('new', p); }; } }); n.tick(2); n.p1.f.set('origin', V(20000, 0, 0)); n.tick(0.5); check('a mission without any of this: nothing', beside(n) && !seen.has('new')); clean(n);
  clean(w);
});

scene('A slope: player one slides alone', () => {
  const w = playedGame(); w.tick(2); w.move2(); w.p2.f.set('origin', V(500, 0, 0)); w.tick(1);
  const sled = new Obj('slide'); sled.f.set('origin', V(0, 0, 0)); w.p1.f.set('slidemodel', sled); w.p1.link = sled;
  for (let i = 1; i <= 20; i++) { sled.f.set('origin', V(0, 100 * i, -40 * i)); w.p1.f.set('origin', V(0, 100 * i, -40 * i)); w.tick(0.1); }
  check('player two stays where he is, free, with his gun', d(w.org(w.p2), V(500, 0, 0)) < 1 && !w.p2.link && w.p2.armed && !w.p2.frozen, text(w.org(w.p2)));
  w.p1.link = null; w.p1.f.delete('slidemodel'); w.tick(1); check('also after it: 2,150 units are no jump', d(w.org(w.p2), V(500, 0, 0)) < 1, text(w.org(w.p2)));
  w.p1.f.set('origin', V(9000, 0, 0)); w.tick(0.5); check('a jump of the mission after that takes both', beside(w), text(w.org(w.p2))); clean(w);
});

scene('Tight places', () => {
  let w = playedGame(); w.wall = p => p.v[0] > 10; w.tick(1); check('a wall on the right: the left side', beside(w) && w.org(w.p2).v[0] < 0, text(w.org(w.p2)));
  w = playedGame(); w.floor = p => (p.v[0] > 20 ? -500 : 0); w.tick(1); check('a roof edge on the right: away from it', beside(w) && w.org(w.p2).v[0] < 0, text(w.org(w.p2)));
  w = playedGame(); w.wall = p => Math.hypot(p.v[0], p.v[1]) > 20; w.tick(1); check('no room at all: the same spot, bodies hidden', d(w.org(w.p1), w.org(w.p2)) < 1 && !w.p1.visible); clean(w);
  const solid = () => [w.p1, w.p2].map(p => p.contents ?? 1).join(); check('and neither is an obstacle there, or both would hang in each other', solid() === '0,0', solid());
  w.p2.f.set('origin', V(29, 0, 0)); w.tick(0.1); check('also half a step apart', solid() === '0,0', solid()); w.p2.f.set('origin', V(30.1, 0, 0)); w.tick(0.1); check('solid again as soon as they stand next to each other', solid() === '1,1', solid());
  w.p2.f.set('origin', V(5, 5, 60)); w.tick(0.1); check('one on the head of the other: inside while that one stands', solid() === '0,0', solid()); w.p1.stance = 'crouch'; w.tick(0.1); check('not when he crouches', solid() === '1,1', solid()); clean(w);

  // Side by side, at the places where test players stood: they touch at 30.0 all around, and on each other's head earlier the farther off its middle.
  w = playedGame(); w.tick(2); const at = (x, y, z) => { w.p2.f.set('origin', V(x, y, z)); w.tick(0.1); return solid(); }; w.p1.f.set('origin', V(0, 0, 0));
  check('they touch at a slant (run 2026-12-23-15-37-48): both stay solid', at(22.7, 19.8, 0) === '1,1' && at(-19.6, 22.9, 0) === '1,1', solid());
  check('one stands on the edge of the head of the other (run 2026-12-23-21-03-08): both stay solid', at(19.1, -2.7, 63.2) === '1,1', solid()); check('deeper than that he is inside', at(19.1, -2.7, 55) === '0,0', solid());
  at(60, 0, 0); check('pressed against each other: solid', at(29.96, 0, 0) === '1,1', solid()); at(10, 0, 0); check('but out of each other only when nothing overlaps', at(29.96, 0, 0) === '0,0' && at(30.01, 0, 0) === '1,1', solid());

  // The game calls it prone when he is shot down, but his body is as high as crouched.
  w.move2(); w.p1.stance = 'prone'; check('35 above somebody who lies: free of him', at(5, 0, 35) === '1,1', solid()); w.hurt(w.p1); w.tick(0.1); check('35 above somebody who is down: inside him', w.down(w.p1) && at(5, 0, 35) === '0,0', solid()); clean(w);
  w = playedGame(); w.tick(2); w.p1.f.set('origin', V(0, 0, 0));

  // Player two on his own sled, the family in the video: something else has made him no obstacle and gives it back itself.
  w.p2.contents = 0; check('no obstacle already: he stays so when they part', at(5, 0, 0) === '0,0' && at(60, 0, 0) === '1,0', solid()); at(5, 0, 0); w.p2.contents = 1; w.tick(0.1);
  check('given back while they are still inside each other: not yet', solid() === '0,0', solid()); check('and he is solid for good afterwards', at(60, 0, 0) === '1,1', solid()); clean(w);

  // The hatch of the submarine: a scene takes both and lets go of them above the floor. In the game nobody who stands inside somebody else moves or falls.
  w = playedGame(); w.tick(2); const lift = new Obj('hatch'); lift.f.set('origin', V(3000, 0, 14)); w.p1.link = lift; w.p1.f.set('origin', V(3000, 0, 14)); w.tick(2); check('the scene takes both', !!w.p2.link && d(w.org(w.p1), w.org(w.p2)) < 1, text(w.org(w.p2)));
  check('while both are tied to it nothing changes', solid() === '1,1', solid()); w.p2.link = null; w.tick(0.05); check('one is free inside the other: no obstacle', solid() === '0,0', solid());
  w.p1.link = null; const fall = () => { for (const p of [w.p1, w.p2]) { const o = w.org(p), q = w.org(p === w.p1 ? w.p2 : w.p1), other = p === w.p1 ? w.p2 : w.p1; if (!p.link && !(d(o, q) < 30 && (other.contents ?? 1)) && o.v[2] > 0) p.f.set('origin', V(o.v[0], o.v[1], Math.max(0, o.v[2] - 7))); } };
  for (let i = 0; i < 20; i++) { w.tick(0.05); fall(); } check('after it both fall, player two is put beside him, and both are solid', w.org(w.p1).v[2] === 0 && beside(w) && solid() === '1,1', text(w.org(w.p1)) + ' ' + text(w.org(w.p2)) + ' ' + solid()); clean(w);
});

scene('Falling: a place where he stood well, and an end', () => {
  // a roof at 0 (x below 100), a ledge outside at -30, the street at -900. The watching is what maps/_cw3_turn and others ask every step.
  const roof = () => { const w = playedGame(); w.tick(1); w.move2(); w.tick(1); w.engine.unlink(w.p2); w.p2.f.set('cw3_own_way', 1); w.p1.f.set('origin', V(-500, 0, 0)); // (nobody fetches him)
    w.fall = falling(w, [[-2000, 100, -2000, 2000, 0], [100, 115, -2000, 2000, -30]], -900); w.ground = new Obj('struct'); w.gives = [];
    w.go = s => w.tick(s, () => { w.fall(); const g = w.ask('maps/_cw3', 'keep_from_falling', w.p2, w.ground, 90); if (g) w.gives.push(g); }); w.put = (...xyz) => { w.p2.f.set('origin', V(...xyz)); w.p2.vel = [0, 0, 0]; }; w.x = () => w.org(w.p2).v[0]; w.z = () => w.org(w.p2).v[2]; return w; };
  { const w = roof(); w.put(0, 0, 0); w.go(2); w.put(80, 0, 0); w.go(3); w.put(108, 0, -30); w.go(3); w.put(140, 0, -60); w.p2.vel = [300, 0, -200]; w.go(1); check('not where he only stood at the edge or on a ledge outside, but well inside', w.gives.join() === '1' && w.x() === 0 && Math.abs(w.z()) < 1.5, w.gives + ' ' + text(w.org(w.p2))); check('without the speed of his fall', Math.hypot(...w.p2.vel) < 1, w.p2.vel.join()); clean(w); }
  { const w = roof(); w.put(0, 0, 0); w.go(2); w.put(-50, 0, 0); w.go(0.5); w.put(140, 0, -60); w.go(1); check('half a second is too short', w.x() === 0, w.x()); clean(w); }
  { const w = roof(); w.put(20, 0, 0); w.go(0.2); w.put(140, 0, -60); w.go(1); check('he never stood anywhere longer: the first place is better than nothing', w.x() === 20 && w.gives.join() === '1', w.x()); clean(w); }
  { const w = roof(); w.put(0, 0, 0); w.go(2); w.put(-300, 0, 0); let h = 0; const f = w.floor; w.floor = p => (p.v[0] < -250 && p.v[0] > -350 ? h : f(p)); w.tick(3, () => { h += 4; w.p2.f.set('origin', V(-300, 0, h)); w.p2.vel = [0, 0, 0]; w.ask('maps/_cw3', 'keep_from_falling', w.p2, w.ground, 90); }); h = -900; w.put(140, 0, -60); w.go(1); check('a lift that carried him is no firm ground', w.x() === 0, text(w.org(w.p2))); clean(w); }
  { const w = roof(); w.put(0, 0, 0); w.go(2); w.put(-480, 0, 0); w.p1.link = new Obj('model'); w.p1.link.f.set('origin', V(-500, 0, 0)); w.tick(3, () => { w.p1.f.set('origin', V(-500, 0, 0)); w.p2.f.set('origin', V(-480, 0, 0)); w.p2.link = null; w.fall(); w.ask('maps/_cw3', 'keep_from_falling', w.p2, w.ground, 90); }); w.p1.link = null; w.put(140, 0, -60); w.go(1); check('nor is the place of player one\'s scene', w.x() === 0, text(w.org(w.p2))); }
  { const w = roof(); w.put(0, 0, 0); w.go(2); for (let i = 0; i < 4; i++) { w.put(140, 0, -60); w.go(1.5); } check('the third fall within 10 seconds is told', w.gives.join() === '1,1,2,2', w.gives.join()); const o = roof(); o.put(0, 0, 0); o.go(2); for (let i = 0; i < 4; i++) { o.put(140, 0, -60); o.go(6); } check('one now and then is not', o.gives.join() === '1,1,1,1', o.gives.join()); clean(w); clean(o); }
  { const w = roof(), hook = new Obj('model'); w.put(0, 0, 0); w.go(2); hook.f.set('origin', V(140, 0, -400)); w.p2.link = hook; w.p2.f.set('origin', V(140, 0, -400)); w.go(1); check('whoever hangs on something is left there', !w.gives.length && w.z() === -400, w.gives + ' ' + text(w.org(w.p2))); clean(w); }
  { const w = roof(); w.p2.vel = [300, 0, -900]; w.ask('maps/_cw3', 'move_beside', w.p2, w.p1); check('whoever is fetched to player one stands there: no speed left', Math.hypot(...w.p2.vel) === 0, w.p2.vel.join()); clean(w); }
  { const w = roof(); w.thread(w.fn('maps/_cw3', 'stand_still'), w.p2, [3]); w.tick(1); check('(his keys do nothing)', w.p2.frozen); w.tick(1); w.thread(w.fn('maps/_cw3', 'stand_still'), w.p2, [3]); w.tick(2); check('asked again: from then on', w.p2.frozen); w.tick(1.3); check('then they count again', !w.p2.frozen);
    w.thread(w.fn('maps/_cw3', 'stand_still'), w.p2, [1]); w.tick(0.5); w.ask('maps/_cw3', 'hold', w.p2); w.tick(2); check('a scene that holds him meanwhile keeps him', w.p2.frozen); clean(w); }
});

// Why the mission failed. The mission writes the name of its text into ui_deadquote in the step of the fail; these are all names the campaign's scripts put there, also through
// variables and arguments of functions (DERIVED: followed through all of them on 2026-12-24).
const names = s => s.split('; ').flatMap(g => { const [first, rest] = g.split(': '); return rest.split(' ').map(n => first + '_' + n); });
const FAILS = names('AC130: FRIENDLY_FIRE; BERLIN: ALLY_TANKS_FAIL BRIDGE_BATTLE_FAIL_QUOTE LAST_STAND_FAIL SNIPER_TANK_FAIL_QUOTE; CASTLE: FAILED_TO_DEPLOY FAILED_TO_FOLLOW KILLED_TOO_MANY_PRISONERS YOUR_ACTIONS_GOT_PRICE; ' +
  'DUBAI: DONT_LEAVE_FAILURE FAILED_TO_STAB_COPILOT FAILED_TO_THROW_PILOT MAKAROV_ESCAPED_FINALE MAKAROV_KILLED_YOU; HIJACK: FAIL_CRASH FAIL_TARMAC FELL_OUT_OF_PLANE MISSIONFAIL_ALENA MISSIONFAIL_PRESIDENT; INTRO: UGV_KILLTEAM_DEATH_QUOTE UGV_YURI_DEATH_QUOTE; ' +
  'LONDON: SUBWAY_CART_GOT_AWAY; NY_HARBOR: CARRIER_FAIL FAIL_SUB_DECK_ZODIAC SDV_FAIL_QUOTE SUB_FAIL ZODIAC_FAIL_QUOTE ZODIAC_FAIL_QUOTE_CHINOOK ZODIAC_FAIL_QUOTE_CHINOOK_ENTRY; NY_MANHATTAN: BLACKHAWK_KILLED BRAVO_KILLED FAIL_BACKTRACK; ' +
  'PARIS_AC130: DEADQUOTE_CHASE_1 DEADQUOTE_CHASE_2 MISSION_FAIL_BUILDING MISSION_FAIL_DELTA_KILLED MISSION_FAIL_FRIENDLY_KILLED MISSION_FAIL_HUMVEE_SUPPORT MISSION_FAIL_HVI_KILLED; PARIS: FAIL_CAPTURE_VOLK_ALIVE FAIL_GET_TO_VAN FAIL_SHOOT_VOLKS_CAR FAIL_VOLK_ESCAPED; ' +
  'PAYBACK: FAIL_ABANDONED FAIL_SECONDLZ KEEP_UP KRUGER_NEEDED_ALIVE NIKOLAI_KILLED RUN_TO_JEEP STAY_WITH_TEAM USE_THE_ROPE; PRAGUE_ESCAPE: COVER_BLOWN HELP_SOAP PROTECT_FAIL; PRAGUE: FRIENDLY_FIRE_WILL_NOT YOUR_ACTIONS_GOT_CPT YOUR_ACTIONS_GOT_RES; ' +
  'RESCUE_2: FRIENDLY_FIRE PRESIDENT_GOT_AWAY PRESIDENT_WAS_KILLED; SCRIPT_MISSIONFAIL: CIVILIAN_KILLED HOSTAGEEXECUTED HOSTAGEEXECUTED_USEMULTIDOOR KILLEDHOSTAGE KILLTEAM_AMERICAN KILLTEAM_BRITISH KILLTEAM_RUSSIAN');
const DEATHS = names('SCRIPT: GRENADE_DEATH EXPLODING_VEHICLE_DEATH EXPLODING_DESTRUCTIBLE_DEATH EXPLODING_BARREL_DEATH RADIATION_DEATH; NY_HARBOR: MINE_DEATH PROP_DEATH; NY_MANHATTAN: DEATH_BROAD_HIND; PARIS_AC130: OBIT_CUSTOM_TANK_DEATH; ' +
  'PARIS: DEADQUOTE_GET_IN_VAN; PAYBACK: FAIL_CHOPPER FAIL_GAS; PRAGUE: DONT_MOVE; WARLORD: STEALTH_DEATH PRONE_DEATH MORTAR_DEATH');
function failing(options) {
  const w = playedGame(options); w.tick(1); w.lines = []; w.engine.settext = (h, t) => { w.lines.push([h.owner && h.owner.n, t, h.f.get('sort')]); };
  w.flags = (...a) => { for (const n of a) { if (!w.level.f.get('flag').m.has(n)) w.start('common_scripts/utility', 'flag_init', w.level, [n]); w.start('common_scripts/utility', 'flag_set', w.level, [n]); } };
  w.reason = n => w.engine.setdvar(undefined, 'ui_deadquote', n); w.fails = n => { if (n !== undefined) w.reason(n); w.start('maps/_utility', 'missionfailedwrapper', w.level, []); };
  // what both read in the end: one text on each screen, over the black
  w.read = () => { w.settle(); w.tick(3); const [a, b] = [1, 2].map(n => w.lines.filter(l => l[0] === n)); return a.length > 1 || b.length > 1 ? 'twice' : a.length !== b.length || a[0]?.[1] !== b[0]?.[1] ? 'not the same on both' : a.length ? a[0][1] : ''; }; return w;
}
scene('A mission fails, and both read why', () => {
  const said = new Map(), bad = []; let i = 0;
  for (const n of FAILS) { const w = failing(); w.fails((i++ % 2 ? '@' : '') + n); const t = w.read(); if (!t || t === 'Mission failed.' || t.length > 62 || /[_@&]/.test(t) || w.errors.length) bad.push(n + ': ' + (w.errors[0] || t)); said.set(n, t); }
  check(`all ${FAILS.length} reasons have words, "@" in front or not`, FAILS.length === 67 && !bad.length, bad.slice(0, 4).join(' / ')); check('and nearly each its own', new Set(said.values()).size > 55, new Set(said.values()).size);
  { const w = failing(); w.fails('@PARIS_AC130_MISSION_FAIL_BUILDING'); check('such as this one', w.read() === 'Too many shells hit the houses.', w.lines.join(' / ')); check('over the black', w.p2.f.get('cw3_line').f.get('sort') === 1000 && w.p1.f.get('cw3_line').f.get('foreground') === 1); check('and the log has the name of the game', w.log.some(l => /over: the mission failed \(PARIS_AC130_MISSION_FAIL_BUILDING\)/.test(l))); clean(w); }
  for (const [n, what] of [['@QUOTE_ABOUT_WAR', 'one of the quotes about war'], ['', 'no name'], [undefined, 'nothing was ever written']]) { const w = failing(); w.fails(n); const t = w.read(); check(what + ': only that it failed', t === 'Mission failed.', t); }
  { const w = failing(); w.reason('@SCRIPT_GRENADE_DEATH'); w.fails(); const t = w.read(); check('a cause of death from before is no reason', t === 'Mission failed.', t); }
  { const w = failing(); w.notify(w.level, 'friendlyfire_mission_fail', []); w.fails(''); const t = w.read(); check('a dead friend, but no name', t === 'Friendly fire: one of you shot a friend.', t); }
  { const w = failing(); w.fails('INTRO_UGV_DEATH_QUOTE'); const t = w.read(); check('the robot was destroyed (who reads it from whom: play-intro.js)', t === 'The robot was destroyed.', t); }
});
scene('A mission fails for which the game has no words', () => {
  for (const [what, set, says] of [['too slow with the use key in the river', w => w.level.f.set('occumulator', new Obj('struct')), 'Player one has to press the use key faster.'], ['a fall in the hotel', w => w.flags('player_falling_kill_in_progress'), 'Player one fell.'],
    ['the helicopter beside the lift', w => { w.flags('player_in_elevator'); w.start('common_scripts/utility', 'flag_init', w.level, ['elevator_chopper_killed']); }, 'The helicopter beside the lift was not shot down in time.'], ['the same after it was shot down', w => w.flags('player_in_elevator', 'elevator_chopper_killed'), 'Mission failed.']])
    { const w = failing(); set(w); w.fails('@QUOTE_ABOUT_WAR'); const t = w.read(); check(what, t === says, t); clean(w); }
  // Stronghold begins with this landing, 5 seconds after the start. Its script has a check whether the parachute hits something, but nobody calls it.
  { T.zones.push('castle.ff'); const w = failing({ script: 'castle', template: 'castle', start: 'intro' }), price = new Obj('actor'); price.f.set('parachute_canopy', new Obj('script_model')); w.level.f.set('price', price); w.tick(3.75);
    w.start('maps/castle_parachute', 'stop_parachute_sim_for_landing', w.p1, []); const t = w.read(); check('Stronghold: the parachute lands, and nothing has failed', t === '' && !w.facts.includes('missionfailed') && !w.level.f.get('missionfailed'), t); clean(w); }
});
scene('Somebody is dead: who, and of what', () => {
  // the game writes the cause of player one's death in the same step, before or after our script hears of it
  const dies = (p, n, { before = false, options } = {}) => { const w = failing(options); if (before && n !== undefined) w.reason(n); w.engine.kill(w[p]); if (!before && n !== undefined) w.reason(n); return w; }, bad = [];
  for (const n of DEATHS) for (const before of [false, true]) { const w = dies('p1', n, { before }), t = w.read(); if (!/player one/i.test(t) || t === 'Player one is dead.' || t.length > 62 || w.errors.length) bad.push(n + ': ' + (w.errors[0] || t)); }
  check(`all ${DEATHS.length} causes have words`, DEATHS.length === 16 && !bad.length, bad.slice(0, 4).join(' / '));
  { const w = failing(), E = w.engine; Object.assign(E, { isweapondetonationtimed: () => 1, tablelookup: (_, f, a, b) => (b === 'size' ? '3' : 'QUOTE_ABOUT_WAR') }); w.p1.f.set('lastgrenadetime', 0); w.start('maps/_load', 'player_special_death_hint', w.level, []); w.tick(1);
    w.p1.dead = 1; w.p1.f.set('health', 0); w.notify(w.p1, 'death', [w.p2, 'MOD_GRENADE_SPLASH', 'fraggrenade']); const t = w.read(); check('with the game\'s own script: a grenade', t === 'A grenade killed player one.', t); }
  { const w = failing(), E = w.engine; Object.assign(E, { tablelookup: (_, f, a, b) => (b === 'size' ? '3' : 'QUOTE_ABOUT_WAR') }); w.start('maps/_load', 'player_special_death_hint', w.level, []); w.tick(1);
    w.p1.dead = 1; w.p1.f.set('health', 0); w.notify(w.p1, 'death', [w.p2, 'MOD_RIFLE_BULLET', 'ak47']); const t = w.read(); check('a bullet: a quote about war is written, and he is just dead', t === 'Player one is dead.' && w.dvars.get('ui_deadquote') === '@QUOTE_ABOUT_WAR', `${t} ${w.dvars.get('ui_deadquote')}`); }
  { const w = dies('p2', 'SCRIPT_GRENADE_DEATH', { before: true }), t = w.read(); check('player two: the game writes nothing about him, an old cause is not his', t === 'Player two is dead.', t); clean(w); }
  { const w = dies('p1', 'PAYBACK_RUN_TO_JEEP', { before: true }), t = w.read(); check('an old reason of the mission is no cause of death', t === 'Player one is dead.', t); }
  { const w = failing(); w.engine.kill(w.p1); w.fails('BERLIN_LAST_STAND_FAIL'); const t = w.read(); check('the mission kills him and says why: that is shown', t === 'The tank shot player one. Get up to the roof.', t); }
  { const w = failing(); w.engine.kill(w.p2); w.fails('@QUOTE_ABOUT_WAR'); const t = w.read(); check('it fails in the step of his death and does not say why: he is dead', t === 'Player two is dead.', t); }
  { const w = failing(); w.flags('player_falling_kill_in_progress'); w.engine.kill(w.p1); const t = w.read(); check('down the hotel', t === 'Player one fell.', t); }
  { const w = failing(); w.flags('flag_final_crash_must_kill_guards'); w.start('common_scripts/utility', 'flag_init', w.level, ['flag_final_crash_guards_dead']); w.engine.kill(w.p1); const t = w.read(); check('the guards in the car, at the end of Bag and Drag', t === 'Player one is dead. Shoot the guards in the car first.', t); }
  { const w = failing(); w.flags('flag_final_crash_must_kill_guards', 'flag_final_crash_guards_dead'); w.engine.kill(w.p1); const t = w.read(); check('not after they are dead', t === 'Player one is dead.', t); }
});

scene('Empty hands and test mode', () => {
  let w = playedGame(); w.p2.stubborn = 1; w.tick(2); w.p2.stubborn = 0; w.tick(3); check('a switch that was undone is repeated', /m4/.test(w.p2.held), w.p2.held);
  // a ladder: the game takes the gun out of his hands, and he comes off it with the gun his PC chose last
  { const guns = [...w.p2.weapons.keys()].filter(x => /m4|xm25|usp/.test(x)), second = guns.find(x => x !== guns[0]); w.tick(10); w.engine.switchtoweapon(w.p2, second); w.tick(1); w.p2.stubborn = 1; w.p2.held = 'none'; w.tick(5);
    check('up a ladder with his second gun: he comes off it with the same', !!second && w.p2.wish === second, `${second}, now ${w.p2.wish}`); w.p2.stubborn = 0; w.tick(2); check('and has it in his hands', w.p2.held === second, w.p2.held); clean(w); }
  // the control of a drone is no gun: raising it again would call the drone
  { const w = playedGame(); w.tick(12); const gun = w.p2.held; w.p2.weapons.set('remote_missile_detonator', 1); w.p2.held = 'remote_missile_detonator'; w.tick(1); w.p2.stubborn = 1; w.p2.held = 'none'; w.tick(3); check('empty hands after a drone: his gun, not the drone again', w.p2.wish === gun && gun !== 'none', w.p2.wish); clean(w); }
  w = playedGame({ god: 1 }); w.tick(2); check('cw3_god: nobody can be hurt', !w.hurt(w.p1) && !w.hurt(w.p2));
  w.dvars.set('cw3_god', '0'); w.tick(0.5); check('cw3_god 0 in the middle of a level: both can be hurt again', !w.p1.safe && !w.p2.safe && w.hurt(w.p2), `${w.p1.safe} ${w.p2.safe}`);
  w.p1.safe = 1; w.tick(1); check('once only: who is made safe by the mission later stays safe', w.p1.safe); clean(w);
  w = playedGame({ god: 1 }); w.tick(2); w.p2.f.set('cw3_own_way', 1); w.p2.f.set('cw3_turn', 1); w.dvars.set('cw3_god', '0'); w.tick(1); check('in his own turn he stays safe', !w.p1.safe && w.p2.safe); w.p2.f.delete('cw3_turn'); w.p2.f.delete('cw3_own_way'); w.tick(1); check('and can be hurt after it', !w.p2.safe); clean(w);
  w = playedGame({ god: 1 }); w.tick(2); const car = new Obj('model'); car.f.set('origin', w.org(w.p1)); w.engine.playerlinktodelta(w.p1, car); w.tick(1); w.dvars.set('cw3_god', '0'); w.tick(1); check('on a ride he stays safe', w.p1.link === car && w.p1.safe); w.engine.unlink(w.p1); w.tick(1); check('and can be hurt when it is over', !w.p1.link && !w.p1.safe && !w.p2.safe, `${w.p1.safe} ${w.p2.safe}`); clean(w);
});

scene('Where it must stay out', () => {
  const w = playedGame(); const u = new World(source); u.engine = w.engine; w.dvars.set('specialops', '1');
  u.level.f.set('player2', w.p2); u.level.f.set('script', 'so_nyse_ny_manhattan'); u.start('maps/_cw3', 'main', u.level);
  check('normal Spec Ops missions', !u.level.f.has('cw3') && !u.level.f.has('laststand_type'));
  w.dvars.set('specialops', '0'); w.dvars.set('coop', '0'); u.start('maps/_cw3', 'main', u.level); check('single player', !u.level.f.has('cw3'));
});
T.done();
