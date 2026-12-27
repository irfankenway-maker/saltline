// How everybody gets around: on foot, in water, in the air. Only actor.cmd decides, and the rules are the same for you and the 47 others.
import { EYE } from './body.js'
import { gunStats } from './guns.js'
export const MOVE = { walk: 4.5, sprint: 6.7, crouch: 2.4, prone: .95, down: .85, swim: 2.1, swimFast: 3, back: .84, side: .93, jump: 5.6, g: 14, step: .5, r: .34, slide: 8.8, slideFor: .72, reach: 2.25, safe: 11.4, dead: 20.2, open: 48, roof: 5.4, wedged: 4 }
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, ease = t => t * t * (3 - 2 * t), TAU = Math.PI * 2
// Private, plain data: it lives on the actor, so it is saved with them.
export const blankSim = () => ({ run: 0, eye: EYE.stand, lift: 0, jump: false, crouch: false, chute: false, fire: false, aloft: false, nade: false, melee: false, jumpT: 0, coyote: 0, slide: 0, sx: 0, sz: 0, slideCool: 0, stride: 0, slow: 0, still: 0, man: null, cut: false, from: 'alive', px: 0, pz: 0, kp1: 0, kp2: 0, ky1: 0, ky2: 0, shots: 0, cool: 0, since: 9, trig: 0, burst: 0, wish: 0, left: 0, all: 0, next: 0, gun: '', empty: false, hurt: 99, face: 0, faceY: 0, faceP: 0, roof: 0, slid: false, by: null, byGun: '', kind: '', dryT: 0, inn: false })
export const heightOf = a => a.sim.slide > 0 ? 1.05 : a.stance === 'stand' ? 1.76 : a.stance === 'crouch' ? 1.2 : .55

// Pushes a circle out of every box that is in the way between two heights. Boxes turn like the drawing does: x' = x cos + z sin.
const OUT = { x: 0, z: 0, nx: 0, nz: 0, hit: false }
export function push(list, x, z, r, lo, hi) {
  OUT.hit = false; OUT.nx = OUT.nz = 0
  for (let pass = 0; pass < 2; pass++) {
    let moved = false
    for (let i = 0; i < list.length; i++) {
      const b = list[i]; if (b.y - b.hy >= hi || b.y + b.hy <= lo || b.open) continue
      const dx = x - b.x, dz = z - b.z, far = b.hx + b.hz + r; if (dx > far || dx < -far || dz > far || dz < -far) continue
      let c = 1, s = 0; if (b.ry) { c = Math.cos(b.ry); s = Math.sin(b.ry) }
      const lx = dx * c - dz * s, lz = dx * s + dz * c, cx = clamp(lx, -b.hx, b.hx), cz = clamp(lz, -b.hz, b.hz)
      let ex = lx - cx, ez = lz - cz, d = ex * ex + ez * ez; if (d >= r * r) continue
      let go
      if (d > 1e-10) { d = Math.sqrt(d); ex /= d; ez /= d; go = r - d }
      else { const qx = b.hx - Math.abs(lx), qz = b.hz - Math.abs(lz); if (qx < qz) { ex = lx < 0 ? -1 : 1; ez = 0; go = qx + r } else { ex = 0; ez = lz < 0 ? -1 : 1; go = qz + r } }
      const nx = ex * c + ez * s, nz = -ex * s + ez * c
      x += nx * go; z += nz * go; OUT.nx = nx; OUT.nz = nz; OUT.hit = moved = true
    }
    if (!moved) break
  }
  OUT.x = x; OUT.z = z; return OUT
}
const over = (b, x, z, m) => { const dx = x - b.x, dz = z - b.z, c = b.ry ? Math.cos(b.ry) : 1, s = b.ry ? Math.sin(b.ry) : 0; return Math.abs(dx * c - dz * s) < b.hx + m && Math.abs(dx * s + dz * c) < b.hz + m }
// Is there room for a body of this height here?
export function room(list, x, y, z, h, r = .24) {
  for (let i = 0; i < list.length; i++) { const b = list[i]; if (!b.open && b.y - b.hy < y + h && b.y + b.hy > y + .06 && over(b, x, z, r)) return false }
  return true
}

