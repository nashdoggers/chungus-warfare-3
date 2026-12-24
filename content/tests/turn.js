'use strict';
// Own turn (maps/_cw3_turn): player two does a scene of player one after him, with his own hands. The scenes in here have the shape
// of the real ones: the ropes of Return to Sender, Scorched Earth and Down the Rabbit Hole and the climb in Stronghold.
//   node content/tests/turn.js --calls=payback,berlin     only looks whether every call in the files of these missions exists. The same as
//                                                         "content/build.js --check --only ...", which does not know this shared file yet
const fs = require('fs'), path = require('path');
const T = require('../standin.js'), { B, V, Obj, list, text, d, trees, parse, check, scene, clean, stage, sees } = T;

// Every call of these missions, of maps/_cw3 and of this file exists in the game or in our files. If not, this stops with a list.
function calls(missions) {
  const own = [...T.built.out].filter(([n]) => { const m = /^maps\/_cw3_(\w+)$/.exec(n); return m && missions.includes(m[1]); }), shared = [...T.built.out].filter(([n]) => n === 'maps/_cw3' || n === 'maps/_cw3_turn');
  const all = B.allFor(T.game, { out: new Map(own), patches: T.built.patches }); for (const [n, b] of shared) all.set(n, b);
  return B.checkCalls(T.game, all);
}
const asked = process.argv.map(a => /^--calls=(.+)$/.exec(a)).find(Boolean);
if (asked) { console.log(`${asked[1]}: ${calls(asked[1].split(','))}`); process.exit(0); }

const TURN = 'maps/_cw3_turn', at = (w, p, ...xyz) => p.f.set('origin', V(...xyz)), z = (w, p) => w.org(p).v[2];
// Two players at the top of a building (0 0 0), the street is at -1000. Player one stands at the rope, player two two steps away.
function start(more = {}) {
  const w = T.playedGame({ template: null, script: 'test', start: more.start || 'default', prepare: stage }), L = w.level.f;
  w.floor = p => (p.v[1] > 100 ? -1000 : 0);
  if (!more.early) { w.tick(1); w.move2(); at(w, w.p1, 0, 90, 0); at(w, w.p2, 0, 20, 0); w.tick(0.2); }
  w.spot = new Obj('struct'); w.spot.f.set('origin', V(0, 90, 0)); w.spot.f.set('angles', V(0, 0, 0));
  const lists = ['viewhands', 'viewlegs', 'rope', 'hook'];
  w.act('player_rig', 'rope', { seconds: 9, from: [0, 0, 0], to: [0, 60, -1000], marks: [[0.2, 'ps_rope_sound'], [0.3, 'mission_mark']] }, lists[0]);
  w.act('player_legs', 'rope', { seconds: 9, to: [0, 60, -1000] }, lists[1]); w.act('rope_player', 'rope', { seconds: 9 }, lists[2]);
  w.act('soldier', 'rope_npc', { seconds: 12, to: [0, 60, -1000] }, 'soldier');
  w.new = (arms = 'player_rig') => w.ask(TURN, 'prepare', w.level, w.spot, arms);
  w.plays = (t, ...a) => w.ask(TURN, 'plays', t, ...a);
  w.take = t => { w.turn = t; w.caller = w.thread(w.fn(TURN, 'take'), w.p2, [t]); w.settle(); return w.caller; };
  // what the mission does with player one
  w.one = (name, sceneName) => { const E = w.engine, rig = w.ask('maps/_utility', 'spawn_anim_model', w.level, name, V(0, 0, 0)); rig.name = name; w.rigs = [...(w.rigs || []), rig]; E.hide(rig); E.animscripted(rig, 'single anim', w.spot.f.get('origin'), V(0, 0, 0), L.get('scr_anim').m.get(name).m.get(sceneName)); return rig; };
  w.begins = (name = 'player_rig', sceneName = 'rope') => { const rig = w.one(name, sceneName); w.engine.disableweapons(w.p1); w.engine.playerlinktoblend(w.p1, rig, 'tag_player', 0.5); w.rig = rig; w.legs = w.one('player_legs', 'rope'); w.engine.show(rig); w.engine.show(w.legs); return rig; };
  w.ends = () => { w.engine.unlink(w.p1); for (const r of w.rigs) if (!r.gone) w.engine.delete(r); w.engine.enableweapons(w.p1); w.move(); };
  w.ours = () => w.models.filter(m => !m.gone && m.f.get('animname') === 'cw3_turn');
  w.result = () => w.turn.f.get('result');
  return w;
}
const free = (w, what = 'afterwards he is free, armed as before, visible, and can be hurt') => {
  const p = w.p2, wrong = Object.entries({ tied: p.link, frozen: p.frozen, unarmed: !p.armed, safe: p.safe, 'gun hidden': p.gunhidden, 'wrong gun': !/m4/.test(p.held), 'not seen': !sees(w.p1, p) || !p.visible, 'no crouching': p.crouch === 0 || p.prone === 0, 'own way': p.f.has('cw3_own_way') || p.f.has('cw3_turn') || p.f.has('cw3_held') }).filter(([, v]) => v).map(([k]) => k);
  check(what, !wrong.length, wrong.join(', '));
  check('nothing is left over', !w.ours().length && !w.level.f.has('cw3_turn'), w.ours().map(m => m.model).join());
};
const near = (w, most = 130) => d(w.org(w.p1), w.org(w.p2)) < most;

