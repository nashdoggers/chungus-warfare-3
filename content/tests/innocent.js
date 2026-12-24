'use strict';
// Davis Family Vacation (innocent): first the way out of the wrecked train and through Westminster, then a home video that two
// walk through. The mission's own functions run here too, where they decide something for player two.
const T = require('../standin.js'), { Obj, V, list, d, check, scene, clean, beside } = T;
T.zones.push('patch_innocent.ff', 'innocent.ff');

const FLAGS = ['splashscreen_off', 'after_first_anim_stop', 'truck_explodes', 'do_innocent', 'train_crashed'];
const GUNS = ['mp5_silencer_eotech', 'usp_silencer', 'fraggrenade'];

function level(start) {
  const w = T.playedGame({
    script: 'innocent', template: null, start,
    prepare: x => {
      const E = x.engine; x.models = []; x.gspeed = []; x.bodies = [];
      Object.assign(E, {
        setcanradiusdamage(s, v) { s.blast = v; }, allowcrouch(s, v) { s.crouch = v; }, allowsprint(s, v) { s.sprint = v; }, allowprone(s, v) { s.prone = v; }, allowjump(s, v) { s.jump = v; }, setcontents(s, v) { const was = s.solid ?? 1; s.solid = v; return was; }, setstance(s, v) { s.stance = v; },
        playersetgroundreferenceent(s, o) { s.ground = o; }, lerpfov(s, v) { s.fov = v; }, adsbuttonpressed: s => s.aims || 0, setmovespeedscale(s, v) { s.speed = v; }, visionsetnakedforplayer(s, n) { (s.colours = s.colours || []).push(n); },
        vectornormalize: (_, a) => { const n = Math.hypot(...a.v) || 1; return V(...a.v.map(c => c / n)); }, vectordot: (_, a, b) => a.v.reduce((r, c, i) => r + c * b.v[i], 0), length: (_, a) => Math.hypot(...a.v), sin: (_, a) => Math.sin(a * T.rad),
        randomfloatrange: (_, a, b) => (a + b) / 2, getvelocity: s => V(s.walks ? 60 : 0, 0, 0), rotateto() {}, setsaveddvar(_, n, v) { x.dvars.set(n, String(v)); }, setmodel(s, m) { s.model = m; }, getweaponslistprimaries: s => list([...s.weapons.keys()].filter(g => !/grenade/.test(g))),
        weaponclass: (_, g) => (/^(usp|fnfive)/.test(g) ? 'pistol' : /mp5/.test(g) ? 'smg' : 'none'),
        issentient: (_, o) => +(!!o && o.kind === 'player'), fadeovertime(s, t) { s.fade = t; }, setshader(s, m) { s.shader = m; if (m === 'black') x.blacks.push(s); },
      });
      x.blacks = []; x.dvars.set('g_speed', '190');
      const ents = E.getentarray; E.getentarray = (s, v, k) => (v === 'script_model' ? list(x.models.filter(o => !o.gone)) : ents(s, v, k));
    },
    mission: x => {
      const L = x.level.f, struct = (name, at, target) => { const s = new Obj('struct'); s.f.set('targetname', name); s.f.set('origin', at); if (target) s.f.set('target', target); return s; };
      for (const n of FLAGS) x.start('common_scripts/utility', 'flag_init', x.level, [n]);
      const line = new T.Arr(); line.m.set('targetname', new T.Arr()); line.m.get('targetname').m.set('dot_line', list([struct('dot_line', V(0, 0, 0), 'line_end')])); line.m.get('targetname').m.set('line_end', list([struct('line_end', V(0, 1000, 0))]));
      L.set('struct_class_names', line);
      x.thread(x.fn('maps/_cw3_innocent', 'main'), x.level, []);
    },
  });
  const E = w.engine;
  w.raise = n => w.start('common_scripts/utility', 'flag_set', w.level, [n]);
  w.model = (name, at) => { const o = new Obj('script_model'); o.f.set('model', name); o.f.set('origin', at); w.models.push(o); return o; };
  w.arm = () => { E.takeallweapons(w.p1); E.setviewmodel(w.p1, 'viewhands_sas'); for (const g of GUNS) E.giveweapon(w.p1, g); E.switchtoweapon(w.p1, GUNS[0]); };
  w.black = p => w.blacks.filter(b => b.owner === p && !b.gone).at(-1);
  // the mission begins its video: its own function takes the guns and holds player one, then he is taken to the street
  w.video = () => {
    w.raise('do_innocent'); w.tick(0.25); w.start('maps/innocent', 'innocent_scene_player_init', w.level); w.tick(0.25);
    w.p1.f.set('origin', V(40000, 0, 0)); w.tick(3.5); w.start('maps/innocent_code', 'shakey_cam', w.level); w.hand = w.level.f.get('ground_ref_ent'); w.tick(1);
  };
  w.off = () => { w.raise('splashscreen_off'); E.freezecontrols(w.p1, 0); w.tick(0.2); };
  w.wife = at => { let o = w.level.f.get('wife'); if (!o) { o = new Obj('wife'); w.level.f.set('wife', o); } o.f.set('origin', at); };
  w.pace = p => Number(w.dvars.get('g_speed')) * (p.speed ?? 1); // what the engine makes of the two
  if (start !== 'innocent') { w.arm(); }
  return w;
}
const guns = p => [...p.weapons.keys()].join(' '), free = p => !p.frozen && p.armed && p.visible && !p.link;
const sas = w => /urban_assault\+head_sas_a$/.test(w.p1.model) && /urban_smg\+head_sas_b$/.test(w.p2.model);
const family = w => /london_male_b\+head_london_male_a$/.test(w.p1.model) && /london_male_c\+head_london_male_b$/.test(w.p2.model);