// Where somebody points. cmd.yaw and cmd.pitch are "from where I point now, there": a.yaw plus your own turn. The climb of the gun comes on top, so the next cmd starts from it and everybody pulls against the same thing.
export function look(a, dt) {
  const c = a.cmd, s = a.sim, k = a.kick, yaw = Number.isFinite(c.yaw) ? c.yaw : a.yaw, pitch = Number.isFinite(c.pitch) ? clamp(c.pitch, -1.5, 1.5) : a.pitch
  // What you pull back yourself does not come back a second time.
  if (k.pitch > 0) { const d = pitch - a.pitch; if (d < 0) k.pitch = Math.max(0, k.pitch + d) }
  if (k.yaw) { let d = (yaw - a.yaw) % TAU; d = d > Math.PI ? d - TAU : d < -Math.PI ? d + TAU : d; if (d * k.yaw < 0) k.yaw = Math.abs(d) >= Math.abs(k.yaw) ? 0 : k.yaw + d }
  let up = 0, on = 0
  if (s.kp1 || s.kp2 || s.ky1 || s.ky2) { // a shot is spread over some pictures, through two soft steps: a push, never a jolt
    const r = .36, share = s.back
    let o = s.kp1 * r; s.kp1 -= o; s.kp2 += o; up = s.kp2 * r; s.kp2 -= up; o = s.ky1 * r; s.ky1 -= o; s.ky2 += o; on = s.ky2 * r; s.ky2 -= on
    if (s.kp1 < 1e-6 && s.kp2 < 1e-6) s.kp1 = s.kp2 = 0; if (Math.abs(s.ky1) < 1e-6 && Math.abs(s.ky2) < 1e-6) s.ky1 = s.ky2 = 0
    k.pitch += up * share; k.yaw += on * share
  }
  if ((k.pitch || k.yaw) && s.since > s.rest) { // and part of it comes back by itself after the burst
    const q = dt * 5 * Math.min(1, (s.since - s.rest) / .2), p = Math.min(.0033, k.pitch * q), y = k.yaw * q; k.pitch -= p; k.yaw -= y; up -= p; on -= y
    if (k.pitch < 1e-5) k.pitch = 0; if (Math.abs(k.yaw) < 1e-5) k.yaw = 0
  }
  a.yaw = yaw + on; a.pitch = clamp(pitch + up, -1.5, 1.5)
}

