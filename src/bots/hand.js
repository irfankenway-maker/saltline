// The hand on the mouse. It turns with a limited speed, swings past, comes back, trembles, and has to pull the gun down like everybody else:
// each step it only adds its own movement to where the gun really points, so recoil is never cancelled for free.
import { clamp, wrap } from './mind.js'
const RAD = Math.PI / 180
export function turn(b, a, yaw, pitch, gain, max, lag, dt, pull = 0) {
  const ey = wrap(yaw - a.yaw), ep = pitch - a.pitch, k = 1 - Math.exp(-dt / lag)
  b.wy += (clamp(ey * gain, -max, max) - b.wy) * k; b.wp += (clamp(ep * gain, -max * .7, max * .7) - pull - b.wp) * k
  a.cmd.yaw = a.yaw + b.wy * dt; a.cmd.pitch = clamp(a.pitch + b.wp * dt, -1.45, 1.45)
}
// Which of the two guns for this distance. Switching costs time, so only when it is clearly better.
export function best(B, b, a, d) {
  let r = a.slot, top = -1; for (const i of [a.slot, 1 - a.slot]) { const g = a.guns[i]; if (!g) continue; const v = fit(B, a, g, d) * (i === a.slot ? 1.3 : 1); if (v > top) { top = v; r = i } } return r
}
export function fit(B, a, g, d) {
  const s = B.statsOf(g), ammo = g.mag + (a.ammo[s.ammo] || 0); if (ammo <= 0) return 0; const [n, f, end] = s.falloff, dmg = s.dmg * (s.pellets || 1) * (d < n ? 1 : d > f ? end : 1 - (1 - end) * (d - n) / (f - n)); let v = dmg * s.rpm / 60
  if (s.kind === 'sniper') v = d < 14 ? 60 : d < 35 ? 140 : 420; else if (s.kind === 'marksman') v *= d < 12 ? .5 : d > 45 ? 1.5 : 1; else if (s.kind === 'shotgun') v = d < 7 ? 520 : d < 13 ? 260 : d < 22 ? 60 : 8; else if (s.kind === 'launcher') v = d > 14 && d < 80 ? 90 : 2; else if (s.kind === 'pistol') v *= .75; else if (s.kind === 'smg' && d > 45) v *= .5; else if (s.kind === 'lmg' && d < 9) v *= .7
  return v * (g.mag > 0 ? 1 : .45)
}
// Turn onto the target and shoot when it looks right. Returns whether the finger is on the trigger.
export function shoot(B, b, a, m, dt) {
  const { now, rng, level } = B, c = a.cmd, g = a.guns[a.slot]; if (!g) return false
  const s = B.statsOf(g), skill = clamp(b.skill * level.skill, .05, 1.1), age = now - m.t, dx0 = m.x - a.x, dz0 = m.z - a.z, d0 = Math.hypot(dx0, dz0) || .1
  // where he believes the other one is now: the last look plus where that was going, not where he really is
  const lead = age + (s.vel ? d0 / s.vel * (.55 + .5 * skill) : 0) + .03, mx = m.x + m.vx * clamp(lead, 0, .5) - a.x, mz = m.z + m.vz * clamp(lead, 0, .5) - a.z, d = Math.hypot(mx, mz) || .1
  const high = m.head ? m.h + .02 : m.st === 1 ? .25 : m.st === 2 ? 1.05 : m.h * (skill > .7 && d < 45 ? .87 : .74), drop = s.vel ? 4.9 * (d / s.vel) ** 2 * skill : 0, dy = m.y + high + drop - (a.y + a.eye)
  // the hand wanders round the point it wants; wide at first, then closer and closer, wider again when the target moves across, when he runs or is afraid
  const across = Math.abs(m.vx * mz - m.vz * mx) / (d * d), own = Math.hypot(a.vx, a.vz), aim = a.aimT, up = now - Math.max(m.up, b.react), long = clamp(d / 30, .8, 1.6)
  const settle = Math.exp(-Math.max(0, up) / (.75 - .3 * skill)), sig = level.wide * ((.0028 + .0075 * (1 - skill) ** 1.4) * (1 + .3 * long) + (.014 + .042 * (1 - skill)) * settle + across * (.026 + .075 * (1 - skill)) + own * .0011 * (1.3 - skill) + b.fear * .008 * (1.25 - skill)) * (aim > .7 ? 1 : 1.25); b.sig = sig
  if (now > b.oT) { b.oT = now + .13 + rng.next() * .22; const w = rng.next() * 6.283, r = Math.sqrt(-2 * Math.log(1 - rng.next() * .985)); b.gx = Math.sin(w) * r * sig; b.gy = Math.cos(w) * r * sig * .75 }
  const f = 1 - Math.exp(-dt * 11); b.ox += (b.gx - b.ox) * f; b.oy += (b.gy - b.oy) * f
  // the pull against the climb: late, and too little or a bit too much
  const firing = b.trig > now, held = firing ? now - b.on : 0, pull = firing && held > .1 ? s.recoil.up * RAD * s.rpm / 60 * clamp(.25 + skill * .8, 0, 1.05) * clamp((held - .1) * 6, 0, 1) : 0
  const wait = now < b.react, far = Math.abs(wrap(Math.atan2(mx, mz) - a.yaw)); turn(b, a, Math.atan2(mx, mz) + b.ox, Math.atan2(dy, d) + b.oy, wait ? 3.2 : 8 + 6.5 * skill, wait ? 1.6 : far > .5 ? 5 + 5.5 * skill : 2.2 + 3.2 * skill, .085 - .035 * skill, dt, pull)
  // aim down the sights unless it is right in front of him
  const near = s.kind === 'shotgun' ? 6 : s.kind === 'smg' ? 7.5 : s.kind === 'pistol' ? 5 : 4.5; c.aim = !(a.hand === 'reload') && d > near * (b.habit === 'rusher' ? 1.3 : 1) || s.kind === 'sniper' || s.kind === 'marksman' && d > 6
  if (c.aim) c.sprint = false; if (wait || a.hand && a.hand !== 'reload' || a.hand === 'reload' && g.mag < 1) return false
  if (m.st === 1 && !finish(B, b, m, d)) return false // no bullets for somebody who is down while others still stand
  const seen = m.v || age < .35 + .5 * b.fear && m.s === 1; if (!seen || g.mag <= 0) { b.trig = 0; return false }
  // is it on him, as far as he can tell? He judges by the sight, so his own error is not known to him
  const wide = (m.head ? .15 : .3) / d, ey = Math.abs(wrap(Math.atan2(mx, mz) - a.yaw)), ep = Math.abs(Math.atan2(dy, d) - a.pitch), cone = B.combat.spreadOf ? B.spread(a) : 0, slack = (1.15 + (1 - skill) * 1.3) * (d > 30 ? .72 : 1) + (d < 9 ? .8 : 0) + b.fear * .8, on = ey < Math.max(wide * slack, .007) && ep < Math.max(wide * 2.1 * slack, .02)
  const ready = !c.aim || aim > (s.kind === 'sniper' ? .97 : d > 25 ? .85 : .45) || d < 6
  if (!s.auto) { // one shot, one press; heavy ones wait until the sight is quiet
    c.fire = false; if (b.rest > now || !on || !ready) return true; if ((s.kind === 'sniper' || s.kind === 'marksman' && d > 40) && up < .35 + (1 - skill) * .8) return true; if (cone > wide * 2.6 && d > 12) return true
    c.fire = true; b.on = now; b.rest = now + 60 / s.rpm + (s.kind === 'pistol' || s.kind === 'marksman' ? .03 + (1 - skill) * .16 + (d > 30 ? .12 : 0) + rng.next() * .06 : .12 + rng.next() * .25); return true
  }
  if (b.trig > now) { c.fire = true; if (!m.v && age > .25) b.trig = Math.min(b.trig, now + .1); return true }
  if (b.rest > now || !on || !ready || cone > wide * 3 && d > 25) return true
  const shots = d < 13 ? 9 + rng.next() * 14 : d < 28 ? 5 + rng.next() * 6 : d < 55 ? 3 + rng.next() * 4 : 2 + rng.next() * 2.4, time = shots * (1 + b.fear * .5 + (b.habit === 'newcomer' ? .7 : 0)) * 60 / s.rpm
  b.on = now; b.trig = now + time; b.rest = b.trig + (d < 13 ? .06 : d < 28 ? .14 : .24) + rng.next() * (.12 + .3 * (1 - skill)); c.fire = true; return true
}
// Shoot somebody who is on the ground? Only close, when nobody else is there, and not everybody does it.
function finish(B, b, m, d) { if (d > 30) return false; for (const k in b.mem) { const q = b.mem[k]; if (q !== m && q.st !== 1 && q.s === 1 && B.now - q.t < 4) return false } return b.nerve > .3 || d < 8 }
