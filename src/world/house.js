// Buildings people can walk through. Each call adds solids, doors, rooms, furniture and loot places, and writes down
// how it was built (`art`) so the picture is made of exactly the same walls, windows and steps.
// Local frame: front is +z, x to the side, y = 0 is the ground floor. Storeys are 3 m.
import { Rng } from '../core/rng.js'
import { furnish } from './rooms.js'
export const FH = 3, RISE = .25, RUN = .27, STEPS = 12, FLIGHT = RUN * STEPS, HALL = 2.5, SW = 1.15
const EXT = .3, INT = .14
// Half width, height, half depth of the scanned furniture, and whether something can lie on top.
export const FURN = {
  sofa_a: [.91, .71, .41], sofa_b: [1.1, .9, .39], sofa_c: [.79, .8, .33], armchair_a: [.41, 1.02, .49], armchair_b: [.45, 1.05, .5], armchair_c: [.38, .95, .34], coffee_a: [.6, .39, .3, 1], coffee_b: [.65, .44, .41, 1], bookshelf: [.6, 1.95, .21], sideboard: [1, .62, .23, 1], lamp_floor: [.2, 1.6, .2], plant_a: [.23, 1.15, .23], plant_b: [.25, .66, .25],
  counter: [.3, .9, .31, 1], stove: [.3, .9, .31], sink: [.5, 1.15, .31], fridge: [.31, 1.78, .33], dining_table: [.95, .76, .5, 1], round_table: [.57, .76, .57, 1], dining_chair: [.21, .97, .29], wood_chair: [.21, .96, .27], washer: [.3, .86, .31, 1],
  bed_double: [.88, .6, 1.06], bed_single: [.56, .55, 1.02], nightstand_a: [.25, .6, .2, 1], wardrobe: [.65, 2.05, .3], wardrobe_s: [.45, 2, .29], dresser: [.85, 1.95, .28], drawers: [.57, 1.88, .24], commode: [.55, 1.05, .27, 1], cupboard: [.55, 1.05, .28, 1], daybed: [.98, .6, .42],
  toilet: [.19, .81, .33], basin: [.28, 1, .23], bath: [.84, .67, .37], desk: [.7, .76, .35, 1], shelf: [.47, 2, .13], box: [.2, .34, .26, 1], ladder: [.28, 2, .08], trash: [.25, .54, .22], ottoman: [.35, .45, .25], radiator: [.52, .6, .05], tv: [.63, .8, .1], crate: [.5, 1, .5, 1], gondola: [1.2, 1.5, .4], pallet: [.6, .15, .5, 1], bench: [.8, .46, .22, 1], pew: [1.4, .9, .3],
}
export class Maker {
  constructor(world) { this.w = world; this.f = { x: 0, y: 0, z: 0, c: 1, s: 0, ry: 0 } }
  frame(x, y, z, ry) { this.f = { x, y, z, ry, c: Math.cos(ry), s: Math.sin(ry) }; return this }
  wx(x, z) { return this.f.x + x * this.f.c + z * this.f.s }
  wz(x, z) { return this.f.z - x * this.f.s + z * this.f.c }
  box(x, y, z, hx, hy, hz, mat, o) { const s = { x: this.wx(x, z), y: this.f.y + y, z: this.wz(x, z), hx, hy, hz, ry: this.f.ry, mat, ...o }; this.w.solids.push(s); return s }
  // From corner to corner instead of centre and halves.
  span(x0, y0, z0, x1, y1, z1, mat, o) { return x1 - x0 > .005 && y1 - y0 > .005 && z1 - z0 > .005 ? this.box((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2, mat, o) : null }
}
// A wall along x (axis 0) or z (axis 1) from a to b at `at`, thickness t, with holes. Hole: {s, w, y0, y1, k}, s = its middle.
function wall(M, H, o) {
  const { ax, a, b, at, t, y, h, mat, ext } = o, holes = (o.holes || []).sort((p, q) => p.s - q.s), top = holes.length ? Math.max(...holes.map(q => q.y1)) : 0
  const put = (p, q, y0, y1) => ax ? M.span(at - t / 2, y + y0, p, at + t / 2, y + y1, q, mat, { wall: 1 }) : M.span(p, y + y0, at - t / 2, q, y + y1, at + t / 2, mat, { wall: 1 })
  if (!holes.length) put(a, b, 0, h); else {
    put(a, b, top, h); let p = a
    for (const q of holes) { put(p, q.s - q.w / 2, 0, top); put(q.s - q.w / 2, q.s + q.w / 2, 0, q.y0); if (q.y1 < top - .01) put(q.s - q.w / 2, q.s + q.w / 2, q.y1, top); p = q.s + q.w / 2 }
    put(p, b, 0, top)
  }
  H.walls.push({ ax, a, b, at, t, y, h, ext: ext || 0, mat, holes, A: o.A, B: o.B })
}
const door = (s, w = 1.05) => ({ s, w, y0: 0, y1: 2.12, k: 'door' })
// How long a room of each kind is along its outside wall: least, best, most. In the small ones one door is enough.
const WIDE = { living: [4, 5.6, 7], kitchen: [2.8, 3.6, 5], bedroom: [2.9, 3.9, 5.2], bath: [2, 2.6, 3.4], store: [2, 2.6, 3.6], office: [2.9, 4.2, 6.8], shop: [4, 8, 10], cafe: [4, 8, 10], empty: [2.6, 4, 6] }, SMALL = { bath: 1, store: 1 }, SHOPS = { shop: 1, cafe: 1 }
const HOME = [['living', 'kitchen', 'bath', 'bedroom', 'store', 'bedroom', 'bath', 'living', 'bedroom'], ['bedroom', 'living', 'bath', 'kitchen', 'bedroom', 'store', 'bedroom', 'bath', 'bedroom'], ['living', 'bedroom', 'kitchen', 'bath', 'bedroom', 'bath', 'bedroom', 'store', 'bedroom']], COTTAGE = ['living', 'bedroom', 'kitchen', 'bath', 'bedroom', 'store'], BEHIND = ['store', 'kitchen', 'bath', 'office', 'store']
// Which rooms a storey has, in which order they stand along the hall, and which doors join them. Rooms: {t, row, i, k}, k bays from bay i.
function storey(R, { bays, bay, Z, aisle, hall, pool, shop, entry }) {
  const fit = (t, left) => { const [lo, best, hi] = WIDE[t]; let k0 = 0, e0 = 1e9; const want = t === 'office' && R.next() < .3 ? hi : best; for (let k = 1; k <= left; k++) { const v = k * bay; if (v < lo - .35 || v > hi + .5) continue; if (Math.abs(v - want) < e0) { e0 = Math.abs(v - want); k0 = k } } return k0 }
  const rows = Z.map(() => []), left = Z.map(() => bays); let n = 0, miss = 0
  if (shop) { const kind = shop === 'cafe' ? 'cafe' : 'shop'; if (bays * bay > 11) { const k = Math.ceil(bays / 2); rows[0].push({ t: kind, k }, { t: 'shop', k: bays - k }) } else rows[0].push({ t: kind, k: bays }); left[0] = 0; pool = BEHIND }
  while (left.some(v => v)) { const j = left[0] >= (left[1] || 0) ? 0 : 1, t = pool[n++ % pool.length], k = fit(t, left[j]); if (k) { rows[j].push({ t, k }); left[j] -= k; miss = 0 } else if (++miss > pool.length) { if (rows[j].length) rows[j][0].k += left[j]; else rows[j].push({ t: pool[0], k: left[j] }); left[j] = 0; miss = 0 } }
  let best = null, low = 1e9
  for (let t = 0; t < 7; t++) {
    const rooms = []; rows.forEach((l, row) => { const q = l.map(v => ({ ...v })); if (!(shop && !row)) for (let i = q.length - 1; i > 0; i--) { const j = R.int(0, i), v = q[i]; q[i] = q[j]; q[j] = v } let i = 0; for (const v of q) { rooms.push({ ...v, row, i }); i += v.k } })
    const N = rooms.length, set = rooms.map((_, i) => i), deg = rooms.map(() => 0), doors = [], maybe = [], root = i => { while (set[i] !== i) i = set[i]; return i }, HALL = N; set.push(N)
    const add = e => { doors.push(e); deg[e.a]++; if (e.b < N) deg[e.b]++; set[root(e.a)] = root(e.b) }, small = i => i < N && SMALL[rooms[i].t]
    rooms.forEach((q, i) => { if (aisle) add({ a: i, b: HALL, k: 'pass' }); if (hall && !q.i && !(aisle && small(i))) { add({ a: i, b: HALL, k: 'hall', end: q.row }); if (Z.length < 2) add({ a: i, b: HALL, k: 'hall', end: 1 }) } })
    rooms.forEach((q, i) => rooms.forEach((v, j) => { if (j === i) return; if (v.row === q.row && v.i === q.i + q.k) maybe.push({ a: i, b: j, k: 'row', r: R.next() }); else if (!aisle && !q.row && v.row && (Math.min(q.i + q.k, v.i + v.k) - Math.max(q.i, v.i)) * bay > 2.3) maybe.push({ a: i, b: j, k: 'back', r: R.next() }) })); maybe.sort((p, q) => p.r - q.r)
    for (let i = 0; i < N; i++) if (small(i) && !deg[i]) { const e = maybe.find(e => (e.a === i && !small(e.b)) || (e.b === i && !small(e.a))); if (e) { add(e); e.used = 1 } }
    for (const e of maybe) if (!e.used && !small(e.a) && !small(e.b) && (root(e.a) !== root(e.b) || deg[e.a] < 2 || deg[e.b] < 2 || e.r < .3)) { add(e); e.used = 1 }
    let bad = 0; for (const e of maybe) if (!e.used && root(e.a) !== root(e.b)) { add(e); e.used = 1; bad += 5 }
    rooms.forEach((q, i) => { if (!small(i) && deg[i] < 2) bad++; if (entry && !q.row && !q.i && (q.t === 'bath' || q.t === 'bedroom')) bad += 2 }); if (bad < low) { low = bad; best = { rooms, doors } } if (!bad) break
  }
  return best
}
export function house(M, o) {
  const R = M.R = new Rng(M.w.R.int(1, 2 ** 31 - 1)), { W, D, floors, kind } = o, ground = o.y, base = ground + .16, y0 = o.sink ?? 1.2
  M.frame(o.x, base, o.z, o.ry); const mir = o.mirror ? -1 : 1, X = v => v * mir
  const H = { id: M.w.houses.length, kind, x: o.x, y: base, z: o.z, ry: o.ry, W, D, floors, roof: o.roof, style: o.style, look: R.int(0, 1e6), walls: [], slabs: [], flights: [], rooms: [], items: [], rails: [], climbs: [], balconies: [], hut: null, mirror: mir, name: o.name || '', adj: o.adj || {}, levels: [], stairs: [], outs: [], shop: o.shop || '' }
  M.w.houses.push(H); const mat = o.mat || 'brick', xi0 = -W / 2 + EXT, xi1 = W / 2 - EXT, zi0 = -D / 2 + EXT, zi1 = D / 2 - EXT, stairs = floors > 1 || o.roof === 'flat', hx = xi0 + HALL, z0 = -FLIGHT / 2, z1 = FLIGHT / 2, access = stairs && o.roof === 'flat'
  const L = (a, b) => mir > 0 ? [a, b] : [-b, -a] // a span in x, mirrored
  const slab = (y, hole, last) => { // floor with a hole for the flight
    const t = .2; H.slabs.push({ y, t, hole, last }); if (!hole) { M.span(-W / 2, y - t, -D / 2, W / 2, y, D / 2, 'wood', { slab: 1 }); return }
    const [a, b] = L(-W / 2, xi0 + SW), [c, d] = L(xi0 + SW, W / 2); M.span(c, y - t, -D / 2, d, y, D / 2, 'wood', { slab: 1 }); M.span(a, y - t, -D / 2, b, y, z0, 'wood', { slab: 1 }); M.span(a, y - t, z1, b, y, D / 2, 'wood', { slab: 1 }); const [e, f] = L(-W / 2, xi0); M.span(e, y - t, z0, f, y, z1, 'wood')
  }
  M.span(-W / 2, -y0, -D / 2, W / 2, 0, D / 2, 'concrete', { slab: 1 }); H.slabs.push({ y: 0, t: y0, hole: false, base: true })
  // The hall with the stairs on one side. The rest has a row of rooms along the front and one along the back, in deep and
  // wide houses with a passage between them. The outside walls are cut into bays with one window each and a room takes whole
  // bays: so windows stand above each other and no inside wall ever meets one.
  const single = !stairs, rx = single ? xi0 : hx + INT, rw = xi1 - rx, rd = zi1 - zi0, rows = D > 6.8 ? 2 : 1, bays = Math.max(1, Math.round(rw / 3.1)), bay = rw / bays, look = R.int(0, 2)
  for (let f = 0; f < floors; f++) {
    const y = f * FH, wc = FH - .2, shop = !f && o.shop, aisle = rows > 1 && !shop && rw > 12 && rd >= 8.2 ? Math.min(1.9, rd - 6.7) : 0, sz = rows > 1 ? (shop ? R.range(-.1, -.03) : aisle ? R.range(-.02, .02) : R.range(-.07, .07)) * D : 0
    if (f) slab(y, true)
    const half = aisle ? aisle / 2 + INT : INT / 2, Z = rows > 1 ? [[sz + half, zi1], [zi0, sz - half]] : [[zi0, zi1]], pool = o.rooms?.[f] || (single ? COTTAGE : HOME[f ? (look + f) % 3 : 0])
    const plan = storey(R, { bays, bay, Z, aisle, hall: !single, pool, shop, entry: single && !f }), cells = plan.rooms, at = (row, k) => cells.find(q => q.row === row && k >= q.i && k < q.i + q.k), wet = q => q && (q.t === 'bath' || q.t === 'bedroom'), last = Z.length - 1
    // outside walls
    const wide = o.winW || (bay > 3.05 ? 1.35 : 1.15), front = [], back = [], left = [], right = [], win = (s, q) => q?.t === 'bath' ? { s, w: .8, y0: 1.3, y1: 2.28, k: 'win' } : { s, w: wide, y0: .92, y1: 2.28, k: 'win' }, mid = k => X(rx + bay * (k + .5))
    if (!single) { if (!f) { front.push(door(X(xi0 + 1.75))); back.push(door(X(xi0 + 1.75))) } else { front.push(win(X(xi0 + 1.6))); if (!o.adj?.back) back.push(win(X(xi0 + 1.6))) } }
    let gi = 0, go = bays - 1; if (single && !f) while (gi < bays - 1 && wet(at(0, gi))) gi++; if (wet(at(0, gi))) gi = 0; while (go > 0 && wet(at(last, go))) go--; if (wet(at(last, go))) go = bays - 1
    for (let k = 0; k < bays; k++) {
      const s = mid(k), q = at(0, k); if (shop && k === 0) front.push(door(s, 1.2)); else if (single && !f && k === gi) front.push(door(s)); else if (shop && bay > 2.5) front.push({ s, w: Math.min(2.6, bay - .6), y0: .45, y1: 2.45, k: 'shop' }); else if (f && o.balcony && (k + f) % 2 === 0 && q.t !== 'bath') { front.push({ s, w: 1.2, y0: 0, y1: 2.2, k: 'balc' }); H.balconies.push({ s, y, w: 2.4, d: 1.05 }) } else front.push(win(s, q))
      if (!f && k === go) back.push(door(s)); else back.push(win(s, at(last, k)))
    }
    const sides = (row, end) => { const [c, d] = Z[row]; return d - c > 2.2 ? [win((c + d) / 2, at(row, end))] : [] }
    if (!o.adj?.[mir > 0 ? 'right' : 'left']) { const l = mir > 0 ? right : left; for (let j = 0; j <= last; j++) l.push(...sides(j, bays - 1)); if (aisle) l.push({ ...win(sz), w: 1.1 }) }
    if (single && !o.adj?.[mir > 0 ? 'left' : 'right']) for (let j = 0; j <= last; j++) (mir > 0 ? left : right).push(...sides(j, 0))
    const E = { t: EXT, y, h: FH, mat, ext: 1 }; wall(M, H, { ...E, ax: 0, a: -W / 2, b: W / 2, at: D / 2 - EXT / 2, holes: front, side: 'front' }); wall(M, H, { ...E, ax: 0, a: -W / 2, b: W / 2, at: -D / 2 + EXT / 2, holes: back }); wall(M, H, { ...E, ax: 1, a: zi0, b: zi1, at: -W / 2 + EXT / 2, holes: left }); wall(M, H, { ...E, ax: 1, a: zi0, b: zi1, at: W / 2 - EXT / 2, holes: right })
    // Walls between bays go as far towards the smaller room as the windows allow
    const room = Math.max(0, bay / 2 - Math.max(wide, 1.05) / 2 - .24); for (const q of cells) { q.x0 = rx + q.i * bay; q.x1 = q.x0 + q.k * bay }
    for (const q of cells) { const n = cells.find(v => v.row === q.row && v.i === q.i + q.k); if (!n) continue; const s = (SMALL[n.t] || 0) - (SMALL[q.t] || 0), least = Math.min(room, bay * Math.min(q.k, n.k) - 2.15), e = shop && !q.row ? 0 : s ? s * least * R.range(.7, 1) : R.range(-.5, .5) * least; q.x1 += e; n.x0 = q.x1 }
    // inside walls with the doors the plan asks for
    const I = { t: INT, y, h: wc, mat: 'wood' }, hall = [], pass = [[], []], between = [], [ra, rb] = L(rx, xi1), near = (a, b) => { const m = Math.min(.9, (b - a) / 2); return R.next() < .5 ? a + m + R.range(0, Math.max(0, Math.min(.5, (b - a) / 2 - m))) : b - m - R.range(0, Math.max(0, Math.min(.5, (b - a) / 2 - m))) }
    for (const e of plan.doors) { const A = cells[e.a], B = cells[e.b]
      if (e.k === 'hall') hall.push(door(e.end ? zi0 + .95 : zi1 - .95)); else if (e.k === 'pass') pass[A.row].push(door(X(near(A.x0 + .1, A.x1 - .1)))); else if (e.k === 'row') { const [c, d] = Z[A.row], far = d - c > 2.6 && R.next() < .3, m = rows > 1 && !far ? (A.row ? d - .9 : c + .9) : R.range(c + .9, d - .9), w = A.t === B.t && SHOPS[A.t] || A.t === 'living' && B.t === 'kitchen' || A.t === 'kitchen' && B.t === 'living' ? 1.6 : 1.05; A.gate = { ...door(w > 1.2 ? Math.max(c + 1.1, Math.min(d - 1.1, m)) : m, w), open: w > 1.2 } } else between.push(door(X(near(Math.max(A.x0, B.x0) + .1, Math.min(A.x1, B.x1) - .1)))) }
    if (aisle) hall.push({ ...door(sz, 1.3), y1: 2.3, open: true }); if (!single) wall(M, H, { ...I, ax: 1, a: zi0, b: zi1, at: X(hx + INT / 2), holes: hall })
    if (aisle) { wall(M, H, { ...I, ax: 0, a: ra, b: rb, at: sz + aisle / 2 + INT / 2, holes: pass[0] }); wall(M, H, { ...I, ax: 0, a: ra, b: rb, at: sz - aisle / 2 - INT / 2, holes: pass[1] }) } else if (rows > 1) wall(M, H, { ...I, ax: 0, a: ra, b: rb, at: sz, holes: between })
    for (const q of cells) if (q.i + q.k < bays) wall(M, H, { ...I, ax: 1, a: Z[q.row][0], b: Z[q.row][1], at: X(q.x1), holes: q.gate ? [q.gate] : [] })
    // rooms
    const add = (a, b, c, d, type) => { const [p, q] = L(a, b); H.rooms.push({ f, y, x0: p, x1: q, z0: c, z1: d, type }) }
    if (!single) add(xi0, hx, zi0, zi1, 'hall'); if (aisle) add(rx, xi1, sz - aisle / 2, sz + aisle / 2, 'hall')
    for (const q of cells) add(q.x0 + (q.i ? INT / 2 : 0), q.x1 - (q.i + q.k < bays ? INT / 2 : 0), Z[q.row][0], Z[q.row][1], q.t)
    // steps up
    if (!single && (f < floors - 1 || access)) {
      H.flights.push({ f, y, x0: X(xi0 + (mir > 0 ? 0 : SW)), x1: X(xi0 + (mir > 0 ? SW : 0)), z0, z1 })
      const [a, b] = L(xi0, xi0 + SW); for (let i = 0; i < STEPS; i++) M.span(a, f ? y + (i + 1) * RISE - .3 : y, z0 + i * RUN, b, y + (i + 1) * RISE, z0 + (i + 1) * RUN, 'wood', { stair: 1 })
      H.stairs.push({ f, bottom: [X(xi0 + SW / 2), z0 - .45], top: [X(xi0 + SW / 2), z1 + .45] })
    }
    if (f && !single) { const [a, b] = L(xi0 + SW, xi0 + SW + .06); M.span(a, y, z0, b, y + .95, z1 - .02, 'wood', { rail: 1 }); H.rails.push({ ax: 1, a: z0, b: z1, at: X(xi0 + SW + .03), y }); if (f === floors - 1 && !access) { const [c, d] = L(xi0, xi0 + SW); M.span(c, y, z0 - .06, d, y + .95, z0, 'wood', { rail: 1 }); H.rails.push({ ax: 0, a: c, b: d, at: z0 - .03, y }) } }
    H.levels.push({ f, y })
  }
  for (const b of H.balconies) { const z = D / 2, h = b.w / 2; M.span(b.s - h, b.y - .16, z, b.s + h, b.y, z + b.d, 'concrete', { slab: 1 }); M.span(b.s - h, b.y, z + b.d - .06, b.s + h, b.y + 1, z + b.d, 'metal'); M.span(b.s - h, b.y, z, b.s - h + .06, b.y + 1, z + b.d, 'metal'); M.span(b.s + h - .06, b.y, z, b.s + h, b.y + 1, z + b.d, 'metal') }
  // the roof
  const yt = floors * FH
  if (o.roof === 'flat') {
    slab(yt, access, true); const p = .85, t = .24; for (const [a, c, b, d] of [[-W / 2, -D / 2, W / 2, -D / 2 + t], [-W / 2, D / 2 - t, W / 2, D / 2], [-W / 2, -D / 2 + t, -W / 2 + t, D / 2 - t], [W / 2 - t, -D / 2 + t, W / 2, D / 2 - t]]) M.span(a, yt, c, b, yt + p, d, mat, { parapet: 1 })
    if (access) { // a little house over the last flight, open to the roof on two sides
      const a = xi0 - EXT, b = hx + INT, c = -2.7, d = 3.2, h = 2.45, g = { t: .18, y: yt, h, mat: 'brick', ext: 2 }; H.hut = { x0: Math.min(X(a), X(b)), x1: Math.max(X(a), X(b)), z0: c, z1: d, y: yt, h }
      const [p0, p1] = L(a, b); wall(M, H, { ...g, ax: 1, a: c, b: d, at: X(b - .09), holes: [door(2.35, 1.1)] }); wall(M, H, { ...g, ax: 1, a: c, b: d, at: X(a + .09), holes: [] }); wall(M, H, { ...g, ax: 0, a: p0 + .18, b: p1 - .18, at: c + .09, holes: [] }); wall(M, H, { ...g, ax: 0, a: p0 + .18, b: p1 - .18, at: d - .09, holes: [] })
      M.span(p0 - .1, yt + h, c - .1, p1 + .1, yt + h + .15, d + .1, 'concrete', { slab: 1 }); const [r0, r1] = L(xi0 + SW, xi0 + SW + .06); M.span(r0, yt, z0, r1, yt + .95, z1 - .02, 'wood', { rail: 1 }); H.rails.push({ ax: 1, a: z0, b: z1, at: X(xi0 + SW + .03), y: yt })
    }
    H.levels.push({ f: floors, y: yt, roof: true })
    if (access) { // and steps up to the roof of the little house
      const u = H.hut, [c0, c1] = L(hx + INT + .1, hx + INT + .98), y = yt + u.h + .15, area = climb(M, H, { ax: 1, s0: -2.6, dir: 1, y0: yt, y1: y, c0, c1, land: .95, out: mir, from: floors, to: floors + 1 }); H.levels.push({ f: floors + 1, y, roof: true, area: [[u.x0 - .1, u.z0 - .1, u.x1 + .1, u.z1 + .1], area] })
      if (kind === 'light') { const x = (u.x0 + u.x1) / 2, z = 1.95; H.lamp = { x, z, y, r: 1.35 }; M.box(x, y + 1.15, z, 1.2, 1.15, 1.2, 'metal'); M.box(x, y + 3.1, z, 1.55, .8, 1.55, 'metal', { slope: 1 }) }
    }
  } else gable(M, H, W, D, yt, o.ridge ?? (W > D ? 0 : 1), o.pitch || .62, mat)
  // doors with leaves
  for (const q of H.walls) for (const h of q.holes) if (h.k === 'door') {
    const lx = q.ax ? q.at : h.s, lz = q.ax ? h.s : q.at, out = q.ext === 1 && q.y === 0, inn = q.ext === 0
    if (out || (inn && !h.open && R.next() < .4) || q.ext === 2) h.door = addDoor(M, H, lx, q.y, lz, q.ax, h.w, out ? R.next() < .55 : R.next() < .7, q.t)
    M.w.gaps.push({ x: M.wx(lx, lz), y: base + q.y, z: M.wz(lx, lz), id: h.door ?? -1, nx: q.ax ? Math.cos(H.ry) : Math.sin(H.ry), nz: q.ax ? -Math.sin(H.ry) : Math.cos(H.ry) })
    if (out) { const n = Math.sign(q.at), p = q.at + n * 1.15, i = q.at - n * .75; H.outs.push(q.ax ? { in: [i, h.s], out: [p, h.s] } : { in: [h.s, i], out: [h.s, p] }); M.w.keep.push({ x: M.wx(q.ax ? p : h.s, q.ax ? h.s : p), z: M.wz(q.ax ? p : h.s, q.ax ? h.s : p), r: 1.7 }) }
  }
  furnish(M, H, o, (rw > 8.6 ? 2 : 1) * rows * (o.loot ?? 1)); return H
}
export function addDoor(M, H, lx, y, lz, ax, w, open, t = .14) {
  const id = M.w.doors.length, f = M.f, ry = f.ry + (ax ? Math.PI / 2 : 0), x = M.wx(lx, lz), z = M.wz(lx, lz)
  M.w.doors.push({ id, x, y: f.y + y, z, ry, open, w, house: H.id }); M.w.leaves.push({ x, y: f.y + y + 1.04, z, hx: w / 2, hy: 1.04, hz: .03, ry, mat: 'wood', door: id, off: open }); return id
}
// Steel steps up to a roof, straight on, with a landing at the top. ax: 1 along z, 0 along x; from s0 towards dir, c0 to c1 across, `out` the side
// that lies open (-1: c0, 1: c1). Somebody lands up there and is knocked down: without a way up nobody could help.
function climb(M, H, o) {
  const { ax, s0, dir, y0, y1, c0, c1, land, out, from, to } = o, n = Math.ceil((y1 - y0) / RISE - .01) - 1, r = (y1 - y0) / (n + 1), e = s0 + dir * n * RUN, mid = (c0 + c1) / 2
  const put = (a, b, p, q, u, v, mat, k) => { if (a > b) [a, b] = [b, a]; return ax ? M.span(p, u, a, q, v, b, mat, k) : M.span(a, u, p, b, v, q, mat, k) }, edge = out < 0 ? c0 : c1 - .05
  for (let i = 0; i < n; i++) put(s0 + dir * i * RUN, s0 + dir * (i + 1) * RUN, c0, c1, y0 + (i + 1) * r - .06 - (i ? r : 0), y0 + (i + 1) * r, 'metal', { climb: 1 })
  put(e, e + dir * land, c0, c1, y1 - .14, y1, 'metal', { climb: 1 }); put(e, e + dir * land, edge, edge + .05, y1, y1 + 1, 'metal', { step: 1, guard: 1 }); put(e + dir * (land - .05), e + dir * land, c0, c1, y1, y1 + 1, 'metal', { step: 1, guard: 1 })
  for (let i = 0; i < n; i += 3) put(s0 + dir * i * RUN, s0 + dir * Math.min(n, i + 3) * RUN, edge, edge + .05, y0 + i * r, y0 + Math.min(n, i + 3) * r + .95, 'metal', { step: 1, guard: 1 }) // a rail for bodies, not for bullets
  H.climbs.push({ ax, s0, dir, n, r, y0, y1, c0, c1, land, out, e }); const at = s => ax ? [mid, s] : [s, mid]
  H.stairs.push({ f: from, to, out: from === undefined, bottom: at(s0 - dir * .45), top: at(e + dir * .45), len: Math.hypot(n * RUN + .9, y1 - y0) * 1.25 }); return ax ? [c0, Math.min(e, e + dir * land), c1, Math.max(e, e + dir * land)] : [Math.min(e, e + dir * land), c0, Math.max(e, e + dir * land), c1]
}
export function gable(M, H, W, D, y, ridge, pitch, mat, over = .4, rm = 'brick') {
  const span = (ridge ? W : D) / 2 + over, len = (ridge ? D : W) / 2 + over, half = span * pitch / 2, ry = M.f.ry + (ridge ? 0 : Math.PI / 2), yc = y + half - over * pitch + .02
  M.span(-W / 2, y - .2, -D / 2, W / 2, y, D / 2, 'wood', { slab: 1 }); H.slabs.push({ y, t: .2, hole: false, last: true })
  const s = { x: M.f.x, y: M.f.y + yc, z: M.f.z, hx: span, hy: half, hz: len, ry, mat: rm, slope: 1 }; M.w.solids.push(s); H.gable = { y, ridge, pitch, over, half, span, len, yc }
  const n = Math.max(2, Math.ceil(half * 2 / .55)), low = y - yc + .02; for (let i = 1; i < n; i++) { const top = -half + 2 * half * i / n, w = span * (1 - i / n); if (top > low + .1) M.w.solids.push({ x: s.x, y: s.y + (top + low) / 2, z: s.z, hx: w, hy: (top - low) / 2, hz: len, ry, mat: rm, step: 1 }) }
  return s
}
// One tall room: warehouse, barn, church. Gates at both ends, side doors, and in the big ones a floor half way up with stairs.
export function shed(M, o) {
  const R = M.w.R, { W, D, h, kind } = o, base = o.y + .06; M.frame(o.x, base, o.z, o.ry); const mat = o.mat || 'metal', t = mat === 'metal' ? .16 : .3
  const H = { id: M.w.houses.length, kind, x: o.x, y: base, z: o.z, ry: o.ry, W, D, floors: 1, h, roof: 'gable', style: o.style, look: R.int(0, 1e6), walls: [], slabs: [], flights: [], rooms: [], items: [], rails: [], climbs: [], balconies: [], hut: null, mirror: 1, name: o.name || '', adj: {}, levels: [{ f: 0, y: 0 }], stairs: [], outs: [], shop: '' }; M.w.houses.push(H)
  M.span(-W / 2, -1.6, -D / 2, W / 2, 0, D / 2, 'concrete', { slab: 1 }); H.slabs.push({ y: 0, t: 1.6, hole: false, base: true })
  const gw = o.gate || 4.4, gh = o.gateH || 4, gate = s => ({ s, w: gw, y0: 0, y1: gh, k: 'gate' }), E = { t, y: 0, h, mat, ext: 1 }, hi = s => o.church ? { s, w: 1.3, y0: 1.5, y1: 4.6, k: 'arch' } : { s, w: 2.6, y0: h - 1.7, y1: h - .6, k: 'high' }
  const side = sg => { const l = []; if (!o.church) l.push(door(sg * D * .3, 1.1)); const n = Math.floor(D / 6.5); for (let i = 0; i < n; i++) { const s = -D / 2 + D * (i + .5) / n; l.push(hi(s)) } for (let i = l.length - 1; i > 0; i--) if (l[0].k === 'door' && Math.abs(l[i].s - l[0].s) < (l[i].w + l[0].w) / 2 + .3) l.splice(i, 1); return l }
  wall(M, H, { ...E, ax: 0, a: -W / 2, b: W / 2, at: D / 2 - t / 2, holes: W > 18 && !o.church ? [gate(-W * .24), door(0, 1.1), gate(W * .24)] : [gate(0)] }); wall(M, H, { ...E, ax: 0, a: -W / 2, b: W / 2, at: -D / 2 + t / 2, holes: o.church ? [door(-W * .3, 1.1)] : W > 18 ? [door(-W * .3, 1.1), gate(W * .15)] : [gate(0)] })
  wall(M, H, { ...E, ax: 1, a: -D / 2 + t, b: D / 2 - t, at: -W / 2 + t / 2, holes: side(1) }); wall(M, H, { ...E, ax: 1, a: -D / 2 + t, b: D / 2 - t, at: W / 2 - t / 2, holes: side(-1) })
  H.rooms.push({ f: 0, y: 0, x0: -W / 2 + t, x1: W / 2 - t, z0: -D / 2 + t, z1: D / 2 - t, type: 'bay' })
  if (o.loft) { // a floor along the left wall, 3 m up
    const x1 = -W / 2 + t + o.loft, y = FH, z0 = -D / 2 + t, z1 = D / 2 - t; M.span(-W / 2 + t, y - .2, z0, x1, y, z1, 'wood', { slab: 1 }); H.slabs.push({ y, t: .2, x0: -W / 2 + t, x1, z0, z1, loft: 1 }); H.levels.push({ f: 1, y })
    const zs = D * .02, xs = x1 + .1; for (let i = 0; i < STEPS; i++) M.span(xs, 0, zs - FLIGHT + i * RUN, xs + SW, (i + 1) * RISE, zs - FLIGHT + (i + 1) * RUN, 'metal', { stair: 1 })
    M.span(x1, y - .2, zs, xs + SW, y, zs + 1.3, 'wood', { slab: 1 }); H.slabs.push({ y, t: .2, x0: x1, x1: xs + SW, z0: zs, z1: zs + 1.3, loft: 1 }); H.flights.push({ f: 0, y: 0, x0: xs, x1: xs + SW, z0: zs - FLIGHT, z1: zs, open: 1 }); H.stairs.push({ f: 0, bottom: [xs + SW / 2, zs - FLIGHT - .5], top: [xs + SW / 2, zs + .5] })
    const rail = (ax, a, b, at) => { ax ? M.span(at - .03, y, a, at + .03, y + 1, b, 'metal', { rail: 1 }) : M.span(a, y, at - .03, b, y + 1, at + .03, 'metal', { rail: 1 }); H.rails.push({ ax, a, b, at, y }) }; rail(1, z0, zs, x1 - .03); rail(1, zs + 1.3, z1, x1 - .03); rail(0, x1, xs + SW, zs + 1.27); rail(1, zs, zs + 1.3, xs + SW - .03)
    H.rooms.push({ f: 1, y, x0: -W / 2 + t, x1, z0, z1, type: 'loft' }); for (let i = 0; i < 3; i++) M.w.lootSpots.push({ x: M.wx(-W / 2 + t + o.loft / 2, z0 + 1.5 + i * (z1 - z0 - 3) / 2), y: base + y, z: M.wz(-W / 2 + t + o.loft / 2, z0 + 1.5 + i * (z1 - z0 - 3) / 2), tier: 3, house: H.id })
  }
  gable(M, H, W, D, h, W > D ? 0 : 1, o.pitch || .3, mat, .35, mat === 'metal' ? 'metal' : 'brick').shell = 1; H.slabs.pop(); if (kind === 'warehouse') { // the gentle roofs of the yard can be walked on: up the back wall
    const q = H.gable, y1 = q.yc - q.half, z = -D / 2 - q.over - .01; M.w.solids.findLast(s => s.slope === 1).walk = 1; const area = climb(M, H, { ax: 0, s0: -W * .3 + 1.5, dir: 1, y0: -.06, y1, c0: z - 1.1, c1: z, land: 1.3, out: -1, to: 9 }), e = .42; H.levels.push({ f: 9, y: y1, roof: true, rise: q, area: [[-q.len + e, -q.span, q.len - e, q.span - e], area] }) }
  M.w.solids.splice(M.w.solids.findIndex(s => s.slab && s.x === M.wx(0, 0) && Math.abs(s.y - (base + h - .1)) < 1e-6 && s.hx === W / 2), 1); H.open = true
  for (const q of H.walls) for (const g of q.holes) if (g.k === 'door' || g.k === 'gate') { const lx = q.ax ? q.at : g.s, lz = q.ax ? g.s : q.at, n = Math.sign(q.at); if (g.k === 'door') g.door = addDoor(M, H, lx, 0, lz, q.ax, g.w, R.next() < .6, t); M.w.gaps.push({ x: M.wx(lx, lz), y: base, z: M.wz(lx, lz), id: g.door ?? -1, nx: q.ax ? Math.cos(H.ry) : Math.sin(H.ry), nz: q.ax ? -Math.sin(H.ry) : Math.cos(H.ry) }); const p = q.at + n * 1.2, i = q.at - n * .8; H.outs.push(q.ax ? { in: [i, g.s], out: [p, g.s] } : { in: [g.s, i], out: [g.s, p] }); M.w.keep.push({ x: M.wx(q.ax ? p : g.s, q.ax ? g.s : p), z: M.wz(q.ax ? p : g.s, q.ax ? g.s : p), r: g.k === 'gate' ? 3 : 1.7 }) }
  return H
}
