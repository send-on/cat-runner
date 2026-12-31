import * as THREE from 'three'; import { U } from '../gfx/surface.js'; import { Rig } from './rig.js'; import { DOG } from './dogs.js'; import { clamp, damp, lerp, smooth, TAU } from '../core/math.js'; import { LANE } from '../game/track.js'; import { CATS } from '../game/kits.js';
// A friend's run as a faint pet of colored light. One light mesh without fur, shadow or textures, drawn twice (once for its shape alone), so a phone hardly notices it.
// It gives way: it thins out where it would cover the lane ahead of you, your own pet or the camera, and it is gone before it could get in between.
export const TINTS = [0x8fd8ff, 0xffd27a, 0xffa6c4], css = (c) => '#' + c.toString(16).padStart(6, '0');
const VERT = `#include <common>
#include <skinning_pars_vertex>
attribute vec4 fur; varying vec3 vN,vV; varying float vH;
void main(){ vec3 objectNormal=normal;
#include <skinbase_vertex>
#include <skinnormal_vertex>
float L=fur.w*.06; vec3 transformed=position+normalize(normal*.78+fur.xyz*.20+1e-4)*min(L,.009+(L-.009)*.42)*.8;
#include <skinning_vertex>
vec4 w=modelMatrix*vec4(transformed,1.); vH=transformed.y; vec4 e=viewMatrix*w; vV=-e.xyz; vN=normalMatrix*objectNormal; gl_Position=projectionMatrix*e; }`;
const FRAG = `varying vec3 vN,vV; varying float vH; uniform vec3 uTint; uniform float uK,uTime,uPaint; void main(){ float l=max(length(vV),1e-3), n=length(vN); float f=n>1e-4?1.-clamp(abs(dot(vN/n,vV/l)),0.,1.):.5; float rim=mix(f*f,smoothstep(.38,.62,f),uPaint*.8); float w=.5+.5*sin(vH*46.-uTime*3.2); float a=(mix(.12,.36,uPaint)+mix(.66,.46,uPaint)*rim+.05*w)*smoothstep(-.01,.15,vH); vec3 c=mix(uTint,vec3(1.),rim*.55)*1.2, p=mix(uTint*uTint*vec3(1.,.86,.92),uTint*uTint*.22+.02,smoothstep(.55,.95,rim)); c=mix(c,p,uPaint); gl_FragColor=vec4(c,clamp(a*uK,0.,1.)); }`;
export class GhostPet {
  constructor(cat, tint, scene) {
    const d = cat.data, rig = (this.rig = new Rig(d, DOG[cat.id])); this.id = cat.id; this.u = { ...U, uTint: { value: new THREE.Color(tint) }, uK: { value: 0 } }; this.group = new THREE.Group(); this.group.rotation.order = 'YXZ'; this.group.scale.setScalar(1.36); this.group.add(rig.bones[0]);
    const mat = (o) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.u, transparent: true, ...o }), mk = (m, k) => { const s = new THREE.SkinnedMesh(d.far, m); s.bind(rig.skeleton, new THREE.Matrix4()); s.frustumCulled = false; s.renderOrder = k; this.group.add(s); return s; };
    this.a = mk(mat({ colorWrite: false }), 5); this.b = mk(mat({ depthWrite: false, depthFunc: THREE.LessEqualDepth }), 6); this.group.visible = false; this.st = { mode: 'run', speed: 0, snap: 1, wide: 0.5 }; scene.add(this.group);
  }
  dispose() { this.group.removeFromParent(); this.a.material.dispose(); this.b.material.dispose(); this.rig.skeleton.dispose(); }
}
// Everyone who runs along with you. Knows where they are on the run's clock and how much of them may be seen.
export class Pack {
  // list: { name, s, ghost } up to three, the first one first in line for a color
  constructor(list, cat, scene, half) { this.half = half; this.i = 0; this.L = list.map((r, i) => ({ ...r, tint: r.me ? 0xe6e2f2 : TINTS[i % 3], pet: new GhostPet(cat, r.me ? 0xe6e2f2 : TINTS[i % 3], scene), k: 0, dt: 0, gap: 0, sat: 0, off: 0, side: i % 2 ? 1 : -1 })); }
  dispose() { for (const g of this.L) g.pet.dispose(); this.L = []; }
  // z: metres of the course to the world. Returns nothing; read .L for names and gaps
  update(dt, run, z, on = true) {
    this.i++; for (const [n, g] of this.L.entries()) {
      const o = g.ghost.at(run.t), P = g.pet, s = P.st, G = P.group, over = o.done, d = o.s - run.s; g.gap = d; g.over = over; let x = o.x, y = o.y; if (over && !g.ghost.capped) { g.sat = Math.min(1, g.sat + dt * 2.2); const side = x > 0.3 ? 1 : x < -0.3 ? -1 : n % 2 ? 1 : -1; x = lerp(x, side * 1.78, smooth(0, 1, g.sat)); y *= 1 - g.sat; } // its run is over: it sits at the side of the street and watches you go by
      if (!over) { const e = x - run.x, w = 0.46 * smooth(1.3, 0.35, Math.abs(d)) * clamp(1 - Math.abs(e) / 0.5); g.off = damp(g.off, w * g.side, 7, dt); x += g.off + (this.L.length > 1 ? g.side * 0.13 : 0); } else g.off = damp(g.off, 0, 5, dt); // level with you and in your lane, it keeps to one side instead of running inside your pet
      const near = Math.hypot(d * 0.8, x - run.x, (y - run.y) * 0.7), lane = smooth(0.95, 0.35, Math.abs(x - run.x)), ahead = smooth(0.2, 1.2, d), far = over ? 26 : 24; let k = smooth(0.15, 0.42, near) * smooth(-1.5, -0.55, d) * smooth(far, far * 0.55, d); k *= 1 - 0.62 * lane * ahead; if (!over) { let shut = 0; for (const b of run.track.obs) { if (b.gone || b.k === 'ramp' || b.a > run.s + 14) continue; if (b.b > run.s && Math.abs((b.lane - 1) * LANE - x) < 0.7 && b.b > o.s - 1 && b.a < o.s + 4) { shut = 1; break; } } k *= 1 - 0.35 * shut; } // trouble shows through
      if (over && g.ghost.capped) k = 0; if (!on) k = 0; g.k = damp(g.k, k, on ? 9 : 30, dt); G.visible = g.k > 0.015; P.u.uK.value = g.k; g.dt += dt; if (!G.visible) { s.snap = 1; continue; }
      G.position.set(x, y + 0.006, z(o.s) + 0.05); const tx = clamp((o.dx || 0) * 2.2, -1, 1), sit = over && g.sat > 0.4; s.mode = sit ? 'sit' : o.act && CATS[P.id].act === 'roll' && o.mode !== 'air' ? 'tuck' : o.mode; s.speed = over ? 0 : o.v; s.vy = o.vy; s.turn = damp(s.turn || 0, -tx, 12, dt); s.rate = o.act && CATS[P.id].act === 'zoom' ? 4.4 : 0; s.lookX = sit ? clamp((run.x - x) * 0.6, -0.8, 0.8) : 0; s.lookY = 0.05; s.happy = 0.5; G.rotation.y = sit ? Math.PI * lerp(1, 0.12 * -Math.sign(x), smooth(0.4, 1, g.sat)) : Math.PI + tx * 0.42; G.rotation.x = 0;
      if (s.mode === 'tuck') { g.roll = (g.roll || 0) + dt * (o.v / 0.24); G.rotation.x = g.roll % TAU; } else g.roll = 0; if (o.act && CATS[P.id].act === 'twirl') G.rotation.y += (g.tw = (g.tw || 0) + dt * 13); else g.tw = 0;
      if (this.half && (this.i + n) % 2 && !s.snap) continue; P.rig.pose(g.dt, s); s.snap = 0; g.dt = 0; }
  }
}
