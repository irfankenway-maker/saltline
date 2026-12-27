// Everything solid, in a 3D grid, so a bullet or a pair of eyes only asks about what is close by.
// A solid is a box turned around y. `slope` makes it a roof: 1 = two sides with the ridge along its own z, 2 = one side rising towards its own +x.
const C = 4, LY = 3.2, Y0 = -10, NY = 26, TOP = Y0 + NY * LY
export class Space {
  constructor(land) { this.land = land; this.half = land.size / 2; this.n = Math.ceil(land.size / C); this.solids = [] }
  build() {
    const { n, half, solids } = this, m = solids.length
    const F = this.F = new Float64Array(m * 8); this.off = new Uint8Array(m); this.kind = new Uint8Array(m); this.stamp = new Uint32Array(m); this.shell = new Uint8Array(m); this.tick = 0
    solids.forEach((s, i) => { s.i = i; const q = i * 8; F[q] = s.x; F[q + 1] = s.y; F[q + 2] = s.z; F[q + 3] = s.hx; F[q + 4] = s.hy; F[q + 5] = s.hz; F[q + 6] = Math.cos(s.ry); F[q + 7] = Math.sin(s.ry); this.kind[i] = s.step ? 3 : s.slope || 0; this.off[i] = s.off ? 1 : 0; this.shell[i] = s.shell ? 1 : 0 })
    const cells = n * n * NY, start = this.start = new Int32Array(cells + 1); let list
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < m; i++) {
        const q = i * 8, x = F[q], y = F[q + 1], z = F[q + 2], a = F[q + 3], h = F[q + 4], b = F[q + 5], c = F[q + 6], s = F[q + 7], ac = Math.abs(c), as = Math.abs(s), ex = a * ac + b * as + .02, ez = a * as + b * ac + .02
        const x0 = this.cx(x - ex), x1 = this.cx(x + ex), z0 = this.cx(z - ez), z1 = this.cx(z + ez), y0 = this.cy(y - h - .02), y1 = this.cy(y + h + .02), r = C / 2 * (ac + as) + .02
        for (let iz = z0; iz <= z1; iz++) for (let ix = x0; ix <= x1; ix++) {
          const dx = (ix + .5) * C - half - x, dz = (iz + .5) * C - half - z
          if (Math.abs(c * dx - s * dz) > a + r || Math.abs(s * dx + c * dz) > b + r) continue
          for (let iy = y0; iy <= y1; iy++) { const k = (iy * n + iz) * n + ix; if (pass) list[start[k]++] = i; else start[k + 1]++ }
        }
      }
      if (!pass) { for (let k = 0; k < cells; k++) start[k + 1] += start[k]; list = this.list = new Int32Array(start[cells]) }
    }
    for (let k = cells; k > 0; k--) start[k] = start[k - 1]; start[0] = 0
  }
  cx(v) { const i = Math.floor((v + this.half) / C); return i < 0 ? 0 : i >= this.n ? this.n - 1 : i }
  cy(v) { const i = Math.floor((v - Y0) / LY); return i < 0 ? 0 : i >= NY ? NY - 1 : i }
  // First thing hit along a line. `any` stops at the first solid found (only "is something in between"). Water counts only when you look down on it.
  cast(ox, oy, oz, dx, dy, dz, max, any) {
    const { n, half, F, start, list, stamp, off, kind, land } = this, top = land.top, inv = 1 / C
    const ix_ = dx ? 1 / dx : 1e30, iy_ = dy ? 1 / dy : 1e30, iz_ = dz ? 1 / dz : 1e30
    let t0 = 0, t1 = max, a, b
    a = (-half - ox) * ix_; b = (half - ox) * ix_; if (dx) { if (a > b) { const s = a; a = b; b = s } if (a > t0) t0 = a; if (b < t1) t1 = b } else if (ox < -half || ox > half) return -1
    a = (-half - oz) * iz_; b = (half - oz) * iz_; if (dz) { if (a > b) { const s = a; a = b; b = s } if (a > t0) t0 = a; if (b < t1) t1 = b } else if (oz < -half || oz > half) return -1
    a = (Y0 - oy) * iy_; b = (TOP - oy) * iy_; if (dy) { if (a > b) { const s = a; a = b; b = s } if (a > t0) t0 = a; if (b < t1) t1 = b } else if (oy > TOP) return -1
    if (t0 > t1) return -1
    const tick = this.tick = (this.tick + 1) >>> 0 || 1, e = t0 + 1e-6
    let ix = this.cx(ox + dx * e), iy = this.cy(oy + dy * e), iz = this.cx(oz + dz * e), t = t0, best = max, hit = -1
    const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1, ex = Math.abs(C * ix_), ey = Math.abs(LY * iy_), ez = Math.abs(C * iz_)
    let tx = dx ? ((ix + (sx > 0 ? 1 : 0)) * C - half - ox) * ix_ : 1e30, ty = dy ? ((iy + (sy > 0 ? 1 : 0)) * LY + Y0 - oy) * iy_ : 1e30, tz = dz ? ((iz + (sz > 0 ? 1 : 0)) * C - half - oz) * iz_ : 1e30
    for (;;) {
      const out = Math.min(tx, ty, tz, t1), cell = (iy * n + iz) * n + ix
      for (let k = start[cell], ke = start[cell + 1]; k < ke; k++) {
        const i = list[k]; if (stamp[i] === tick) continue; stamp[i] = tick; if (off[i] || kind[i] === 3) continue
        const q = i * 8, c = F[q + 6], s = F[q + 7], px = ox - F[q], py = oy - F[q + 1], pz = oz - F[q + 2], lx = c * px - s * pz, lz = s * px + c * pz, vx = c * dx - s * dz, vz = s * dx + c * dz, hx = F[q + 3], hz = F[q + 5], w0 = lx * vz - lz * vx, w1 = hx * (vz < 0 ? -vz : vz) + hz * (vx < 0 ? -vx : vx); if (w0 > w1 || w0 < -w1) continue // seen from above, the line passes it by
        const hy = F[q + 4]; let lo = 0, hi = best, f = 0
        if (vx > 1e-9 || vx < -1e-9) { const w = 1 / vx; let u = (-hx - lx) * w, v = (hx - lx) * w, g = 1; if (u > v) { const z = u; u = v; v = z; g = 2 } if (u > lo) { lo = u; f = g } if (v < hi) hi = v; if (lo > hi) continue } else if (lx < -hx || lx > hx) continue
        if (vz > 1e-9 || vz < -1e-9) { const w = 1 / vz; let u = (-hz - lz) * w, v = (hz - lz) * w, g = 5; if (u > v) { const z = u; u = v; v = z; g = 6 } if (u > lo) { lo = u; f = g } if (v < hi) hi = v; if (lo > hi) continue } else if (lz < -hz || lz > hz) continue
        if (dy > 1e-9 || dy < -1e-9) { let u = (-hy - py) * iy_, v = (hy - py) * iy_, g = 3; if (u > v) { const z = u; u = v; v = z; g = 4 } if (u > lo) { lo = u; f = g } if (v < hi) hi = v; if (lo > hi) continue } else if (py < -hy || py > hy) continue
        if (kind[i]) { // the slanted sides cut the box: g * lx + ly <= e
          let bad = false, go = 0; const two = kind[i] === 1, g0 = two ? 2 * hy / hx : -hy / hx, e0 = two ? hy : 0
          for (let j = 0; j < (two ? 2 : 1); j++) { const g = j ? -g0 : g0, w = g * vx + dy, p = g * lx + py - e0; if (Math.abs(w) < 1e-9) { if (p > 0) { bad = true; break } continue } const u = -p / w; if (w < 0) { if (u > lo) { lo = u; f = 7 + j } } else if (u < hi) { hi = u; go = 7 + j } if (lo > hi) { bad = true; break } }
          if (bad) continue
          if (this.shell[i] && (f === 3 || f === 0)) { if (go && hi < best) { best = hi; hit = i; this.face = -go; if (any) return i } continue } // under an open roof you see its inside
        }
        if (f && lo < best) { best = lo; hit = i; this.face = f; if (any) return i }
      }
      const yl = oy + dy * (dy < 0 ? out : t)
      if (yl <= top[iz * n + ix]) { const g = land.cut(ox, oy, oz, dx, dy, dz, t, Math.min(out, best)); if (g >= 0 && g < best) { best = g; hit = -2; if (any) return -2 } }
      if (best <= out || out >= t1) break
      t = out
      if (tx <= ty && tx <= tz) { ix += sx; tx += ex; if (ix < 0 || ix >= n) break } else if (ty <= tz) { iy += sy; ty += ey; if (iy < 0 || iy >= NY) break } else { iz += sz; tz += ez; if (iz < 0 || iz >= n) break }
    }
    this.t = best; return hit
  }
  ray(ox, oy, oz, dx, dy, dz, max = 1e3, out) {
    let i = this.cast(ox, oy, oz, dx, dy, dz, max, false); const land = this.land
    let t = i === -1 ? max : this.t
    if (dy < 0 && oy > land.water) { const w = (land.water - oy) / dy; if (w < t && w <= max && land.height(ox + dx * w, oz + dz * w) < land.water) { const o = out || {}; o.t = w; o.nx = 0; o.ny = 1; o.nz = 0; o.mat = 'water'; o.solid = null; return o } }
    if (i === -1) return null
    const o = out || {}; o.t = t
    if (i === -2) { const x = ox + dx * t, z = oz + dz * t; land.normal(x, z, o); o.mat = land.mat(x, z); o.solid = null; return o }
    const s = this.solids[i], f = Math.abs(this.face), under = this.face < 0 ? -1 : 1, q = i * 8, c = this.F[q + 6], n = this.F[q + 7]; let lx = 0, ly = 0, lz = 0
    if (f === 1) lx = -1; else if (f === 2) lx = 1; else if (f === 3) ly = -1; else if (f === 4) ly = 1; else if (f === 5) lz = -1; else if (f === 6) lz = 1; else { const g = (s.slope === 1 ? 2 : -1) * s.hy / s.hx * (f === 8 ? -1 : 1), l = Math.hypot(g, 1); lx = under * g / l; ly = under / l }
    o.nx = c * lx + n * lz; o.ny = ly; o.nz = -n * lx + c * lz; o.mat = s.mat; o.solid = s; return o
  }
  // Is there a free line between two points? Much cheaper than ray().
  clear(ax, ay, az, bx, by, bz) { const dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.hypot(dx, dy, dz); return l < 1e-4 || this.cast(ax, ay, az, dx / l, dy / l, dz / l, l - .02, true) === -1 }
  // Solids whose ground plan comes within r of a point; y0 and y1 leave out other storeys.
  near(x, z, r, y0 = -1e9, y1 = 1e9, out = []) {
    const { n, F, start, list, stamp, off, kind, solids } = this, tick = this.tick = (this.tick + 1) >>> 0 || 1, r2 = r * r; out.length = 0
    const xa = this.cx(x - r), xb = this.cx(x + r), za = this.cx(z - r), zb = this.cx(z + r), ya = this.cy(y0), yb = this.cy(y1)
    for (let iy = ya; iy <= yb; iy++) for (let iz = za; iz <= zb; iz++) for (let ix = xa; ix <= xb; ix++) {
      const k0 = (iy * n + iz) * n + ix
      for (let k = start[k0], ke = start[k0 + 1]; k < ke; k++) {
        const i = list[k]; if (stamp[i] === tick) continue; stamp[i] = tick; if (off[i] || (kind[i] && kind[i] < 3)) continue
        const q = i * 8; if (F[q + 1] - F[q + 4] > y1 || F[q + 1] + F[q + 4] < y0) continue
        const px = x - F[q], pz = z - F[q + 2], c = F[q + 6], s = F[q + 7], a = Math.max(0, Math.abs(c * px - s * pz) - F[q + 3]), b = Math.max(0, Math.abs(s * px + c * pz) - F[q + 5]); if (a * a + b * b < r2) out.push(solids[i])
      }
    }
    return out
  }
  // The highest thing to stand on that is not more than half a metre above y.
  floorAt(x, y, z) { this.on = -1; const g = this.land.height(x, z), lim = y + .5; let f = g; const { n, F, start, list, off, kind } = this, ix = this.cx(x), iz = this.cx(z)
    for (let iy = this.cy(lim), e = this.cy(g); iy >= e; iy--) {
      const k0 = (iy * n + iz) * n + ix
      for (let k = start[k0], ke = start[k0 + 1]; k < ke; k++) {
        const i = list[k]; if (off[i] || kind[i] === 3) continue
        const q = i * 8; let t = F[q + 1] + F[q + 4]; if (t <= f && !kind[i]) continue; if (t > lim && !kind[i]) continue
        const px = x - F[q], pz = z - F[q + 2], c = F[q + 6], s = F[q + 7], lx = c * px - s * pz; if (lx > F[q + 3] || lx < -F[q + 3]) continue; const lz = s * px + c * pz; if (lz > F[q + 5] || lz < -F[q + 5]) continue
        if (kind[i] === 1) t -= 2 * F[q + 4] * Math.abs(lx) / F[q + 3]; else if (kind[i] === 2) t = F[q + 1] + F[q + 4] * lx / F[q + 3]
        if (t > f && t <= lim) { f = t; this.on = i }
      }
      if (f > Y0 + iy * LY && this.on >= 0) break
    }
    return f }
}
