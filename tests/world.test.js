import test from 'node:test'
import { CARS } from '../src/combat/cars.js'
import assert from 'node:assert/strict'
import { makeWorld } from '../src/world/index.js'
import { Rng } from '../src/core/rng.js'
const seeds = [1, 2, 3], worlds = seeds.map(seed => makeWorld({ seed, size: 640 })), w = worlds[0], S = 300
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), long = P => P.reduce((l, p, i) => i ? l + dist(p, P[i - 1]) : 0, 0)
const spot = (w, R) => { for (;;) { const x = R.range(-S, S), z = R.range(-S, S); if (w.height(x, z) > .5 && !w.housesAt(x, z).some(h => { const c = Math.cos(h.ry), s = Math.sin(h.ry), a = x - h.x, b = z - h.z; return Math.abs(c * a - s * b) < h.W / 2 + 1 && Math.abs(s * a + c * b) < h.D / 2 + 1 })) return { x, y: w.height(x, z), z } } }
test('same seed, same island; it answers everything in the design', () => {
  const b = makeWorld({ seed: 1, size: 640 }); assert.equal(b.solids.length, w.solids.length); assert.deepEqual(b.solids[5000], w.solids[5000]); assert.deepEqual(b.lootSpots, w.lootSpots)
  for (const k of ['size', 'seed', 'water', 'height', 'solids', 'ray', 'near', 'floorAt', 'path', 'cover', 'doors', 'toggleDoor', 'buildings', 'pois', 'lootSpots', 'buySpots', 'vehicleSpots', 'duelArena', 'save', 'load']) assert.ok(w[k] !== undefined, k)
  assert.ok(w.pois.length >= 6 && w.buySpots.length >= 6 && w.vehicleSpots.length >= 10)
})
test('no building is cut off: every door leads in and every flight of stairs arrives', () => { for (const q of worlds) assert.deepEqual(q.nav.bad, [], 'seed ' + q.seed) })
test('every room of every building can be walked to from the harbour', () => {
  for (const q of worlds) { const from = q.buySpots[0], lost = []; let n = 0
    for (const b of q.buildings) for (const r of b.rooms) { n++; const p = q.path(from, { x: r.x, y: r.y, z: r.z }), e = p[p.length - 1]; if (!e || dist(e, r) > 2.6 || Math.abs(e.y - r.y) > .4) lost.push(`${b.kind}${b.id} f${r.floor} ${r.type}`) }
    console.log(`  seed ${q.seed}: ${q.buildings.length} buildings, ${n} rooms, not reached: ${lost.length}`, lost.slice(0, 6)); assert.equal(lost.length, 0) } })
test('a way exists between any two places, and nothing solid stands in it', () => {
  for (const q of worlds) { const R = new Rng(5); let none = 0, hits = 0, legs = 0, detour = 0; const at = []
    for (let i = 0; i < 300; i++) { const a = spot(q, R), b = i % 2 ? R.pick(q.lootSpots) : spot(q, R), P = q.path(a, b); if (!P.length) { none++; continue } detour += long([a, ...P]) / Math.max(8, dist(a, b)); let p = P[0]; for (const e of P.slice(1)) { const l = dist(p, e); if (l > .3) { legs++; const h = q.ray(p.x, p.y + 1.1, p.z, (e.x - p.x) / l, 0, (e.z - p.z) / l, l); if (h && h.solid && Math.abs(e.y - p.y) < .3 && h.solid.door === undefined) { hits++; if (at.length < 4) at.push(h.solid.prop || h.solid.furn || Object.keys(h.solid).slice(7).join()) } } p = e } }
    console.log(`  seed ${q.seed}: no way ${none} of 300, legs through something solid ${hits} of ${legs}, ${(detour / 300).toFixed(2)} times the straight line`, at); assert.equal(none, 0); assert.ok(hits <= legs * .002) } })
test('ways are quick to find', () => { const R = new Rng(9), t = []; for (let i = 0; i < 600; i++) { const a = spot(w, R), b = spot(w, R), s = performance.now(); w.path(a, b); t.push(performance.now() - s) } const u = t.slice(100).sort((a, b) => a - b); console.log(`  path: mean ${(u.reduce((a, b) => a + b) / u.length).toFixed(3)} ms, 99th ${u[Math.floor(u.length * .99)].toFixed(3)} ms, worst ${u.at(-1).toFixed(3)} ms`); assert.ok(u.reduce((a, b) => a + b) / u.length < 1) })
test('rays are quick', () => {
  const R = new Rng(3), town = w.pois[0], q = []; for (let i = 0; i < 40000; i++) { const t = i % 2, x = t ? town.x + R.range(-90, 90) : R.range(-S, S), z = t ? town.z + R.range(-70, 70) : R.range(-S, S), a = R.range(0, 6.283), p = R.range(-.12, .12); q.push([x, w.height(x, z) + 1.6, z, Math.sin(a) * Math.cos(p), Math.sin(p), Math.cos(a) * Math.cos(p)]) }
  const out = {}; for (const r of q) w.ray(...r, 300, out); let s = performance.now(), n = 0; for (const r of q) if (w.ray(r[0], r[1], r[2], r[3], r[4], r[5], 300, out)) n++; const ms = (performance.now() - s) / q.length; s = performance.now(); for (const r of q) w.clear(r[0], r[1], r[2], r[0] + r[3] * 80, r[1] + r[4] * 80, r[2] + r[5] * 80); console.log(`  ray ${(ms * 1000).toFixed(2)} us, clear ${((performance.now() - s) / q.length * 1000).toFixed(2)} us, ${n} of ${q.length} hit`); assert.ok(ms < .01) })