scene('Scorched Earth: one rope, one animation', () => {
  const w = start(), { p1, p2 } = w, t = (w.act('player_rig', 'rope', { seconds: 9, to: [0, 75, -1250], marks: [[0.2, 'ps_rope_sound'], [0.3, 'mission_mark']] }), w.new()); w.plays(t, 'rope', 0.8); t.f.set('with', list(['player_legs'])); t.f.set('ropes', list(['rope_player'])); const gun = p2.held;
  const rig = w.begins(); w.take(t); w.tick(1);
  check('player one goes, player two is not pulled along', p1.link === rig && !p2.link && z(w, p1) < -50 && z(w, p2) === 0);
  check('he waits freely with his gun and can\'t be hurt', !p2.frozen && p2.armed && p2.safe && !w.hurt(p2));
  check('player one keeps his view of his hands, player two sees his body instead', sees(p1, rig) && !sees(p2, rig) && !sees(p2, w.legs) && sees(p2, p1) && p1.visible);
  w.engine.show(rig); w.tick(0.1); check('also when the mission shows the hands again', !sees(p2, rig));
  w.tick(2.5); const arms = p2.link; check('3 seconds later he is on the rope with hands of his own', arms && arms !== rig && arms.model === 'viewhands' && arms.play.move === rig.play.move, String(arms && arms.model));
  check('these hands only he sees, the rope both', sees(p2, arms) && !sees(p1, arms) && w.ours().filter(m => m.model === 'viewlegs' && sees(p2, m) && !sees(p1, m)).length === 1 && w.ours().filter(m => m.model === 'rope' && sees(p1, m) && sees(p2, m)).length === 1);
  check('player one sees his body', sees(p1, p2) && p2.visible); check('no gun, safe, upright', !p2.armed && p2.safe && p2.gunhidden && p2.stance === 'stand');
  check('the mission\'s scripts can\'t take these hands for player one\'s', w.ours().every(m => m.f.get('animname') === 'cw3_turn') && arms.f.get('animname') !== 'player_rig');
  w.tick(1); const both = [z(w, p1), z(w, p2)]; check('both are on the way down, one behind the other', both[1] < -20 && both[0] < both[1] - 200, both.join()); check('he follows the same way', Math.abs(w.org(p2).v[1] - 90 - 60 * (both[1] / -1000)) < 1);
  w.tick(2.5); w.ends(); at(w, p1, 0, 220, -1000); w.tick(1); check('player one is down and free, player two still comes', !p1.link && p2.link === arms && p1.armed);
  check('the sounds are played, the marks of the mission are not', w.sounds.includes('rope_sound') && !w.sounds.includes('mission_mark'), w.sounds.join());
  w.tick(3.5); check('he let go at the given part of it, on the ground', w.result() === 1 && z(w, p2) === -1000, `${w.result()} ${text(w.org(p2))}`);
  const spot = w.org(p2); check('take() gives back 1', w.caller.result === 1); free(w); check('with the same gun', p2.held === gun);
  w.tick(3); check('and stays where he landed', d(spot, w.org(p2)) < 1, text(w.org(p2))); at(w, p1, 0, 9000, -1000); w.tick(1); check('later _cw3 fetches him as always', near(w)); clean(w);
});

