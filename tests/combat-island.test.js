// Moving about on the real island: the bots' own paths with stairs and doors, and windows.
import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { makeWorld } from '../src/world/index.js'
import { Combat, makeGun } from '../src/combat/index.js'
import { makeActor } from '../src/core/actor.js'
import { Events } from '../src/core/events.js'
import { Rng } from '../src/core/rng.js'
test('people get where they walk to, up stairs and through doors, and never stand in a wall', () => {
  const t = execFileSync('node', [new URL('../scripts/combat-island.mjs', import.meta.url).pathname, '1', '500', '0']).toString(), [, ok, all] = t.match(/(\d+) of (\d+) walks/), inside = +t.match(/(\d+) moments inside/)[1]
  assert.ok(ok / all > .98, t); assert.equal(inside, 0)
})
test('windows can be climbed and nobody gets out of the arena', () => {
  const w = makeWorld({ seed: 1, size: 640 }), ev = new Events(), a = makeActor(0, 'a', 0, true); a.state = 'alive'; a.guns[0] = makeGun('kestrel'); const C = new Combat(w, [a], ev, new Rng(1)); C.vehicles.length = 0
  const put = (x, y, z) => { Object.assign(a, { x, y, z, vx: 0, vy: 0, vz: 0, ground: true, state: 'alive', hp: 100, stance: 'stand' }); a.sim.man = null }, go = (yaw, n, f) => { for (let i = 0; i < n; i++) { a.cmd.yaw = yaw; a.cmd.pitch = 0; a.cmd.mz = 1; a.cmd.jump = false; f(i); C.step(1 / 60); ev.drain() } }
  let ok = 0, n = 0; for (const s of w.solids.filter(s => s.wall && Math.abs(2 * s.hy - .92) < .08 && s.hx > .3 && s.hx < 1.2).slice(0, 120)) { const nx = Math.sin(s.ry), nz = Math.cos(s.ry), f = s.y - s.hy, x = s.x + nx * 1.4, z = s.z + nz * 1.4, y = w.floorAt(x, f + .3, z), o = []; if (Math.abs(y - f) > .4 || w.near(x, z, .3, y + .55, y + 1.7, o) && o.length) continue; n++; put(x, y, z); go(Math.atan2(-nx, -nz), 100, i => { a.cmd.jump = i === 22 }); if ((a.x - s.x) * nx + (a.z - s.z) * nz < -.2) ok++ }
  assert.ok(n > 40 && ok / n > .75, `${ok} of ${n}`)
  const d = w.duelArena; for (let k = 0; k < 16; k++) { const s = d.spawns[k % 2]; put(s.x, s.y, s.z); go(k / 16 * 6.283, 400, i => { a.cmd.sprint = true; a.cmd.jump = i % 45 === 30 }); assert.ok(Math.hypot(a.x - d.x, a.z - d.z) < 30 && a.y > d.y - 1, 'stays in the arena') }
})
test('an opened door is open at once, a closed one closed, however it was moved', () => {
  const w = makeWorld({ seed: 1, size: 640 }), ev = new Events(), a = makeActor(0, 'a', 0, true); a.state = 'alive'; a.guns[0] = makeGun('kestrel'); const C = new Combat(w, [a], ev, new Rng(1)); C.vehicles.length = 0; let tried = 0, slow = 0
  for (const d of w.doors.slice(0, 60)) for (const side of [1, -1]) {
    const nx = Math.sin(d.ry || 0) * side, nz = Math.cos(d.ry || 0) * side, x = d.x + nx, z = d.z + nz, y = w.floorAt(x, d.y + .4, z); if (Math.abs(y - d.y) > .3 || w.near(x, z, .4, y + .5, y + 1.7, []).length) continue
    if (d.open) w.toggleDoor(d.id); const walk = n => { let t = 0; while (t < n && (a.x - x) * nx + (a.z - z) * nz > -1.5) { a.cmd.yaw = Math.atan2(-nx, -nz); a.cmd.pitch = 0; a.cmd.mz = 1; C.step(1 / 60); ev.drain(); t++ } return t }
    Object.assign(a, { x, y, z, vx: 0, vy: 0, vz: 0, ground: true, state: 'alive', hp: 100 }); a.sim.man = null; if (walk(40) < 40) continue   // closed: nobody gets through
    Object.assign(a, { x, y, z, vx: 0, vy: 0, vz: 0 }); a.sim.man = null; a.cmd.mz = 0; for (let i = 0; i < 9; i++) { C.step(1 / 60); ev.drain() } w.toggleDoor(d.id); const t = walk(90); w.toggleDoor(d.id); tried++; if (t > 34) slow++
  }
  assert.ok(tried > 25 && slow / tried < .08, `${slow} slow of ${tried}`)
})