scene('Westminster: the mission starts there', () => {
  const w = level('train_crash_end'); const L = w.level.f;
  L.set('start_functions', new T.Arr()); L.set('start_arrays', new T.Arr()); w.start('maps/innocent_starts', 'init_starts', w.level);
  const names = [...L.get('start_functions').m.values()].map(s => s.m ? s.m.get('name') : s.f.get('name'));
  check('the first start point is the wreck, the last the video', names[0] === 'train_crash_end' && names.at(-1) === 'innocent' && names.length === 5, names.join());
});

scene('Westminster: out of the wreck, the default start', () => {
  const w = level('train_crash_end'), { p1, p2 } = w, E = w.engine, L = w.level.f;
  check('dressed as soldiers', sas(w), p1.model + ' / ' + p2.model); check('the usual pistol for lying down', L.get('coop_incap_weapon') !== 'usp', String(L.get('coop_incap_weapon')));
  const rig = w.model('viewhands_player_sas', V(300, 0, -20)); L.set('player_rig_tunnel_crash_teleport', rig); E.disableweapons(p1); E.playerlinktodelta(p1, rig); w.tick(0.2);
  check('he wakes up on a black screen', w.black(p2) && w.black(p2).f.get('alpha') === 1 && w.black(p2).f.get('foreground') === 0);
  w.tick(1.3); check('then sees with player one\'s eyes, held and safe', p2.link === rig && p2.frozen && p2.safe && p2.f.get('cw3_ride') === 'scene', String(p2.f.get('cw3_ride')));
  w.tick(1); check('the black clears in five seconds', w.black(p2).f.get('alpha') === 0 && w.black(p2).fade === 5); w.tick(5.5); check('and is gone', !w.black(p2));
  w.raise('train_crashed'); p1.link = null; rig.gone = 1; w.start('maps/london_code', 'limp', w.level); w.tick(1);
  check('on his feet beside player one', beside(w) && !p2.frozen && !p2.link && !p2.safe, `${p2.frozen} ${p2.safe}`);
  check('limps as slowly, no running, no jumping', p2.speed === 0.3 && p2.sprint === 0 && p2.jump === 0, `${p2.speed} ${p2.sprint}`);
  check('nobody touched his view', p2.fov === undefined && p2.ground === undefined, `${p2.fov} ${p2.ground && p2.ground.kind}`);
  p1.walks = 1; w.tick(3); check('faster with player one', p2.speed === p1.speed && p2.speed < 1, `${p1.speed} ${p2.speed}`);
  w.tick(16); check('player one limps no more', w.flag('limp') === 0); check('nor does he', p2.sprint === 1 && p2.jump === 1 && p2.speed > 0.9, `${p2.sprint} ${p2.speed}`);
  E.enableweapons(p1); w.tick(1); check('armed and free for the station', free(p2) && !p2.safe && guns(p2) === guns(p1) && p2.held === GUNS[0], `${guns(p2)} / ${p2.held}`);
  check('his zoom is the gun\'s', (p2.aims = 1, w.tick(0.3), p2.fov === undefined)); p2.aims = 0;
  w.start('maps/_utility', 'blend_movespeedscale_percent', p1, [75, 3]); w.tick(3.5); check('slower in the street, like player one', p1.speed === 0.75 && p2.speed === 0.75, `${p1.speed} ${p2.speed}`);
  w.video(); w.off(); check('then the video', family(w) && p2.weapons.size === 0 && p2.safe && !p2.frozen); clean(w);
});

