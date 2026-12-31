import { clamp, damp } from '../core/math.js'; import { CATS } from './kits.js'; import { Track, LANE, speedAt, RAMP } from './track.js'; import { POWER, TOP } from '../world/props.js'; import { thrownAt, HOVER, PRIZE, FREE } from './duel.js';
// The rules of a run, with no drawing in it. Distances in metres; the cat runs toward growing s.
export const G = 14.2, JUMP = 4.62, SLIDE = 0.62, STEP = 1 / 120;
export class Run {
  // boosts: what this player has bought and earned. Without them a run is the same for everyone with the same pet and seed
  constructor(id, seed = (Math.random() * 1e9) | 0, boosts = {}) { this.up = { nip: 0, net: 0, ...boosts.up }; this.start = boosts.start || 1; this.seed = seed; const k = (this.k = CATS[id]); this.id = id; this.t = 0; this.s = 0; this.lane = 1; this.from = 1; this.x = 0; this.y = 0; this.vy = 0; this.gy = 0; this.mode = 'run'; this.slide = 0; this.jumps = 0; this.v = 0; this.track = new Track(seed); this.ev = []; this.score = 0; this.fish = 0; this.meter = 0; this.ab = 0; this.pw = { net: 0, nip: 0, feather: 0, ring: k.ring ? 1e9 : 0 }; this.inv = 0; this.shaken = 0; this.dead = false; this.buf = null; this.slow = 1; this.acc = 0; this.near = 0; this.smashes = 0; this.soft = 0; this.soar = 0; this.combo = 0; this.free = 0; this.dunks = 0; this.track.extend(90); }
  // how long a find lasts, and how far the net reaches
  lasts(k) { return (POWER[k].t + (k === 'nip' ? this.up.nip * 2 : k === 'net' ? this.up.net * 1.5 : 0)) * (this.k.nose || 1); }
  doing(a) { return this.ab > 0 && this.k.act === a; }
  emit(k, o = {}) { this.ev.push({ k, ...o }); }
  // left, right, up, down, move
  input(a) { if (this.dead) return; this.buf = { a, t: 0.2 }; this.act(); }
  act() {
    const b = this.buf; if (!b) return; const a = b.a; if (a === 'left' || a === 'right') { const to = this.lane + (a === 'left' ? -1 : 1); if (to < 0 || to > 2) { this.buf = null; return; } this.from = this.lane; this.lane = to; this.emit('lane', { d: a === 'left' ? -1 : 1 }); this.buf = null; }
    else if (a === 'up') { const air = this.y > this.gy + 0.02 || this.vy > 0; if (air && this.jumps >= this.k.jump) return; if (this.slide > 0 && !air) this.slide = 0; const hi = this.pw.feather > 0 ? 1.36 : 1; this.vy = JUMP * hi * (air ? 0.92 : 1); this.jumps = air ? Math.max(2, this.jumps + 1) : 1; this.mode = 'air'; this.y += 0.021; this.emit('jump', { air }); this.buf = null; }
    else if (a === 'down') { if (this.y > this.gy + 0.05) { this.vy = -9.5; this.dive = true; } this.slide = SLIDE * (this.k.long || 1); this.emit('slide'); this.buf = null; }
    else if (a === 'move') { if (this.meter >= 1 && this.ab <= 0) { this.meter = 0; this.ab = this.k.dur; this.emit('move'); this.special();  } this.buf = null; }
  }
  special() {
    const a = this.k.act, up = (v) => { this.vy = v; this.y += 0.03; this.jumps = 9; this.slide = 0; this.mode = 'air'; }; if (a === 'zoom' || a === 'roll') this.inv = Math.max(this.inv, this.k.dur + 0.5); else if (a === 'flop') { up(JUMP * 1.12); this.flop = 1; this.inv = Math.max(this.inv, 1.6); }
    else if (a === 'howl') { let n = 0; for (const o of this.track.obs) if (o.lane === this.lane && o.a > this.s - 0.2 && o.a < this.s + 58) { if (o.k === 'ramp') o.gone = true; else { this.smash(o); n++; } } this.inv = Math.max(this.inv, 0.6); this.emit('howl', { n }); } else if (a === 'leap') { up(5.2); this.soar = 1; this.inv = Math.max(this.inv, 2.5); } else if (a === 'twirl') { up(3); this.inv = Math.max(this.inv, this.k.dur + 0.9); }
  }
  // the highest thing just ahead in this lane, for floating over it
  over() { let h = 0; for (const o of this.track.obs) { if (o.a > this.s + 2.2) break; if (o.gone || o.k === 'ramp' || o.b < this.s - 0.4 || Math.abs(this.x - (o.lane - 1) * LANE) > 0.75) continue; h = Math.max(h, o.y1); } return h; }
  get low() { return this.slide > 0 && this.y < this.gy + 0.12; }
  // what is underfoot at a place
  floor(x, s, y) { let g = 0; for (const o of this.track.obs) { if (o.gone || (o.k !== 'train' && o.k !== 'ramp') || s < o.a - 0.05 || s > o.b + 0.05) continue; if (Math.abs(x - (o.lane - 1) * LANE) > 0.6) continue; const h = o.k === 'ramp' ? TOP * clamp((s - o.a) / RAMP) : TOP; if (y > h - (o.k === 'ramp' ? 0.4 : 0.22)) g = Math.max(g, h); } return g; }
  update(dt) { if (this.dead) { return; } this.slow = damp(this.slow, this.doing('eye') ? 0.52 : 1, 7, dt); this.acc += Math.min(dt, 0.1) * this.slow; this.real = dt; while (this.acc >= STEP && !this.dead) { this.acc -= STEP; this.step(STEP); } }
  step(dt) {
    this.t += dt; const T = this.track, zoom = this.doing('zoom'), herd = this.doing('herd'), float = this.doing('twirl'); const top = speedAt(this.s) * this.k.top * (zoom ? 1.42 : 1) * (this.shaken > 6 / (this.k.calm || 1) - 0.6 ? 0.72 : 1); this.v = damp(this.v, top, this.t < 1.2 ? 3.2 : 4, dt); const s0 = this.s; this.s += this.v * dt; T.extend(this.s + 100); T.prune(this.s);
    if (this.buf) { this.buf.t -= dt; if (this.buf.t <= 0) this.buf = null; else if (this.buf.a === 'up') this.act(); }
    for (const k in this.pw) if (this.pw[k] > 0 && this.pw[k] < 1e8) { this.pw[k] -= dt; if (this.pw[k] <= 0) { this.pw[k] = 0; this.emit('powerEnd', { p: k }); } } if (this.ab > 0) { this.ab -= dt; if (this.ab <= 0) { if (this.k.act === 'twirl') this.jumps = 1; this.emit('moveEnd'); } } this.inv = Math.max(0, this.inv - dt); this.shaken = Math.max(0, this.shaken - dt); this.slide = Math.max(0, this.slide - dt); this.soft = Math.max(0, this.soft - dt);
    // sideways, quick at first and settling
    const x0 = this.x, tx = (this.lane - 1) * LANE, sp = 9.4 * (this.k.quick || 1) * dt, dx = tx - this.x; this.x += Math.abs(dx) < sp ? dx : Math.sign(dx) * Math.min(Math.abs(dx), Math.max(sp * Math.min(1, Math.abs(dx) / 0.35 + 0.25), 0.002));
    // up and down
    const was = this.gy; this.gy = this.floor(this.x, this.s, this.y); if (this.mode !== 'air' && this.y > this.gy + 0.06 && !(was > 0 && this.gy > 0)) { this.mode = 'air'; this.vy = Math.min(0, this.vy); this.jumps = Math.max(1, this.jumps); }
    if (float) { const to = Math.max(this.gy, this.over()) + 0.42 + 0.07 * Math.sin(this.t * 7); this.mode = 'air'; this.vy += ((to - this.y) * 95 - this.vy * 15) * dt; this.y = Math.max(this.gy, this.y + this.vy * dt); } else if (this.mode === 'air') { this.vy -= G * dt * (this.soar ? 0.425 : this.pw.feather > 0 ? 0.86 : 1); this.y += this.vy * dt; if (this.y <= this.gy && this.vy <= 0) { this.y = this.gy; this.mode = 'run'; const v = -this.vy; this.vy = 0; this.jumps = 0; this.emit('land', { v }); if (this.flop) this.belly(); if (this.soar) { this.soar = 0; this.inv = Math.max(this.inv, 0.7); this.emit('thump'); } this.dive = false; this.act(); } } else this.y = this.gy;
    const h = this.low ? 0.17 : 0.30, y = this.y;
    for (const o of T.obs) {
      if (o.gone || o.k === 'ramp') continue; if (o.a > this.s + 1.2) { if (o.a > this.s + 30) break; continue; } const ox = (o.lane - 1) * LANE, inS = this.s + 0.17 > o.a && this.s - 0.15 < o.b, inX = Math.abs(this.x - ox) < 0.47 + 0.11; if (!inS) { if (!o.past && this.s > o.b + 0.1) { o.past = true; if (o.how) this.emit(o.how, { o }); } continue; } if (!inX) continue; const over = y >= o.y1 - 0.13, under = y + h <= o.y0 + 0.02; if (over || under) { if (o.k !== 'train' && !o.wall) o.how = under ? 'under' : 'clear'; continue; }
      if (this.inv > 0) { if (!float && !this.soar) { this.smash(o); if (this.doing('roll')) { this.fish += 3; this.emit('spill', { o }); } } continue; } const sideNow = Math.abs(x0 - ox) >= 0.47 + 0.11 || (s0 + 0.17 > o.a + this.v * 0.05 && Math.abs(x0 - ox) > 0.34);
      if (sideNow && this.lane === o.lane && this.from !== this.lane) { this.lane = this.from; this.x = x0; this.bump(o); return; } if (sideNow) { this.x = ox + Math.sign(x0 - ox) * 0.59; continue; } if (this.pw.ring > 0) { this.pw.ring = 0; this.inv = 1.5; this.emit('ringUsed'); this.smash(o); continue; } this.die(o); return;
    }
    const D = T.duels?.[T.duels.length - 1] && T.duels.find((d) => !d.over); if (D && this.s > D.from - 6) this.duel(D);
    // fish and finds
    const net = this.pw.net > 0 || zoom || herd || float || !!this.soar, R = herd ? 11.5 : net ? 7 + this.up.net * 0.8 : 0; for (let i = 0; i < T.fish.length; i++) { const f = T.fish[i]; if (f.s > this.s + 12) break; if (f.got) continue; const d = f.s - this.s; if (net && d < R && d > -0.6) f.pull = true; if (f.pull) { const k = 1 - Math.exp(-13 * dt); f.x += (this.x - f.x) * k; f.y += (this.y + 0.2 - f.y) * k; f.s += (this.s + 0.1 - f.s) * k * 0.6 + this.v * dt * 0.55; } if (Math.abs(f.x - this.x) < 0.42 && Math.abs(f.s - this.s) < 0.32 && f.y > this.y - 0.18 && f.y < this.y + 0.62) { f.got = true; this.catch_(f); } }
    for (const p of T.pow) { if (p.got || Math.abs(p.s - this.s) > 0.45 || Math.abs((p.lane - 1) * LANE - this.x) > 0.5 || Math.abs(p.y - 0.15 - this.y) > 0.6) continue; p.got = true; this.pw[p.k] = Math.max(this.pw[p.k], this.lasts(p.k) * (p.k === 'ring' ? 1e8 : 1)); this.emit('power', { p: p.k, x: this.x, y: p.y, s: p.s }); }
    const m = (this.mult = (this.start + Math.min(4, Math.floor(this.s / 500))) * (this.pw.nip > 0 ? 2 : 1)); this.score += (this.s - s0) * 2 * m; this.take?.step(this);
  }
  catch_(f) { this.fish += this.doing('herd') ? 2 : 1; const m = this.mult || 1; this.score += 10 * m; if (this.ab <= 0 && this.meter < 1) { this.meter = Math.min(1, this.meter + this.k.fill / 42); if (this.meter >= 1) this.emit('ready'); } this.emit('fish', { n: this.doing('herd') ? 2 : 1, x: f.x, y: f.y, s: f.s }); }
  // the sweeper's scene on the pier: says when it comes, throws, swerves and goes over the edge
  duel(d) {
    if (!d.on) { d.on = 1; this.shaken = 0; this.emit('duel', { d }); } for (const h of d.hits) if (!h.told && this.s > (h.k === 'roller' || h.k === 'flyer' ? thrownAt(h) : h.s - HOVER - 0.62 * d.v)) { h.told = 1; this.emit('attack', { h, d }); }
    if (this.s > d.out) { d.over = 1; this.dunks++; this.shaken = 0; this.free = this.s + FREE; this.fish += PRIZE; this.score += 500 * (this.mult || 1); this.emit('dunk', { d, n: PRIZE }); }
  }
  smash(o) { if (o.gone) return; if (o.sw) { for (const p of this.track.obs) if (p.sw === o.sw) p.gone = true; for (const d of this.track.duels || []) if (!d.over && d.hits[o.sw.g]) d.hits[o.sw.g].off = this.s; } o.gone = true; o.hit = 1; this.smashes++; this.score += 50 * (this.mult || 1); this.emit('smash', { o }); }
  belly() { this.flop = 0; let n = 0; for (const o of this.track.obs) if (o.a < this.s + 32 && o.b > this.s && o.k !== 'ramp') { this.smash(o); n++; } for (const o of this.track.obs) if (o.k === 'ramp' && o.a < this.s + 32) o.gone = true; this.emit('flop', { n }); this.inv = Math.max(this.inv, 0.5); }
  bump(o) { if (this.free > this.s) { this.emit('bump', { o, free: 1, d: Math.sign((o.lane - 1) * LANE - this.x) }); return; } if (this.k.soft && !this.soft) { this.soft = this.k.soft; this.emit('puff', { o, d: Math.sign((o.lane - 1) * LANE - this.x) }); return; } this.emit('bump', { o, d: Math.sign((o.lane - 1) * LANE - this.x) }); if (this.shaken > 0) { this.die(o, 'caught'); return; } this.shaken = 6 / (this.k.calm || 1); this.inv = Math.max(this.inv, 0); }
  die(o, why = 'crash') { this.dead = true; this.why = why; this.hit = o; this.emit('crash', { o, why }); }
}
