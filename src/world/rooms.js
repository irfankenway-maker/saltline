// What stands in the rooms. Each kind of room has a recipe that puts things where people put them: beds with their head to a
// wall, the sofa opposite the television, kitchen units in one row, desks with a chair and a screen. Two rules come first:
// the straight way from door to door stays free, and the middle of a room stays open. Flat and hanging things have no solid.
import { FURN } from './house.js'
const RY = [0, Math.PI, Math.PI / 2, -Math.PI / 2], WAY = .5, ROUND = -1; let GRID = new Uint8Array(0)
export function furnish(M, H, o, lootN) {
  const R = M.R, spots = []
  for (const r of H.rooms) if (r.type !== 'bay' && r.type !== 'loft') { const q = new Room(M, H, r, R); (RECIPE[r.type] || RECIPE.store)(q, o); if (WARM[r.type] && H.kind !== 'cabin' && H.kind !== 'hut') q.radiators(); if (r.type !== 'hall') spots.push(q) }
  // As many loot places as the storey should have, spread over its rooms
  for (const { f } of H.levels) { const L = spots.filter(q => q.r.f === f); if (!L.length) continue; for (let i = L.length - 1; i > 0; i--) { const j = R.int(0, i), v = L[i]; L[i] = L[j]; L[j] = v } for (let i = 0, n = lootN; n > 0 && i < lootN * 3 + L.length; i++) { const q = L[i % L.length], p = q.lootAt(); if (!p) continue; n--; M.w.lootSpots.push({ x: M.wx(p[0], p[2]), y: M.f.y + p[1], z: M.wz(p[0], p[2]), tier: Math.min(3, (o.tier || 1) + (f >= 2 ? 1 : 0)), house: H.id }) } }
}
class Room {
  constructor(M, H, r, R) {
    this.M = M; this.H = H; this.r = r; this.R = R; this.put = []; this.tops = []; this.hung = []; this.holes = []; this.w = r.x1 - r.x0; this.d = r.z1 - r.z0; this.area = this.w * this.d
    for (const q of H.walls) if (q.y === r.y && q.ext < 2) for (const h of q.holes) { const x = q.ax ? q.at : h.s, z = q.ax ? h.s : q.at; if (x > r.x0 - .4 && x < r.x1 + .4 && z > r.z0 - .4 && z < r.z1 + .4) this.holes.push({ x, z, ax: q.ax, w: h.w, y0: h.y0, y1: h.y1, win: h.y0 > .5, big: h.k === 'shop' }) }
    const c = (v, a, b) => Math.max(a, Math.min(b, v)), D = this.gates = this.holes.filter(h => h.y0 < .1).map(h => [c(h.x, r.x0 + .6, r.x1 - .6), c(h.z, r.z0 + .6, r.z1 - .6)]); this.ways = []; for (let i = 0; i < D.length; i++) for (let j = 0; j < i; j++) this.ways.push([...D[i], ...D[j]]); if (D.length === 1) this.ways.push([...D[0], (r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2])
    if (r.type === 'hall') for (const f of H.flights) if ((f.f === r.f || f.f === r.f - 1) && f.x0 > r.x0 - .1 && f.x1 < r.x1 + .1) this.put.push({ x: (f.x0 + f.x1) / 2, z: 0, a: (f.x1 - f.x0) / 2, b: (f.z1 - f.z0) / 2 + .9 })
  }
  len(s) { return s < 2 ? this.w : this.d } deep(s) { return s < 2 ? this.d : this.w }
  // Something new on the floor. Once it bends a straight way, everything later has to leave the way round it open.
  took(x, z, a, b) { this.put.push({ x, z, a, b }); if (!this.bent && this.ways.some(w => cross(w, x, z, a + .43, b + .43))) this.bent = true }
  // u metres along wall s, off metres out from it. The wall is behind whatever looks along RY[s], and u grows to its left hand.
  at(s, u, off) { const r = this.r; return s === 0 ? [r.x0 + u, r.z0 + off] : s === 1 ? [r.x1 - u, r.z1 - off] : s === 2 ? [r.x0 + off, r.z1 - u] : [r.x1 - off, r.z0 + u] }
  free(x, z, a, b, tall, pad = WAY, gap = .02) {
    const r = this.r; if (x - a < r.x0 - .005 || x + a > r.x1 + .005 || z - b < r.z0 - .005 || z + b > r.z1 + .005) return false
    for (const p of this.put) if (Math.abs(p.x - x) < p.a + a + gap && Math.abs(p.z - z) < p.b + b + gap) return false
    for (const h of this.holes) { if (h.win && !(tall && h.y0 < 2)) continue; const n = h.win ? .3 : h.big ? .1 : 1, e = h.win ? .05 : .14, u = h.ax ? n : h.w / 2 + e, v = h.ax ? h.w / 2 + e : n; if (Math.abs(h.x - x) < u + a && Math.abs(h.z - z) < v + b) return false }
    if (pad === ROUND || (pad && this.bent)) return this.open(x, z, a, b)
    if (pad) for (const w of this.ways) if (cross(w, x, z, a + pad, b + pad)) return false
    return true
  }
  // Can people still walk from every door to every other one, on a way a metre wide, if this stood here too?
  open(x, z, a, b) {
    const r = this.r, C = .22, n = Math.ceil(this.w / C), m = Math.ceil(this.d / C), D = this.gates; if (D.length < 2) return true; if (GRID.length < n * m) GRID = new Uint8Array(n * m); GRID.fill(0, 0, n * m)
    const block = (px, pz, pa, pb) => { const i0 = Math.max(0, Math.ceil((px - pa - .42 - r.x0) / C - .5)), i1 = Math.min(n - 1, Math.floor((px + pa + .42 - r.x0) / C - .5)), j0 = Math.max(0, Math.ceil((pz - pb - .42 - r.z0) / C - .5)), j1 = Math.min(m - 1, Math.floor((pz + pb + .42 - r.z0) / C - .5)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) GRID[j * n + i] = 1 }; block(x, z, a, b); for (const p of this.put) block(p.x, p.z, p.a, p.b)
    for (const [c, h] of [[r.x0, 0], [r.x1, 0], [r.z0, 1], [r.z1, 1]]) h ? block((r.x0 + r.x1) / 2, c, this.w, 0) : block(c, (r.z0 + r.z1) / 2, 0, this.d)
    const id = g => Math.min(m - 1, Math.floor((g[1] - r.z0) / C)) * n + Math.min(n - 1, Math.floor((g[0] - r.x0) / C)); const list = [id(D[0])]; if (GRID[list[0]]) return false; GRID[list[0]] = 2
    for (let q = 0; q < list.length; q++) { const k = list[q], i = k % n; if (i && !GRID[k - 1]) { GRID[k - 1] = 2; list.push(k - 1) } if (i < n - 1 && !GRID[k + 1]) { GRID[k + 1] = 2; list.push(k + 1) } if (k >= n && !GRID[k - n]) { GRID[k - n] = 2; list.push(k - n) } if (k < n * (m - 1) && !GRID[k + n]) { GRID[k + n] = 2; list.push(k + n) } }
    return D.every(g => GRID[id(g)] === 2)
  }
  // Does a thing of half width hw reaching from..to metres out from wall s fit at u?
  fits(s, u, hw, from, to, tall, pad, gap) { const [x, z] = this.at(s, u, (from + to) / 2), h = (to - from) / 2; return s < 2 ? this.free(x, z, hw, h, tall, pad, gap) : this.free(x, z, h, hw, tall, pad, gap) }
  // Best place along a wall: 'mid' of it, in a 'corner', or anywhere
  slot(s, hw, deep, how, tall, pad) { const L = this.len(s); if (L < hw * 2 + .04 || this.deep(s) < deep + .7) return null; let best = null, low = 1e9; const n = Math.max(1, Math.ceil((L - hw * 2 - .04) / .12)); for (let i = 0; i <= n; i++) { const u = hw + .02 + (L - hw * 2 - .04) * i / n, e = how === 'mid' ? Math.abs(u - L / 2) : how === 'corner' ? Math.min(u - hw, L - u - hw) : this.R.next(); if (e < low && this.fits(s, u, hw, .01, deep, tall, pad)) { low = e; best = u } } return best }
  walls() { const a = [0, 1, 2, 3]; for (let i = 3; i > 0; i--) { const j = this.R.int(0, i), v = a[i]; a[i] = a[j]; a[j] = v } return a }
  window(s, u, hw) { const [x, z] = this.at(s, u, 0); return this.holes.some(h => (h.ax ? s > 1 : s < 2) && Math.abs(s < 2 ? h.z - z : h.x - x) < .5 && Math.abs(s < 2 ? h.x - x : h.z - z) < h.w / 2 + hw) }
  add(k, x, z, ry, y = 0, top) { this.H.items.push(top ? { k, x, y: this.r.y + y, z, ry, f: this.r.f, top: 1 } : { k, x, y: this.r.y + y, z, ry, f: this.r.f }) }
  // Puts k with its back to wall s; stands tells whether it is a thing to walk round
  stand(k, s, u, off = 0, turn = 0, bare = false) {
    const F = FURN[k], [x, z] = this.at(s, u, off + F[2] + .015), t = Math.abs(Math.sin(turn)) * .5, w = F[0] + t * F[2] * .4, d = F[2] + t * F[0] * .4, a = s < 2 ? w : d, b = s < 2 ? d : w; this.took(x, z, a, b); this.add(k, x, z, RY[s] + turn)
    if (F[1] > .3 && !bare) this.M.box(x, this.r.y + F[1] / 2, z, a, F[1] / 2, b, k === 'fridge' || k === 'stove' || k === 'washer' ? 'metal' : 'wood', { furn: k }); if (F[3]) this.tops.push({ x, y: this.r.y + F[1], z }); if (k === 'bookshelf') this.add('shelfbooks' + this.R.int(0, 1), x, z, RY[s] + turn, 0, 1); return [x, z]
  }
  // One solid for a whole row of units: fewer boxes for bullets and feet to ask about
  block(s, u0, u1, deep, h, mat, furn) { if (u1 - u0 < .05) return; const [x, z] = this.at(s, (u0 + u1) / 2, deep / 2 + .015), a = (u1 - u0) / 2; s < 2 ? this.M.box(x, this.r.y + h / 2, z, a, h / 2, deep / 2, mat, { furn }) : this.M.box(x, this.r.y + h / 2, z, deep / 2, h / 2, a, mat, { furn }) }
  on(k, s, u, off, y, turn = 0) { const [x, z] = this.at(s, u, off); this.add(k, x, z, RY[s] + turn, y, 1); for (const t of this.tops) if (Math.hypot(t.x - x, t.z - z) < .3) t.used = 1 }
  hang(k, s, u, y, hw = .4) { if (u - hw < .05 || u + hw > this.len(s) - .05 || this.window(s, u, hw + .1) || this.hung.some(h => h.s === s && Math.abs(h.u - u) < 1.05)) return false; const [x, z] = this.at(s, u, .012); this.add(k, x, z, RY[s], y, 1); this.hung.push({ s, u }); return true }
  rug(k, s, u, off, a, b) { const [x, z] = this.at(s, u, off), r = this.r, p = s < 2 ? a : b, q = s < 2 ? b : a; if (x - p < r.x0 + .1 || x + p > r.x1 - .1 || z - q < r.z0 + .1 || z + q > r.z1 - .1) return; this.add(k, x, z, RY[s]) }
  // Under every window that has nothing in front of it
  radiators() { const r = this.r; for (const h of this.holes) { if (!h.win || h.y0 > 1.1) continue; const s = h.ax ? (Math.abs(h.x - r.x0) < .5 ? 2 : 3) : Math.abs(h.z - r.z0) < .5 ? 0 : 1, u = [h.x - r.x0, r.x1 - h.x, r.z1 - h.z, h.z - r.z0][s]; if (!this.fits(s, u, .54, .01, .14, false, 0)) continue; const [x, z] = this.at(s, u, .075); this.add('radiator', x, z, RY[s], .14) } }
  // One thing against any wall that has room for it
  any(k, how = 'any', walls = this.walls(), must = false) { const F = FURN[k]; for (const pad of must ? [.43, ROUND] : [WAY]) for (const s of walls) { const u = this.slot(s, F[0], F[2] * 2 + .03, how, F[1] > 1.1, pad); if (u !== null) { this.stand(k, s, u); return { s, u, h: F[1] } } } return null }
  // A table with its chairs, clear of everything around it
  table(k, chairs, round = .78) {
    const F = FURN[k], r = this.r, R = this.R; for (let t = 0; t < 18; t++) { const turn = k === 'round_table' ? 0 : this.w > this.d ? 0 : 1, a = turn ? F[2] : F[0], b = turn ? F[0] : F[2], m = round; if (this.w < 2 * (a + m) || this.d < 2 * (b + m)) return false; const x = R.range(r.x0 + a + m, r.x1 - a - m), z = R.range(r.z0 + b + m, r.z1 - b - m); if (!this.free(x, z, a, b, false, t < 9 ? .43 : ROUND, round)) continue; return this.set(k, x, z, turn, chairs, a, b) } return false
  }
  set(k, x, z, turn, chairs, a, b) {
    const F = FURN[k], R = this.R; this.took(x, z, a, b); this.add(k, x, z, turn ? Math.PI / 2 : 0); this.M.box(x, this.r.y + F[1] / 2, z, a, F[1] / 2, b, 'wood', { furn: k }); this.tops.push({ x, y: this.r.y + F[1], z })
    if (k === 'round_table') { const n = Math.min(chairs, 4), q = R.range(0, 6.28); for (let i = 0; i < n; i++) { const e = q + i * 6.283 / n; this.add('dining_chair', x + Math.sin(e) * .8, z + Math.cos(e) * .8, e + Math.PI + R.range(-.2, .2)) } }
    else for (let i = 0; i < chairs; i++) { const sd = i % 2 ? 1 : -1, v = chairs > 2 ? (i >> 1 ? .45 : -.45) : 0, out = F[2] + .2 + R.range(0, .12), ry = (sd > 0 ? Math.PI : 0) + R.range(-.14, .14); turn ? this.add('dining_chair', x + sd * out, z - v, ry + Math.PI / 2) : this.add('dining_chair', x + v, z + sd * out, ry) }
    return true
  }
  lootAt() { const R = this.R, r = this.r, p = this.tops.find(t => !t.used && R.next() < .8); if (p) { p.used = 1; return [p.x, p.y, p.z] } for (let t = 0; t < 14; t++) { const x = R.range(r.x0 + .5, r.x1 - .5), z = R.range(r.z0 + .5, r.z1 - .5); if (this.free(x, z, .4, .4, true, 0)) { this.put.push({ x, z, a: .2, b: .2 }); return [x, r.y, z] } } return null }
}
// A line against a box: slabs
function cross(w, x, z, a, b) { let t0 = 0, t1 = 1; for (const [p, d, c, h] of [[w[0], w[2] - w[0], x, a], [w[1], w[3] - w[1], z, b]]) { if (Math.abs(d) < 1e-6) { if (Math.abs(p - c) >= h) return false; continue } let u = (c - h - p) / d, v = (c + h - p) / d; if (u > v) { const q = u; u = v; v = q } if (u > t0) t0 = u; if (v < t1) t1 = v; if (t0 >= t1) return false } return true }
const WARM = { living: 1, bedroom: 1, office: 1, hall: 1, bath: 1 }, PICS = ['pic_a', 'pic_b', 'pic_c', 'pic_d', 'pic_e']
const picture = (q, s, u, y = 1.2) => q.hang(q.R.pick(PICS), s, u, y, .45)
// Something on the walls that are still bare, at most n
const deck = (q, n, list = PICS) => { for (const s of q.walls()) { if (n <= 0) return; const L = q.len(s); for (let t = 0; t < 4; t++) { const u = q.R.range(.6, L - .6); if (q.window(s, u, .55) || !q.fits(s, u, .42, .01, .1, true, 0)) continue; if (q.hang(q.R.pick(list), s, u, 1.2, .45)) { n--; break } } } }
const RECIPE = {
  bedroom(q) {
    const R = q.R, twin = q.area > 9.5; let bed = null
    for (const [k, side, pad] of twin ? [['bed_double', 2, .43], ['bed_double', 1, .43], ['bed_double', 2, ROUND], ['bed_double', 1, ROUND], ['bed_single', 1, ROUND], ['bed_single', 0, ROUND]] : [['bed_single', 1, .43], ['bed_single', 1, ROUND], ['bed_single', 0, ROUND]]) {
      const F = FURN[k], N = FURN.nightstand_a, hw = F[0] + side * (N[0] + .03), walls = q.walls().sort((a, b) => q.window(a, q.len(a) / 2, 1.2) - q.window(b, q.len(b) / 2, 1.2))
      for (const s of walls) { const u = q.slot(s, hw, F[2] * 2 + .05, k === 'bed_double' ? 'mid' : 'corner', false, pad); if (u === null) continue
        const c = side === 1 ? u + (N[0] + .03) * (u < q.len(s) / 2 ? -1 : 1) : u, e = side === 1 ? (c < u ? 1 : -1) : 0; bed = { s, u: c, k }; q.rug(R.pick(['rug_a', 'rug_b']), s, c, F[2] * 2 - .55, 1.35, .95); q.stand(k, s, c)
        for (const g of side === 2 ? [-1, 1] : side ? [e] : []) { const v = c + g * (F[0] + N[0] + .03); q.stand('nightstand_a', s, v); if (R.next() < .8) q.on('lamp_table', s, v, .24, FURN.nightstand_a[1]); else if (R.next() < .5) q.on('alarm', s, v, .22, FURN.nightstand_a[1]) }
        picture(q, s, c, 1.35); break }
      if (bed) break }
    q.any(q.area > 11 ? R.pick(['wardrobe', 'dresser', 'wardrobe']) : 'wardrobe_s', 'corner', q.walls(), true)
    if (q.area > 11) { const c = q.any(R.pick(['commode', 'desk', 'commode']), 'mid'); if (c) { q.on(R.pick(['vase', 'books', 'plant_c', 'lamp_desk']), c.s, c.u + .25, .26, c.h); q.hang('mirror', c.s, c.u - .1, 1.25, .3) } }
    if (q.area > 15) { const a = FURN.armchair_a, s = q.walls().find(s => (q.cu = q.slot(s, a[0] + .1, a[2] * 2 + .2, 'corner', false)) !== null); if (s !== undefined) q.stand('armchair_a', s, q.cu, .08, q.cu < q.len(s) / 2 ? .5 : -.5) }
    deck(q, 1, ['pic_b', 'pic_d', 'wallshelf'])
  },
  living(q) {
    const R = q.R; let done = null
    for (const pad of [.43, ROUND]) { for (const s of q.walls()) { const k = R.pick(pad < 0 ? ['sofa_c'] : ['sofa_a', 'sofa_c', 'sofa_a']), F = FURN[k], u = q.slot(s, F[0] + .05, F[2] * 2 + .03, 'mid', false, pad); if (u === null || q.deep(s) < 3) continue
      q.stand(k, s, u); done = { s, u, F }; const c = FURN.coffee_a, off = F[2] * 2 + .4; q.rug(R.pick(['rug_a', 'rug_b', 'rug_c']), s, u, off + c[2] - .1, 1.35, .95); if (q.fits(s, u, c[0], off, off + c[2] * 2, false, ROUND, .3)) { q.stand('coffee_a', s, u, off); if (R.next() < .6) q.on(R.pick(['cans', 'books', 'bowl', 'teaset']), s, u + R.range(-.25, .25), off + c[2], c[1]) }
      const a = FURN.armchair_a; for (const g of R.next() < .5 ? [1, -1] : [-1, 1]) { const v = u + g * (c[0] + .95); if (q.fits(s, v, a[2] + .08, off - .15, off + a[0] * 2 + .1, false, ROUND)) { q.stand('armchair_a', s, v, off - .1, g * -1.25); break } }
      for (const g of R.next() < .5 ? [1, -1] : [-1, 1]) { const v = u + g * (F[0] + .28); if (q.fits(s, v, .2, .05, .48, false, ROUND)) { q.stand('lamp_floor', s, v, .05); break } }
      picture(q, s, u, 1.3); break } if (done) break }
    if (done) { const o = [1, 0, 3, 2][done.s], S = FURN.sideboard, v = q.len(o) - done.u, u = q.fits(o, v, S[0], .01, S[2] * 2 + .03, false, ROUND) ? v : q.slot(o, S[0], S[2] * 2 + .03, 'mid', false, ROUND); if (u !== null) { q.stand('sideboard', o, u); if (!q.window(o, u, .7)) q.on('tv', o, u, .24, S[1] - .04); else q.on(R.pick(['boombox', 'vase', 'plant_c']), o, u + .4, .24, S[1] - .04) } }
    else q.any('sideboard', 'mid', q.walls(), true)
    q.any('bookshelf', 'corner'); if (q.area > 21 && !q.table(R.pick(['dining_table', 'round_table']), 4)) q.any('commode', 'mid'); q.any('plant_a', 'corner'); if (q.area > 26) q.any('drawers', 'any'); deck(q, 2, [...PICS, 'wallshelf'])
  },
  kitchen(q) {
    const R = q.R; let run = null; for (const pad of [.43, ROUND]) if (!run) for (const s of q.walls()) { const L = q.len(s); let from = -1; for (let u = .32; u <= L - .3 + .001; u += .1) { const ok = q.fits(s, u, .3, .01, .66, false, pad); if (ok && from < 0) from = u - .3; if ((!ok || u + .1 > L - .3) && from >= 0) { const to = ok ? u + .3 : u + .2, score = to - from + (q.window(s, (from + to) / 2, .6) ? .5 : 0); if (to - from > 1.75 && (!run || score > run.score)) run = { s, from, to, score }; from = -1 } } }
    if (run) { const { s } = run; let u = run.from, left = Math.min(run.to - run.from, 4.4), list = ['counter', 'sink', 'counter', 'stove', 'counter', 'counter', 'counter'], tall = v => !q.window(s, v, .36); if (left > 2.4 && tall(u + .31)) list = ['fridge', ...list]; else if (left < 2.3) list = ['stove', 'sink', 'counter', 'counter']
      if (R.next() < .5 && list[0] !== 'fridge') list = left < 2.3 ? ['counter', 'sink', 'stove', 'counter'] : ['counter', 'stove', 'counter', 'sink', 'counter', 'counter']
      const T = ['microwave', 'kettle', 'bottles', 'board', 'pot']; let u0 = -1; for (const k of list) { const w = FURN[k][0] * 2; if (w > left + .01) continue; const v = u + w / 2; q.stand(k, s, v, 0, 0, k !== 'fridge'); if (u0 < 0 && k !== 'fridge') u0 = u; if (k !== 'fridge' && k !== 'sink' && tall(v)) q.on('wallunit', s, v, .19, 1.45); if (k === 'counter' && T.length && R.next() < .6) q.on(T.splice(R.int(0, T.length - 1), 1)[0], s, v, .3, .9); u += w; left -= w } if (u0 >= 0) q.block(s, u0, u, .62, .9, 'wood', 'counter')
      if (list[0] !== 'fridge') q.any('fridge', 'corner') } else for (const k of ['sink', 'stove', 'counter', 'fridge']) q.any(k, 'corner', q.walls(), true)
    if (!(q.area > 13 && q.table('dining_table', 4)) && !q.table('round_table', 3)) q.any('cupboard', 'mid'); if (q.area > 17) { const c = q.any('cupboard', 'mid'); if (c) q.on(R.pick(['plant_c', 'teaset', 'vase']), c.s, c.u, .26, 1.05) } q.any('trash', 'corner'); deck(q, 1, ['pic_b', 'pic_d', 'clock', 'wallshelf'])
  },
  bath(q) {
    const R = q.R, t = q.any('bath', 'corner', q.walls(), true); if (t) q.rug('mat', t.s, t.u + .2, 1.12, .42, .28); const b = q.any('basin', 'mid', q.walls(), true); if (b) q.hang('mirror', b.s, b.u, 1.25, .28); q.any('toilet', 'corner', q.walls(), true); if (q.area > 8) { const w = q.any('washer', 'corner'); if (w) q.on('basket', w.s, w.u, .3, .86) } if (q.area > 12) q.any('cupboard', 'mid'); if (R.next() < .5) q.any('plant_b', 'corner')
  },
  office(q) {
    const R = q.R, D = FURN.desk, desk = (s, u, off) => { q.stand('desk', s, u, off); q.on(R.next() < .8 ? 'monitor' : 'laptop', s, u + R.range(-.12, .12), off + .24, D[1]); if (R.next() < .5) q.on('lamp_desk', s, u - .52, off + .2, D[1]); else if (R.next() < .5) q.on('books', s, u + .5, off + .24, D[1]) }, seat = (s, u, off, ry) => { const [x, z] = q.at(s, u, off); q.add('office_chair', x, z, RY[s] + ry + R.range(-.5, .5)) }
    // Two or four desks back to back in the middle of a big room, the rest along the walls
    let island = false; const sides = q.w > q.d ? [2, 0] : [0, 2]; for (const s of sides) for (const n of [2, 1]) for (const g of [0, .5, -.5, .9, -.9]) { const mid = q.deep(s) / 2, u = q.len(s) / 2 + g, hw = D[0] * n; if (island || mid < 1.75 || u - hw < 1.1 || u + hw > q.len(s) - 1.1 || !q.fits(s, u, hw, mid - .73, mid + .73, false, ROUND, .9)) continue
      island = true; const o = [1, 0, 3, 2][s]; for (let i = 0; i < n; i++) { const e = (i - (n - 1) / 2) * D[0] * 2, v = q.len(s) - u - e; desk(s, u + e, mid); seat(s, u + e, mid + D[2] * 2 + .32, Math.PI); desk(o, v, mid); seat(o, v, mid + D[2] * 2 + .32, Math.PI) } }
    for (let i = 0, n = island ? 1 : q.area > 13 ? 2 : 1; i < n; i++) { let ok = false; for (const pad of [.43, ROUND]) for (const s of q.walls()) { const u = ok ? null : q.slot(s, D[0], D[2] * 2 + .4, i ? 'any' : 'corner', false, pad); if (u === null) continue; desk(s, u, 0); seat(s, u, D[2] * 2 + .32, Math.PI); ok = true } }
    q.any(R.pick(['bookshelf', 'drawers']), 'corner'); if (q.area > 14) q.any(R.pick(['bookshelf', 'shelf', 'cupboard']), 'any'); q.any(R.pick(['plant_a', 'plant_b']), 'corner'); if (q.area > 11) q.any('trash', 'corner'); deck(q, 2, ['whiteboard', 'pic_a', 'clock', 'pic_c'])
  },
  store(q) {
    const R = q.R; const s = q.walls().find(s => (q.cu = q.slot(s, FURN.shelf[0], .3, 'corner', true)) !== null); if (s !== undefined) { let u = q.cu; const g = u < q.len(s) / 2 ? 1 : -1, F = FURN.shelf[0] * 2 + .02, a = u - g * F / 2; for (let i = 0; i < 4; i++) { if (!q.fits(s, u, FURN.shelf[0], .01, .3, true)) break; q.stand('shelf', s, u, 0, 0, true); u += g * F } const b = u - g * F / 2; q.block(s, Math.min(a, b), Math.max(a, b), .26, 2, 'wood', 'shelf') }
    const c = q.any('crate', 'corner'); if (c) { const F = FURN.crate, v = c.u + (c.u < q.len(c.s) / 2 ? 1 : -1) * (F[0] + FURN.box[0] + .06); if (q.fits(c.s, v, FURN.box[0], .01, .55, false)) q.stand('box', c.s, v) } if (q.area > 10) q.any('crate', 'corner'); q.any('box', 'corner'); if (R.next() < .5) q.any('ladder', 'any'); if (q.area > 9 && R.next() < .6) q.any('washer', 'corner')
  },
  shop(q) {
    // Shelves in straight lines down the room, a counter by the wall, goods along the back
    const R = q.R, G = FURN.gondola, r = q.r, n = Math.max(1, Math.floor((q.w - 2.2) / 3.6)), rows = q.d > 5.4 ? 2 : 1, c = counterRow(q, 3); if (c) q.on('till', c.s, c.u, .3, .9)
    for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) { const x = r.x0 + q.w * (i + .5) / n, z = r.z0 + q.d * (rows > 1 ? (j ? .68 : .34) : .5); if (!q.free(x, z, G[0], G[2], false, ROUND, .9)) continue; q.took(x, z, G[0], G[2]); q.add('gondola', x, z, 0); q.M.box(x, r.y + G[1] / 2, z, G[0], G[1] / 2, G[2], 'wood', { furn: 'gondola' }) }
    for (let i = 0; i < Math.min(5, q.area / 9); i++) q.any(i === 1 ? 'fridge' : 'shelf', i < 2 ? 'corner' : 'any'); if (R.next() < .6) q.any('crate', 'corner'); q.any('plant_a', 'corner')
  },
  cafe(q) {
    const R = q.R, c = counterRow(q, 4); if (c) { q.on('till', c.s, c.u, .3, .9); q.on('bottles', c.s, c.u + .6, .3, .9); q.on('teaset', c.s, c.u - .6, .3, .9) } q.any('fridge', 'corner'); const n = Math.min(5, Math.floor(q.area / 8)); for (let i = 0; i < n; i++) q.table('round_table', R.int(2, 3), .72); q.any('sideboard', 'mid'); q.any('plant_a', 'corner'); q.any('plant_a', 'corner'); deck(q, 3, ['pic_a', 'pic_c', 'blackboard', 'pic_d'])
  },
  hall(q) {
    // Narrow: only what hangs on the wall or lies flat, and in the wide ends at most one small thing
    const R = q.R, long = q.w > q.d ? 0 : 2, L = q.len(long); if (q.r.x1 - q.r.x0 > 5 || q.d < 2.2) for (let i = 0, n = Math.floor(L / 3.2); i < n; i++) q.rug('runner', long, L * (i + .5) / n, q.deep(long) / 2, 1.3, .42); deck(q, Math.min(4, Math.round(L / 3.5)), [...PICS, 'hooks'])
    const s = q.walls().find(s => q.len(s) > 1.8 && (q.cu = q.slot(s, FURN.plant_b[0], .52, 'corner', false, .55)) !== null); if (s !== undefined && q.deep(s) > 2 && R.next() < .7) q.stand('plant_b', s, q.cu)
  },
}
// A counter of up to n units in one line, nearest to a corner
function counterRow(q, n) { const F = FURN.counter; for (let m = n; m > 1; m--) for (const s of q.walls()) { const u = q.slot(s, F[0] * m, .66, 'corner', false, ROUND); if (u === null) continue; for (let i = 0; i < m; i++) q.stand('counter', s, u + (i - (m - 1) / 2) * F[0] * 2, 0, 0, true); q.block(s, u - F[0] * m, u + F[0] * m, .62, .9, 'wood', 'counter'); return { s, u } } return null }
