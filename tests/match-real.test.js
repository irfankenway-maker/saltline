// The save with the real island, the real fights and the real minds: whoever goes on from it must get exactly the same match.
import test from 'node:test'
import assert from 'node:assert/strict'
import { Match } from '../src/match/index.js'
import { makeWorld } from '../src/world/index.js'
import { Events } from '../src/core/events.js'
const step = (m, s, log) => { for (let i = 0; i < s * 60 && m.state !== 'over'; i++) { m.step(1 / 60); const e = m.events.drain(); if (log) for (const x of e) log.push(x.type + (x.id ?? '') + (x.by ?? '')) } }
for (const [seed, at, on] of [[3, 25, 40], [4, 130, 60], [5, 400, 60]]) test(`match ${seed}: saved at ${at} s, the next ${on} s are the same`, () => {
  const world = makeWorld({ seed: 1, size: 640 }), m = new Match({ seed, world, events: new Events(), level: 1 }); m.actors[0].bot = true; step(m, at)
  const text = JSON.stringify(m.save()), w2 = makeWorld({ seed: 1, size: 640 }), n = Match.load(w2, JSON.parse(text), new Events()); assert.equal(JSON.stringify(n.save()), text, 'loading and saving again gives the same text')
  const a = [], b = []; step(m, on, a); step(n, on, b); const i = a.findIndex((x, k) => x !== b[k]); assert.equal(i, -1, `event ${i}: ${a[i]} against ${b[i]}`); assert.equal(a.length, b.length); assert.equal(JSON.stringify(n.save()), JSON.stringify(m.save()))
})
// The first match of somebody who does not know the game
const world = makeWorld({ seed: 1, size: 640 }), fresh = seed => new Match({ seed, world, events: new Events(), level: 1 })
test('whoever presses nothing in the plane lands on the island, soon, with the squad around them and a gun near', () => {
  let far = 0; for (let s = 1; s <= 12; s++) {
    const m = fresh(s), a = m.actors[0], p = m.plane; assert.ok(p.place, 'the plate can say where'); assert.ok(p.auto > p.from && p.auto < p.len); while (a.state !== 'alive' && m.time < 60) { m.step(1 / 60); m.events.drain() }
    assert.equal(a.state, 'alive', `seed ${s}`); assert.ok(world.height(a.x, a.z) > world.water, `seed ${s}: in the sea`); assert.ok(m.time < 35, `seed ${s}: ${m.time.toFixed(1)} s`); step(m, 4)
    if (m.actors.slice(1, 4).filter(o => Math.hypot(o.x - a.x, o.z - a.z) < 90 && world.height(o.x, o.z) > world.water).length < 2) far++; const g = Math.min(...m.loot.filter(o => o.kind === 'gun' && !o.taken).map(o => Math.hypot(o.x - a.x, o.z - a.z))); if (g > 30) far++
  } assert.ok(far < 3, `${far} of 24 checks: alone or without a gun near`)
})
test('you are told who got you, and stand in the duel two seconds after you are out', () => {
  for (const [ang, side] of [[0, 'front'], [Math.PI, 'behind'], [Math.PI / 2, 'left'], [-Math.PI / 2, 'right']]) {
    const m = fresh(7), a = m.actors[0]; while (m.time < 45) { a.health = 100; a.armor = 100; m.step(1 / 60); m.events.drain() } assert.equal(a.state, 'alive'); a.armor = 0; const f = m.actors.find(o => o.squad > 0 && o.state === 'alive' && o.vehicle == null)
    f.x = a.x + Math.sin(a.yaw + ang) * 38; f.z = a.z + Math.cos(a.yaw + ang) * 38; m.combat.hurt(a, 500, f, { gun: 'drovna', x: a.x, y: a.y + 1.3, z: a.z }); assert.equal(a.state, 'down'); assert.deepEqual({ ...m.stats[0].got }, { by: f.id, gun: 'drovna', d: 38, side })
    if (side === 'front') { m.combat.hurt(a, 500, f, { gun: 'drovna', x: a.x, y: a.y + 1, z: a.z }); const t = m.time; while (a.state !== 'duel' && m.time < t + 20) { m.step(1 / 60); m.events.drain() } assert.ok(m.time - t > 1.5 && m.time - t < 2.6, `${(m.time - t).toFixed(1)} s`) }
  }
})
test('when the last squads walk past each other, each gets the nearest one marked; nobody fails a hunt they did not ask for', () => {
  const m = fresh(301); m.actors[0].bot = true; const log = []; let marked = 0; while (m.state !== 'over' && m.time < 900) { m.step(1 / 60); for (const e of m.events.drain()) { if (e.type === 'contract' && e.last) log.push('shown to you') }
    if (m.tick % 60 === 0) for (const k of m.contracts) if (k.last) { marked++; assert.ok(m.squadsLeft <= 4 || m.time - m.lastOut < 95); assert.notEqual(k.target, k.squad); const g = k.goals[0], T = m.squads[k.target].ids.map(i => m.byId[i]); if (k.seen > 5.8 && T.some(a => a.state === 'alive')) assert.ok(T.some(a => Math.hypot(a.x - g.x, a.z - g.z) < 30), 'the mark is where they are') } }
  assert.equal(m.state, 'over'); assert.ok(marked > 0, 'this quiet match had marked squads')
})
test('a mate down on a roof can be helped from the ground beside it, for as long as it takes, but not through a wall or from far below', () => {
  const m = fresh(7), a = m.actors[0], b = m.actors[1]; while (m.time < 45) { for (const o of [a, b]) { o.health = 100; o.armor = 100 } m.step(1 / 60); m.events.drain() }
  const open = (dy, wall) => { const w = m.combat.world, ray = w.ray; Object.assign(a, { state: 'alive', x: 7.61, z: -44.09, vehicle: null }); a.y = w.height(a.x, a.z); Object.assign(b, { state: 'down', x: a.x + 1.4, z: a.z, y: a.y + dy }); if (wall) w.ray = () => ({ t: .3, mat: 'concrete' }); const n = m.nearby(a); w.ray = ray; return n?.type === 'revive' && n.id === b.id }
  assert.equal(open(0), true); assert.equal(open(2.5), true, 'beside a container'); assert.equal(open(3.4), false, 'too high'); assert.equal(open(2.5, true), false, 'something solid between')
})
test('your sign shows the shortest walk, says the floor, and does not jump', () => {
  const m = fresh(21), a = m.actors[0]; step(m, 45); a.guns = [null, null]; m.combat.hurt = () => {}; for (const o of m.actors) if (o.squad === 0 && o !== a) o.state = 'dead'
  const guns = () => m.loot.filter(o => o.kind === 'gun' && !o.taken), flat = o => Math.hypot(o.x - a.x, o.z - a.z); let n = 0, other = 0, saved = 0
  for (let i = 0; i < world.lootSpots.length; i += 13) {
    const s = world.lootSpots[i]; Object.assign(a, { state: 'alive', vehicle: null, x: s.x, y: s.y, z: s.z }); if ((s.x - m.zone.x) ** 2 + (s.z - m.zone.z) ** 2 > m.zone.r ** 2) continue
    m.sign.kept = {}; const p = m.advice(a); if (p?.key !== 'gun') continue; n++
    const near = guns().sort((p, q) => flat(p) - flat(q))[0], r = m.sign.route(a, near); assert.ok(p.d <= r.walk + 9, `spot ${i}: ${p.d} m to walk, the nearest on the map ${r.walk.toFixed(0)} m`); if (r.walk > p.d + 5) saved++
    if (p.floor) { other++; assert.ok((p.y - a.y) * p.floor > 1.2, `spot ${i}: floor ${p.floor}, height ${p.y - a.y}`) } else assert.ok(Math.abs(p.y - a.y) < 1.9 || m.sign.house({ x: s.x, z: s.z }) !== m.sign.house(p), `spot ${i}: another floor and not said`)
    for (const k of [.4, .8]) { a.x = s.x + k; const q = m.advice(a); assert.ok(q.key !== 'gun' || (q.x === p.x && q.z === p.z), `spot ${i}: the sign jumped after ${k} m`) }
  }
  assert.ok(n > 40 && saved > 5, `${n} places, ${other} on another floor, ${saved} shorter than the nearest on the map`)
})
test('on the stairs the sign shows their end, not the step behind you', () => {
  const m = fresh(22), a = m.actors[0], S = m.sign; step(m, 45); a.state = 'alive'; let n = 0
  for (const h of world.houses.filter(h => h.nav.length > 2).slice(0, 12)) {
    const l = world.lootSpots.filter(s => S.house(s) === h).sort((p, q) => p.y - q.y); if (l.length < 2 || l.at(-1).y - l[0].y < 2.5) continue; const goal = l[0], top = l.at(-1); S.flights = []; Object.assign(a, { x: top.x, y: top.y, z: top.z }); S.route(a, goal)
    for (const f of [...S.flights]) { const ends = new Set(); for (const t of [.2, .4, .6, .8]) { Object.assign(a, { x: f.p.x + (f.q.x - f.p.x) * t, y: f.p.y + (f.q.y - f.p.y) * t, z: f.p.z + (f.q.z - f.p.z) * t }); const g = S.route(a, goal).go; if (g) ends.add(g.y.toFixed(1)) } assert.deepEqual([...ends], [f.q.y.toFixed(1)], h.name + ' ' + h.id); n++ }
  } assert.ok(n > 8, String(n))
})
test('asking for the sign changes nothing in the match', () => {
  const m = fresh(23); step(m, 50); const w2 = makeWorld({ seed: 1, size: 640 }), n = Match.load(w2, JSON.parse(JSON.stringify(m.save())), new Events()); assert.ok(!('sign' in n.save()))
  for (let i = 0; i < 1800; i++) { if (i % 6 === 0) m.advice(m.actors[0]); m.step(1 / 60); n.step(1 / 60); m.events.drain(); n.events.drain() } assert.equal(JSON.stringify(n.save()), JSON.stringify(m.save()))
})
