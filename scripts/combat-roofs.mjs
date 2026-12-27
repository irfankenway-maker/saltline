// Every pitched roof of the real island: people standing, pushing uphill or down on it, and parachutes from all sides. Nobody may stay up there, jump off, be hurt or have their view jerked. node scripts/combat-roofs.mjs [seed]
import { makeWorld } from '../src/world/index.js'
import { Combat, makeGun } from '../src/combat/index.js'
import { makeActor } from '../src/core/actor.js'
import { Events } from '../src/core/events.js'
import { Rng } from '../src/core/rng.js'
const DT = 1 / 60, part = (l, p) => l.length ? [...l].sort((a, b) => a - b)[Math.min(l.length - 1, l.length * p | 0)] : 0
// thin: only every so many, for the test
export function survey(seed = 1, log = () => {}, thin = 1) {
  const w = makeWorld({ seed, size: 640 }), r = new Rng(5 + seed), o = {}, roofs = w.solids.filter(s => s.slope === 1 && !s.walk), out = {}
  const setup = (states) => { const ev = new Events(), A = states.map((q, i) => { const a = makeActor(i, 'P' + i, i, true); a.guns[0] = makeGun('kestrel'); Object.assign(a, { hp: 100, armor: 0, ...q }); return a }), C = new Combat(w, A, ev, new Rng(9)); C.vehicles.length = 0; return { ev, A, C } }
  const at = (s, u, v) => { const c = Math.cos(s.ry), q = Math.sin(s.ry), X = u * s.hx, Z = v * s.hz, x = s.x + X * c + Z * q, z = s.z - X * q + Z * c; return { x, z, y: w.floorAt(x, s.y + s.hy + .1, z) } }
  const slick = a => a.ground && a.y - w.height(a.x, a.z) > 1.5 ? w.slick(a.x, a.y, a.z, o) : 0
  const go = (name, list, steer, limit) => {
    const { ev, A, C } = setup(list), T = { name, people: A.length, left: [], onTop: 0, hurt: 0, jumps: 0, fast: [], kick: [], stuck: [], wedged: 0, landedUp: 0 }, S = A.map(() => ({ t: 0, done: false, e: null, v: null, top: 0, chute: false, fast: 0 }))
    for (let n = 0; n < limit * 60; n++) {
      A.forEach((a, i) => { if (!S[i].done) steer(a, n, i) }); C.step(DT)
      for (const e of ev.drain()) { if (e.type === 'jump' && !S[e.id].done && A[e.id].sim.roof < 4) T.jumps++; if (e.type === 'land' && e.chute) S[e.id].chute = true }
      A.forEach((a, i) => { const q = S[i]; if (q.done) return; const k = slick(a), up = k > 0 || !a.ground && a.y > -1.2; if (up) q.t = (n + 1) * DT; if (k > 0) q.fast = Math.max(q.fast, Math.hypot(a.vx, a.vz) * Math.hypot(1, k)); if (q.chute && k > 0 && !q.seen) { q.seen = true; T.landedUp++; T.odd = (T.odd || []).concat(`landed ${i} at ${a.x.toFixed(1)} ${a.y.toFixed(1)} ${a.z.toFixed(1)} roof ${a.sim.roof.toFixed(2)}`) } if (a.sim.roof >= 4 && !q.w) { q.w = true; T.wedged++ }
        const e = a.y + a.eye, v = q.e === null ? null : e - q.e, same = q.g === a.ground || q.g && !a.ground; q.g = a.ground; if (v !== null && q.v !== null && same && !a.sim.man && !q.man && (k > 0 || a.sim.slid || a.state === 'chute' && q.st === 'chute')) { const j = Math.abs(v - q.v) * 60; if (j > q.top) { q.top = j; q.at = `${i}: ${j.toFixed(1)} at ${n} ${a.x.toFixed(1)} ${a.y.toFixed(1)} ${a.z.toFixed(1)} v ${a.vx.toFixed(1)} ${a.vy.toFixed(1)} ${a.vz.toFixed(1)} roof ${a.sim.roof.toFixed(2)} floor ${w.floorAt(a.x, a.y, a.z).toFixed(1)} steep ${w.slick(a.x, w.floorAt(a.x, a.y, a.z), a.z, o).toFixed(2)}` } } q.st = a.state; q.man = !!a.sim.man; q.e = e; q.v = v
        if (!up && n > 5) { q.done = true; T.left.push(q.t); T.fast.push(q.fast); T.kick.push(q.top); if (a.hp < 100 || a.state !== (list[i].state === 'chute' ? 'alive' : list[i].state)) T.hurt++ } })
      if (S.every(q => q.done)) break
    }
    A.forEach((a, i) => { if (!S[i].done) T.stuck.push([a.x, a.y, a.z].map(x => +x.toFixed(1)).join(' ') + ' ' + a.state) }); T.onTop = T.stuck.length
    log(`${name}: ${T.people} people, still up ${T.onTop}, hurt ${T.hurt}, jumps ${T.jumps}, landed on a roof ${T.landedUp}, wedged ${T.wedged} | on the ground after ${part(T.left, .5).toFixed(1)} s, last ${part(T.left, 1).toFixed(1)} | speed along the roof ${part(T.fast, .5).toFixed(1)}, most ${part(T.fast, 1).toFixed(1)} m/s | sharpest change of the view in one step, landings left out, ${part(T.kick, .5).toFixed(1)}, 95% ${part(T.kick, .95).toFixed(1)}, 99% ${part(T.kick, .99).toFixed(1)}, most ${part(T.kick, 1).toFixed(1)} m/s`); if (process.env.KICK) log('   ' + S.filter(q => q.at).sort((a, b) => b.top - a.top).slice(0, 7).map(q => q.at).join('\n   ')); if (T.stuck.length) log('   ' + T.stuck.slice(0, 9).join(' | ')); if (T.odd) log('   ' + T.odd.slice(0, 5).join(' | ')); return out[name] = T
  }
  const spots = roofs.flatMap(s => [-.9, -.5, -.1, .05, .4, .85].flatMap(u => [-.9, -.2, .7].map(v => at(s, u, v)))).filter(p => p.y - w.height(p.x, p.z) > 1.5 && w.slick(p.x, p.y, p.z, o) > 0).filter((_, i) => i % thin === 0), stand = (p, state) => ({ ...p, state, ground: true, yaw: r.range(-3, 3), stance: state === 'down' ? 'prone' : 'stand' })
  const still = a => { a.cmd.yaw = a.yaw }, fight = (a, n) => { if (slick(a)) a.yaw = Math.atan2(-o.x, -o.z); a.cmd.yaw = a.yaw; a.cmd.mz = 1; a.cmd.sprint = true; a.cmd.jump = n % 8 < 3; a.cmd.crouch = false }
  go('standing', spots.map(p => stand(p, 'alive')), still, 15); go('pushing uphill and jumping', spots.map(p => stand(p, 'alive')), fight, 15); go('down', spots.map(p => ({ ...stand(p, 'down'), bleed: 100 })), a => { a.cmd.yaw = a.yaw; a.cmd.mz = 1 }, 20)
  // 45 m away, high enough to reach the roof; a third steers at its middle, a third presses on straight ahead, a third lets go over it
  const air = roofs.flatMap(s => Array.from({ length: 12 }, (_, i) => { const p = at(s, r.range(-.7, .7), r.range(-.8, .8)), b = i / 12 * Math.PI * 2 + r.range(-.2, .2), far = 45, x = p.x - Math.sin(b) * far, z = p.z - Math.cos(b) * far; return { x, z, y: p.y + far * r.range(.42, .52), yaw: b, state: 'chute', vx: Math.sin(b) * 17, vz: Math.cos(b) * 17, vy: -8, aim: p, way: i % 3 } })).filter(q => Math.abs(q.x) < 318 && Math.abs(q.z) < 318 && q.y > w.height(q.x, q.z) + 8).filter((_, i) => i % thin === 0)
  go('parachute', air, (a, n, i) => { const q = air[i]; if (q.way === 0) a.yaw = Math.atan2(q.aim.x - a.x, q.aim.z - a.z); a.cmd.yaw = a.yaw; a.cmd.mz = q.way === 2 && Math.hypot(q.aim.x - a.x, q.aim.z - a.z) < 9 ? 0 : 1 }, 40)
  return { w, out, roofs, spots, air, setup }
}
if (process.argv[1]?.endsWith('combat-roofs.mjs')) survey(+(process.argv[2] || 1), console.log)
