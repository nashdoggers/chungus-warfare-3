'use strict';
// The stops of a tour (tools/pair.js): how they are written, what each has to show, and the verdict about it from what our scripts said
// about player two. "Both alive, moved and shot" alone proves nothing: in run 21-03-08 player two fell 398 times and passed.
// Tests: node tools/test.js
const fs = require('fs'), path = require('path');
const read = f => { try { return fs.readFileSync(f, 'latin1'); } catch { return ''; } };

// ---------------------------------------------------------------- the words for a stop
// The campaign's maps as the game calls them, from src/missions.h. "warlord" is "sp_warlord": with the short name a run waited 10 minutes for it.
const MAPS = new Set([...read(path.join(__dirname, '..', 'src', 'missions.h')).matchAll(/^ +\{"(\w+)", "/gm)].map(m => m[1]));
const mapNamed = word => (!MAPS.has(word) && MAPS.has('sp_' + word) ? 'sp_' + word : word);

// "map", "map: start point" or "map:*" (every start point: startsOf(map) names them), then perhaps "@2.5", the minutes to play there.
// expects: the texts of the --expect behind word number i.
function stopsFrom(words, expects = {}, startsOf = () => []) {
  return words.flatMap((word, i) => {
    const m = /^\s*(\w+)\s*(?::\s*([^@]*?)\s*)?(?:@\s*(\S*)\s*)?$/.exec(word);
    if (!m) throw new Error(`"${word}" is not "map" or "map: start point", with "@2.5" behind it for the minutes`);
    const typed = m[1].toLowerCase(), map = typed === 'prologue' ? 'sp_intro' : mapNamed(typed), start = (m[2] || '').toLowerCase(), more = {};
    if (typed === 'prologue') more.typed = typed; // the same map as Persona Non Grata, asked for by its title
    if (m[3] !== undefined) {
      more.minutes = /^\d+(\.\d+)?$/.test(m[3]) ? +m[3] : 0;
      if (!(more.minutes > 0 && more.minutes <= 60)) throw new Error(`"${word}": "@${m[3]}" is no number of minutes (up to 60)`);
    }
    if (expects[i]) more.expect = expects[i];
    if (start !== '*') return [{ map, start, ...more }];
    const all = startsOf(map);
    if (!all.length) throw new Error('no start points found for ' + map);
    return all.map(s => ({ map, start: s, ...more }));
  });
}
const nameOf = stop => (stop.typed || stop.map) + (stop.start ? ': ' + stop.start : '');

// A short name for the pictures of stop number i. Windows takes no path of 260 characters or more, and the name of "sp_ny_manhattan:
// manhattan skip briefing" made one: all its pictures were lost (run 21-03-08). The number keeps the name unique; words that the
// mission's name has already are left out. room: how long it may be.
function pictureName(i, stop, room = 34) {
  const map = (stop.typed || stop.map).replace(/^sp_/, ''), words = stop.start.split(/[^a-z0-9]+/i).filter(w => w && !map.split('_').includes(w));
  return [String(i + 1).padStart(2, '0'), map, ...words].join('-').slice(0, room).replace(/-+$/, '');
}

// ---------------------------------------------------------------- what a stop has to show
// The stops with an own turn or part for player two. expect: what our scripts have to say there, the beginning first. minutes: how long to
// play without "@" and --minutes; 1.2 were too few for payback, castle and harbor (OBSERVED, run 21-03-08), the numbers here are a GUESS.
// tied: both are held in a scene, so nobody has to walk or shoot (OBSERVED, run 20-52-01: 0 units each).
const TURN = ['his own turn begins', 'did it himself'], HIND = ['sits in the helicopter', 'the last helicopter is hit', 'is in the last scene'];
const NAMED = 'the test player shoots at a helicopter only when a test script names it (cw3_pilot_shoot)', KNOWN = {
  'prologue': { expect: ['is Price beside the stretcher'], minutes: 1.1, tied: true }, // one film of 70 seconds
  'sp_payback: s2_rappel': { expect: TURN, minutes: 3 },
  'sp_berlin: rappel': { expect: TURN, minutes: 2, how: 'he has to press use at the rope, the test player does not do that by himself' },
  'rescue_2: cavern_top_rappel': { expect: TURN, minutes: 1.5 },
  'castle: into_wet_wall': { expect: TURN, minutes: 3 },
  // On the sled they carry no gun, so nobody walks or shoots.
  'sp_ny_harbor: rendezvous_with_seals': { expect: ['on his own sled'], minutes: 2.7, tied: true },
  'sp_ny_harbor: plant_mine_on_sub': { expect: ['on his own sled', 'on the submarine'], minutes: 2.6, tied: true },
  'sp_ny_harbor: bridge_breach': { expect: TURN, minutes: 3 },
  'sp_ny_harbor: escape_on_zodiacs': { expect: ['sits in the boat', 'pilot: the boat is on the last part of its route'], minutes: 2.5, tied: true }, // the driver has no gun
  'sp_dubai: finale_crash_site': { expect: ["is in Yuri's place", 'is shot'], minutes: 3.5, tied: true },
  'sp_dubai: restaurant_destruction': { expect: ['is Yuri now', 'pulled himself free'], minutes: 2, tied: true },
  // Player one has the gun of the door there: it uses no bullets, so he counts as one who never shot.
  'sp_ny_manhattan: hind ride': { expect: HIND, minutes: 5, tied: true, how: NAMED },
  'sp_ny_manhattan: hind finale': { expect: HIND, minutes: 3, tied: true, how: NAMED },
  // Nobody has a gun in the home video. It ends by itself after 61 s, so the end picture has to come before that.
  'innocent: innocent': { expect: ['walks along with a camera of his own', 'joined a flight'], minutes: 0.6, tied: true },
  'innocent: west_ending_stairs': { expect: ['walks along with a camera of his own', 'joined a flight'], minutes: 5, tied: true, how: 'needs --script local/turns/innocent.gsc' },
};
const known = stop => KNOWN[nameOf(stop)] || {};
const minutesAt = (stop, given) => stop.minutes || given || known(stop).minutes || 1;

// ---------------------------------------------------------------- script errors that are the game's own
// A script error is a failure. Only these exact lines are not: they come from a script and values of the game that we do not touch, stop
// nothing, and change nothing a player would see otherwise. One line belongs here only with that reason; another number in it counts again.
const OWN_ERRORS = [{
  error: '_func_015e( 3000, 0, 0.4, 0.4, 0.4, 0, 2 ) in 969::_id_4785 +0xe2',
  // OBSERVED (code at 152DB0, the scripts, run 22-33-42 at "stock exchange"): setexpfog wants a halfway distance above 0. The mission takes it
  // from the setting scr_fog_exp_halfplane, which this program does not have in single player either, so it is 0. Our log names settings that
  // co-op hides from scripts, this one is not among them. Only this call is skipped, the loop goes on, nothing waits for it.
  why: 'Black Tuesday, stock exchange: with little smoke in the hall the mission sets a fog that would not be visible anyway; the fog stays as it is',
}];
const errorOf = line => (/script error: (.*?)\s*$/.exec(line) || [])[1], ownError = line => OWN_ERRORS.find(e => e.error === errorOf(line));
// The first line that counts as a script error or worse.
const errorIn = lines => lines.find(l => /script error: |game error, code|script stop/i.test(l) && !ownError(l));
// "script errors A/B" for the table, from the status of both PCs ("5 in 2 places: 3 x ...; 2 x ..."). A line cut off there counts.
function errorsText(statuses) {
  const number = (text, re) => +(re.exec(text) || ['0'])[0], own = statuses.map((s = '') => OWN_ERRORS.reduce((n, e) => {
    const at = s.indexOf(' x ' + e.error);
    return at < 0 ? n : n + number(s.slice(0, at), /\d+$/);
  }, 0));
  return statuses.map((s = '', i) => number(s, /^\d+/) - own[i]).join('/') + (own.some(Boolean) ? ` (and ${own.join('/')} of the game's own)` : '');
}

// ---------------------------------------------------------------- what our scripts said about player two
// The lines "script: player two: ..." sorted by what they mean for him. The words are those of content/src/maps/_cw3*.gsc; tools/test.js
// fails when one of them stands in no script any more.
const SAID = {
  turn: { what: 'own turn or part began', words: ['his own turn begins', 'on his own sled', 'is Yuri now', "is in Yuri's place", 'is the second sniper', 'is the second gunner', 'is the escort', 'with a camera of his own'] },
  himself: { what: 'did it himself', words: ['did it himself', 'turned the second key', 'pulled himself free', 'shoots first', 'gets up by himself'] },
  along: { what: 'taken along', words: ['own turn cut short', 'no own turn', 'key turned by itself', 'no second key', 'brought along', 'fetched to the roof', 'went too far', 'was too far', "back on player one's sled", 'flies along', 'slides with player one', 'turns with the truck'] },
  scene: { what: "joined player one's scene", words: ['joined a '] },
  fell: { what: 'fell', words: ['fell'] },
};
const NO_NEWS = /^(script \w+ runs in |the file of this mission has run|level loaded, |has \d+ guns|next to player one, |end of a )/;
const NOT_HIMSELF = /own turn|turned by itself|no second key/; // of "taken along": he was meant to do it himself

const spoken = lines => lines.flatMap(l => {
  const m = /^(\d\S+ \d\S+)?.*?script: player two: (.*?)\s*$/.exec(l);
  return m ? [{ at: Date.parse(String(m[1]).replace(' ', 'T')) || 0, text: m[2] }] : [];
});
function sorted(said) {
  const o = { also: [] };
  for (const k in SAID) o[k] = [];
  for (const { text } of said) {
    const k = Object.keys(SAID).find(k => SAID[k].words.some(w => text.includes(w)));
    if (k) o[k].push(text); else if (!NO_NEWS.test(text)) o.also.push(text);
  }
  return o;
}

// The same text so often in so many ms: something goes round in circles. Numbers in it may differ. Gives the worst one, or null.
// MANY is a failure. SLOW is a LOOK: the most in recorded runs without such a circle was 5 a minute, in a mission that failed again and again.
const MANY = { times: 6, within: 10000 }, SLOW = { times: 6, within: 60000 };
function repeated(said, limit = MANY) {
  const by = new Map();
  for (const s of said) { const k = s.text.replace(/-?\d+(\.\d+)?/g, '#'); if (!by.has(k)) by.set(k, []); by.get(k).push(s); }
  let worst = null;
  for (const all of by.values()) {
    let most = 0;
    for (let i = 0, j = 0; i < all.length; i++) { while (all[i].at - all[j].at > limit.within) j++; most = Math.max(most, i - j + 1); }
    if (most >= limit.times && (!worst || all.length > worst.times)) worst = { text: all[0].text, times: all.length, seconds: Math.round((all.at(-1).at - all[0].at) / 1000) };
  }
  return worst && { ...worst, what: `player two: "${worst.text}" ${worst.times} times in ${worst.seconds} s` };
}

// ---------------------------------------------------------------- the verdict
// About one stop: row.result = FAILED, not reached (what it has to show was never said), LOOK or passed. row has first (what went wrong
// first, '' if nothing did), looks (what somebody should look at) and minutes (how long it was played). a, b: the log lines of both PCs.
function judge(row, stop, a, b = []) {
  const said = spoken(a), other = spoken(b), two = sorted(said), circle = repeated(said), often = !circle && repeated(said, SLOW), name = nameOf(stop), { expect = [], how } = known(stop);
  const look = t => { if (!row.looks.includes(t)) row.looks.push(t); };
  row.said = two;
  row.want = [...expect, ...(stop.expect || [])].map(text => ({ text, there: a.some(l => l.includes(text) && !/\] command: /.test(l)) }));
  const missing = row.want.filter(w => !w.there), cut = two.along.filter(t => t.includes('own turn')).pop();
  if (!row.first && circle) row.first = circle.what;
  if (!row.first && expect.length && missing.length && row.want[0].there && cut) row.first = 'player two: ' + cut; // it began and went wrong
  if (often) look(often.what); else if (two.fell.length > 2 && !circle) look(`player two fell ${two.fell.length} times`);
  for (const t of two.along) if (NOT_HIMSELF.test(t)) look('player two: ' + t);
  // Both PCs play the same steps, so their scripts say the same. At the end one of them may be a line behind.
  const i = said.slice(0, other.length).findIndex((s, k) => s.text !== other[k].text);
  if (i >= 0) look(`the two PCs say different things about player two: A "${said[i].text}", B "${other[i].text}"`);
  row.own = OWN_ERRORS.filter(e => [...a, ...b].some(l => ownError(l) === e));
  row.missing = missing.length ? [`"${missing[0].text}" was never said${missing[0] === row.want[0] ? '' : ', the beginning was'}`, how, row.minutes && `${row.minutes} minutes were played, "${name} @${Math.ceil(row.minutes * 2)}" gives it more`].filter(Boolean).join('; ') : '';
  row.result = row.first ? 'FAILED' : missing.length ? 'not reached' : row.looks.length ? 'LOOK' : 'passed';
  return row;
}

const HEAD = ['stop', 'result', 'loaded', 'start', 'alive', 'moved', 'shot', 'errors', 'restarts', 'sync', 'first', 'picture'], NAMES = { errors: 'script errors A/B', first: 'first failure' };
const lineOf = cells => '| ' + cells.join(' | ') + ' |';
function counted(texts) { // "3 x a; b"
  const by = new Map();
  for (const t of texts) by.set(t, (by.get(t) || 0) + 1);
  const all = [...by].map(([t, n]) => (n > 1 ? n + ' x ' : '') + t);
  return all.slice(0, 8).join('; ') + (all.length > 8 ? `; and ${all.length - 8} more` : '');
}
// The table of a tour, under it for each stop what our scripts said, and what somebody should look at. unseen: the stops nobody got to.
function tourReport(rows, unseen = []) {
  const count = r => rows.filter(x => x.result === r).length, good = count('passed') + count('LOOK'), bad = count('FAILED') + unseen.length, never = count('not reached');
  const looks = rows.flatMap(r => r.looks.map(l => `LOOK  ${r.stop}: ${l}`)), out = [''], item = (what, text) => out.push(`  ${what.padEnd(26)}${text}`);
  out.push(lineOf(HEAD.map(h => NAMES[h] || h)), '|' + HEAD.map(() => '---').join('|') + '|');
  for (const r of rows) out.push(lineOf(HEAD.map(h => String(r[h] === '' || r[h] === undefined ? '-' : r[h]).replace(/\|/g, '/'))));
  if (unseen.length) out.push('Never got a turn: ' + unseen.join(', '));
  out.push('', 'What our scripts said about player two:');
  for (const r of rows) {
    out.push(`${r.stop}: ${[r.result, r.first || r.missing].filter(Boolean).join(', ')}`);
    for (const w of r.want || []) item('has to be said', `"${w.text}": ${w.there ? 'yes' : 'NO'}`);
    for (const k in SAID) item(SAID[k].what, counted((r.said || {})[k] || []) || 'no');
    if (r.said && r.said.also.length) item('also', counted(r.said.also));
    for (const e of r.own || []) item("the game's own error", `${e.error}: ${e.why}`);
  }
  if (looks.length) out.push('', ...looks);
  const why = [`${good} of ${rows.length + unseen.length} stops passed`, bad && `${bad} failed`, never && `${never} did not get to what they have to show`].filter(Boolean).join(', ');
  return { text: out.join('\n'), verdict: bad ? 'FAILED' : never ? 'NOT REACHED' : 'PASSED', why, looks: looks.length };
}

// ---------------------------------------------------------------- a finished tour judged once more
// From the folder of the run: the table it wrote then, and both logs. more: stops with an --expect of their own.
function tourAgain(dir, more = []) {
  const report = read(path.join(dir, 'verdict.txt')), cells = l => l.slice(2, -2).split(' | '), lines = report.split(/\r?\n/).filter(l => /^\| /.test(l));
  if (lines.length < 2) throw new Error('no table of a tour in ' + path.join(dir, 'verdict.txt'));
  const head = cells(lines[0]).map(h => Object.keys(NAMES).find(k => NAMES[k] === h) || h), A = stretches(read(path.join(dir, 'A.log'))), B = stretches(read(path.join(dir, 'B.log')));
  const odd = more.find(m => !lines.slice(1).some(l => cells(l)[0] === nameOf(m))); if (odd) throw new Error(`no stop "${nameOf(odd)}" in this run`);
  let k = 0;
  const rows = lines.slice(1).map(line => {
    const row = { looks: [] };
    cells(line).forEach((v, i) => { row[head[i]] = v === '-' ? '' : v; });
    const stop = { ...stopsFrom([row.stop])[0], ...more.find(m => nameOf(m) === row.stop) }, begin = `both players start ${stop.map}${stop.typed ? ' (prologue)' : ''}, start point "${stop.start}"`;
    if (known(stop).tied && /^not both (moved|shot)$/.test(row.first)) row.first = '';
    const look = t => { if (!row.looks.includes(t)) row.looks.push(t); }; // the report of today says it twice: when it happened, and at the end
    for (const m of report.matchAll(/no picture "([^"]+)": (.*)/g)) if (m[1].startsWith(row.picture + '-')) look(m[0].slice(0, 200));
    for (const l of report.split(/\r?\n/)) { const m = /^\+\d+s (.*): warning, only the check number parted, nothing else \([AB]: (.*)\)$/.exec(l); if (m && m[1] === row.stop) look(`only the check number parted (${m[2]})`); }
    const at = A.findIndex((l, i) => i >= k && l[0].includes(begin));
    if (at < 0) return judge(row, stop, []);
    k = at + 1;
    const a = A[at], b = A.length === B.length ? B[at] : [];
    if (ownError(row.first)) { // it hid what came after it: the run writes down only the first failure, the rest stands in the table
      const n = errorIn(a) ? 'A' : 'B', bad = errorIn(a) || errorIn(b), over = a.find(l => /player two: over: /.test(l)), not = k => /^(no|only)/.test(row[k]), equal = /(\d+)\/(\d+)$/.exec(row.sync);
      row.first = bad ? `${n}: ${bad.replace(/^.*?(script error: |game error)/, '$1').slice(0, 140)}` : over ? 'restart, ' + over.replace(/^.*?over: /, '') : not('sync') || equal && equal[2] - equal[1] > 8 ? 'the PCs differ: ' + row.sync
        : !row.loaded ? 'not loaded' : not('alive') ? 'not both alive at the end' : not('moved') && !known(stop).tied ? 'not both moved' : not('shot') && !known(stop).tied ? 'not both shot' : '';
    }
    return judge(row, stop, a, b);
  });
  const unseen = /^(?:Not reached|Never got a turn): (.*)$/m.exec(report);
  return tourReport(rows, unseen ? unseen[1].split(', ') : []);
}
// A log cut into stops: each from the line with which both start a mission until they leave it.
function stretches(log) {
  const all = []; let open = false;
  for (const l of log.split(/\r?\n/)) {
    if (/\] launch: both players start /.test(l)) all.push([]), open = true;
    else if (/\] (command: cw3_leave|launch: back at the main menu)/.test(l)) open = false;
    if (open && !/status: /.test(l)) all.at(-1).push(l); // a run does not count the lines of the status either
  }
  return all;
}

// Two players who stand in one another and do not move: the longest time in the last stretch of a pilot.csv, or null. A scene does that too,
// so it is worth a look and no failure. In run 2026-12-24-03-17-52 both hung in one spot for 40 s, and the stop passed.
const IN_ONE_SPOT = 8000;
function inOneSpot(csv) {
  let from = null, last = 0, at = '', best = null; const end = () => { if (from !== null && last - from >= IN_ONE_SPOT && (!best || last - from > best.ms)) best = { ms: last - from, from, at }; from = null; };
  for (const l of csv.slice(Math.max(0, csv.lastIndexOf('map,'))).split(/\r?\n/)) {
    const c = l.split(',').map(Number); if (c.length !== 11 || !c.every(Number.isFinite)) continue; const spot = c.slice(1, 4).map(Math.round).join(' ');
    if (Math.hypot(c[1] - c[6], c[2] - c[7], c[3] - c[8]) >= 1) end(); else { if (from === null || spot !== at) { end(); from = c[0]; at = spot; } last = c[0]; }
  }
  end(); return best;
}
module.exports = { inOneSpot, SLOW, stopsFrom, nameOf, pictureName, minutesAt, KNOWN, known, OWN_ERRORS, ownError, errorIn, errorsText, SAID, spoken, sorted, repeated, judge, tourReport, tourAgain };
