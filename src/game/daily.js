import { rng } from '../core/math.js'; import { ORDER, CATS } from './kits.js'; import { PLACES, placeAt, CH } from './places.js'; import { Friends, dayNo, dayName } from '../net/friends.js'; import { Taker } from './ghost.js';
// The run of the day: the same harbor and the same pet for everyone, with nothing bought or earned. As many tries as you like, and the best one counts.
// mr1 names this way of laying a course. If track.js ever lays a different course for the same seed, make it mr2 here and on the server, or old ghosts run through walls.
export const GAME = 'mr1', START = 5; const hash = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); return (h ^ (h >>> 13)) >>> 0; };
export const seedOf = (day) => hash('mackerel-run ' + day) % 1e9;
// every pet has its turn within eight days, in a new order each time, and never two days in a row
const turn = (b) => rng(9000 + b).shuffle([...ORDER]);
export function petOf(day) { const n = dayNo(day), N = ORDER.length, b = Math.floor(n / N), a = turn(b); if (a[0] === turn(b - 1)[N - 1]) [a[0], a[1]] = [a[1], a[0]]; return a[n % N]; }
export const courseOf = (day) => 'd:' + day;
const fresh = (day) => ({ day, tries: 0, best: null, sent: 1 });
export class Daily {
  constructor(store, env) { this.store = store; this.f = new Friends(GAME, env); const d = store.get('daily', null); this.d = d && typeof d === 'object' && typeof d.day === 'string' ? { ...fresh(d.day), ...d } : fresh(''); this.row = store.get('days', null) || { n: 0, last: '' }; const b = store.get('board', null); this.b = b?.day && Array.isArray(b.rows) && Array.isArray(b.crew) ? b : null; this.at = 0; }
  get day() { return this.f.day; } get pet() { return petOf(this.day); }
  // today's own record; yesterday's is over
  get mine() { return this.d.day === this.day ? this.d : fresh(this.day); }
  get board() { return this.b && this.b.day === this.day ? this.b : null; }
  get crew() { return this.f.on ? this.b?.crew || [] : []; }
  get streak() { const a = dayNo(this.day) - dayNo(this.row.last || '2000-01-01'); return a <= 1 ? this.row.n : 0; }
  put(v, day) { if (!v || v.error) return; this.b = { day, rows: v.rows || [], crew: v.crew || [] }; this.at = Date.now(); if (v.me) this.f.me.id = v.me; this.store.set('board', this.b); }
  // the friends' runs. Asks at most once every two minutes, unless there is a run of yours that has not arrived yet
  async load(force) { const f = this.f; if (!f.on) return null; const day = this.day; if (this.busy) return this.busy; if (!force && this.board && Date.now() - this.at < 120000 && this.mine.sent) return this.b; this.busy = (async () => { try { const m = this.mine; if (m.best && !m.sent) return await this.send(day); const v = await f.board(courseOf(day)); this.put(v, day); return v; } finally { this.busy = null; } })(); return this.busy; }
  async send(day = this.d.day) { const f = this.f, m = this.d, b = m.best; if (!f.on || !b) return null; const v = await f.send(courseOf(day), { score: b.s, data: { d: b.d, f: b.f, t: b.t, v: petOf(day) }, ghost: b.g }); if (!v || v.status === 429 || v.status >= 500) return null; m.sent = 1; this.store.set('daily', this.d); this.put(v, day); return v; } // an answer, even a no, means there is nothing to send again
  // the day a try begins on is the day it counts for
  begin() { const day = this.day; if (this.d.day !== day) this.d = fresh(day); this.d.tries++; this.store.set('daily', this.d); return { kind: 'daily', day, pet: petOf(day), seed: seedOf(day), fair: true, take: new Taker(), rivals: this.rivals(), was: this.d.best?.s || 0 }; }
  // everyone to beat, the nearest first, and which of them run along
  rivals() { const id = this.f.me.id, L = (this.f.on && this.board?.rows ? this.board.rows : []).filter((r) => r.p !== id).map((r) => ({ name: r.n, s: r.s, g: r.g })), b = this.mine.best; if (b) L.push({ name: 'Your best', me: 1, s: b.s, g: b.g }); return L.sort((x, y) => x.s - y.s); }
  // a try is over: what it means for the day. Sends it on when it is the best so far
  end(mode, run) { const s = Math.floor(run.score), o = { s, d: run.s, f: run.fish, t: run.t, tries: this.d.tries, best: false, was: 0 }; if (mode.day !== this.d.day) return o; o.was = this.d.best?.s || 0; if (this.row.last !== mode.day) { this.row = { n: dayNo(mode.day) - dayNo(this.row.last || '2000-01-01') === 1 ? this.row.n + 1 : 1, last: mode.day }; this.store.set('days', this.row); } if (s > o.was) { o.best = true; this.d.best = { s, d: Math.round(run.s * 10) / 10, f: run.fish, t: Math.round(run.t * 100) / 100, g: mode.take.text(), k: run.hit?.k || '' }; this.d.sent = 0; } this.store.set('daily', this.d); return o; }
  // where you stand among the friends who ran today: [place, of how many]
  place() { const id = this.f.me.id, m = this.mine.best, L = (this.board?.rows || []).filter((r) => r.p !== id); if (!m || !L.length) return null; return [L.filter((r) => r.s > m.s).length + 1, L.length + 1]; }
  // the text to paste: one square for every fifty metres, in the color of the place
  text(base) { const m = this.mine.best, day = this.day; if (!m) return ''; const n = Math.max(1, Math.min(24, Math.ceil(m.d / 50))), step = Math.max(50, m.d / 24), q = Array.from({ length: n }, (_, i) => SQ[placeAt(Math.floor(Math.min(m.d - 1, i * step + 10) / CH)).def.id]).join(''); return `Mackerel Run, ${dayName(day)}\n${CATS[petOf(day)].name}: ${m.s.toLocaleString('en-US')} points, ${Math.floor(m.d)} m\n${q}🐟\n${this.f.on ? this.f.link(base) : base + '?daily'}`; }
}
const SQ = { quay: '🟦', hall: '🟧', pier: '🟨', yard: '🟩' }; for (const p of PLACES) SQ[p.id] ||= '⬜';
// how long until the next one, in words
export const untilText = (s) => { const m = Math.max(1, Math.ceil(s / 60)), h = Math.floor(m / 60); return h ? `${h} h ${m % 60} min` : `${m} min`; };
