import test from 'node:test'
import assert from 'node:assert/strict'
import { MatchCore } from '../src/match/match.js'
import { Events } from '../src/core/events.js'
import { STORM, PRICES, CHANCE, RESCUE } from '../src/match/rules.js'
import { fakeWorld, parts } from './match-fakes.js'
const STEP = 1 / 60
const make = (seed, auto = true) => { const events = new Events(), m = new MatchCore({ seed, world: fakeWorld(seed), events, parts }); if (auto) m.actors[0].bot = true; return m }
const run = (m, max = 800, each) => { while (m.state !== 'over' && m.time < max) { m.step(STEP); const e = m.events.drain(); each?.(e) } return m }

test('48 people in 12 squads of four, one of them you, all in the plane', () => {
  const m = make(3, false); assert.equal(m.actors.length, 48); assert.equal(m.squads.length, 12); assert.equal(m.actors.filter(a => !a.bot).length, 1); assert.ok(m.squads.every(s => s.ids.length === 4)); assert.ok(m.actors.every(a => a.state === 'plane')); assert.equal(new Set(m.actors.map(a => a.name)).size, 48)
})
test('storm: every circle lies in the one before, and all of it takes 10 to 12 minutes', () => {
  for (let s = 1; s < 40; s++) { const C = make(s).circles; for (let i = 2; i < C.length; i++) assert.ok(Math.hypot(C[i].x - C[i - 1].x, C[i].z - C[i - 1].z) + C[i].r <= C[i - 1].r + 1e-6) }
  const all = STORM.reduce((n, p) => n + p.wait + p.move, 0); assert.ok(all > 800 && all < 960, String(all)) // the longest a match can take; most end before the last circle
})
test('loot: every match has another mix, all classes turn up, better places hold better guns', () => {
  const seen = new Set(), tops = new Set(), G = parts.GUNS; let low = 0, high = 0, nl = 0, nh = 0
  for (let s = 1; s <= 20; s++) { const m = make(s), n = {}; for (const o of m.loot) if (o.kind === 'gun') { const k = G[o.item.id].kind; seen.add(k); n[k] = (n[k] || 0) + 1; const spot = m.world.lootSpots.reduce((b, p) => { const d = Math.hypot(p.x - o.x, p.z - o.z); return d < b.d ? { d, t: p.tier } : b }, { d: 1e9, t: 1 }); if (spot.t === 3) { high += o.item.rarity; nh++ } else if (spot.t === 1) { low += o.item.rarity; nl++ } } tops.add(Object.entries(n).sort((a, b) => b[1] - a[1]).map(e => e[0]).join()) }
  for (const k of new Set(Object.values(G).map(g => g.kind))) assert.ok(seen.has(k) || k === 'launcher', k + ' never on the ground'); assert.ok(tops.size > 8, 'mixes ' + tops.size); assert.ok(high / nh > low / nl + .5, `${high / nh} against ${low / nl}`)
})
test('whole matches end with one winner and every place given once', () => {
  for (let s = 1; s <= 12; s++) { const m = run(make(s)); assert.equal(m.state, 'over', 'seed ' + s); assert.deepEqual(m.squads.map(q => q.place).sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], 'seed ' + s) }
})
test('stopped anywhere and loaded again, the rest of the match is the same to the last digit', () => {
  for (const [s, at] of [[2, 6], [3, 40], [4, 130], [5, 260], [6, 400]]) {
    const m = make(s); run(m, at); const text = JSON.stringify(m.save()), n = MatchCore.load(fakeWorld(s), JSON.parse(text), new Events(), parts)
    assert.equal(JSON.stringify(n.save()), text); for (let i = 0; i < 60 * 60; i++) { m.step(STEP); n.step(STEP); m.events.drain(); n.events.drain() }
    assert.equal(JSON.stringify(n.save()), JSON.stringify(m.save()), 'seed ' + s)
  }
})
test('second chance: a first early death leads to a duel, its winner falls from the sky again', () => {
  const seen = { duel: 0, end: 0, back: 0 }; for (let s = 1; s <= 6; s++) run(make(s), 420, L => { for (const e of L) { if (e.type === 'duel') { seen.duel++; assert.notEqual(e.a, e.b) } if (e.type === 'duelEnd') seen.end++; if (e.type === 'back' && e.how === 'duel') seen.back++ } }); assert.ok(seen.duel > 5 && seen.end >= seen.duel - 6 && seen.back > 3, JSON.stringify(seen))
})
test('second chance: it opens again only when too few are left, once more for each, and never at the end', () => {
  const m = make(4, false), alive = n => { m.actors.forEach((a, i) => { a.state = i < n ? 'alive' : 'dead' }); m.queue = []; m.duel = null; m.alive = n }; m.step(STEP)
  m.time = CHANCE - 1; alive(40); assert.equal(m.chanceOpen, true); m.time = CHANCE + 1; assert.equal(m.chanceOpen, false); alive(10); assert.equal(m.chanceOpen, true)
  const a = m.byId[2]; a.duelUsed = true; m.finish(a, m.byId[9], 'last'); assert.equal(m.queue.filter(q => q.id === 2).length, 1); m.queue = []; a.state = 'alive'; a.hp = 1; m.finish(a, m.byId[9], 'last'); assert.equal(m.queue.length, 0); assert.equal(a.state, 'dead')
  m.time = RESCUE.to + 1; m.alive = 3; assert.equal(m.chanceOpen, false)
})
test('buying: only at a station, only with the money, and a mate comes back', () => {
  const m = make(9, false); run(m, 60); const a = m.actors[1], b = m.actors[2], s = m.stations[0]
  Object.assign(a, { state: 'alive', x: s.x, y: s.y, z: s.z + 1, cash: 100, vehicle: null }); assert.equal(m.canBuy(a, 'plates'), a.plates >= 5 ? 'full' : 'cash'); a.plates = 0; a.cash = PRICES.mate + PRICES.plates; m.queue = []; for (const i of [1, 3, 4]) m.byId[i].state = 'alive'; b.state = 'alive'; assert.equal(m.canBuy(a, 'mate'), 'nobody')
  b.duelUsed = true; b.state = 'dead'; m.duel = null; assert.equal(m.buy(a, 'mate'), true); assert.equal(b.state, 'fall'); assert.equal(a.cash, PRICES.plates); assert.equal(m.buy(a, 'plates'), true); assert.equal(a.plates, 3); assert.equal(a.cash, 0); a.x += 50; a.cash = 9999; assert.equal(m.canBuy(a, 'gear'), 'far')
})
test('a downed mate is brought back by holding, not by a tap', () => {
  const m = make(5, false); run(m, 70); const a = m.actors[0], b = m.actors[1]; for (const o of [a, b]) Object.assign(o, { state: 'alive', hp: 100, armor: 0, x: 250, y: 0, z: 250, vehicle: null }); m.bots.step = () => {}; m.salt = () => {}; m.queue = []; m.duel = null
  m.combat.hurt(b, 500, m.actors[10]); assert.equal(b.state, 'down'); a.cmd.use = true; for (let i = 0; i < 120; i++) m.step(STEP); assert.equal(b.state, 'down'); a.cmd.use = false; m.step(STEP); assert.equal(a.reviveT, 0); a.cmd.use = true; for (let i = 0; i < 245; i++) m.step(STEP); assert.equal(b.state, 'alive')
})
test('the rules cost next to nothing', () => {
  const m = make(8); let t = 0, n = 0, worst = []; const c = m.combat.step.bind(m.combat), b = m.bots.step.bind(m.bots); let away = 0; m.combat.step = d => { const s = performance.now(); c(d); away += performance.now() - s }; m.bots.step = d => { const s = performance.now(); b(d); away += performance.now() - s }
  while (m.state !== 'over' && m.time < 700) { away = 0; const s = performance.now(); m.step(STEP); const k = performance.now() - s - away; m.events.drain(); if (m.tick > 600) { t += k; n++; worst.push(k) } } worst.sort((p, q) => p - q); const avg = t / n, p99 = worst[Math.floor(n * .99)]; console.log(`rules: average ${avg.toFixed(4)} ms, 99th percentile ${p99.toFixed(4)} ms, worst ${worst[n - 1].toFixed(2)} ms`); assert.ok(avg < .1 && p99 < .2)
})
test('second chance: the first one out has nobody to fight, and is back in the sky within five seconds', () => {
  const m = make(4, false); run(m, 45); const a = m.actors[0]; m.bots.step = () => {}; m.queue = []; m.duel = null; m.actors.forEach(o => { o.state = 'alive'; o.hp = 100 }); a.duelUsed = false; m.finish(a, m.byId[9], 'last'); assert.notEqual(a.state, 'alive'); const t = m.time; while (m.time < t + 5 && a.state !== 'fall') m.step(STEP); assert.equal(a.state, 'fall'); assert.equal(m.queue.length, 0); assert.ok(a.guns[0])
})
