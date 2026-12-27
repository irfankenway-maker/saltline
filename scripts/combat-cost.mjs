// How long Combat.step takes for 48 people: a quiet walk, and a wild fight of several squads. node scripts/combat-cost.mjs [real]
import { Combat, GUNS, makeGun } from '../src/combat/index.js'
import { makeActor } from '../src/core/actor.js'
import { Events } from '../src/core/events.js'
import { Rng } from '../src/core/rng.js'
const real = process.argv.includes('real'), { makeWorld } = await import(real ? '../src/world/index.js' : '../src/stub/world.js')
const world = makeWorld({ seed: 1, size: 640 }), R = new Rng(4), ids = Object.keys(GUNS).filter(k => k !== 'none'), poi = (world.pois || []).slice().sort((a, b) => b.r - a.r)[0] || { x: 0, z: 0, r: 30 }
function run(kind, n = 6000) {
  const A = Array.from({ length: 48 }, (_, i) => { const a = makeActor(i, 'P' + i, i >> 2, i > 0), far = kind === 'fight' ? Math.min(45, poi.r) : 200; a.state = 'alive'; a.x = poi.x + R.range(-far, far); a.z = poi.z + R.range(-far, far); a.y = world.floorAt(a.x, world.height(a.x, a.z) + .3, a.z); a.yaw = R.range(-3, 3); a.guns = [makeGun(R.pick(ids), R.int(0, 4)), makeGun(R.pick(ids))]; for (const k in a.ammo) a.ammo[k] = 9999; a.grenades = 99; a.plates = 99; a.armor = 150; return a })
  const ev = new Events(), C = new Combat(world, A, ev, new Rng(9)), t = []; let shots = 0
  if (kind === 'fight') C.vehicles.slice(0, 3).forEach((v, i) => { const a = A[i * 5]; a.x = v.x; a.z = v.z; C.enter(a, v) })
  for (let i = 0; i < n; i++) {
    for (const a of A) {
      const c = a.cmd; c.yaw = a.yaw; c.pitch = a.pitch * .95
      if (R.next() < .02) { c.mz = R.range(-.4, 1); c.mx = R.range(-1, 1); c.sprint = R.next() < .5; c.crouch = R.next() < .2; a.turn = R.range(-.03, .03) }
      c.yaw += a.turn || 0; c.jump = R.next() < .01
      if (kind === 'fight') { c.aim = R.next() < .7; c.fire = (i + a.id * 13) % 120 < 45; c.grenade = R.next() < .002; c.plate = a.armor < 50; if (a.state !== 'alive') { a.state = 'alive'; a.hp = 100 } a.hp = Math.max(a.hp, 60) }
    }
    const s = performance.now(); C.step(1 / 60); const e = performance.now() - s; if (i > 600) t.push(e); for (const x of ev.drain()) if (x.type === 'shot') shots++
  }
  t.sort((a, b) => a - b); const avg = t.reduce((a, b) => a + b) / t.length; console.log(`${real ? 'island' : 'stub'} ${kind.padEnd(6)} average ${avg.toFixed(3)} ms, 99th ${t[Math.floor(t.length * .99)].toFixed(3)} ms, 99.9th ${t[Math.floor(t.length * .999)].toFixed(3)} ms, worst ${t.at(-1).toFixed(2)} ms, ${(shots / (n / 60)).toFixed(0)} shots a second`)
}
run('walk'); run('walk'); run('fight'); run('fight')
