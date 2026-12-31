import { clamp } from '../core/math.js'; import { to64, from64 } from '../net/friends.js';
// A ghost is where the pet was, ten times a second of the run's own clock: how far it got since the last mark (cm), its place across the street with what it was doing, and its height. Three bytes each.
// Places are kept, not buttons, so a ghost looks right even if the rules of a run are tuned later.
const EVERY = 12, CAP = 3000, X0 = -1.3, XS = 2.6 / 63, YS = 0.028; export const START_S = 5; // twelve steps of 1/120 s; five minutes at most
export class Taker {
  constructor() { this.b = new Uint8Array(CAP * 3); this.n = 0; this.i = 0; this.s = START_S; }
  // called once in every step of the rules
  step(r) { if (++this.i % EVERY || this.n >= CAP) return; const k = clamp(Math.round((r.s - this.s) * 100), 0, 255), o = this.n++ * 3, m = r.mode === 'air' ? 2 : r.low ? 1 : 0; this.s += k / 100; this.b[o] = k; this.b[o + 1] = (clamp(Math.round((r.x - X0) / XS), 0, 63) << 2) | m; this.b[o + 2] = clamp(Math.round(r.y / YS), 0, 127) | (r.ab > 0 ? 128 : 0); }
  text() { return to64(this.b.subarray(0, this.n * 3)); }
}
const cat = (a, b, c, d, t) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
export class Ghost {
  constructor(text) { const b = from64(text), n = (this.n = Math.floor(b.length / 3)); this.s = new Float32Array(n + 1); this.x = new Float32Array(n + 1); this.y = new Float32Array(n + 1); this.m = new Uint8Array(n + 1); this.s[0] = START_S; for (let i = 0; i < n; i++) { this.s[i + 1] = this.s[i] + b[i * 3] / 100; this.x[i + 1] = Math.abs(X0 + (b[i * 3 + 1] >> 2) * XS) < 0.03 ? 0 : X0 + (b[i * 3 + 1] >> 2) * XS; this.y[i + 1] = (b[i * 3 + 2] & 127) * YS; this.m[i + 1] = (b[i * 3 + 1] & 3) | (b[i * 3 + 2] & 128 ? 4 : 0); } this.end = n / 10; this.capped = n >= CAP; this.o = { s: START_S, x: 0, y: 0, v: 0, vy: 0, mode: 'run', act: false, done: false }; }
  // where it is at a moment of the run's clock. The answer is always the same object
  at(t) { const o = this.o, n = this.n, u = clamp(t * 10, 0, n), i = Math.min(n - 1, Math.floor(u)), f = u - i, p = Math.max(0, i - 1), q = Math.min(n, i + 1), r = Math.min(n, i + 2); if (n < 1) { o.done = true; return o; } o.s = this.s[i] + (this.s[q] - this.s[i]) * f; o.x = cat(this.x[p], this.x[i], this.x[q], this.x[r], f); o.y = Math.max(0, cat(this.y[p], this.y[i], this.y[q], this.y[r], f)); o.v = (this.s[q] - this.s[i]) * 10; o.vy = (this.y[q] - this.y[i]) * 10; const m = this.m[f > 0.5 ? q : i]; o.mode = (m & 3) === 2 ? 'air' : (m & 3) === 1 ? 'slide' : 'run'; o.act = m > 3; o.dx = this.x[q] - this.x[i]; o.done = u >= n; return o; }
}
