// Everything 48 people can do to each other. No drawing in here; it runs in node. Fixed step of 1/60 s, chance only from the rng it is given.
//
// HOW TO POINT (mouse, stick and bots alike). a.yaw and a.pitch are where the gun and the eyes really point, recoil included.
//   Every step write  cmd.yaw = a.yaw + your turn,  cmd.pitch = a.pitch + your turn.   (mouse: turn = movement, stick: turn = speed x dt, bot: turn = what its hand does this step)
//   Firing adds a smooth climb on top, so the next step starts from the climbed aim and pulling down is simply a turn down. Never keep an aim of your own beside a.yaw and a.pitch:
//   it would cancel the recoil. a.kick {pitch, yaw} is the part that comes back by itself after a burst; what you pull back yourself is taken off it, so the sight does not dip below where you started.
//   In a car a.yaw turns with the car by itself.
//
// cmd: mx right, mz forward (-1..1). jump, reload, plate, melee, grenade, chute count when pressed; fire and aim while held (a semi-automatic wants a new press); plate held puts in several.
//   crouch and prone are levels: true means "wants to be low". sprint with forward stands up and runs, a fresh crouch while running slides, jump at a ledge up to 2.2 m climbs it.
//   grenade: hold keeps the pin, letting go throws; true is a frag (or smoke when there is none), 'smoke' is smoke. slot 0 or 1 picks a gun. Driving: mz gas and brake, mx steers, jump is the hand brake.
//   use belongs to the match. In the air: jump or chute opens the parachute, chute or crouch cuts it.
//
// On every actor: aimT 0..1; reloadT, plateT seconds left; hand '' reload plate swap nade melee mantle revive and handT 0..1 its progress; act '' sprint slide mantle swim drive ride;
//   heat 0..1 how much a long burst has opened the spread; kick; sim is private (plain JSON, saved with the actor).
// Gun: { id, rarity 0..4, mag }. gunStats(gun) has the numbers after rarity; .card = { damage, range, accuracy, recoil, handling, rate } as 0..100 for the screen, more is always better; .job is a short line;
//   .ttk = seconds to knock down somebody in full armour with .rounds rounds to the chest, raising the gun included, up to .reach metres; .ttkHead and .headRounds the same for the head. Less is better.
//
// Events: shot{id,gun,x,y,z,dx,dy,dz,len,mat,nx,ny,nz,sup,left, more:[pellets], slow: true when the bullet still travels} impact{id,gun,x,y,z,dx,dy,dz,nx,ny,nz,mat} (a slow bullet lands)
//   hit{id,by,amount,head,armor,x,y,z,gun,part,dx,dy,dz} break{id,by} down{id,by,gun} kill{id,by,gun,head} boom{x,y,z,kind,r} reload{id,gun,empty,time} shell{id,gun} dry{id,gun} swap{id,gun}
//   plateStart{id} plate{id} regen{id} pin{id,kind} throw{id,kind} bounce{x,y,z,mat,v} smoke{x,y,z} melee{id} knock{id,x,y,z,mat} step{id,mat,run,soft} jump{id} land{id,v,chute} slide{id} mantle{id,h} chute{id}
//   enter{id,v,seat} leave{id,v} crash{v,speed,x,y,z} burning{v,x,y,z,time} (it blows up after `time` seconds; the car may still roll: vehicles[v] has its place, .fire the seconds left) burnt{v,x,y,z} (the end, just before its boom)
import { GUNS, RARITY, gunStats, statsOf, makeGun, climbOf } from './guns.js'
import { EYE, blankParts, eyeOf, partsOf, solidState, strike } from './body.js'
import { MOVE, blankSim, fly as air, heightOf, look, walk } from './move.js'
import { HEAL, NADE, PLATE, SMOKE, fly, hands, spreadOf, stop } from './fire.js'
import { CARS, dent, drive, enter, face, leave, makeCar, seatAt, strikeCar, vehicleNear } from './cars.js'
export { GUNS, RARITY, gunStats, statsOf, makeGun, climbOf, EYE, blankParts, eyeOf, partsOf, solidState, MOVE, heightOf, HEAL, NADE, PLATE, SMOKE, spreadOf, CARS, seatAt }

