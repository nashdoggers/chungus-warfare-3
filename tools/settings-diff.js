#!/usr/bin/env node
// Which settings did the mission's scripts read or write on one PC only? For two files sync-settings.csv of the same session,
// which src/sync.c writes on both PCs when their check numbers part.
//   node tools/settings-diff.js <host's sync-settings.csv> <joiner's sync-settings.csv>
//   node tools/settings-diff.js test
// The game adds (v + 1) x 2791 to its check number for each text, and v + 1 stands in the column "adds" (docs/re/LOCKSTEP.md).
// So when the lines of one PC add 99 more than the other's and the check numbers part by 99 x 2791, those lines are the whole cause.
'use strict';
const fs = require('fs');
const STEP = 50, KEPT = 4096, FACTOR = 2791; // as in src/sync.c

// A file has one part for each time it was written: "level 17, written at level time 5750 by the host: time,what,adds,name,value".
// Of each part only whole steps count: the last one was still running, and when the list was full the oldest has lost its beginning.
function parts(text) {
  const out = [];
  let p = null;
  for (const line of text.split(/\r?\n/)) {
    const h = /^level (-?\d+), written at level time (\d+) by the (\w+)/.exec(line);
    if (h) { out.push(p = { level: +h[1], until: +h[2] - STEP, who: h[3], from: 0, calls: new Map(), checks: new Map(), count: 0 }); continue; }
    const m = p && /^(\d+),(step|read|write|read uncounted|write uncounted),(\d+),([^,]*),(.*)$/.exec(line);
    if (!m) continue;
    const time = +m[1];
    if (m[2] === 'step') { p.checks.set(time, parseInt(m[5], 16)); continue; }
    if (!p.count++) p.first = time;
    if (!p.calls.has(time)) p.calls.set(time, []);
    p.calls.get(time).push({ text: `${m[2]} ${m[4]} "${m[5]}"`, adds: +m[3], name: m[4], value: m[5], counted: !/uncounted/.test(m[2]) });
  }
  for (const q of out) if (q.count >= KEPT) q.from = q.first + STEP;
  return out;
}
const covers = (ps, t) => ps.find(p => t >= p.from && t <= p.until);
const callsAt = (ps, t) => covers(ps, t).calls.get(t) || [];
const checkAt = (ps, t) => { const p = ps.find(q => q.checks.has(t)); return p && p.checks.get(t); };

// What only the first list has. The same line can stand there twice. (The recorder cuts long texts, so what a line adds counts too.)
function only(a, b) {
  const left = b.map(c => c.adds + c.text);
  return a.filter(c => { const i = left.indexOf(c.adds + c.text); if (i >= 0) left.splice(i, 1); return i < 0; });
}
const sum = list => list.reduce((n, c) => n + c.adds, 0);
const times = size => { const k = Number(BigInt.asIntN(32, BigInt(size) * 3893323991n)); return Math.abs(k) < 1 << 23 ? `${size} = ${k} x ${FACTOR}` : String(size); }; // 3893323991 x 2791 = 1 in 32 bits

