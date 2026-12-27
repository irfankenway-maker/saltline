// The ground: hills, coast, quays, flattened building plots and road beds on a 2 m grid, and what it is made of on a 1 m grid.
import { fbm, noise, clamp, smooth, mix } from './noise.js'
export const G = 2, MATS = ['grass', 'dirt', 'asphalt', 'concrete', 'sand', 'rock']
const SOLID = ['grass', 'dirt', 'asphalt', 'concrete', 'sand', 'concrete']
export class Land {
  constructor(seed, size, plan) {
    this.seed = seed; this.size = size; this.half = size / 2; this.water = 0; this.k = size / 640; this.plan = plan
    const n = this.n = Math.round(size / G) + 1, H = this.H = new Float32Array(n * n), base = new Float32Array(n * n)
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) base[j * n + i] = this.wild(i * G - this.half, j * G - this.half)
    H.set(base); for (const q of plan.shelves || []) this.shelf(q)
    this.beds(plan.roads); for (const p of plan.pads) this.flat(p)
    for (const d of plan.dips) this.dip(d)
    this.tops(); this.paint(plan)
  }
  // The highest ground in every 4 m square, for rays.
  tops() { const { n, H, size } = this, m = this.m = Math.ceil(size / 4), top = this.top ||= new Float32Array(m * m); for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { let t = -99; for (let b = 0; b < 3; b++) for (let a = 0; a < 3; a++) t = Math.max(t, H[Math.min(n - 1, j * 2 + b) * n + Math.min(n - 1, i * 2 + a)]); top[j * m + i] = t + .01 } }
  // Metres inland (positive) or out at sea, before quays.
  coast(x, z) { const k = this.k, s = this.seed, X = x / k, Z = z / k, p = 3.2, e = Math.pow(Math.pow(Math.abs(X / 287), p) + Math.pow(Math.abs(Z / 264), p), 1 / p), rough = 13 * fbm(X / 58, Z / 58, s + 5, 3) + 26 * fbm(X / 150 + 7, Z / 150, s + 9, 2); return (1 - e) * 262 + rough * smooth(.6, .85, e) }
  wild(x, z) {
    const k = this.k, X = x / k, Z = z / k, s = this.seed; let c = this.coast(x, z); this.quay = 0
    for (const q of this.plan.quays) { // a quay: straight edge, deep water in front of it
      const u = (x - q.x) * q.c - (z - q.z) * q.s, v = (x - q.x) * q.s + (z - q.z) * q.c, w = smooth(q.hw + 26, q.hw + 4, Math.abs(u)) * smooth(60, 34, Math.abs(v - 4)); if (w > 0) c = mix(c, v > 0 ? Math.max(16, v * 1.2 + 16) : Math.min(-26, v * 2 - 26), w)
    }
    if (c < 0) return Math.max(-9, -.15 + c * .085 - smooth(0, 60, -c) * 3)
    let h = 3.1 * (1 - Math.exp(-c / 17)) + smooth(20, 120, c) * 2
    const bump = (a, b, r, t) => { const d = Math.hypot(X - a, Z - b) / r; return d < 1 ? t * (1 - d * d) * (1 - d * d) : 0 }
    h += bump(150, 212, 200, 39) * (1 + .1 * fbm(X / 40, Z / 40, s + 31, 2)) + bump(-178, 178, 140, 15) + bump(258, 66, 60, 12) + bump(-140, 20, 110, 4)
    h += smooth(18, 70, c) * (3.4 * fbm(X / 90, Z / 90, s, 3) + 1.1 * fbm(X / 24, Z / 24, s + 3, 2))
    h += smooth(8, 0, Math.abs(noise(X / 70, Z / 70, s + 77)) * 40) * smooth(12, 30, h) * 1.6 // rocky steps on the hill
    return Math.max(h, .1 + c * .03)
  }
  // A gentle shelf on a hillside: the hill's own lean, but no more than q.lean, fading out to q.r1.
  shelf(q) {
    const { n, H, half } = this; let c = 0, sy = 0, sx = 0, sz = 0, xx = 0; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const X = i * G - half - q.x, Z = j * G - half - q.z; if (X * X + Z * Z > q.r0 * q.r0) continue; const y = H[j * n + i]; c++; sy += y; sx += X * y; sz += Z * y; xx += X * X } let gx = sx / xx, gz = sz / xx; const l = Math.hypot(gx, gz), f = Math.min(1, q.lean / l); gx *= f; gz *= f; const y0 = sy / c - q.r0 * l * .06
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const X = i * G - half - q.x, Z = j * G - half - q.z, d = Math.hypot(X, Z); if (d >= q.r1) continue; const k = j * n + i; H[k] = mix(H[k], y0 + gx * X + gz * Z + (H[k] - y0) * .04, smooth(q.r1, q.r0, d)) }
  }
  // Roads get a smooth bed that is level across.
  beds(roads) {
    const { n, H, half } = this, at = (x, z) => { const i = clamp(Math.round((x + half) / G), 0, n - 1), j = clamp(Math.round((z + half) / G), 0, n - 1); return H[j * n + i] }
    for (const r of roads) { const P = r.pts, y = P.map(p => Math.max(1.2, at(p.x, p.z))); for (let it = 0; it < 34; it++) for (let i = 1; i < y.length - 1; i++) y[i] = (y[i - 1] + y[i] * 2 + y[i + 1]) / 4; P.forEach((p, i) => p.y = y[i]) }
    const W = new Float32Array(n * n), Y = new Float32Array(n * n); this.rd = new Float32Array(n * n).fill(99); this.lock = new Uint8Array(n * n)
    for (const r of roads) for (const p of r.pts) {
      const R = r.w / 2 + 9, i0 = Math.max(0, Math.floor((p.x - R + half) / G)), i1 = Math.min(n - 1, Math.ceil((p.x + R + half) / G)), j0 = Math.max(0, Math.floor((p.z - R + half) / G)), j1 = Math.min(n - 1, Math.ceil((p.z + R + half) / G))
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d = Math.hypot(i * G - half - p.x, j * G - half - p.z), w = smooth(R, r.w / 2 + 1.6, d), q = j * n + i; if (d - r.w / 2 < this.rd[q]) this.rd[q] = d - r.w / 2; if (w <= 0) continue; const v = Math.pow(w, 3) * Math.exp(-d * .35) + 1e-6; Y[q] += p.y * v; if (!this.V) this.V = new Float32Array(n * n); this.V[q] += v; if (w > W[q]) W[q] = w }
    }
    for (let q = 0; q < n * n; q++) if (W[q] > 0) H[q] = mix(H[q], Y[q] / this.V[q], W[q]); this.V = null
  }
  // A level plot, with a slope back to the land around it.
  flat(p) {
    const { n, H, half } = this, c = Math.cos(p.ry || 0), s = Math.sin(p.ry || 0), e = p.soft ?? 7, R = Math.hypot(p.hx, p.hz) + e + 2; if (p.y === undefined) p.y = this.at(p.x, p.z)
    const i0 = Math.max(0, Math.floor((p.x - R + half) / G)), i1 = Math.min(n - 1, Math.ceil((p.x + R + half) / G)), j0 = Math.max(0, Math.floor((p.z - R + half) / G)), j1 = Math.min(n - 1, Math.ceil((p.z + R + half) / G))
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const X = i * G - half - p.x, Z = j * G - half - p.z, a = Math.max(0, Math.abs(c * X - s * Z) - p.hx), b = Math.max(0, Math.abs(s * X + c * Z) - p.hz), d = Math.hypot(a, b), q = j * n + i; if (d < e + 2) { if (p.keep && H[q] < 0) continue; if (p.road && this.lock[q]) continue; H[q] = mix(H[q], p.y, smooth(e + 2, 1.5, d) * (p.road ? smooth(1.3, 3.4, this.rd[q]) : 1)); if (p.road && d === 0) this.lock[q] = 1 } }
  }
  dip(d) { const { n, H, half } = this; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const r = Math.hypot(i * G - half - d.x, (j * G - half - d.z) * d.sq); if (r < d.r) { const q = j * n + i, t = r / d.r; H[q] = mix(d.y + .5 * noise(i / 4, j / 4, 3), H[q], smooth(.72, 1, t + .05 * noise(i / 5, j / 5, 8))) } } }
  at(x, z) { return this.height(x, z) }
  height(x, z) {
    const n = this.n; let u = (x + this.half) / G, v = (z + this.half) / G; if (u < 0) u = 0; else if (u > n - 1.0001) u = n - 1.0001; if (v < 0) v = 0; else if (v > n - 1.0001) v = n - 1.0001
    const i = u | 0, j = v | 0, q = j * n + i, H = this.H, a = H[q], d = H[q + n + 1]; u -= i; v -= j
    if (u >= v) { const b = H[q + 1]; return a + u * (b - a) + v * (d - b) } const c = H[q + n]; return a + v * (c - a) + u * (d - c)
  }
  normal(x, z, o = {}) {
    const n = this.n, u = clamp((x + this.half) / G, 0, n - 1.0001), v = clamp((z + this.half) / G, 0, n - 1.0001), i = u | 0, j = v | 0, q = j * n + i, H = this.H, a = H[q], b = H[q + 1], c = H[q + n], d = H[q + n + 1]
    const gx = (u - i >= v - j ? b - a : d - c) / G, gz = (u - i >= v - j ? d - b : c - a) / G, l = Math.hypot(gx, 1, gz); o.nx = -gx / l; o.ny = 1 / l; o.nz = -gz / l; return o
  }
  // Where a line first goes under the ground between t0 and t1, or -1.
  cut(ox, oy, oz, dx, dy, dz, t0, t1) {
    const { half } = this, eps = 1e-5; let t = t0, f = oy + dy * t - this.height(ox + dx * t, oz + dz * t); if (f < 0) return t0 > 0 && f > -.3 ? t0 : -1
    for (let guard = 0; guard < 24 && t < t1; guard++) {
      const m = t + eps, X = (ox + dx * m + half) / G, Z = (oz + dz * m + half) / G, i = Math.floor(X), j = Math.floor(Z)
      let e = t1; if (dx > 0) e = Math.min(e, ((i + 1) * G - half - ox) / dx); else if (dx < 0) e = Math.min(e, (i * G - half - ox) / dx); if (dz > 0) e = Math.min(e, ((j + 1) * G - half - oz) / dz); else if (dz < 0) e = Math.min(e, (j * G - half - oz) / dz)
      const g = dx - dz; if (g > 1e-9 || g < -1e-9) { const w = ((i - j) * G - ox + oz) / g; if (w > m && w < e) e = w }
      if (e <= m) e = m
      const p = oy + dy * e - this.height(ox + dx * e, oz + dz * e); if (p < 0) return t + (e - t) * f / (f - p); t = e; f = p
    }
    return -1
  }
  // What the ground is made of: one byte per metre, also what the picture is painted from.
  paint(plan) {
    const m = this.gm = this.size, S = this.S = new Uint8Array(m * m), half = this.half, s = this.seed, o = {}
    for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const x = i + .5 - half, z = j + .5 - half, h = this.height(x, z), ny = this.normal(x, z, o).ny, w = noise(x / 9, z / 9, s + 2) * .5; S[j * m + i] = h < 1.75 + w ? 4 : ny < .8 ? 5 : fbm(x / 22, z / 22, s + 12, 3) > .34 ? 1 : 0 }
    const set = (x, z, v) => { const i = Math.floor(x + half), j = Math.floor(z + half); if (i >= 0 && j >= 0 && i < m && j < m) S[j * m + i] = v }
    for (const a of plan.areas) { const c = Math.cos(a.ry || 0), n = Math.sin(a.ry || 0), R = Math.ceil(Math.hypot(a.hx, a.hz)); for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) if (Math.abs(c * i - n * j) <= a.hx && Math.abs(n * i + c * j) <= a.hz) { if (a.rough && noise((a.x + i) / 3, (a.z + j) / 3, s + 6) > a.rough) continue; if (a.dry && this.height(a.x + i, a.z + j) < .3) continue; set(a.x + i, a.z + j, a.mat) } }
    for (const r of [...plan.roads].sort((a, b) => a.mat - b.mat)) for (let k = 0; k < r.pts.length; k++) { const p = r.pts[k], R = r.w / 2; for (let j = -R; j <= R; j += .5) for (let i = -R; i <= R; i += .5) if (i * i + j * j <= R * R) set(p.x + i, p.z + j, r.mat) }
  }
  id(x, z) { const m = this.gm, i = clamp(Math.floor(x + this.half), 0, m - 1), j = clamp(Math.floor(z + this.half), 0, m - 1); return this.S[j * m + i] }
  mat(x, z) { return SOLID[this.id(x, z)] }
}