const HIT = { t: 0, part: '', who: null, car: null, mat: '', nx: 0, ny: 1, nz: 0, solid: null }
export class Combat {
  constructor(world, actors, events, rng) {
    this.world = world; this.actors = actors; this.events = events; this.rng = rng; this.onDown = this.onDead = null
    this.vehicles = (world.vehicleSpots || []).map((p, i) => makeCar(i, p)); this.projectiles = []; this.smokes = []; this.next = 1; this.n = 0; this.got = []; this.lists = new Map(); this.map = new Map(); this.carLists = this.vehicles.map(() => ({ x: 1e9, z: 0, at: -99, list: [] }))
    for (const a of actors) this.fit(a)
  }
  fit(a) { a.sim = { ...blankSim(), ...a.sim }; a.kick = a.kick || { pitch: 0, yaw: 0 }; a.hand ??= ''; a.handT ??= 0; a.act ??= ''; a.heat ??= 0; a.items ??= {}; this.map.set(a.id, a); this.lists.set(a.id, { x: 1e9, z: 0, at: -99, list: [] }) }
  // Somebody starts over (after a revive, before a duel, dropping in again): nothing of what they were doing is left. from 'duel' keeps a parachute landing in the duel.
  fresh(a) { a.sim = { ...blankSim(), from: a.state === 'duel' ? 'duel' : 'alive' }; a.kick = { pitch: 0, yaw: 0 }; a.hand = a.act = ''; a.handT = a.aimT = a.reloadT = a.plateT = a.heat = 0; a.vx = a.vy = a.vz = 0; a.stance = 'stand'; this.lists.get(a.id).at = -99 }
  byId(id) { return this.map.get(id) || null }

  step(dt) {
    this.n++; const A = this.actors
    if (this.map.size !== A.length) for (const a of A) if (!this.map.has(a.id)) this.fit(a)
    this.doors(); this.crowd()
    for (let i = 0; i < A.length; i++) {
      const a = A[i], st = a.state; if (st !== 'fall' && st !== 'chute') a.sim.aloft = false
      if (st === 'alive' || st === 'duel') { look(a, dt); if (a.sim.face > 0) face(a, dt); if (a.vehicle === null) walk(this, a, dt); if (a.state === st) hands(this, a, dt) }
      else if (st === 'fall' || st === 'chute') { look(a, dt); if (a.hand) stop(a); air(this, a, dt); a.sim.hurt += dt }
      else if (st === 'down') { look(a, dt); walk(this, a, dt); a.aimT = 0 }
      else { a.vx = a.vy = a.vz = 0; if (st === 'plane') look(a, dt) }
    }
    for (const v of this.vehicles) drive(this, v, dt)
    if (this.projectiles.length || this.smokes.length) fly(this, dt)
  }
  // Nobody stands inside somebody else.
  crowd() {
    const A = this.actors
    for (let i = 0; i < A.length; i++) {
      const a = A[i]; if (a.vehicle !== null || a.state !== 'alive' && a.state !== 'duel' && a.state !== 'down') continue
      for (let j = i + 1; j < A.length; j++) {
        const b = A[j], dx = a.x - b.x; if (dx > .6 || dx < -.6) continue; const dz = a.z - b.z; if (dz > .6 || dz < -.6 || b.vehicle !== null || b.state !== 'alive' && b.state !== 'duel' && b.state !== 'down') continue
        const d = Math.sqrt(dx * dx + dz * dz), dy = a.y - b.y; if (d > .6 || dy > 1.4 || dy < -1.4) continue
        const q = (.6 - d) * .16, nx = d > .001 ? dx / d : 1, nz = d > .001 ? dz / d : 0; a.sim.px += nx * q; a.sim.pz += nz * q; b.sim.px -= nx * q; b.sim.pz -= nz * q
      }
    }
  }
  // A door that has just moved (by whatever way: a hand, a loaded match) changes the boxes around everybody near it at once.
  doors() {
    const D = this.world.doors; if (!D || !D.length) return; if (!this.doorsAre || this.doorsAre.length !== D.length) { this.doorsAre = new Uint8Array(D.length); for (let i = 0; i < D.length; i++) this.doorsAre[i] = D[i].open ? 1 : 0; return }
    for (let i = 0; i < D.length; i++) { const o = D[i].open ? 1 : 0; if (this.doorsAre[i] === o) continue; this.doorsAre[i] = o; for (const L of this.lists.values()) L.at = -99; for (const L of this.carLists) L.at = -99 }
  }
  // The boxes around somebody, asked for again only when they have moved on.
  around(a) { const L = this.lists.get(a.id), dx = a.x - L.x, dz = a.z - L.z; if (dx * dx + dz * dz > 2.2 || this.n - L.at > 45) { L.x = a.x; L.z = a.z; L.at = this.n + a.id % 7; const l = this.world.near(a.x, a.z, 3.4); L.list.length = 0; for (let i = 0; i < l.length; i++) L.list.push(l[i]) } return L.list }
  aroundCar(v) { const L = this.carLists[v.id], dx = v.x - L.x, dz = v.z - L.z; if (dx * dx + dz * dz > 6 || this.n - L.at > 45) { L.x = v.x; L.z = v.z; L.at = this.n; L.list = this.world.near(v.x, v.z, 6.5).slice() } return L.list }
  under(a) { const h = this.world.ray(a.x, a.y + .4, a.z, 0, -1, 0, 1.2); return a.y < (this.world.water ?? -1e9) - .1 ? 'water' : h ? h.mat : 'dirt' }

