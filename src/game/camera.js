import * as THREE from 'three'; import { damp, clamp, lerp, smooth } from '../core/math.js';
// A camera with weight: it trails the cat, leans into lane changes, widens with speed and shivers on impact.
export class Rig {
  constructor(cam) { this.cam = cam; this.x = 0; this.y = 0; this.roll = 0; this.fov = 60; this.tr = 0; this.kick = 0; this.t = 0; this.pos = new THREE.Vector3(); this.look = new THREE.Vector3(); this.a = new THREE.Vector3(); this.b = new THREE.Vector3(); this.mix = 0; this.calm = false; this.dip = 0; }
  shake(v) { this.tr = Math.min(1, this.tr + v * (this.calm ? 0.25 : 1)); }
  shift(z) { this.pos.z += z; this.look.z += z; }
  tall() { return clamp((1.15 - this.cam.aspect) / 0.6); }
  chase(run, z, p, l, dt) { const T = this.tall(), v = run.v; this.x = damp(this.x, run.x, 7.5, dt); this.y = damp(this.y, run.gy > 0 || run.y > 1.1 ? Math.max(run.gy, run.y * 0.72) : run.y * 0.24, 6, dt); const D = lerp(1.95, 2.65, T) + v * 0.016, H = lerp(0.94, 1.36, T); p.set(this.x * lerp(0.80, 0.80, T), H + this.y - this.dip * 0.05, z + D); l.set(this.x * 0.86, lerp(0.42, 0.44, T) + this.y * 0.92, z - lerp(2.4, 2.2, T)); }
  // mode: menu, chase or end; o.place gives a fixed shot
  update(dt, run, z, o) {
    this.t += dt; const c = this.cam, T = this.tall(), k = (this.mix = o.snap ? (o.chase ? 1 : 0) : clamp(this.mix + (o.chase ? dt / 1.15 : -dt / 0.9))); const e = smooth(0, 1, k); this.chase(run, z, this.a, this.b, dt); if (e < 1 && o.shot) { const s = o.shot, w = 1 - e; // swing round the cat rather than through it
        this.pos.lerpVectors(s.p, this.a, e); this.pos.x += Math.sin(e * Math.PI) * 1.75; this.pos.y += Math.sin(e * Math.PI) * 0.35; this.look.lerpVectors(s.l, this.b, smooth(0.5, 1, e)); } else { this.pos.copy(this.a); this.look.copy(this.b); }
    this.tr = Math.max(0, this.tr - dt * 1.9); this.kick = Math.max(0, this.kick - dt * 1.5); this.dip = damp(this.dip, 0, 7, dt); const tr = this.tr * this.tr, n = (a) => Math.sin(this.t * a) * 0.6 + Math.sin(this.t * a * 1.7 + 2) * 0.4, run1 = e * clamp(run.v / 12) * (this.calm ? 0.2 : 1); c.position.copy(this.pos); c.position.x += n(41) * 0.075 * tr + n(3.1) * 0.006 * run1; c.position.y += n(47) * 0.075 * tr + n(9.3) * 0.0055 * run1; c.lookAt(this.look); const dx = (run.lane - 1) * 1.1 - run.x; this.roll = damp(this.roll, clamp(-dx * 0.05, -0.05, 0.05) * e, 7, dt); c.rotateZ(this.roll + n(37) * 0.022 * tr);
    const base = lerp(o.shot?.fov ?? 34, lerp(57, 70, T) + clamp((run.v - 6) / 8) * 7, e), f = base + (this.kick * 11 + (o.rush || 0) * 7) * (this.calm ? 0.4 : 1); this.fov = o.snap ? f : damp(this.fov, f, 6, dt); if (Math.abs(c.fov - this.fov) > 0.01) { c.fov = this.fov; c.updateProjectionMatrix(); }
  }
}
