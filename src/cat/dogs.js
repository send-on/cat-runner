import * as THREE from 'three'; import { lit } from '../gfx/surface.js'; import { flat } from '../gfx/painted.js';
// What a dog's body has that a cat's has not: how it sits, a wagging tail, a wet nose and a tongue.
// k: how long its legs are against a cat's. sit: lean, height of the hips, how far the hind feet come forward. head: size of the head in each art style
export const DOG = {
  monty: { k: 1.08, sit: [0.92, 0.086, 0.100], wag: 0.8, eyes: [0x9fd0ee, 0x3f86bf, 0x10202e, 0x1c1210], lid: 0x5a5b60, head: [1.20, 1.34], fur: [38, 84, 0.50], collar: { web: 0xb8453c, clasp: 0xd9b45a, tag: 'bone', tagC: 0xe0bd62 } },
  toka: { k: 1.06, sit: [0.92, 0.082, 0.100], wag: 0.7, eyes: [0xa8713a, 0x5e3818, 0x1e120a, 0x1c1210], lid: 0xf2ebe6, head: [1.20, 1.34], fur: [40, 88, 0.80], collar: { web: 0x2f7f76, clasp: 0xe2d2a2, tag: 'bone', tagC: 0xc9d2d6 } },
  moomoo: { k: 0.64, sit: [0.52, 0.076, 0.066], wag: 1.15, eyes: [0x94643a, 0x4c2e18, 0x140d08, 0x1c1210], lid: 0x2c292b, head: [1.22, 1.36], fur: [38, 84, 0.56], collar: { web: 0xe0ad38, clasp: 0x6f9fb8, tag: 'drop', tagC: 0xe8bd55 } },
  toby: { k: 0.62, sit: [0.52, 0.076, 0.066], wag: 0, eyes: [0x9c6a3a, 0x54321a, 0x180e08, 0x1c1210], lid: 0xc8783c, head: [1.22, 1.36], fur: [38, 84, 0.52], collar: { web: 0x3f63b0, clasp: 0xd9b45a, tag: 'bone', tagC: 0xe0bd62 } },
  totcho: { k: 0.62, sit: [0.52, 0.080, 0.066], wag: 0.9, eyes: [0x94703e, 0x4e381c, 0x160e08, 0x1c1210], lid: 0xc99a62, head: [1.20, 1.34], fur: [30, 62, 0.60], collar: { web: 0xb0557e, clasp: 0xe2d2a2, tag: 'heart', tagC: 0xe0ac40 } },
};
// how far forward the face is at a place, so that lines can be laid on it
const front = (g) => { const p = g.attributes.position; return (x, y) => { let z = -1, w = 1e9, z1 = 0; for (let i = 0; i < p.count; i++) { const dx = p.getX(i) - x, dy = p.getY(i) - y, d = dx * dx + dy * dy, q = p.getZ(i); if (d < 2.5e-5 && q > z) z = q; if (d < w) { w = d; z1 = q; } } return z < 0 ? z1 : z; }; };
// nose, smile and tongue, set on the head where the sculpt says the muzzle ends
export function dogFace(pet) {
  const J = (n) => pet.data.J[pet.data.def.bones.indexOf(n)], hj = J('head'), jj = J('jaw'), a = pet.data.p.at, u = a[3], mz = a[4], at = front(pet.data.g), g = new THREE.Group(), jaw = pet.rig.b.jaw, end = 2.9 + mz, swap = [];
  const mesh = (geo, c, r, o = {}) => { const real = lit(new THREE.MeshStandardMaterial({ color: c, roughness: r, envMapIntensity: 1.1 }), { key: 'face' }), m = new THREE.Mesh(geo, real); m.receiveShadow = true; swap.push([m, real, o.only ? new THREE.MeshBasicMaterial({ color: 0xffffff }) : flat(o.flat ?? c)]); if (o.only) { m.visible = false; m.userData.only = 1; } return m; }, ball = (s, t = 14) => new THREE.SphereGeometry(1, s, t);
  const n = mesh(ball(22, 16), 0x17120f, 0.34, { flat: 0x2c262e }); n.position.set(-hj[0], a[6] - 0.84 * u - hj[1], a[7] + (end + 0.80) * u - hj[2]); n.scale.set(0.74 * u, 0.52 * u, 0.50 * u); g.add(n); const gl = mesh(ball(10, 8), 0xffffff, 0.2, { only: 1 }); gl.position.set(-0.20 * u - hj[0], a[6] - 0.52 * u - hj[1], a[7] + (end + 1.08) * u - hj[2]); gl.scale.set(0.17 * u, 0.09 * u, 0.09 * u); g.add(gl);
  const surf = (X, Y, o) => new THREE.Vector3(X * u - hj[0], a[6] + Y * u - hj[1], at(X * u, a[6] + Y * u) + o - hj[2]), line = (q) => g.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(q), 12, 0.050 * u, 6), 0x2e1f1e, 0.6, { flat: 0x3e2a30 }));
  line([surf(0, -1.28, 0.0008), surf(0, -1.98, 0.0010)]); for (const s of [1, -1]) line([surf(0, -1.98, 0.0010), surf(s * 0.38, -2.18, 0.0012), surf(s * 0.80, -2.10, 0.0014), surf(s * 1.18, -1.72, 0.0018)]);
  const t = (pet.tongue = new THREE.Group()), tg = mesh(ball(16, 12), 0xd9707a, 0.36, { flat: 0xf2808c }), mid = mesh(new THREE.BoxGeometry(0.07 * u, 1.0 * u, 0.05 * u), 0xb9505e, 0.5, { flat: 0xd85a70 }); tg.scale.set(0.50 * u, 0.85 * u, 0.17 * u); tg.position.set(0, -0.62 * u, 0.10 * u); mid.position.set(0, -0.55 * u, 0.25 * u); t.add(tg, mid); const p = surf(0, -2.12, -0.0006); t.position.set(p.x + hj[0] - jj[0], p.y + hj[1] - jj[1], p.z + hj[2] - jj[2]); t.rotation.x = -0.25; t.scale.setScalar(0.001); jaw.add(t);
  const maw = mesh(ball(16, 12), 0x3c1118, 0.6, { flat: 0x6e2636 }), wet = mesh(ball(12, 10), 0xc9626c, 0.4, { flat: 0xf2808c }), m = (pet.maw = new THREE.Group()), q = surf(0, -2.0, -0.0004); maw.scale.set(0.62 * u, 0.78 * u, 0.22 * u); wet.scale.set(0.38 * u, 0.30 * u, 0.30 * u); wet.position.set(0, -0.44 * u, 0.12 * u); m.add(maw, wet); m.position.copy(q); m.position.y -= 0.15 * u; m.scale.setScalar(0.001); g.add(m);
  pet.rig.b.head.add(g); return swap;
}
// mouth and tongue follow what the dog is up to
export function dogMouth(pet, dt, st) {
  const m = (pet.mw = (pet.mw || 0) + ((st.mouth || 0) - (pet.mw || 0)) * Math.min(1, dt * 12)); pet.maw.visible = m > 0.04; pet.maw.scale.set(0.5 + 0.5 * Math.min(1, m), Math.max(0.01, Math.min(1.1, m)), 0.6 + 0.4 * Math.min(1, m));
  const k = (pet.tg = (pet.tg || 0) + ((st.tongue || 0) - (pet.tg || 0)) * Math.min(1, dt * 9)), pant = Math.sin(pet.rig.t * 13); pet.tongue.visible = k > 0.03; pet.tongue.scale.set(0.6 + 0.4 * k, Math.max(0.01, k * (1 + 0.07 * pant)), 0.6 + 0.4 * k); pet.tongue.rotation.x = -0.2 - 0.14 * pant * k - Math.min(0.9, (st.speed || 0) * 0.05);
}
