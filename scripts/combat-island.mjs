// Walks people over the real island along the bots' own paths and tells where they get stuck, fall through or end inside a wall. node scripts/combat-island.mjs [seed] [trips]
import { makeWorld } from '../src/world/index.js'
import { Combat, makeGun } from '../src/combat/index.js'
import { makeActor } from '../src/core/actor.js'
import { Events } from '../src/core/events.js'
import { Rng } from '../src/core/rng.js'
const seed = +(process.argv[2] || 1), trips = +(process.argv[3] || 400), w = makeWorld({ seed, size: 640 }), DT = 1 / 60, r = new Rng(77 + seed), ev = new Events()
const N = 40, A = Array.from({ length: N }, (_, i) => { const a = makeActor(i, 'P' + i, i, true); a.state = 'alive'; a.guns[0] = makeGun('kestrel'); return a }), C = new Combat(w, A, ev, r), turn = a => Math.atan2(Math.sin(a), Math.cos(a))
const spots = [...w.lootSpots, ...w.buySpots, ...(w.duelArena ? [] : [])], bad = [], times = []; let made = 0, done = 0, stairs = 0, jumps = 0, inside = 0, fell = 0, ticks = 0
C.vehicles.length = 0; for (const d of w.doors) if (!d.open) w.toggleDoor(d.id)
const near = [], within = a => { near.length = 0; w.near(a.x, a.z, 1, a.y + .55, a.y + 1.2, near); for (const s of near) { const c = Math.cos(s.ry), q = Math.sin(s.ry), dx = a.x - s.x, dz = a.z - s.z, X = dx * c - dz * q, Z = dx * q + dz * c, X2 = dx * c + dz * q, Z2 = -dx * q + dz * c; if ((Math.abs(X) < s.hx - .02 && Math.abs(Z) < s.hz - .02) !== (Math.abs(X2) < s.hx - .02 && Math.abs(Z2) < s.hz - .02)) continue; if (Math.abs(X) < s.hx - .02 && Math.abs(Z) < s.hz - .02) return s } return null }
const go = a => { a.way = null; if (made >= trips) return; for (let t = 0; t < 20; t++) { const p = spots[r.int(0, spots.length - 1)], q = spots.filter(s => Math.hypot(s.x - p.x, s.z - p.z) < 70 && s !== p); if (!q.length) continue; const e = q[r.int(0, q.length - 1)], way = w.path(p, e); if (!way || way.length < 2) continue; Object.assign(a, { x: way[0].x, y: way[0].y, z: way[0].z, vx: 0, vy: 0, vz: 0, ground: true, hp: 100, state: 'alive' }); a.way = way; a.k = 1; a.t = 0; a.best = 1e9; a.still = 0; a.len = way.reduce((s, q, i) => i ? s + Math.hypot(q.x - way[i - 1].x, q.z - way[i - 1].z) : 0, 0); a.sprint = made % 2; made++; return } }
r.int ||= (a, b) => a + Math.floor(r.next() * (b - a + 1)); A.forEach(go)
while (A.some(a => a.way)) {
  ticks++; for (const a of A) { const c = a.cmd; c.mz = c.mx = 0; c.jump = c.sprint = false; if (!a.way) continue; const q = a.way[a.k], dx = q.x - a.x, dz = q.z - a.z, d = Math.hypot(dx, dz); a.t += DT
    if (d < .22 && Math.abs(q.y - a.y) < 1.2) { a.best = 1e9; a.still = 0; if (Math.abs(q.y - a.y) > .6) bad.push(['height', a, q]); if (++a.k >= a.way.length) { done++; times.push(a.len / a.t); go(a) } continue }
    if (d < a.best - .05) { a.best = d; a.still = 0 } else if ((a.still += DT) > 1.5) { bad.push([`stuck ${d.toFixed(2)} m from point ${a.k}/${a.way.length}`, a, q, { x: a.x, y: a.y, z: a.z }]); go(a); continue }
    c.yaw = a.yaw + turn(Math.atan2(dx, dz) - a.yaw); c.pitch = 0; const k = Math.min(1, d / .35); c.mz = Math.max(.35, k); c.sprint = !!a.sprint && d > 1.5 }
  C.step(DT); for (const e of ev.drain()) { if (e.type === 'land' && e.v > 6) fell++ } if (ticks % 10 === 0) for (const a of A) if (a.way) { const s = within(a); if (s && !s.stair && !s.step) inside++ }
}
console.log(`island ${seed}: ${done} of ${made} walks arrived, ${bad.length} troubles, ${inside} moments inside something solid, ${fell} hard landings, average speed ${(times.reduce((a, b) => a + b, 0) / times.length).toFixed(2)} m/s`)
for (const [k, a, q, p] of bad.slice(0, +(process.argv[4] || 12))) console.log(k, 'at', p ? [p.x, p.y, p.z].map(v => +v.toFixed(2)).join(' ') : '', 'to', [q.x, q.y, q.z].map(v => +v.toFixed(2)).join(' '))
