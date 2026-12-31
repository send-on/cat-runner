// Swipes on a phone, arrows or WASD on a keyboard, and gamepads. A swipe counts as soon as the finger has moved far enough, so nothing waits for it to lift.
export class Input {
  constructor(el, on) {
    this.on = on; this.t = null; const min = () => Math.max(18, Math.min(innerWidth, innerHeight) * 0.045); let last = 0;
    el.addEventListener('pointerdown', (e) => { if (e.target.closest?.('button,a,input,.panel')) return; this.t = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), n: 0 }; });
    el.addEventListener('pointermove', (e) => { const p = this.t; if (!p || p.id !== e.pointerId) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; if (Math.max(Math.abs(dx), Math.abs(dy)) < min()) return; this.on(Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down'); p.x = e.clientX; p.y = e.clientY; p.n++; });
    const up = (e) => { const p = this.t; if (!p || p.id !== e.pointerId) return; this.t = null; if (e.type === 'pointerup' && !p.n && performance.now() - p.t < 260) { const n = performance.now(); this.on(n - last < 320 ? 'double' : 'tap', e); last = n - last < 320 ? 0 : n; } }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    const K = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', Space: 'up', ArrowDown: 'down', KeyS: 'down', KeyE: 'move', ShiftLeft: 'move', KeyF: 'move', Escape: 'pause', KeyP: 'pause', Enter: 'go' }; addEventListener('keydown', (e) => { const k = K[e.code]; if (!k || e.repeat) return; if (/^(Arrow|Space)/.test(e.code)) e.preventDefault(); this.on(k, e); }); this.pad = {};
  }
  poll() { const p = navigator.getGamepads?.()?.[0]; if (!p) return; const s = { left: p.axes[0] < -0.5 || p.buttons[14]?.pressed, right: p.axes[0] > 0.5 || p.buttons[15]?.pressed, up: p.axes[1] < -0.6 || p.buttons[12]?.pressed || p.buttons[0]?.pressed, down: p.axes[1] > 0.6 || p.buttons[13]?.pressed || p.buttons[1]?.pressed, move: p.buttons[2]?.pressed || p.buttons[5]?.pressed, pause: p.buttons[9]?.pressed }; for (const k in s) { if (s[k] && !this.pad[k]) this.on(k); this.pad[k] = s[k]; } }
}
