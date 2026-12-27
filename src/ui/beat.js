// One heartbeat for menus, controllers and the scene behind the menus. The controller is read exactly once a picture, whoever asks first.
import { poll } from './pad.js'
const L = new Set(); let last = -1, on = false
export function sense() { const t = globalThis.document?.timeline?.currentTime ?? performance.now(); if (t === last) return; last = t; poll() }
export function each(f) { L.add(f); if (!on && globalThis.requestAnimationFrame) { on = true; let was = performance.now(); const go = t => { requestAnimationFrame(go); const dt = Math.min(.1, Math.max(0, (t - was) / 1000)); was = t; sense(); for (const f of L) f(dt, t) }; requestAnimationFrame(go) } return () => L.delete(f) }