// A ledge in front of you: over it, or up onto it. Returns true when it starts.
function mantle(C, a, list) {
  const s = a.sim, sy = Math.sin(a.yaw), cy = Math.cos(a.yaw), max = a.act === 'swim' ? 1.95 : MOVE.reach
  let top = -1e9
  for (const b of list) { const t = b.y + b.hy; if (!b.open && t > a.y + MOVE.step && t < a.y + max && t > top && over(b, a.x + sy * .62, a.z + cy * .62, .12)) top = t }
  if (top < -1e8) return false
  let past = 0; for (let d = .3; d <= 1.35; d += .15) { if (list.some(b => !b.open && b.y + b.hy > top - .3 && b.y + b.hy <= top + .05 && over(b, a.x + sy * d, a.z + cy * d, .04))) past = d; else if (past) break }
  const thin = past < .95, go = thin ? past + .5 : .85, x = a.x + sy * go, z = a.z + cy * go
  if (!room(list, x, top, z, 1.1)) return false
  if (!room(list, a.x, Math.max(a.y, top - .9), a.z, 1.05, .1)) return false
  SPOT.x = x; SPOT.z = z; if (slick(C.world, SPOT, C.world.floorAt(x, top + .3, z)) > 0) return false // the eave of a pitched roof is nothing to climb onto
  const h = top - a.y
  s.man = [a.x, a.y, a.z, x, top + .02, z, 0, .27 + h * .17]; s.slide = 0; a.vx = a.vy = a.vz = 0; a.ground = false; a.act = 'mantle'; a.stance = room(list, x, top, z, 1.75) ? 'stand' : 'crouch'
  C.events.emit('mantle', { id: a.id, h }); return true
}
function climb(C, a, dt) {
  const s = a.sim, m = s.man; m[6] = Math.min(1, m[6] + dt / m[7]); const up = ease(Math.min(1, m[6] * 1.55)), on = ease(clamp((m[6] - .32) / .68, 0, 1)), y = a.y
  a.x = m[0] + (m[3] - m[0]) * on; a.z = m[2] + (m[5] - m[2]) * on; a.y = m[1] + (m[4] - m[1]) * up; a.vy = (a.y - y) / dt; a.act = 'mantle'
  if (m[6] >= 1) { s.man = null; a.act = ''; const sy = Math.sin(a.yaw), cy = Math.cos(a.yaw), v = a.cmd.mz > .3 ? 3.4 : 0; a.vx = sy * v; a.vz = cy * v; a.vy = 0; a.ground = false; s.coyote = 0 }
}
function toChute(C, a) { const s = a.sim; s.from = a.state; a.state = 'chute'; a.act = ''; s.slide = 0; s.man = null; s.cut = false; C.events.emit('chute', { id: a.id }) }

// Pitched roofs: nobody stands on one. 0, or how steep the roof under a is, with the way down in WAY. Only asked up there, not on the ground.
const WAY = { x: 0, z: 0 }
const slick = (W, a, y, low = 1.5) => W.slick && y - W.height(a.x, a.z) > low ? W.slick(a.x, y, a.z, WAY) : 0, SPOT = { x: 0, z: 0 }