  // The first thing a bullet meets: walls, cars, people. Friends don't stop bullets. Glass does not either (event pane). The answer is reused, copy what you keep.
  trace(by, ox, oy, oz, dx, dy, dz, max) {
    const h = HIT; h.who = h.car = h.solid = null; h.part = h.mat = ''; h.t = max
    let from = 0; for (let i = 0; i < 3; i++) { const w = this.world.ray(ox + dx * from, oy + dy * from, oz + dz * from, dx, dy, dz, max - from); if (!w) break; if (w.mat === 'glass' && i < 2) { this.events.emit('pane', { x: ox + dx * (from + w.t), y: oy + dy * (from + w.t), z: oz + dz * (from + w.t), nx: w.nx, ny: w.ny, nz: w.nz }); from += w.t + .06; if (from >= max) break; continue } h.t = from + w.t; h.mat = w.mat; h.nx = w.nx; h.ny = w.ny; h.nz = w.nz; h.solid = w.solid; break }
    for (const v of this.vehicles) if (!by || by.vehicle !== v.id) strikeCar(v, ox, oy, oz, dx, dy, dz, h)
    for (let i = 0; i < this.actors.length; i++) { const a = this.actors[i]; if (a === by || !solidState(a.state) || by && a.squad === by.squad) continue; if (strike(a, ox, oy, oz, dx, dy, dz, h)) { h.car = null; h.nx = -dx; h.ny = -dy; h.nz = -dz } }
    return h
  }
  // Can somebody at one point see the other? Walls, steel and smoke are in the way. One world.ray.
  clear(x0, y0, z0, x1, y1, z1) {
    const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, d = Math.hypot(dx, dy, dz); if (d < .01) return true
    if (this.smoked(x0, y0, z0, x1, y1, z1)) return false
    const w = this.world.ray(x0, y0, z0, dx / d, dy / d, dz / d, d - .05); if (w && w.mat !== 'glass') return false
    HIT.t = d - .3; for (const v of this.vehicles) if (strikeCar(v, x0, y0, z0, dx / d, dy / d, dz / d, HIT)) return false
    return true
  }
  // Can a reach b, who is down, to help them up? On about the same level as ever; from below or above up to 2.8 m, when nothing solid is between them: straight, or up (down) the free side and over the edge.
  canHelp(a, b, far = 2.1) {
    const dx = b.x - a.x, dz = b.z - a.z, dy = b.y - a.y; if (dx * dx + dz * dz > far * far || dy > 2.8 || dy < -2.8) return false
    if (dy < 1.6 && dy > -1.6) return true
    const lo = dy > 0 ? a : b, up = dy > 0 ? b : a, h = up.y + .45; return this.open(lo.x, lo.y + .5, lo.z, up.x, h, up.z) || this.open(lo.x, lo.y + .5, lo.z, lo.x, h, lo.z) && this.open(lo.x, h, lo.z, up.x, h, up.z)
  }
  smoked(x0, y0, z0, x1, y1, z1) {
    for (const s of this.smokes) {
      const r = s.r * Math.min(1, s.t / SMOKE.grow) * (s.t > SMOKE.last - 3 ? Math.max(0, (SMOKE.last - s.t) / 3) : 1) * .88; if (r < 1) continue
      const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, L = dx * dx + dy * dy + dz * dz, k = L ? Math.max(0, Math.min(1, ((s.x - x0) * dx + (s.y + 1 - y0) * dy + (s.z - z0) * dz) / L)) : 0, ex = x0 + dx * k - s.x, ey = y0 + dy * k - s.y - 1, ez = z0 + dz * k - s.z
      if (ex * ex + ey * ey + ez * ez < r * r) return true
    }
    return false
  }

