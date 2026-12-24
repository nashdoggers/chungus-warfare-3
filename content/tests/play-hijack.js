'use strict';
// Turbulence (hijack) with one player ahead of the other: the two rooms whose door closes, the first enemies, the airfield. The mission's own
// functions for the enemies' shield run here (maps/hijack_airplane), the places are those of the map. Everything is flat and without walls.
const T = require('../standin.js'), { Obj, V, list, d, text, check, scene, clean, done } = T;
T.zones.push('hijack.ff');

const FLAGS = ['in_guard_position', 'player_is_in_crash_room', 'cansee_zerog_room', 'stop_me', 'entered_post_tarmac_area', 'start_engine_explosion', 'tail_explosion', 'zero_g_trig', 'stop_managing_crash_player',
  'player_on_feet_post_crash', 'player_entered_end_area', 'start_plane_crash_aisle_1', 'start_plane_crash_aisle_2', 'crash_throw_player', 'spawn_makarov_heli', 'guys_ready_for_door', 'heli_landed', 'commander_react_to_combat', 'player_exit_plane_1', 'player_exit_plane_3', 'player_exit_plane_4'];
function level(start, more) {
  const w = T.playedGame({ script: 'hijack', template: null, start, mission: w => {
    const E = w.engine; w.shocks = [];
    Object.assign(E, { playersetgroundreferenceent: () => undefined, setmovespeedscale: (s, v) => { s.speed = v; }, allowsprint: () => undefined, setoffhandprimaryclass: () => undefined, shellshock(s, how) { w.shocks.push([w.time, s.n, how]); }, istouching: (s, z) => +!!(z && z.box && z.box(...w.org(s).v)) });
    const ents = E.getentarray; E.getentarray = (s, v, k) => (v === 'script_model' ? list(w.spawned.filter(o => !o.gone && o.kind === v)) : ents(s, v, k));
    E.gettagangles = s => s.f.get('angles') || V(0, 0, 0); const delta = E.playerlinktodelta; E.playerlinktodelta = (s, ...more) => { s.looks = 1; return delta(s, ...more); };
    E.bullettrace = (_, a, b) => { let to = a; const r = new T.Arr(); for (let i = 1; i <= 60; i++) { const p = V(...a.v.map((v, k) => v + (b.v[k] - v) * i / 60)); if (w.wall && w.wall(p)) break; to = p; } r.m.set('position', to); return r; };
    for (const n of FLAGS) w.start('common_scripts/utility', 'flag_init', w.level, [n]);
    if (more) more(w);
    w.thread(w.fn('maps/_cw3_hijack', 'main'), w.level, []);
  } });
  w.raise = n => w.start('common_scripts/utility', 'flag_set', w.level, [n]); w.says = t => w.log.filter(l => l.includes(t)).length;
  w.face = (p, yaw) => { p.angles = V(0, yaw, 0); }; w.x = p => w.org(p).v[0]; w.apart = () => d(w.org(w.p1), w.org(w.p2));
  w.tick(1.2); w.move2();
  w.put = (a, b) => { for (let i = 0; i < 2; i++) { w.p1.f.set('origin', V(...a)); w.tick(0.1); w.p2.f.set('origin', V(...b)); w.tick(0.1); } }; // first together, then apart: a jump of player one fetches player two
  return w;
}

// ---- the doors ------------------------------------------------------------------------------------------
// A player is 30 wide. The wall of the conference room ends at x -28825, the thing that shuts the last room begins at x -28960.
const ROOMS = [
  { name: 'The conference room', flag: 'in_guard_position', inside: [-28782, 12733, 0], outside: [-28960, 12733, 0], along: -90, into: 0, clear: x => x - 15 >= -28825 },
  { name: 'The last room', flag: 'player_is_in_crash_room', inside: [-28991, 12785, 0], outside: [-28800, 12785, 0], along: 90, into: 180, clear: x => x + 15 <= -28960 },
];
for (const R of ROOMS) for (const first of [1, 2]) for (const [how, yaw] of [['looks along the wall', R.along], ['looks into the room', R.into]])
  scene(`${R.name}: player ${first === 1 ? 'one' : 'two'} is first and ${how}`, () => {
    const w = level('lower_level_combat'), ahead = first === 1 ? w.p1 : w.p2, behind = first === 1 ? w.p2 : w.p1;
    for (const n of ['debate_trigger', 'debate_trigger_b']) { const z = new Obj('trigger'); z.box = x => n === 'debate_trigger' && x + 15 > -28768; w.L = w.level.f; w.L.set(n, z); }
    w.put(first === 1 ? R.inside : R.outside, first === 1 ? R.outside : R.inside); w.face(ahead, yaw);
    check('(the other one is outside)', !R.clear(w.x(behind)) && w.apart() > 150, text(w.org(behind))); w.raise(R.flag); w.tick(0.2);
    check('he stands inside, clear of the door', R.clear(w.x(behind)) && w.apart() < 60, text(w.org(behind))); check('the first one was not moved', d(w.org(ahead), V(...R.inside)) < 1, text(w.org(ahead)));
    check('it is said once', w.says('units behind a closing door') === 1); clean(w);
  });

