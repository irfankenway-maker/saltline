// Moving through a page: which direction counts, how often a held one repeats, and which item lies that way. No page needed, tested in tests/match-ui.test.js.
// Every page states its own neighbours: it is made of zones (a list, a row or a grid) and says which zone lies left, right, above and below. Nothing is guessed.
export const WAIT = 320, STEP = 110
// One direction at a time; a diagonal keeps the way it was going. How long it is held is counted in pictures, none longer than 50 ms: when the machine stalls for a moment, a short press must not turn into a long one.
export class Steer {
  constructor() { this.x = this.y = 0; this.t = 0; this.c = 0; this.l = 0 }
  read(x, y, now) {
    this.c += Math.min(50, Math.max(0, now - this.l)); this.l = now; now = this.c
    const X = Math.abs(x), Y = Math.abs(y); if (X && Y) { const lean = this.x ? .15 : this.y ? -.15 : 0; if (X + lean >= Y) y = 0; else x = 0 }
    x = Math.sign(x); y = Math.sign(y); if (!x && !y) { this.x = this.y = 0; return null }
    const d = x < 0 ? 'left' : x > 0 ? 'right' : y < 0 ? 'up' : 'down'
    if (x !== this.x || y !== this.y) { this.x = x; this.y = y; this.t = now + WAIT; return { d, fresh: true } }
    if (now < this.t) return null; this.t = Math.max(this.t + STEP, now + STEP / 2); return { d, fresh: false }
  }
}
export const BACK = { left: 'right', right: 'left', up: 'down', down: 'up' }
// zones: [{ id, cols, items: [key, ...], on, left, right, up, down }]. A link is the name of a zone, or a list of names (the first that has items counts). box(key) gives {x, y} of the middle, only used to come into a zone at the right height.
export class Nav {
  constructor(box) { this.box = box; this.zones = []; this.trail = [] }
  set(zones) { this.zones = zones.filter(z => z.items.length); this.trail = this.trail.filter(s => this.find(s.from) && this.find(s.to)) }
  find(key) { for (const z of this.zones) { const i = z.items.indexOf(key); if (i >= 0) return { z, i } } return null }
  forget() { this.trail.length = 0 }
  // The item that way, or null at an edge. Turning round always leads back to where you came from.
  go(key, d) {
    const at = this.find(key); if (!at) return this.zones[0]?.items[0] ?? null
    const last = this.trail[this.trail.length - 1]; if (last && last.to === key && last.d === BACK[d]) { this.trail.pop(); return last.from }
    const to = this.look(at, d); if (to === null) return null; this.trail.push({ from: key, to, d }); if (this.trail.length > 60) this.trail.shift(); return to
  }
  look({ z, i }, d) {
    const n = z.items.length, c = Math.min(z.cols || 1, n), col = i % c, row = Math.floor(i / c), rows = Math.ceil(n / c)
    if (d === 'left' && col) return z.items[i - 1]; if (d === 'right' && col < c - 1 && i + 1 < n) return z.items[i + 1]
    if (d === 'up' && row) return z.items[i - c]; if (d === 'down' && row < rows - 1) return z.items[Math.min(n - 1, i + c)]
    const link = [].concat(z[d] || []).map(id => this.zones.find(q => q.id === id)).find(Boolean); return link ? this.enter(link, z.items[i], d) : null
  }
  // Coming into another zone: a zone with a choice of its own (tabs) is entered there, any other one straight across.
  enter(z, from, d) {
    if (z.on && z.items.includes(z.on)) return z.on
    const c = Math.min(z.cols || 1, z.items.length), rows = Math.ceil(z.items.length / c), side = d === 'left' || d === 'right', p = this.box(from)
    const edge = z.items.filter((k, i) => d === 'right' ? i % c === 0 : d === 'left' ? i % c === c - 1 || i === z.items.length - 1 : d === 'down' ? i < c : Math.floor(i / c) === rows - 1)
    let b = edge[0], best = 1e9; for (const k of edge) { const q = this.box(k), e = Math.abs(side ? q.y - p.y : q.x - p.x); if (e < best - .5) { best = e; b = k } } return b
  }
}
