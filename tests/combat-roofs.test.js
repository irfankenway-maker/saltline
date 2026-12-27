// Pitched roofs, parachutes over them and helping from below, all on the real island.
import test from 'node:test'
import assert from 'node:assert/strict'
import { Combat, makeGun, MOVE } from '../src/combat/index.js'
import { makeActor } from '../src/core/actor.js'
import { Events } from '../src/core/events.js'
import { Rng } from '../src/core/rng.js'
import { survey } from '../scripts/combat-roofs.mjs'
const { w, out, spots, air } = survey(1, () => {}, 7), DT = 1 / 60
const game = list => { const ev = new Events(), A = list.map((q, i) => { const a = makeActor(i, 'P' + i, q.squad ?? i, true); a.guns[0] = makeGun('kestrel'); Object.assign(a, { hp: 100, armor: 0 }, q); return a }), C = new Combat(w, A, ev, new Rng(9)); C.vehicles.length = 0; return { ev, A, C } }
test('nobody can stay on a pitched roof: standing, pushing uphill with jumps, or down', () => {
  for (const k of ['standing', 'pushing uphill and jumping', 'down']) { const T = out[k]; assert.ok(T.people > 100, k); const high = T.stuck.filter(q => { const [x, y, z] = q.split(' ').map(Number); return w.slick(x, w.floorAt(x, y, z), z, {}) > 0 }); assert.deepEqual(high, [], k); assert.equal(T.hurt, 0, k); assert.equal(T.jumps, 0, k); assert.equal(T.wedged, 0, k); assert.ok(Math.max(...T.fast) < 6, k); assert.ok([...T.kick].sort((a, b) => a - b)[T.kick.length * .95 | 0] < 5.5, k + ': the view glides') }
})
test('a parachute glides over a pitched roof and past its edge, nobody is hurt', () => { const T = out.parachute; assert.ok(T.people > 80); assert.equal(T.onTop, 0); assert.equal(T.hurt, 0); assert.ok(T.landedUp <= 1); assert.ok([...T.kick].sort((a, b) => a - b)[T.kick.length * .95 | 0] < 3) })
test('saved in the middle of a slide or a glide, it goes on exactly the same', () => {
  const list = [...spots.slice(0, 40).map((p, i) => ({ ...p, state: i % 3 ? 'alive' : 'down', bleed: 100, ground: true, yaw: i })), ...air.slice(0, 40).map(q => ({ x: q.x, y: q.y, z: q.z, yaw: q.yaw, vx: q.vx, vy: q.vy, vz: q.vz, state: 'chute' }))], go = (g, n) => { for (let i = 0; i < n; i++) { for (const q of g.A) { q.cmd.yaw = q.yaw; q.cmd.mz = 1 } g.C.step(DT); g.ev.drain() } }
  for (const at of [35, 155]) {
    const a = game(list); go(a, at); const kept = JSON.parse(JSON.stringify({ A: a.A, C: a.C.save() })), b = game(list); b.A.forEach((q, i) => Object.assign(q, kept.A[i])); b.C.load(kept.C); b.C.vehicles.length = 0; b.ev.drain()
    assert.ok(a.A.some(q => q.sim.roof > 0), 'somebody is on a roof just now'); const c = game(list); c.A.forEach((q, i) => Object.assign(q, structuredClone(kept.A[i]))); c.C.load(kept.C); c.C.vehicles.length = 0; go(b, 200); go(c, 200); go(a, 200)
    b.A.forEach((q, i) => { assert.ok(Math.hypot(q.x - a.A[i].x, q.y - a.A[i].y, q.z - a.A[i].z) < .02, `${i} after ${at}`); assert.equal(q.state, a.A[i].state); assert.deepEqual([q.x, q.y, q.z], [c.A[i].x, c.A[i].y, c.A[i].z]) })
  }
})
test('somebody down on a container can be helped from the ground beside it, not through a floor', () => {
  const o = {}, boxes = w.solids.filter(s => !s.slope && s.mat === 'metal' && s.hx * 2 > 2 && s.hz * 2 > 2 && Math.min(s.hx, s.hz) < 1.4 && Math.max(s.hx, s.hz) > 2.4 && s.hy * 2 > 2.2 && s.hy * 2 < 2.8 && Math.abs(s.y - s.hy - w.height(s.x, s.z)) < .2); assert.ok(boxes.length >= 5, `${boxes.length} containers`)
  let helped = 0, tried = 0; for (const s of boxes) { const c = Math.cos(s.ry), q = Math.sin(s.ry), long = s.hx > s.hz, put = (u, v) => ({ x: s.x + u * c + v * q, z: s.z - u * q + v * c }), short = Math.min(s.hx, s.hz), top = s.y + s.hy, up = put(0, 0); if (Math.abs(w.floorAt(up.x, top, up.z) - top) > .05 || w.near(up.x, up.z, .3, top + .2, top + 1).length) continue // another one stands on it
    for (const side of [-1, 1]) { const d = side * (short + MOVE.r + .05), p = long ? put(0, d) : put(d, 0), y = w.floorAt(p.x, w.height(p.x, p.z) + .1, p.z); if (y > s.y - s.hy + .3 || w.near(p.x, p.z, MOVE.r - .02, y + .6, y + 1.7).length) continue; tried++; const g = game([{ ...p, y, state: 'alive', ground: true, squad: 0 }, { ...up, y: top, state: 'down', ground: true, squad: 0 }]); if (g.C.canHelp(g.A[0], g.A[1])) helped++ } }
  assert.ok(tried >= 5, `${tried} places`); assert.equal(helped, tried)
  // one storey above, the ceiling between
  let floors = 0; for (const h of w.houses) { const y0 = w.floorAt(h.x, h.y + .3, h.z); for (let y = y0 + 2.2; y < y0 + 2.8; y += .1) { const f = w.floorAt(h.x, y, h.z); const roof = w.ray(h.x, y0 + .5, h.z, 0, 1, 0, 3); if (f - y0 > 1.8 && f - y0 < 2.8 && roof && roof.t + .5 < f - y0 + .02) { floors++; const g = game([{ x: h.x, y: y0, z: h.z, state: 'alive', squad: 0 }, { x: h.x, y: f, z: h.z, state: 'down', squad: 0 }]); assert.equal(g.C.canHelp(g.A[0], g.A[1]), false); break } } }
  const g = game([{ x: 0, y: 40, z: 0, state: 'alive' }, { x: 1, y: 41.5, z: 0, state: 'down' }]); assert.ok(g.C.canHelp(g.A[0], g.A[1])); g.A[1].y = 42.7; assert.ok(g.C.canHelp(g.A[0], g.A[1])); g.A[1].y = 42.9; assert.ok(!g.C.canHelp(g.A[0], g.A[1])); g.A[1].y = 41; g.A[1].x = 2.2; assert.ok(!g.C.canHelp(g.A[0], g.A[1])); assert.ok(floors > 3, `${floors} ceilings`); console.log(`# ${helped} of ${tried} places beside ${boxes.length} containers, ${floors} ceilings`)
})