export function walk(C, a, dt) {
  const c = a.cmd, s = a.sim, W = C.world, down = a.state === 'down', list = C.around(a)
  const jump = c.jump && !s.jump, crouch = c.crouch && !s.crouch, chute = c.chute && !s.chute
  s.jump = !!c.jump; s.crouch = !!c.crouch; s.chute = !!c.chute
  if (s.man) { climb(C, a, dt); s.eye += (EYE[a.stance === 'crouch' ? 'crouch' : 'stand'] - s.eye) * .16; s.lift *= .84; a.eye = s.eye + s.lift; return }
  let mx = clamp(+c.mx || 0, -1, 1), mz = clamp(+c.mz || 0, -1, 1), len = Math.hypot(mx, mz); if (len > 1) { mx /= len; mz /= len; len = 1 }
  const water = W.water ?? -1e9, swim = !down && a.y < water - 1.18 && W.floorAt(a.x, a.y, a.z) < water - 1.24
  s.jumpT = jump ? .13 : Math.max(0, s.jumpT - dt); s.coyote = a.ground ? .1 : Math.max(0, s.coyote - dt); s.slideCool = Math.max(0, s.slideCool - dt); s.slow = Math.max(0, s.slow - dt * 4)
  const g = gunStats(a.guns[a.slot]), speed = Math.hypot(a.vx, a.vz)
  // On a pitched roof you slide to the edge. Whoever is wedged between a roof and a wall gets their feet back after four seconds.
  const steep = a.ground ? slick(W, a, a.y, s.roof > 0 ? .5 : 1.5) : 0, // a slide that has begun goes on almost to the ground
     off = steep > 0 && s.roof < MOVE.wedged
  if (steep > 0) { if (!s.roof && !down) C.events.emit('slide', { id: a.id }); s.roof = (s.roof || 0) + dt; if (off) { s.jumpT = s.coyote = 0; if (!down) s.slide = .1 } else s.slide = 0 } else if (a.ground && s.roof) { s.roof = 0; if (s.slide > 0) { s.slide = 0; s.slideCool = .55 } }

  // What the body wants to do
  const run = !off && c.sprint && mz > .4 && !c.aim && !c.fire && s.wish <= 0 && !c.prone && s.slide <= 0 && a.hand !== 'plate' && a.hand !== 'revive' && !down && !swim
  s.run = run && (a.ground || s.run > .5) ? Math.min(1, s.run + dt / .16) : Math.max(0, s.run - dt / (g ? g.out : .1))
  if (crouch && s.run > .55 && speed > 4.8 && a.ground && s.slideCool <= 0 && !down) { s.slide = MOVE.slideFor; s.sx = a.vx / speed; s.sz = a.vz / speed; C.events.emit('slide', { id: a.id }) }
  if (s.slide > 0 && !off) { s.slide -= dt; if (s.slide <= 0 || !a.ground && s.coyote <= 0) { s.slide = 0; s.slideCool = .55 } }
  let want = down ? 'prone' : swim ? 'stand' : s.slide > 0 ? 'crouch' : c.prone ? 'prone' : c.crouch && !run ? 'crouch' : 'stand'
  if (want !== a.stance && want !== 'prone') { const h = want === 'stand' ? 1.76 : 1.2; if (h > heightOf(a) && !room(list, a.x, a.y, a.z, h)) want = a.stance === 'prone' && want === 'stand' && room(list, a.x, a.y, a.z, 1.2) ? 'crouch' : a.stance }
  a.stance = want
  const tall = down ? EYE.down : s.slide > 0 ? EYE.slide : EYE[a.stance], k = off || s.slid ? .07 : a.stance === 'prone' || s.eye < .7 ? .13 : .2
  s.eye += (tall - s.eye) * k; if (Math.abs(tall - s.eye) < .001) s.eye = tall

  // Speed
  const sy = Math.sin(a.yaw), cy = Math.cos(a.yaw)
  let top = down ? MOVE.down : swim ? (c.sprint ? MOVE.swimFast : MOVE.swim) : a.stance === 'prone' ? MOVE.prone : a.stance === 'crouch' ? MOVE.crouch : MOVE.walk + (MOVE.sprint - MOVE.walk) * s.run
  if (!swim && !down) {
    if (mz < 0) top *= 1 + (MOVE.back - 1) * -mz; top *= 1 + (MOVE.side - 1) * Math.abs(mx)
    if (a.stance !== 'prone') top *= 1 - a.aimT * (a.stance === 'crouch' ? .25 : g ? g.slow : .4)
    if (g) top *= g.move; if (a.hand === 'plate') top *= .72; else if (a.hand === 'revive') top *= .1
    if (a.y < water - .35) top *= .68; top *= 1 - .32 * Math.min(1, s.slow)
  }
  if (off) {
    const v = MOVE.roof / Math.hypot(1, steep), wx = sy * mz - cy * mx, wz = cy * mz + sy * mx, side = (wz * WAY.x - wx * WAY.z) * (down ? .5 : 1.6) // you choose where along the edge, not whether
    a.vx += (WAY.x * v - WAY.z * side - a.vx) * .07; a.vz += (WAY.z * v + WAY.x * side - a.vz) * .07; a.act = down ? '' : 'slide'
  } else if (s.slide > 0 && !s.slid) {
    const q = s.slide / MOVE.slideFor, v = 3 + (MOVE.slide - 3) * Math.min(1, q * 1.35); a.act = 'slide'
    s.sx += -cy * mx * dt * .9; s.sz += sy * mx * dt * .9; const n = Math.hypot(s.sx, s.sz); s.sx /= n; s.sz /= n; a.vx = s.sx * v; a.vz = s.sz * v
    if (s.jumpT > 0) { s.slide = 0; s.slideCool = .55; a.act = '' }
  } else {
    const wx = (sy * mz - cy * mx) * top, wz = (cy * mz + sy * mx) * top, q = swim ? .07 : a.ground ? (len > .05 ? .23 : .2) : .035
    a.vx += (wx - a.vx) * q; a.vz += (wz - a.vz) * q
    if (len < .05 && a.vx * a.vx + a.vz * a.vz < .0009) a.vx = a.vz = 0
    a.act = swim ? 'swim' : s.run > .5 && speed > 4.5 ? 'sprint' : ''
  }

  // Off the ground
  if (s.jumpT > 0 && !down) {
    if (mz > .2 && mantle(C, a, list)) { s.jumpT = 0; return }
    if ((a.ground || s.coyote > 0) && a.stance !== 'prone' && !swim && room(list, a.x, a.y + .2, a.z, heightOf(a))) { a.vy = MOVE.jump * (a.stance === 'crouch' ? .94 : 1); a.ground = false; s.coyote = 0; s.jumpT = 0; C.events.emit('jump', { id: a.id }) }
  }
  if ((jump || chute) && !a.ground && !swim && !down && s.coyote <= 0 && a.vy < 1 && a.y - W.floorAt(a.x, a.y, a.z) > (chute ? 5 : 9)) { toChute(C, a); return }

  // Move, then out of the walls again
  const ox = a.x, oz = a.z; let nx = a.x + a.vx * dt + s.px, nz = a.z + a.vz * dt + s.pz; s.px = s.pz = 0
  const moving = nx !== ox || nz !== oz
  if (moving) {
    const p = push(list, nx, nz, MOVE.r, a.y + (a.ground ? MOVE.step + .03 : .3), a.y + heightOf(a))
    if (p.hit) { const into = a.vx * p.nx + a.vz * p.nz; if (into < 0) { a.vx -= into * p.nx; a.vz -= into * p.nz; if (s.slide > 0 && into < -4) s.slide = .001 } }
    nx = p.x; nz = p.z
    const half = W.size / 2 - 1; nx = clamp(nx, -half, half); nz = clamp(nz, -half, half)
    if (a.ground && !swim) { const h = W.height(nx, nz), up = h - a.y, flat = Math.hypot(nx - ox, nz - oz); if (up > .03 && up > flat * 1.35 && h > W.height(ox, oz)) { nx = ox; nz = oz; a.vx *= .5; a.vz *= .5 } }
    a.x = nx; a.z = nz
    if (s.slid && !a.ground) { const f = W.floorAt(nx, a.y, nz); if (f > a.y - .1 && slick(W, a, f) > 0) { const into = a.vx * WAY.x + a.vz * WAY.z; a.x = ox; a.z = oz; if (into < 0) { a.vx -= into * WAY.x; a.vz -= into * WAY.z } } } // past the edge is past the edge
  }
  if (swim) { const y = water - 1.47; a.y += (y - a.y) * .12; a.vy = 0; a.ground = false; s.still = 0 }
  else if (a.ground) {
    if (moving || ++s.still % 20 === 0) {
      const f = W.floorAt(a.x, a.y, a.z), d = f - a.y
      if (d < -MOVE.step) {
        a.ground = false; a.vy = 0
        if (steep > 0) { a.vy = Math.min(0, -(a.vx * WAY.x + a.vz * WAY.z) * steep); s.slid = true; s.slide = 0; if (d < -9.5 && !down) { toChute(C, a); a.y += a.vy * dt; s.lift *= .95; a.eye = s.eye + s.lift; return } } // over the edge without a break in the movement; a parachute opens by itself where it is really high
      } else if (d) { a.y = f; if (steep > 0 || d > .07 || d < -.07) s.lift = clamp(s.lift - d, -.6, .6) }
    }
  } else {
    a.vy -= MOVE.g * dt; const f = W.floorAt(a.x, a.y, a.z); let y = a.y + a.vy * dt
    if (a.vy > 0) { const tall = heightOf(a); for (let i = 0; i < list.length; i++) { const b = list[i], lo = b.y - b.hy; if (!b.open && lo > a.y + tall * .7 && lo < y + tall && over(b, a.x, a.z, .16)) { a.vy = 0; y = a.y; break } } }
    if (y <= f && a.vy <= 0) {
      const v = -a.vy; if (f > a.y + .07) s.lift = clamp(s.lift - (f - a.y), -.6, .6)
      a.y = f; a.vy = 0; a.ground = true; s.slow = Math.max(s.slow, v > 6 ? Math.min(1.6, v / 8) : 0)
      if (v > 2.5) C.events.emit('land', { id: a.id, v, chute: false })
      if (v > 4) s.roof = 0; const soft = s.slid; s.slid = false // nobody chose to slide off, so that fall costs nothing
      if (v > MOVE.safe && !soft) C.hurt(a, Math.max(4, 100 * Math.pow((v - MOVE.safe) / (MOVE.dead - MOVE.safe), 1.15)), null, { storm: true, kind: 'fall' })
    } else a.y = y
  }
  s.lift *= s.slid ? .95 : .84; if (s.lift < .0004 && s.lift > -.0004) s.lift = 0
  a.eye = s.eye + s.lift

  // Footsteps
  if (a.ground && s.slide <= 0) {
    const v = Math.hypot(a.vx, a.vz)
    if (v > .7) { s.stride += v * dt; const long = down || a.stance === 'prone' ? 1.1 : v > 5.4 ? 2.25 : a.stance === 'crouch' ? 1.25 : 1.6; if (s.stride > long) { s.stride = 0; C.events.emit('step', { id: a.id, mat: C.under(a), run: v > 5.4, soft: a.stance !== 'stand' }) } }
    else s.stride = .8
  }
}

