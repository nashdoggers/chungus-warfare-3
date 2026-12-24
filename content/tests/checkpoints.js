'use strict';
// When a checkpoint is made. The game's own script decides (maps/_autosave, with our change content/patches/270.json), maps/_cw3 adds
// what it does not know: player two's own turn, and the places where nobody looks at player two.
// Not in here: whether the game can load what was saved. That needs two real copies.
const T = require('../standin.js'), { V, Obj, Arr, list, d, check, scene, clean, stage } = T;
const TURN = 'maps/_cw3_turn', SAVE = 'maps/_autosave', at = (w, p, ...xyz) => p.f.set('origin', V(...xyz));

// Two players at the top of a building (0 0 0), the street is at -1000.
function start({ checkpoints = '1' } = {}) {
  const w = T.playedGame({ template: null, script: 'test', prepare: x => {
    x.dvars.set('cw3_checkpoints', checkpoints); stage(x); const L = x.level.f, now = (kind, more) => { x.saves.push({ kind, time: x.time, made: 0, tied: !!x.p2.link, down: [x.p1, x.p2].map(p => +(x.down ? x.down(p) || !!p.dead : 0)), turn: L.has('cw3_turn'), ...more }); return x.saves.length; };
    x.saves = [];
    Object.assign(x.engine, {
      savegame: (_, name, title, picture, commit) => { now('at once', { name, picture, commit }); x.saves.at(-1).made = x.time; },
      savegamenocommit: (_, name) => now('checked', { name }), commitsave(_, n) { x.saves[n - 1].made = x.time; }, commitwouldbevalid: () => 1, issaverecentlyloaded: () => 0, issavesuccessful: () => 1,
      ismeleeing: () => 0, isfiring: () => 0, getfractionmaxammo: () => 1, getaispeciesarray: () => list([]), reconevent() { }, getnodearray: () => list([]),
    });
    for (const n of ['_extra_autosave_checks']) L.set(n, new Arr()); L.set('dopickyautosavechecks', 1); L.set('autosave_threat_check_enabled', 0);
  } });
  w.raise = n => w.start('common_scripts/utility', 'flag_set', w.level, [n]); w.lower = n => w.start('common_scripts/utility', 'flag_clear', w.level, [n]);
  for (const n of ['game_saving', '_radiation_poisoning', 'mission_goes_on']) w.start('common_scripts/utility', 'flag_init', w.level, [n]);
  for (const p of [w.p1, w.p2]) w.start('maps/_utility', 'ent_flag_init', p, ['player_has_red_flashing_overlay']); w.raise('can_save');
  w.floor = p => (p.v[1] > 100 ? -1000 : 0);
  w.tick(1); w.move2(); at(w, w.p1, 0, 90, 0); at(w, w.p2, 0, 20, 0); w.tick(1);
  // the four ways a mission asks
  w.asks = (name = 'some_place') => w.start('maps/_utility', 'autosave_by_name', w.level, [name]);
  w.now = () => w.thread(w.fn('maps/_utility', 'autosave_now'), w.level, [1]) && w.settle();
  w.anyway = () => w.start(SAVE, '_autosave_game_now_nochecks', w.level); w.anywayOnce = () => w.start(SAVE, '_autosave_game_now_notrestart', w.level);
  w.made = () => w.saves.filter(s => s.made); w.until = (what, most) => { let s = 0; while (s < most && !what()) { w.tick(0.05); s += 0.05; } return s; };
  w.good = s => !s.tied && !s.turn && !s.down.includes(1); w.later = () => w.level.f.get('cw3').f.has('asks_later');
  w.up = p => { w.start('maps/_laststand', 'player_laststand_revive_self', p); w.settle(); };
  // player two's own turn on a rope, 9 seconds long, 3 after player one
  w.act('player_rig', 'rope', { seconds: 9, to: [0, 60, -1000] }, 'viewhands'); w.act('player_rig', 'second', { seconds: 4, to: [0, 60, -1000] });
  w.rope = (what = 'rope') => {
    const spot = new Obj('struct'); spot.f.set('origin', V(0, 90, 0)); spot.f.set('angles', V(0, 0, 0)); const t = w.ask(TURN, 'prepare', w.level, spot, 'player_rig'); w.ask(TURN, 'plays', t, what); t.f.set('until', 'mission_goes_on');
    const rig = w.ask('maps/_utility', 'spawn_anim_model', w.level, 'player_rig', V(0, 0, 0)); w.engine.animscripted(rig, 'single anim', V(0, 90, 0), V(0, 0, 0), w.level.f.get('scr_anim').m.get('player_rig').m.get(what)); w.engine.disableweapons(w.p1); w.engine.playerlinktoblend(w.p1, rig, 'tag_player', 0.5); w.rig = rig;
    w.thread(w.fn(TURN, 'take'), w.p2, [t]); w.settle(); return t;
  };
  w.lands = () => { w.engine.unlink(w.p1); w.engine.delete(w.rig); w.engine.enableweapons(w.p1); at(w, w.p1, 0, 220, -1000); };
  w.turns = () => w.level.f.has('cw3_turn');
  return w;
}