// Whether the mission has hidden a model can't be asked in the game. So what player two is not shown again has to be right for all.
scene('Player one\'s arms after the turn: as the mission left them', () => {
  const go = more => { const w = start(), t = w.new(); w.plays(t, 'rope'); for (const [k, v] of Object.entries(more || {})) t.f.set(k, v); w.start('common_scripts/utility', 'flag_init', w.level, ['mission_goes_on']); const rig = w.begins(); w.take(t); return { w, t, rig, p1: w.p1, p2: w.p2, E: w.engine }; };
  const lands = ({ w, E, p1 }) => { E.unlink(p1); E.enableweapons(p1); at(w, p1, 0, 220, -1000); };
  { // the mission keeps the arms for later and hides them, as in Return to Sender the arms of the slide until the jeep has left
    const c = go(), { w, rig, p1, p2, E } = c; E.hide(rig); w.tick(8.8); lands(c); w.tick(5); check('(the turn is over, the arms are still there)', w.result() === 1 && !rig.gone); check('hidden by the mission: neither of them sees them hang in the air', !sees(p1, rig) && !sees(p2, rig)); free(w);
    E.show(rig); check('shown by the mission: both see them', sees(p1, rig) && sees(p2, rig)); clean(w);
  }
  { // the next scene with the same arms, and the mission has never hidden them
    const c = go(), { w, rig, p1, p2, E } = c; w.tick(8.8); lands(c); w.tick(5); check('never hidden: out of player two\'s sight all the same, nobody hangs on them', sees(p1, rig) && !sees(p2, rig));
    w.level.f.set('player_arms', rig); E.animscripted(rig, 'single anim', V(0, 220, 0), V(0, 0, 0), w.act('player_rig', 'later', { seconds: 9, to: [0, 0, -1000] })); E.disableweapons(p1); E.playerlinktoblend(p1, rig, 'tag_player', 0.5); w.tick(1.5); check('a later scene with these arms: he shares it and sees them', p2.link === rig && p2.f.get('cw3_ride') === 'scene' && sees(p2, rig)); clean(w);
  }
  { // cut short while player one still hangs there: he sees the rest through player one's eyes
    const c = go({ until: 'mission_goes_on' }), { w, rig, p2 } = c; w.level.f.set('player_arms', rig); w.tick(5); w.start('common_scripts/utility', 'flag_set', w.level, ['mission_goes_on']); w.tick(1.5); check('cut short: he sees the rest with player one\'s hands', w.result() === 0 && p2.link === rig && sees(p2, rig), String(p2.f.get('cw3_ride'))); clean(w);
  }
});

scene('Down the Rabbit Hole: two animations, a view of his own', () => {
  const w = start(), { p1, p2 } = w; w.act('player_rig', 'rappel_1', { seconds: 5.4, to: [0, 60, 0] }); w.act('player_rig', 'rappel_2', { seconds: 8.9, from: [0, 60, 0], to: [0, 60, -1150] }); w.act('player_legs', 'rappel_2', { seconds: 8.9 });
  const t = w.new(), second = (w.plays(t, 'rappel_1'), w.plays(t, 'rappel_2', 0.865)); w.ask(TURN, 'looks', second, 20, 20, 40, 40); t.f.set('with', list(['player_legs'])); t.f.set('after', 1.5);
  w.begins('player_rig', 'rappel_1'); w.take(t); w.tick(2.1); const arms = p2.link;
  check('his own wait: 1.5 seconds', arms && arms.play.move.name === 'player_rig/rappel_1'); check('first a fixed view', arms && p2.how === 'blend' && p2.frozen);
  w.tick(5.5); check('then the second animation without a gap, and he can look around', p2.link === arms && arms.play.move.name === 'player_rig/rappel_2' && p2.how === 'delta' && p2.arc.join() === '20,20,40,40' && !p2.frozen, `${p2.how} ${p2.arc}`);
  w.ends(); at(w, p1, 0, 300, -1000); let last = 0; for (let i = 0; i < 200 && p2.link; i++) { last = arms.play.t; w.tick(0.05); }
  check('to the part the mission gives', Math.abs(last - 0.865) < 0.02, last); check('done', w.result() === 1 && z(w, p2) === -1000, text(w.org(p2))); free(w); clean(w);
});

