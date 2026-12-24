'use strict';
// Bodies, hands and weapons our mission scripts name: each must be in a level file that is loaded with that mission. A wrong name
// ends the game while it loads, or shows nobody. Opening all level files takes a while, so what was found is kept in local/cache.
const fs = require('fs'), path = require('path'), { check, scene, done, B, game } = require('../standin.js');
const dir = path.join(__dirname, '../src/maps'), keep = path.join(__dirname, '../../local/cache/names.json');
let known = {}; try { known = JSON.parse(fs.readFileSync(keep, 'utf8')); } catch { }
const calls = /(?<![\w])(body|setviewmodel|giveweapon|givemaxammo|switchtoweapon(?:immediate)?|setmodel|attach|precachemodel|precacheitem|magicbullet)\s*\(\s*"([\w+]+)"\s*(?:,\s*"([\w+]+)")?/gi;
const inFile = (file, names) => { // 2: the thing itself, 1: only a pointer to one in another file (",name"), 0: not at all
  const s = fs.statSync(file), key = `${path.basename(file)} ${s.size} ${Math.floor(s.mtimeMs)}`, had = known[key] = known[key] || {}, todo = names.filter(n => had[n] === undefined);
  if (todo.length) {
    const zone = B.readLevel(file);
    for (const n of todo) {
      const b = Buffer.from(n + '\0'); let best = 0;
      for (let i = zone.indexOf(b); i >= 0 && best < 2; i = zone.indexOf(b, i + 1)) { const c = String.fromCharCode(zone[i - 1]); if (c === ',') best = 1; else if (!/[\w/]/.test(c)) best = 2; }
      had[n] = best;
    }
  }
  return had;
};
for (const f of fs.readdirSync(dir).filter(f => /^_cw3_\w+\.gsc$/.test(f) && f !== '_cw3_turn.gsc')) scene(f.slice(5, -4), () => {
  const code = fs.readFileSync(path.join(dir, f), 'utf8').replace(/\/\/[^\n]*/g, ''), m = B.missionOf(game, 'maps/' + f.slice(0, -4));
  const names = [...new Set([...code.matchAll(calls)].flatMap(c => [c[2], c[3]]).filter(Boolean))];
  const files = [...m.zones, 'common.ff'].map(z => B.levelFile(game, z)).filter(Boolean);
  const best = new Map(names.map(n => [n, 0])); for (const file of files) { const todo = names.filter(n => best.get(n) < 2); if (!todo.length) break; const had = inFile(file, todo); for (const n of todo) best.set(n, Math.max(best.get(n), had[n])); }
  const lost = names.filter(n => best.get(n) < 2).map(n => n + (best.get(n) ? ' (only a pointer to another file)' : ''));
  check(`${names.length} names are loaded with the mission`, !lost.length, lost.join(', '));
});
try { fs.mkdirSync(path.dirname(keep), { recursive: true }); fs.writeFileSync(keep, JSON.stringify(known)); } catch { }
done();
