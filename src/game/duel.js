import { startOf } from './places.js'; import { smooth, lerp, clamp } from '../core/math.js';
// The street sweeper's own scene. Once on every Long Pier it overtakes, throws its brushes, brakes across two lanes, and at last charges so hard that it goes over the edge.
// Laid out from the course's seed like everything else, and with no drawing in it. rel is how far its back end is ahead of the pet.
export const HOVER = 13, BACK = 3.5, PRIZE = 25, FREE = 250;
export const duelFrom = (lap) => startOf('pier', lap) + 8;
// k: roller (jump it), flyer (slide under it), sweep (two lanes shut), lunge (the last one)
export function layDuel(T, lap, speedAt) {
  const q = T.q, from = duelFrom(lap), v = speedAt(from + 60), end = startOf('yard', lap) - 9, hits = [], thrown = () => (q() < 0.55 ? 'roller' : 'flyer'), e1 = q() < 0.5 ? 0 : 2, e2 = 2 - e1, list = [q() < 0.7 ? 'roller' : 'flyer', thrown(), 'sweep', thrown(), 'lunge']; if (lap > 0) list.splice(3, 0, thrown());
  if (list[0] === list[1]) list[1] = list[0] === 'roller' ? 'flyer' : 'roller'; const room = (l) => { let s = from + 27; for (let i = 1; i < l.length; i++) s += gap(l[i - 1], l[i], v); return s + BACK + 1.3 * v; }; while (room(list) > end && list.length > 3) list.splice(list[1] === 'sweep' ? 2 : 1, 1);
  let s = from + 27; list.forEach((k, i) => { if (i) s += gap(list[i - 1], k, v); const g = hits.length, h = { k, s, g, free: k === 'sweep' ? e1 : k === 'lunge' ? e2 : -1 }; hits.push(h); const sw = { g }; if (k === 'roller') for (let l = 0; l < 3; l++) T.add('roller', l, s, 0.42, { y0: 0, y1: 0.46, sw, fromS: from }); else if (k === 'flyer') for (let l = 0; l < 3; l++) T.add('flyer', l, s, 0.42, { y0: 0.27, y1: 0.95, sw }); else for (let l = 0; l < 3; l++) if (l !== h.free) T.add(k, l, 0, 0, { a: s, b: s + 2.9, s: s + 1.4, y0: 0, y1: 1.75, sw, wall: 1 }); });
  // fish show the way through
  let lane = 1; T.line(1, from + 4, 6); hits.forEach((h, i) => { if (h.free >= 0) { lane = h.free; T.line(lane, h.s - 1.5, 6); } else if (h.k === 'roller') T.arc(lane, h.s, v); else for (let j = -1; j <= 1; j++) T.addFish(lane, h.s + j * 0.55, 0.13); });
  const L = hits[hits.length - 1], d = { lap, from, v, hits, out: L.s + BACK + 1.3 * v, side: L.free === 0 ? 1 : -1, on: 0, over: 0 }; T.duels.push(d); T.safe = L.free; T.s = d.out + 15; T.last = '.'; T.busy = [0, 0, 0]; return d;
}
const slow = (k) => k === 'sweep' || k === 'lunge', gap = (a, b, v) => (slow(a) ? 11.5 + 1.6 * v : slow(b) ? 6 + 1.05 * v : 1.5 * v + 1);
// when a thrown brush leaves the sweeper, and how fast it comes, as a share of the pet's speed
const ROLL = 0.6; export const thrownAt = (h) => h.s - HOVER / (1 + ROLL);
export const brushAt = (h, s) => (s < thrownAt(h) ? null : h.s + (h.s - s) * ROLL);
// where the sweeper is when the pet is at s: how far ahead, which way it leans across the pier, and what it is doing
export function sweeperAt(d, s) {
  if (s < d.from - 6 || s > d.out) return null; const o = { rel: HOVER, x: 0, act: 'hold', k: 0, side: 0 }; if (s < d.from + 14) { const k = (s - d.from + 6) / 20; o.rel = lerp(-15, HOVER, smooth(0, 1, k)); o.act = 'pass'; o.k = k; return o; }
  for (const h of d.hits) { const u = h.s - s; if (!slow(h.k)) { if (u < HOVER && u > HOVER / (1 + ROLL) - 1) { o.act = 'throw'; o.k = clamp(1 - (u - HOVER / (1 + ROLL)) / 4.5); } continue; } const mid = h.free === 0 ? 0.55 : -0.55, warn = 0.62 * d.v, rec = (h.k === 'lunge' ? 1.3 : 1.6) * d.v;
    if (u > HOVER + warn || u < -BACK - rec) continue; if (u > HOVER) { o.x = mid * smooth(HOVER + warn, HOVER, u); o.act = 'swerve'; o.k = 1 - (u - HOVER) / warn; } else if (u > -BACK) { o.rel = u; o.x = mid; o.act = 'brake'; o.k = 1 - (u + BACK) / (HOVER + BACK); } else { const k = (-BACK - u) / rec; o.act = h.k === 'lunge' ? 'charge' : 'pass'; o.k = k; o.x = mid; o.rel = lerp(-BACK, h.k === 'lunge' ? 12 : HOVER, h.k === 'lunge' ? k * k * 0.4 + k * 0.6 : smooth(0, 1, k)); } return o; }
  return o;
}