test('ray, floorAt and near agree with a slow check of every solid', () => {
  const R = new Rng(11), box = w.solids.filter(s => !s.step && !s.slope && !s.off); for (let i = 0; i < 160; i++) { const c = R.pick(box), x = c.x + R.range(-9, 9), z = c.z + R.range(-9, 9), y = Math.max(w.height(x, z) + .1, c.y + R.range(-2, 2)), a = R.range(0, 6.283), p = R.range(-.6, .6), d = [Math.sin(a) * Math.cos(p), Math.sin(p), Math.cos(a) * Math.cos(p)]; let best = 60, inside = false
    for (const s of box) { const co = Math.cos(s.ry), si = Math.sin(s.ry), X = x - s.x, Z = z - s.z, o = [co * X - si * Z, y - s.y, si * X + co * Z], v = [co * d[0] - si * d[2], d[1], si * d[0] + co * d[2]], h = [s.hx, s.hy, s.hz]; let t0 = -1e9, t1 = 1e9; for (let k = 0; k < 3; k++) { if (Math.abs(v[k]) < 1e-9) { if (Math.abs(o[k]) > h[k]) t1 = -2e9; continue } let u = (-h[k] - o[k]) / v[k], q = (h[k] - o[k]) / v[k]; if (u > q) [u, q] = [q, u]; t0 = Math.max(t0, u); t1 = Math.min(t1, q) } if (t0 <= t1 && t0 > 0 && t0 < best) best = t0 }
    const h = w.ray(x, y, z, ...d, 60); if (h && h.solid && !h.solid.slope) assert.ok(Math.abs(h.t - best) < 1e-3, `ray ${h.t} against ${best}`); else if (best < 60) assert.ok(h && h.t <= best + 1e-3, 'missed a solid') }
})
test('nothing floats and nothing is buried', () => { for (const q of worlds) { const bad = []; for (const p of q.props) { const f = q.floorAt(p.x, p.y + .4, p.z), wet = p.k === 'ship', g = q.height(p.x, p.z); if (!wet && (p.y - Math.max(g, -9) > .9 && q.near(p.x, p.z, .1, p.y - .6, p.y + .05).length === 0 || g - p.y > .9)) bad.push(`${p.k} ${p.x.toFixed(0)},${p.z.toFixed(0)} ${(p.y - g).toFixed(1)}`) } for (const t of q.trees) if (Math.abs(q.height(t.x, t.z) - t.y) > .35) bad.push('tree ' + (q.height(t.x, t.z) - t.y).toFixed(1)); console.log(`  seed ${q.seed}: ${bad.length} of ${q.props.length + q.trees.length}`, bad.slice(0, 6)); assert.ok(bad.length === 0) } })
test('loot lies on something and can be reached', () => { for (const q of worlds) { const bad = []; for (const l of q.lootSpots) { const f = q.floorAt(l.x, l.y - .45, l.z), g = q.floorAt(l.x, l.y - .2, l.z); if (Math.abs(g - l.y) > .12) { bad.push('air ' + (l.y - g).toFixed(2)); continue } const p = q.path(q.buySpots[0], l), e = p[p.length - 1]; if (!e || dist(e, l) > 1.5 || Math.abs(e.y - l.y) > 1.3) bad.push(`far ${e ? dist(e, l).toFixed(1) : '-'} ${l.house ?? 'open'}`) } console.log(`  seed ${q.seed}: ${bad.length} of ${q.lootSpots.length}`, bad.slice(0, 6)); assert.ok(bad.length === 0) } })
test('ways through a house keep out of its walls', () => { for (const q of worlds) { const R = new Rng(5), shut = q.doors.filter(d => !d.open); shut.forEach(d => q.toggleDoor(d.id)); const H = q.houses.filter(h => h.rooms.length > 5), bad = []; let n = 0
  for (let i = 0; i < 1500; i++) { const h = H[R.int(0, H.length - 1)], c = Math.cos(h.ry), s = Math.sin(h.ry), [a, b] = [0, 1].map(() => { const r = h.rooms[R.int(0, h.rooms.length - 1)], x = (r.x0 + r.x1) / 2, z = (r.z0 + r.z1) / 2; return { x: h.x + x * c + z * s, y: h.y + r.y, z: h.z - x * s + z * c } }), P = q.path(a, b)
    for (let k = 1; k < P.length; k++) { const u = P[k - 1], v = P[k]; if (Math.abs(u.y - v.y) > .1 || dist(u, v) < .3) continue; n++; if (!q.clear(u.x, u.y + 2, u.z, v.x, v.y + 2, v.z)) bad.push([u, v].map(p => `${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)}`).join(' to ')) } }
  shut.forEach(d => q.toggleDoor(d.id)); assert.ok(n > 3000); assert.deepEqual(bad.slice(0, 5), [], `${bad.length} of ${n} stretches, seed ${q.seed}`) } })
