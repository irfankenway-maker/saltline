// Two things to drive: a truck and a light off-roader. Arcade physics that forgive, with weight you can see in the springs.
import { push, room, blankSim } from './move.js'
import { EYE, solidState } from './body.js'
// seats: right, up, forward of the middle of the car on the ground; the first one drives. low: the steel body that stops bullets.
export const CARS = {
  truck: { name: 'Truck', hp: 1100, half: [1.08, 2.75], base: 1.72, track: .86, wheel: .46, top: 21, pull: 8.6, brake: 17, turn: .52, grip: 7.6, low: [.35, 1.35], roof: 2.35, seats: [[-.44, .78, .12], [.44, .78, .12], [-.5, .86, -1.35], [.5, .86, -1.35]], stiff: 34 },
  rover: { name: 'Off-roader', hp: 750, half: [.95, 1.95], base: 1.22, track: .8, wheel: .41, top: 26.5, pull: 10, brake: 20, turn: .58, grip: 8.6, low: [.3, 1.05], roof: 1.8, seats: [[-.4, .55, -.2], [.4, .55, -.2], [-.42, .72, -.98], [.42, .72, -.98]], stiff: 42 },
}
const clamp = (x, a, b) => x < a ? a : x > b ? b : x
export const makeCar = (id, p) => ({ id, kind: p.kind === 'truck' ? 'truck' : 'rover', x: p.x, y: p.y || 0, z: p.z, yaw: p.ry || 0, u: 0, w: 0, vy: 0, turn: 0, pitch: 0, roll: 0, vp: 0, vr: 0, air: false, spin: 0, gas: 0, brake: false, slip: 0, hp: CARS[p.kind === 'truck' ? 'truck' : 'rover'].hp, max: CARS[p.kind === 'truck' ? 'truck' : 'rover'].hp, dead: false, fire: 0, seats: [-1, -1, -1, -1], rest: [0, 0, 0, 0], sleep: 0, last: -1 })

export const seatAt = (v, i, out) => { const [r, u, f] = CARS[v.kind].seats[i], s = Math.sin(v.yaw), c = Math.cos(v.yaw); out.x = v.x - c * r + s * f; out.z = v.z + s * r + c * f; out.y = v.y + u; return out }
export function vehicleNear(C, a) {
  if (a.vehicle !== null) return C.vehicles[a.vehicle] || null
  let best = null, bd = 1e9
  for (const v of C.vehicles) { if (v.dead || Math.abs(v.u) > 4 || Math.abs(v.y - a.y) > 2 || v.seats.every((q, i) => q >= 0)) continue; const K = CARS[v.kind], dx = a.x - v.x, dz = a.z - v.z, s = Math.sin(v.yaw), c = Math.cos(v.yaw), f = Math.abs(dx * s + dz * c) - K.half[1], r = Math.abs(dx * c - dz * s) - K.half[0], d = Math.hypot(Math.max(0, f), Math.max(0, r)); if (d < 1.7 && d < bd) { const foe = v.seats.some(q => q >= 0 && C.byId(q)?.squad !== a.squad); if (!foe) { bd = d; best = v } } }
  return best
}
export function enter(C, a, v, seat) {
  if (!v || v.dead || a.vehicle !== null || a.state !== 'alive' && a.state !== 'duel') return false
  const i = seat !== undefined && v.seats[seat] < 0 ? seat : v.seats.findIndex(q => q < 0); if (i < 0) return false
  v.seats[i] = a.id; a.vehicle = v.id; a.seat = i; v.sleep = 0; a.vx = a.vy = a.vz = 0; a.sim.slide = 0; a.sim.man = null; a.act = i ? 'ride' : 'drive'; a.stance = 'stand'; C.events.emit('enter', { id: a.id, v: v.id, seat: i }); if (!a.bot) { const s = a.sim; s.face = FACE; s.faceY = turnTo(a.yaw, v.yaw); s.faceP = -.03 - a.pitch } sit(C, a, v); return true
}
// You climbed in looking at the door: over a quarter of a second your view turns to the front. It is added to what you turn yourself, and after it the view is all yours.
const FACE = .25, soft = t => t * t * (3 - 2 * t), turnTo = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a))
export function face(a, dt) {
  const s = a.sim; if (a.vehicle === null) { s.face = 0; return } const t = 1 - s.face / FACE, q = soft(Math.min(1, t + dt / FACE)) - soft(t), y = s.faceY * q, p = s.faceP * q; s.face = Math.max(0, s.face - dt); if (s.face < 1e-6) s.face = 0
  a.yaw += y; a.pitch += p; if (Number.isFinite(a.cmd.yaw)) a.cmd.yaw += y; if (Number.isFinite(a.cmd.pitch)) a.cmd.pitch += p
}
export function leave(C, a, thrown) {
  const v = C.vehicles[a.vehicle]; if (!v) { a.vehicle = null; a.seat = -1; return false }
  const K = CARS[v.kind], s = Math.sin(v.yaw), c = Math.cos(v.yaw), side = K.seats[a.seat][0] < 0 ? -1 : 1, W = C.world; let at = null
  for (const [r, f] of [[side * (K.half[0] + .5), .2], [-side * (K.half[0] + .5), .2], [side * (K.half[0] + .5), -1.4], [0, -K.half[1] - .6], [0, K.half[1] + .6]]) { const x = v.x - c * r + s * f, z = v.z + s * r + c * f, y = W.floorAt(x, v.y + .6, z); if (Math.abs(y - v.y) < 2.4 && room(W.near(x, z, 1.5), x, y, z, 1.7, .3)) { at = [x, y, z]; break } }
  if (!at) { if (!thrown) return false; at = [v.x, v.y + K.roof, v.z] }
  v.seats[a.seat] = -1; a.vehicle = null; a.seat = -1; a.act = ''; [a.x, a.y, a.z] = at; a.vx = s * v.u * .6; a.vz = c * v.u * .6; a.vy = 0; a.ground = false; a.sim.lift = 0; a.sim.coyote = 0; C.events.emit('leave', { id: a.id, v: v.id }); return true
}
export function sit(C, a, v) { seatAt(v, a.seat, a); a.vx = Math.sin(v.yaw) * v.u; a.vz = Math.cos(v.yaw) * v.u; a.vy = v.vy; a.sim.eye += (EYE.seat - a.sim.eye) * .2; a.eye = a.sim.eye; a.ground = false; a.act = a.seat ? 'ride' : 'drive' }

