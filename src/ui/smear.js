// Motion blur for the choice: when it jumps, a few stretched, see-through copies of its plate rush from the old item to the new one. Each lags a little more than the one before,
// so together they are thick in front and thin behind, like a long exposure. Only transform and opacity move, the graphics chip does the rest. It never covers the words of the item you land on.
export const TIME = 150
const N = 6, ease = t => 1 - (1 - t) ** 3, mix = (a, b, t) => a + (b - a) * t
export class Smear {
  constructor(box) { this.box = box; box.innerHTML = '<i></i>'.repeat(N); this.i = [...box.children]; this.run = [] }
  // from, to: rectangles on the screen {x, y, w, h}
  go(from, to) {
    for (const a of this.run) a.cancel(); this.run.length = 0
    const dx = to.x + to.w / 2 - from.x - from.w / 2, dy = to.y + to.h / 2 - from.y - from.h / 2; if (Math.abs(dx) + Math.abs(dy) < 4) return
    const flat = Math.abs(dx) / (to.w + from.w) > Math.abs(dy) / (to.h + from.h), K = 7
    for (let k = 0; k < N; k++) {
      const F = []
      for (let s = 0; s <= K; s++) {
        const t = s / K, lead = ease(Math.min(1, t * 1.7)), lag = ease(Math.max(0, Math.min(1, t * 1.7 - .1 - k * .13))), wide = 1 - .16 * Math.sin(Math.PI * t) * (k / N)
        let x0, x1, y0, y1
        if (flat) { const a = mix(from.x, to.x, lead), b = mix(from.x + from.w, to.x + to.w, lead), c = mix(from.x, to.x, lag), d = mix(from.x + from.w, to.x + to.w, lag); x0 = Math.min(a, c); x1 = Math.max(b, d); y0 = mix(from.y, to.y, lead); y1 = mix(from.y + from.h, to.y + to.h, lead); if (dx > 0) x1 = Math.min(x1, to.x); else x0 = Math.max(x0, to.x + to.w); const m = (y0 + y1) / 2, h = (y1 - y0) / 2 * wide; y0 = m - h; y1 = m + h } else { const a = mix(from.y, to.y, lead), b = mix(from.y + from.h, to.y + to.h, lead), c = mix(from.y, to.y, lag), d = mix(from.y + from.h, to.y + to.h, lag); y0 = Math.min(a, c); y1 = Math.max(b, d); x0 = mix(from.x, to.x, lead); x1 = mix(from.x + from.w, to.x + to.w, lead); if (dy > 0) y1 = Math.min(y1, to.y); else y0 = Math.max(y0, to.y + to.h); const m = (x0 + x1) / 2, w = (x1 - x0) / 2 * wide; x0 = m - w; x1 = m + w }
        F.push({ transform: `translate(${x0.toFixed(1)}px,${y0.toFixed(1)}px) scale(${(Math.max(0, x1 - x0) / 100).toFixed(4)},${(Math.max(0, y1 - y0) / 100).toFixed(4)})`, opacity: (s === K ? 0 : .3 * (1 - t * .75)).toFixed(3) })
      }
      this.run.push(this.i[k].animate(F, { duration: TIME, easing: 'linear' }))
    }
  }
}
