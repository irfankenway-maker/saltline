// What to do now. think() is asked about four times a second for each person, and at once when something happens; it sets a goal, a way to fight, something to look at.
// Knowledge comes from sense.js, the squad's own talk, and what any player reads on the map: zone, stations, own mates, contracts taken.
import { clamp, mix, wrap } from './mind.js'
import { go, halt, isBad, drivePath, nearRoad } from './walk.js'
import { best, fit } from './hand.js'
import { dirOf, say } from './talk.js'
const hyp = Math.hypot, dist = (a, b) => hyp(a.x - b.x, a.z - b.z)
export const vital = a => a.hp + a.armor

// ---- Whom to care about
export function target(B, b, a) {
  let top = 0, best = -1; const now = B.now, keep = 3.5 + 7 * b.patience, gun = armed(B, a)
  for (const k in b.mem) {
    const m = b.mem[k], age = now - m.t, d = hyp(m.x - a.x, m.z - a.z); if (!m.v && !(m.s === 1 && age < keep) && !(m.s === 3 && age < 3.5)) continue
    if (!gun && !(m.v && d < 11)) continue // without a gun: find one first
    if (d > (B.care > .7 ? 9 : B.care > .3 ? 13 : 28) && !engage(B, b, a, m, d)) continue
    let v = (m.v ? 100 : 40 - age * 5) + 60 / (1 + d * .06) + Math.min(40, m.hurt * .25) - (m.st === 1 ? 70 : 0) + (m.s === 3 ? 10 : 0) + (+k === b.tgt ? 22 : 0); if (v > best) { best = v; top = +k }
  }
  return top
}
// Start something with somebody far away? Depends on the gun and on the person. Decided once for each meeting.
function engage(B, b, a, m, d) {
  const r = reach(B, a); if (m.s === 3 || b.hurtT > B.now - 3) return d < r * 1.5; if (d > r) return false
  if (m.go === undefined || B.now - m.goT > 14) { m.goT = B.now; m.go = B.rng.next() < (.2 + b.nerve * .45 + b.skill * .15 + (m.st === 1 ? -.3 : 0) - (d / r > .6 ? .2 : 0)) * (.55 + .6 * (b.geared || 0)) * (1 - .7 * B.care) + (d < 28 ? .3 : 0) } return m.go
}
export function reach(B, a) { let r = 0; for (const g of a.guns) if (g && g.mag + (a.ammo[B.statsOf(g).ammo] || 0) > 0) { const s = B.statsOf(g); r = Math.max(r, s.kind === 'sniper' ? 300 : s.kind === 'marksman' ? 210 : s.kind === 'shotgun' ? 20 : s.falloff[1] * 1.15) } return r }
export const armed = (B, a) => { for (const g of a.guns) if (g && g.mag + (a.ammo[B.statsOf(g).ammo] || 0) > 0) return true; return false }

// Called when an enemy comes into sight.
export function spotted(B, b, a, e, m, d) {
  const { rng, now, level } = B, fresh = now - (m.last ?? -99) > 6, wait = (.2 + (1 - b.skill) * .26 + rng.next() * .16) * level.wait; m.last = now; if (b.mode !== 'fight') b.why = 'sees somebody'
  if (fresh || b.tgt !== e.id) { const known = b.tgt === e.id && now - m.t < 6; b.react = Math.max(b.react, now + wait * (known ? .55 : 1) + (b.mode === 'loot' ? rng.next() * .22 : 0)); const w = rng.next() * 6.283, off = (.7 + rng.next()) * level.wide * (1.25 - b.skill) * .5 / Math.max(5, d) * 1.6; b.ox = Math.sin(w) * off; b.oy = Math.cos(w) * off * .6; b.gx = b.ox; b.gy = b.oy }
  b.due = 0; if (fresh) { B.tellMates(b, a, e.id, m); const n = Math.round(d / 5) * 5; if (n > 8) say(B, b, a, count(B, b) > 1 ? 'sees' : 'see', { dir: dirOf(e.x - a.x, e.z - a.z), n }, .55); if (a.squad === B.hero && !B.act[B.index[1]]?.bot && now - B.pingT > 7 && d > 12) { B.pingT = now; a.cmd.ping = { x: e.x, y: e.y, z: e.z, kind: 'enemy' } } }
}
const count = (B, b) => { let n = 0; for (const k in b.mem) if (b.mem[k].s === 1 && B.now - b.mem[k].t < 5 && b.mem[k].st !== 1) n++; return n }

// ---- Cover: a place near me with something solid between me and there
const C = []
export function coverFrom(B, b, a, x, z, r, away, m) {
  C.length = 0; const L = B.world.cover(a.x, a.z, r, C) || C; const dx = x - a.x, dz = z - a.z, D = hyp(dx, dz) || 1, not = m ? [] : null; for (let turn = 0; turn < 4; turn++) { let top = null, v = -1
  for (let i = 0; i < L.length && i < 60; i++) {
    const c = L[i]; if (Math.abs(c.y - a.y) > 1.6) continue; const ex = x - c.x, ez = z - c.z, e = hyp(ex, ez) || 1, f = (c.nx * ex + c.nz * ez) / e; if (f < .62 || e < 5) continue; const d = hyp(c.x - a.x, c.z - a.z); if (B.zoneOut(c.x, c.z, 0)) continue; let taken = false; for (const o of B.squadOf(b)) if (o !== b && o.cov && hyp(o.cov.x - c.x, o.cov.z - c.z) < 1.4) taken = true; if (taken) continue
    const s = f * 1.4 - d * .12 + (away ? clamp((e - D) * .07, -.6, .8) : -Math.abs(e - D) * .02) + (c.h < 1.45 ? .15 : .05) + B.rng.next() * .2; if (s > v && !(not && (not.includes(c) || b.badC && B.now - b.badC.t < 8 && hyp(b.badC.x - c.x, b.badC.z - c.z) < 1.5))) { v = s; top = c }
  }
  if (top && m && turn < 3 && B.combat.clear(m.x, m.y + (m.h || 1.6), m.z, top.x, top.y + (top.h < 1.45 ? .8 : 1.5), top.z)) { not.push(top); continue } if (top && m && turn === 3) return null
  return top && { x: top.x, y: top.y, z: top.z, nx: top.nx, nz: top.nz, h: top.h, px: top.px, pz: top.pz } } return null
}