test('homes have rooms of a believable size', () => { for (const q of worlds) for (const h of q.houses) for (const r of h.rooms) { const a = r.x1 - r.x0, b = r.z1 - r.z0, most = { bedroom: 26, bath: 26, living: 48, kitchen: 36 }[r.type]; if (most) assert.ok(a * b < most && Math.max(a, b) < 8.5, `${r.type} of ${a.toFixed(1)} by ${b.toFixed(1)} m, house ${h.id}, seed ${q.seed}`) } })
test('buy and vehicle places are level and free, with room in front', () => { for (const q of worlds) { for (const b of q.buySpots) { const c = Math.cos(b.ry), s = Math.sin(b.ry); for (const u of [-1, 0, 1]) for (const v of [-.75, 0, .75, 1.8]) { const x = b.x + u * c + v * s, z = b.z - u * s + v * c, f = q.floorAt(x, b.y, z); assert.ok(Math.abs(f - b.y) < .2, `buy spot slopes ${f - b.y} seed ${q.seed}`); assert.equal(q.near(x, z, .3, b.y + .4, b.y + 1.8).length, 0, `buy spot blocked by ${JSON.stringify(q.near(x, z, .3, b.y + .4, b.y + 1.8)[0])} seed ${q.seed}`) } } for (const v of q.vehicleSpots) assert.equal(q.near(v.x, v.z, 1.3, v.y + .5, v.y + 2).length, 0, `vehicle blocked seed ${q.seed} ${JSON.stringify(q.near(v.x, v.z, 1.3, v.y + .5, v.y + 2)[0])}`) } })
test('open ground has cover close by', () => { const R = new Rng(21), d = []; for (let i = 0; i < 1500; i++) { const p = spot(w, R); let b = 99; for (const c of w.cover(p.x, p.z, 40)) b = Math.min(b, dist(c, p)); d.push(b) } d.sort((a, b) => a - b); console.log(`  nearest cover: half within ${d[750].toFixed(1)} m, 95 of 100 within ${d[1425].toFixed(1)} m, worst ${d.at(-1).toFixed(1)} m`); assert.ok(d[1425] < 16) })
test('doors stop rays when shut, and save and load bring them back', () => { const d = w.doors[4], n = [Math.sin(d.ry), Math.cos(d.ry)], look = () => w.clear(d.x - n[0] * .5, d.y + 1, d.z - n[1] * .5, d.x + n[0] * .5, d.y + 1, d.z + n[1] * .5); const first = d.open, keep = JSON.parse(JSON.stringify(w.save())); assert.equal(look(), first); w.toggleDoor(4); assert.equal(look(), !first); w.load(keep); assert.equal(d.open, first); assert.equal(look(), first) })
test('the fort for second chances is closed off and even', () => { const a = w.duelArena; assert.equal(a.spawns.length, 2); for (const s of a.spawns) { assert.equal(w.near(s.x, s.z, .4, s.y + .3, s.y + 1.8).length, 0); assert.ok(Math.abs(w.floorAt(s.x, s.y + .2, s.z) - s.y) < .05) } const [p, q] = a.spawns; for (const h of [.6, 1.15, 1.75]) assert.ok(!w.clear(p.x, a.y + h, p.z, q.x, a.y + h, q.z), 'they see each other at once'); assert.ok(Math.hypot(p.x + q.x - 2 * a.x, p.z + q.z - 2 * a.z) < 1e-6);
  for (const s of w.solids) if (Math.abs(s.x - a.x) < 15 && Math.abs(s.z - a.z) < 10 && s.y > a.y) assert.ok(w.solids.some(o => Math.hypot(o.x + s.x - 2 * a.x, o.z + s.z - 2 * a.z) < 1e-6 && Math.abs(o.y - s.y) < 1e-6 && o.hx === s.hx && o.hy === s.hy && o.hz === s.hz && Math.abs(Math.sin(o.ry - s.ry)) < 1e-6), 'one side has something the other has not');
  assert.ok(w.path(a.spawns[0], a.spawns[1]).length) })