scene('Return to Sender: after player one, a soldier for the other one to see, the mission\'s own rope', () => {
  const w = start(), { p1, p2 } = w, E = w.engine, t = w.new(); w.plays(t, 'rope'); t.f.set('start', 'done'); w.ask(TURN, 'seen_as', t, 'soldier', 'rope_npc');
  p2.f.set('cw3_body', 'body_pmc'); p2.f.set('cw3_head', 'head_pmc'); const rope = E.spawn(0, 'script_model', V(0, 0, 0)); rope.f.set('animname', 'rope_player'); E.setmodel(rope, 'rope'); t.f.set('ropes', list([rope]));
  w.begins(); w.take(t); w.tick(8); check('he waits until player one is done', !p2.link && !p2.frozen); w.ends(); at(w, p1, 0, 300, -1000); w.tick(1);
  const arms = p2.link, body = w.ours().find(m => /^body_pmc/.test(m.model)); check('then he goes', !!arms); check('player one sees the soldier, with his body and head', body && body.model === 'body_pmc+head_pmc' && sees(p1, body) && !sees(p2, body), body && body.model);
  check('not player two standing in it', !sees(p1, p2)); w.tick(4); check('the soldier is as fast as the arms', Math.abs(body.play.t - arms.play.t) < 0.02 && body.play.move.name === 'soldier/rope_npc', `${body.play.t} ${arms.play.t}`);
  check('the mission\'s own rope moves with him', rope.play && rope.play.move.name === 'rope_player/rope'); w.tick(5); check('done', w.result() === 1); free(w); check('its rope is still there', !rope.gone); clean(w);
  // a jump: the animation begins where there is no floor
  const j = start(); j.spot.f.set('origin', V(0, 150, 0)); j.act('player_rig', 'rope', { seconds: 4, to: [0, 60, -1000] }); const u = j.new(); j.plays(u, 'rope'); j.begins(); j.tick(1); check('(called late: he is in player one\'s scene)', !!j.p2.link);
  j.take(u); j.tick(0.3); check('called late: he leaves player one\'s scene and hangs at the beginning', j.p2.link && j.p2.link !== j.rig && j.p2.link !== j.p1 && z(j, j.p2) === 0 && !j.p2.f.has('cw3_ride'), text(j.org(j.p2)));
  j.tick(2.5); j.ends(); at(j, j.p1, 0, 220, -1000); j.tick(6); check('and comes after him, to a free spot beside him', j.result() === 1 && z(j, j.p2) === -1000 && near(j) && d(j.org(j.p1), j.org(j.p2)) > 40, text(j.org(j.p2))); free(j); clean(j);
});

// climb: how far player two pushes forward
const climb = (push, w = start()) => {
  const { p1, p2 } = w; w.act('player_rig', 'climb_start', { seconds: 4.5, to: [0, 40, 0] }); w.act('player_rig', 'climb_full', { seconds: 24.5, from: [0, 40, 0], to: [0, 40, 500], marks: [[0.2, 'input_left'], [0.4, 'input_right'], [0.6, 'input_both']] }); w.act('player_rig', 'climb_peek', { seconds: 3.3, from: [0, 40, 500], repeats: 1 }); w.act('player_rig', 'climb_fall', { seconds: 5.7, from: [0, 40, 500], to: [0, 140, 400] });
  w.floor = p => (p.v[1] > 200 ? 400 : 0); const t = w.new(); w.plays(t, 'climb_start'); w.plays(t, 'climb_full').f.set('keys', 1); w.plays(t, 'climb_peek').f.set('repeats_until', 'player_slips'); w.plays(t, 'climb_fall'); w.ask(TURN, 'looks', t, 30, 30, 25, 30);
  w.start('common_scripts/utility', 'flag_init', w.level, ['player_slips']); t.f.set('start', 'done'); w.begins('player_rig', 'climb_start'); w.take(t); w.tick(5); w.ends(); at(w, p1, 0, 260, 400); p2.push = push; return { w, t, p1, p2 };
};
scene('Stronghold: a climb with keys', () => {
  const time = ({ w, p2 }, until) => { let s = 0; while (s < 90 && !until()) { w.tick(0.05); s += 0.05; } return s; }, now = c => c.p2.link && c.p2.link.play.move.name.split('/')[1];
  const fast = climb(1), slow = climb(-1), none = climb(0), all = [fast, slow, none];
  for (const c of all) c.seconds = (time(c, () => now(c) === 'climb_full'), time(c, () => now(c) === 'climb_peek'));
  check('forward is faster: 24.5 seconds become 16', Math.abs(fast.seconds - 16.3) < 0.7, fast.seconds.toFixed(2)); check('without any key it waits three times and goes on', Math.abs(none.seconds - 33.5) < 0.7, none.seconds.toFixed(2)); check('also when he pulls back', Math.abs(slow.seconds - 58) < 1.5, slow.seconds.toFixed(2));
  const f = fast; check('he can look around and is not frozen', f.p2.how === 'delta' && f.p2.arc.join() === '30,30,25,30' && !f.p2.frozen); f.w.tick(5); check('at the top he waits for the mission', now(f) === 'climb_peek');
  f.w.start('common_scripts/utility', 'flag_set', f.w.level, ['player_slips']); f.w.tick(3.5); check('and falls when it is time', now(f) === 'climb_fall'); f.w.tick(6); check('done, into the kitchen', f.w.result() === 1 && z(f.w, f.p2) === 400, text(f.w.org(f.p2)));
  none.w.tick(30); check('the mission never says so: he goes on after 15 seconds', none.w.result() === 1, text(none.w.org(none.p2)));
  slow.w.tick(60); check('the slowest arrives too', slow.w.result() === 1 && z(slow.w, slow.p2) === 400, text(slow.w.org(slow.p2))); for (const c of all) { free(c.w); clean(c.w); }
});

