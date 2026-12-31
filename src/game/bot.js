import { LANE, speedAt } from './track.js'; import { JUMP, G, SLIDE } from './sim.js';
// Looks a little way ahead and picks a line that works. Used by the tests and the demo behind the title.
export class Bot {
  constructor(run, skill = 1) { this.r = run; this.t = 0; }
  // can the cat be in this lane between two places on the ground, and with what move?
  block(l, a, b) { let e = null; for (const o of this.r.track.obs) if (!o.gone && o.k !== 'ramp' && o.lane === l && o.b > a && o.a < b && (!e || o.a < e.a)) e = o; return e; }
  ramp(l, a, b) { return this.r.track.obs.find((o) => !o.gone && o.k === 'ramp' && o.lane === l && o.a > a && o.a < b); }
  need(o) { return o.k === 'train' ? 'W' : o.y1 > 0.5 && o.y0 === 0 ? 'W' : o.y0 > 0.24 ? 'U' : 'L'; }
  step() {
    const r = this.r; if (r.dead) return; const v = r.v || 6, s = r.s, l = r.lane, moving = Math.abs(r.x - (l - 1) * LANE) > 0.05; if (r.meter >= 1 && this.useMove !== false) { r.input('move'); }
    if (r.y > 0.8) { return; } // on top of the carts: enjoy it
    const look = v * 1.7 + 2, here = this.block(l, s - 0.2, s + look), rm = this.ramp(l, s - 2.2, s + look); if (rm && (!here || here.k === 'train')) return; const clearTo = (q) => { let p = s + 0.2; for (let i = 0; i < 6; i++) { const o = this.block(q, p, s + look); if (!o) return s + look + 5; const w = this.need(o); if (w === 'W') { if (this.ramp(q, o.a - 2.3, o.a)) return o.b + 4; return o.a; } p = o.b + 0.05; } return p; };
    if (!moving && r.mode !== 'air') { const score = [0, 1, 2].map((q) => { const d = Math.abs(q - l); let c = clearTo(q) - d * 0.8; if (d) { const st = l + Math.sign(q - l); for (let k = l + Math.sign(q - l), i = 1; i <= d; i++, k += Math.sign(q - l)) { const o = this.block(k, s - 0.35, s + v * (0.17 * i + 0.13) + 0.35); if (o) c = -99; } if (d > 1) c -= 0.5; } const o = this.block(q, s, s + look); if (o && this.need(o) !== 'W') c -= 0.6; return c; }); let best = l; for (const q of [0, 1, 2]) if (score[q] > score[best] + 0.3) best = q; if (best !== l && score[l] < s + look) { r.input(best < l ? 'left' : 'right'); return; } }
    if (here) { const w = this.need(here), d = here.a - s - 0.17, mid = (here.a + here.b) / 2 - s; if (w === 'L' && r.mode !== 'air') { const T = JUMP / G; if (mid < v * T * 1.02) r.input('up'); } else if (w === 'U' && !r.low) { if (d < v * 0.16) r.input('down'); } }
  }
}