scene('Westminster: player one never moves after the crash', () => {
  const w = level('train_crash_end'), { p1, p2 } = w, L = w.level.f, rig = w.model('viewhands_player_sas', V(300, 0, 0)); L.set('player_rig_tunnel_crash_teleport', rig); w.engine.playerlinktodelta(p1, rig); w.tick(8);
  w.raise('train_crashed'); p1.link = null; rig.gone = 1; w.start('maps/london_code', 'limp', w.level); w.tick(42);
  check('he still limps, player two is free of it', w.flag('limp') === 1 && p2.speed === 1 && p2.sprint === 1 && p2.jump === 1, `${w.flag('limp')} ${p2.speed}`); clean(w);
});

for (const start of ['west_station', 'west_ending', 'west_ending_stairs']) scene('Westminster: started at ' + start, () => {
  const w = level(start), { p1, p2 } = w; w.tick(12);
  check('a soldier with a gun, free, can be hurt', sas(w) && beside(w) && free(p2) && !p2.safe && guns(p2) === guns(p1), `${guns(p2)} ${p2.frozen} ${p2.safe}`);
  check('no black, no camera', !w.black(p2) && p2.fov === undefined && p2.sprint === undefined && p2.crouch === undefined);
  p2.f.set('origin', V(9000, 0, 0)); w.tick(9); check('fetched when lost', beside(w)); w.video(); check('and into the video', family(w) && p2.frozen && p2.safe && beside(w)); clean(w);
});

scene('Home video: it begins while player two is somewhere else', () => {
  const w = level('west_ending'), { p1, p2 } = w, E = w.engine; w.tick(12); p2.f.set('origin', V(-2500, 900, 0)); p2.stance = 'prone';
  w.raise('do_innocent'); w.tick(0.2); check('black at once, like player one', w.black(p2) && w.black(p2).f.get('alpha') === 1 && w.black(p2).f.get('sort') === -10);
  check('held, safe, no gun, upright', p2.frozen && p2.safe && p2.weapons.size === 0 && p2.stance === 'stand' && p2.prone === 0 && p2.crouch === 0);
  p1.f.set('origin', V(40000, 0, 0)); w.tick(1); check('in the street beside player one, still held', beside(w) && p2.frozen && p2.safe); check('in other clothes', family(w), p2.model);
  w.off(); check('the black goes with the title', w.black(p2).f.get('alpha') === 0 && !p2.frozen); clean(w);
});

for (const who of ['p2', 'p1']) scene(`Home video: it begins while player ${who === 'p2' ? 'two' : 'one'} is down`, () => {
  const w = level('west_ending'), { p1, p2 } = w; w.tick(12); w.move2(); w.tick(0.5); const p = w[who]; w.hurt(p); w.tick(3); check('he is down', w.down(p));
  w.video(); check('helped up', !w.down(p) && !w.down(p1) && !w.down(p2)); check('both unarmed and safe, also when the revive is through', p1.safe && p2.safe && p1.weapons.size === 0 && p2.weapons.size === 0, `${p1.safe} ${p2.safe} ${guns(p1)} ${guns(p2)}`);
  check('player two beside him, held', beside(w) && p2.frozen, String(d(w.org(p1), w.org(p2)))); w.off(); w.tick(30); check('nobody bleeds out', !w.facts.includes('missionfailed') && !p1.dead && !p2.dead && !p2.frozen); clean(w);
});

scene('Home video: walking along, started there', () => {
  const w = level('innocent'), { p1, p2 } = w, E = w.engine, L = w.level.f; w.video();
  check('two different men, bodies in time', family(w), p1.model + ' / ' + p2.model); check('while the title shows: beside player one, frozen, no gun', beside(w) && p2.frozen && p2.safe && p2.weapons.size === 0, p2.weapons.size);
  check('the same shaky hand', w.hand && p2.ground === w.hand && p1.ground === w.hand && p2.fov === 55);
  w.off(); check('then he walks, still safe and without a gun', !p2.frozen && p2.safe && p2.weapons.size === 0);
  check('only slowly, upright', p2.crouch === 0 && p2.sprint === 0 && p2.prone === 0 && p2.jump === 0 && p2.blast === 0);
  p2.aims = 1; w.tick(0.2); check('his own zoom', p2.fov === 35); p2.aims = 0; w.tick(0.2); check('and back', p2.fov === 55);
  check('no word about empty hands', !w.log.some(l => /empty hands/.test(l)));
  clean(w);
});