scene('With the key at a spot, in both orders', () => {
  const key = (more = {}) => { const w = start(), t = w.new(); w.plays(t, 'rope'); t.f.set('start', 'key'); t.f.set('spot', V(0, 90, 0)); for (const [k, v] of Object.entries(more)) t.f.set(k, v); return { w, t, p1: w.p1, p2: w.p2 }; };
  { // player two stands there first and holds the key before player one has begun
    const { w, t, p1, p2 } = key({ words: 'Press [{+activate}] to go down' }); at(w, p2, 0, 80, 0); p2.use = 1; w.take(t); w.tick(2); check('he is first and holds the key: player one\'s scene comes first', !p2.link && !p2.f.has('cw3_turn'));
    w.begins(); w.tick(0.2); check('he goes as soon as player one has begun', p2.f.get('cw3_turn') === 1); w.tick(0.5); check('on the rope', p2.link && p2.link !== w.rig); w.tick(9.5); w.ends(); at(w, p1, 0, 220, -1000); w.tick(1); check('down', w.result() === 1); p2.use = 0; free(w); clean(w);
  }
  { // player one is long down when he comes
    const { w, t, p1, p2 } = key({ words: 'Press [{+activate}] to go down' }); at(w, p2, 0, -900, 0); w.begins(); w.take(t); w.tick(1); const line = t.f.get('line'); check('far from the spot a line tells him where to go, not the key, on his screen alone', line && line.owner === p2 && line.text === 'Go to where player one was to follow him', line && line.text); at(w, p2, 0, -5, 0); w.tick(0.1); check('at the spot the same line tells him the key', t.f.get('line') === line && line.text === 'Press [{+activate}] to go down', line.text); at(w, p2, 0, -900, 0); w.tick(0.1); check('and when he goes away again, where to go', line.text === 'Go to where player one was to follow him', line.text);
    p2.use = 1; w.tick(1); check('the key counts only at the spot', !p2.link); p2.use = 0; w.tick(7); w.ends(); at(w, p1, 0, 300, -1000); w.tick(15); check('player one has been down for 15 seconds: he still can', !w.result() && !p2.link && w.org(p2).v[1] === -900);
    at(w, p2, 0, 20, 0); p2.use = 1; w.tick(1); check('he comes and goes down', !!p2.link); check('the line is gone', line.gone); w.tick(9.5); check('down', w.result() === 1 && z(w, p2) === -1000); p2.use = 0; free(w); clean(w);
  }
  { // he never comes
    const { w, t, p1, p2 } = key(); w.begins(); w.take(t); w.tick(9); w.ends(); at(w, p1, 0, 300, -1000); w.tick(19); check('he does not come: patience for 20 seconds', !w.result() && z(w, p2) === 0); w.tick(2); check('then he is put beside player one', w.result() === 0 && near(w) && z(w, p2) === -1000, text(w.org(p2))); free(w); clean(w);
  }
  { // he has found another way down
    const { w, t, p1, p2 } = key(); w.begins(); w.take(t); w.tick(9); w.ends(); at(w, p1, 0, 600, -1000); at(w, p2, 0, 520, -1000); w.tick(0.5); check('he is already with player one: nobody moves him', w.result() === 0 && w.org(p2).v[1] === 520, text(w.org(p2))); free(w); clean(w);
  }
  { // he falls while he waits
    const { w, t, p2 } = key(); w.begins(); w.take(t); w.tick(1); at(w, p2, 30, 110, -95); w.tick(0.1); check('falling off is no way down: back at the top', z(w, p2) === 0, text(w.org(p2))); clean(w);
  }
  { // again and again, and his turn begins only when player one is done
    const w = start(), t = w.new(), { p1, p2 } = w; w.plays(t, 'rope'); t.f.set('start', 'done'); w.begins(); w.take(t); w.tick(1.5); for (let i = 0; i < 3; i++) { at(w, p2, 30, 110, -95); w.tick(0.5); }
    check('the third fall: he is held where his turn begins, and safe', p2.frozen && p2.f.has('cw3_held') && p2.safe && Math.abs(w.org(p2).v[1] - 90) < 1 && z(w, p2) === 0, text(w.org(p2))); at(w, p2, 30, 110, -95); w.tick(0.3); w.tick(4); check('and waits for player one', !p2.link); w.ends(); at(w, p1, 0, 220, -1000); w.tick(1); check('then he goes', !!p2.link); w.tick(10); check('down', w.result() === 1); free(w); clean(w);
  }
  { // the same, and player one is shot down before it can begin
    const w = start(), t = w.new(), { p1, p2 } = w; w.plays(t, 'rope'); t.f.set('start', 'key'); t.f.set('after', 30); w.begins(); w.take(t); w.tick(1.5); for (let i = 0; i < 3; i++) { at(w, p2, 30, 110, -95); w.tick(0.5); } check('(held)', p2.f.has('cw3_held')); w.tick(5); w.ends(); at(w, p1, 0, 300, -1000); w.tick(1); w.hurt(p1); w.tick(0.5); check('player one needs help: he is let go, beside him', w.result() === 0 && near(w) && !p2.frozen && !p2.f.has('cw3_held'), text(w.org(p2))); clean(w);
  }
});

