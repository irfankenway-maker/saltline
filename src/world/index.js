// The island as data: ground, solids, doors, ways, cover and places. No drawing here, the picture is in src/gfx/env.
import { Rng } from '../core/rng.js'
import { Land } from './land.js'
import { Space } from './space.js'
import { Nav } from './nav.js'
import { layout, build } from './plan.js'
// Trucks and off-roaders: half of each, in turns through every district, so that a district with two spots or more has both.
// Own dice, thrown after the island is laid out, so that nothing else on it moves.
function kinds(w) {
  const R = new Rng(w.seed * 6151 + 77), D = new Map(); for (const v of w.vehicleSpots) { let best = null, d = Infinity; for (const p of w.pois) { const q = Math.hypot(p.x - v.x, p.z - v.z); if (q < d) { d = q; best = p } } if (!D.has(best)) D.set(best, []); D.get(best).push(v) }
  let i = R.int(0, 1); for (const L of D.values()) { for (let k = L.length - 1; k > 0; k--) { const j = R.int(0, k), t = L[k]; L[k] = L[j]; L[j] = t } for (const v of L) v.kind = i++ % 2 ? 'rover' : 'truck' }
}
export function makeWorld({ seed = 1, size = 640 } = {}) {
  const w = { seed, size, water: 0, solids: [], houses: [], props: [], trees: [], bushes: [], blocks: [], decks: [], piers: [], poles: [], masts: [], doors: [], leaves: [], gaps: [], keep: [], lootSpots: [], buySpots: [], vehicleSpots: [], pois: [], duelArena: null, R: new Rng(seed * 7919 + 13) }
  const plan = layout(seed, size), land = w.land = new Land(seed, size, plan); build(w, plan); land.tops()
  w.props = w.props.filter(p => !p.gone); w.roads = plan.roads.map(r => ({ name: r.name, w: r.w, mat: r.mat === 2 ? 'asphalt' : 'dirt', pts: r.pts.map(p => ({ x: p.x, y: land.height(p.x, p.z), z: p.z })) }))
  for (const l of w.leaves) w.solids.push(l); const space = w.space = new Space(land); space.solids = w.solids; space.build()
  // houses and doorways by place
  const cell = 16, hash = new Map(), gap = new Map(), key = (x, z) => Math.floor(x / cell) * 1024 + Math.floor(z / cell), none = []
  for (const h of w.houses) { const r = Math.hypot(h.W, h.D) / 2 + 1.5, s = new Set(); for (let a = -r; a <= r + cell; a += cell) for (let b = -r; b <= r + cell; b += cell) s.add(key(h.x + Math.min(a, r), h.z + Math.min(b, r))); for (const k of s) { if (!hash.has(k)) hash.set(k, []); hash.get(k).push(h) } }
  for (const g of w.gaps) { const k = key(g.x, g.z); if (!gap.has(k)) gap.set(k, []); gap.get(k).push(g) }
  w.housesAt = (x, z) => hash.get(key(x, z)) || none
  const found = []; w.gapsNear = (ax, az, bx, bz) => { found.length = 0; const x0 = Math.floor((Math.min(ax, bx) - 1) / cell), x1 = Math.floor((Math.max(ax, bx) + 1) / cell), z0 = Math.floor((Math.min(az, bz) - 1) / cell), z1 = Math.floor((Math.max(az, bz) + 1) / cell); for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) { const l = gap.get(i * 1024 + j); if (l) for (const g of l) found.push(g) } return found }
  const nav = w.nav = new Nav(w), leaf = w.leaves
  w.height = (x, z) => land.height(x, z); w.ground = (x, z) => land.mat(x, z)
  w.ray = (ox, oy, oz, dx, dy, dz, max, out) => space.ray(ox, oy, oz, dx, dy, dz, max, out); w.clear = (ax, ay, az, bx, by, bz) => space.clear(ax, ay, az, bx, by, bz)
  w.near = (x, z, r, y0, y1, out) => space.near(x, z, r, y0, y1, out); w.floorAt = (x, y, z) => space.floorAt(x, y, z);
  // Is this a pitched roof nobody can stand on? Then how steep it is (rise by run), with the way down in out.x, out.z; else 0.
  w.slick = (x, y, z, out) => { if (y - space.floorAt(x, y, z) > .3 || space.on < 0) return 0; const s = space.solids[space.on]; if (s.slope !== 1 || s.walk) return 0; const c = Math.cos(s.ry), n = Math.sin(s.ry), k = c * (x - s.x) - n * (z - s.z) < 0 ? -1 : 1; out.x = c * k; out.z = -n * k; return 2 * s.hy / s.hx }
  w.path = (a, b) => nav.path(a, b)
  // Loot only where somebody can stand next to it, and everything exactly on the surface under it.
  for (const b of [...w.buySpots, ...w.vehicleSpots]) b.y = space.floorAt(b.x, b.y, b.z)
  kinds(w)
  w.lootSpots = w.lootSpots.filter(l => { l.y = space.floorAt(l.x, l.y - .2, l.z); const u = nav.locate(l); if (u < 0 || nav.comp[u] !== nav.main) return false; const q = nav.clampTo(u, l); return Math.hypot(q.x - l.x, q.z - l.z) < 1.2 && Math.abs(q.y - l.y) < 1.25 })
  // Leaves hide people: how much of a line of sight is left after the bushes and tree crowns on it, 1 = all of it.
  const bush = new Map(), bk = (x, z) => Math.floor(x / 8) * 1024 + Math.floor(z / 8), leafy = (x, y, z, r) => { const k = bk(x, z); if (!bush.has(k)) bush.set(k, []); bush.get(k).push([x, y, z, r]) }; for (const b of w.bushes) leafy(b.x, b.y + .55 * b.s, b.z, .85 * b.s); for (const t of w.trees) leafy(t.x, t.y + (t.k === 'pine' ? 4.4 : 5) * t.s, t.z, 2 * t.s)
  w.sight = (ax, ay, az, bx, by, bz) => { const dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.hypot(dx, dy, dz); let left = 1, last = -1; if (l < 2) return 1; for (let s = 0; s <= l && left > .05; s += 4) { const t = s / l, x = ax + dx * t, z = az + dz * t, ci = Math.floor(x / 8), cj = Math.floor(z / 8); for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) { const k = (ci + u) * 1024 + cj + v; if (s && k === last) continue; const L = bush.get(k); if (L) for (const b of L) { const q = ((b[0] - ax) * dx + (b[1] - ay) * dy + (b[2] - az) * dz) / l; if (q < s - 2 || q >= s + 2 || q < .6) continue; const e = Math.hypot(ax + dx * q / l - b[0], ay + dy * q / l - b[1], az + dz * q / l - b[2]); if (e < b[3]) left *= .1 + .9 * (e / b[3]) ** 3 } } } return left }
  w.cover = covers(w)
  w.toggleDoor = id => { const d = w.doors[id]; if (!d) return false; d.open = !d.open; space.off[leaf[id].i] = d.open ? 1 : 0; return d.open }
  w.buildings = w.houses.map(h => { const c = Math.cos(h.ry), s = Math.sin(h.ry), W = (x, z) => ({ x: h.x + x * c + z * s, z: h.z - x * s + z * c }); return { id: h.id, name: h.name, kind: h.kind, x: h.x, y: h.y, z: h.z, ry: h.ry, hx: h.W / 2, hz: h.D / 2, floors: h.floors, h: h.h || h.floors * 3, doors: h.outs.map(o => ({ ...W(o.out[0], o.out[1]), y: h.y })), rooms: h.rooms.map(r => ({ ...W((r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2), y: h.y + r.y, hx: (r.x1 - r.x0) / 2, hz: (r.z1 - r.z0) / 2, floor: r.f, type: r.type })), windows: h.walls.flatMap(q => q.ext === 1 ? q.holes.filter(o => o.k === 'win' || o.k === 'shop' || o.k === 'balc').map(o => { const n = Math.sign(q.at), i = q.at - n * .75, p = q.ax ? W(i, o.s) : W(o.s, i), a = h.ry + (q.ax ? n * Math.PI / 2 : n > 0 ? 0 : Math.PI); return { x: p.x, y: h.y + q.y, z: p.z, nx: Math.sin(a), nz: Math.cos(a), sill: o.y0 } }) : []), roof: h.roof === 'flat' } })
  w.save = () => ({ open: w.doors.map(d => d.open ? 1 : 0).join('') }); w.load = d => { if (d?.open) w.doors.forEach((q, i) => { if (q.open !== (d.open[i] === '1')) w.toggleDoor(i) }) }
  w.R = null; w.keep = null; return w
}
// Places to stand behind something: at the middle of low things, at both ends of tall ones. (nx, nz) points at what protects you,
// h is how high it reaches above your feet, (px, pz) is the way to step out when it is too high to shoot over.
function covers(w) {
  const { space, land, nav } = w, cell = 8, map = new Map(), g = nav.g0, list = w.coverAll = []
  const add = (x, y, z, nx, nz, h, px = 0, pz = 0) => { const c = { x, y, z, nx, nz, h, px, pz }; list.push(c); const k = Math.floor(x / cell) * 1024 + Math.floor(z / cell); if (!map.has(k)) map.set(k, []); map.get(k).push(c) }
  const free = (x, z) => { const i = Math.floor((x - g.x0) / g.cell), j = Math.floor((z - g.z0) / g.cell); return i >= 0 && j >= 0 && i < g.n && j < g.m && g.lab[j * g.n + i] > 0 }
  const sides = (s, y0, y1) => { const c = Math.cos(s.ry), n = Math.sin(s.ry); for (const [a, b, L, F] of [[1, 0, s.hz, s.hx], [-1, 0, s.hz, s.hx], [0, 1, s.hx, s.hz], [0, -1, s.hx, s.hz]]) { if (L < .42) continue; const nx = a * c + b * n, nz = -a * n + b * c, tx = nz, tz = -nx; let spots; const probe = d => { const x = s.x + nx * (F + d), z = s.z + nz * (F + d); return y1 - nav.gy[Math.min(nav.n - 1, Math.max(0, Math.floor((z + nav.half) / .5))) * nav.n + Math.min(nav.n - 1, Math.max(0, Math.floor((x + nav.half) / .5)))] }, h = probe(.6); if (h < .7) continue; if (h > 1.45) spots = L > .8 ? [[L - .3, 1], [-L + .3, -1]] : [[0, 1]]; else { spots = []; const m = Math.max(1, Math.round(L / 1.3)); for (let i = 0; i < m; i++) spots.push([-L + (i + .5) * 2 * L / m, 0]) } for (const [t, e] of spots) { const x = s.x + nx * (F + .62) + tx * t, z = s.z + nz * (F + .62) + tz * t; if (!free(x, z)) continue; const y = nav.gy[Math.floor((z + nav.half) / .5) * nav.n + Math.floor((x + nav.half) / .5)]; if (s.y - s.hy > y + .6 || y1 - y < .7) continue; add(x, y, z, -nx, -nz, y1 - y, tx * e, tz * e) } } }
  for (const s of w.solids) if (!s.wall && !s.stair && !s.slab && !s.furn && !s.step && s.door === undefined && !s.rail && !s.quay && !s.kerb && !s.parapet && !(s.tree && s.hx < .3)) sides(s, s.y - s.hy, s.y + s.hy)
  for (const h of w.houses) sides({ x: h.x, y: h.y + 1.5, z: h.z, hx: h.W / 2, hy: 1.5, hz: h.D / 2, ry: h.ry }, h.y, h.y + 3)
  return (x, z, r, out = []) => { out.length = 0; const a0 = Math.floor((x - r) / cell), a1 = Math.floor((x + r) / cell), b0 = Math.floor((z - r) / cell), b1 = Math.floor((z + r) / cell); for (let a = a0; a <= a1; a++) for (let b = b0; b <= b1; b++) { const l = map.get(a * 1024 + b); if (l) for (const c of l) if ((c.x - x) ** 2 + (c.z - z) ** 2 < r * r) out.push(c) } return out }
}