export function drive(C, v, dt) {
  const K = CARS[v.kind], W = C.world, who = v.seats[0] >= 0 ? C.byId(v.seats[0]) : null, c = who && !v.dead ? who.cmd : null
  if (v.fire > 0) { v.fire -= dt; if (v.fire <= 0 && !v.dead) blow(C, v) }
  if (!c && Math.abs(v.u) < .05 && Math.abs(v.w) < .05 && !v.air && v.sleep > 60) { v.u = v.w = 0; return }
  v.sleep = c ? 0 : v.sleep + 1
  const gas = c ? clamp(+c.mz || 0, -1, 1) : 0, steer = c ? clamp(+c.mx || 0, -1, 1) : 0, hand = !!(c && c.jump), was = v.yaw, wet = v.y < (W.water ?? -1e9) - .75
  // Steering: full at walking pace, gentle at speed, quick to straighten
  const fast = Math.abs(v.u) / K.top, want = steer * K.turn * (1 - .72 * Math.min(1, fast * 1.15)); v.turn += (want - v.turn) * (Math.abs(want) > Math.abs(v.turn) ? .11 : .2)
  v.gas = gas; v.brake = gas * v.u < -.5 || hand
  if (!v.air) {
    let pull = 0
    if (gas > 0) pull = v.u < -.3 ? K.brake : K.pull * gas * (1 - Math.min(1, v.u / K.top) ** 2); else if (gas < 0) pull = v.u > .3 ? K.brake * gas : K.pull * .7 * gas * (1 - Math.min(1, -v.u / (K.top * .35)))
    if (wet) pull = 0
    v.u += pull * dt; const drag = (c ? .12 : .9) * Math.abs(v.u) + (gas ? .2 : 1.6) + (hand ? 9 : 0) + (wet ? 6 + Math.abs(v.u) * 2 : 0); v.u -= Math.sign(v.u) * Math.min(Math.abs(v.u), drag * dt)
    // Slopes pull
    v.u -= Math.sin(v.pitch) * 7 * dt
    let r = -v.u * Math.tan(v.turn) / (K.base * 2); const lim = K.grip * (hand ? 1.35 : 1) / Math.max(1, Math.abs(v.u)); r = clamp(r, -lim, lim); v.yaw += r * dt
    // The tail steps out when you turn hard or pull the brake
    const slide = v.u * r * (hand ? .085 : .02); v.w += (slide * 6 - v.w) * (hand ? .05 : .14); v.slip = Math.abs(v.w)
  }
  const s = Math.sin(v.yaw), co = Math.cos(v.yaw); let x = v.x + (s * v.u - co * v.w) * dt, z = v.z + (co * v.u + s * v.w) * dt
  // Walls: three circles along the car
  if (Math.abs(v.u) > .02 || Math.abs(v.w) > .02) {
    const list = C.aroundCar(v), R = K.half[0] * .96, L = K.half[1] - R
    for (const o of [L, 0, -L]) {
      const p = push(list, x + s * o, z + co * o, R, v.y + .5, v.y + 1.7); if (!p.hit) continue
      x = p.x - s * o; z = p.z - co * o; const into = (s * v.u - co * v.w) * p.nx + (co * v.u + s * v.w) * p.nz
      if (into < 0) {
        const f = p.nx * s + p.nz * co, r = -p.nx * co + p.nz * s; v.u -= into * f * 1.12; v.w -= into * r * .9; if (o) v.yaw += clamp(r * o * -into * .012, -.05, .05)
        if (into < -3.5) { C.events.emit('crash', { v: v.id, speed: -into, x: x + s * o - p.nx * R, y: v.y + .8, z: z + co * o - p.nz * R }); dent(C, v, (-into - 3) ** 2 * 1.5, null); if (into < -11) for (const id of v.seats) if (id >= 0) C.hurt(C.byId(id), (-into - 10) * 5, null, { storm: true, kind: 'crash' }) }
      }
    }
    for (const q of C.vehicles) { if (q === v) continue; const dx = x - q.x, dz = z - q.z, d = Math.hypot(dx, dz), min = K.half[0] + CARS[q.kind].half[0] + .7; if (d < min && d > .01 && Math.abs(q.y - v.y) < 2) { const nx = dx / d, nz = dz / d, into = (s * v.u) * nx + (co * v.u) * nz; x = q.x + nx * min; z = q.z + nz * min; if (into < 0) { v.u -= into * (nx * s + nz * co) * 1.1; if (!q.dead) { q.u += into * (nx * Math.sin(q.yaw) + nz * Math.cos(q.yaw)) * .6; q.sleep = 0 } if (into < -4) { C.events.emit('crash', { v: v.id, speed: -into, x: q.x + nx * 1.2, y: v.y + .8, z: q.z + nz * 1.2 }); dent(C, v, (-into - 3) ** 2 * 2.5, null); dent(C, q, (-into - 3) ** 2 * 2.5, who) } } } }
    if (Math.abs(v.u) > 3) for (const a of C.actors) {
      if (a.vehicle !== null || !solidState(a.state) || Math.abs(a.y - v.y) > 1.8) continue
      const dx = a.x - x, dz = a.z - z, f = dx * s + dz * co, r = -dx * co + dz * s; if (Math.abs(f) > K.half[1] + .3 || Math.abs(r) > K.half[0] + .25) continue
      a.sim.px += -co * Math.sign(r || 1) * .12 + s * Math.sign(v.u) * .05; a.sim.pz += s * Math.sign(r || 1) * .12 + co * Math.sign(v.u) * .05
      if (who && a.squad === who.squad || a.sim.car > C.n) continue
      a.sim.car = C.n + 40; a.vx = s * v.u * .8; a.vz = co * v.u * .8; a.vy = 2.5; a.ground = false
      C.hurt(a, Math.max(10, (Math.abs(v.u) - 2) * 13), who, { gun: 'car', part: 'legs', x: a.x, y: a.y + .8, z: a.z, dx: s * Math.sign(v.u), dy: 0, dz: co * Math.sign(v.u) }); v.u *= .94
    }
    const half = W.size / 2 - 3; x = clamp(x, -half, half); z = clamp(z, -half, half)
  }
  v.x = x; v.z = z; v.spin += v.u / K.wheel * dt; if (v.spin > 1e4 || v.spin < -1e4) v.spin = 0
  // Four wheels find the ground, the body follows on springs
  let g = 0; const h = v.rest; for (let i = 0; i < 4; i++) { const r = i & 1 ? K.track : -K.track, f = i < 2 ? K.base : -K.base; h[i] = W.floorAt(x - co * r + s * f, v.y + .35, z + s * r + co * f); g += h[i] / 4 }
  const top = (h[0] + h[1]) / 2, back = (h[2] + h[3]) / 2, L = (h[0] + h[2]) / 2, Rr = (h[1] + h[3]) / 2, lean = v.air ? 0 : 1
  const tp = Math.atan2(top - back, K.base * 2) + (v.brake ? -.02 : gas * .018) * Math.min(1, Math.abs(v.u) / 4) * lean, tr = Math.atan2(L - Rr, K.track * 2) + clamp((v.yaw - was) / dt * v.u * .006, -.09, .09) * lean
  if (!v.air) { v.vp += ((tp - v.pitch) * K.stiff * 2.4 - v.vp * 11) * dt; v.vr += ((tr - v.roll) * K.stiff * 2.4 - v.vr * 10) * dt }
  v.pitch = clamp(v.pitch + v.vp * dt, -.8, .8); v.roll = clamp(v.roll + v.vr * dt, -.7, .7)
  if (v.y - g > .32 && !v.air) { v.air = true; v.vy = Math.min(6, v.vy) }
  if (v.air) { v.vy -= 14 * dt; v.y += v.vy * dt; if (v.y <= g) { if (v.vy < -9) dent(C, v, (-v.vy - 8) ** 2 * 4, null); if (v.vy < -3) C.events.emit('crash', { v: v.id, speed: -v.vy * .5, x: v.x, y: v.y, z: v.z, down: true }); v.y = g; v.vy = 0; v.air = false } }
  else { const y = v.y; v.y += (g - v.y) * .34; v.vy = (v.y - y) / dt }
  if (wet && !v.dead) dent(C, v, 120 * dt, null)
  // Who sits in it turns with it
  const turned = v.yaw - was
  for (let i = 0; i < 4; i++) if (v.seats[i] >= 0) { const a = C.byId(v.seats[i]); if (a) { a.yaw += turned; if (Number.isFinite(a.cmd.yaw)) a.cmd.yaw += turned; sit(C, a, v) } }
  if (v.yaw > 7 || v.yaw < -7) v.yaw %= Math.PI * 2
}
export function dent(C, v, n, by) {
  if (v.dead || !(n > 0)) return
  v.hp -= n; if (by) v.last = by.id
  if (v.hp <= 0) blow(C, v); else if (v.hp < v.max * .18 && !v.fire) { v.fire = 6; C.events.emit('burning', { v: v.id, x: v.x, y: v.y, z: v.z, time: 6 }) }
}
function blow(C, v) {
  C.events.emit('burnt', { v: v.id, x: v.x, y: v.y, z: v.z }); v.dead = true; v.hp = 0; v.fire = 0; const by = v.last >= 0 ? C.byId(v.last) : null, sat = v.seats.filter(q => q >= 0)
  for (const id of sat) { const a = C.byId(id); leave(C, a, true); C.hurt(a, 400, by, { gun: 'car', part: 'chest', x: a.x, y: a.y + 1, z: a.z, dx: 0, dy: 1, dz: 0 }) }
  v.seats = [-1, -1, -1, -1]; v.vy = 4.5; v.air = true; v.vp = 1.6; v.sleep = 0; C.explode(v.x, v.y + .8, v.z, { radius: 7.5, dmg: 170, by, kind: 'car', gun: 'car', skip: v })
}
// Cars stop bullets with their steel, not with their windows.
export function strikeCar(v, ox, oy, oz, dx, dy, dz, hit) {
  const K = CARS[v.kind], x = v.x - ox, z = v.z - oz, y = v.y + 1 - oy, along = x * dx + y * dy + z * dz, off = x * x + y * y + z * z - along * along; if (along < -3.5 || along > hit.t + 3.5 || off > 11) return false
  const s = Math.sin(v.yaw), c = Math.cos(v.yaw), px = ox - v.x, pz = oz - v.z, lo = v.y + K.low[0], hi = v.y + (v.dead ? K.low[1] + .3 : K.low[1])
  const f0 = px * s + pz * c, r0 = -px * c + pz * s, fd = dx * s + dz * c, rd = -dx * c + dz * s; let a = 0, b = hit.t, ax = -1, sg = 1
  for (let i = 0; i < 3; i++) {
    const o = i === 0 ? r0 : i === 1 ? oy : f0, d = i === 0 ? rd : i === 1 ? dy : fd, l = i === 0 ? -K.half[0] : i === 1 ? lo : -K.half[1], h = i === 0 ? K.half[0] : i === 1 ? hi : K.half[1]
    if (Math.abs(d) < 1e-9) { if (o < l || o > h) return false; continue }
    let p = (l - o) / d, q = (h - o) / d, g = -1; if (p > q) { const t = p; p = q; q = t; g = 1 } if (p > a) { a = p; ax = i; sg = g } if (q < b) b = q; if (a > b) return false
  }
  if (ax < 0) return false
  hit.t = a; hit.who = null; hit.car = v; hit.mat = 'metal'; hit.solid = null; hit.nx = ax === 0 ? -c * sg : ax === 2 ? s * sg : 0; hit.ny = ax === 1 ? sg : 0; hit.nz = ax === 0 ? s * sg : ax === 2 ? c * sg : 0; return true
}
