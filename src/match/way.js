// Where your sign points. The nearest thing is the one with the shortest walk: through doors and up stairs, not straight through the ceiling.
// Only for the eyes: nothing here goes into a save, uses chance or changes the match.
const STOREY = 1.8 // metres above or below you, measured from the ground there: another floor
const OTHER = 8    // so many metres further may the thing on your own floor be
// Is somebody on the flight of stairs from p to q?
const on = (a, p, q) => { const x = q.x - p.x, z = q.z - p.z, l = x * x + z * z || 1, t = ((a.x - p.x) * x + (a.z - p.z) * z) / l, u = Math.abs((a.x - p.x) * z - (a.z - p.z) * x) / Math.sqrt(l); return t > .04 && t < .96 && u < .8 && Math.abs(p.y + (q.y - p.y) * t - a.y) < .55 }
const hyp = (a, b) => { const x = a.x - b.x, z = a.z - b.z; return Math.sqrt(x * x + z * z) }
const away = (a, b) => { const x = a.x - b.x, y = a.y - b.y, z = a.z - b.z; return Math.sqrt(x * x + y * y + z * z) }

export class Way {
  constructor(world) { this.world = world; this.kept = {}; this.flights = [] }
  y(o) { return o.y ?? this.world.height(o.x, o.z) }
  // How high above the ground: on a hillside two things lie at different heights and still on the same floor
  lift(o) { return this.y(o) - this.world.height(o.x, o.z) }
  floor(a, o) { const d = this.lift(o) - this.lift(a), y = this.y(o) - this.y(a); return d > STOREY && y > 1.2 ? 1 : d < -STOREY && y < -1.2 ? -1 : 0 }
  house(p, more = 0) {
    for (const h of this.world.housesAt?.(p.x, p.z) || []) { const x = p.x - h.x, z = p.z - h.z, c = Math.cos(h.ry), s = Math.sin(h.ry); if (Math.abs(c * x - s * z) < h.W / 2 + more && Math.abs(s * x + c * z) < h.D / 2 + more) return h }
    return null
  }
  // The walk to it: how many metres, which floor, and the first door or flight of stairs on the way when it is not simply ahead
  route(a, o) {
    // In the middle of a flight no floor is the right one to start from: go by its two ends
    for (const f of this.flights) if (on(a, f.p, f.q)) {
      const [r, e] = [f.p, f.q].map(e => [this.from(e, o), e]).sort((p, q) => p[0].walk + away(a, p[1]) - q[0].walk - away(a, q[1]))[0]
      return { ...r, walk: r.walk + away(a, e), floor: this.floor(a, o), go: away(a, e) > 1.2 ? { ...e } : r.go }
    }
    return this.from(a, o)
  }
  from(a, o) {
    const w = this.world, y = this.y(o), floor = this.floor(a, o), l = w.path?.(a, { x: o.x, y, z: o.z }) || [], flat = hyp(a, o)
    if (!l.length) return { o, floor, go: null, walk: flat + (floor ? 25 : 0) }
    let walk = 0, go = null, p = a, h = this.lift(a); const mine = this.house(a), its = this.house(o)
    for (const q of l) {
      const d = hyp(p, q), k = this.lift(q), step = Math.abs(k - h) > 1.2 && this.house(q, .5); walk += Math.sqrt(d * d + (q.y - p.y) ** 2); if (step && p !== a) this.learn(p, q)
      if (!go) {
        if (step) go = hyp(a, p) > 1.6 ? p : q
        else if (q.door != null && hyp(a, q) > 1.6) { const b = this.house(q, .8); if (b && (b === mine || b === its)) go = q }
      }
      p = q; h = k
    }
    const miss = hyp(p, o) + Math.abs(p.y - y); if (miss > 2.6) walk += 40 + miss * 3 // nobody can walk quite there
    return { o, floor, go: go && hyp(go, o) > 1.5 ? { x: go.x, y: go.y, z: go.z } : null, walk: Math.max(walk, flat) }
  }
  learn(p, q) { const l = this.flights; if (l.some(f => away(f.p, p) + away(f.q, q) < 1 || away(f.p, q) + away(f.q, p) < 1)) return; l.unshift({ p: { x: p.x, y: this.y(p), z: p.z }, q: { x: q.x, y: q.y, z: q.z } }); if (l.length > 12) l.length = 12 }
  // The best of a list. It stays the best until it is gone or another is clearly nearer, so the sign does not jump.
  pick(a, key, now, list, ok) {
    const k = this.kept[key] ||= { o: null, at: -9 }; let b = null
    if (k.o && ok(k.o) && hyp(a, k.o) < 220) { b = this.route(a, k.o); if (now - k.at < 1 && now >= k.at) return b }
    k.at = now; const l = [], most = b ? b.walk * .6 : 1e9
    for (const o of list()) if (o !== k.o && ok(o)) { const d = hyp(a, o); if (d < most) l.push({ o, d }) }
    if (l.length > 14) { l.sort((p, q) => p.d - q.d); l.length = 14 }
    for (const q of l) q.s = q.d + (this.floor(a, q.o) ? 20 : 0)
    l.sort((p, q) => p.s - q.s); let best = b, cost = b ? Math.min(most, b.walk - 8) : 1e9
    for (let i = 0, n = 0; i < l.length && n < (b ? 3 : 7); i++) { if (l[i].d >= cost) continue; n++; const r = this.route(a, l[i].o), c = r.walk + (r.floor ? OTHER : 0); if (c < cost) { cost = c; best = r } }
    k.o = best ? best.o : null; return best
  }
}