scene('Player two is somewhere else', () => {
  { const w = start(), t = w.new(); w.plays(t, 'rope'); at(w, w.p2, 200, -2500, 0); w.begins(); w.take(t); w.tick(2.9); check('far away: he is left alone until it is his turn', w.org(w.p2).v[1] === -2500); w.tick(1); check('then he is at the rope', w.p2.link && Math.abs(w.org(w.p2).v[1] - 90) < 10); w.tick(5); w.ends(); at(w, w.p1, 0, 220, -1000); w.tick(5); check('and comes down', w.result() === 1); free(w); clean(w); }
  { const w = start(), t = w.new(); w.plays(t, 'rope'); w.tick(1); w.hurt(w.p2); w.tick(1); check('(he is down)', w.down(w.p2)); w.begins(); w.take(t); w.tick(1); check('down: he gets up', !w.down(w.p2)); w.tick(3); check('and goes', !!w.p2.link && !w.p2.armed && w.p2.safe); w.tick(4); w.ends(); at(w, w.p1, 0, 220, -1000); w.tick(6); check('done', w.result() === 1); free(w); clean(w); }
  { const w = start({ early: 1 }), t = w.new(); w.plays(t, 'rope'); at(w, w.p1, 0, 90, 0); at(w, w.p2, 4000, 0, 0); w.begins(); w.take(t); check('(the level begins here, he has no place yet)', w.p2.f.has('cw3_held')); w.tick(1); check('a start point at the rope: he is put there, free', !w.p2.f.has('cw3_held') && !w.p2.frozen && Math.abs(w.org(w.p2).v[1] - 90) < 10, text(w.org(w.p2))); w.tick(8); w.ends(); at(w, w.p1, 0, 220, -1000); w.tick(5); check('done', w.result() === 1); free(w); clean(w); }
  { const w = start(), t = w.new(); w.plays(t, 'rope'); t.f.set('start', 'done'); w.begins(); w.tick(8.9); w.ends(); at(w, w.p1, 0, 220, -1000); at(w, w.p2, 0, 20, 0); w.take(t); w.tick(4.9); check('player one was done before the call: five seconds, in case he only begins', !w.p2.link); w.tick(1); check('then he goes', !!w.p2.link); w.tick(10); check('done', w.result() === 1); free(w); clean(w); }
  { const w = start(), t = w.new(); w.plays(t, 'rope'); t.f.set('start', 'now'); w.take(t); w.tick(0.5); check('"now" waits for nobody', !!w.p2.link && !w.p1.link); w.tick(10); check('player one stayed at the top and is far from there: back to him', w.result() === 0 && near(w), text(w.org(w.p2))); free(w); clean(w); }
});

scene('Player one leaves', () => {
  { const w = start(), t = w.new(); w.plays(t, 'rope'); w.begins(); w.take(t); w.tick(6); w.ends(); at(w, w.p1, 0, 300, -1000); w.tick(0.5); check('(player two is on the rope)', !!w.p2.link); w.hurt(w.p1); w.tick(0.3); check('player one is shot down meanwhile: player two is with him and can help', w.down(w.p1) && w.result() === 0 && near(w), text(w.org(w.p2))); free(w); clean(w); }
  { const w = start(), t = w.new(); w.plays(t, 'rope'); w.begins(); w.take(t); w.tick(8); w.ends(); at(w, w.p1, 0, 5000, -1000); w.tick(5); check('he has run far ahead: player two is put beside him at the end', w.result() === 0 && near(w), text(w.org(w.p2))); free(w); clean(w); }
  { const w = start(), t = w.new(); w.plays(t, 'rope'); w.begins(); w.take(t); w.tick(8); w.ends(); const next = new Obj('script_model'); next.f.set('origin', V(0, 6000, -1000)); w.engine.playerlinktoblend(w.p1, next); w.level.f.set('player_arms', next); w.tick(5);
    check('he is in his next scene when player two lands: player two shares it', w.result() === 0 && w.p2.link === next && w.p2.f.get('cw3_ride') === 'scene' && w.p2.frozen, `${w.result()} ${w.p2.f.get('cw3_ride')}`); w.engine.unlink(w.p1); w.tick(1); check('and stands beside him after it', near(w) && !w.p2.link); free(w); clean(w); }
  { const w = start(), t = w.new(); w.plays(t, 'rope'); t.f.set('start', 'done'); w.begins(); w.take(t); w.tick(9); w.ends(); at(w, w.p1, 0, 300, -1000); w.hurt(w.p1); w.tick(0.6); check('player one is shot down at the bottom', w.down(w.p1)); check('player two is with him at once and can help', w.result() === 0 && near(w), text(w.org(w.p2))); free(w); clean(w); }
  { const w = start(), t = w.new(); w.plays(t, 'rope'); t.f.set('limit', 3); w.begins(); w.take(t); w.tick(5); w.ends(); at(w, w.p1, 0, 300, -500); w.tick(3); check('his time is over while player one is in the air: he hangs on, safe', w.p2.link && w.p2.safe && !w.result()); w.floor = p => (p.v[1] > 100 ? -500 : 0); w.tick(3); check('beside him when he has landed', near(w) && w.result() === 0, text(w.org(w.p2))); free(w); clean(w); }
  { const w = start(), t = w.new(); w.plays(t, 'rope'); t.f.set('start', 'key'); w.begins(); w.take(t); w.tick(121); check('he rides on for ever: after two minutes player two is taken along', w.result() === 0 && w.p2.link, w.result()); w.tick(1); check('with him', d(w.org(w.p1), w.org(w.p2)) < 1); clean(w); }
});

