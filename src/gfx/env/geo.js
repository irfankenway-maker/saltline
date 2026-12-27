// Collects walls, boxes and turned shapes into one big set of packed buffers, 28 bytes a corner: place (3 floats),
// normal + dirt (4 bytes), texture place (2 x 16 bit, 1/1024 tile), layer / roughness / metal / flag, tint + occlusion.
export class Geo {
  constructor(lib, cap = 1 << 18) { this.lib = lib; this.cap = cap; this.nv = 0; this.ni = 0; this.icap = cap * 2; this.f = new Float32Array(cap * 3); this.i8 = new Int8Array(cap * 4); this.s = new Int16Array(cap * 2); this.m = new Uint8Array(cap * 4); this.b = new Uint8Array(cap * 4); this.idx = new Uint32Array(this.icap); this.at(0, 0, 0, 0); this.dirt = 0 }
  grow() { this.cap *= 2; for (const k of ['f', 'i8', 's', 'm', 'b']) { const o = this[k], n = new o.constructor(o.length * 2); n.set(o); this[k] = n } }
  // Where the next shapes stand: position, turn, and if wanted a full 3 x 3 of their own.
  at(x, y, z, ry = 0, s = 1, m) { const c = Math.cos(ry), n = Math.sin(ry); this.M = m ? [c * m[0] + n * m[6], c * m[1] + n * m[7], c * m[2] + n * m[8], m[3], m[4], m[5], -n * m[0] + c * m[6], -n * m[1] + c * m[7], -n * m[2] + c * m[8]] : [c * s, 0, n * s, 0, s, 0, -n * s, 0, c * s]; this.ox = x; this.oy = y; this.oz = z; return this }
  open() { this.c0 = this.ni; this.lo = [1e9, 1e9, 1e9]; this.hi = [-1e9, -1e9, -1e9] }
  close() { this.right(this.c0); return { start: this.c0, count: this.ni - this.c0, lo: this.lo, hi: this.hi } }
  // No face is inside out: a triangle that turns against its own normals is turned round.
  right(from) {
    const { f, i8, idx } = this; for (let i = from; i < this.ni; i += 3) {
      const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3, x = f[b] - f[a], y = f[b + 1] - f[a + 1], z = f[b + 2] - f[a + 2], u = f[c] - f[a], v = f[c + 1] - f[a + 1], w = f[c + 2] - f[a + 2], p = a / 3 * 4, q = b / 3 * 4, r = c / 3 * 4
      if ((y * w - z * v) * (i8[p] + i8[q] + i8[r]) + (z * u - x * w) * (i8[p + 1] + i8[q + 1] + i8[r + 1]) + (x * v - y * u) * (i8[p + 2] + i8[q + 2] + i8[r + 2]) < 0) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t }
    }
  }
  L(k) { const l = this.lib.index[k]; if (l === undefined) throw Error('no surface ' + k); return l }
  v(x, y, z, nx, ny, nz, u, w, m, t, ao = 1) {
    if (this.nv >= this.cap) this.grow()
    const M = this.M, i = this.nv++, q = i * 3, X = M[0] * x + M[1] * y + M[2] * z + this.ox, Y = M[3] * x + M[4] * y + M[5] * z + this.oy, Z = M[6] * x + M[7] * y + M[8] * z + this.oz; this.f[q] = X; this.f[q + 1] = Y; this.f[q + 2] = Z
    const a = M[0] * nx + M[1] * ny + M[2] * nz, b = M[3] * nx + M[4] * ny + M[5] * nz, c = M[6] * nx + M[7] * ny + M[8] * nz, l = 127 / (Math.sqrt(a * a + b * b + c * c) || 1), o = i * 4, I = this.i8; I[o] = a * l; I[o + 1] = b * l; I[o + 2] = c * l; I[o + 3] = this.dirt * 127
    this.s[i * 2] = u * 1024; this.s[i * 2 + 1] = w * 1024; const B = this.m, T = this.b; B[o] = m[0]; B[o + 1] = m[1]; B[o + 2] = m[2]; B[o + 3] = m[3]; T[o] = t[0]; T[o + 1] = t[1]; T[o + 2] = t[2]; T[o + 3] = ao * 255
    const p = this.lo, g = this.hi; if (p) { if (X < p[0]) p[0] = X; if (Y < p[1]) p[1] = Y; if (Z < p[2]) p[2] = Z; if (X > g[0]) g[0] = X; if (Y > g[1]) g[1] = Y; if (Z > g[2]) g[2] = Z }
    return i
  }
  tri(a, b, c) { if (this.ni + 3 > this.icap) { this.icap *= 2; const n = new Uint32Array(this.icap); n.set(this.idx); this.idx = n } this.idx[this.ni++] = a; this.idx[this.ni++] = b; this.idx[this.ni++] = c }
  // Surface: [layer, roughness, metal, flag] with its tile size in metres.
  S(k, r = 1, m = 0, f = 0) { const o = [this.L(k), Math.min(255, r * 200), m * 255, f]; o.size = this.lib.tile[k] || 1; return o }
  // Four corners in order round the edge. n is the way it faces; ao one number per corner.
  quad(p, n, uv, m, t, ao) {
    const mu = Math.floor(Math.min(uv[0][0], uv[1][0], uv[2][0], uv[3][0])), mv = Math.floor(Math.min(uv[0][1], uv[1][1], uv[2][1], uv[3][1])), b = this.nv; for (let i = 0; i < 4; i++) this.v(p[i][0], p[i][1], p[i][2], n[0], n[1], n[2], uv[i][0] - mu, uv[i][1] - mv, m, t, ao ? ao[i] : 1)
    const ax = p[1][0] - p[0][0], ay = p[1][1] - p[0][1], az = p[1][2] - p[0][2], bx = p[2][0] - p[0][0], by = p[2][1] - p[0][1], bz = p[2][2] - p[0][2]
    if ((ay * bz - az * by) * n[0] + (az * bx - ax * bz) * n[1] + (ax * by - ay * bx) * n[2] >= 0) { this.tri(b, b + 1, b + 2); this.tri(b, b + 2, b + 3) } else { this.tri(b, b + 2, b + 1); this.tri(b, b + 3, b + 2) }
  }
  // A box from corner to corner. skip: letters of faces to leave out (x X y Y z Z, capitals are the far sides); lo, hi: occlusion below and above; turn: grain the other way.
  box(x0, y0, z0, x1, y1, z1, m, t, o) {
    if (x1 <= x0 || y1 <= y0 || z1 <= z0) return
    // The far version: nothing smaller than a dot, and boards without their edges.
    const thin = this.thin, wx = x1 - x0, wy = y1 - y0, wz = z1 - z0, big = Math.max(wx * wy, wx * wz, wy * wz) * .6; if (thin && Math.max(wx, wy, wz) < thin) return
    const s = 1 / (m.size || 1), k = (o?.skip || '') + (thin ? 'y' + (Math.min(wy, wz) < thin * .5 && wy * wz < big ? 'xX' : '') + (Math.min(wx, wz) < thin * .5 && wx * wz < big ? 'Y' : '') + (Math.min(wx, wy) < thin * .5 && wx * wy < big ? 'zZ' : '') : ''), lo = o?.lo ?? 1, hi = o?.hi ?? 1, tn = o?.turn, uv = (a, b) => tn ? [b * s, a * s] : [a * s, -b * s], A = [lo, lo, hi, hi], q = this.off || 0
    if (!k.includes('x')) this.quad([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0], [uv(z0 + q, y0), uv(z1 + q, y0), uv(z1 + q, y1), uv(z0 + q, y1)], m, t, A)
    if (!k.includes('X')) this.quad([[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]], [1, 0, 0], [uv(z0 + q, y0), uv(z1 + q, y0), uv(z1 + q, y1), uv(z0 + q, y1)], m, t, A)
    if (!k.includes('z')) this.quad([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], [0, 0, -1], [uv(x0 + q, y0), uv(x1 + q, y0), uv(x1 + q, y1), uv(x0 + q, y1)], m, t, A)
    if (!k.includes('Z')) this.quad([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], [uv(x0 + q, y0), uv(x1 + q, y0), uv(x1 + q, y1), uv(x0 + q, y1)], m, t, A)
    if (!k.includes('Y')) this.quad([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], [0, 1, 0], [uv(x0, z0 + q), uv(x1, z0 + q), uv(x1, z1 + q), uv(x0, z1 + q)], m, t, [hi, hi, hi, hi])
    if (!k.includes('y')) this.quad([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0], [uv(x0, z0 + q), uv(x1, z0 + q), uv(x1, z1 + q), uv(x0, z1 + q)], m, t, [lo * .7, lo * .7, lo * .7, lo * .7])
  }
  // A shape turned round an upright line, P: [radius, height] from below.
  lathe(P, x, y, z, m, t, n = 10, o) {
    if (this.thin) { let r = 0; for (const p of P) r = Math.max(r, p[0]); if (r * 2 < this.thin && Math.abs(P.at(-1)[1] - P[0][1]) < this.thin) return; n = Math.min(n, r > 1.5 ? 10 : 6); if (P.length > 4 && !o?.ao) P = P.filter((_, i) => i % 2 === 0 || i === P.length - 1) }
    const s = 1 / (m.size || 1), b = this.nv, k = P.length, a0 = o?.a0 || 0, sp = o?.span || Math.PI * 2; let r = 0; for (const p of P) r = Math.max(r, p[0])
    for (let i = 0; i <= n; i++) { const a = a0 + i / n * sp, c = Math.cos(a), d = Math.sin(a); for (let j = 0; j < k; j++) { const p = P[Math.max(0, j - 1)], q = P[Math.min(k - 1, j + 1)]; let nx = q[1] - p[1], ny = p[0] - q[0]; const l = Math.hypot(nx, ny) || 1; this.v(x + P[j][0] * c, y + P[j][1], z + P[j][0] * d, nx * c / l, ny / l, nx * d / l, i / n * sp * r * s, -P[j][1] * s, m, t, o?.ao?.[j] ?? 1) } }
    for (let i = 0; i < n; i++) for (let j = 0; j < k - 1; j++) { const a = b + i * k + j, c = a + k; this.tri(a, a + 1, c + 1); this.tri(a, c + 1, c) }
  }
  // A round bar from a to b.
  rod(a, b, r, m, t, n = 6, o) {
    if (this.thin) { const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); if (l < this.thin && r * 2 < this.thin) return; n = Math.min(n, r > 1 ? 8 : r > .25 ? 6 : r > .06 ? 4 : 3) }
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1, w = d.map(v => v / l), u = Math.abs(w[1]) > .9 ? [1, 0, 0] : [0, 1, 0], p = cross(w, u), pl = Math.hypot(...p), e = p.map(v => v / pl), f = cross(w, e), q = this.nv, s = 1 / (m.size || 1), r1 = o?.r1 ?? r
    for (let i = 0; i <= n; i++) { const g = i / n * Math.PI * 2, c = Math.cos(g), h = Math.sin(g), N = [e[0] * c + f[0] * h, e[1] * c + f[1] * h, e[2] * c + f[2] * h]; this.v(a[0] + N[0] * r, a[1] + N[1] * r, a[2] + N[2] * r, ...N, i / n * 6.28 * r * s, 0, m, t); this.v(b[0] + N[0] * r1, b[1] + N[1] * r1, b[2] + N[2] * r1, ...N, i / n * 6.28 * r * s, l * s, m, t) }
    for (let i = 0; i < n; i++) { const g = q + i * 2; this.tri(g, g + 2, g + 3); this.tri(g, g + 3, g + 1) }
    if (o?.caps) for (const [c, sg, rr] of [[a, -1, r], [b, 1, r1]]) { const g = this.nv; for (let i = 0; i < n; i++) { const h = i / n * Math.PI * 2, cc = Math.cos(h) * rr, ss = Math.sin(h) * rr; this.v(c[0] + e[0] * cc + f[0] * ss, c[1] + e[1] * cc + f[1] * ss, c[2] + e[2] * cc + f[2] * ss, w[0] * sg, w[1] * sg, w[2] * sg, cc * s, ss * s, m, t) } for (let i = 1; i < n - 1; i++) sg < 0 ? this.tri(g, g + i + 1, g + i) : this.tri(g, g + i, g + i + 1) }
  }
  // A side view pushed along x from x0 to x1 (car bodies): P: [z, y] round the outline. inset(p): how far a corner is pulled in at the sides.
  hull(P, x0, x1, m, t, o) {
    const s = 1 / (m.size || 1), n = P.length, soft = o?.soft, N = []; let area = 0; for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; N.push([(b[1] - a[1]) / l, -(b[0] - a[0]) / l]); area += a[0] * b[1] - b[0] * a[1] }
    const f = area > 0 ? 1 : -1, inn = p => o?.inset ? o.inset(p) : 0; let run = 0
    for (let i = 0; i < n; i++) {
      const a = P[i], b = P[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (o?.skip?.(i)) { run += l; continue }
      const e = N[i], na = soft ? mix2(N[(i + n - 1) % n], e) : e, nb = soft ? mix2(N[(i + 1) % n], e) : e, q = this.nv, wa = inn(a), wb = inn(b), T = o?.paint ? o.paint(i) : null, mm = T?.m || m, tt = T?.t || t
      this.v(x0 + wa, a[1], a[0], 0, na[1] * f, na[0] * f, x0 * s, run * s, mm, tt); this.v(x1 - wa, a[1], a[0], 0, na[1] * f, na[0] * f, x1 * s, run * s, mm, tt); this.v(x1 - wb, b[1], b[0], 0, nb[1] * f, nb[0] * f, x1 * s, (run + l) * s, mm, tt); this.v(x0 + wb, b[1], b[0], 0, nb[1] * f, nb[0] * f, x0 * s, (run + l) * s, mm, tt)
      if (f > 0) { this.tri(q, q + 1, q + 2); this.tri(q, q + 2, q + 3) } else { this.tri(q, q + 2, q + 1); this.tri(q, q + 3, q + 2) } run += l
    }
    if (o?.open) return
    const T = earcut(P); for (const [x, sg] of [[x0, -1], [x1, 1]]) { const q = this.nv; for (const p of P) this.v(x - sg * inn(p), p[1], p[0], sg, 0, 0, p[0] * s, -p[1] * s, m, t); for (const [a, b, c] of T) sg > 0 ? this.tri(q + a, q + c, q + b) : this.tri(q + a, q + b, q + c) }
  }
}
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const mix2 = (a, own) => { const x = a[0] + own[0], y = a[1] + own[1], l = Math.hypot(x, y); return l < 1.2 ? own : [x / l, y / l] }
// Triangles of a small simple outline, always anticlockwise in (z, y).
function earcut(P) {
  let area = 0; const n = P.length, out = []; for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1] }
  const V = P.map((_, i) => i); if (area < 0) V.reverse(); const cr = (a, b, c) => (P[b][0] - P[a][0]) * (P[c][1] - P[a][1]) - (P[b][1] - P[a][1]) * (P[c][0] - P[a][0])
  for (let guard = 0; V.length > 3 && guard < 400; guard++) { let cut = false; for (let i = 0; i < V.length; i++) { const a = V[(i + V.length - 1) % V.length], b = V[i], c = V[(i + 1) % V.length]; if (cr(a, b, c) <= 1e-9) continue; if (V.some(p => p !== a && p !== b && p !== c && cr(a, b, p) >= 0 && cr(b, c, p) >= 0 && cr(c, a, p) >= 0)) continue; out.push([a, b, c]); V.splice(i, 1); cut = true; break } if (!cut) break }
  if (V.length === 3) out.push([V[0], V[1], V[2]]); return out
}