scene('Both are well: every way works as in the game', () => {
  { const w = start(); w.asks(); w.tick(3); check('asked for by name: made after 2.6 seconds', w.made().length === 1 && w.made()[0].made - w.saves[0].time === 2550, JSON.stringify(w.saves)); clean(w); }
  { const w = start(); w.now(); w.tick(3); check('at once, checked twice', w.made().length === 1 && w.saves.length === 1 && w.made()[0].made - w.saves[0].time === 2050, JSON.stringify(w.saves)); clean(w); }
  { const w = start(); w.anyway(); const s = w.saves[0]; check('at once without a check: the same save, with its picture', w.made().length === 1 && s.name === 'levelstart' && s.commit === 1 && s.picture === 'levelshots / autosave / autosave_teststart', JSON.stringify(s)); w.dvars.set('g_reloading', '1'); w.anywayOnce(); check('the other one not after a restart', w.made().length === 1); w.dvars.set('g_reloading', '0'); w.anywayOnce(); check('else as well', w.made().length === 2); w.tick(3); check('nothing is asked for again', w.saves.length === 2 && !w.later()); clean(w); }
});

scene('The first checkpoint of a mission: in the opening scene', () => {
  for (const how of ['now', 'anyway']) {
    const w = start(), arms = w.ask('maps/_utility', 'spawn_anim_model', w.level, 'player_rig', V(0, 0, 0)); w.engine.playerlinktoblend(w.p1, arms, 'tag_player', 0); w.level.f.set('player_arms', arms); w.tick(1); check('(both are held in the scene)', w.p2.link === arms && w.p2.frozen && w.p2.safe);
    w[how](); w.tick(2.5); check('it is made there and then', w.made().length === 1 && w.saves.length === 1 && w.saves[0].tied, JSON.stringify(w.saves)); clean(w);
  }
});