scene('The mission goes on, fails or begins again', () => {
  const half = more => { const w = start(), t = w.new(); w.plays(t, 'rope'); for (const [k, v] of Object.entries(more || {})) t.f.set(k, v); w.begins(); w.take(t); w.tick(5); return w; };
  { const w = half({ until: 'gate_closes' }); check('(he is on the rope)', w.p2.link && w.p2.link !== w.rig); w.start('common_scripts/utility', 'flag_init', w.level, ['gate_closes']); w.tick(0.2); check('a flag that is not raised changes nothing', !!w.p2.link); w.ends(); at(w, w.p1, 0, 300, -1000); w.start('common_scripts/utility', 'flag_set', w.level, ['gate_closes']); w.tick(0.3); check('the mission can\'t wait: beside player one', w.result() === 0 && near(w)); free(w); clean(w); }
  { const w = half(); w.ends(); at(w, w.p1, 0, 300, -1000); w.turn.f.set('stop', 1); w.tick(0.3); check('turn.stop does the same', w.result() === 0 && near(w)); free(w); clean(w); }
  { const w = half({ limit: 4 }); w.ends(); at(w, w.p1, 0, 300, -1000); w.tick(3.5); check('a limit of his own', w.result() === 0 && near(w)); free(w); clean(w); }
  { const w = half(); w.ends(); at(w, w.p1, 0, 300, -1000); w.engine.delete(w.p2.link); w.tick(0.3); check('somebody takes his hands away: beside player one', w.result() === 0 && near(w)); free(w); clean(w); }
  { // the restart in the middle
    const w = half(), arms = w.p2.link; w.start('maps/_utility', 'missionfailedwrapper', w.level); w.tick(1); check('the mission fails: one restart for both', w.facts.filter(x => x === 'missionfailed').length === 1, w.facts.filter(x => x === 'missionfailed').length);
    check('while it fades he stays on the rope, safe', w.p2.link === arms && w.p2.safe && w.p2.frozen); w.tick(3); check('then everything is taken away', !w.ours().length && !w.level.f.has('cw3_turn') && w.result() === 0); clean(w);
    const again = start(), t = again.new(); again.plays(t, 'rope'); again.begins(); again.take(t); again.tick(8); again.ends(); at(again, again.p1, 0, 220, -1000); again.tick(5); check('after the restart it works again', again.result() === 1); free(again); clean(again);
  }
  { const w = start(), t = w.new(); w.plays(t, 'rope'); w.begins(); w.take(t); w.tick(1); w.start('maps/_utility', 'missionfailedwrapper', w.level); w.tick(4); check('it fails before his turn: nothing is left', !w.ours().length && !w.level.f.has('cw3_turn')); clean(w); }
  { // the thread that called it ends with the mission's part it belongs to
    const w = start(), t = w.new(); w.plays(t, 'rope'); w.begins(); w.take(t); w.tick(5); w.threads.delete(w.caller); w.caller.dead = 1; w.tick(3); w.ends(); at(w, w.p1, 0, 220, -1000); w.tick(5); check('the caller is gone: it still comes to its end', w.result() === 1); free(w); clean(w); }
  { const w = half(), t = w.turn, u = w.new(); w.plays(u, 'rope'); w.ends(); at(w, w.p1, 0, 90, 0); w.begins(); w.take(u); w.tick(0.5); check('the next turn ends the first', t.f.get('result') === 0 && !w.result()); w.tick(8.4); w.ends(); at(w, w.p1, 0, 220, -1000); w.tick(5); check('and comes to its own end', w.result() === 1); free(w); clean(w); }
});

