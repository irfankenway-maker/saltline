// Guns, hands and hurt: aiming, firing, reloading, plates, grenades, fists, and what all of it does to people.
import { climbOf, gunStats, statsOf, FALL, LIMB } from './guns.js'
import { eyeOf, partsOf, solidState, strike, blankParts } from './body.js'
import { push } from './move.js'
export const PLATE = { time: 1.05, each: 50, most: 150 }, HEAL = { wait: 6, rate: 30 }, MELEE = { time: .62, at: .16, reach: 2.1, dmg: 55 }, NADE = { fuse: 3.4, pin: .34, let: .2, speed: 18, radius: 7.5, dmg: 185 }, SMOKE = { fuse: 1.3, r: 5.2, grow: 1.4, last: 16 }
const HIT = { t: 0, part: '', who: null, car: null, mat: '', nx: 0, ny: 1, nz: 0, solid: null }, EYE = { x: 0, y: 0, z: 0 }, CL = { up: 0, side: 0 }, PARTS = blankParts(), lerp = (a, b, t) => a + (b - a) * t

// How wide the bullets go right now (radians, half the cone). Aimed and still, the first shot of a burst goes exactly where the sight shows.
export function spreadOf(a) {
  const st = gunStats(a.guns[a.slot]); if (!st) return 0
  const s = st.spread, v = Math.min(1.5, Math.hypot(a.vx, a.vz) / 4.5), air = !a.ground && a.vehicle === null, low = a.stance === 'prone' ? .6 : a.stance === 'crouch' ? .8 : 1, aim = a.aimT * a.aimT * (3 - 2 * a.aimT)
  const hip = (s.hip * low * (1 + v * .55 + (air ? 1.3 : 0)) + s.grow * a.heat * 2) , ads = s.choke + s.grow * Math.max(0, a.heat - .2) / .8 * low + (v > .35 ? s.walk * v : 0) + (air ? .02 : 0)
  return lerp(hip, ads, aim)
}

