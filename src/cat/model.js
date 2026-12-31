import * as THREE from 'three'; import { readPack } from '../core/pack.js'; import { furMaterial, hairMaterial, eyeMaterial } from './material.js'; import { Rig } from './rig.js'; import { collar } from './collar.js'; import { DOG, dogFace, dogMouth } from './dogs.js';
// One cat: skinned body, stacked fur layers, loose guard hairs, whiskers and eyes.
const F = (a, k) => { const o = new Float32Array(a.length); for (let i = 0; i < a.length; i++) o[i] = a[i] / k; return o; };
export function parseCat(buf, rigDef, lod) {
  const p = readPack(buf), n = p.pos.length / 3, J = []; for (let i = 0; i < p.joints.length; i += 3) J.push([p.joints[i], p.joints[i + 1], p.joints[i + 2]]);
  const g = new THREE.BufferGeometry(), at = (g2, k, a, s, nr) => g2.setAttribute(k, new THREE.BufferAttribute(a, s, nr));
  at(g, 'position', F(p.pos, 60000), 3); at(g, 'normal', p.nrm, 3, true); at(g, 'uv', p.uv, 2, true); at(g, 'skinIndex', p.si, 4); at(g, 'skinWeight', p.sw, 4, true); at(g, 'fur', p.fur, 4, true); at(g, 'cao', p.ao, 1, true); g.setIndex(new THREE.BufferAttribute(p.idx, 1)); g.userData.n = n;
  const far = new THREE.BufferGeometry(); for (const k in g.attributes) far.setAttribute(k, g.attributes[k]); far.setIndex(lod ? new THREE.BufferAttribute(new Uint16Array(lod), 1) : g.index);
  return { p, g, far, J, def: rigDef, eye: p.eye };
}
export function shellGeo(d, count, idx = d.g.index) {
  const g = new THREE.InstancedBufferGeometry(); for (const k in d.g.attributes) g.setAttribute(k, d.g.attributes[k]); g.setIndex(idx); const s = new Float32Array(count); for (let i = 0; i < count; i++) s[i] = (i + 1) / count; g.setAttribute('shell', new THREE.InstancedBufferAttribute(s, 1)); g.instanceCount = count; return g;
}
const ribbon = (seg) => { const p = [], x = []; for (let i = 0; i <= seg; i++) p.push(-1, i / seg, 0, 1, i / seg, 0); for (let i = 0; i < seg; i++) x.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2); return [p, x]; };
export function hairGeo(d, count) { // guard hairs, as one thin ribbon drawn many times
  const g = new THREE.InstancedBufferGeometry(), [p, x] = ribbon(3), P = d.p, n = Math.min(count, P.hp.length / 3), I = (k, a, s, nr) => g.setAttribute(k, new THREE.InstancedBufferAttribute(a, s, nr)); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(x);
  I('hp', F(P.hp, 60000), 3); I('hn', P.hn, 3, true); I('hc', P.hc, 4, true); I('huv', P.huv, 2, true); I('skinIndex', P.hsi, 4); I('skinWeight', P.hsw, 4, true); g.instanceCount = n; return g;
}
export function whiskerGeo(d) {
  const g = new THREE.InstancedBufferGeometry(), [p, x] = ribbon(9), w = d.p.wh, n = w.length / 10, a = new Float32Array(n * 3), b = new Float32Array(n * 4), c = new Float32Array(n * 2), si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) { const o = i * 10; a.set(w.subarray(o, o + 3), i * 3); b.set(w.subarray(o + 3, o + 7), i * 4); c[i * 2] = w[o + 7]; c[i * 2 + 1] = w[o + 8]; si[i * 4] = w[o + 9]; sw[i * 4] = 255; }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(x); const I = (k, v, s, nr) => g.setAttribute(k, new THREE.InstancedBufferAttribute(v, s, nr)); I('hp', a, 3); I('hd', b, 4); I('hw', c, 2); I('skinIndex', si, 4); I('skinWeight', sw, 4, true); g.instanceCount = n; return g;
}
export class Cat {
  constructor(id, data, tex, q) {
    this.id = id; this.data = data; this.q = q; const rig = (this.rig = new Rig(data, DOG[id])), u = (this.u = furMaterial.uniforms(tex, id)); this.group = new THREE.Group(); this.body = new THREE.Group(); this.group.add(this.body);
    const mk = (g, m, o = {}) => { const s = new THREE.SkinnedMesh(g, m); s.bind(rig.skeleton, new THREE.Matrix4()); s.frustumCulled = false; Object.assign(s, o); this.body.add(s); return s; };
    this.body.add(rig.bones[0]);
    this.skin = mk(data.g, furMaterial.make(u, 0), { castShadow: true, receiveShadow: true });
    if (q.shells) this.shells = mk(shellGeo(data, q.shells), furMaterial.make(u, q.shells), { receiveShadow: true, renderOrder: 2 });
    if (q.hairs) this.hairs = mk(hairGeo(data, id === 'reggie' ? q.hairs * 1.3 : q.hairs), hairMaterial(u, false, id), { receiveShadow: true, renderOrder: 3 });
    this.whiskers = mk(whiskerGeo(data), hairMaterial(u, true, id), { renderOrder: 4 });
    const E = data.eye, r = E[12], eg = new THREE.SphereGeometry(r, 40, 28), hj = data.J[data.def.bones.indexOf('head')]; this.eyeU = eyeMaterial.uniforms(id);
    this.eyes = [1, -1].map((s) => { const m = new THREE.Mesh(eg, eyeMaterial.make(this.eyeU, u, s)); m.position.set(E[0] * s - hj[0], E[1] - hj[1], E[2] - hj[2]); const f = new THREE.Vector3(E[9] * s, E[10], E[11]); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), f); m.userData = { f, s, at: m.position.clone(), in: m.position.clone().addScaledVector(f, DOG[id] ? -0.50 * r : 0), k: DOG[id] ? 0.84 : 1 }; m.position.copy(m.userData.in); m.scale.setScalar(m.userData.k); m.receiveShadow = true; m.renderOrder = 1; rig.b.head.add(m); return m; });
    this.col = collar(id, data, rig); this.dog = DOG[id]; if (this.dog) { this.face = dogFace(this); rig.b.head.scale.setScalar(this.dog.head[0]); this.seat = 0.0465; } this.blink = 2; this.bl = 0;
  }
  pose(dt, st) { this.rig.pose(dt, st); if (this.dog) dogMouth(this, dt, st); const E = this.eyeU; this.blink -= dt; if (this.blink < 0) { this.blink = 1.8 + Math.random() * 4.5; this.bl = 1; } this.bl = Math.max(0, this.bl - dt * 6.5); const c = Math.max(Math.sin(this.bl * Math.PI), st.squint || 0, st.lid ?? (this.painted ? 0.02 : 0.10)); E.uLid.value = c; E.uPupil.value += ((st.wide ?? 0.46) - E.uPupil.value) * Math.min(1, dt * 5); this.col?.update(dt, this.rig, st); }
  // up close the full coat; from behind, at a run, the same fur in fewer layers over a lighter mesh
  near(on) { if (this.isNear === on) return; this.isNear = on; const d = this.data, q = this.q; if (this.hairs) { const g = this.hairs.geometry; g.instanceCount = Math.round((this.nH ??= g.instanceCount) * (on ? 1 : 0.55)); } if (this.shells) this.shells.geometry = on ? (this.gN ||= shellGeo(d, q.shells)) : (this.gF ||= shellGeo(d, q.run || q.shells, d.far.index)); this.skin.geometry = on || !q.light ? d.g : d.far; if (this.ink) this.ink.geometry = this.skin.geometry; }
  thin(k) { if (this.hairs) this.nH = Math.round((this.nH || 0) * k); this.q.run = Math.max(6, Math.round((this.q.run || this.q.shells) * k)); this.gF?.dispose(); this.gF = null; if (!this.isNear) { this.isNear = null; this.near(false); } }
  setShells(on) { if (this.shells) this.shells.visible = on; if (this.hairs) this.hairs.visible = on; }
  warp(x, y, z) { this.rig.flow.set(x, y, z); }
}