scene('It can\'t work: as without it', () => {
  for (const [what, make] of [['an animation that this mission does not have', w => { const t = w.new(); w.plays(t, 'no_such_scene'); return t; }], ['arms that it does not have', w => { const t = w.new('nobody'); w.plays(t, 'rope'); return t; }], ['no animation', w => w.new()], ['no place', w => { w.spot = undefined; const t = w.new(); w.plays(t, 'rope'); return t; }]]) {
    const w = start(), place = w.spot, t = make(w); w.spot = place; const rig = w.begins(); w.level.f.set('player_arms', rig); w.take(t); check(what + ': says no at once', w.result() === 0 && w.caller.result === 0 && w.log.some(l => /no own turn/.test(l)), w.log.at(-1)); w.tick(1); check('player two shares player one\'s scene', w.p2.link === rig && w.p2.f.get('cw3_ride') === 'scene'); clean(w);
  }
  const w = start(), t = w.new(); w.plays(t, 'rope'); t.f.set('with', list(['no_such_legs'])); w.ask(TURN, 'seen_as', t, 'soldier', 'no_such_scene'); w.p2.f.set('cw3_body', 'body_pmc'); w.begins(); w.take(t); w.tick(8); w.ends(); at(w, w.p1, 0, 220, -1000); w.tick(5); check('only the extras are missing: he goes without them, seen as himself', w.result() === 1 && w.log.some(l => /no model no_such_legs/.test(l)) && w.log.some(l => /has no scene/.test(l))); free(w); clean(w);
});

scene('On something that moves', () => {
  const w = start(), boat = new Obj('script_vehicle'); boat.f.set('origin', V(0, 90, 0)); boat.f.set('angles', V(0, 0, 0)); w.floor = () => 0; w.act('player_rig', 'board', { seconds: 3, from: [0, 0, 0], to: [0, 60, 0] }); const place = w.spot; w.spot = boat; const t = w.new(); w.spot = place; w.plays(t, 'board'); t.f.set('moves', 1); t.f.set('start', 'now');
  w.take(t); let gap = 0; for (let i = 1; i <= 80; i++) { boat.f.set('origin', V(i * 10, 90, 0)); w.tick(0.05); if (w.p2.link && i > 20) gap = Math.max(gap, Math.abs(w.org(w.p2).v[0] - i * 10)); } at(w, w.p1, 780, 200, 0); w.tick(0.5);
  check('he stays on it', gap < 15, gap); check('done', w.result() === 1, text(w.org(w.p2))); free(w); clean(w);
});

scene('The example in docs/SCRIPTS.md', () => {
  const doc = fs.readFileSync(path.join(__dirname, '../../docs/SCRIPTS.md'), 'utf8').replace(/\r\n/g, '\n'), code = [...doc.matchAll(/```gsc\n([\s\S]*?)```/g)].map(m => m[1]).find(c => /_cw3_turn::take/.test(c)); check('there is one', !!code);
  const w = start(); trees.set('maps/_example', parse(code)); w.act('player_rig', 'rappel_1', { seconds: 5.4, to: [0, 60, 0] }); w.act('player_rig', 'rappel_2', { seconds: 8.9, from: [0, 60, 0], to: [0, 60, -1150] }); w.act('player_legs', 'rappel_1', { seconds: 5.4 }); w.act('rope', 'rappel_1', { seconds: 5.4 }, 'rope'); w.act('carabiner', 'rappel_1', { seconds: 5.4 }, 'hook');
  w.engine.getent = (_, name) => (name === 'player_rappel_node' ? w.spot : undefined); w.start('common_scripts/utility', 'flag_init', w.level, ['player_mount_rappel']); w.start('maps/_example', 'player_two_takes_the_rope', w.level); w.tick(1); check('it waits for the mission', !w.p2.f.has('cw3_turn')); w.start('common_scripts/utility', 'flag_set', w.level, ['player_mount_rappel']); w.tick(0.3); w.begins('player_rig', 'rappel_1'); w.tick(4); check('player two goes', w.p2.link && w.p2.link !== w.rig);
  w.tick(8); w.ends(); at(w, w.p1, 0, 300, -1000); w.tick(8); check('and arrives', !w.p2.link && z(w, w.p2) === -1000 && w.log.some(l => /did it himself/.test(l)), w.log.at(-1)); w.turn = new Obj('struct'); free(w); clean(w);
});

scene('Every call exists in the game', () => { const what = calls([]); check(what, /all exist/.test(what)); });
T.done();