// maps\_cw3 hides the two while their eyes are less than 30 units apart, and shows them once when they part. Not in the video.
for (const start of ['innocent', 'west_ending']) scene('Home video: nobody else in the picture, started at ' + start, () => {
  const w = level(start), { p1, p2 } = w, seen = () => T.sees(p1, p2) || T.sees(p2, p1); let steps = 0; const count = () => { if (seen()) steps++; };
  if (start !== 'innocent') { w.tick(12); check('soldiers see each other, the sign shows the way', T.sees(p1, p2) && T.sees(p2, p1) && w.flag('coop_show_constant_icon') === 1 && p1.solid !== 0 && p2.solid !== 0); }
  w.video(); check('gone behind the black, the sign too', !seen() && w.flag('coop_show_constant_icon') === 0 && p1.f.get('friendlyicon').f.get('alpha') === 0 && p2.f.get('friendlyicon').f.get('alpha') === 0);
  w.off(); check('nobody walks into somebody he can\'t see, also before the family stops', p1.solid === 0 && p2.solid === 0 && !w.flag('after_first_anim_stop'), `${p1.solid} ${p2.solid}`);
  const [x, y, z] = w.org(p1).v; for (const off of [60, 20, 60, 10, 90]) { p2.f.set('origin', V(x + off, y, z)); for (let i = 0; i < 6; i++) { w.tick(0.05); count(); } }
  check('nor when the two meet and part', steps === 0, steps + ' steps'); clean(w);
});

scene('Home video: the hand after the limp is a new one', () => {
  const w = level('west_ending'), { p2 } = w, old = new Obj('limp'); w.level.f.set('ground_ref_ent', old); w.tick(12); w.raise('do_innocent'); w.tick(1); check('not the one of the limp', p2.ground === undefined);
  w.video(); check('but the one that shakes the camera', w.hand !== old && p2.ground === w.hand); clean(w);
});

// player_speed of the mission sets one speed for both, by player one's place alone
scene('Home video: steps', () => {
  const w = level('innocent'), { p1, p2 } = w, put = (p, y) => { for (let at = w.org(p).v[1]; at !== y;) { at = Math.abs(y - at) < 200 ? y : at + 200 * Math.sign(y - at); p.f.set('origin', V(p === p2 ? 40 : 0, at, 0)); w.tick(); } }; w.video(); w.off();
  w.wife(V(0, 1000, 0)); put(p1, 0); put(p2, 0); w.tick(0.2); check('far behind her: a quarter of the usual speed for both', w.pace(p1) === 47 && w.pace(p2) === 47, `${w.pace(p1)} ${w.pace(p2)}`);
  put(p1, 850); w.tick(0.2); check('player one half the way: half as fast, as the mission wants it', Math.abs(w.pace(p1) - 23.5) < 0.6, w.pace(p1)); check('player two not slower for it', w.pace(p2) === 47, w.pace(p2));
  put(p1, 950); w.tick(0.2); check('player one waits: player two can still walk', w.pace(p1) === 0 && w.pace(p2) === 47, `${w.pace(p1)} ${w.pace(p2)}`);
  put(p2, 950); put(p1, 0); w.tick(0.2); check('too close to her: he stops, player one does not', w.pace(p2) === 0 && w.pace(p1) === 47, `${w.pace(p1)} ${w.pace(p2)}`); clean(w);
});

scene('Home video: steps after the street', () => {
  const w = level('west_ending'), { p1, p2 } = w; w.tick(1); w.start('maps/_utility', 'blend_movespeedscale_percent', p1, [75, 3]); w.tick(12); w.video(); w.off(); w.wife(V(40000, 1000, 0)); w.tick(0.2);
  check('three quarters of it, as without us, for both', w.pace(p1) === 47 * 0.75 && w.pace(p2) === 47 * 0.75, `${w.pace(p1)} ${w.pace(p2)}`); clean(w);
});

scene('Home video: the explosion', () => {
  const w = level('innocent'), { p1, p2 } = w, E = w.engine; w.video(); w.off(); w.tick(1); p2.f.set('origin', V(39000, 500, 0));
  w.raise('truck_explodes'); w.tick(0.2);
  const at = w.org(p1).v, eye = w.model('tag_origin', V(at[0], at[1], 60)), feet = w.model('tag_origin', V(...at)); w.model('some_box', V(...at)); E.playerlinktoblend(p1, feet); w.tick(0.15);
  check('he films on with player one\'s camera, wherever he was', p2.link === feet && p2.link !== eye && p2.frozen && p2.safe);
  w.tick(1.5); check('the colours too', (p2.colours || []).includes('innocent_explosion') && p2.colours.includes('innocent_post_explosion'), (p2.colours || []).join());
  w.tick(20); check('to the end', p2.link === feet); clean(w);
});
T.done();