export function hands(C, a, dt) {
  const c = a.cmd, s = a.sim, E = C.events, press = c.fire && !s.fire, punch = c.melee && !s.melee, busy = s.man || a.act === 'swim' || a.vehicle !== null && a.seat === 0
  s.fire = !!c.fire; s.melee = !!c.melee; s.since += dt; s.hurt += dt; s.cool = Math.max(-dt, s.cool - dt); s.dryT = Math.max(0, s.dryT - dt)
  if (press) s.trig = .16 + (s.run > .3 ? .35 : 0) + (a.hand === 'swap' ? Math.min(.35, s.left) : 0); else if (s.trig > 0) s.trig -= dt
  s.wish = c.fire || c.aim ? .22 : Math.max(0, s.wish - dt)
  if (s.since > .1 && a.heat > 0) a.heat = Math.max(0, a.heat - dt * 2.4)
  if (a.hp < 100 && s.hurt > HEAL.wait) { if (s.hurt - dt <= HEAL.wait) E.emit('regen', { id: a.id }); a.hp = Math.min(100, a.hp + HEAL.rate * dt) }

  // Which gun: the other one when this hand is empty
  if (!a.guns[a.slot] && a.guns[1 - a.slot] && a.hand !== 'swap') { a.slot = 1 - a.slot; s.gun = '' }
  let gun = a.guns[a.slot], st = gunStats(gun)
  const key = gun ? gun.id + gun.rarity : ''
  if (key !== s.gun) { s.gun = key; stop(a); if (gun) { begin(a, 'swap', st.swap); s.next = a.slot; s.kind = 'new'; E.emit('swap', { id: a.id, gun: gun.id }) } }
  const slot = c.slot
  if ((slot === 0 || slot === 1) && slot !== (a.hand === 'swap' ? s.next : a.slot) && a.guns[slot] && !busy) { const t = gunStats(a.guns[slot]); stop(a); begin(a, 'swap', .14 + t.swap); s.next = slot; s.kind = 'other'; E.emit('swap', { id: a.id, gun: t.id }) }

  if (busy) { stop(a); a.aimT = Math.max(0, a.aimT - dt * 6); s.nade = !!c.grenade; a.hand = s.man ? 'mantle' : ''; a.handT = s.man ? s.man[6] : 0; return }
  if (a.hand === 'mantle') a.hand = ''
  if (a.reviveT > 0) { if (a.hand !== 'revive') { stop(a); a.hand = 'revive' } a.handT = Math.min(1, a.reviveT); a.aimT = Math.max(0, a.aimT - dt * 6); return }
  if (a.hand === 'revive') a.hand = ''

  // What the hands are doing
  if (s.left > 0) {
    s.left -= dt; a.handT = 1 - Math.max(0, s.left) / s.all
    if (a.hand === 'swap') { if (s.kind === 'other' && s.all - s.left >= .14 && a.slot !== s.next) { a.slot = s.next; gun = a.guns[a.slot]; st = gunStats(gun); s.gun = gun ? gun.id + gun.rarity : '' } if (s.left <= 0) stop(a) }
    else if (a.hand === 'reload') {
      a.reloadT = Math.max(0, s.left)
      if (st.shells) { if (press && gun.mag > 0) stop(a); else if (s.left <= 0) { if (s.kind === 'in') { gun.mag++; a.ammo[st.ammo]--; E.emit('shell', { id: a.id, gun: gun.id }) } if (gun.mag < st.mag && a.ammo[st.ammo] > 0 && s.kind !== 'end') { begin(a, 'reload', st.reload); s.kind = 'in'; a.reloadT = s.left } else if (s.kind !== 'end') { begin(a, 'reload', s.empty ? .42 : .24); s.kind = 'end'; a.reloadT = s.left } else stop(a) } }
      else { if (!s.inn && a.handT > .66) { s.inn = true; const n = Math.min(st.mag - gun.mag, a.ammo[st.ammo] || 0); gun.mag += n; a.ammo[st.ammo] -= n } if (s.left <= 0) stop(a) }
    } else if (a.hand === 'plate') {
      a.plateT = Math.max(0, s.left); if (press) stop(a)
      else if (s.left <= 0) { a.plates--; a.armor = Math.min(PLATE.most, a.armor + PLATE.each); E.emit('plate', { id: a.id }); if (c.plate && a.plates > 0 && a.armor < PLATE.most) { begin(a, 'plate', PLATE.time); a.plateT = s.left; E.emit('plateStart', { id: a.id }) } else stop(a) }
    } else if (a.hand === 'melee') { if (!s.inn && s.all - s.left >= MELEE.at) { s.inn = true; swing(C, a) } if (s.left <= 0) stop(a) }
    else if (a.hand === 'nade') {
      if (!s.inn) { if (s.left < .02) s.left = c.grenade ? .02 : 0; if (s.all - s.left >= NADE.pin && !c.grenade) { s.inn = true; throwIt(C, a); s.all = s.left = NADE.let } a.handT = s.inn ? 0 : Math.min(1, (s.all - s.left) / NADE.pin) } else if (s.left <= 0) stop(a)
    } else if (s.left <= 0) stop(a)
  }

  // New things to do
  if (punch && a.hand !== 'melee') { stop(a); begin(a, 'melee', MELEE.time); s.inn = false; E.emit('melee', { id: a.id }) }
  const nade = c.grenade && !s.nade; s.nade = !!c.grenade
  if (nade && a.hand !== 'nade' && a.hand !== 'melee') { const smoke = c.grenade === 'smoke' || !a.grenades, have = smoke ? a.items.smoke | 0 : a.grenades; if (have > 0) { stop(a); begin(a, 'nade', NADE.pin + .02); s.inn = false; s.kind = smoke ? 'smoke' : 'frag'; if (smoke) a.items.smoke--; else a.grenades--; E.emit('pin', { id: a.id, kind: s.kind }) } }
  if (c.plate && a.plates > 0 && a.armor < PLATE.most && (a.hand === '' || a.hand === 'reload')) { stop(a); begin(a, 'plate', PLATE.time); a.plateT = s.left; E.emit('plateStart', { id: a.id }) }
  if (gun && a.hand === '' && gun.mag < st.mag && a.ammo[st.ammo] > 0 && (c.reload || gun.mag === 0 && s.since > st.gap + .12)) {
    s.empty = gun.mag === 0; s.inn = false; begin(a, 'reload', st.shells ? .3 : s.empty ? st.reloadEmpty : st.reload); s.kind = 'open'; a.reloadT = s.left; E.emit('reload', { id: a.id, gun: gun.id, empty: s.empty, time: s.left })
  }

  // Aim: up at once when asked, down at once when let go, nothing holds it
  const up = c.aim && gun && a.hand === ''
  if (up) a.aimT = Math.min(1, a.aimT + dt / st.adsTime); else a.aimT = Math.max(0, a.aimT - dt / (st ? st.adsTime * .75 : .1))

  if (!gun) return
  const want = s.burst > 0 || (st.auto ? c.fire || s.trig > 0 : s.trig > 0)
  if (!want || a.hand !== '' || s.run > .3 || s.cool > 0) return
  if (gun.mag > 0) shoot(C, a, gun, st)
  else if (s.dryT <= 0) { s.dryT = .3; s.trig = 0; E.emit('dry', { id: a.id, gun: gun.id }) }
}
function begin(a, what, time) { a.sim.burst = 0; a.hand = what; a.handT = 0; a.sim.left = a.sim.all = time }
export function stop(a) { const s = a.sim; a.hand = ''; a.handT = 0; a.reloadT = a.plateT = 0; s.left = 0; s.inn = false }