scene('Somebody is down or hurt', () => {
  for (const who of ['p1', 'p2']) {
    { const w = start(); w.hurt(w[who]); w.tick(0.5); check(`(${who} is down)`, w.down(w[who])); w.asks(); w.tick(5); check('by name: the game itself waits', !w.saves.length); w.up(w[who]); w.tick(6); check('and makes it when he is up', w.made().length === 1 && w.good(w.made()[0]), JSON.stringify(w.saves)); clean(w); }
    { const w = start(); w.hurt(w[who]); w.tick(0.5); w.now(); w.tick(5); w.up(w[who]); w.tick(20); check('now: the mission does without it, as in the game', !w.made().length && !w.later(), JSON.stringify(w.saves)); w.now(); w.tick(3); check('the next one works', w.made().length === 1 && w.good(w.made()[0])); clean(w); }
    { const w = start(); w.hurt(w[who]); w.tick(0.5); w.anyway(); w.tick(5); check('anyway: not while he lies there', !w.made().length && w.later(), JSON.stringify(w.saves)); w.up(w[who]); w.tick(8); check('it is made up for when he is up again, once', w.made().length === 1 && w.good(w.made()[0]) && !w.later(), JSON.stringify(w.saves)); clean(w); }
  }
  { const w = start(); w.p2.f.set('health', 40); w.anyway(); w.tick(1); check('player two has less than half his health: not yet', !w.made().length && w.later()); w.p2.f.set('health', 100); w.tick(4); check('but when he has recovered', w.made().length === 1 && !w.later(), JSON.stringify(w.saves)); clean(w); }
  { const w = start(); w.hurt(w.p2); w.tick(0.5); w.now(); w.tick(1); w.now(); w.tick(1); w.anyway(); w.tick(1); check('three in a row: asked for once', w.log.filter(l => /no checkpoint now/.test(l)).length === 1); w.up(w.p2); w.tick(8); check('and made once', w.made().length === 1, JSON.stringify(w.saves)); clean(w); }
  { const w = start(); w.p2.f.set('health', 40); w.anyway(); w.tick(61); check('nobody waits for ever: after a minute it is given up', !w.later() && !w.made().length); w.p2.f.set('health', 100); w.tick(5); check('for good', !w.saves.length); w.asks(); w.tick(3); check('the next one works', w.made().length === 1); clean(w); }
  { const w = start(); w.p2.f.set('health', 40); w.anyway(); w.tick(1); w.p2.f.set('health', 100); w.lower('can_save'); w.tick(5); check('the mission allows none just now: not then', !w.saves.length); w.raise('can_save'); w.tick(4); check('but after it', w.made().length === 1); clean(w); }
  { const w = start(); w.p2.f.set('health', 40); w.anyway(); w.asks('the_next_place'); w.tick(1); check('the next one is on its way: that one is enough', !w.later()); w.p2.f.set('health', 100); w.tick(5); check('one checkpoint', w.made().length === 1, JSON.stringify(w.saves)); clean(w); }
  { const w = start(); w.p2.f.set('health', 40); w.anyway(); at(w, w.p1, 0, 90, 300); w.p2.f.set('health', 100); w.tick(3); check('player one falls just now: not then', !w.saves.length); at(w, w.p1, 0, 90, 0); w.tick(4); check('but when he has landed', w.made().length === 1); clean(w); }
  { const w = start(); w.p2.f.set('health', 40); w.anyway(); const boat = w.engine.spawn(0, 'script_model', V(0, 90, 40)); w.engine.playerlinktodelta(w.p1, boat); w.tick(2); check('(both ride in a boat)', w.p2.link === w.p1 && w.p2.f.get('cw3_ride') === 'ride' && w.later()); w.p2.f.set('health', 100); w.tick(4); check('on a ride it is made as well', w.made().length === 1, JSON.stringify(w.saves)); clean(w); }
  { const w = start(); w.engine.kill(w.p2); w.settle(); w.anyway(); w.now(); w.tick(5); check('player two is dead: the mission starts again, nothing is saved', !w.made().length && w.facts.includes('missionfailed'), JSON.stringify(w.saves)); clean(w); }
});