// The zone of the conference room begins in the doorway (player_debate_trigger_b, x -28818 to -28772): who comes in along its south half raises the flag before he is through.
for (const first of [1, 2]) for (const [x, y] of [[-28832, 12700], [-28822, 12690]])
  scene(`The conference room: player ${first === 1 ? 'one' : 'two'} raises the flag in the doorway, at ${x} ${y}`, () => {
    const w = level('debate'), ahead = first === 1 ? w.p1 : w.p2, behind = first === 1 ? w.p2 : w.p1, box = (a, b, c, e) => (X, Y) => X + 15 > a && X - 15 < c && Y + 15 > b && Y - 15 < e;
    for (const [n, ...b] of [['debate_trigger', -28768, 12584, -28356, 12982], ['debate_trigger_b', -28818, 12582, -28772, 12702]]) { const z = new Obj('trigger'); z.box = box(...b); w.level.f.set(n, z); }
    const at = [x, y, 0], out = [-28960, 12733, 0]; w.put(first === 1 ? at : out, first === 1 ? out : at); w.face(ahead, 0); w.raise('in_guard_position'); w.tick(0.2);
    check('the other one stands inside, clear of the door', w.x(behind) - 15 >= -28825 && w.apart() < 30, text(w.org(behind))); check('the first one was not moved', d(w.org(ahead), V(...at)) < 1, text(w.org(ahead))); clean(w);
  });

// ---- the first enemies ----------------------------------------------------------------------------------
function enemies() {
  const w = level('debate'); w.guys = [0, 1].map(i => { const o = new Obj('actor'); o.f.set('origin', V(-27400 + i * 90, 12800, 0)); o.f.set('health', 100); o.f.set('magic_bullet_shield', 1); return o; });
  w.engine.setcandamage = () => undefined; w.raise('cansee_zerog_room'); w.level.f.set('pre_zerog_guys', list(w.guys));
  for (const o of w.guys) w.start('maps/hijack_airplane', 'stop_pre_zerog_behavior', o, []); w.tick(0.3);
  w.hit = (o, who) => { w.notify(o, 'damage', [30, who]); w.settle(); }; w.shielded = () => w.guys.filter(o => o.f.get('magic_bullet_shield')).length; return w;
}
scene('The first enemies: only player two shoots', () => {
  const w = enemies(); check('(both have a shield)', w.shielded() === 2 && !w.flag('stop_me')); w.hit(w.guys[1], w.p2); w.tick(0.7);
  check('his bullets count, both can be hurt', w.flag('stop_me') === 1 && w.shielded() === 0, `${w.flag('stop_me')} ${w.shielded()}`); clean(w);
});
scene('The first enemies: a guard hits them', () => {
  const w = enemies(); w.hit(w.guys[0], new Obj('actor')); w.hit(w.guys[1], new Obj('actor')); w.tick(0.7); check('as the mission has it: the shields stay', !w.flag('stop_me') && w.shielded() === 2);
  w.hit(w.guys[0], w.p1); w.tick(0.7); check('player one takes them off, as when playing alone', w.flag('stop_me') === 1 && w.shielded() === 0); clean(w);
});