function shoot(C, a, gun, st) {
  const s = a.sim, o = eyeOf(a, EYE), R = C.rng, wide = spreadOf(a)
  gun.mag--; s.trig = st.auto ? Math.min(s.trig, 0) : 0; s.cool += st.gap; if (st.burst) { s.burst = (s.burst > 0 ? s.burst : st.burst) - 1; if (!gun.mag) s.burst = 0; if (!s.burst) s.cool += st.rest } if (s.since > Math.max(.2, st.gap * 1.6)) s.shots = 0; s.since = 0
  let first = null, more = null; const got = C.got; got.length = 0
  for (let i = 0; i < st.pellets; i++) {
    const r = wide * Math.sqrt(R.next()) * (st.pellets > 1 ? 1 : .55 + .45 * R.next()), t = R.next() * Math.PI * 2, y = a.yaw + r * Math.cos(t) / Math.max(.2, Math.cos(a.pitch)), p = a.pitch + r * Math.sin(t) + st.drop
    const dx = Math.sin(y) * Math.cos(p), dy = Math.sin(p), dz = Math.cos(y) * Math.cos(p)
    if (st.vel) {
      const w = C.world.ray(o.x, o.y, o.z, dx, dy, dz, 400)
      C.projectiles.push({ id: C.next++, kind: st.kind === 'launcher' ? 'rocket' : 'bullet', gun: gun.id, rarity: gun.rarity, by: a.id, x: o.x, y: o.y, z: o.z, vx: dx * st.vel, vy: dy * st.vel, vz: dz * st.vel, t: 0, far: 0 })
      first = { id: a.id, gun: gun.id, x: o.x, y: o.y, z: o.z, dx, dy, dz, len: w ? w.t : 400, mat: w ? w.mat : '', slow: true, sup: st.sup }
    } else {
      const h = C.trace(a, o.x, o.y, o.z, dx, dy, dz, 420), mat = h.who ? 'flesh' : h.mat
      if (!first) first = { id: a.id, gun: gun.id, x: o.x, y: o.y, z: o.z, dx, dy, dz, len: h.t, mat, nx: h.nx, ny: h.ny, nz: h.nz, sup: st.sup }
      else (more = more || []).push({ dx, dy, dz, len: h.t, mat, nx: h.nx, ny: h.ny, nz: h.nz })
      if (h.who) wound(got, h, st, o, dx, dy, dz); else if (h.car) C.dent(h.car, st.dmg * .9, a)
    }
  }
  if (more) first.more = more
  first.left = gun.mag; C.events.emit('shot', first)
  for (const g of got) C.hurt(g.who, g.dmg, a, g.info)
  // The climb: more from the hip, less when you are low
  climbOf(st, s.shots++, (a.stance === 'prone' ? .5 : a.stance === 'crouch' ? .8 : 1) * (1.25 - .25 * a.aimT) * (st.kind === 'lmg' && a.stance === 'prone' ? .6 : 1), CL)
  s.kp1 += CL.up; s.ky1 += CL.side; s.back = st.recoil.back; s.rest = st.burst ? st.gap + st.rest + .03 : Math.max(.085, Math.min(st.auto ? .36 : .16, st.gap * 1.2)); a.heat = Math.min(1, a.heat + st.bloom)
}
// Damage of one bullet on one person; pellets on the same person are added up into one hit.
function wound(got, h, st, o, dx, dy, dz) {
  const f = st.falloff, d = h.t, share = d <= f[0] ? 1 : d >= f[1] ? f[2] : lerp(1, f[2], (d - f[0]) / (f[1] - f[0])), head = h.part === 'head', dmg = st.dmg * share * (head ? st.headMul : h.part === 'legs' ? LIMB : 1)
  let g = null; for (const q of got) if (q.who === h.who) g = q
  if (g) { g.dmg += dmg; g.info.head = g.info.head || head; return }
  got.push({ who: h.who, dmg, info: { gun: st.id, head, part: h.part, x: o.x + dx * d, y: o.y + dy * d, z: o.z + dz * d, dx, dy, dz, far: d } })
}
function swing(C, a) {
  const o = eyeOf(a, EYE), cp = Math.cos(a.pitch), dx = Math.sin(a.yaw) * cp, dy = Math.sin(a.pitch), dz = Math.cos(a.yaw) * cp; let best = null, bd = MELEE.reach
  for (const b of C.actors) { if (b === a || b.squad === a.squad || !solidState(b.state)) continue; const q = partsOf(b, PARTS).chest, x = q.x0 - o.x, y = (q.y0 + q.y1) / 2 - o.y, z = q.z0 - o.z, d = Math.hypot(x, y, z); if (d < bd && (x * dx + y * dy + z * dz) / d > .55) { bd = d; best = b } }
  if (best) { C.hurt(best, MELEE.dmg, a, { gun: 'fists', part: 'chest', x: o.x + dx * bd, y: o.y + dy * bd, z: o.z + dz * bd, dx, dy, dz }); return }
  const h = C.trace(a, o.x, o.y, o.z, dx, dy, dz, MELEE.reach - .4); if (h.mat) C.events.emit('knock', { id: a.id, x: o.x + dx * h.t, y: o.y + dy * h.t, z: o.z + dz * h.t, mat: h.mat })
}
function throwIt(C, a) {
  const s = a.sim, o = eyeOf(a, EYE), p = a.pitch + .16, dx = Math.sin(a.yaw) * Math.cos(p), dy = Math.sin(p), dz = Math.cos(a.yaw) * Math.cos(p), v = NADE.speed, w = C.world.ray(o.x, o.y, o.z, dx, dy, dz, .6), t = w ? Math.max(0, w.t - .15) : .45
  C.projectiles.push({ id: C.next++, kind: s.kind, gun: s.kind, rarity: 0, by: a.id, x: o.x + dx * t, y: o.y + dy * t, z: o.z + dz * t, vx: dx * v + a.vx * .7, vy: dy * v + Math.max(0, a.vy) * .4, vz: dz * v + a.vz * .7, t: s.kind === 'smoke' ? SMOKE.fuse : NADE.fuse, far: 0 }); C.events.emit('throw', { id: a.id, kind: s.kind })
}