// A later moment can be a bad one: a mission that asks at once knows why.
scene('Never at a bad moment, and never in the way of the next one', () => {
  // Stronghold: 15 seconds after somebody was seen Price dies and the mission is lost. A checkpoint of that time could not be won any more
  { const w = start(); w.now(); w.tick(1); w.p2.f.set('health', 40); w.tick(3); check('(asked for while nobody was seen, then player two is shot)', w.saves.length === 1 && !w.made().length); w.p2.f.set('health', 100); w.tick(15); check('none of the time after it', w.saves.length === 1 && !w.later(), JSON.stringify(w.saves)); clean(w); }
  // Iron Lady: in the gunship player one has no guns, and the game's own check wants one with ammunition
  for (const how of ['now', 'anyway']) { const w = start(); w.p2.f.set('health', 40); w[how](); w.tick(12); w.engine.takeallweapons(w.p1); w.p2.f.set('health', 100); w.tick(5); check(`${how} was refused, now player one has no guns: nothing blocks the next one`, !w.made().length && !w.flag('game_saving'), JSON.stringify(w.saves)); for (let i = 0; i < 3; i++) { w.now(); w.tick(10); } check('all three that the mission asks for up there are made', w.made().length === 3, JSON.stringify(w.saves)); clean(w); }
  { const w = start(); w.p2.f.set('health', 40); w.anyway(); w.tick(2); w.engine.isfiring = () => 1; w.p2.f.set('health', 100); w.tick(3); check('they shoot, but it is soon after: at once, as the mission wanted it', w.made().length === 1 && w.saves[0].time <= 4300, JSON.stringify(w.saves)); clean(w); }
  { const w = start(); w.p2.f.set('health', 40); w.anyway(); w.tick(12); w.engine.isfiring = () => 1; w.p2.f.set('health', 100); w.tick(5); check('they shoot long after it: not yet', !w.saves.length && w.later()); w.engine.isfiring = () => 0; w.tick(3); check('when it is quiet', w.made().length === 1 && !w.later(), JSON.stringify(w.saves)); clean(w); }
  { const w = start(); w.p2.f.set('health', 40); w.anyway(); w.tick(2); w.p2.f.set('health', 100); w.tick(1); check('(saved, not looked at again yet)', w.saves.length === 1 && !w.made().length); w.p2.f.set('health', 40); w.tick(2); check('hurt again at the second look: it does not count', !w.made().length && w.later()); w.p2.f.set('health', 100); w.tick(4); check('but the one after it', w.made().length === 1 && !w.later(), JSON.stringify(w.saves)); clean(w); }
  { const w = start(); w.p2.f.set('health', 40); w.anyway(); w.tick(2); w.p2.f.set('health', 100); w.tick(0.5); check('(saved for later)', w.saves.length === 1); w.engine.issaverecentlyloaded = () => 1; w.tick(0.1); w.engine.issaverecentlyloaded = () => 0; w.tick(20); check('that checkpoint is loaded: it does not ask on and on', w.saves.length === 1 && !w.later(), JSON.stringify(w.saves)); clean(w); }
  { const w = start(); w.rope(); w.tick(1); w.now(); w.tick(8); w.lands(); w.until(() => !w.turns(), 10); check('(player two\'s turn is over eleven seconds after it was asked for)', !w.turns() && w.time - w.saves[0].time > 11000, w.time - w.saves[0].time); w.tick(15); check('then the place is long gone: none', !w.later() && !w.made().length, JSON.stringify(w.saves)); clean(w); }
});

