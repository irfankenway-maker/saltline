// How to walk from anywhere to anywhere. The free ground is cut into rectangles (outside in one 0.5 m grid, inside one
// 0.25 m grid for every storey), joined where they touch, at doors and by stairs. A* runs over the rectangles, then the
// way is pulled tight through the openings between them.
const OUT = .5, INN = .25, TILE = 32, NONE = 0
export class Nav {
  constructor(w) {
    this.w = w; const n = this.n = Math.round(w.size / OUT), half = this.half = w.size / 2; this.nodes = []; this.pa = []; this.links = []; this.grids = []
    this.W = 1.2; this.outside(n, half); for (const h of w.houses) this.inside(h); this.join(); this.finish(); this.landmarks(10)
  }
  outside(n, half) {
    const { w } = this, { land, space } = w, gy = new Float32Array(n * n), busy = new Uint8Array(n * n), o = {}, steep = []
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (i + .5) * OUT - half, z = (j + .5) * OUT - half, y = land.height(x, z); gy[j * n + i] = y; const ny = land.normal(x, z, o).ny; if (y < -.8 || ny < .7) busy[j * n + i] = 1; if (ny < .7) steep.push(j * n + i); else if (ny < .9) busy[j * n + i] |= 2 }
    for (const q of steep) for (const d of [-n - 1, -n, -n + 1, -1, 1, n - 1, n, n + 1]) if (busy[q + d] & 2) busy[q + d] = 1; for (let q = 0; q < n * n; q++) if (busy[q] === 2) busy[q] = 0
    const each = (x, z, hx, hz, ry, f) => { const c = Math.cos(ry), s = Math.sin(ry), ex = Math.abs(c) * hx + Math.abs(s) * hz, ez = Math.abs(s) * hx + Math.abs(c) * hz, i0 = Math.max(0, Math.floor((x - ex + half) / OUT)), i1 = Math.min(n - 1, Math.floor((x + ex + half) / OUT)), j0 = Math.max(0, Math.floor((z - ez + half) / OUT)), j1 = Math.min(n - 1, Math.floor((z + ez + half) / OUT)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const a = (i + .5) * OUT - half - x, b = (j + .5) * OUT - half - z; if (Math.abs(c * a - s * b) <= hx && Math.abs(s * a + c * b) <= hz) f(j * n + i) } }
    for (const d of w.decks) each(d.x, d.z, d.hx, d.hz, d.ry, q => { if (d.y > gy[q] - .3) { gy[q] = Math.max(gy[q], d.y); busy[q] = 0 } })
    for (const d of w.decks) if (d.y > 2.9 && d.y < 3.05 || d.hx < 3) each(d.x, d.z, d.hx, d.hz, d.ry, () => 0)
    const r = .42; for (const s of space.solids) { if (s.wall || s.stair || s.slab || s.roof || s.furn || s.step && !s.guard || s.door !== undefined || s.rail || s.steps) continue; const b = s.y - s.hy, t = s.y + s.hy; each(s.x, s.z, s.hx + r, s.hz + r, s.ry, q => { if (b < gy[q] + 1.7 && t > gy[q] + .5) busy[q] = 1 }) }
    for (const h of w.houses) each(h.x, h.z, h.W / 2 + r - .06, h.D / 2 + r - .06, h.ry, q => { busy[q] = 1 })
    // a step too high to walk is closed on its lower side
    const shut = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const q = j * n + i; if (busy[q]) continue; const y = gy[q] + .53; if (i && !busy[q - 1] && gy[q - 1] > y || i < n - 1 && !busy[q + 1] && gy[q + 1] > y || j && !busy[q - n] && gy[q - n] > y || j < n - 1 && !busy[q + n] && gy[q + n] > y) shut.push(q) } for (const q of shut) busy[q] = 1
    // where a swimmer can walk out: free cells at the water's edge
    const out = this.shore = []; for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const q = j * n + i; if (!busy[q] && gy[q] < .5 && (gy[q - 1] < -.8 || gy[q + 1] < -.8 || gy[q - n] < -.8 || gy[q + n] < -.8)) out.push(q) }
    this.gy = gy; const g = this.g0 = { n, m: n, cell: OUT, x0: -half, z0: -half, at: null, house: null, y: 0 }; g.lab = this.rects(g, busy, TILE)
  }
  // Greedy rectangles over the free cells of one grid.
  rects(g, busy, tile) {
    const { n, m } = g, lab = new Int32Array(n * m), id = this.grids.length; this.grids.push(g)
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
      if (busy[j * n + i] || lab[j * n + i]) continue
      const ie = Math.min(n, (Math.floor(i / tile) + 1) * tile), je = Math.min(m, (Math.floor(j / tile) + 1) * tile); let a = i + 1; while (a < ie && !busy[j * n + a] && !lab[j * n + a]) a++
      let b = j + 1; grow: for (; b < je; b++) for (let q = i; q < a; q++) if (busy[b * n + q] || lab[b * n + q]) break grow
      const k = this.nodes.length + 1; this.nodes.push({ g: id, i0: i, j0: j, i1: a, j1: b }); for (let v = j; v < b; v++) for (let u = i; u < a; u++) lab[v * n + u] = k
    }
    const edge = (a, b, x0, z0, x1, z1) => { const p = this.pt(g, x0, z0), q = this.pt(g, x1, z1); this.pa.push({ a: a - 1, b: b - 1, ax: p.x, ay: p.y, az: p.z, bx: q.x, by: q.y, bz: q.z }) }, e = .12
    for (let i = 0; i + 1 < n; i++) { let s = 0, a = 0, b = 0; for (let j = 0; j <= m; j++) { const p = j < m ? lab[j * n + i] : 0, q = j < m ? lab[j * n + i + 1] : 0; if (p === a && q === b) continue; if (a && b && a !== b) edge(a, b, i + 1, s + e, i + 1, j - e); s = j; a = p; b = q } }
    for (let j = 0; j + 1 < m; j++) { let s = 0, a = 0, b = 0; for (let i = 0; i <= n; i++) { const p = i < n ? lab[j * n + i] : 0, q = i < n ? lab[(j + 1) * n + i] : 0; if (p === a && q === b) continue; if (a && b && a !== b) edge(a, b, s + e, j + 1, i - e, j + 1); s = i; a = p; b = q } }
    return lab
  }
  // How much higher a pitched roof is here than at its edge
  up(g, x, z) { const q = g.rise; return q ? 2 * q.half * Math.max(0, 1 - Math.abs(q.ridge ? x : z) / q.span) : 0 }
  pt(g, i, j) { const x = g.x0 + i * g.cell, z = g.z0 + j * g.cell, h = g.house; if (h) return { x: h.x + x * g.c + z * g.s, y: g.y + this.up(g, x, z), z: h.z - x * g.s + z * g.c }; const n = this.n; return { x, y: this.gy[Math.min(n - 1, Math.floor(j)) * n + Math.min(n - 1, Math.floor(i))], z } }
  inside(h) {
    const c = Math.cos(h.ry), s = Math.sin(h.ry), pad = 1.3, x0 = -h.W / 2 - pad, z0 = -h.D / 2 - pad, n = Math.ceil((h.W + pad * 2) / INN), m = Math.ceil((h.D + pad * 2) / INN), near = []; h.nav = []
    for (const l of h.levels) {
      const y = h.y + l.y, busy = new Uint8Array(n * m).fill(1), each = (a, b, d, e, v) => { const i0 = Math.max(0, Math.ceil((a - x0) / INN - .5)), i1 = Math.min(n - 1, Math.floor((d - x0) / INN - .5)), j0 = Math.max(0, Math.ceil((b - z0) / INN - .5)), j1 = Math.min(m - 1, Math.floor((e - z0) / INN - .5)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) busy[j * n + i] = v }
      if (l.area) for (const q of l.area) each(...q, 0); else if (h.open && l.f) for (const q of h.slabs) { if (q.loft) each(q.x0, q.z0, q.x1, q.z1, 0) } else each(-h.W / 2, -h.D / 2, h.W / 2, h.D / 2, 0)
      for (const b of h.balconies) if (Math.abs(b.y - l.y) < .1) each(b.s - b.w / 2, h.D / 2 - .1, b.s + b.w / 2, h.D / 2 + b.d, 0)
      for (const f of h.flights) if (f.f === l.f - 1) each(f.x0 - .34, f.z0 - .1, f.x1 + .34, f.z1 - .05, 1); else if (f.f === l.f) each(f.x0 - .34, f.z0 + .02, f.x1 + .34, f.z1, 1)
      this.w.space.near(h.x, h.z, Math.hypot(h.W, h.D) / 2 + 1.4, y + .45, y + 1.7, near)
      for (const q of near) { if (q.door !== undefined || q.step && !q.guard || l.rise && (q.slope || q.wall)) continue; const dx = q.x - h.x, dz = q.z - h.z, lx = c * dx - s * dz, lz = s * dx + c * dz, t = q.ry - h.ry, r = q.rail ? .52 : .32, a = Math.abs(Math.cos(t)), b = Math.abs(Math.sin(t)), ex = q.hx * a + q.hz * b + r, ez = q.hx * b + q.hz * a + r; each(lx - ex, lz - ez, lx + ex, lz + ez, 1) }
      const g = { n, m, cell: INN, x0, z0, house: h, y, c, s, f: l.f, rise: l.rise }; g.lab = this.rects(g, busy, l.rise ? 16 : 1e9); h.nav.push(g)
    }
  }
  find(g, lx, lz, reach = 6) { const i = Math.floor((lx - g.x0) / g.cell), j = Math.floor((lz - g.z0) / g.cell), { n, m, lab } = g; for (let r = 0; r <= reach; r++) { let best = 0, bd = 1e9; for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a += Math.abs(b) === r ? 1 : 2 * r || 1) { const u = i + a, v = j + b; if (u < 0 || v < 0 || u >= n || v >= m) continue; const k = lab[v * n + u]; if (k) { const d = a * a + b * b; if (d < bd) { bd = d; best = k } } } if (best) return best } return NONE }
  join() {
    this.bad = []; const w = this.w
    for (const h of w.houses) {
      const c = Math.cos(h.ry), s = Math.sin(h.ry), W = (x, z, y) => ({ x: h.x + x * c + z * s, y, z: h.z - x * s + z * c })
      const via = (a, b, p, q, len) => { this.pa.push({ a: a - 1, b: b - 1, ax: p.x, ay: p.y, az: p.z, bx: p.x, by: p.y, bz: p.z, q, len }) }
      for (const o of h.outs) { const a = this.find(h.nav[0], o.in[0], o.in[1], 3), q = W(o.out[0], o.out[1], 0), b = this.find(this.g0, q.x, q.z, 1); if (!a || !b) { this.bad.push({ house: h.id, kind: h.kind, why: a ? 'outside' : 'inside', x: q.x, z: q.z }); continue } const p = W(o.in[0], o.in[1], h.y); q.y = w.space.floorAt(q.x, h.y, q.z); via(a, b, p, q) }
      for (const t of h.stairs) { const up = h.nav.find(g => g.f === (t.to ?? t.f + 1)), dn = t.out ? null : h.nav.find(g => g.f === t.f), o = dn ? null : W(t.bottom[0], t.bottom[1], 0); if (o) o.y = w.space.floorAt(o.x, h.y + .5, o.z); const a = dn ? this.find(dn, t.bottom[0], t.bottom[1], 2) : this.find(this.g0, o.x, o.z, 2), b = up && this.find(up, t.top[0], t.top[1], 2); if (!a || !b) { this.bad.push({ house: h.id, kind: h.kind, why: 'stairs ' + t.f + (a ? ' top' : ' bottom') }); continue } via(a, b, o || W(t.bottom[0], t.bottom[1], dn.y), W(t.top[0], t.top[1], up.y), t.len || 5.2) }
    }
  }
  finish() {
    const N = this.nodes.length, P = this.pa.length, s = this.start = new Int32Array(N + 1); for (const p of this.pa) { s[p.a + 1]++; s[p.b + 1]++ } for (let i = 0; i < N; i++) s[i + 1] += s[i]
    const e = this.edge = new Int32Array(P * 2), c = s.slice(); this.pa.forEach((p, i) => { e[c[p.a]++] = i; e[c[p.b]++] = i })
    this.A = new Int32Array(P); this.B = new Int32Array(P); const V = this.V = new Float32Array(P * 6), Q = this.Q = new Map(); this.L = new Float32Array(P)
    this.pa.forEach((p, i) => { this.A[i] = p.a; this.B[i] = p.b; V.set([p.ax, p.ay, p.az, p.bx, p.by, p.bz], i * 6); if (p.q) Q.set(i, p.q); this.L[i] = p.len || 0 }); this.pa = null
    const x = this.X = new Float32Array(N), z = this.Z = new Float32Array(N), y = this.Y = new Float32Array(N); this.nodes.forEach((o, i) => { const g = this.grids[o.g], p = this.pt(g, (o.i0 + o.i1) / 2, (o.j0 + o.j1) / 2); x[i] = p.x; y[i] = p.y; z[i] = p.z })
    this.gc = new Float32Array(N); this.ex = new Float32Array(N); this.ez = new Float32Array(N); this.from = new Int32Array(N); this.via = new Int32Array(N); this.seen = new Uint32Array(N); this.done = new Uint32Array(N); this.run = 0; this.hk = new Float32Array(N * 3 + 64); this.hv = new Int32Array(N * 3 + 64)
    const comp = this.comp = new Int32Array(N).fill(-1), size = []; for (let i = 0; i < N; i++) if (comp[i] < 0) { const st = [i], k = size.length; comp[i] = k; let m = 0; while (st.length) { const u = st.pop(); m++; for (let j = s[u]; j < s[u + 1]; j++) { const q = e[j], v = this.A[q] === u ? this.B[q] : this.A[q]; if (comp[v] < 0) { comp[v] = k; st.push(v) } } } size.push(m) } this.compSize = size; this.main = size.indexOf(Math.max(...size))
  }
  // Distances from a few far corners: they tell A* how far it really is, so it hardly looks in the wrong direction.
  landmarks(k) { const N = this.nodes.length; this.D = []; let far = new Float32Array(N).fill(1e9), at = 0; while (this.comp[at] !== this.main) at++; for (let i = 0; i < k; i++) { const d = this.flood(at); if (i || k === 1) this.D.push(d); let b = -1; for (let u = 0; u < N; u++) if (this.comp[u] === this.main) { if (i) far[u] = Math.min(far[u], d[u]); const v = i ? far[u] : d[u]; if (v < 1e8 && (b < 0 || v > (i ? far[b] : d[b]))) b = u } at = b } }
  flood(a) { const N = this.nodes.length, d = new Float32Array(N).fill(1e9); this.astar(a, -1, this.X[a], this.Z[a], 0, 0); for (let i = 0; i < N; i++) if (this.done[i] === this.run) d[i] = this.gc[i]; return d }
  // Which openings are doors or stairs (a list is quicker to ask than the map)
  flags() { const f = this.fixed = new Uint8Array(this.A.length); for (const q of this.Q.keys()) f[q] = 1; return f }
  astar(a, goal, sx, sz, gx, gz) {
    const fixed = this.fixed || this.flags(), run = this.run = (this.run + 1) >>> 0 || 1, { gc, ex, ez, from, via, seen, done, hk, hv, start, edge, A, B, V, L, Q, D } = this; let n = 0, count = 0, lim = hk.length - 8
    const push = (k, v) => { let i = n++; while (i > 0) { const p = (i - 1) >> 1; if (hk[p] <= k) break; hk[i] = hk[p]; hv[i] = hv[p]; i = p } hk[i] = k; hv[i] = v }
    const h = goal < 0 ? () => 0 : (u, x, z) => { const ux = gx - x, uz = gz - z; let m = Math.sqrt(ux * ux + uz * uz); for (let i = 0; i < D.length; i++) { const d = D[i][goal] - D[i][u], q = (d < 0 ? -d : d) - 6; if (q > m) m = q } return m }
    gc[a] = 0; ex[a] = sx; ez[a] = sz; from[a] = -1; via[a] = -1; seen[a] = run; push(h(a, sx, sz), a)
    while (n) {
      const u = hv[0], k = hk[--n], v0 = hv[n]; if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && hk[c + 1] < hk[c]) c++; if (hk[c] >= k) break; hk[i] = hk[c]; hv[i] = hv[c]; i = c } hk[i] = k; hv[i] = v0 }
      if (done[u] === run) continue; done[u] = run; count++; if (u === goal) break; const x = ex[u], z = ez[u], g = gc[u]
      for (let j = start[u], je = start[u + 1]; j < je; j++) {
        const q = edge[j], v = A[q] === u ? B[q] : A[q]; if (done[v] === run) continue; const o = q * 6, ax = V[o], az = V[o + 2], bx = V[o + 3], bz = V[o + 5], dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz; let px = ax, pz = az, c = L[q]
        if (l > 1e-6) { let t = goal < 0 ? .5 : ((x + (gx - x) * .15 - ax) * dx + (z + (gz - z) * .15 - az) * dz) / l; t = t < 0 ? 0 : t > 1 ? 1 : t; px += dx * t; pz += dz * t } { const ux = px - x, uz = pz - z; c += Math.sqrt(ux * ux + uz * uz) }
        const w = fixed[q] ? Q.get(q) : null; if (w) { const back = B[q] === u; if (back) c = L[q] + Math.hypot(w.x - x, w.z - z) + (L[q] ? 0 : Math.hypot(w.x - ax, w.z - az)); else { px = w.x; pz = w.z; if (!L[q]) c += Math.hypot(w.x - ax, w.z - az) } if (back) { px = ax; pz = az } }
        const t = g + c + .15; if (seen[v] === run && t >= gc[v]) continue; seen[v] = run; gc[v] = t; ex[v] = px; ez[v] = pz; from[v] = u; via[v] = q; if (n < lim) push(t + h(v, px, pz) * this.W, v)
      }
    }
    this.count = count; return goal >= 0 && done[goal] === run
  }
  // Which rectangle a point stands on: the storey whose floor is nearest under the feet, else the ground outside.
  locate(p, comp = -1) {
    const w = this.w, y = p.y ?? w.space.floorAt(p.x, 99, p.z); let best = NONE, bd = 1.7, bg = null
    for (const h of w.housesAt(p.x, p.z)) { const dx = p.x - h.x, dz = p.z - h.z; for (const g of h.nav) { const lx = g.c * dx - g.s * dz, lz = g.s * dx + g.c * dz, d = Math.abs(y - g.y - .1 - this.up(g, lx, lz)); if (d < bd) { if (lx < g.x0 + .3 || lz < g.z0 + .3 || lx > -g.x0 - .3 || lz > -g.z0 - .3) continue; const inn = Math.abs(lx) < h.W / 2 + .1 && Math.abs(lz) < h.D / 2 + .1, k = this.find(g, lx, lz, inn ? 8 : 1); if (k && (inn || g.f)) { bd = d; best = k; bg = g } } } }
    this.at = -1; if (!best && y < -.5) { let d = 1e9; const { n, half } = this, lab = this.g0.lab; for (const q of this.shore) { const X = (q % n + .5) * OUT - half - p.x, Z = (Math.floor(q / n) + .5) * OUT - half - p.z, e = X * X + Z * Z; if (e < d && (comp < 0 ? !this.comp || this.comp[lab[q] - 1] === this.main : this.comp[lab[q] - 1] === comp)) { d = e; best = lab[q]; this.at = q } } if (best) return best - 1 }
    if (!best) { best = this.find(this.g0, p.x, p.z, 10); if (!best) best = this.find(this.g0, p.x, p.z, 140) }
    if (best && comp >= 0 && this.comp[best - 1] !== comp) { let d = 1e9, b = best; for (let i = 0; i < this.nodes.length; i++) if (this.comp[i] === comp) { const q = (this.X[i] - p.x) ** 2 + (this.Z[i] - p.z) ** 2 + 9 * (this.Y[i] - y) ** 2; if (q < d) { d = q; b = i + 1 } } best = b }
    return best - 1
  }
  clampTo(u, p) { const o = this.nodes[u], g = this.grids[o.g], h = g.house; let x = p.x, z = p.z; if (h) { const dx = x - h.x, dz = z - h.z; x = g.c * dx - g.s * dz; z = g.s * dx + g.c * dz } let i = (x - g.x0) / g.cell, j = (z - g.z0) / g.cell; i = Math.min(o.i1 - .2, Math.max(o.i0 + .2, i)); j = Math.min(o.j1 - .2, Math.max(o.j0 + .2, j)); return this.pt(g, i, j) }
  path(a, b) {
    const s = this.locate(a), q = this.at; if (s < 0) return []; const t = this.locate(b, this.comp[s]); if (t < 0) return []
    const A = q < 0 ? this.clampTo(s, a) : this.pt(this.g0, q % this.n + .5, Math.floor(q / this.n) + .5), B = this.clampTo(t, b); if (s === t) return this.doors(a, q < 0 ? [B] : [A, B])
    if (!this.astar(s, t, A.x, A.z, B.x, B.z)) return []
    const chain = this.chain || (this.chain = []); chain.length = 0; for (let u = t; u !== s; u = this.from[u]) chain.push(u); chain.reverse()
    // pull the string tight, one stretch at a time: doors and stairs are fixed points
    const out = q < 0 ? [] : [A], V = this.V; let from = A, ls = [], prev = s
    const pull = to => { this.funnel(from, ls, to, out); out.push(to); from = to; ls = [] }
    for (const u of chain) { const q = this.via[u], o = q * 6, w = this.Q.get(q); if (w) { const p = { x: V[o], y: V[o + 1], z: V[o + 2] }, e = { x: w.x, y: w.y, z: w.z }, fwd = this.A[q] === prev; pull(fwd ? p : e); out.push(fwd ? e : p); from = fwd ? e : p } else { const dx = this.X[u] - this.X[prev], dz = this.Z[u] - this.Z[prev], cr = (V[o + 3] - V[o]) * dz - (V[o + 5] - V[o + 2]) * dx; ls.push(cr > 0 ? o : o + 3, cr > 0 ? o + 3 : o) } prev = u }
    pull(B); return this.doors(a, out)
  }
  // The usual funnel: walks along the openings and only turns where a corner forces it.
  funnel(a, ls, b, out) {
    const V = this.V, m = ls.length / 2; let px = a.x, pz = a.z, lx = px, lz = pz, rx = px, rz = pz, li = -1, ri = -1; const area = (ax, az, bx, bz, cx, cz) => (cx - ax) * (bz - az) - (bx - ax) * (cz - az)
    for (let i = 0, guard = 0; i <= m && guard < 4000; i++, guard++) {
      const L = i < m ? ls[i * 2] : -1, R = i < m ? ls[i * 2 + 1] : -1, nlx = i < m ? V[L] : b.x, nlz = i < m ? V[L + 2] : b.z, nrx = i < m ? V[R] : b.x, nrz = i < m ? V[R + 2] : b.z
      if (area(px, pz, rx, rz, nrx, nrz) <= 0) { if ((px === rx && pz === rz) || area(px, pz, lx, lz, nrx, nrz) > 0) { rx = nrx; rz = nrz; ri = i } else { if (li >= 0 && li < m) out.push({ x: lx, y: V[ls[li * 2] + 1], z: lz }); px = lx; pz = lz; i = li; rx = px; rz = pz; ri = li; if (li < 0) return; continue } }
      if (area(px, pz, lx, lz, nlx, nlz) >= 0) { if ((px === lx && pz === lz) || area(px, pz, rx, rz, nlx, nlz) < 0) { lx = nlx; lz = nlz; li = i } else { if (ri >= 0 && ri < m) out.push({ x: rx, y: V[ls[ri * 2 + 1] + 1], z: rz }); px = rx; pz = rz; i = ri; lx = px; lz = pz; li = ri; if (ri < 0) return; continue } }
    }
  }
  // Doorways on the way become points of their own (with the door's number), so nobody rubs along the frame.
  // Only those the way goes through: walking along a corridor past two doors must not lead from one into the other.
  doors(a, pts) {
    const w = this.w, out = []; let p = a
    for (const q of pts) {
      const dx = q.x - p.x, dz = q.z - p.z, l = Math.hypot(dx, dz)
      if (l > .05 && l < 60 && Math.abs(q.y - (p.y ?? q.y)) < 1.2) { let hit = null; for (const g of w.gapsNear(p.x, p.z, q.x, q.z)) { const u = (p.x - g.x) * g.nx + (p.z - g.z) * g.nz, v = (q.x - g.x) * g.nx + (q.z - g.z) * g.nz; if (u * v > 0 || u === v) continue; const t = u / (u - v); if (t <= .02 || t >= .98) continue; if (Math.hypot(p.x + dx * t - g.x, p.z + dz * t - g.z) < .5 && Math.abs(g.y - q.y) < 1) (hit ||= []).push([t, g]) } if (hit) { hit.sort((u, v) => u[0] - v[0]); for (const [, g] of hit) out.push(g.id >= 0 ? { x: g.x, y: g.y, z: g.z, door: g.id } : { x: g.x, y: g.y, z: g.z }) } }
      out.push(q); p = q
    }
    return out
  }
}