// ---- Fighting
export function fight(B, b, a, id) {
  const { now, rng } = B, m = b.mem[id], d = hyp(m.x - a.x, m.z - a.z), v = vital(a), gun = a.guns[a.slot], N = b.nerve * (1 - .35 * B.care)
  if (b.tgt !== id) { b.tgt = id; b.tacT = 0 } if (b.mode !== 'fight') { b.mode = 'fight'; b.since = now; b.tacT = 0; b.use = null } b.look = null
  const w = best(B, b, a, d); if (w !== a.slot && a.hand !== 'swap' && (!gun || gun.mag === 0 || !m.v || d > 9 || fit(B, a, a.guns[w], d) > 2.4 * fit(B, a, gun, d))) b.slot = w
  if (now < b.tacT && !(m.v && (b.tac === 'search' || b.tac === 'hold')) && !(v < 55 && b.tac !== 'break' && d > 5 && N < .8)) return
  const weak = 52 + 75 * (1 - N), mates = B.squadOf(b).filter(q => { const c = B.actOf(q); return q !== b && c.state === 'alive' && dist(c, a) < 32 }).length, crack = m.hurt > 130 || now - (m.crack ?? -99) < 5 || m.st === 1, range = reach(B, a), foes = count(B, b), pick = (t, s) => { b.tac = t; b.tacT = now + s; if (t !== 'cover') b.cov = null }, s = 1.4 + rng.next() * 2.2
  if (!armed(B, a)) { if (d < 3.4 && N > .3) return pick('close', .5); b.why = 'no gun, running'; return flee(B, b, a, m, 2.5) }
  if (a.state === 'duel') { b.why = 'one against one'; return m.v ? pick(d < 8 ? 'close' : rng.next() < .45 && cover(B, b, a, m, 7) ? 'cover' : 'strafe', s) : pick('search', 1.2) }
  // Hurt, or too many: behind something, patch up, look again after two or three seconds. Nobody hides for ever.
  if (now > (b.gritT || 0) && (b.tac === 'break' && b.hidT > 0 || v < weak && d > 5 && !(crack && N > .45) && (m.v || now - m.t < 2.5) || foes > mates + 2 && N < .75 && d > 14)) {
    if (b.tac === 'break' && b.hidT > 0) { const t = now - b.hidT, plate = a.armor <= 100 && a.plates > 0; if (!(m.v && d < 9) && (a.hand === 'plate' || a.reloadT > 0 || t < (plate ? 6 : 1.6 + 1.3 * b.patience))) { b.why = plate ? 'plates behind cover' : 'catching his breath'; b.tacT = now + .25; return } b.gritT = now + 5 + rng.next() * 5; b.hidT = 0; if (b.cov && gun) { b.why = 'looking again'; b.outT = 0; b.out = 0; return pick('cover', 2 + rng.next() * 2) } }
    else { b.why = v < weak ? 'hurt, breaking off' : 'too many of them'; return flee(B, b, a, m, 3 + rng.next() * 1.5) }
  }
  // A strike on people in a house or sticking together, where I know of them. Everybody hears it coming.
  if (a.items.strike && a.state === 'alive' && !b.call && d > 20 && d < 130 && now > (b.callT || 0) && m.s !== 2 && now - m.t < 7) {
    b.callT = now + 2; let n = 0; for (const k in b.mem) { const q = b.mem[k]; if (q.st !== 1 && now - q.t < 8 && hyp(q.x - m.x, q.z - m.z) < 12) n++ }
    const house = B.world.housesAt(m.x, m.z).some(h => hyp(h.x - m.x, h.z - m.z) < 9), p = (n > 1 || house) && rng.next() < .8 && B.squadOf(b).every(q => hyp(B.actOf(q).x - m.x, B.actOf(q).z - m.z) > 20) && spot(B, a, m)
    if (p) { b.call = p; b.why = 'calling a strike'; return pick(b.cov ? 'cover' : 'hold', 1.8) }
  }
  if (!m.v) {
    const age = now - m.t; if (age < .9 + b.patience) { b.why = 'waiting for him to show'; if (!b.cov && d > 9 && cover(B, b, a, m, 7)) return pick('cover', 1.6); return pick('hold', .5) }
    if (crack && N > .25 || rng.next() < N * .75 + (b.habit === 'rusher' ? .3 : 0) || d < 9) { b.why = crack ? 'pushing a weak one' : 'going to look'; return pick('search', 2.4) }
    if (d > 10 && d < 30 && a.grenades > 0 && now > b.nadeT && rng.next() < .5 + .3 * b.skill && B.world.clear(a.x, a.y + 2.2, a.z, m.x, m.y + 3.6, m.z)) { b.nade = { x: m.x, y: m.y, z: m.z, t: now, on: 0 }; b.nadeT = now + 14 + rng.next() * 14; b.why = 'throwing a grenade'; return pick('hold', 1.4) }
    b.why = 'holding the angle'; return pick(b.cov ? 'cover' : 'hold', 1.2 + b.patience * 2)
  }
  const short = d > range * .8, close = gun && ['smg', 'shotgun'].includes(B.statsOf(gun).kind)
  if (d < 8.5) { b.why = 'close fight'; return pick('close', s * .7) }
  if (crack && N > .2 && d < 50) { b.why = 'pushing a weak one'; return pick('push', s) }
  if ((b.habit === 'rusher' || close || mates > foes) && d < 42 && rng.next() < N * .9) { b.why = 'pushing'; return pick('push', s) }
  if (short && !close) { b.why = 'too far for this gun'; return flee(B, b, a, m, 2.5) }
  const p = .35 + .4 * b.skill + .25 * b.patience; if (b.cov && dist(b.cov, a) < 1.5 && rng.next() < .75 || rng.next() < p && cover(B, b, a, m, 9 + d * .05)) { b.why = 'fighting from cover'; return pick('cover', 2.4 + rng.next() * 3) }
  b.why = 'exchanging shots'; pick('strafe', s)
}
function cover(B, b, a, m, r) { const c = coverFrom(B, b, a, m.x, m.z, r, false); if (c) { b.cov = c; b.out = 0; b.outT = B.now + .3 + B.rng.next() * .4; go(B, b, a, 'cover', c.x, c.y, c.z, .45, 1) } return !!c }
// A wall or a piece of ground I can see close to where I know him: that is where the shells are told to go.
function spot(B, a, m) {
  const d = hyp(m.x - a.x, m.z - a.z), yaw = Math.atan2(m.x - a.x, m.z - a.z), y = a.y + a.eye
  for (const up of [1.2, 3.4, 5.4, .1]) { const p = Math.atan2(m.y + up - y, d), c = Math.cos(p), h = p > -1.1 && p < .28 && B.world.ray(a.x, y, a.z, Math.sin(yaw) * c, Math.sin(p), Math.cos(yaw) * c, 200); if (h && Math.abs(h.t * c - d) < 9) return { yaw, pitch: p, t: B.now } }
  return null
}
// Away from here: only to a place that really hides him from where the other one was. Without one: keep moving and shoot back, or run when it is far.
function flee(B, b, a, m, t) {
  b.tac = 'break'; b.tacT = B.now + t; b.hidT = 0; b.open = false; const d = hyp(m.x - a.x, m.z - a.z), c = coverFrom(B, b, a, m.x, m.z, d < 12 ? 14 : 24, true, m); if (c) { b.cov = c; go(B, b, a, 'away', c.x, c.y, c.z, .5, 2); return }
  b.cov = null; if (d < 45 && armed(B, a)) { b.tac = 'strafe'; b.tacT = B.now + .7 + B.rng.next() * .6; b.gritT = B.now + 2.5; b.why = 'no cover, shooting back'; b.side ||= B.rng.next() < .5 ? -1 : 1; return }
  const w = Math.atan2(a.x - m.x, a.z - m.z) + (B.rng.next() < .5 ? -1 : 1) * (.5 + B.rng.next() * .5), x = a.x + Math.sin(w) * 16, z = a.z + Math.cos(w) * 16; go(B, b, a, 'away', x, B.world.floorAt(x, a.y + 2, z), z, 2, 2)
}

