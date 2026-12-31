// GraphicsSettings: one place that says what each quality level draws.
// Ultra / High / Performance can be picked in Settings or with ?q=ultra|high|performance; Auto starts from the device and steps down when frames run slow.
export const GraphicsSettings = {
  ultra: { name: 'ultra', label: 'Ultra', pr: 2, maxPx: 5.2e6, msaa: 4, cascades: true, shadow: 3072, shadowFar: 46, shells: 26, menuShells: 30, hairs: 20000, physical: true, tex: 1, aniso: 12, gtao: 14, ssr: 40, volumetric: 26, volScale: 2, bloom: 6, dof: 24, exposure: true, lens: true, fxaa: false, motes: 900, points: 4, detail: 1, view: 92, water: 2, parts: 900 },
  high: { name: 'high', label: 'High', pr: 1.6, maxPx: 2.6e6, msaa: 4, cascades: true, shadow: 2048, shadowFar: 40, shells: 18, menuShells: 26, hairs: 14000, physical: true, tex: 1, aniso: 8, gtao: 8, ssr: 24, volumetric: 14, volScale: 3, bloom: 5, dof: 14, exposure: true, lens: true, fxaa: false, motes: 520, points: 3, detail: 1, view: 84, water: 2, parts: 700 },
  performance: { name: 'performance', label: 'Performance', pr: 1.5, maxPx: 1.15e6, msaa: 0, cascades: false, shadow: 1280, shadowFar: 17, shells: 11, menuShells: 18, hairs: 7000, physical: false, tex: 0.5, aniso: 4, gtao: 0, ssr: 0, volumetric: 0, volScale: 0, bloom: 4, dof: 0, exposure: false, lens: false, fxaa: true, motes: 160, points: 1, detail: 0, view: 66, water: 1, parts: 380 },
};
export function pickLevel(params, saved) {
  const q = params.get('q'); if (GraphicsSettings[q]) return [q, false]; if (GraphicsSettings[saved]) return [saved, false]; // [level, automatic]
  const touch = matchMedia('(pointer: coarse)').matches, cores = navigator.hardwareConcurrency || 4; return [touch ? 'performance' : cores >= 8 ? 'high' : 'performance', true];
}
// Holds the frame rate: first a softer picture, then the next level down.
export class Governor {
  constructor() { this.scale = 1; this.t = this.n = 0; this.cool = 2; this.slow = 0; this.fps = 60; }
  tick(dt) {
    this.t += dt; this.n++; if (this.t < 0.75) return false; const fps = (this.fps = this.n / this.t); this.t = this.n = 0; if (this.cool > 0) { this.cool--; return false; } const s = this.scale;
    if (fps < 40 && s <= 0.66) { if (++this.slow === 3) { this.slow = 0; this.onSlow?.(); return true; } } else this.slow = Math.max(0, this.slow - 1);
    if (fps < 52) this.scale = Math.max(0.55, s * (fps < 34 ? 0.8 : 0.91)); else if (fps > 58 && s < 1) this.scale = Math.min(1, s * 1.04); if (Math.abs(s - this.scale) > 0.012) { this.cool = 1; return true; } return false;
  }
}
