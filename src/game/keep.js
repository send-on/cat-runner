import { UPS, HATS, TRAILS, SHELF } from './wares.js'; import { setFor, TOP_START, Tally } from './missions.js';
// Everything that outlasts a run, kept on this device: fish, what they bought, what each pet wears, and the missions.
const int = (v, a, b) => (Number.isFinite(+v) ? Math.min(b, Math.max(a, Math.floor(+v))) : a), PRIZE = 300;
export function clean(d) { // whatever is in storage, only sound values come out
  d = d && typeof d === 'object' ? d : {}; const o = { fish: int(d.fish, 0, 1e9), up: {}, hat: [], trail: [], wear: {}, rank: int(d.rank, 0, 1e6), have: [0, 0, 0], done: [0, 0, 0] }; for (const k in UPS) o.up[k] = int(d.up?.[k], 0, UPS[k].cost.length); for (const [s, T] of [['hat', HATS], ['trail', TRAILS]]) if (Array.isArray(d[s])) o[s] = [...new Set(d[s])].filter((x) => Object.hasOwn(T, x));
  if (d.wear && typeof d.wear === 'object') for (const p of Object.keys(d.wear).slice(0, 20)) { const w = d.wear[p] || {}; o.wear[p] = { hat: o.hat.includes(w.hat) ? w.hat : '', trail: o.trail.includes(w.trail) ? w.trail : '' }; } setFor(o.rank).forEach((m, i) => { o.have[i] = int(d.have?.[i], 0, m.n); o.done[i] = d.done?.[i] ? 1 : 0; }); return o;
}
export class Keep {
  constructor(store) { this.store = store; this.d = clean(store.get('keep', null)); this.news = null; }
  save() { this.store.set('keep', this.d); }
  get fish() { return this.d.fish; }
  level(k) { return this.d.up[k]; }
  owns(kind, id) { return kind === 'up' ? this.level(id) >= UPS[id].cost.length : this.d[kind].includes(id); }
  price(kind, id) { return kind === 'up' ? UPS[id].cost[this.level(id)] ?? 0 : SHELF[kind][id].cost; }
  buy(kind, id) { if (!SHELF[kind]?.[id] || this.owns(kind, id)) return false; const c = this.price(kind, id); if (this.d.fish < c) return false; this.d.fish -= c; if (kind === 'up') this.d.up[id]++; else this.d[kind].push(id); this.save(); return true; }
  worn(pet) { return this.d.wear[pet] || { hat: '', trail: '' }; }
  wear(pet, kind, id) { if (id && !this.d[kind].includes(id)) return; this.d.wear[pet] = { ...this.worn(pet), [kind]: id || '' }; this.save(); }
  // --- missions
  get start() { return Math.min(TOP_START, 1 + this.d.rank); }
  get list() { return setFor(this.d.rank); }
  // what a run gets from all this. Leave it out, and a run is the same for everybody.
  boosts() { return { up: { ...this.d.up }, start: this.start }; }
  begin() { this.t = new Tally(this.list, this.d.have.slice(), this.d.done); this.banked = 0; this.news = null; return this.t; }
  // puts the run's fish and progress away. Safe to call at any moment, and more than once.
  bank(run) { const t = this.t; if (!t) return; this.d.fish += run.fish - this.banked; this.banked = run.fish; t.list.forEach((m, i) => { this.d.done[i] = t.done[i] ? 1 : 0; if (!m.run && m.k !== 'reach') this.d.have[i] = t.now(i); }); this.save(); }
  // the run is over: a full set of three moves everything up
  end(run) { if (!this.t) return null; this.bank(run); const t = this.t; this.t = null; const o = { list: t.list, now: t.list.map((_, i) => t.now(i)), done: t.done.slice(), up: 0, prize: 0 }; if (t.done.every(Boolean)) { const s = this.start; this.d.rank++; this.d.have = [0, 0, 0]; this.d.done = [0, 0, 0]; if (this.start > s) o.up = this.start; else { o.prize = PRIZE; this.d.fish += PRIZE; } this.save(); } return o; }
  // how each mission stands between runs
  look() { return this.list.map((m, i) => ({ m, n: this.d.done[i] ? m.n : m.run || m.k === 'reach' ? 0 : this.d.have[i], done: !!this.d.done[i] })); }
}
