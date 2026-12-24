'use strict';
// Two game copies that only exist here: they play the good sample (samples/good.*) step by step, and what is typed into them has its
// effect. For the self-test and the rehearsal. "broken" leaves something out: 'no test script' | 'no checkpoint'.
const fs = require('fs'), path = require('path'), read = f => fs.readFileSync(path.join(__dirname, 'samples', f), 'latin1'), NAMES = ['A', 'B'], T = 41000;
const stamp = '2026-12-23 17:48:30.000 [ 1111] ', time = l => +(/ t=(\d+)$/.exec(l) || [])[1], row = l => +l.split(',')[0];
// What pilot.csv shows after two real deaths (run 2026-12-23-06-42-20): player one is dead and has 0, player two is down and has 4.
const fallen = l => { const c = l.split(','); c[4] = '0'; c[9] = '4'; return c.join(','); };
class TwoCopies {
  constructor(broken = '') {
    this.broken = broken; this.t = 0; this.life = 0; this.dies = 0; this.asked = 0; this.held = false; this.of = {};
    for (const n of NAMES) {
      const l = read(`good.${n}.log.txt`).split('\n').filter(Boolean), csv = read(`good.${n}.csv`), load = l.findIndex(x => x.includes('level 17 starts')), over = l.findIndex(x => /nobody dies: 0/.test(x)), i = csv.lastIndexOf('map,');
      this.of[n] = { places: [l.slice(0, over), l.slice(load)].map(p => p.filter(x => time(x) >= 0)), first: l.filter(x => /saved \(start|level 16 starts/.test(x)), held: l.filter(x => /checkpoint: (saved at|both)/.test(x)), death: l.slice(over + 1, load - 1), start: l[load], rows: [csv.slice(0, i), csv.slice(i)].map(c => c.split('\n').filter(x => /^\d/.test(x))), log: [], csv: ['map,sp_ny_manhattan'], new: [] };
    }
  }
  tell(n, ...lines) { this.of[n].log.push(...lines); this.of[n].new.push(...lines); }
  type(text) { // both copies run it in the same step
    if (text === 'cw3_checkpoint') this.asked = 1;
    if (!(text === 'cw3_god 0' && this.broken !== 'no test script' || text === 'cw3_fail') || this.dies || this.life) return;
    this.dies = this.t; this.low = text !== 'cw3_fail'; for (const n of NAMES) this.tell(n, ...this.of[n].death.slice(0, 2).map(l => l.replace('at 52000 ms, back at 55000 ms', `at ${this.t} ms, back at ${this.t + 3000} ms`)).map(l => text === 'cw3_fail' ? l.replace('player0 died', 'the mission failed') : l));
  }
  step(ms) { // plays on; gives what is new in each log
    const was = this.t, back = this.dies && was + ms >= this.dies + 3000; this.t = back ? T + ms : was + ms; if (back) this.life = 1;
    const from = back ? T - 1 : was, holds = !this.held && !this.life && !this.dies && (this.broken === 'no checkpoint' ? this.asked : this.t >= T + 2000);
    for (const n of NAMES) {
      const g = this.of[n]; if (!was) this.tell(n, ...g.first); if (back) { this.tell(n, ...g.death.slice(n === 'A' ? -2 : -1), g.start, ...(n === 'A' ? [stamp + 'status: sync = ok'] : [])); /* the host says so when he has compared again */ g.csv.push('map,sp_ny_manhattan'); }
      if (!this.dies || back) { this.tell(n, ...g.places[this.life].filter(l => time(l) > from && time(l) <= this.t)); g.csv.push(...g.rows[this.life].filter(l => row(l) > from && row(l) <= this.t)); }
      if (this.t > 1000 && !back) for (let l = g.csv.at(-1); row(l) + 250 < this.t; l = g.csv.at(-1)) g.csv.push(row(l) + 250 + (this.dies && this.low ? fallen(l) : l).slice(l.indexOf(','))); // dead, or the sample is over: they stay where they are
      if (holds) this.tell(n, ...(this.asked ? [stamp + `checkpoint: asked for at ${T} ms: 2`] : []), ...g.held);
    }
    if (holds) this.held = true; if (back) this.dies = 0;
    return Object.fromEntries(NAMES.map(n => [n, this.of[n].new.splice(0)]));
  }
}
module.exports = { TwoCopies, NAMES };