// ---- zero gravity ---------------------------------------------------------------------------------------
for (const start of ['lower_level_combat', 'crash']) scene('Started at ' + start + ', somebody walks back up the stairs', () => { // OBSERVED in run 2026-12-24-09-41-42: player two stood still for 156 seconds
  const w = level(start); w.tick(1); w.raise('zero_g_trig'); w.tick(5); check('player two can walk and shoot', !w.p2.frozen && w.p2.armed === 1 && !w.p2.safe, `frozen ${w.p2.frozen} armed ${w.p2.armed} safe ${w.p2.safe}`); clean(w);
});
scene('Started before it: player two flies with player one', () => {
  const w = level('debate'), E = w.engine; w.tick(1); w.raise('zero_g_trig'); w.tick(0.5); check('he is held until it begins', !!w.p2.frozen); const path = E.spawn(null, 'script_model', V(0, 0, 0)); w.level.f.set('zerog_player_rig', path); w.tick(0.3); check('then he flies with the path, not at its very place', !!w.p2.link && w.p2.link !== path && d(w.org(w.p2), w.org(path)) > 40 && d(w.org(w.p2), w.org(path)) < 50, text(w.org(w.p2))); clean(w);
});
// In the game's own files the path goes through the cabin, up to 7 units in a step, among seats. Here a wall comes near on one side, then on both.
function flight(wall) {
  const w = level('debate'), E = w.engine; w.wall = o => wall(o.v[0]); w.raise('zero_g_trig'); w.tick(0.5);
  E.waittillmatch ??= () => undefined; const path = E.spawn(null, 'script_model', V(0, 0, 0)); w.path = path; E.playerlinktoblend(w.p1, path); w.level.f.set('zerog_player_rig', path); w.tick(0.3);
  w.fly = (x, seconds, see = () => 0) => { const from = w.org(path).v[0]; for (let i = 1, n = Math.round(seconds * 20); i <= n; i++) { path.f.set('origin', V(from + (x - from) * i / n, 0, 0)); E.playerlinktoblend(w.p1, path); w.tick(0.05); if (w.p2.link) w.p2.f.set('origin', w.org(w.p2.link)); see(w.x(w.p2) - w.x(w.p1)); } };
  return w;
}
scene('Zero gravity: apart, and no bullet hits the other one', () => {
  const w = flight(() => 0); let least = 1e9; w.fly(200, 8, gap => { least = Math.min(least, Math.abs(gap)); });
  check('never nearer than a player is wide', least > 40, String(least)); check('bullets fly through both', w.p1.contents === 0 && w.p2.contents === 0, `${w.p1.contents} ${w.p2.contents}`);
  w.notify(w.path, 'single anim', ['people_fly_up']); w.tick(2.6); check('he looks around and shoots', !!w.p2.looks && !w.p2.frozen && !!w.p2.link && w.p2.link !== w.path, `${w.p2.looks} ${w.p2.frozen}`); const seat = w.p2.link;
  w.notify(w.path, 'single anim', ['player_hit_floor']); w.tick(0.5); check('on the floor he is held', !!w.p2.frozen); w.notify(w.path, 'single anim', ['end']); w.engine.unlink(w.p1); w.engine.delete(w.path); w.tick(1);
  check('then both walk, solid as before', !w.p2.link && !w.p2.frozen && w.p1.contents !== 0 && w.p2.contents !== 0, `${w.p1.contents} ${w.p2.contents} ${w.p2.frozen}`); check('and what he was tied to is gone', !!seat.gone); clean(w);
});
scene('Zero gravity: a seat behind him, then a corner', () => {
  const w = flight(x => x < -20 || x > 230); let jump = 0, was = null, inWall = 0; const see = gap => { if (was !== null) jump = Math.max(jump, Math.abs(gap - was)); was = gap; const x = w.x(w.p2); if (x < -20 || x > 230) inWall++; };
  w.fly(0, 0.2, see); check('there is no room behind: he is in front', w.x(w.p2) - w.x(w.p1) > 40, String(w.x(w.p2) - w.x(w.p1)));
  w.fly(220, 8, see); w.fly(220, 3, see); check('no room in front any more: he is behind', w.x(w.p2) - w.x(w.p1) < -40, String(w.x(w.p2) - w.x(w.p1)));
  check('he never jumps', jump <= 3.01, String(jump)); check('and is never in a wall', inWall === 0, String(inWall)); clean(w);
});
scene('Zero gravity: no room on either side', () => {
  const w = flight(x => Math.abs(x) > 12); w.fly(0, 1); check('he flies at the same place, and still no bullet hits', Math.abs(w.x(w.p2) - w.x(w.p1)) < 1 && w.p1.contents === 0 && w.p2.contents === 0, String(w.x(w.p2))); clean(w);
});