  // Hurts somebody. by is an actor or null; info { gun, head, part, x, y, z, dx, dy, dz, storm: skips plates }. Returns what it really took.
  hurt(a, amount, by = null, info = {}) {
    if (!solidState(a.state) || !(amount > 0) || by && by !== a && by.squad === a.squad) return 0
    const s = a.sim, E = this.events; let left = amount, took = 0, plate = false
    if (!info.storm && a.armor > 0 && a.state !== 'down') { took = Math.min(a.armor, left); a.armor -= took; left -= took; plate = true; if (a.armor < .01) { a.armor = 0; E.emit('break', { id: a.id, by: by ? by.id : null }) } }
    const real = Math.min(left, Math.max(0, a.hp)); a.hp -= left; s.hurt = 0
    if (by && by !== a) { by.damage += took + real; s.by = by.id; s.byGun = info.gun || '' }
    E.emit('hit', { id: a.id, by: by ? by.id : null, amount: Math.round(took + real), head: !!info.head, armor: plate, x: info.x ?? a.x, y: info.y ?? a.y + 1.2, z: info.z ?? a.z, gun: info.gun || info.kind || (info.storm ? 'storm' : ''), part: info.part || 'chest', dx: info.dx || 0, dy: info.dy || 0, dz: info.dz || 0 })
    if (a.hp <= 0) this.fell(a, by, info)
    return took + real
  }
  fell(a, by, info) {
    const s = a.sim, gun = info.gun || info.kind || (info.storm ? 'storm' : '')
    if (a.vehicle !== null) leave(this, a, true)
    stop(a); a.aimT = 0; s.man = null; s.slide = 0; a.act = ''; s.kp1 = s.kp2 = s.ky1 = s.ky2 = a.kick.pitch = a.kick.yaw = 0
    const mate = a.state !== 'duel' && a.state !== 'down' && this.actors.some(b => b !== a && b.squad === a.squad && (b.state === 'alive' || b.state === 'fall' || b.state === 'chute' || b.state === 'plane'))
    if (mate) {
      a.state = 'down'; a.hp = 100; a.armor = 0; a.stance = 'prone'; a.bleed = a.bleed || 30; a.reviveT = 0
      this.events.emit('down', { id: a.id, by: by ? by.id : null, gun }); if (this.onDown) this.onDown(a, by); return
    }
    // Finished off by nobody in particular: it counts for whoever put them down.
    const who = by || (a.state === 'down' && s.by !== null ? this.byId(s.by) : null)
    a.state = 'dead'; a.hp = 0; a.vx = a.vy = a.vz = 0; if (who && who !== a) who.kills++
    this.events.emit('kill', { id: a.id, by: who ? who.id : null, gun: by ? gun : s.byGun || gun, head: !!info.head }); if (this.onDead) this.onDead(a, who)
  }
  // An explosion: people behind walls are safe, and it never moves anybody's view.
  explode(x, y, z, { radius = 7.5, dmg = 185, by = null, kind = 'frag', gun = kind, skip = null } = {}) {
    this.events.emit('boom', { x, y, z, kind, r: radius }); const up = y + .35
    for (const a of this.actors) {
      if (!solidState(a.state)) continue
      const h = a.sim.eye, dx = a.x - x, dy = a.y + h * .7 - y, dz = a.z - z, d = Math.sqrt(dx * dx + dy * dy + dz * dz); if (d > radius) continue
      if (d > .9 && !this.open(x, up, z, a.x, a.y + h * .7, a.z) && !this.open(x, up, z, a.x, a.y + h, a.z)) continue
      const k = 1 - Math.max(0, d - 1) / (radius - 1); this.hurt(a, dmg * Math.min(1, k * k * .55 + k * .45) * (a === by ? .6 : 1), by, { gun, part: 'chest', x: a.x, y: a.y + h * .7, z: a.z, dx: d > .1 ? dx / d : 0, dy: .4, dz: d > .1 ? dz / d : 0 })
    }
    for (const v of this.vehicles) { if (v === skip || v.dead) continue; const d = Math.hypot(v.x - x, v.y + .8 - y, v.z - z) - 1.2; if (d < radius) dent(this, v, dmg * 2.6 * Math.max(0, 1 - Math.max(0, d) / radius), by) }
  }
  open(x0, y0, z0, x1, y1, z1) { const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, d = Math.hypot(dx, dy, dz); return d < .1 || !this.world.ray(x0, y0, z0, dx / d, dy / d, dz / d, d - .1) }
  dent(v, n, by) { dent(this, v, n, by) }
  vehicleNear(a) { return vehicleNear(this, a) }
  enter(a, v, seat) { return enter(this, a, v, seat) }
  leave(a) { return leave(this, a) }

  save() { return { rng: this.rng.save(), next: this.next, n: this.n, vehicles: this.vehicles, projectiles: this.projectiles, smokes: this.smokes } }
  // The match loads its actors first, then this.
  load(d) {
    this.rng.load(d.rng); this.next = d.next; this.n = d.n; this.vehicles = structuredClone(d.vehicles); this.projectiles = structuredClone(d.projectiles); this.smokes = structuredClone(d.smokes); this.carLists = this.vehicles.map(() => ({ x: 1e9, z: 0, at: -99, list: [] }))
    this.map.clear(); for (const a of this.actors) this.fit(a)
  }
}