function compare(textA, textB) {
  const A = parts(textA), B = parts(textB), found = [];
  for (const level of new Set(A.map(p => p.level))) {
    const a = A.filter(p => p.level === level), b = B.filter(p => p.level === level);
    if (!b.length) continue;
    const both = [...new Set([...a, ...b].flatMap(p => [...p.calls.keys(), ...p.checks.keys()]))].filter(t => covers(a, t) && covers(b, t)).sort((x, y) => x - y);
    // The check numbers may differ from the start of the level on; what counts is a step that is not like most others.
    const apart = new Map(), often = new Map();
    for (const t of new Set([...a, ...b].flatMap(p => [...p.checks.keys()]))) {
      const x = checkAt(a, t), y = checkAt(b, t);
      if (x !== undefined && y !== undefined) apart.set(t, (x - y) | 0), often.set((x - y) | 0, (often.get((x - y) | 0) || 0) + 1);
    }
    const usual = [...often].sort((x, y) => y[1] - x[1])[0]?.[0] ?? 0;
    const steps = [], unseen = new Map(), who = [a[0].who, b[0].who];
    for (const t of both) {
      const all = [only(callsAt(a, t), callsAt(b, t)), only(callsAt(b, t), callsAt(a, t))], [x, y] = all.map(l => l.filter(c => c.counted));
      // The game does not count what is read inside an object's own code, so the check numbers say nothing about these.
      const names = new Map();
      all.forEach((l, i) => { for (const c of l) if (!c.counted) { if (!names.has(c.name)) names.set(c.name, [[], []]); names.get(c.name)[i].push(`"${c.value}"`); } });
      for (const [name, v] of names) { const k = `${name}: ${v.map((w, i) => `${who[i]} ${w.join(' ') || 'not at all'}`).join(', ')}`; unseen.set(k, (unseen.get(k) || 0) + 1); }
      const jump = t && apart.has(t + STEP) ? (apart.get(t + STEP) - usual) | 0 : null; // it shows at the start of the next step
      if (x.length || y.length || jump) steps.push({ t, a: x, b: y, jump });
    }
    found.push({ level, who, compared: both.length, steps, unseen: [...unseen] });
  }
  return found;
}

function report(found) {
  const out = [];
  if (!found.length) out.push('The two files have no level in common: are they from the same session?');
  for (const l of found) {
    out.push(`Level ${l.level}: ${l.compared} steps that both files cover, ${l.steps.length ? l.steps.length + ' of them different' : 'no difference'}`);
    for (const s of l.steps.slice(0, 20)) {
      out.push(`  ${s.t ? 'level time ' + s.t : 'while loading'}`);
      for (const [mine, other, i] of [[s.a, 'b', 0], [s.b, 'a', 1]]) for (const c of mine) {
        const later = l.steps.find(q => q !== s && q.t && s.t && q[other].some(d => d.text === c.text));
        out.push(`    only the ${l.who[i]}: ${c.text}  adds ${c.adds}${later ? `  (the ${l.who[1 - i]} does it ${Math.abs(later.t - s.t) / 1000} s ${later.t > s.t ? 'later' : 'earlier'})` : ''}`);
      }
      const more = sum(s.a) - sum(s.b);
      if (s.a.length || s.b.length) out.push(more ? `    together: ${Math.abs(more)} more on the ${l.who[more > 0 ? 0 : 1]}` : "    together: the same sum on both");
      if (s.jump) out.push(`    the check numbers part by ${times(s.jump)}: ${Math.imul(more, FACTOR) === s.jump ? 'these lines are the whole cause' : s.a.length || s.b.length ? 'these lines are not the whole cause' : 'not from a setting, but from a player, soldier or vehicle (sync-objects.csv)'}`);
      else if (s.jump === 0) out.push('    the check numbers do not part');
    }
    if (l.steps.length > 20) out.push(`  ... and ${l.steps.length - 20} more steps`);
    if (l.unseen.length) out.push('  read differently where the game does not count it (the check number cannot show these):');
    for (const [k, n] of l.unseen.slice(0, 20)) out.push(`    ${n} x ${k}`);
  }
  return out.join('\n');
}