// Slow bullets, rockets and grenades
export function fly(C, dt) {
  const L = C.projectiles, W = C.world; let n = 0
  for (let i = 0; i < L.length; i++) {
    const p = L[i], keep = p.kind === 'bullet' || p.kind === 'rocket' ? bullet(C, p, dt) : lob(C, W, p, dt); if (keep) L[n++] = p
  }
  L.length = n
  for (const q of C.smokes) q.t += dt
  if (C.smokes.length && C.smokes[0].t > SMOKE.last) C.smokes.shift()
}
function bullet(C, p, dt) {
  const v = Math.hypot(p.vx, p.vy, p.vz), len = v * dt, dx = p.vx / v, dy = p.vy / v, dz = p.vz / v, by = C.byId(p.by), rocket = p.kind === 'rocket', h = C.trace(by, p.x, p.y, p.z, dx, dy, dz, len), st = statsOf(p.gun, p.rarity)
  if (h.who || h.mat) {
    const x = p.x + dx * h.t, y = p.y + dy * h.t, z = p.z + dz * h.t
    if (rocket) { C.explode(x - dx * .2, y - dy * .2, z - dz * .2, { radius: st.boom.r, dmg: st.boom.dmg, by, kind: 'rocket', gun: p.gun, skip: h.car }); if (h.car) C.dent(h.car, st.boom.car, by); if (h.who && (h.who.state === 'alive' || h.who.state === 'duel')) C.hurt(h.who, st.dmg, by, { gun: p.gun, part: 'chest', x, y, z, dx, dy, dz }); return false } // whoever still stands after being hit by the rocket itself
    C.events.emit('impact', { id: p.by, gun: p.gun, x, y, z, dx, dy, dz, nx: h.nx, ny: h.ny, nz: h.nz, mat: h.who ? 'flesh' : h.mat })
    if (h.who) { const got = C.got; got.length = 0; h.t += p.far; wound(got, h, st, { x: x - dx * h.t, y: y - dy * h.t, z: z - dz * h.t }, dx, dy, dz); C.hurt(got[0].who, got[0].dmg, by, got[0].info) } else if (h.car) C.dent(h.car, st.dmg * .9, by)
    return false
  }
  p.x += dx * len; p.y += dy * len; p.z += dz * len; p.far += len; p.t += dt; if (!rocket) p.vy -= FALL * dt; return p.far < 700
}
function lob(C, W, p, dt) {
  p.t -= dt
  if (p.t <= 0) { if (p.kind === 'smoke') { C.smokes.push({ id: p.id, x: p.x, y: p.y, z: p.z, r: SMOKE.r, t: 0 }); C.events.emit('smoke', { x: p.x, y: p.y, z: p.z }) } else C.explode(p.x, p.y + .1, p.z, { radius: NADE.radius, dmg: NADE.dmg, by: C.byId(p.by), kind: 'frag', gun: 'frag' }); return false }
  const v = Math.hypot(p.vx, p.vy, p.vz); if (v < .05 && p.far > 0) return true
  p.vy -= 13 * dt; const s = Math.hypot(p.vx, p.vy, p.vz), len = s * dt, dx = p.vx / s, dy = p.vy / s, dz = p.vz / s, h = W.ray(p.x, p.y, p.z, dx, dy, dz, len + .07)
  if (h) {
    const t = Math.max(0, h.t - .07); p.x += dx * t; p.y += dy * t; p.z += dz * t; const into = p.vx * h.nx + p.vy * h.ny + p.vz * h.nz
    if (into < 0) { const b = 1 + (h.mat === 'grass' || h.mat === 'sand' || h.mat === 'dirt' ? .22 : .38); p.vx = (p.vx - into * h.nx * b) * .72; p.vy = (p.vy - into * h.ny * b) * (h.ny > .6 ? 1 : .8); p.vz = (p.vz - into * h.nz * b) * .72; if (into < -1.6) C.events.emit('bounce', { x: p.x, y: p.y, z: p.z, mat: h.mat, v: -into }) }
    p.far++; if (h.ny > .6 && p.vx * p.vx + p.vy * p.vy + p.vz * p.vz < .5) p.vx = p.vy = p.vz = 0
  } else { p.x += dx * len; p.y += dy * len; p.z += dz * len }
  return p.y > -60
}