scene('Player two has his own turn', () => {
  { const w = start(); w.rope(); w.tick(1); w.asks(); w.tick(3.5); check('(player two is on the rope)', w.p2.link && w.p2.link !== w.rig && w.turns()); w.tick(4.5); w.lands(); w.tick(1); check('by name: not while he hangs there, also when player one is down already', !w.saves.length, JSON.stringify(w.saves)); w.until(() => !w.turns(), 10); w.tick(4); check('but after it', w.made().length === 1 && w.good(w.made()[0]), JSON.stringify(w.saves)); check('nothing is left switched off', !w.level.f.has('cansave') && !w.level.f.has('savehere') && !w.level.f.has('special_autosavecondition') && w.flag('can_save') && !w.flag('disable_autosaves')); clean(w); }
  for (const how of ['now', 'anyway']) { const w = start(); w.rope(); w.tick(4); w[how](); w.tick(4.5); w.lands(); check(`${how}: not while he hangs there`, w.turns() && !w.made().length, JSON.stringify(w.saves)); w.until(() => !w.turns(), 10); w.tick(5); check('made up for after it', w.made().length === 1 && w.good(w.made()[0]) && !w.later(), JSON.stringify(w.saves)); clean(w); }
  // the jeep of Return to Sender: the mission makes one in the step in which it ends his turn
  { const w = start(); w.rope(); w.tick(5); w.lands(); w.tick(0.1); w.raise('mission_goes_on'); w.now(); check('(saved while he hung there, looked at one step later)', w.saves.length === 1 && w.saves[0].tied && w.saves[0].turn); w.tick(0.05); check('(by then the turn is over)', !w.turns()); w.tick(6); check('that one does not count, the next one does', w.made().length === 1 && w.good(w.made()[0]), JSON.stringify(w.saves)); clean(w); }
  { const w = start(), first = w.rope(); w.tick(4); w.asks(); w.lands(); w.tick(0.1); at(w, w.p1, 0, 90, 0); w.rope('second'); w.tick(0.5); check('(a second turn has cut the first one off)', first.f.has('result') && w.turns()); w.tick(3.2); w.lands(); const n = w.saves.length; w.until(() => !w.turns(), 10); check('two in a row: none in between', !n && !w.saves.length, JSON.stringify(w.saves)); w.tick(4); check('one after both', w.made().length === 1 && w.good(w.made()[0])); clean(w); }
  { const w = start(); w.rope(); w.tick(4); w.asks(); w.start('maps/_utility', 'missionfailedwrapper', w.level); w.tick(5); check('the mission fails in the middle of it: none', !w.turns() && !w.saves.length); clean(w); const again = start(); again.asks(); again.tick(3); check('after the restart all is as before', again.made().length === 1); clean(again); }
  { const w = start(); w.asks(); w.tick(1); check('(saved, not checked again yet)', w.saves.length === 1 && !w.saves[0].made); w.rope(); w.tick(4); check('a turn begins in between: starts over when it is done', !w.made().length); w.tick(4); w.lands(); w.until(() => !w.turns(), 10); w.tick(5); check('one checkpoint, on their feet', w.made().length === 1 && w.good(w.made()[0]), JSON.stringify(w.saves)); clean(w); }
});

scene('A mission that decides by itself', () => {
  const own = w => w.level.f.set('autosave_check_override', w.fn('common_scripts/utility', 'empty_init_func') && { builtin: 'always' }), begin = () => { const w = start(); w.engine.always = () => 1; own(w); return w; };
  { const w = begin(); w.p1.f.set('health', 10); w.asks(); w.tick(4); check('player one is hurt by the story: made, as the mission wants it', w.made().length === 1, JSON.stringify(w.saves)); clean(w); }
  { const w = begin(); w.hurt(w.p2); w.tick(0.5); w.asks(); w.tick(4); check('player two lies on the ground: not yet', !w.saves.length, JSON.stringify(w.saves)); w.up(w.p2); w.tick(4); check('made when he is up', w.made().length === 1 && w.good(w.made()[0])); clean(w); }
  { const w = begin(); w.engine.always = () => 0; w.asks(); w.tick(4); check('the mission says no: none', !w.saves.length); clean(w); }
});

scene('Without our co-op, for example Spec Ops', () => {
  const w = start(); w.hurt(w.p2); w.tick(0.5); w.level.f.delete('cw3'); w.anyway(); check('the changed script does what it did', w.made().length === 1); w.now(); w.tick(3); check('also where it checks', w.saves.length === 2 && w.made().length === 1); w.up(w.p2); w.now(); w.tick(3); check('and makes one', w.made().length === 2); check('nobody asks later', !w.log.some(l => /no checkpoint now/.test(l)));
});

scene('This build can\'t load checkpoints on both PCs', () => {
  const w = start({ checkpoints: '0' }); w.hurt(w.p2); w.tick(0.5); w.now(); w.tick(1); w.up(w.p2); w.asks(); w.tick(8); check('none is asked for later either', !w.made().length && !w.log.some(l => /no checkpoint now/.test(l)), JSON.stringify(w.saves)); clean(w);
});
T.done();