test('both kinds of car stand on every island, mixed in every district, and either fits on every spot', () => { for (const q of worlds) {
  const n = q.vehicleSpots.length, r = q.vehicleSpots.filter(v => v.kind === 'rover').length; assert.ok(q.vehicleSpots.every(v => v.kind === 'rover' || v.kind === 'truck') && Math.abs(r - (n - r)) <= 1, `${r} of ${n} are rovers, seed ${q.seed}`)
  const D = new Map(); for (const v of q.vehicleSpots) { const p = q.pois.reduce((a, b) => Math.hypot(a.x - v.x, a.z - v.z) <= Math.hypot(b.x - v.x, b.z - v.z) ? a : b); D.set(p, [...(D.get(p) || []), v.kind]) } for (const [p, k] of D) if (k.length > 1) assert.equal(new Set(k).size, 2, `only ${k[0]} at ${p.name}, seed ${q.seed}`)
  for (const v of q.vehicleSpots) for (const kind of ['truck', 'rover']) { const [hx, hz] = CARS[kind].half, c = Math.cos(v.ry), s = Math.sin(v.ry); for (let a = -1; a <= 1; a += .5) for (let b = -1; b <= 1; b += .25) { const x = v.x + a * hx * c + b * hz * s, z = v.z - a * hx * s + b * hz * c, hit = q.near(x, z, .15, v.y + .6, v.y + 2.2)[0]; assert.ok(!hit, `${kind} touches ${JSON.stringify(hit)} seed ${q.seed}`); assert.ok(Math.abs(q.floorAt(x, v.y + .3, z) - v.y) < .9, `${kind} stands too steep, seed ${q.seed}`) } }
} })

test('every flat roof has a way up and down, and steep roofs are slippery', () => {
  for (const w of worlds) {
    const seed = w.seed, out = { x: 0, z: 0 }; let roofs = 0, steep = 0
    for (const h of w.houses) {
      const c = Math.cos(h.ry), s = Math.sin(h.ry), W = (x, z, y) => ({ x: h.x + x * c + z * s, y: h.y + y, z: h.z - x * s + z * c })
      const door = W(...h.outs[0].out, 0); door.y = w.floorAt(door.x, h.y + .5, door.z)
      if (h.roof === 'flat') assert.ok(h.levels.some(l => l.roof), `${h.name} has a flat roof nobody can walk on`)
      for (const l of h.levels) {
        if (!l.roof) continue
        const q = l.area ? l.area[0] : [-h.W / 2 + 1, -h.D / 2 + 1, h.W / 2 - 1, h.D / 2 - 1]; let there = 0, back = 0, tried = 0
        for (const [u, v] of [[.2, .3], [.5, .15], [.8, .8]]) {
          const t = W(q[0] + (q[2] - q[0]) * u, q[1] + (q[3] - q[1]) * v, l.y); t.y = w.floorAt(t.x, h.y + l.y + (l.rise ? 3.2 : .5), t.z)
          if (Math.abs(t.y - h.y - l.y) > (l.rise ? 3.3 : .3) || h.lamp && l === h.levels.at(-1) && v > .5) continue // something stands here
          tried++; const near = (p, e) => { const z = p?.at(-1); return !!z && Math.hypot(z.x - e.x, z.z - e.z) < 1 && Math.abs(z.y - e.y) < 1 }
          there += near(w.path(door, t), t); back += near(w.path(t, door), door); assert.equal(w.slick(t.x, t.y, t.z, out), 0, `${h.name}: people must be able to stand on this roof`)
        }
        roofs++; assert.ok(tried > 0 && there === tried && back === tried, `seed ${seed}, ${h.name || h.kind} level ${l.f}: ${there} up and ${back} down of ${tried}`)
      }
      if (h.gable && !h.levels.some(l => l.rise)) { // a roof to slide off: it says so, and the way down really leads down
        const g = h.gable, side = g.span * .5, t = g.ridge ? W(side, 0, g.y) : W(0, side, g.y), y = w.floorAt(t.x, h.y + g.y + 12, t.z), k = w.slick(t.x, y, t.z, out)
        if (k > 0) { steep++; assert.ok(Math.abs(Math.hypot(out.x, out.z) - 1) < 1e-6); assert.ok(w.floorAt(t.x + out.x * .5, y + .4, t.z + out.z * .5) < y - .05, `${h.name || h.kind}: the way down leads up`) }
      }
    }
    assert.ok(roofs > 60, `only ${roofs} roofs`); assert.ok(steep > 10, `only ${steep} steep roofs`)
  }
})
