import * as THREE from 'three'; import { S } from './fx.js';
// What a pet leaves behind it. A few light sprites a second from the shared pool, so none of them costs a phone much.
const R = () => Math.random() - 0.5, C = new THREE.Color(), pick = (a) => a[(Math.random() * a.length) | 0];
const KIND = {
  bubbles: [12, () => ({ s: S.BUBBLE, size: 0.022 + Math.random() * 0.030, vy: 0.45 + Math.random() * 0.4, life: 1.1, drag: 0.6, color: 0xe4f6ff, rot: R() * 0.6, k: 1 })],
  petals: [15, () => ({ s: S.SCALE, size: 0.022 + Math.random() * 0.012, vy: 0.25 + Math.random() * 0.5, life: 1.2, g: 0.7, drag: 0.8, spin: 3 + R() * 3, color: pick([0xffb3c9, 0xffd3de, 0xff93b4]) })],
  leaves: [13, () => ({ s: S.SCALE, size: 0.028 + Math.random() * 0.016, vy: 0.5 + Math.random() * 0.5, life: 1.1, g: 1.5, drag: 0.8, spin: 4 + R() * 4, color: pick([0xe08a2c, 0xc9482a, 0xe9b83c, 0x8f9e3c]) })],
  snow: [20, () => ({ s: S.FLUFF, size: 0.020 + Math.random() * 0.022, vy: 0.3 + Math.random() * 0.4, life: 1.1, g: 0.5, drag: 0.8, spin: R(), color: 0xf4faff, k: 1.8 })],
  hearts: [9, () => ({ s: S.HEART, size: 0.030 + Math.random() * 0.018, vy: 0.55 + Math.random() * 0.3, life: 1, drag: 0.6, rot: R() * 0.7, spin: R(), color: pick([0xff5a7a, 0xff86a0, 0xf03f5f]) })],
  paws: [9, (i) => ({ s: S.PAW, size: 0.036, x: (i % 2 ? 1 : -1) * 0.10, vx: 0, vy: 0.16, life: 1, drag: 1.5, rot: R() * 0.5, color: pick([0xffd27a, 0xffe6b0, 0xf7b65a]) })],
  stars: [15, () => ({ s: S.STAR, size: 0.022 + Math.random() * 0.024, vy: 0.4 + Math.random() * 0.5, life: 0.9, g: 0.7, drag: 0.6, rot: R() * 2, spin: R() * 4, color: pick([0xffe27a, 0xfff3c4, 0xffc94a]), k: 1.25, add: 0.25 })],
  rainbow: [26, (i) => ({ s: S.STAR, size: 0.034, y: 0.16 + 0.07 * Math.sin(i * 0.45), x: 0.06 * Math.sin(i * 0.31), vx: 0, vy: 0.05, vz: 0, life: 0.85, rot: i * 0.3, color: C.setHSL((i * 0.043) % 1, 0.9, 0.6).getHex(), k: 1.1, add: 0.15 })],
};
export class Trail {
  constructor() { this.t = 0; this.i = 0; }
  // still: sitting on the menu, where they drift round the pet instead of streaming away
  run(id, P, dt, x, y, z, still) { const K = KIND[id]; if (!K || dt <= 0) return; this.t += dt * K[0] * (still ? 0.6 : 1); let n = 0; while (this.t > 1 && n++ < 4) { this.t--; const o = K[1](this.i++), w = still ? 0.62 : 0.26; P.add({ vx: R() * 0.5, vz: 0.3 + Math.random() * 0.4, ...o, x: x + (still ? R() * w : o.x ?? R() * w), y: y + (o.y ?? 0.06 + Math.random() * 0.26), z: z + (still ? R() * 0.3 + 0.1 : 0.2) }); } if (this.t > 1) this.t = 0; }
}
