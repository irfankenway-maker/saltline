// Eyes and ears. The only door through which anything about an enemy gets into a mind: if it is not in `mem` or `noise`, the bot does not know it.
// mem[id]: { x y z vx vz  t: when last known  n: how far noticed 0..1  v: in sight now  s: how it is known  head: only the head shows  hurt: damage I saw it take  up: since when in sight }
// s: 1 seen, 2 heard, 3 felt the bullet, 4 told by a mate
import { clamp } from './mind.js'
const CAN = { alive: 1, down: 1, fall: 1, chute: 1 }
const LOUD = { pistol: 130, smg: 160, shotgun: 200, ar: 220, lmg: 235, marksman: 270, sniper: 340, launcher: 260 }
// To the millimetre and the millisecond: nobody remembers better, and a saved match stays small.
const R3 = v => Math.round(v * 1000) / 1000
export function know(b, id, now) { return b.mem[id] ??= { x: 0, y: 0, z: 0, vx: 0, vz: 0, t: R3(now), n: 0, v: false, s: 0, head: false, hurt: 0, up: 0, h: 1.65 } }

// One look round: every tenth of a second for each person, a few people a step.
export function see(B, b, a) {
  const { actors, combat, world, now } = B, eye = a.y + a.eye, fx = Math.sin(a.yaw), fz = Math.cos(a.yaw), duel = a.state === 'duel', down = a.state === 'down', zoom = a.aimT > .6 ? B.stats(a).zoom : 1, L = B.level, skill = b.skill * L.skill
  for (let i = 0; i < actors.length; i++) {
    const e = actors[i]; if (e.squad === a.squad) continue; if (duel ? e.state !== 'duel' : !CAN[e.state]) { const o = b.mem[e.id]; if (o && (o.v || now - o.t > 12)) delete b.mem[e.id]; continue } // saw that one die, or old news
    const dx = e.x - a.x, dz = e.z - a.z, d2 = dx * dx + dz * dz; let m = b.mem[e.id]; if (d2 > 96100) { if (m) m.v = false; continue }
    const d = Math.sqrt(d2) || .01, cos = (dx * fx + dz * fz) / d, fire = now - B.shotT[e.id] < .35; let see = 0
    // The edge of the eye sees less; behind the back nothing at all. Right next to somebody you feel them in the corner of your screen.
    if (cos > .56 || d < 2.2 && cos > .1) {
      const ty = e.y + e.eye; if (combat.clear(a.x, eye, a.z, e.x, ty, e.z)) see = e.state === 'alive' && e.eye > .7 && !combat.clear(a.x, eye, a.z, e.x, e.y + e.eye * .58, e.z) ? 2 : 1; else if (e.eye > .7 && combat.clear(a.x, eye, a.z, e.x, e.y + e.eye * .58, e.z)) see = 1
      if (see && d > 7) { const s = world.sight ? world.sight(a.x, eye, a.z, e.x, ty, e.z) : 1; if (s < .22) see = 0; else if (s < 1) see *= s; if (see > 0 && see < 1 && !m) see = Math.max(see, .2) }
    }
    if (!see) { if (m) { if (m.v) { m.v = false; m.t = R3(now) } else if (now - m.t > 28) delete b.mem[e.id]; if (m.n < 1) { m.n = R3(Math.max(0, m.n - .06)); if (!m.n && !m.s && !m.hurt) delete b.mem[e.id] } } continue } // half seen and gone again: forgotten
    const head = see === 2; if (see > 1) see = 1; m ??= know(b, e.id, now)
    if (!m.v) {
      const mid = clamp((cos - .56) / .4, 0, 1), v = Math.hypot(e.vx, e.vz); let q = 5.4 * Math.pow(26 / Math.max(6, d), 1.12) * (.22 + .78 * mid * mid) * (v > 1 ? 1.35 : .72) * (e.eye < .6 ? .45 : e.eye < 1.3 ? .8 : 1) * (.55 + .6 * skill) * see
      if (fire) q *= 2.8; if (e.state === 'chute' || e.state === 'fall') q *= 1.5; if (zoom > 1.6) q *= mid > .985 ? zoom * .7 : .45; if (down) q *= .5; if (head) q *= .6; if (now - m.t < 7 && m.s) q *= 2.6 // he knows somebody is there
      m.n = R3(m.n + q * .1); if (m.n < 1) continue
      m.v = true; m.n = 1; m.up = R3(now); if (m.s !== 1) m.t0 = m.up; m.s = 1; m.vx = m.vz = 0; m.x = e.x; m.y = e.y; m.z = e.z; B.spotted(b, a, e, m, d)
    }
    const k = .55; m.vx = R3(m.vx + ((e.x - m.x) * 10 - m.vx) * k); m.vz = R3(m.vz + ((e.z - m.z) * 10 - m.vz) * k); if (Math.abs(m.vx) + Math.abs(m.vz) > 30) m.vx = m.vz = 0; m.x = R3(e.x); m.y = R3(e.y); m.z = R3(e.z); m.t = R3(now); m.head = head; m.h = R3(e.eye); m.st = e.state === 'down' ? 1 : e.vehicle !== null ? 2 : 0
  }
}
// A sound from over there, more or less. what: 'shot' or 'step'
export function noise(B, b, x, z, y, what, off, by) {
  const w = B.rng.next() * 6.283, r = off * Math.sqrt(B.rng.next()), px = R3(x + Math.sin(w) * r), pz = R3(z + Math.cos(w) * r), now = R3(B.now); y = R3(y)
  for (const n of b.noise) if (Math.hypot(n.x - px, n.z - pz) < 16 + off) { n.x = R3(n.x + (px - n.x) * .4); n.z = R3(n.z + (pz - n.z) * .4); n.y = y; n.t = now; n.c++; n.k = what; return }
  while (b.noise.length && now - b.noise[0].t > 25) b.noise.shift(); if (b.noise.length > 4) b.noise.shift(); b.noise.push({ x: px, y, z: pz, t: now, t0: now, c: 1, k: what })
}
// What the ears and the skin say. Called with the events of the last step.
export function hear(B, e) {
  const { minds, now } = B
  if (e.type === 'shot') {
    const s = B.by[e.id]; if (!s) return; const first = now - B.shotT[e.id] > .3; B.shotT[e.id] = now; if (!first && now - B.toldT[e.id] < .45) return; B.toldT[e.id] = now
    const reach = LOUD[B.GUNS[e.gun]?.kind] || 200
    for (let i = 0; i < minds.length; i++) {
      const b = minds[i], a = B.act[i]; if (!a.bot || a.squad === s.squad || a.state === 'dead' || a.state === 'plane' || (a.state === 'duel') !== (s.state === 'duel')) continue
      const dx = s.x - a.x, dz = s.z - a.z, d = Math.sqrt(dx * dx + dz * dz); if (d > reach) continue
      noise(B, b, s.x, s.z, s.y, 'shot', 1.5 + d * .085, e.id)
      // a bullet close to the ear
      if (d < 170) { const t = clamp(-(dx * e.dx + dz * e.dz + (s.y - a.y) * e.dy), 0, e.len || 200), mx = e.x + e.dx * t - a.x, my = e.y + e.dy * t - a.y - 1.2, mz = e.z + e.dz * t - a.z; if (mx * mx + my * my + mz * mz < 5) { b.fear = Math.min(1, b.fear + .07); b.calm = 0; felt(B, b, a, s, d, .16) } }
    }
  } else if (e.type === 'hit') {
    const i = B.index[e.id], b = minds[i], a = B.act[i], s = B.by[e.by]; if (b && s && a.bot) { b.fear = Math.min(1, b.fear + e.amount / 110); b.calm = 0; b.hurtT = now; const g = B.level.wide * .0075 * e.amount * (1.2 - b.skill); b.ox += (B.rng.next() - .5) * g * .2; b.oy += B.rng.next() * g * .12; if (s.squad !== a.squad) felt(B, b, a, s, Math.hypot(s.x - a.x, s.z - a.z), .09) }
    const k = B.index[e.by], q = minds[k]; if (q && B.act[k].bot && q.mem[e.id]) q.mem[e.id].hurt += e.amount // the mark on the screen says: that one went in
  } else if (e.type === 'break') { const q = minds[B.index[e.by]]; if (q?.mem[e.id]) { q.mem[e.id].hurt += 60; q.mem[e.id].crack = now } }
  else if (e.type === 'step') {
    const s = B.by[e.id], r = e.run ? 21 : e.soft ? 4.5 : 11; for (let i = 0; i < minds.length; i++) { const a = B.act[i]; if (!a.bot || a.squad === s.squad || !(a.state === 'alive' || a.state === 'duel') || (a.state === 'duel') !== (s.state === 'duel')) continue; const dx = s.x - a.x, dz = s.z - a.z, d = dx * dx + dz * dz; if (d > r * r || Math.abs(s.y - a.y) > 4.5) continue; if (minds[i].calm < 1 && d > 40) continue; noise(B, minds[i], s.x, s.z, s.y, 'step', .6 + Math.sqrt(d) * .1, e.id) }
  } else if (e.type === 'boom') { for (let i = 0; i < minds.length; i++) { const a = B.act[i], d = Math.hypot(e.x - a.x, e.z - a.z); if (a.bot && d < 25) { minds[i].fear = Math.min(1, minds[i].fear + .3 * (1 - d / 25)); minds[i].calm = Math.min(minds[i].calm, 1) } } }
}
// Somebody shoots at me: the red mark on the screen gives the direction, not the place.
function felt(B, b, a, s, d, off) {
  const m = know(b, s.id, B.now); if (m.v || m.s === 1 && B.now - m.t < 1.2) return
  const w = Math.atan2(s.x - a.x, s.z - a.z) + (B.rng.next() + B.rng.next() - 1) * off * 2, r = clamp(d * (.6 + B.rng.next() * .75), 4, 160); m.x = a.x + Math.sin(w) * r; m.z = a.z + Math.cos(w) * r; m.y = a.y + (s.y - a.y) * .7; m.vx = m.vz = 0; m.t = B.now; m.s = 3; m.n = Math.max(m.n, .45); m.h = 1.5
}
// "Two by the shed": a mate says what he sees, a moment later and not to the metre.
export function tell(B, b, from, id, m) { const q = know(b, id, B.now); if (q.v || q.s === 1 && B.now - q.t < 3) return; const w = B.rng.next() * 6.283, r = 1 + B.rng.next() * 5; q.x = m.x + Math.sin(w) * r; q.y = m.y; q.z = m.z + Math.cos(w) * r; q.vx = q.vz = 0; q.t = B.now; q.s = 4; q.n = Math.max(q.n, .3); q.h = 1.5 }
