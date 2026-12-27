// Small stand-ins, so the rules of the match can be tested without the real fighting, thinking and island.
import { makeWorld as bare } from '../src/stub/world.js'
import { GUNS, makeGun, gunStats } from '../src/combat/guns.js'
import { Rng } from '../src/core/rng.js'
export function fakeWorld(seed = 1) {
  const w = bare(), r = new Rng(seed), S = 640; Object.assign(w, { size: S, seed, water: -5, solids: [] })
  w.ray = (ox, oy, oz, dx, dy, dz, max = 1e3) => dy < 0 && -oy / dy <= max ? { t: -oy / dy, nx: 0, ny: 1, nz: 0, mat: 'grass', solid: null } : null; w.floorAt = () => 0; w.near = () => []
  w.pois = [['Harbour', 120, 60, 90], ['Yard', -150, -100, 70], ['Village', -90, 160, 60], ['Mill', 160, -170, 40], ['Pier', 10, -20, 40]].map(([name, x, z, r]) => ({ name, x, z, r }))
  w.lootSpots = []; for (const p of w.pois) for (let i = 0; i < p.r; i++) { const a = r.next() * 6.283, d = Math.sqrt(r.next()) * p.r; w.lootSpots.push({ x: p.x + Math.sin(a) * d, y: 0, z: p.z + Math.cos(a) * d, tier: r.next() < .2 ? 3 : r.next() < .4 ? 2 : 1 }) }
  w.buySpots = w.pois.map(p => ({ x: p.x + 12, y: 0, z: p.z - 9, ry: 0 }))
  w.doors = [{ id: 1, x: 100, y: 0, z: 60, ry: 0, open: false }]; w.toggleDoor = id => { const d = w.doors.find(d => d.id === id); d.open = !d.open }
  w.save = () => ({ open: w.doors.filter(d => d.open).map(d => d.id) }); w.load = d => { for (const o of w.doors) o.open = (d.open || []).includes(o.id) }
  w.duelArena = { x: 0, y: 0, z: 900, spawns: [{ x: -8, y: 0, z: 900, yaw: Math.PI / 2 }, { x: 8, y: 0, z: 900, yaw: -Math.PI / 2 }] }
  return w
}
export class FakeCombat {
  constructor(world, actors, events, rng) { Object.assign(this, { world, actors, events, rng, vehicles: [], projectiles: [], cool: actors.map(() => 0) }) }
  canHelp(a, b, far = 2.1) { return Math.hypot(a.x - b.x, a.z - b.z) < far && Math.abs(a.y - b.y) < 1.6 }
  save() { return { cool: this.cool } } load(d) { this.cool = d.cool }
  hurt(a, n, by, info = {}) {
    if (!['alive', 'down', 'duel'].includes(a.state)) return; const arm = info.storm ? 0 : Math.min(a.armor, n); a.armor -= arm; a.hp -= n - arm; this.events.emit('hit', { id: a.id, by: by ? by.id : 0, amount: n, armor: arm > 0, head: false }); if (by) by.damage += n; if (a.hp > 0) return
    const mate = this.actors.some(b => b !== a && b.squad === a.squad && ['alive', 'fall', 'chute', 'plane'].includes(b.state)); a.vehicle = null
    if (a.state === 'alive' && mate) { a.state = 'down'; a.hp = 100; this.events.emit('down', { id: a.id, by: by ? by.id : 0 }); this.onDown(a, by) } else { a.state = 'dead'; a.hp = 0; if (by) by.kills++; this.events.emit('kill', { id: a.id, by: by ? by.id : 0 }); this.onDead(a, by) }
  }
  explode(x, y, z, o) { this.events.emit('boom', { x, y, z, kind: o.kind }); for (const a of this.actors) { const d = Math.hypot(a.x - x, a.z - z); if (d < o.radius) this.hurt(a, o.dmg * (1 - d / o.radius), o.by, {}) } }
  step(dt) {
    this.actors.forEach((a, i) => {
      const c = a.cmd; a.yaw = c.yaw; a.pitch = c.pitch; if (this.cool[i] > 0) this.cool[i] -= dt
      if (a.state === 'fall') { a.y -= 45 * dt; a.x += Math.sin(a.yaw) * 16 * dt; a.z += Math.cos(a.yaw) * 16 * dt; if (a.y < 60) { a.state = 'chute'; this.events.emit('chute', { id: a.id }) } }
      else if (a.state === 'chute') { a.y -= 9 * dt; a.x += Math.sin(a.yaw) * 7 * dt; a.z += Math.cos(a.yaw) * 7 * dt; if (a.y <= 0) { a.y = 0; a.state = 'alive'; this.events.emit('land', { id: a.id }) } }
      else if (a.state === 'alive' || a.state === 'duel') {
        const v = c.sprint ? 6 : 4; a.x += (Math.sin(a.yaw) * c.mz - Math.cos(a.yaw) * c.mx) * v * dt; a.z += (Math.cos(a.yaw) * c.mz + Math.sin(a.yaw) * c.mx) * v * dt
        if (c.plate && a.plates && a.armor <= 100) { a.plateT += dt; if (a.plateT > 1.5) { a.plateT = 0; a.plates--; a.armor += 50; this.events.emit('plate', { id: a.id }) } } else a.plateT = 0
        if (c.fire && a.guns[a.slot] && this.cool[i] <= 0) {
          this.cool[i] = .3; this.events.emit('shot', { id: a.id, gun: a.guns[a.slot].id, x: a.x, y: 1.5, z: a.z }); let b = null, d = 70
          for (const o of this.actors) if (o !== a && (o.squad !== a.squad || a.state === 'duel') && ['alive', 'down', 'duel'].includes(o.state) && (o.state === 'duel') === (a.state === 'duel')) { const e = Math.hypot(o.x - a.x, o.z - a.z); if (e < d) { d = e; b = o } }
          if (b && this.rng.next() < .5 - d / 160) this.hurt(b, 26, a)
        }
      }
    })
  }
}
// Bots that walk to things, use them, buy and shoot. Enough to push every rule.
export class FakeBots {
  constructor(world, actors, combat, match, rng) { Object.assign(this, { world, actors, combat, match, rng }); this.go = actors.map(() => ({ x: 0, z: 0, t: 0, foe: 0, jump: rng.range(2, 14) })) }
  save() { return { go: this.go } } load(d) { this.go = d.go } intent() { return '' }
  step(dt) {
    const m = this.match
    this.actors.forEach((a, i) => {
      if (!a.bot) return; const g = this.go[i], c = a.cmd; c.fire = false; c.use = false; c.plate = false; c.jump = false; c.mz = 0; c.sprint = false
      if (a.state === 'plane') { c.jump = m.plane.t > this.go[a.squad * 4].jump; return }
      if (a.state === 'fall' || a.state === 'chute') { const p = this.world.pois[a.squad % 5]; c.yaw = Math.atan2(p.x - a.x, p.z - a.z); return }
      if (a.state === 'duel') { if (!m.duel) return; const o = m.byId[m.duel.a === a.id ? m.duel.b : m.duel.a]; c.yaw = Math.atan2(o.x - a.x, o.z - a.z); c.fire = true; return }
      if (a.state === 'down') { c.use = true; return }
      if (a.state !== 'alive') return
      const mate = m.squadOf(a).find(b => b.state === 'down')
      if ((m.tick + i) % 10 === 0) { let foe = null, d = 45; for (const b of this.actors) if (b.squad !== a.squad && b.state === 'alive') { const e = Math.hypot(b.x - a.x, b.z - a.z); if (e < d) { d = e; foe = b } } g.foe = foe ? foe.id : 0 }
      if (g.foe && a.guns[a.slot] && m.byId[g.foe].state === 'alive') { const b = m.byId[g.foe]; c.yaw = Math.atan2(b.x - a.x, b.z - a.z); c.fire = true; c.mx = Math.sin(m.time + i) > 0 ? 1 : -1; return } c.mx = 0
      if (mate) { c.yaw = Math.atan2(mate.x - a.x, mate.z - a.z); if (Math.hypot(mate.x - a.x, mate.z - a.z) < 1.6) c.use = true; else { c.mz = 1; c.sprint = true } return }
      if (a.armor <= 100 && a.plates) { c.plate = true; return }
      g.t -= dt; const near = Math.hypot(g.x - a.x, g.z - a.z)
      if (g.t <= 0 || near < 1.2) {
        const n = near < 2 && m.nearby(a); if (n && n.type !== 'door' && (n.type !== 'gun' || !a.guns[0] || !a.guns[1])) { c.use = !m.was[i]; if (n.type === 'station') for (const k of ['mate', 'gear', 'selfrevive', 'plates']) m.buy(a, k) }
        const w = m.advice(a); g.t = 9; if (w && w.key !== 'plate') { g.x = w.x + this.rng.range(-.5, .5); g.z = w.z + this.rng.range(-.5, .5) } else { const o = this.rng.next() * 6.283, r = Math.sqrt(this.rng.next()) * m.zone.nr * .8; g.x = m.zone.nx + Math.sin(o) * r; g.z = m.zone.nz + Math.cos(o) * r }
      }
      c.yaw = Math.atan2(g.x - a.x, g.z - a.z); c.mz = 1; c.sprint = near > 8; if (a.items.strike && this.rng.next() < .002) { c.pitch = -.05; c.strike = true }
    })
  }
}
export const parts = { Combat: FakeCombat, Bots: FakeBots, GUNS, makeGun, gunStats }