// Falling from the plane, and under the parachute
export function fly(C, a, dt) {
  const c = a.cmd, s = a.sim, W = C.world; if (!s.aloft) { s.aloft = true; s.jump = true } // the press that left the plane does not open the parachute too
  const chute = c.chute && !s.chute || c.jump && !s.jump, cut = c.chute && !s.chute || c.crouch && !s.crouch
  s.chute = !!c.chute; s.jump = !!c.jump; s.crouch = !!c.crouch; s.run = 0; a.ground = false; a.stance = 'stand'; a.act = ''; a.aimT = 0; s.eye += (EYE.stand - s.eye) * .05; s.lift *= .93; a.eye = s.eye + s.lift; s.slide = 0; s.slid = false
  const mx = clamp(+c.mx || 0, -1, 1), mz = clamp(+c.mz || 0, -1, 1), sy = Math.sin(a.yaw), cy = Math.cos(a.yaw); let f = W.floorAt(a.x, a.y, a.z), on, side, sink, k; const high = a.y - f
  if (a.state === 'fall') {
    const dive = clamp((-a.pitch - .45) / .75, 0, 1)
    on = mz > 0 ? mz * (27 - dive * 9) : mz * 9; side = mx * 15; sink = 46 + dive * 24; k = 1.5
    if ((chute || !s.cut && high < MOVE.open) && high > 7) { a.state = 'chute'; s.cut = false; C.events.emit('chute', { id: a.id }) }
  } else {
    const nose = clamp(-a.pitch / 1.1, 0, 1); on = 9 + mz * (mz > 0 ? 8 : 6); side = mx * 7; sink = 6 + Math.max(0, mz) * 2.2 + nose * 5; k = 2.6
    if (cut && high > 3) { a.state = 'fall'; s.cut = true }
  }
  // Over a pitched roof the parachute carries you down along it and past the edge. near: 0 far above it .. 1 touching, sooner the faster you come.
  const chuting = a.state === 'chute', own = chuting && high < 12 && s.roof < MOVE.wedged ? slick(W, a, f) : 0; let steep = own, hi = high, near = 0, wx = sy * on - cy * side, wz = cy * on + sy * side, wy = -sink
  if (chuting && !own && high < 25 && s.roof < MOVE.wedged) { // a roof 0.4 s ahead counts as if it reached to here, so that nobody crashes into it
    SPOT.x = a.x + a.vx * .4; SPOT.z = a.z + a.vz * .4; const g = W.floorAt(SPOT.x, a.y, SPOT.z), k = g > f + .5 ? slick(W, SPOT, g) : 0, into = k > 0 ? (a.vx * WAY.x + a.vz * WAY.z) * .4 : 0; if (into < 0) { steep = k; hi = Math.max(0, a.y - g - into * k) }
  }
  if (steep > 0) {
    const down = a.vx * WAY.x + a.vz * WAY.z; near = clamp(1.4 - hi / Math.max(1.5, (-a.vy - down * steep) * .6), 0, 1)
    if (near > 0) { const v = 1.2 * MOVE.roof / Math.hypot(1, steep), along = clamp((wz * WAY.x - wx * WAY.z) * .4, -4, 4); wx += (WAY.x * v - WAY.z * along - wx) * near; wz += (WAY.z * v + WAY.x * along - wz) * near; wy += (-down * steep - (hi - .35) * 3 - wy) * near; if (own && high < 1.5) s.roof = (s.roof || 0) + dt }
  } else if (s.roof) s.roof = f - W.height(a.x, a.z) < .3 ? 0 : high < 1 ? MOVE.wedged : s.roof // low enough on a shed or a tent: this is a landing after all
  const q = 1 - Math.exp(-(k + near * 5) * dt); a.vx += (wx - a.vx) * q; a.vz += (wz - a.vz) * q; a.vy += (wy - a.vy) * (a.state === 'chute' ? 1 - Math.exp(-(3.4 + near * 9) * dt) : q)
  const ox = a.x, oz = a.z; a.x += a.vx * dt; a.z += a.vz * dt; const half = W.size / 2 - 1; a.x = clamp(a.x, -half, half); a.z = clamp(a.z, -half, half)
  if (high < 40) { const p = push(C.around(a), a.x, a.z, .4, a.y + .3, a.y + 1.76); a.x = p.x; a.z = p.z; if (p.hit) { a.vx *= .9; a.vz *= .9 } }
  let y = a.y + a.vy * dt; const water = W.water ?? -1e9, wet = f < water - 1.3
  if (a.state === 'chute' && high < 25 && (near > 0 || C.around(a).length)) {
    const g = W.floorAt(a.x, a.y, a.z), k = slick(W, a, g)
    // From the side an eave is a wall: you sink past it, however hard you steer at the house.
    if (own === 0 && k > 0 && g > f + .5 && y < g + 1) { const into = a.vx * WAY.x + a.vz * WAY.z; a.x = ox; a.z = oz; if (into < 0) { a.vx -= into * WAY.x; a.vz -= into * WAY.z } }
    else if (near > 0) { f = g; if (k > 0 && y <= f + .02) { y = f + .02; a.vy = Math.max(a.vy, -(a.vx * WAY.x + a.vz * WAY.z) * k) } }
  }
  if (y <= f || wet && y < water - 1.2) {
    const v = -a.vy, chuted = a.state === 'chute'; a.y = wet ? water - 1.3 : f; a.state = s.from === 'duel' ? 'duel' : 'alive'; a.ground = !wet; a.vy = 0; a.vx *= .55; a.vz *= .55; s.slow = 1; s.cut = false; s.from = 'alive'; s.roof = 0
    C.events.emit('land', { id: a.id, v, chute: chuted })
    if (!chuted && !wet && v > MOVE.safe) C.hurt(a, 100 * Math.pow((v - MOVE.safe) / (MOVE.dead - MOVE.safe), 1.15), null, { storm: true, kind: 'fall' })
  } else a.y = y
}