// ---- the airfield ---------------------------------------------------------------------------------------
const WRECK = [9207, 3816, 0], FIGHT = [8400, 5950, 0], END = [11600, 7000, 0];
scene('The airfield: player two is far ahead', () => {
  const w = level('post_tarmac'); w.put(WRECK, [9255, 3816, 0]); w.raise('entered_post_tarmac_area'); w.tick(0.2); w.p2.f.set('origin', V(...END)); w.tick(20);
  check('he stays there', d(w.org(w.p2), V(...END)) < 1 && w.apart() > 3000, text(w.org(w.p2)));
  for (let i = 1; i <= 60; i++) { w.p1.f.set('origin', V(...WRECK.map((v, k) => v + (FIGHT[k] - v) * i / 60))); w.tick(0.1); } // player one follows, 2280 units
  for (let i = 1; i <= 60; i++) { w.p1.f.set('origin', V(...FIGHT.map((v, k) => v + (END[k] - v) * i / 80))); w.tick(0.1); }
  check('player one comes after him: still nobody is moved', d(w.org(w.p2), V(...END)) < 1 && w.apart() < 1200, text(w.org(w.p2)));
  check('and he is an ordinary player again', w.p2.f.get('cw3_own_way') === undefined && w.p2.f.get('cw3_turn') === undefined);
  const arms = w.engine.spawn(null, 'script_model', V(10617, 5084, 0)); arms.f.set('animname', 'player_rig'); w.engine.playerlinktoblend(w.p1, arms); w.tick(1.5); check('a scene both are in takes him along', !!w.p2.link && w.p2.frozen, `${!!w.p2.link} ${w.p2.frozen}`); clean(w);
});
scene('The airfield: he is far ahead when a scene for both begins', () => {
  const w = level('post_tarmac'); w.put(WRECK, [9255, 3816, 0]); w.raise('entered_post_tarmac_area'); w.tick(0.2); w.p2.f.set('origin', V(...END)); w.tick(2);
  w.engine.playerlinktoblend(w.p1, w.engine.spawn(null, 'script_model', V(...WRECK))); w.tick(1.5); check('he is in it', !!w.p2.link && w.apart() < 60, text(w.org(w.p2))); clean(w);
});
for (const who of [1, 2]) scene(`The airfield: player two is far ahead, player ${who === 1 ? 'one' : 'two'} holds use and melee`, () => {
  const w = level('post_tarmac'), jumps = who === 1 ? w.p1 : w.p2, stays = who === 1 ? w.p2 : w.p1; w.engine.meleebuttonpressed = p => p.melee || 0; w.put(WRECK, [9255, 3816, 0]); w.raise('entered_post_tarmac_area'); w.tick(0.2); w.p2.f.set('origin', V(...END)); w.tick(12);
  const at = w.org(stays); check('(he is far ahead)', w.apart() > 3000); jumps.use = jumps.melee = 1; w.tick(3.5); jumps.use = jumps.melee = 0; w.tick(3); check('he jumped to the other one, who was not moved', w.apart() < 130 && d(w.org(stays), at) < 1, text(w.org(w.p1)) + text(w.org(w.p2))); clean(w);
});
scene('The airfield: player two is far behind', () => {
  const w = level('post_tarmac'); w.put(WRECK, [9255, 3816, 0]); w.raise('entered_post_tarmac_area'); w.tick(0.2);
  for (let i = 1; i <= 80; i++) { w.p1.f.set('origin', V(...WRECK.map((v, k) => v + (END[k] - v) * i / 80))); w.tick(0.05); }
  w.tick(5); check('not at once', w.apart() > 3000); w.tick(5); check('he is fetched as everywhere', w.apart() < 130, w.apart()); clean(w);
});
scene('The engine blows up, later the flag of the tail comes', () => {
  const w = level('tarmac'); w.raise('stop_managing_crash_player'); w.tick(0.2); w.shocks.length = 0; w.raise('start_engine_explosion'); const from = w.time; w.tick(2); const his = w.shocks.filter(s => s[1] === 2);
  check('player two is stunned once, when it blows up', his.length === 1 && his[0][2] === 'hijack_engine_explosion' && Math.abs(his[0][0] - from - 1100) <= 100, JSON.stringify(his));
  w.raise('tail_explosion'); w.tick(3); check('the tail stuns nobody: the mission never starts that explosion', w.shocks.length === 1, JSON.stringify(w.shocks)); clean(w);
});
scene('Started in the fight, somebody walks back to the engine', () => {
  const w = level('post_tarmac'); w.shocks.length = 0; w.raise('start_engine_explosion'); w.tick(3); check('nothing blows up there, nobody is stunned', !w.shocks.length, JSON.stringify(w.shocks)); clean(w);
});
// ---- player one's own scenes: player two walks about in them ----------------------------------------------
const seen = (thing, p) => T.sees(p, thing), at = (w, p, x, y, z = 0) => p.f.set('origin', V(x, y, z)), how = p => `tied ${!!p.link} frozen ${p.frozen} armed ${p.armed} safe ${p.safe} at ${text(p.f.get('origin'))}`;
const says = w => { const l = w.p2.f.get('cw3_line'); return l && !l.gone ? w.p2.f.get('cw3_says') : ''; }, black = w => { const h = w.huds.filter(h => h.owner === w.p2 && h.shader === 'black' && !h.gone).at(-1); return h ? h.f.get('alpha') : 0; };
function screens(w) { w.huds = []; const E = w.engine, hud = E.newclienthudelem; E.newclienthudelem = (s, o) => { const h = hud(s, o); w.huds.push(h); return h; }; E.setshader = (h, n) => { h.shader = n; }; }
// Zones of the level file as boxes [from x, y, to x, y]. They run in the game's own functions (maps/_load) and count for either player.
const ZONES = { player_exit_plane_1: [9266, 3710, 9376, 4097], start_commander_ramp_anim: [9187, 3878, 9300, 3968], player_exit_plane_2: [9822, 3611, 10070, 4018], player_exit_plane_3: [9970, 3540, 10247, 3851], player_exit_plane_4: [9900, 3364, 10349, 3590],
  distant_explosion: [9162, 2487, 9424, 3603], move_commander_to_flare_node: [9274, 2429, 9591, 3624], start_exp_anims: [6258, 3817, 8933, 4954] };