function test() {
  const assert = require('assert');
  const head = (t, who) => `level 17, written at level time ${t} by the ${who}: time,what,adds,name,value\n`, hex = v => (v >>> 0).toString(16).padStart(8, '0');
  // Both read a setting in each step; the host writes two more in step 500, the joiner the same two in step 600. The joiner's number is
  // set right after each jump, as sync.c does it. The value of one setting has a comma in it.
  const file = (who, at, until, tail = '') => {
    let s = head(until, who) + '0,read,7,start,\n', check = 1000;
    for (let t = 100; t <= until; t += STEP) {
      let seen = check; // a joiner sees the jump first and is set right then
      if (who === 'joiner' && t === 550) seen = check - 99 * FACTOR; else if (who === 'joiner' && t === 650) seen = check + 99 * FACTOR;
      s += `${t},step,0,,${hex(seen)}\n`;
      if (t < until) s += `${t},read,12,g_gravity,800\n${t},read uncounted,0,cg_fov,65\n`;
      if (t === at) s += `${t},write,49,cg_a,0\n${t},write,50,cg_b,1\n`;
      check += 12 * FACTOR + 5; if (t === 500) check += 99 * FACTOR;
    }
    return s + tail;
  };
  let r = compare(file('host', 500, 1000), file('joiner', 600, 900));
  assert.deepStrictEqual(r[0].steps.map(s => [s.t, s.a.length, s.b.length, s.jump]), [[500, 2, 0, 276309], [600, 0, 2, -276309]]);
  let text = report(r);
  assert.match(text, /only the host: write cg_a "0"  adds 49  \(the joiner does it 0.1 s later\)/);
  assert.match(text, /together: 99 more on the host\n    the check numbers part by 276309 = 99 x 2791: these lines are the whole cause/);
  // Inside an object's own code nothing is counted: told apart, not as a cause.
  r = compare(file('host', 0, 1000), file('host', 0, 1000).replace(/cg_fov,65/g, 'cg_fov,80').replace(/by the host/g, 'by the joiner'));
  assert.strictEqual(r[0].steps.length, 0);
  assert.match(report(r), /18 x cg_fov: host "65", joiner "80"/);
  // Equal files; the unfinished last step does not count.
  r = compare(file('host', 500, 1000), file('host', 500, 1000, '1000,write,49,cg_a,0\n').replace(/by the host/g, 'by the joiner'));
  assert.strictEqual(r[0].steps.length, 0);
  // Written twice: the second part covers what the first one did not have yet.
  r = compare(file('host', 500, 520 - 20) + file('host', 500, 1000), file('joiner', 600, 550) + file('joiner', 600, 1000));
  assert.deepStrictEqual(r[0].steps.map(s => s.t), [500, 600]);
  // A jump without another line comes from somebody who stands elsewhere.
  text = report(compare(file('host', 0, 1000), file('joiner', 0, 1000)));
  assert.match(text, /not from a setting, but from a player, soldier or vehicle/);
  // The recorder cuts long texts: two lines that look the same but add different numbers are not the same.
  const cut = (who, adds) => head(200, who) + `50,step,0,,0\n50,read,${adds},cg_long,aaa\n100,step,0,,${hex(adds * FACTOR)}\n150,step,0,,${hex(adds * FACTOR)}\n`;
  assert.deepStrictEqual(compare(cut('host', 30), cut('joiner', 10))[0].steps.filter(s => s.t === 50).map(s => [s.a.length, s.b.length]), [[1, 1]]);
  // A full list: its oldest step is cut and does not count.
  const full = n => head(9000, 'host') + Array.from({ length: KEPT }, (_, i) => `${1000 + STEP * Math.floor((i + n) / 40)},read,1,x,${(i + n) % 40}\n`).join('');
  assert.strictEqual(compare(full(0), full(25))[0].steps.filter(s => s.t < 5000).length, 0);
  // Another level only.
  assert.match(report(compare(file('host', 0, 500), file('joiner', 0, 500).replace(/level 17/g, 'level 18'))), /no level in common/);
  console.log('settings-diff: all tests passed');
}

const [a, b] = process.argv.slice(2);
if (a === 'test') test();
else if (!a || !b) { console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(1, 7).map(l => l.replace(/^\/\/ ?/, '')).join('\n')); process.exitCode = 2; }
else console.log(report(compare(fs.readFileSync(a, 'utf8'), fs.readFileSync(b, 'utf8'))));
