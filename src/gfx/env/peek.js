// Seen from a room most of the town lies behind walls. This looks round in 256 directions on the floor one stands on and
// notes in which of them a window or a doorway leads out of the house; what lies in no such direction need not be drawn.
// Doors count as open. In stair halls and doorways it gives no verdict: there one sees through more than one floor.
const N = 256, TAU = Math.PI * 2
export class Peek {
  constructor() { this.bin = new Uint8Array(N); this.on = false; this.home = null; this.x = this.z = 0 }
  look(h, x, y, z) {
    this.on = false; this.home = h; this.x = x; this.z = z; if (!h || h.open) return
    const c = Math.cos(h.ry), s = Math.sin(h.ry), dx = x - h.x, dz = z - h.z, lx = dx * c - dz * s, lz = dx * s + dz * c, ly = y - h.y; let room = null
    for (const r of h.rooms) if (ly > r.y && ly < r.y + 2.9 && lx > r.x0 + .05 && lx < r.x1 - .05 && lz > r.z0 + .05 && lz < r.z1 - .05) { room = r; break }
    if (!room) return; for (const f of h.flights) if ((f.y === room.y || f.y + 3 === room.y) && f.x1 > room.x0 && f.x0 < room.x1 && f.z1 > room.z0 && f.z0 < room.z1) return
    const B = this.bin; for (let i = 0; i < N; i++) {
      const a = (i + .5) / N * TAU, wx = Math.sin(a), wz = Math.cos(a), ux = wx * c - wz * s, uz = wx * s + wz * c; let open = 1
      for (const w of h.walls) { if (w.y !== room.y) continue; const along = w.ax ? uz : ux, over = w.ax ? ux : uz, t = (w.at - (w.ax ? lx : lz)) / over; if (!(t > 0) || t > 60) continue; const p = (w.ax ? lz : lx) + along * t; if (p < w.a - .02 || p > w.b + .02) continue; let hole = false; const m = .06 + t * .013 + w.t * .5 * Math.min(4, Math.abs(along / over)); for (const o of w.holes) if (p > o.s - o.w / 2 - m && p < o.s + o.w / 2 + m) { hole = true; break } if (!hole) { open = 0; break } }
      B[i] = open }
    this.on = true
  }
  // Can something of radius r round this point be seen at all?
  sees(x, z, r) {
    if (!this.on) return true; const dx = x - this.x, dz = z - this.z, d = Math.sqrt(dx * dx + dz * dz); if (d < r + .5) return true
    const a = Math.atan2(dx, dz), e = Math.asin(r / d), i0 = Math.floor((a - e) / TAU * N) - 1, i1 = Math.floor((a + e) / TAU * N) + 1, B = this.bin; for (let i = i0; i <= i1; i++) if (B[i & (N - 1)]) return true
    return false
  }
}