const inside = (o, [x0, y0, x1, y1]) => { const [x, y] = o.v; return x > x0 - 15 && x < x1 + 15 && y > y0 - 15 && y < y1 + 15; };
// The mission's own functions wake player one up (player_wake_up) and keep some zones off (setup_tarmac_triggers). His way in the animation is that of the level file.
const PLANE = [-29100, 12770, 0], LIES = [9200, 3805, 42], STANDS = [9200, 3829, 82], SPOT = [9240, 3950, 130], from = (a, b) => a.map((v, i) => v - b[i]), MARK = [9248, 3983, 152];
function wreck() {
  const w = level('crash', w => {
    T.stage(w); screens(w); const E = w.engine, L = w.level.f, target = new Obj('script_origin'); target.f.set('origin', V(9402, 3908, 172)); target.f.set('classname', 'script_origin'); w.zones = {};
    for (const n in ZONES) { const z = new Obj('trigger'), kind = n === 'start_commander_ramp_anim' ? 'trigger_multiple_flag_lookat' : 'trigger_multiple_flag_set'; for (const [k, v] of [['script_flag', n], ['classname', kind], ['origin', V(0, 0, 100)]]) z.f.set(k, v); if (n === 'start_exp_anims') z.f.set('script_noteworthy', 'disable_during_crash'); if (kind.endsWith('at')) z.f.set('target', 'sees_it'); z.on = () => z.f.get('origin').v[2] > -5000; w.zones[n] = z; }
    const all = Object.values(w.zones), entity = E.getentarray, one = E.getent, back = new Obj('trigger'); back.f.set('origin', V(0, 0, 100)); L.set('struct_class_names', new T.Arr()); L.get('struct_class_names').m.set('targetname', new T.Arr());
    E.getentarray = (s, v, k) => (k === 'classname' && /^trigger/.test(v) ? list(all.filter(z => z.f.get('classname') === v)) : k === 'script_noteworthy' ? list(all.filter(z => z.f.get(k) === v)) : v === 'sees_it' ? list([target]) : entity(s, v, k)); E.getent = (s, v, k) => (v === 'tarmac_backtrack_trigger' ? back : one(s, v, k));
    E.istouching = (s, z) => +!!(z && z.on && z.on() && inside(w.org(s), ZONES[z.f.get('script_flag')])); E.vectornormalize = (_, a) => { const l = Math.hypot(...a.v) || 1; return V(...a.v.map(v => v / l)); }; E.vectordot = (_, a, b) => a.v.reduce((n, v, i) => n + v * b.v[i], 0);
    const move = w.move; w.move = () => { move(); for (const n in ZONES) for (const p of [w.p1, w.p2]) if (E.istouching(p, w.zones[n])) w.notify(w.zones[n], 'trigger', [p]); };
    for (const n in ZONES) w.start('maps/_load', n === 'start_commander_ramp_anim' ? 'trigger_lookat' : 'flag_set_trigger', w.level, [w.zones[n]]); w.start('common_scripts/utility', 'flag_init', w.level, ['entered_post_tarmac_area']); w.thread(w.fn('maps/hijack', 'setup_tarmac_triggers'), w.level, []);
    w.act('player_rig', 'help_player_up', { seconds: 18, from: from(LIES, MARK), to: from(STANDS, MARK) }, 'viewhands_player_fso'); const dof = new T.Arr(); for (const k of ['nearStart', 'nearEnd', 'nearBlur', 'farStart', 'farEnd', 'farBlur']) dof.m.set(k, 1); L.set('dofdefault', dof); w.anim.f.set('notetracks', new T.Arr());
  });
  const E = w.engine, L = w.level.f, g = E.spawn(null, 'script_model', V(...PLANE)); w.floor = p => (p.v[0] < 0 ? 0 : p.v[1] > 3932 ? 123 : 80); w.put(PLANE, PLANE);
  w.raise('start_plane_crash_aisle_1'); L.set('groundent', g); E.playerlinktodelta(w.p1, g, 'tag_origin'); w.tick(1); w.raise('crash_throw_player'); E.disableweapons(w.p1); w.tick(1); w.raise('stop_managing_crash_player'); const dark = E.newclienthudelem(null, w.p1); dark.f.set('alpha', 1); L.set('black_overlay', dark); w.tick(10); w.dark = dark;
  w.wakes = () => { dark.f.set('alpha', 0); const mark = new Obj('struct'); mark.f.set('origin', V(...MARK)); mark.f.set('angles', V(0, 0, 0)); w.thread(w.fn('maps/hijack_crash', 'player_wake_up'), w.level, [mark]); w.settle(); w.rig = w.models.at(-1); };
  return w;
}
const by = (w, spot) => { const a = w.org(w.p2).v; return Math.hypot(a[0] - spot[0], a[1] - spot[1]); };
scene('He wakes up in the wreck: player two is there in the dark and walks about', () => {
  const w = wreck(), { p1, p2 } = w; check('(ten black seconds: he waits in the plane, held)', !!p2.link && !!p2.frozen && w.x(p2) < 0 && black(w) === 1, how(p2)); w.wakes(); w.tick(0.15);
  check('(player one lies in the wreck)', d(w.org(p1), V(...LIES)) < 3, text(w.org(p1))); check('at once he is there too, not at the same place', by(w, SPOT) < 1 && w.apart() > 100, how(p2)); check('he can walk, without a gun, and can not be hurt', !p2.link && !p2.frozen && !p2.armed && p2.safe && !p2.f.get('cw3_ride'), how(p2)); check('he looks at player one', Math.abs(p2.angles.v[1] + 105) < 1);
  w.tick(0.5); check('player one sees him', p2.visible !== 0 && p1.visible !== 0, `${p1.visible} ${p2.visible}`); check('he does not see the loose hands, player one does', !seen(w.rig, p2) && seen(w.rig, p1), w.rig.mask); check('his screen clears too', black(w) === 0); check('he is told', says(w).startsWith('You can walk around'), says(w)); check('faster than after it', p2.speed === 0.4, p2.speed);
  w.engine.show(w.rig); w.tick(0.2); check('nor after the mission has shown them again', !seen(w.rig, p2)); w.tick(4.5); check('the line goes away', says(w) === '', says(w));
  at(w, p2, 9229, 3861, 97); w.tick(3); check('he stays where he walks', by(w, [9229, 3861]) < 1 && !p2.link, how(p2)); w.tick(12); check('(player one is on his feet)', !p1.link && w.flag('player_on_feet_post_crash') === 1 && d(w.org(p1), V(...STANDS)) < 3, text(w.org(p1)));
  check('nobody moves him then', by(w, [9229, 3861]) < 1, how(p2)); check('he walks on as player one, slow, without a gun, can be hurt', !p2.link && !p2.frozen && !p2.armed && !p2.safe && p2.speed === 0.2, how(p2) + ' ' + p2.speed); check('and _cw3 looks after him again', p2.f.get('is_controlling_uav') === undefined && p2.f.get('cw3_turn') === undefined);
  at(w, p1, ...END); w.tick(9); check('he is fetched when he is lost, as everywhere', w.apart() < 130, w.apart()); clean(w);
});
scene('In the wreck: the zones of the way out wait for player one', () => {
  const w = wreck(), { p2 } = w; w.wakes(); w.tick(1); p2.angles = V(0, 0, 0);
  for (const n in ZONES) { const [x0, y0, x1, y1] = ZONES[n]; at(w, p2, (x0 + x1) / 2, (y0 + y1) / 2, 120); w.tick(0.05); check(`${n}: nothing while player one lies there`, !w.flag(n)); }
  at(w, p2, 9229, 3861, 97); w.tick(17); check('(player one is up)', !w.p1.link); check('all are on again', Object.values(w.zones).every(z => z.on()), Object.keys(ZONES).filter(n => !w.zones[n].on()).join());
  for (const n in ZONES) { const [x0, y0, x1, y1] = ZONES[n]; at(w, p2, (x0 + x1) / 2 - 20, (y0 + y1) / 2, 120); w.tick(0.1); check(`${n}: then either player counts`, w.flag(n) === 1); } clean(w);
});
scene('In the wreck: he goes too far', () => {
  const w = wreck(), { p2 } = w; w.wakes(); w.tick(1); at(w, p2, 9470, 3900, 130); w.tick(2.8); check('not at once', by(w, [9470, 3900]) < 1); w.tick(0.5); check('after three seconds he is back', by(w, SPOT) < 40, how(p2)); at(w, p2, 9600, 3880, 90); w.tick(0.2); check('much too far: at once', by(w, SPOT) < 40, how(p2)); clean(w);
});