// ---- Between fights
// Somebody of mine is on the ground. With an enemy in mind only while that one cannot see me and nobody is shooting at me; the last bit of the help is finished anyway.
// Health I need to go into the storm, help and come out again; once I am helping, only enough to finish.
const stay = (B, d, a) => { const hurt = B.match.zone.dmg || 5; return 25 + hurt * (a.reviveT > 0 ? 4 - a.reviveT : 4 + d / 5 + 3) }
// The n-th nearest place at the foot of what he lies on where the use button would work, a good step apart from each other.
const FEET = { x: 0, y: 0, z: 0, state: 'alive', vehicle: null }
function foot(B, a, c, n) {
  const l = []; for (const r of [1.95, 1.5]) for (let i = 0; i < 16; i++) { const w = i / 16 * 6.283, x = FEET.x = c.x + Math.sin(w) * r, z = FEET.z = c.z + Math.cos(w) * r, y = FEET.y = B.world.floorAt(x, c.y - .9, z); if (B.combat.canHelp(FEET, c, 2.05)) l.push({ x, y, z, d: hyp(x - a.x, z - a.z) }) }
  l.sort((p, q) => p.d - q.d); let k = 0, last = null; for (const p of l) if (!last || hyp(p.x - last.x, p.z - last.z) > 1) { last = p; if (k++ === n) return p } return null
}
function rescue(B, b, a, T) {
  const { now } = B, all = B.squadOf(b); let c = null, best = 1e9
  for (const q of all) { const o = B.actOf(q); if (q === b || o.state !== 'down') continue; const d = dist(o, a); if (d > (o.bot ? 90 : 130) || B.zoneOut(o.x, o.z, 0) && (d > (o.bot ? 25 : 45) || a.hp < stay(B, d, a))) continue
    const w = b.noWay; if (w && !w.low && w.id === o.id && now - w.t < 15 && hyp(o.x - w.x, o.z - w.z) < 2 && Math.abs(o.y - w.y) < 1.2) continue // I tried: there is no way up to him
    if (a.reviveT === 0 && all.some(p => { const e = B.actOf(p); return p !== b && p !== q && e.state === 'alive' && (e.reviveT > 0 && dist(e, o) < 2.9 || p.saves === o.id && p.mode === 'revive' && dist(e, o) < d + 4) })) continue
    const s = d - (o.bot ? 0 : 40); if (s < best) { best = s; c = o } }
  if (!c) { b.saves = 0; return false } const d = dist(c, a), high = Math.abs(c.y - a.y) > 1.5, late = a.reviveT > 2.2
  if (T) { const m = b.mem[T], wait = c.bot ? .8 + (1 - b.nerve) * 1.6 : .5; const D = dist(m, a), on = !c.bot && a.reviveT > 0, dare = !c.bot && (on ? D > 6 : d < 6 ? D > 9 && now - b.hurtT > 1 : d < 20 && D > 18 && now - b.hurtT > 2) /* for the player: near him or already helping, seeing somebody is no reason to run off, being shot is */; if (d > (c.bot ? 34 : 60) || now - b.hurtT < (late ? .3 : on ? .6 : d < 6 && !c.bot ? 1 : 1.4) || !late && !dare && m.st !== 1 && now - m.t < wait) { if (a.reviveT === 0) b.saves = 0; return false } }
  if (b.saves !== c.id) { b.saves = c.id; b.helpN = 0; b.helpT = now; say(B, b, a, 'coming', { who: c.name }, .9) } if (b.mode !== 'revive') { b.mode = 'revive'; b.tac = ''; b.cov = null; b.goal = null } b.why = `helping ${c.name}`
  if (a.reviveT > 0 || d < 1.6 && !high || high && d < 2.2 && Math.abs(c.y - a.y) < 3 && B.canHelp(a, c.id)) { b.goal = null; b.use = { k: 'revive', id: c.id, x: c.x, y: c.y + .3, z: c.z, t: now }; b.still = true; return true }
  // Lying on a container or a truck: help works from right below too. Go to a place at its foot, try three, then give up for a while.
  const w = b.noWay; if (w && w.low && w.id === c.id) {
    if (hyp(c.x - w.x, c.z - w.z) > 1.2 || Math.abs(c.y - w.y) > .8) b.noWay = null
    else { const at = b.goal && b.goal.k === 'ledge' + w.n; if (at && !b.at) return true; const p = w.n < 3 ? foot(B, a, c, w.n) : null; w.n++; if (p) { b.goal = null; go(B, b, a, 'ledge' + w.n, p.x, p.y, p.z, .4, d > 6 ? 2 : 1); return true } w.low = false; w.t = now; b.saves = 0; b.goal = null; say(B, b, a, 'noway', {}, .9); return false }
  }
  // Close by, but not at him after a second: he lies behind a door leaf or a table. Try from another side.
  if (d > 3.4) { b.helpT = now; b.helpN = 0 } else if (now - b.helpT > 1.3) { b.helpT = now; b.helpN++ }
  const g = b.goal, k = b.helpN > 1 ? 'revive' + b.helpN % 4 : 'revive'; if (g && (b.at || g.k !== k || d < 5 && b.helpN < 2 && hyp(g.x - c.x, g.z - c.z) > .4)) b.goal = null
  if (b.helpN > 1) { const w = Math.atan2(a.x - c.x, a.z - c.z) + b.helpN * 2.1; go(B, b, a, k, c.x + Math.sin(w), c.y, c.z + Math.cos(w), .5, 1) } else go(B, b, a, k, c.x, c.y, c.z, 1.1, d > 5 ? 2 : 1); return true
}
export function think(B, b, a) {
  const { now, match: M, rng } = B, S = B.squads[a.squad]; const why = b.why; if (b.mode !== 'fight') b.why = ''; if (a.state === 'down') return crawl(B, b, a)
  if (a.vehicle !== null) { if (a.seat === 0 && !b.car) b.car = { p: [], i: 0, leave: 1 }; if (B.squadOf(b).some(q => q !== b && B.actOf(q).state === 'down' && dist(B.actOf(q), a) < 45)) { if (a.seat === 0) b.car.leave = 1; else press(b, 'car', a, now) } if (b.hurtT > now - 1 && vital(a) < 90 && a.seat > 0) press(b, 'car', a, now); return }
  // things that fall from the sky and roll along the floor
  for (const q of M.bombs || []) if (hyp(q.x - a.x, q.z - a.z) < 19) { const w = Math.atan2(a.x - q.x, a.z - q.z), x = q.x + Math.sin(w) * 27, z = q.z + Math.cos(w) * 27; b.mode = 'run'; b.why = 'shells coming'; return go(B, b, a, 'bomb', x, B.world.floorAt(x, a.y + 3, z), z, 2, 2) }
  for (const q of B.combat.projectiles || []) if (q.kind === 'frag' && hyp(q.x - a.x, q.z - a.z) < 6.5 && Math.abs(q.y - a.y) < 2.5 && q.t < 2.6 - (1 - b.skill) * 1.2) { const w = Math.atan2(a.x - q.x, a.z - q.z), x = a.x + Math.sin(w) * 9, z = a.z + Math.cos(w) * 9; b.why = 'grenade!'; b.tac = 'break'; b.tacT = now + 1.2; return go(B, b, a, 'bomb', x, B.world.floorAt(x, a.y + 1, z), z, 1.5, 2) }
  const T = target(B, b, a); if (T && rescue(B, b, a, T)) return; if (T) return fight(B, b, a, T)
  if (b.mode === 'fight') { b.mode = ''; b.tac = ''; b.tgt = 0; b.cov = null; halt(b); b.since = now; if (b.calm < 12) say(B, b, a, 'clear', {}, .3) }
  if (a.state === 'duel') { const A = B.world.duelArena; b.why = 'looking for the other one'; const n = b.noise[b.noise.length - 1]; if (n && now - n.t < 4) return go(B, b, a, 'hunt', n.x, a.y, n.z, 2.5, 1); if (!b.goal || b.at) { const w = rng.next() * 6.283, r = 3 + rng.next() * 7; go(B, b, a, 'arena', A.x + Math.sin(w) * r, A.y, A.z + Math.cos(w) * r, 1.2, 1) } return }
  const out = B.zoneOut(a.x, a.z, 0), Z = M.zone, lead = B.leader(a.squad), L = lead !== a ? lead : null, mine = !!L && a.squad === B.hero && !L.bot && L.state === 'alive' // mine: one of the player's three
  if (out && rescue(B, b, a, 0)) return
  if (out) { b.why = 'out of the storm'; b.mode = 'run'; return inside(B, b, a, 2) }
  if (vital(a) > 60 && rescue(B, b, a, 0)) return
  if (patch(B, b, a)) return
  if (rescue(B, b, a, 0)) return
  b.saves = 0; if (b.holdT > now && b.goal && !b.at) { b.why = why; return } // made up his mind (see go)
  // the zone: how long is the way, how long is there time. The patient go early, the greedy cut it fine and sometimes too fine
  if (Z.on) { const far = hyp(a.x - Z.nx, a.z - Z.nz) - Z.nr; if (far > (b.mode === 'rotate' ? -14 : -4)) { const need = (far + 8) / 5.3 * 1.25, left = Z.moving ? Math.max(0, Z.t * .55) : Z.t, spare = left - need; if (spare < mix(6, 48, b.patience) * (1 - b.greed * .7) + (L ? 6 : 0) && !mine || spare < 3 || Z.moving && !mine) { b.mode = 'rotate'; b.why = spare < 0 ? 'late for the zone' : 'moving with the zone'; if (spare > 5 && now - Z.said > 40) { Z.said = now } if (!L) say(B, b, a, 'rot', { n: Math.round(left) }, .3); say(B, b, a, 'zone', {}, .05); if (!L && (S.drive || far > 45) && ride(B, b, a, S, far > 45)) return; return inside(B, b, a, spare < 10 ? 2 : 2) } } }
  if (!armed(B, a) && (b.item && grab(B, b, a) || find(B, b, a) || loot(B, b, a, S, null))) return
  // stay with the others
  const near = a.squad === B.hero && L && !L.bot ? 19 : 30
  if (L && L.state !== 'down') { const d = dist(L, a); if (S.car >= 0 && L.vehicle !== null && join(B, b, a, L)) return; if (d > near || Math.abs(L.y - a.y) > 5 && d < 14 && a.squad === B.hero) { b.mode = 'follow'; b.why = `with ${L.name}`; const i = a.id % 4, w = L.yaw + 2.2 + i * .9, x = L.x + Math.sin(w) * (3 + i), z = L.z + Math.cos(w) * (3 + i); return go(B, b, a, 'follow', x, L.y, z, 4 + i, d > near + 12 || L.act === 'sprint' ? 2 : 1) } }
  if (b.item && grab(B, b, a)) return
  if (find(B, b, a)) return
  const g = b.geared = ready(B, a), t = now - (S.down ?? now)
  if (b.busyT > now && b.goal && !b.at) return // still on the way
  // shop: when there is something worth it and the way is short
  if (shop(B, b, a, S)) return
  if (g < .62 + b.greed * .25 && t < 170 + b.greed * 120 && loot(B, b, a, S, L)) return
  if (L) { if (b.greed > .3 && g < .95 && loot(B, b, a, S, L)) return; return guard(B, b, a, L) }
  if (contract(B, b, a, S)) return
  roam(B, b, a, S, g)
}
export function press(b, k, o, now) { b.use = { k, id: o.id, x: o.x, y: (o.y ?? 0) + .3, z: o.z, t: now } }
// How well equipped, 0 to 1.
export function ready(B, a) { let g = 0, am = 0; for (const q of a.guns) if (q) { const s = B.statsOf(q); g += B.worth(q) / 100 * .5; am += Math.min(1, (a.ammo[s.ammo] || 0) / (s.mag * 3)) * .5 } return clamp(Math.min(1, g) * .5 + am * .15 + a.armor / 150 * .2 + a.plates / 5 * .15, 0, 1) }
// Plates and patience behind something solid.
function patch(B, b, a) {
  if (b.calm < 1.1) return false; const need = a.armor <= 100 && a.plates > 0, hurt = a.hp < 72 && b.calm < 9; if (!need && !hurt) return false; if (need && a.armor > 0 && b.calm > 20 && b.goal && !b.at && b.goal.run === 2) return false
  b.mode = 'patch'; b.why = need ? 'putting plates on' : 'catching his breath'; if (need) b.plateT = B.now + .5; let n = null; for (const k in b.mem) if (!n || b.mem[k].t > n.t) n = b.mem[k]
  if (n && B.now - n.t < 15 && !b.cov) { const c = coverFrom(B, b, a, n.x, n.z, 9, true); b.cov = c || { x: a.x, y: a.y, z: a.z, h: 9, none: 1 }; if (c) go(B, b, a, 'away', c.x, c.y, c.z, .5, 1); else { const w = Math.atan2(a.x - n.x, a.z - n.z) + (B.rng.next() - .5) * 1.6, x = a.x + Math.sin(w) * 14, z = a.z + Math.cos(w) * 14; go(B, b, a, 'away', x, B.world.floorAt(x, a.y + 2, z), z, 1.5, 1) } } else if (!b.cov) halt(b); b.low = !!b.cov && !b.cov.none && (b.at || !b.goal); return true
}
// Inside the next circle: a building or something to stand behind, not the open middle.
export function inside(B, b, a, run) {
  const Z = B.match.zone, g = b.goal; if (g && g.k === 'zone' && !b.at && hyp(g.x - Z.nx, g.z - Z.nz) < Z.nr + 1) { g.run = run; return }
  const S = B.squads[a.squad], L = B.leader(a.squad), r = B.rng; if (L !== a && L.bot && B.mindOf(L).goal?.k === 'zone' && dist(L, a) < 60) { const q = B.mindOf(L).goal, w = r.next() * 6.283; return go(B, b, a, 'zone', q.x + Math.sin(w) * 4, q.y, q.z + Math.cos(w) * 4, 3.5, run) }
  let top = null, v = -1e9; const H = B.world.buildings; if (Z.nr > 9) for (let i = 0; i < H.length; i++) { const h = H[i], e = hyp(h.x - Z.nx, h.z - Z.nz); if (e > Z.nr - 6 || !h.doors.length) continue; const s = -hyp(h.x - a.x, h.z - a.z) * (1 - .4 * b.patience) - e * .2 * b.patience + r.next() * 26; if (s > v) { v = s; top = h } }
  if (top && r.next() < .4 + .5 * b.patience) { const R = top.rooms.length ? r.pick(top.rooms) : top.doors[0]; return go(B, b, a, 'zone', R.x, R.y, R.z, 1.5, run) }
  for (let i = 0; i < 12; i++) { const w = Math.atan2(a.x - Z.nx, a.z - Z.nz) + (r.next() - .5) * (i < 5 ? 1.1 : 6), q = Z.nr * (.25 + .6 * r.next()), x = Z.nx + Math.sin(w) * q, z = Z.nz + Math.cos(w) * q, y = B.world.floorAt(x, B.world.height(x, z) + 1.5, z); if (y > B.world.water + .3 && !isBad(B, b, 'zone', x, z)) return go(B, b, a, 'zone', x, y, z, Math.min(3, .5 + Z.nr * .2), run) }
  go(B, b, a, 'zone', Z.nx, B.world.floorAt(Z.nx, B.world.height(Z.nx, Z.nz) + 1.5, Z.nz), Z.nz, 2, run)
}

