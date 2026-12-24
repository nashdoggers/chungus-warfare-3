'use strict';
// The colours of the picture, where a mission reads their name from the setting vision_set_current. src/scripts.c lets scripts read it in co-op, all but
// one place: maps/_utility, when a player walks into a zone with colours of its own. The game's own scripts run here. An empty name does nothing (6D480).
const T = require('../standin.js'), { Obj, Arr, V, list, playedGame, check, scene } = T;
T.zones.push('ny_manhattan.ff', 'sp_ny_manhattan.ff', 'dubai.ff', 'sp_dubai.ff');
const CO_OP = 'as in co-op', HIDDEN = 'hidden from every script', OPEN = 'open to every script, as when playing alone';

function painted(reads, script = 'sp_ny_manhattan') {
  const w = playedGame({ script, template: script.replace('sp_', ''), start: 'jammer' }), E = w.engine, read = E.getdvar, seen = p => (_, v) => { if (v) for (const x of p || [w.p1, w.p2]) x.tint = v; };
  E.getdvar = (s, n) => (n !== 'vision_set_current' || reads === CO_OP ? read(s, n) : reads === HIDDEN ? '' : w.dvars.get(n) ?? '');
  E.visionsetnaked = seen(); E.visionsetnakedforplayer = (p, v) => seen([p])(null, v); E.playersetexpfog = (p, near) => { p.fog = near; }; E.setexpfog = (_, near) => { w.p1.fog = w.p2.fog = near; };
  for (const n of ['setblur', 'visionsetthermalforplayer', 'getvehiclenode', 'setweaponhudiconoverride', 'setactionslot', 'allowprone', 'allowcrouch', 'allowstand']) E[n] = () => undefined;
  w.zone = (p, name, time) => w.start('maps/_utility', 'vision_set_fog_changes', p, [name, time]); return w;
}

scene('A zone colours one player', () => { // the door of 15 Broad in Black Tuesday: two zones, both with 2 seconds
  const walk = reads => { const w = painted(reads), { p1, p2 } = w; w.start('maps/createart/ny_manhattan_fog', 'main', w.level); const street = [p2.tint, p2.fog]; w.zone(p2, 'ny_manhattan_15broad', 2); const inside = [p2.tint, p2.fog]; w.zone(p2, 'ny_manhattan', 2); return { street, inside, back: [p2.tint, p2.fog], other: [p1.tint, p1.fog] }; };
  const w = walk(CO_OP); check('inside he has the colours and the fog of the house, the other one those of the street', w.inside[0] === 'ny_manhattan_15broad' && w.inside[1] !== w.street[1] && w.other.join() === w.street.join(), JSON.stringify(w));
  check('back in the street he has those of the street again', w.back.join() === w.street.join(), JSON.stringify(w));
  const bad = walk(OPEN); check('(with a name for that place too he keeps those of the house: the fault that stays_empty in src/scripts.c is there for)', bad.back.join() === bad.inside.join(), JSON.stringify(bad));
});

scene('Black Tuesday: after the drone', () => {
  const flown = (reads, who, shot) => {
    const w = painted(reads), L = w.level.f, p = w[who], audio = new Obj('struct'); audio.f.set('message_handlers', list([])); L.set('_audio', audio); w.start('maps/createart/ny_manhattan_fog', 'main', w.level);
    w.start('maps/ny_manhattan_code_downtown', 'setup_uav', w.level); // (the drone itself is not there: only the colours at its beginning count)
    w.name = L.get('lvl_visionset'); L.set('vision_black', 'black_bw'); p.tint = 'ac130'; w.other = p === w.p1 ? w.p2 : w.p1; w.start('maps/_remotemissile', shot ? 'exitfromcamera_missile' : 'exitfromcamera_uav', p, [p, 0]); w.tick(3); w.tint = p.tint; return w;
  };
  for (const who of ['p1', 'p2']) for (const shot of [0, 1]) {
    const w = flown(CO_OP, who, shot), dark = shot ? 'coup_sunblind' : 'black_bw', old = flown(HIDDEN, who, shot);
    check(`${who} ${shot ? 'fired' : 'left it'}: he sees the street as before`, w.name === 'ny_manhattan' && w.tint === 'ny_manhattan' && w.other.tint === 'ny_manhattan', `${w.name}, ${w.tint}, ${w.other.tint}`);
    check(`(without the name ${shot ? 'the glare of the hit' : 'the black picture'} stays)`, old.name === '' && old.tint === dark, `${old.name}, ${old.tint}`);
  }
});

scene('Dust to Dust: the flash in the restaurant', () => { // here the mod's own mend goes back to the colours as well
  const w = painted(CO_OP, 'sp_dubai'); w.zone(w.level, 'dubai_restaurant', 0); w.start('maps/dubai_fx', 'restaurant_explode_postfx', w.level); check('it flashes', w.p1.tint === 'dubai_restaurant_explosion_flash'); w.tick(0.4); check('and is over for both', w.p1.tint === 'dubai_restaurant' && w.p2.tint === 'dubai_restaurant', w.p2.tint);
});
T.done();