// Player one's way in the last scene: the same places were seen in a run (2026-12-24-09-41-42).
const DOOR = [10699, 5060, 12], SHOT = [10617, 5084, -43];
// The mission's own function waits for the door (setup_heli_door). who opens it.
function door({ one = [10700, 5100, 8], two = [10560, 5000, 8], who = 'p2', before } = {}) {
  const w = level('end_scene', screens), E = w.engine, L = w.level.f; w.floor = p => (p.v[0] > 9e3 ? 8 : 0); w.put(one, one); w.raise('player_entered_end_area'); w.tick(10.5); at(w, w.p2, ...two); w.tick(0.2);
  L.set('makarov_heli', E.spawn(null, 'script_model', V(10824, 4958, 182))); const wing = E.spawn(null, 'script_model', V(10824, 4958, 182)); wing.f.set('model', 'x'); L.set('makarov_heli_door', wing); L.set('commander', new Obj('actor')); w.thread(w.fn('maps/hijack_script_2c', 'setup_heli_door'), w.level, []);
  for (const n of ['spawn_makarov_heli', 'guys_ready_for_door', 'heli_landed']) w.raise(n); const handle = w.spawned.at(-1); check('(armed until then)', !!w.p2.armed && !w.p2.safe); if (before) before(w); w.threads.forEach(t => { if (t.frames.some(f => f.fn.name === 'player_door_nag')) w.threads.delete(t); });
  const rig = w.rig = E.spawn(null, 'script_model', V(...DOOR)); rig.f.set('animname', 'player_rig'); E.hide(rig); E.disableweapons(w.p1); w.notify(handle, 'trigger', [w[who]]); w.settle();
  const old = w.org(w.p1).v, way = E.spawn(null, 'script_model', w.org(w.p1)); E.playerlinktoblend(w.p1, way); for (let i = 1; i <= 6; i++) { w.tick(0.05); way.f.set('origin', V(...old.map((v, k) => v + (DOOR[k] - v) * i / 6))); } // he glides there in 0.3 seconds, wherever he was
  w.tick(0.05); E.playerlinktoblend(w.p1, rig); w.tick(0.2); E.show(rig); return w;
}
const lies = w => { for (let i = 1; i <= 100; i++) { w.rig.f.set('origin', V(...DOOR.map((v, k) => v + (SHOT[k] - v) * i / 100))); w.tick(0.05); } };
scene('The door of the helicopter: player two walks about, player one sees him', () => {
  const w = door(), { p1, p2, rig } = w; w.tick(0.3); check('he is not tied to anything and can walk', !p2.link && !p2.frozen && !p2.f.get('cw3_ride'), how(p2)); check('nobody moved him', by(w, [10560, 5000]) < 1, how(p2)); check('no gun, and he can not be hurt', !p2.armed && p2.safe, how(p2));
  check('player one sees him', p2.visible !== 0 && p1.visible !== 0, `${p1.visible} ${p2.visible}`); check('he does not see the loose hands, player one does', !seen(rig, p2) && seen(rig, p1), rig.mask); check('he is told', says(w).startsWith('You can walk around'), says(w)); lies(w); check('the line goes away', says(w) === '', says(w));
  at(w, p2, 10200, 5500, 8); w.tick(10); check('he stays where he goes', by(w, [10200, 5500]) < 1 && !p2.link, how(p2)); w.engine.enableweapons(p2); w.engine.disableinvulnerability(p2); w.tick(0.15); check('somebody gives him his gun back: not in here', !p2.armed && p2.safe, how(p2));
  const dark = w.engine.newclienthudelem(null, p1); dark.f.set('alpha', 1); w.level.f.set('black_overlay', dark); w.tick(0.2); check('the black at the end is his too', black(w) === 1, black(w)); w.engine.unlink(p1); w.tick(4); check('and he has no gun until the next mission', !p2.armed && p2.safe && !p2.link, how(p2)); clean(w);
});
scene('The door of the helicopter: how far he may go', () => {
  const w = door(), { p2 } = w; lies(w); at(w, p2, 9870, 5084, 8); w.tick(2.8); check('747 units away: not at once', by(w, [9870, 5084]) < 1, how(p2)); w.tick(0.5); check('after three seconds he is back', by(w, [10560, 5000]) < 1, how(p2));
  // The next zones that would fail the mission or bring new enemies, from the level file. He runs there, 285 units a second.
  for (const [name, to, zone] of [['fails the mission', [12000, 3300], [11620, 3196, 12743, 3442]], ['brings enemies', [10580, 7000], [10448, 6512, 10720, 8528]]]) {
    let there = 0, far = 0; for (let i = 0; i < 400; i++) { const a = w.org(p2).v, l = Math.hypot(to[0] - a[0], to[1] - a[1]); if (l > 15) at(w, p2, a[0] + (to[0] - a[0]) / l * 14.25, a[1] + (to[1] - a[1]) / l * 14.25, 8); if (inside(w.org(p2), zone)) there++; far = Math.max(far, w.apart()); w.tick(0.05); }
    check(`the zone that ${name}: he never gets there, run as he may`, !there && far > 900, `${there} ${Math.round(far)}`);
  } clean(w);
});
scene('The door of the helicopter: player two opens it, player one is far away', () => {
  const w = door({ one: [11600, 6900, 8], two: [10700, 5120, 8] }); w.tick(0.5); check('(player one is pulled to the door)', d(w.org(w.p1), V(...DOOR)) < 1); check('player two stays there', by(w, [10700, 5120]) < 1 && !w.p2.link, how(w.p2)); clean(w);
});
scene('The door of the helicopter: player two is far away', () => {
  const w = door({ two: [11600, 6900, 8], who: 'p1' }); w.tick(0.5); check('he is brought to it', w.apart() < 130 && !w.p2.link && !w.p2.frozen && w.org(w.p2).v[2] === 8, how(w.p2)); at(w, w.p2, 10300, 5000, 8); w.tick(3); check('and walks about', by(w, [10300, 5000]) < 1, how(w.p2)); clean(w);
});
scene('The door of the helicopter: both are far away from it', () => {
  const w = door({ one: [11600, 6900, 8], two: [11650, 6900, 8] }); w.tick(0.5); check('he is brought to the door, not to the place where player one was', w.apart() < 130 && by(w, DOOR) < 130, how(w.p2)); clean(w);
});
scene('The door of the helicopter: player two lies on the ground', () => {
  const w = door({ who: 'p1', before: w => { w.hurt(w.p2); w.tick(1); check('(he is down)', w.down(w.p2)); } }); w.tick(1.5); check('he gets up and walks about', !w.down(w.p2) && !w.p2.link && !w.p2.frozen && !w.p2.armed && w.p2.safe, how(w.p2)); clean(w);
});
done();