// ---- Things on the floor
export const dry = (B, a, g) => g.mag + (a.ammo[B.statsOf(g).ammo] || 0) <= 0
export function gunValue(B, b, g, a) { const s = B.statsOf(g), H = B.HABITS[b.habit].kinds; return B.worth(g) * (H[s.kind] ?? 1) * (a && dry(B, a, g) ? .15 : 1) }
const FAR = { sniper: 1, marksman: 1, lmg: 1 }, NEAR = { smg: 1, shotgun: 1, pistol: 1 }
// What this thing is worth to me, seconds of walking so to say.
export function value(B, b, a, o) {
  if (o.kind === 'gun') { const k = B.statsOf(o.item), v = gunValue(B, b, o.item, a), [p, q] = a.guns; if (o.item.mag + (a.ammo[k.ammo] || 0) <= 0 && (p || q)) return 0; if (!p || !q) { const w = p || q; return !w ? 60 + v * .2 : w.id === o.item.id ? (o.item.rarity > w.rarity ? 14 * (o.item.rarity - w.rarity) : 0) : 22 + v * .2 } if ((b.had?.[o.item.id + o.item.rarity] ?? -999) > B.now - 120) return 0; if (p.id === o.item.id || q.id === o.item.id) { const w = p.id === o.item.id ? p : q; if (dry(B, a, w) && o.item.mag > 0) return 40; return o.item.rarity > w.rarity ? 14 * (o.item.rarity - w.rarity) : 0 }
    const vp = gunValue(B, b, p, a), vq = gunValue(B, b, q, a), worse = vp < vq ? p : q, other = worse === p ? q : p, ks = B.statsOf(other).kind, twin = ks === k.kind ? .62 : FAR[ks] && NEAR[k.kind] || NEAR[ks] && FAR[k.kind] || ks === 'ar' || k.kind === 'ar' ? 1.12 : .8, was = B.statsOf(worse).kind === ks ? .62 : 1; const up = v * twin - Math.min(vp, vq) * was; return up > 9 ? up * .9 : 0 }
  if (o.kind === 'item') return a.items[o.item] ? 0 : 30
  if (o.kind === 'plate') return a.plates < 5 ? (a.armor < 100 ? 40 : 20) : 0; if (o.kind === 'grenade') return a.grenades < 3 ? 7 : 0; if (o.kind === 'cash') return 5 + b.greed * 12
  if (o.kind === 'ammo') { for (const g of a.guns) if (g) { const s = B.statsOf(g); if (s.ammo === o.item) { const have = a.ammo[o.item] || 0; return have < s.mag * 2 ? 34 : have < s.mag * 5 ? 13 : 0 } } return 0 } return 0
}
// Look around the room: what lies here that I want?
function find(B, b, a) {
  const l = B.match.lootNear(a.x, a.z, 12); let top = null, v = 1.2; for (let i = 0; i < l.length; i++) { const o = l[i]; if (o.taken || Math.abs(o.y - a.y) > 1.7 || b.bad['i' + o.id] > B.now - 60) continue; const q = value(B, b, a, o); if (q <= 0) continue; const d = hyp(o.x - a.x, o.z - a.z), s = q / (d + 2.5); if (s > v) { v = s; top = o } }
  for (const c of B.crates) { if (c.open || c.air || Math.abs(c.y - a.y) > 1.8) continue; const d = hyp(c.x - a.x, c.z - a.z); if (d > 22 || b.bad['i' + c.id] > B.now - 60) continue; const s = (c.tier === 4 ? 110 : 48) / (d + 2.5); if (s > v) { v = s; top = c } }
  if (!top || !B.world.clear(a.x, a.y + 1.4, a.z, top.x, top.y + .35, top.z) && hyp(top.x - a.x, top.z - a.z) > 3) return false
  b.item = top.id; b.itemT = B.now; b.itemC = top.tier !== undefined ? 1 : 0; return grab(B, b, a)
}
function grab(B, b, a) {
  const o = b.itemC ? B.crates.find(c => c.id === b.item) : B.itemNear(a, b.item); if (!o || o.taken || o.open || B.now - b.itemT > 9 || !b.itemC && value(B, b, a, o) <= 0) { if (o && B.now - b.itemT > 9) b.bad['i' + b.item] = B.now; b.item = 0; if (b.goal?.k === 'item') halt(b); return false }
  b.mode = 'loot'; const d = hyp(o.x - a.x, o.z - a.z), walk = !b.itemC && o.kind !== 'gun' && o.kind !== 'item'; b.why = b.itemC ? 'opening a crate' : o.kind === 'gun' ? `picking up a ${o.item.id}` : `picking up ${o.kind === 'item' ? o.item : o.kind}`
  if (walk || d > 1.5) go(B, b, a, 'item', o.x, o.y, o.z, walk ? .5 : 1.25, 1); if (!walk && d < 1.7) { if (!b.itemC && o.kind === 'gun' && a.guns[0] && a.guns[1]) { const i = gunValue(B, b, a.guns[0], a) < gunValue(B, b, a.guns[1], a) ? 0 : 1; if (a.slot !== i && a.guns[0].id !== o.item.id && a.guns[1].id !== o.item.id) { b.slot = i; b.look = { x: o.x, y: o.y, z: o.z }; b.lookT = B.now + .5; return true } } b.use = { k: b.itemC ? 'crate' : o.kind, id: o.id, x: o.x, y: o.y + .15, z: o.z, t: B.now } } return true
}
// The next place to search. Everybody knows where such things lie; nobody knows what is left.
function loot(B, b, a, S, L) {
  const L0 = B.leader(a.squad)
  const P = B.world.lootSpots; b.why = 'looting'
  if (b.goal && b.goal.k === 'spot' && !b.at) { const g = b.goal, d = hyp(g.x - a.x, g.z - a.z); if (d > 4.6 || Math.abs(g.y - a.y) > 1.5 || !B.world.clear(a.x, a.y + a.eye, a.z, g.x, g.y + .3, g.z)) { b.mode = 'loot'; return true } S.seen[b.spot] = 1; b.spot = -1; b.goal = null } // one look is enough to see that there is nothing
  if (b.goal?.k === 'spot' && b.at) { S.seen[b.spot] = 1; b.spot = -1; if (B.rng.next() < b.wander * .5) { b.goal = null; b.busyT = 0; b.look = { x: a.x + (B.rng.next() - .5) * 9, y: a.y + 1.2, z: a.z + (B.rng.next() - .5) * 9 }; b.lookT = B.now + .5 + B.rng.next(); b.pauseT = b.lookT; return true } }
  const poor = !armed(B, a), mine = L0 && L0.id === 1 && !L0.bot, cx = poor && !mine ? a.x : L || mine ? (L || L0).x : S.x ?? a.x, cz = poor && !mine ? a.z : L || mine ? (L || L0).z : S.z ?? a.z, room = poor ? mine ? 48 : 170 : L ? (a.squad === B.hero && !L.bot ? 17 : 27) : 75; let top = -1, v = 1e9
  for (let i = 0; i < P.length; i++) { if (S.seen[i]) continue; const p = P[i], dx = p.x - a.x, dz = p.z - a.z, d = Math.abs(dx) + Math.abs(dz); if (d > (poor ? 210 : 95)) continue; if (hyp(p.x - cx, p.z - cz) > room) continue; if (B.zoneOut(p.x, p.z, 1) && B.match.zone.on && B.match.zone.t < 45) continue; let s = hyp(dx, dz) + Math.abs(p.y - a.y) * 5 + B.rng.next() * 7 - (p.tier || 1) * 2.5; for (const o of B.squadOf(b)) if (o !== b && o.spot >= 0 && (o.spot === i || hyp(P[o.spot].x - p.x, P[o.spot].z - p.z) < 4)) s += 14; if (s < v && !isBad(B, b, 'spot', p.x, p.z)) { v = s; top = i } }
  if (top < 0) return false; b.spot = top; b.mode = 'loot'; b.why = 'looting'; const p = P[top]; go(B, b, a, 'spot', p.x, p.y, p.z, 1.1, v > 22 || !a.guns[0] && !a.guns[1] && v > 9 ? 2 : 1); return true
}
// Buying: bring a mate back first, then what is missing.
function shop(B, b, a, S) {
  if (a.cash < B.match.PRICES.plates || B.now < (b.shopT || 0)) return false; const P = B.match.PRICES, M = B.match, out = M.mateOut?.(a), want = out && a.cash >= P.mate ? 'mate' : a.cash >= P.gear && b.geared < .72 ? 'gear' : a.plates < 2 && a.cash >= P.plates && a.armor + a.plates * 50 < 200 ? 'plates' : !a.items.selfrevive && a.cash >= P.selfrevive + 300 && b.nerve < .7 ? 'selfrevive' : !a.items.strike && a.cash >= P.strike + 500 && b.nerve > .55 ? 'strike' : null
  if (!want) { b.shopT = B.now + 4; return false } let s = null, d = want === 'mate' ? 230 : 95; for (const q of M.stations) { const e = hyp(q.x - a.x, q.z - a.z); if (e < d && !B.zoneOut(q.x, q.z, 1)) { d = e; s = q } } if (!s) { b.shopT = B.now + 6; return false }
  b.mode = 'shop'; b.why = want === 'mate' ? 'buying a mate back' : 'going to a buy station'; if (d < 2.9) { if (B.now > (b.buyT || 0)) { b.buyT = B.now + .8 + B.rng.next() * .8; b.look = { x: s.x, y: s.y + 1.1, z: s.z }; b.lookT = b.buyT; if (b.buying === want) { M.buy(a, want); b.buying = '' } else b.buying = want } return true } go(B, b, a, 'shop', s.x + Math.sin(s.ry || 0) * 1.5, s.y, s.z + Math.cos(s.ry || 0) * 1.5, 1.6, 2); return true
}
function contract(B, b, a, S) {
  const M = B.match, k = M.contractOf(a.squad); if (k) { let g = null, d = 1e9; for (const q of k.goals || []) if (!q.done) { const e = hyp(q.x - a.x, q.z - a.z); if (e < d) { d = e; g = q } } if (!g || B.zoneOut(g.x, g.z, 1)) return false; b.mode = 'job'; b.why = k.kind === 'hunt' ? 'hunting a squad' : k.kind === 'crates' ? 'on a crate job' : 'scouting'; if (k.kind === 'scout' && d < 7) { hold(B, b, a); return true } if (k.kind === 'hunt' && d < 14) return false; go(B, b, a, 'job', g.x, B.floor(g), g.z, k.kind === 'scout' ? 4 : 2.2, d > 25 ? 2 : 1); if (k.kind === 'crates' && d < 2.4) { b.item = g.crate; b.itemC = 1; b.itemT = B.now } return true }
  if (B.now < (b.jobT || 0)) return false; b.jobT = B.now + 7; if (B.rng.next() > .25 + b.greed * .5 + (b.habit === 'looter' ? .3 : 0)) return false
  let top = null, d = 85; for (const q of M.contracts) { if (q.state !== 'open' || q.kind === 'hunt' && b.nerve < .55 || B.zoneOut(q.x, q.z, 1)) continue; const e = hyp(q.x - a.x, q.z - a.z); if (e < d) { d = e; top = q } } if (!top) return false; b.mode = 'job'; b.why = 'fetching a contract'; b.jobT = 0; if (d < 1.8) press(b, 'contract', top, B.now); else go(B, b, a, 'contract', top.x, top.y, top.z, 1.4, d > 20 ? 2 : 1); b.busyT = 0; return true
}
// Nobody to fight, nothing to fetch: hold a house, go where the shooting is, or go to the next place.
function roam(B, b, a, S, g) {
  const { now, rng } = B, Z = B.match.zone, needy = B.squadOf(b).some(o => { const c = B.actOf(o); return c.state === 'alive' && (!armed(B, c) || c.armor < 50 && !c.plates) }); if (needy && S.plan === 'hold' && now > S.planT - 30) S.plan = null; if (S.plan && now < S.planT && !(b.goal?.k === 'roam' && b.at && S.plan !== 'hold')) { if (S.plan === 'hold') { if (b.goal && !b.at) return; b.why = 'holding a house'; return hold(B, b, a) } if (b.goal && !b.at) return }
  const end = now > 430, late = end ? 0 : Math.max(0, B.care); S.planT = now + (end ? 9 + rng.next() * 9 : 25 + rng.next() * 25 + b.patience * 35); const n = b.noise.filter(q => q.k === 'shot' && now - q.t < (end ? 14 : 9) && (end || q.c > 1)).sort((p, q) => hyp(p.x - a.x, p.z - a.z) - hyp(q.x - a.x, q.z - a.z))[0]
  if (n && g > (end ? .35 : .5) && hyp(n.x - a.x, n.z - a.z) < (end ? 230 : 60 + 130 * b.nerve) && rng.next() < (end ? .5 + .45 * b.nerve : b.nerve * (.85 - .7 * late))) { S.plan = 'third'; b.mode = 'hunt'; b.why = 'going where the shooting is'; const d = hyp(n.x - a.x, n.z - a.z), q = Math.max(0, d - 16) / d; const x = a.x + (n.x - a.x) * q, z = a.z + (n.z - a.z) * q; return go(B, b, a, 'roam', x, B.floor({ x, z, y: n.y }), z, 4, d > 50 ? 2 : 1) }
  if (!needy && rng.next() < (end ? .1 + b.patience * .3 : .2 + b.patience * .65 + late * .6)) { let top = null, v = -1e9; for (const h of B.world.buildings) { const e = hyp(h.x - Z.nx, h.z - Z.nz); if (Z.on && e > Z.nr - 4 || !h.windows?.length) continue; const s = -hyp(h.x - a.x, h.z - a.z) + h.floors * 5 * b.patience + rng.next() * 40; if (s > v) { v = s; top = h } } if (top) { S.plan = 'hold'; S.planT += end ? 4 : 25 * b.patience + 35 * late; b.mode = 'hold'; b.why = 'taking a house'; const up = top.windows.filter(w => w.y > top.y + 2), w = rng.pick(up.length && rng.next() < .7 ? up : top.windows); b.win = { x: w.x, y: w.y, z: w.z, nx: w.nx, nz: w.nz }; S.x = top.x; S.z = top.z; say(B, b, a, 'camp', {}, .15); return go(B, b, a, 'roam', w.x, w.y, w.z, .8, hyp(w.x - a.x, w.z - a.z) > 40 ? 2 : 1) } }
  // Late on nobody waits for the last circle: from house to house, not twice into the same one.
  if (end && rng.next() < .75) { S.swept ??= []; let top = null, v = 1e9; for (const h of B.world.buildings) { const d = hyp(h.x - a.x, h.z - a.z); if (Z.on && hyp(h.x - Z.nx, h.z - Z.nz) > Z.nr - 2 || !h.doors.length || S.swept.includes(h.id)) continue; const q = d + rng.next() * 25; if (q < v) { v = q; top = h } } if (top) { S.swept.push(top.id); if (S.swept.length > 5) S.swept.shift(); S.plan = 'move'; b.mode = 'hunt'; b.why = 'searching the houses'; const R = top.rooms.length ? rng.pick(top.rooms) : top.doors[0]; S.x = R.x; S.z = R.z; return go(B, b, a, 'roam', R.x, R.y, R.z, 2, v > 35 ? 2 : 1) } }
  S.plan = 'move'; b.mode = 'roam'; b.why = 'moving on'; const P = B.world.pois.filter(p => (!Z.on || hyp(p.x - Z.nx, p.z - Z.nz) < Z.nr + 5) && hyp(p.x - a.x, p.z - a.z) > 30); let x, z; if (P.length && rng.next() < .7) { const p = rng.pick(P), w = rng.next() * 6.283, r = p.r * .6 * rng.next(); x = p.x + Math.sin(w) * r; z = p.z + Math.cos(w) * r; if (Z.on && hyp(x - Z.nx, z - Z.nz) > Z.nr) { x = mix(x, Z.nx, .5); z = mix(z, Z.nz, .5) } } else { const w = rng.next() * 6.283, r = Math.min(Z.on ? Z.nr * .8 : 120, 25 + rng.next() * 70); x = Z.on ? Z.nx + Math.sin(w) * r : a.x + Math.sin(w) * r; z = Z.on ? Z.nz + Math.cos(w) * r : a.z + Math.cos(w) * r }
  if (B.world.height(x, z) < B.world.water + .4) { S.planT = now + 1; return } S.x = x; S.z = z; S.drive = hyp(x - a.x, z - a.z) > 105; if (S.drive && ride(B, b, a, S)) return; go(B, b, a, 'roam', x, B.floor({ x, z, y: B.world.height(x, z) }), z, 5, 2)
}
// Stand somewhere sensible and look out.
export function hold(B, b, a) {
  const { now, rng } = B; if (now < b.lookT && b.look) return; const w = b.win && dist(b.win, a) < 2.5 ? Math.atan2(b.win.nx, b.win.nz) + (rng.next() - .5) * 1.5 : rng.next() * 6.283, n = b.noise[b.noise.length - 1], q = n && now - n.t < 5 ? Math.atan2(n.x - a.x, n.z - a.z) : w; b.look = { x: a.x + Math.sin(q) * 30, y: a.y + 1.2, z: a.z + Math.cos(q) * 30 }; b.lookT = now + 1.2 + rng.next() * 3.4; b.low = rng.next() < b.patience * .5
}
// Beside the leader: a place of his own a few steps off, looking another way.
function guard(B, b, a, L) {
  b.mode = 'guard'; b.why = `covering ${L.name}`; const S = B.squads[a.squad]; if ((L.vx ** 2 + L.vz ** 2 > 4 && dist(L, a) > 9) || B.now > (b.postT || 0)) { b.postT = B.now + 7 + B.rng.next() * 9; const w = L.yaw + (a.id % 3 - 1) * 1.9 + (B.rng.next() - .5), r = 4 + B.rng.next() * 6, x = L.x + Math.sin(w) * r, z = L.z + Math.cos(w) * r; return go(B, b, a, 'post', x, L.y, z, 1.5, L.act === 'sprint' ? 2 : 1) } if (!b.goal || b.at) hold(B, b, a)
}
function crawl(B, b, a) {
  b.mode = 'down'; b.tgt = 0; b.saves = 0; if (a.items.selfrevive) { b.why = 'getting himself up'; b.use = { k: 'selfrevive', id: a.id, x: a.x, y: a.y, z: a.z, t: B.now }; b.still = true; return halt(b) } b.why = 'crawling away'; let q = null, d = 60; for (const o of B.squadOf(b)) { const c = B.actOf(o); if (c !== a && c.state === 'alive' && dist(c, a) < d) { d = dist(c, a); q = c } }
  if (q && d < 9 && B.mindOf(q).saves === a.id) return halt(b); if (q && d > 2.5) return go(B, b, a, 'crawl', q.x, q.y, q.z, 1.8, 0); if (q) return halt(b); let n = null; for (const k in b.mem) if (!n || b.mem[k].t > n.t) n = b.mem[k]; if (n && !b.goal) { const c = coverFrom(B, b, a, n.x, n.z, 10, true); if (c) go(B, b, a, 'crawl', c.x, c.y, c.z, .6, 0) }
}
// ---- Cars
// far: the next circle is a long way off, then everybody takes a car, not only those who like driving.
function ride(B, b, a, S, far) {
  if (B.now < b.rideT || !far && b.habit !== 'driver' && b.greed + b.nerve < .85) return false; let v = null, d = far ? 85 : 48; for (const c of B.combat.vehicles) { if (c.dead || c.hp !== undefined && c.hp < 200 || c.seats.some(s => s >= 0)) continue; const e = hyp(c.x - a.x, c.z - a.z); if (e < d) { d = e; v = c } } if (!v) { b.rideT = B.now + 10; return false }
  const to = S.plan === 'move' && S.x !== undefined && !B.zoneOut(S.x, S.z, 1) ? { x: S.x, z: S.z } : { x: B.match.zone.nx, z: B.match.zone.nz }, p = drivePath(B.net, v, to); if (!p || p.length < 12) { b.rideT = B.now + 20; return false }
  b.mode = 'car'; b.why = 'taking a car'; b.busyT = 0; if (d < 2.9) { b.car = { p, i: 0 }; S.car = v.id; say(B, b, a, 'car', { place: B.placeOf(to.x, to.z) }, .5); press(b, 'vehicle', v, B.now); b.rideT = B.now + 1 } else go(B, b, a, 'car', v.x, v.y, v.z, 2.6, 2); return true
}
function join(B, b, a, L) { const v = B.combat.vehicles[L.vehicle], d = v && hyp(v.x - a.x, v.z - a.z); if (!v || d > 22 || Math.abs(v.u) > 3 || v.seats.every(s => s >= 0)) return false; b.mode = 'car'; b.why = 'getting in'; if (d < 2.9) press(b, 'vehicle', v, B.now); else go(B, b, a, 'car', v.x, v.y, v.z, 2.4, 2); return true }
