import { startOf, LAP } from './places.js';
// Three small missions at a time. Finish all three and every later run starts with a higher multiplier, for good.
// n: how many. run: all in one run. Kinds without run add up over as many runs as it takes.
const M = (k, n, o = {}) => ({ k, n, ...o }), R = { run: 1 };
const SETS = [
  [M('fish', 50), M('under', 5), M('clear', 8)],
  [M('reach', 1, { at: 'hall' }), M('move', 2), M('dist', 350, R)],
  [M('under', 10), M('fish', 80, R), M('nip', 2)],
  [M('reach', 1, { at: 'yard' }), M('roof', 60), M('fish', 300)],
  [M('dunk', 1), M('smash', 12), M('score', 6000, R)],
  [M('clear', 15, R), M('net', 4), M('fish', 150, R)],
  [M('dist', 700, R), M('under', 12, R), M('move', 8)],
  [M('dunk', 3), M('roof', 60, R), M('power', 12)],
  [M('reach', 1, { at: 'lap' }), M('smash', 40), M('score', 25000, R)],
];
export const TOP_START = SETS.length + 1;
// past the last written set they go on by themselves, a little harder each time
export function setFor(rank) {
  if (rank < SETS.length) return SETS[rank]; const j = rank - SETS.length, h = 1 + Math.min(j, 12) * 0.15, r = (n, s) => Math.round((n * h) / s) * s;
  const A = [M('fish', r(700, 50)), M('under', r(40, 5)), M('clear', r(50, 5)), M('dunk', 2 + Math.min(3, j >> 1)), M('smash', r(50, 5)), M('power', r(15, 1))], B = [M('dist', Math.min(1500, r(800, 100)), R), M('fish', Math.min(300, r(180, 20)), R), M('under', Math.min(20, r(12, 1)), R), M('score', r(30000, 5000), R), M('clear', Math.min(25, r(16, 1)), R)];
  return [A[(j * 2) % 6], A[(j * 2 + 1 + ((j / 3) | 0) % 2 * 2) % 6 === (j * 2) % 6 ? (j * 2 + 1) % 6 : (j * 2 + 1 + ((j / 3) | 0) % 2 * 2) % 6], B[(j * 3) % 5]];
}
const N = (n) => n.toLocaleString('en-US'), S = (n, one, many = one + 's') => `${N(n)} ${n === 1 ? one : many}`;
const X = (n) => (n === 1 ? 'once' : n === 2 ? 'twice' : N(n) + ' times');
const SAY = {
  fish: (m) => `Catch ${N(m.n)} fish`, under: (m) => `Slide under ${S(m.n, 'crate or sign', 'crates or signs')}`, clear: (m) => `Jump over ${S(m.n, 'thing')}`, move: (m) => `Use a special move ${X(m.n)}`, dist: (m) => `Run ${N(m.n)} m`, nip: (m) => `Pick up catnip ${X(m.n)}`, net: (m) => `Pick up the net ${X(m.n)}`, power: (m) => `Pick up ${S(m.n, 'treat')}`,
  roof: (m) => `Run ${N(m.n)} m on top of the carts`, smash: (m) => `Smash ${S(m.n, 'thing')}`, score: (m) => `Score ${N(m.n)}`, dunk: (m) => (m.n === 1 ? 'Trick the sweeper off the pier' : `Trick the sweeper off the pier ${X(m.n)}`), reach: (m) => ({ hall: 'Reach the Fish Hall', yard: 'Reach the Boatyard', lap: 'Reach the Quay again' }[m.at] + ' without a stumble'),
};
export const say = (m) => SAY[m.k](m) + (m.run && m.k !== 'score' ? ' in one run' : '');
const AT = { hall: startOf('hall'), yard: startOf('yard'), lap: LAP };
// Counts one run. have: what each mission had before it.
export class Tally {
  constructor(list, have, done) { this.list = list; this.have = have; this.done = done.slice(); this.c = {}; this.roof = 0; this.s = 0; this.clean = true; }
  bump(k, n = 1) { this.c[k] = (this.c[k] || 0) + n; }
  see(e) { if (e.k === 'fish') this.bump('fish', e.n || 1); else if (e.k === 'spill') this.bump('fish', 3); else if (e.k === 'dunk') { this.bump('dunk'); this.bump('fish', e.n); } else if (e.k === 'under' || e.k === 'clear' || e.k === 'smash' || e.k === 'move') this.bump(e.k); else if (e.k === 'power') { this.bump('power'); this.bump(e.p); } else if (e.k === 'bump' || e.k === 'ringUsed') this.clean = false; }
  now(i) { const m = this.list[i]; if (this.done[i]) return m.n; return Math.min(m.n, Math.floor((m.run || m.k === 'reach' ? 0 : this.have[i]) + (this.c[m.k] || 0))); }
  // looks at the run and names the missions that were finished just now
  tick(r) { if (r.gy > 0.9) this.bump('roof', Math.max(0, r.s - this.s)); this.s = r.s; this.c.dist = r.s; this.c.score = r.score; const o = []; this.list.forEach((m, i) => { if (this.done[i]) return; if (m.k === 'reach' && this.clean && r.s >= AT[m.at]) this.c.reach = 1; if (this.now(i) >= m.n) { this.done[i] = 1; o.push(m); } if (m.k === 'reach') this.c.reach = 0; }); return o; }
}
