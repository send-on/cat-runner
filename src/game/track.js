import { rng, clamp, lerp } from '../core/math.js'; import { OBST, TOP } from '../world/props.js'; import { layDuel, duelFrom } from './duel.js';
// Lays out what is ahead. One lane is always kept open: the generator walks a safe route and builds the trouble around it.
export const LANE = 1.1, FISH_Y = 0.32, RAMP = 2.05;
const LOW = ['crates', 'pots', 'netpile'], UNDER = ['board', 'bench'], WALL = ['stack', 'potwall', 'drums'];
export const speedAt = (s) => 6.4 + 7.2 * (1 - Math.exp(-s / 1500));
export class Track {
  constructor(seed) { this.q = rng(seed); this.s = 26; this.safe = 1; this.obs = []; this.fish = []; this.pow = []; this.busy = [0, 0, 0]; this.id = 1; this.nextPow = 120; this.last = '.'; this.n = 0; this.since = 0; this.duels = []; }
  add(k, lane, s, len, o = {}) { const d = OBST[k]; this.obs.push({ id: this.id++, k, lane, a: s - (len ?? d.d) / 2, b: s + (len ?? d.d) / 2, s, y0: d ? d.y0 : 0, y1: d ? d.y1 : TOP, v: (this.id * 7) % 3, soft: d?.soft, ...o }); return this.obs[this.obs.length - 1]; }
  addFish(lane, s, y = FISH_Y) { this.fish.push({ id: this.id++, lane, s, y, x: (lane - 1) * LANE }); }
  // a train of carts. mv is its speed as a share of the cat's, so it always meets the cat at the same place
  train(lane, s, cars, mv, ramp) { const L = 2.4, G = 0.2, len = cars * (L + G) + (mv ? 1.75 : 0), eff = len / (1 + mv); const o = this.add('train', lane, 0, 0, { a: s, b: s + eff, s, len, cars, mv, y0: 0, y1: TOP, ramp: ramp ? 1 : 0, cv: this.q.int(3) }); if (ramp) this.add('ramp', lane, 0, 0, { a: s - RAMP, b: s, s: s - RAMP / 2, y0: 0, y1: TOP }); this.busy[lane] = s + eff + 0.6; return o; }
  extend(to) { while (this.s < to) this.beat(); }
  beat() {
    if (this.s >= duelFrom(this.duels.length) - 15) { layDuel(this, this.duels.length, speedAt); return; } // the pier belongs to the sweeper
    const q = this.q, s = this.s, v = speedAt(s), hard = clamp((s - 40) / 1500), gap = v * lerp(1.12, 0.74, hard) + 0.8; this.n++; const free = [0, 1, 2].filter((l) => this.busy[l] < s - 0.5); if (!free.includes(this.safe)) this.safe = free.includes(1) ? 1 : free[0];
    // next safe lane: stay, or step to a neighbour that is open now and stays open
    const near = [this.safe - 1, this.safe, this.safe + 1].filter((l) => l >= 0 && l < 3 && free.includes(l)); let to = q() < 0.42 ? this.safe : q.pick(near); const r = q();
    if (r < 0.20 + hard * 0.12 && free.length > 1 && s > 70) { // carts
      const other = free.filter((l) => l !== to), two = other.length > 1 && q() < 0.25 + hard * 0.35; for (const l of two ? other : [q.pick(other)]) { const cars = 1 + q.int(3), mv = q() < 0.35 + hard * 0.2 && s > 160 ? 0.55 : 0, ramp = !mv && q() < 0.55; const st = s + (ramp ? RAMP : 0) + (two ? q.range(0, 1.5) : 0), t = this.train(l, st, cars, mv, ramp); if (ramp) { const n = Math.floor((t.len - 0.6) / 0.75); for (let i = 0; i < n; i++) this.addFish(l, st + 0.5 + i * 0.75, TOP + FISH_Y); if (cars > 1 && q() < 0.5) this.power(l, st + t.len - 0.8, TOP + 0.42); } } this.line(to, s + 0.5, 3 + q.int(3)); this.last = '.'; this.s += gap * (two ? 1.15 : 1.05); this.safe = to; return;
    }
    const blocks = [0, 1, 2].map((l) => (free.includes(l) ? '.' : 'T')); let act = '.'; const p = q();
    if (p < 0.30 + hard * 0.3) act = this.last === 'L' || this.last === 'U' ? q.pick(['L', '.', 'U']) : q.pick(['L', 'U', 'C', 'L']); blocks[to] = act; const dens = 0.42 + hard * 0.42; for (const l of free) if (l !== to && q() < dens) blocks[l] = q() < 0.5 + hard * 0.2 ? 'W' : q.pick(['L', 'U', 'C']);
    if (blocks.every((b) => b === '.')) blocks[q.pick(free)] = q.pick(['W', 'L', 'U']); if (s < 60 && blocks[to] !== '.' && this.n < 3) blocks[to] = '.';
    blocks.forEach((b, l) => { if (b === '.' || b === 'T') return; const k = b === 'L' ? q.pick(LOW) : b === 'U' ? q.pick(UNDER) : b === 'C' ? 'chain' : q.pick(WALL); this.add(k, l, s + (b === 'W' ? q.range(-0.2, 0.3) : 0)); });
    if (blocks[to] === 'L' || blocks[to] === 'C') { if (q() < 0.6) this.arc(to, s, v); } else if (blocks[to] === 'U') { if (q() < 0.5) for (let i = -1; i <= 1; i++) this.addFish(to, s + i * 0.55, 0.13); } else if (q() < 0.62) this.line(to, s - 0.8, 4 + q.int(4));
    if (s > this.nextPow && blocks[to] === '.') { this.power(to, s + gap * 0.42, 0.42); this.nextPow = s + q.range(170, 280); }
    this.last = act; this.s += gap * (act === 'L' && hard > 0.4 ? 1.12 : 1); this.safe = to;
  }
  line(l, s, n) { for (let i = 0; i < n; i++) this.addFish(l, s + i * 0.72); }
  arc(l, s, v) { const T = 0.62, n = 5; for (let i = 0; i < n; i++) { const u = (i + 0.5) / n - 0.5; this.addFish(l, s + u * v * T * 0.95, FISH_Y + 0.62 * (1 - 4 * u * u)); } }
  power(l, s, y) { this.pow.push({ id: this.id++, lane: l, s, y, k: this.q.pick(['net', 'nip', 'feather', 'ring', 'net', 'nip']) }); }
  prune(s) { const f = (o) => (o.b ?? o.s) > s - 9; if (this.obs.length && !f(this.obs[0])) this.obs = this.obs.filter(f); while (this.fish.length && this.fish[0].s < s - 4) this.fish.shift(); if (this.pow.length && this.pow[0].s < s - 6) this.pow.shift(); }
}
