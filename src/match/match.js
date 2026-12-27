// The match: 48 people, one island, one storm. No drawing, no clock of its own, no Math.random. Combat and the bots are handed in, so tests can use small fakes.
// Everybody, you included, goes through the same functions: use(), buy(), strike(). Nobody gets anything else.
import { Rng } from '../core/rng.js'
import { makeActor } from '../core/actor.js'
import { EXPECT, START, SQUADS, SIZE, PLANE, STORM, CAP, PRICES, PAY, HUNT, CRATES, SCOUT, STAY, REVIVE, SELF, BLEED, REACH, SHOP, CHANCE, READY, FIGHT, DROPS, QUIET, LAST, RESCUE, GLIDE } from './rules.js'
import { BIRDS, HANDLES } from './names.js'
import { Grid, cap, pile, heap, inCrate, mixOf, room, worth } from './loot.js'
import { Way } from './way.js'

export const HERO = 1 // your id. Ids run from 1 to 48, 0 means nobody
const UP = { plane: 1, fall: 1, chute: 1, alive: 1, duel: 1 }, HERE = { alive: 1, down: 1 }
const hyp = (a, b) => { const x = a.x - b.x, z = a.z - b.z; return Math.sqrt(x * x + z * z) }
const fresh = new WeakMap() // how the world was before the first match: doors closed
const copy = o => JSON.parse(JSON.stringify(o ?? {}))
// What of the match itself goes into a save. Actors are saved whole.
const KEEP = ['seed', 'level', 'time', 'tick', 'state', 'actors', 'squads', 'zone', 'circles', 'loot', 'crates', 'plane', 'stations', 'contracts', 'duel', 'queue', 'pings', 'log', 'beats', 'stats', 'bombs', 'next', 'was', 'help', 'downBy', 'taught', 'dropped', 'fill', 'squadsLeft', 'alive', 'story', 'trash', 'landed', 'winner', 'mix', 'paid', 'lastOut', 'lastDrop']

export class MatchCore {
  constructor({ seed = 1, world, events, level = 1, parts, data = null }) {
    this.world = world; this.events = events; this.parts = parts; this.PRICES = PRICES
    if (!fresh.has(world)) fresh.set(world, copy(world.save?.()))
    this.rng = new Rng(seed ^ 0x51ed27); const r2 = new Rng(seed ^ 0x1f3a9), r3 = new Rng(seed ^ 0x77c21)
    if (data) for (const k of KEEP) this[k] = data[k]
    else { this.seed = seed; this.level = level; this.begin() }
    world.load?.(copy(data ? data.world : fresh.get(world)))
    this.byId = []; for (const a of this.actors) this.byId[a.id] = a
    this.lootGrid = new Grid(); for (const o of this.loot) if (!o.taken) this.lootGrid.add(o)
    this.sites()
    this.combat = new parts.Combat(world, this.actors, events, r2)
    this.combat.onDown = (a, by) => this.onDown(a, by); this.combat.onDead = (a, by) => this.onDead(a, by)
    this.bots = new parts.Bots(world, this.actors, this.combat, this, r3)
    if (data) { this.combat.load?.(data.combat); this.bots.load?.(data.bots); this.rng.load(data.rng[0]); r2.load(data.rng[1]); r3.load(data.rng[2]) }
    this.rngs = [this.rng, r2, r3]; this.sign = new Way(world) // not in the save: it only decides where your sign stands
  }
  static load(world, data, events, parts) { return new this({ world, data, events, parts }) }
  // Plain data with live parts in it: turn it into text (or clone it) before the next step.
  save() { const d = { v: 1 }; for (const k of KEEP) d[k] = this[k]; d.rng = this.rngs.map(r => r.save()); d.world = this.world.save?.() ?? {}; d.combat = this.combat.save?.() ?? {}; d.bots = this.bots.save?.() ?? {}; return d }

  // ---- The start ----
  begin() {
    const { rng, world } = this, S = world.size
    Object.assign(this, { time: 0, tick: 0, state: 'plane', loot: [], crates: [], contracts: [], duel: null, queue: [], pings: {}, log: [], beats: [], bombs: [], next: 1, was: [], help: [], downBy: [], taught: {}, dropped: 0, fill: 0, story: null, paid: null, lastOut: 0, lastDrop: 0, trash: 0, landed: false, winner: -1, squadsLeft: SQUADS, alive: SQUADS * SIZE, mix: mixOf(rng, world.pois, this.parts.GUNS) })
    const names = HANDLES.slice(), birds = BIRDS.slice(), take = l => l.splice(Math.floor(rng.next() * l.length), 1)[0]
    this.actors = []; this.stats = []; this.squads = []
    for (let s = 0; s < SQUADS; s++) {
      const ids = []
      for (let i = 0; i < SIZE; i++) {
        const id = s * SIZE + i + 1; this.actors.push(makeActor(id, id === HERO ? 'You' : take(names), s, id !== HERO)); ids.push(id); this.was.push(false); this.help.push(0); this.downBy.push(0)
        this.stats.push({ shots: 0, hits: 0, heads: 0, dealt: 0, taken: 0, crates: 0, contracts: 0, revives: 0, earned: 0, spent: 0, storm: 0, worn: 0, far: 0, out: 0, by: 0, how: '' })
      }
      this.squads.push({ id: s, name: take(birds), ids, place: 0, ahead: 0, last: -1 })
    }
    // Plane: a line through somewhere near the middle, long enough to begin and end over the sea.
    const a = rng.next() * Math.PI * 2, dx = Math.sin(a), dz = Math.cos(a), off = rng.range(-.2, .2) * S, half = S / 2 + PLANE.lead, ox = dz * off - dx * half, oz = -dx * off - dz * half
    this.plane = { x: ox, y: PLANE.height, z: oz, dx, dz, t: 0, len: half * 2 / PLANE.speed, from: PLANE.lead * .7 / PLANE.speed, ox, oz, open: false, gone: false }
    // Storm: every circle lies inside the one before and has its middle on dry land. Decided now, shown one at a time.
    let c = { x: 0, z: 0, r: S * .72 }; this.circles = [c]
    for (const p of STORM) {
      const r = p.r * S; let n = null
      for (let i = 0; i < 60; i++) {
        const w = rng.next() * Math.PI * 2, d = Math.sqrt(rng.next()) * (this.circles.length === 1 ? S * .24 : Math.max(0, c.r - r) * .92), x = c.x + Math.sin(w) * d, z = c.z + Math.cos(w) * d
        n = { x, z, r }; if (Math.abs(x) < S * .4 && Math.abs(z) < S * .4 && world.height(x, z) > world.water + 1.2) break
      }
      this.circles.push(c = n)
    }
    const z0 = this.circles[0], z1 = this.circles[1]
    this.zone = { x: z0.x, z: z0.z, r: z0.r, nx: z1.x, nz: z1.z, nr: z1.r, phase: 0, t: STORM[0].wait, moving: false, dmg: STORM[0].dmg, on: false }
    this.scatter(); this.plan()
    this.stations = world.buySpots.map((s, i) => ({ id: i + 1, x: s.x, y: s.y, z: s.z, ry: s.ry || 0 }))
    for (let i = 0; i < 9; i++) this.offer(i % 3)
  }
  // Which door you stand at, and where your squad jumps if you do nothing: the last place on the way where guns and crates lie around the spot the parachute brings you to.
  plan() {
    const p = this.plane, W = this.world, c = this.circles[1], Q = [], l = [], cos = Math.cos(GLIDE.turn), sin = Math.sin(GLIDE.turn); let top = 0, best = null
    for (const o of this.loot) Q.push([o.x, o.z, o.kind === 'gun' ? 1 : .25]); for (const o of this.crates) Q.push([o.x, o.z, 2])
    for (const s of [1, -1]) for (let t = p.from + 1.5; t < p.len - p.from - 1; t += .35) {
      const d = t * PLANE.speed + GLIDE.on, lx = p.dx * cos + s * p.dz * sin, lz = p.dz * cos - s * p.dx * sin, x = p.ox + p.dx * d + lx * GLIDE.chute, z = p.oz + p.dz * d + lz * GLIDE.chute
      if (W.height(x, z) < W.water + 1.5) continue; let n = 0; for (const q of Q) { const e = (q[0] - x) ** 2 + (q[1] - z) ** 2; if (e < 2500) n += q[2] * (1 - Math.sqrt(e) / 50) }
      if ((x - c.x) ** 2 + (z - c.z) ** 2 > c.r * c.r) n *= .6; let up = 0; for (const [i, j] of [[0, 0], [5, 0], [-5, 0], [0, 5], [0, -5]]) { const g = W.height(x + i, z + j), h = W.ray(x + i, g + 40, z + j, 0, -1, 0, 41); if (h && h.t < 37.5) up++ } n *= 1 - up * .19; for (const k of [45, 90]) if (W.height(x + lx * k, z + lz * k) < W.water + 1) n *= .7 /* with land ahead of you, not the sea */; l.push([t, s, n, x, z]); if (n > top) top = n
    }
    for (const q of l) if (q[2] >= top * .72 && (!best || q[0] > best[0])) best = q
    p.auto = best ? best[0] : p.len / 2; p.side = best ? best[1] : 1; p.place = best ? this.placeOf(best[3], best[4]) : ''
    const a = this.actors[0]; a.yaw = a.cmd.yaw = Math.atan2(p.dx, p.dz) + p.side * GLIDE.turn; a.pitch = a.cmd.pitch = GLIDE.pitch
  }
  poiOf(x, z) { const P = this.world.pois; for (let i = 0; i < P.length; i++) if ((P[i].x - x) ** 2 + (P[i].z - z) ** 2 < P[i].r ** 2) return i; return -1 }
  scatter() {
    const { rng, world, parts } = this, spots = world.lootSpots.slice()
    if (spots.length < 60) for (let i = 0; i < 120; i++) { const p = rng.pick(world.pois), a = rng.next() * 6.283, d = Math.sqrt(rng.next()) * p.r, x = p.x + Math.sin(a) * d, z = p.z + Math.cos(a) * d; spots.push({ x, y: world.floorAt(x, world.height(x, z) + 1, z), z, tier: 1 + (i % 7 === 0) }) } // a bare test world
    // The island offers more places than a match needs: a share of them, more of the good ones, and about 90 crates.
    const every = Math.max(3, Math.round(spots.length / 60)), share = Math.min(.82, 420 / spots.length)
    spots.forEach((s, i) => {
      const tier = Math.max(1, Math.min(3, s.tier || 1))
      if (i % every === 1 || (tier === 3 && rng.next() < Math.min(.3, share * .4))) this.crates.push({ id: this.next++, x: s.x, y: s.y, z: s.z, ry: s.ry ?? rng.next() * 6.283, tier, open: false, mark: 0 })
      else if (rng.next() < share * [1, .85, 1.1, 1.5][tier]) this.spill(heap(rng, tier, parts, this.mix, this.poiOf(s.x, s.z)), s.x, s.y, s.z, .55)
    })
  }

  // ---- Loot ----
  put(kind, item, n, x, y, z) { const o = { id: this.next++, kind, item, n, x, y, z, taken: false }; this.loot.push(o); this.lootGrid?.add(o); return o }
  // Things fall in a ring, each on the floor below it, never inside a wall.
  spill(list, x, y, z, r, turn = this.rng.next() * 6.283) {
    const w = this.world
    list.forEach(([kind, item, n], i) => {
      const a = turn + i / list.length * 6.283; let d = list.length > 1 ? r : 0
      if (d) { const h = w.ray(x, y + .5, z, Math.sin(a), 0, Math.cos(a), d + .3); if (h) d = Math.max(0, h.t - .3) }
      const px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d; this.put(kind, item, n, px, Math.max(w.floorAt(px, y + .3, pz), w.water), pz)
    })
  }
  lootNear(x, z, r) { return this.lootGrid.near(x, z, r) }
  gone(o) { o.taken = true; if (o.kind === 'gun') o.item = { ...o.item }; this.lootGrid.drop(o); this.trash++ }
  sweep() { let n = 0; for (const o of this.loot) if (!o.taken) this.loot[n++] = o; this.loot.length = n; this.trash = 0 }
  // Walking over ammunition, plates, cash and grenades picks them up, as far as there is room.
  gather(a) {
    const l = this.lootGrid.near(a.x, a.z, 1.35)
    for (let i = l.length - 1; i >= 0; i--) {
      const o = l[i]; if (o.kind === 'gun' || o.kind === 'item' || Math.abs(o.y - a.y) > 1.5) continue
      const n = Math.min(o.n, room(a, o.kind, o.item)); if (n <= 0) continue
      if (o.kind === 'ammo') a.ammo[o.item] = (a.ammo[o.item] || 0) + n; else if (o.kind === 'plate') a.plates += n; else if (o.kind === 'grenade') a.grenades += n; else this.pay(a, n, true)
      o.n -= n; if (o.n <= 0) this.gone(o)
      this.events.emit('pickup', { id: a.id, kind: o.kind, item: o.item, n })
      if (a.id === HERO) this.teach(o.kind === 'cash' ? 'cash' : o.kind === 'plate' ? 'plates' : '')
    }
  }
  pay(a, n, found) { a.cash += n; this.stats[a.id - 1].earned += n; if (!found) this.events.emit('cash', { id: a.id, n }) }
  // A gun goes into an empty hand or slot; with both full it takes the place of the one you hold. The same gun again replaces its older self.
  slotFor(a, g) { const same = a.guns.findIndex(h => h && h.id === g.id); return same >= 0 ? same : !a.guns[a.slot] ? a.slot : !a.guns[1 - a.slot] ? 1 - a.slot : a.slot }
  take(a, o) {
    if (o.kind === 'item') { a.items[o.item] = (a.items[o.item] || 0) + o.n; this.gone(o); this.events.emit('pickup', { id: a.id, kind: 'item', item: o.item, n: o.n }); if (a.id === HERO) { this.teach(o.item); this.beat('pickup') } return true }
    const g = o.item, S = this.parts.gunStats, up = worth(g, S) > Math.max(worth(a.guns[0], S), worth(a.guns[1], S)), s = this.slotFor(a, g), old = a.guns[s]
    this.gone(o); a.guns[s] = g
    if (old) this.put('gun', old, 1, o.x, o.y, o.z)
    if (s === a.slot || up) { a.slot = s; a.reloadT = 0; a.aimT = 0; if (a.hand === 'reload') { a.hand = ''; a.handT = 0 } }
    this.events.emit('pickup', { id: a.id, kind: 'gun', item: g.id, rarity: g.rarity, n: 1, up })
    if (a.id === HERO && up) { this.beat('pickup'); if (g.rarity >= 3) this.note('gun', { gun: g.id, rarity: g.rarity }) }
    return true
  }
  crack(a, c) {
    if (c.open || c.air) return false
    c.open = true; const out = inCrate(this.rng, c.tier + (c.mark && c.tier < 3 ? 1 : 0), this.parts, this.mix, this.poiOf(c.x, c.z)), yaw = Math.atan2(a.x - c.x, a.z - c.z)
    this.spill(out, c.x + Math.sin(yaw) * .75, c.y, c.z + Math.cos(yaw) * .75, .6, yaw)
    this.stats[a.id - 1].crates++; this.events.emit('crate', { id: a.id, crate: c.id, tier: c.tier, x: c.x, y: c.y, z: c.z })
    if (a.id === HERO) this.beat('crate'); if (c.tier === 4) this.squadNote(a.squad, 'supply', { by: a.id })
    for (const k of this.contracts) if (k.state === 'active' && k.kind === 'crates') { const g = k.goals.find(g => g.crate === c.id && !g.done); if (g) { if (k.squad === a.squad) { g.done = true; this.events.emit('contractStep', { squad: k.squad, kind: 'crates', n: k.goals.filter(g => g.done).length }); if (a.squad === 0) this.beat('contract') } else this.swapGoal(k, g) } }
    return true
  }

  // ---- What the use button does ----
  // Crates, stations, contracts and doors stand still, so they share one grid.
  sites() { const g = this.siteGrid = new Grid(); for (const o of this.crates) if (!o.open) g.add({ type: 'crate', x: o.x, z: o.z, o }); for (const o of this.stations) g.add({ type: 'station', x: o.x, z: o.z, o }); for (const o of this.contracts) if (o.state === 'open') g.add({ type: 'contract', x: o.x, z: o.z, o }); for (const o of this.world.doors || []) g.add({ type: 'door', x: o.x, z: o.z, o }) }
  nearby(a) {
    if (a.state === 'down') return a.items.selfrevive ? { type: 'selfrevive', id: a.id, x: a.x, y: a.y, z: a.z, hold: SELF, ref: a } : null
    if (a.state !== 'alive') return null
    if (a.vehicle != null && a.vehicle !== false) return { type: 'vehicle', id: a.vehicle.id ?? a.vehicle, x: a.x, y: a.y, z: a.z, hold: 0, leave: true, ref: a.vehicle }
    for (const id of this.squads[a.squad].ids) { const b = this.byId[id]; if (b !== a && b.state === 'down' && this.combat.canHelp(a, b, REACH)) return { type: 'revive', id, x: b.x, y: b.y, z: b.z, hold: REVIVE, ref: b } }
    let best = null, score = 1e9, type = ''; const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw), low = Math.max(0, -a.pitch)
    // Nearest wins, but what you look at counts as nearer.
    const look = (o, t, reach, dy) => { const dx = o.x - a.x, dz = o.z - a.z, d = Math.sqrt(dx * dx + dz * dz); if (d > reach || Math.abs((o.y ?? a.y) - a.y) > dy) return; const s = d - (d > .05 ? (dx * fx + dz * fz) / d : 1) * (.9 + low * .3); if (s < score) { score = s; best = o; type = t } }
    const l = this.lootGrid.near(a.x, a.z, REACH); for (let i = 0; i < l.length; i++) if (l[i].kind === 'gun' || l[i].kind === 'item') look(l[i], l[i].kind, REACH, 1.6)
    const s = this.siteGrid.near(a.x, a.z, SHOP); for (let i = 0; i < s.length; i++) { const o = s[i].o; if (s[i].type === 'crate' ? o.open || o.air : s[i].type === 'contract' && (o.state !== 'open' || this.contractOf(a.squad))) continue; look(o, s[i].type, s[i].type === 'station' ? SHOP : s[i].type === 'door' ? 1.9 : REACH, s[i].type === 'door' ? 2.2 : 1.6) }
    if (!best || score > .7) { const v = this.combat.vehicleNear?.(a); if (v && (!best || hyp(a, v) - 1.4 < score)) { best = v; type = 'vehicle' } }
    return best && { type, id: best.id, x: best.x, y: best.y ?? a.y, z: best.z, hold: 0, ref: best }
  }
  use(a) {
    const n = this.nearby(a); if (!n) return null
    if (n.type === 'gun' || n.type === 'item') this.take(a, n.ref)
    else if (n.type === 'crate') this.crack(a, n.ref)
    else if (n.type === 'contract') this.accept(a, n.ref)
    else if (n.type === 'revive') { this.help[a.id - 1] = n.id; a.reviveT = 0 }
    else if (n.type === 'door') { this.world.toggleDoor(n.id); this.events.emit('door', { id: n.id, open: !!n.ref.open, x: n.x, y: n.y, z: n.z, by: a.id }) }
    else if (n.type === 'vehicle') { if (n.leave) this.combat.leave?.(a); else this.combat.enter?.(a, n.ref) }
    else if (n.type === 'station') this.events.emit('shop', { id: a.id, station: n.id })
    return n
  }
  // Pressing starts something, holding brings a mate (or yourself) back up.
  hands(dt) {
    for (let i = 0; i < this.actors.length; i++) {
      const a = this.actors[i], u = !!a.cmd.use, st = a.state
      if (st === 'alive') {
        if (u && !this.was[i]) this.use(a)
        const id = this.help[i]
        if (id) {
          const b = this.byId[id]
          if (!u || b.state !== 'down' || hyp(a, b) > REACH + .7 || a.vehicle) { this.help[i] = 0; a.reviveT = 0 }
          else { a.reviveT += dt; b.bleed = Math.min(100, b.bleed + dt * 100 / BLEED); if (a.reviveT >= REVIVE) { this.help[i] = 0; a.reviveT = 0; this.stats[i].revives++; this.revive(b, a) } }
        } else if (a.reviveT) a.reviveT = 0
      } else {
        this.help[i] = 0
        if (st === 'down') {
          if (u && a.items.selfrevive) { a.reviveT += dt; if (a.reviveT >= SELF) { a.items.selfrevive--; a.reviveT = 0; this.revive(a, a) } }
          else { a.reviveT = 0; a.bleed -= dt * 100 / BLEED; if (a.bleed <= 0) this.finish(a, this.byId[this.downBy[i]] || null, 'bleed') }
        }
      }
      this.was[i] = u
      if (a.cmd.strike) { a.cmd.strike = false; this.strike(a) }
      if (a.cmd.ping) { const p = a.cmd.ping; a.cmd.ping = null; this.ping(a, p) }
    }
  }
  revive(b, by) {
    b.state = 'alive'; b.hp = 40; b.bleed = 0; b.reviveT = 0; this.combat.fresh?.(b); this.events.emit('revive', { id: b.id, by: by.id }); this.squadNote(b.squad, 'revive', { id: b.id, by: by.id })
    if (b.id === HERO || by.id === HERO) this.beat('revive')
  }

  // ---- Falling and going down ----
  up(s) { for (const id of this.squads[s].ids) { const k = this.byId[id].state; if (UP[k] && k !== 'duel') return true } return false }
  waits(id) { for (const q of this.queue) if (q.id === id) return true; return false }
  // Still in it: on their feet, down, in a duel or waiting for one.
  // The storm follows the match a little: it gives more time when people fall fast, hurries when many are left, and does not let the last few wait
  patience(k) {
    const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), late = 1 + (START[k] - this.time) / 100
    return k < 4 ? clamp(clamp(1 + (EXPECT[k] - this.alive) / EXPECT[k] * .9, .6, 1.45) * clamp(late, .5, 1.15), .45, 1.5) : clamp(late, .15, 1.5)
  }
  isIn(a) { return !!UP[a.state] || a.state === 'down' || a.state === 'duelwait' || this.waits(a.id) }
  inIt(s) { for (const id of this.squads[s].ids) if (this.isIn(this.byId[id])) return true; return false }
  // Who got you, with what, from how far and from which side: for the plate on your screen and the last page.
  gotBy(a, by) {
    const L = this.events.list; let h = null; for (let i = L.length - 1; i >= 0 && !h; i--) if (L[i].type === 'hit' && L[i].id === a.id) h = L[i]
    const g = { by: by ? by.id : 0, gun: (by && by !== a && a.sim?.byGun) || h?.gun || '', d: 0, side: '' }
    if (by && by !== a) { const t = Math.PI * 2, w = ((Math.atan2(by.x - a.x, by.z - a.z) - a.yaw) % t + t * 1.5) % t - Math.PI, q = Math.abs(w); g.d = Math.round(hyp(a, by)); g.side = q < .8 ? 'front' : q > 2.35 ? 'behind' : w > 0 ? 'left' : 'right' }
    return this.stats[a.id - 1].got = g
  }
  onDown(a, by) {
    const i = a.id - 1; a.bleed = 100; a.reviveT = 0; this.downBy[i] = by ? by.id : 0; this.help[i] = 0; if (a.id === HERO) this.gotBy(a, by)
    if (!this.up(a.squad)) return this.finish(a, by, 'last')
    if (a.id === HERO) { this.teach('down'); this.note('downed', { ...this.stats[0].got }); this.beat('down') } else if (a.squad === 0) this.teach('revive')
    if (by && by.id === HERO) { this.note('down', { id: a.id }); this.beat('kill') }
  }
  // Out without a last shot: bled out, or nobody of the squad is left standing.
  finish(a, by, how) {
    if (a.state === 'dead') return; a.state = 'dead'; a.hp = 0; if (by && by !== a) by.kills++
    this.events.emit('kill', { id: a.id, by: by ? by.id : 0, gun: '', head: false, how }); this.onDead(a, by, how)
  }
  onDead(a, by, how) {
    const i = a.id - 1, st = this.stats[i], D = this.duel; this.help[i] = 0; a.reviveT = 0; a.bleed = 0; if (a.id === HERO && !(how && st.got)) this.gotBy(a, by)
    if (D && (D.a === a.id || D.b === a.id)) { if (D.state !== 'end') this.duelOver(D.a === a.id ? D.b : D.a, a.id); return this.check(a.squad) }
    if (by === a) by = null; st.by = by ? by.id : 0; st.out = this.time
    if (by) { const d = Math.round(hyp(a, by)), k = this.stats[by.id - 1]; if (d > k.far) k.far = d; if (by.id === HERO) { this.note('kill', { id: a.id, d }); this.beat('kill') } }
    this.spillAll(a)
    const late = this.time >= CHANCE; if (this.chanceOpen && (late ? a.duelUsed !== 2 : !a.duelUsed)) { a.duelUsed = late ? 2 : true; this.queue.push({ id: a.id, at: this.time + 2 }); if (a.id === HERO) this.note('chance', { ...st.got, by: st.by }) }
    else if (a.id === HERO) this.note('out', { ...st.got, by: st.by })
    // Those who lie on the ground are lost when nobody is left to pick them up.
    if (!this.up(a.squad)) for (const id of this.squads[a.squad].ids) { const b = this.byId[id]; if (b.state === 'down') this.finish(b, this.byId[this.downBy[id - 1]] || null, 'last') }
    this.check(a.squad)
  }
  spillAll(a) {
    const l = []; for (const g of a.guns) if (g) l.push(['gun', g, 1])
    for (const k in a.ammo) if (a.ammo[k] > 0) l.push(['ammo', k, Math.min(a.ammo[k], pile(k) * 2)])
    if (a.plates) l.push(['plate', 'plate', a.plates]); if (a.grenades) l.push(['grenade', 'frag', a.grenades]); if (a.cash) l.push(['cash', 'cash', a.cash])
    for (const k of ['strike', 'selfrevive']) if (a.items[k] > 0) l.push(['item', k, a.items[k]])
    this.stats[a.id - 1].left = { plates: a.plates, cash: a.cash, nades: a.grenades }
    if (l.length) this.spill(l, a.x, a.y, a.z, .9); this.strip(a)
  }
  strip(a) { a.guns = [null, null]; a.slot = 0; for (const k in a.ammo) a.ammo[k] = 0; a.plates = a.armor = a.grenades = a.cash = 0; a.items = {} }
  // A squad with nobody left takes the last free place. The last squad left has won.
  check(s) {
    this.count(); const q = this.squads[s]; if (q.place || this.inIt(s)) return
    q.place = this.squadsLeft + 1; for (const id of q.ids) this.byId[id].place = q.place
    this.events.emit('squadOut', { squad: s, place: q.place })
    if (s === 0) { this.wrap(); this.events.emit('over', { place: q.place }) }
    if (this.squadsLeft === 1 && this.state !== 'over') {
      const w = this.squads.find(q => !q.place); w.place = 1; for (const id of w.ids) this.byId[id].place = 1; this.state = 'over'; this.winner = w.id
      this.events.emit('win', { squad: w.id }); if (w.id === 0) { this.note('win', {}); this.wrap(); this.events.emit('over', { place: 1 }) }
    }
  }
  count() { let n = 0, s = 0; for (const q of this.squads) { let k = 0; for (const id of q.ids) if (this.isIn(this.byId[id])) k++; n += k; if (k) s++ } if (n < this.alive) this.lastOut = this.time; this.squadsLeft = s; this.alive = n }

  // ---- Second chance ----
  get chanceOpen() { const t = this.time; return this.state !== 'over' && (t < CHANCE || t < RESCUE.to && this.alive < RESCUE.n + (RESCUE.m - RESCUE.n) * (t - CHANCE) / (RESCUE.to - CHANCE)) }
  pairs(dt) {
    for (const q of this.queue) if (q.at <= this.time) { const a = this.byId[q.id]; if (a.state !== 'duelwait') { a.state = 'duelwait'; if (a.id === HERO) this.teach('chance') } }
    // Yours goes first: a fight you have no part in is decided there and then, and if nobody is waiting, somebody who is out already gets another go. Two seconds after your last moment you stand in it.
    const you = this.byId[HERO]; let D = this.duel
    if (you.state === 'duelwait') {
      if (D && D.a !== HERO && D.b !== HERO) { if (D.state !== 'end') this.settle(D); this.duel = null; const w = this.byId[D.win]; if (w.state === 'duel') this.comeback(w, 'duel'); D = null }
      if (!D && !this.queue.some(q => this.byId[q.id].state === 'duelwait' && this.byId[q.id].squad !== 0)) { const e = this.queue.find(q => this.byId[q.id].squad !== 0), l = e ? null : this.actors.filter(b => b.state === 'dead' && b.squad !== 0 && this.up(b.squad)), b = e ? this.byId[e.id] : l.length ? this.rng.pick(l) : null; if (b) { b.state = 'duelwait'; if (!e) this.queue.push({ id: b.id, at: this.time }) } }
    }
    if (D) {
      const a = this.byId[D.a], b = this.byId[D.b]; D.t -= dt
      if (D.state === 'ready') { if (D.t <= 0) { D.state = 'fight'; D.t = FIGHT; this.events.emit('duelGo', { a: D.a, b: D.b }) } }
      else if (D.state === 'fight') { if (D.t <= 0) this.settle(D) }
      else if (D.t <= 0) { this.duel = null; const w = this.byId[D.win]; if (w.state === 'duel') this.comeback(w, 'duel') }
      return
    }
    if (!this.queue.length) return; const Q = this.queue.filter(q => this.byId[q.id].state === 'duelwait'); if (!Q.length) return
    const one = Q.find(q => q.id === HERO) || Q[0], A = this.byId[one.id], two = Q.find(q => q !== one && this.byId[q.id].squad !== A.squad)
    if (two) return this.duelStart(one.id, two.id)
    // Nobody left to fight and nobody else can come: you simply drop back in. So do you when you are the first one out and nobody is there to fight you yet.
    const all = this.time >= CHANCE && this.queue.length === Q.length; for (const q of all ? Q : one.id === HERO && this.time > one.at + 2 ? [one] : []) { this.queue.splice(this.queue.indexOf(q), 1); this.kit(this.byId[q.id], this.parts.makeGun(this.sidearm(), 0)); this.comeback(this.byId[q.id], 'free') }
  }
  // Time is up: whoever is better off
  settle(D) { const a = this.byId[D.a], b = this.byId[D.b], p = a.hp + a.armor, q = b.hp + b.armor, w = p > q || (p === q && this.rng.next() < .5) ? a : b, l = w === a ? b : a; l.state = 'dead'; l.hp = 0; this.duelOver(w.id, l.id); this.check(l.squad) }
  sidearm() { const G = this.parts.GUNS; for (const k in G) if (G[k].kind === 'pistol') return k; return Object.keys(G)[0] }
  kit(a, g) { this.strip(a); a.guns[0] = g; const k = this.parts.GUNS[g.id].ammo; a.ammo[k] = pile(k) * 2 }
  stand(a, p) { a.x = p.x; a.y = p.y; a.z = p.z; a.vx = a.vy = a.vz = 0; a.yaw = a.cmd.yaw = p.yaw ?? a.yaw; a.pitch = a.cmd.pitch = 0; a.stance = 'stand'; a.vehicle = null; a.seat = -1; a.aimT = a.reloadT = a.plateT = a.reviveT = a.bleed = 0; a.hp = 100; if ('hand' in a) { a.hand = ''; a.handT = 0; a.act = '' } this.combat.fresh?.(a) }
  duelStart(p, q) {
    const a = this.byId[p], b = this.byId[q], G = this.parts.GUNS, sp = this.world.duelArena.spawns, id = this.rng.pick(Object.keys(G).filter(k => ['ar', 'smg', 'shotgun', 'pistol'].includes(G[k].kind) && (G[k].tier || 0) < 2)), turn = this.rng.next() < .5 ? 0 : 1
    this.queue = this.queue.filter(o => o.id !== p && o.id !== q)
    for (const [o, i] of [[a, 0], [b, 1]]) { this.kit(o, this.parts.makeGun(id, 1)); o.state = 'duel'; this.stand(o, sp[(i + turn) % 2]); o.armor = 100 }
    this.duel = { a: p, b: q, t: READY, state: 'ready', gun: id, win: 0 }; this.events.emit('duel', { a: p, b: q, gun: id }); if (p === HERO || q === HERO) this.beat('duel')
  }
  duelOver(win, lose) {
    this.duel.state = 'end'; this.duel.t = 1.8; this.duel.win = win; this.stats[lose - 1].by = win; this.stats[lose - 1].out = this.time; this.events.emit('duelEnd', { winner: win, loser: lose })
    if (win === HERO) { this.note('duelWon', { id: lose }); this.beat('duel') } else if (lose === HERO) { this.note('duelLost', { ...this.gotBy(this.byId[HERO], this.byId[win]), id: win }); this.beat('duel') }
  }
  // Back in by parachute, over a mate if one is standing, always over land.
  comeback(a, how) {
    const z = this.zone, m = this.squads[a.squad].ids.map(i => this.byId[i]).find(b => b !== a && b.state === 'alive'); let x = z.nx, zz = z.nz
    for (let i = 0; i < 40; i++) { const w = this.rng.next() * 6.283, d = m ? this.rng.range(8, 26) : Math.sqrt(this.rng.next()) * z.nr * .8; x = (m ? m.x : z.nx) + Math.sin(w) * d; zz = (m ? m.z : z.nz) + Math.cos(w) * d; if (this.world.height(x, zz) > this.world.water + .8) break }
    a.state = 'fall'; this.stand(a, { x, y: this.world.height(x, zz) + 170, z: zz, yaw: Math.atan2(z.nx - x, z.nz - zz) }); a.vy = -18; a.armor = how === 'duel' ? 50 : 0
    this.events.emit('back', { id: a.id, how }); this.squadNote(a.squad, 'back', { id: a.id, how }); this.count()
  }

  // ---- Buy station ----
  stationNear(a) { for (const s of this.stations) if (hyp(a, s) < SHOP && Math.abs(a.y - s.y) < 2) return s; return null }
  mateOut(a) { for (const id of this.squads[a.squad].ids) { const b = this.byId[id]; if (b !== a && b.state === 'dead' && !this.waits(id) && !(this.duel && this.duel.state !== 'end' && (this.duel.a === id || this.duel.b === id))) return b } return null }
  canBuy(a, item) {
    if (!(item in PRICES)) return 'unknown'; if (a.state !== 'alive') return 'state'; if (!this.stationNear(a)) return 'far'
    if (item === 'plates' && a.plates >= CAP.plates) return 'full'; if (item === 'mate' && !this.mateOut(a)) return 'nobody'; if ((item === 'strike' || item === 'selfrevive') && a.items[item]) return 'have'
    return a.cash >= PRICES[item] ? true : 'cash'
  }
  buy(a, item) {
    if (this.canBuy(a, item) !== true) return false
    a.cash -= PRICES[item]; this.stats[a.id - 1].spent += PRICES[item]
    if (item === 'plates') a.plates = Math.min(CAP.plates, a.plates + 3)
    else if (item === 'mate') { const b = this.mateOut(a); this.kit(b, this.parts.makeGun(this.sidearm(), 1)); this.comeback(b, 'bought') }
    else if (item === 'gear') this.gear(a)
    else { a.items[item] = 1; if (a.id === HERO) this.teach(item) }
    this.events.emit('buy', { id: a.id, item }); this.squadNote(a.squad, 'buy', { id: a.id, item }); if (a.id === HERO) this.beat('buy'); return true
  }
  // Gear: two very good guns for near and far, all their ammunition and three plates. What you carried falls to the ground.
  gear(a) {
    const G = this.parts.GUNS, of = k => { const l = Object.keys(G).filter(id => k.includes(G[id].kind) && (G[id].tier || 0) > 0); return l.length ? this.rng.pick(l) : null }, l = [of(['ar', 'lmg']), of(['smg', 'marksman', 'sniper', 'shotgun'])]
    const old = a.guns.filter(Boolean).map(g => ['gun', g, 1]); if (old.length) this.spill(old, a.x, a.y, a.z, .8)
    l.forEach((id, i) => { if (!id) return; a.guns[i] = this.parts.makeGun(id, 3); a.ammo[G[id].ammo] = cap(G[id].ammo) }); a.slot = 0; a.reloadT = a.aimT = 0; a.plates = Math.min(CAP.plates, a.plates + 3)
  }
  // ---- Strike: eight shells where you look, after a warning everybody can hear ----
  strike(a) {
    if (a.state !== 'alive' || !a.items.strike) return false
    const p = Math.max(-1.2, Math.min(.3, a.pitch)), c = Math.cos(p), dx = Math.sin(a.yaw) * c, dy = Math.sin(p), dz = Math.cos(a.yaw) * c, h = this.world.ray(a.x, a.y + a.eye, a.z, dx, dy, dz, 250); if (!h) return false
    a.items.strike--; const b = { x: a.x + dx * h.t, y: a.y + a.eye + dy * h.t, z: a.z + dz * h.t, by: a.id, t: 3.6, n: 0 }; this.bombs.push(b)
    this.events.emit('strike', { id: a.id, x: b.x, y: b.y, z: b.z }); if (a.id === HERO) this.note('strike', {}); return true
  }
  shells(dt) {
    for (let i = this.bombs.length - 1; i >= 0; i--) {
      const b = this.bombs[i]; b.t -= dt; if (b.t > 0) continue
      const w = this.rng.next() * 6.283, d = b.n ? Math.sqrt(this.rng.next()) * 10 : 0, x = b.x + Math.sin(w) * d, z = b.z + Math.cos(w) * d, y = this.world.floorAt(x, b.y + 2, z), by = this.byId[b.by]
      if (this.combat.explode) this.combat.explode(x, y + .3, z, { radius: 7.5, dmg: 165, by, kind: 'strike' }); else this.events.emit('boom', { x, y, z, kind: 'strike' })
      b.t = .28; if (++b.n >= 8) this.bombs.splice(i, 1)
    }
  }
  ping(a, p) { const kind = p.kind || 'go'; this.pings[a.squad] = { x: p.x, y: p.y, z: p.z, t: this.time, kind, by: a.id }; this.events.emit('ping', { id: a.id, squad: a.squad, x: p.x, y: p.y, z: p.z, kind }) }

  // ---- Contracts ----
  contractOf(s) { for (const k of this.contracts) if (k.state === 'active' && k.squad === s) return k; return null }
  // A new one lies somewhere in the next circle, away from the others.
  offer(n) {
    const z = this.zone, L = this.world.lootSpots; let best = null, far = -1
    for (let i = 0; i < 14; i++) {
      const s = L.length > 8 ? this.rng.pick(L) : this.loot.length ? this.rng.pick(this.loot) : null; if (!s) return
      if ((s.x - z.nx) ** 2 + (s.z - z.nz) ** 2 > (z.nr * (z.phase ? .95 : 1.25)) ** 2) continue
      let d = 1e9; for (const k of this.contracts) if (k.state === 'open') d = Math.min(d, hyp(k, s)); if (d > far) { far = d; best = s }
    }
    if (!best || far < 14) return
    const a = this.rng.next() * 6.283, h = this.world.ray(best.x, best.y + .5, best.z, Math.sin(a), 0, Math.cos(a), 1.6), d = h ? Math.max(0, h.t - .45) : 1.2, x = best.x + Math.sin(a) * d, zz = best.z + Math.cos(a) * d
    this.contracts.push({ id: this.next++, kind: ['crates', 'scout', 'hunt'][n], state: 'open', squad: -1, x, y: this.world.floorAt(x, best.y + .4, zz), z: zz, ry: a, goals: [], left: 0, stay: 0, target: -1, seen: 0 }); if (this.siteGrid) this.sites()
  }
  accept(a, k) {
    if (k.state !== 'open' || this.contractOf(a.squad)) return false
    if (k.kind === 'crates') {
      const l = this.crates.filter(c => !c.open && !c.air && c.tier < 4 && !c.mark && hyp(c, a) > 6 && this.inZone(c.x, c.z)).sort((p, q) => hyp(p, a) - hyp(q, a)).slice(0, 3); if (l.length < 2) k.kind = 'scout'
      else { k.goals = l.map(c => { c.mark = a.squad + 1; return { x: c.x, y: c.y, z: c.z, crate: c.id, done: false } }); k.left = CRATES }
    }
    if (k.kind === 'hunt') {
      let t = -1, d = 1e9; for (const b of this.actors) if (b.squad !== a.squad && b.state === 'alive') { const e = Math.abs(hyp(a, b) - 90); if (e < d) { d = e; t = b.squad } }
      if (t < 0) k.kind = 'scout'; else { k.target = t; k.left = HUNT; k.goals = [{ x: 0, y: 0, z: 0, done: false }]; this.track(k) }
    }
    if (k.kind === 'scout') {
      const z = this.zone, P = this.world.pois.filter(p => { const d = hyp(p, a); return d > 45 && d < 190 && (p.x - z.nx) ** 2 + (p.z - z.nz) ** 2 < z.nr ** 2 }); let g = P.length ? this.rng.pick(P) : null
      for (let i = 0; !g && i < 30; i++) { const w = this.rng.next() * 6.283, d = this.rng.range(45, 110) * (i > 15 ? .5 : 1), x = a.x + Math.sin(w) * d, zz = a.z + Math.cos(w) * d; if (this.world.height(x, zz) > this.world.water + 1 && (this.inZone(x, zz) || i > 25)) g = { x, z: zz } }
      g ||= { x: z.nx, z: z.nz }; k.goals = [{ x: g.x, y: this.world.height(g.x, g.z), z: g.z, r: 14, done: false }]; k.left = SCOUT
    }
    k.state = 'active'; k.squad = a.squad; this.sites(); this.events.emit('contract', { squad: a.squad, kind: k.kind, done: false, by: a.id }); if (a.squad === 0) { this.beat('contract'); this.teach(k.kind) } return true
  }
  // The hunted squad shows on the map every few seconds, roughly, not all the time.
  track(k) { const b = this.squads[k.target].ids.map(i => this.byId[i]).find(b => HERE[b.state]); if (b) { const g = k.goals[0], w = this.rng.next() * 6.283, d = this.rng.next() * 12; g.x = b.x + Math.sin(w) * d; g.y = b.y; g.z = b.z + Math.cos(w) * d; g.r = 20 } k.seen = 6 }
  swapGoal(k, g) { const c = this.crates.filter(c => !c.open && !c.air && !c.mark && c.tier < 4 && this.inZone(c.x, c.z)).sort((p, q) => hyp(p, g) - hyp(q, g))[0]; if (!c) { g.done = true; return } c.mark = k.squad + 1; g.x = c.x; g.y = c.y; g.z = c.z; g.crate = c.id }
  jobs(dt) {
    let open = 0, stale = false
    for (const k of this.contracts) {
      if (k.state === 'open') { open++; if (!this.inZone(k.x, k.z)) { k.state = 'gone'; stale = true } continue }
      k.left -= dt; let end = 0 // 1 done, 2 done by somebody else, 3 failed
      if (!this.inIt(k.squad)) end = 3
      else if (k.kind === 'hunt') { k.seen -= dt; if (k.seen <= 0) this.track(k); const q = this.squads[k.target]; let up = false; for (const id of q.ids) { const s = this.byId[id].state; if (HERE[s] || UP[s]) up = true } if (!up) end = q.last === k.squad ? 1 : 2 }
      else if (k.kind === 'crates') { if (k.goals.every(g => g.done)) end = 1 }
      else { const g = k.goals[0]; let in_ = false; for (const id of this.squads[k.squad].ids) { const a = this.byId[id]; if (a.state === 'alive' && hyp(a, g) < g.r && Math.abs(a.y - g.y) < 14) in_ = true } if (in_) { k.stay += dt; if (k.stay >= STAY) { g.done = true; this.squads[k.squad].ahead = Math.min(STORM.length, this.zone.phase + 2); end = 1 } } }
      if (!end && k.left <= 0) end = 3; if (end) { this.close(k, end); stale = true }
    }
    if (stale) { this.contracts = this.contracts.filter(k => k.state === 'open' || k.state === 'active'); this.sites() }
    if (this.tick % 60 === 0 && this.time > QUIET.from && this.squadsLeft <= LAST.squads && this.squadsLeft > 1 && this.time - this.lastOut > LAST.still) this.showdown()
    this.fill -= dt; if (this.fill <= 0) { this.fill = 22; if (open < (this.zone.phase < 2 ? 8 : this.zone.phase < 5 ? 4 : 0)) this.offer(this.rng.int(0, 2)) }
  }
  showdown() {
    let mine = false; for (const q of this.squads) {
      const a = q.ids.map(i => this.byId[i]).find(o => o.state === 'alive'); if (!a || this.contractOf(a.squad)) continue
      let t = -1, d = 1e9; for (const o of this.actors) if (o.squad !== a.squad && o.state === 'alive') { const e = hyp(a, o); if (e < d) { d = e; t = o.squad } } if (t < 0) continue
      const k = { id: this.next++, kind: 'hunt', state: 'active', squad: a.squad, x: a.x, y: a.y, z: a.z, ry: 0, goals: [{ x: 0, y: 0, z: 0, done: false }], left: LAST.last, stay: 0, target: t, seen: 0, last: true }; this.track(k); this.contracts.push(k); if (a.squad === 0) mine = true
    }
    if (mine) { this.events.emit('contract', { squad: 0, kind: 'hunt', done: false, by: 0, last: true }); this.beat('contract') }
  }
  close(k, end) {
    if (k.last && end === 3) { k.state = 'gone'; return } // nobody took this one, so nobody failed it
    const won = end < 3, pay = end === 1 ? PAY[k.kind] : end === 2 ? PAY.lost : 0; k.state = won ? 'done' : 'failed'; for (const c of this.crates) if (c.mark === k.squad + 1) c.mark = 0
    for (const id of this.squads[k.squad].ids) { const a = this.byId[id]; if (HERE[a.state]) { if (pay) this.pay(a, pay); if (won) this.stats[id - 1].contracts++ } }
    this.events.emit('contract', { squad: k.squad, kind: k.kind, done: won, failed: !won, pay, late: end === 2 }); if (k.squad === 0) { this.beat('contract'); if (won) this.note('contract', { kind: k.kind, pay }) }
  }

  // ---- Storm, plane, supply drops ----
  inZone(x, z) { const o = this.zone; return (x - o.nx) ** 2 + (z - o.nz) ** 2 <= o.nr * o.nr }
  storm(dt) {
    const z = this.zone; if (!z.on || z.phase >= STORM.length) return; z.t -= dt; const P = STORM[z.phase], from = this.circles[z.phase]
    if (z.moving) { const k = Math.min(1, Math.max(0, 1 - z.t / P.move)); z.x = from.x + (z.nx - from.x) * k; z.z = from.z + (z.nz - from.z) * k; z.r = from.r + (z.nr - from.r) * k }
    if (z.t > 0) return
    if (!z.moving) { z.moving = true; z.t = P.move; z.dmg = P.dmg; this.events.emit('zone', { phase: z.phase, moving: true }); this.teach('storm'); this.beat('zone'); return }
    z.x = z.nx; z.z = z.nz; z.r = z.nr; z.phase++; z.moving = false; if (z.phase >= STORM.length) { z.r = 0; z.t = 0; return }
    const n = this.circles[z.phase + 1]; z.nx = n.x; z.nz = n.z; z.nr = n.r; z.t = Math.round(STORM[z.phase].wait * this.patience(z.phase)); this.events.emit('zone', { phase: z.phase, moving: false }); this.beat('zone')
  }
  salt(a) {
    const z = this.zone; if (!HERE[a.state] || (a.x - z.x) ** 2 + (a.z - z.z) ** 2 <= z.r * z.r) return
    this.stats[a.id - 1].storm += z.dmg; if (a.id === HERO) this.teach('inStorm'); this.events.emit('salt', { id: a.id, dmg: z.dmg }); this.combat.hurt(a, z.dmg, null, { storm: true })
  }
  fly(dt) {
    const p = this.plane; if (p.gone) return; p.t += dt; const d = p.t * PLANE.speed; p.x = p.ox + p.dx * d; p.z = p.oz + p.dz * d
    if (!p.open && p.t >= p.from) { p.open = true; this.zone.on = true; this.events.emit('doorOpen', {}); this.teach('jump') }
    const end = p.t >= p.len - p.from; let left = 0
    for (const a of this.actors) if (a.state === 'plane') {
      const you = a.id === HERO, k = you ? (p.side || 1) * 1.12 : 0, f = you ? .55 : 0; a.x = p.x + p.dz * k + p.dx * f; a.y = p.y; a.z = p.z - p.dx * k + p.dz * f // you stand at the open door
      if (p.open && (a.cmd.jump || end || (you && !a.bot && p.t >= (p.auto ?? 1e9)))) { a.state = 'fall'; a.vx = p.dx * PLANE.speed * .7; a.vz = p.dz * PLANE.speed * .7; a.vy = -4; const s = you ? (p.side || 1) * 1.7 : (a.id % 4 - 1.5) * 1.6; a.x += p.dz * s; a.z -= p.dx * s; a.y -= 3; this.events.emit('jumped', { id: a.id }); if (a.id === HERO) { this.teach('fall'); this.beat('drop') } } else left++
    }
    if (!left && this.state === 'plane') { this.state = 'play'; this.events.emit('allOut', {}) }
    if (p.t > p.len + 6) p.gone = true
  }
  supply(dt) {
    const t = this.time, k = this.dropped, late = k >= DROPS.length
    if (late ? k < DROPS.length + QUIET.most && t > QUIET.from && t - this.lastOut > QUIET.still && t - this.lastDrop > QUIET.gap && this.zone.nr > 4 : t - this.plane.from > DROPS[k]) {
      this.dropped++; this.lastDrop = t; const z = this.zone, w = this.world
      for (let i = 0; i < 40; i++) {
        const a = this.rng.next() * 6.283, d = Math.sqrt(this.rng.next()) * z.nr * .75, x = z.nx + Math.sin(a) * d, zz = z.nz + Math.cos(a) * d, y = w.height(x, zz), h = w.ray(x, y + 60, zz, 0, -1, 0, 80)
        if (y < w.water + .8 || (h && h.t < 59.3 && i < 39)) continue // not into the sea, not onto a roof
        const c = { id: this.next++, x, y: y + 150, z: zz, ry: this.rng.next() * 6.283, tier: 4, open: false, mark: 0, air: true, gy: y }; this.crates.push(c); this.events.emit('drop', { id: c.id, x, z: zz }); this.teach('drop'); this.beat('drop'); break
      }
    }
    for (let i = this.crates.length - 1; i >= 0; i--) { const c = this.crates[i]; if (c.tier < 4) break; if (!c.air) continue; c.y -= dt * (c.y - c.gy > 12 ? 9.5 : 6); if (c.y <= c.gy) { c.y = c.gy; c.air = false; this.sites(); this.events.emit('dropLand', { id: c.id, x: c.x, y: c.y, z: c.z }) } } // supply drops are always the last in the list
  }

  // ---- One step ----
  step(dt) {
    const n = this.events.list.length, D = this.duel
    this.time += dt; this.tick++
    this.bots.step(dt)
    if (D && D.state === 'ready') for (let i = 0; i < 2; i++) { const c = this.byId[i ? D.b : D.a].cmd; c.mx = c.mz = 0; c.fire = c.jump = c.grenade = c.melee = c.crouch = c.prone = false }
    this.combat.step(dt)
    this.fly(dt); this.hands(dt); this.shells(dt)
    if (this.state !== 'over') {
      this.storm(dt); this.pairs(dt); this.supply(dt)
      const t = this.tick; for (let i = 0; i < this.actors.length; i++) { const a = this.actors[i]; if ((t + i) % 6 === 0 && a.state === 'alive' && !a.vehicle) this.gather(a); if ((t + i) % 60 === 0) this.salt(a) }
      if (t % 10 === 0) this.jobs(dt * 10)
      if (t % 30 === 0) { this.count(); this.watchHero() }
    }
    if (this.trash > 60) this.sweep()
    this.listen(n)
  }
  // Statistics come from what everybody can see: the events of this step.
  listen(n) {
    const L = this.events.list, me = this.byId[HERO]
    for (let i = n; i < L.length; i++) {
      const e = L[i]
      if (e.type === 'shot') { const s = this.stats[e.id - 1]; if (s) { s.shots++; if (e.id !== HERO && HERE[me.state] && this.byId[e.id].squad !== 0 && (e.x - me.x) ** 2 + (e.z - me.z) ** 2 < 3600) this.beat('fight') } }
      else if (e.type === 'hit') { const t = this.stats[e.id - 1], b = e.by ? this.stats[e.by - 1] : null; if (t) t.taken += e.amount || 0; if (b && e.by !== e.id) { b.hits++; b.dealt += e.amount || 0; if (e.head) b.heads++; if (e.by === HERO || e.id === HERO) this.beat('fight') } }
      else if (e.type === 'kill') { if (e.by) this.squads[this.byId[e.id].squad].last = this.byId[e.by].squad; if (e.id === HERO) this.stats[0].how = e.how || (e.by ? 'shot' : 'storm') }
      else if (e.type === 'plate' && e.id) this.stats[e.id - 1].worn++
      else if (e.type === 'land' && e.id === HERO && !this.landed) { this.landed = true; this.note('land', { at: this.placeOf(me.x, me.z) }); this.beat('drop'); this.teach('loot') }
    }
  }

  // ---- For you: what is taught, what to do next, and the story of the match ----
  teach(k) { if (!k || this.taught[k]) return; this.taught[k] = true; this.events.emit('teach', { key: k, id: HERO }) }
  // Something worth remembering happened to you just now. [seconds, what], for measuring the pace.
  beat(k) { const l = this.beats[this.beats.length - 1]; if (!l || this.time - l[0] > 1 || l[1] !== k) this.beats.push([Math.round(this.time * 10) / 10, k]); if (this.beats.length > 400) this.beats.shift() }
  note(k, o) { if (this.log.length < 200 && !this.story) this.log.push({ t: Math.round(this.time), k, ...o }) }
  squadNote(s, k, o) { if (s === 0) this.note(k, o) }
  placeOf(x, z) { let b = null, d = 1e9; for (const p of this.world.pois) { const e = Math.sqrt((p.x - x) ** 2 + (p.z - z) ** 2) - p.r; if (e < d) { d = e; b = p } } return b && d < 60 ? b.name : '' }
  watchHero() {
    const a = this.byId[HERO]; if (a.state !== 'alive') return
    if (!this.taught.crate || !this.taught.contract || !this.taught.buy) { const l = this.siteGrid.near(a.x, a.z, 22); for (let i = 0; i < l.length; i++) { const t = l[i].type; if (t === 'crate' && hyp(a, l[i]) < 9) this.teach('crate'); else if (t === 'contract' && l[i].o.state === 'open') this.teach('contract'); else if (t === 'station' && a.cash >= PRICES.plates) this.teach('buy') } }
    if (!this.inZone(a.x, a.z) && this.zone.on && !this.zone.moving && this.zone.t < 45) this.teach('move')
    if (this.plane.gone && this.time > 60) this.teach('map')
    if (a.guns[0] && a.guns[1]) this.teach('swap')
  }
  // The one thing most worth doing now: {key, x, y, z, d} or null. The screen puts words to it.
  advice(a) {
    if (a.state !== 'alive') return null; const S = this.squads[a.squad], z = this.zone, at = (key, o, more) => ({ key, x: o.x, y: o.y ?? a.y, z: o.z, d: Math.round(hyp(a, o)), ...more })
    // `floor` 1: it is upstairs, -1: downstairs. `go`: the door or the stairs to take first. `d`: metres to walk
    const to = (key, r, more) => ({ ...at(key, r.o, more), d: Math.round(r.walk), floor: r.floor, go: r.go }), pick = (key, l, ok) => this.sign.pick(a, key, this.time, l, ok), open = c => !c.open && !c.air, inside = o => this.inZone(o.x, o.z)
    for (const id of S.ids) { const b = this.byId[id]; if (b !== a && b.state === 'down' && hyp(a, b) < 70) return to('mate', this.sign.route(a, b), { id }) }
    const out = Math.sqrt((a.x - z.nx) ** 2 + (a.z - z.nz) ** 2) - z.nr, inStorm = z.on && (a.x - z.x) ** 2 + (a.z - z.z) ** 2 > z.r * z.r
    if (inStorm || (z.on && out > 0 && (z.moving || z.t < 20 + out / 5))) { const k = z.nr * .8 / (out + z.nr || 1); return at('storm', { x: z.nx + (a.x - z.nx) * k, z: z.nz + (a.z - z.nz) * k }, { d: Math.round(Math.max(0, out)), hot: inStorm }) }
    if (!a.guns[0] && !a.guns[1]) { // every crate holds a gun too
      const r = pick('gun', () => { const l = this.lootGrid.near(a.x, a.z, 110).filter(o => o.kind === 'gun'); for (const c of this.crates) if (open(c)) l.push(c); return l }, o => o.kind === 'gun' ? !o.taken : open(o)); if (r) return to('gun', r) }
    if (a.armor <= 100 && a.plates && !a.plateT) return at('plate', a)
    const k = this.contractOf(a.squad); if (k) { const more = { kind: k.kind, left: Math.ceil(k.left) }; if (k.kind === 'hunt') { const g = k.goals.find(g => !g.done); if (g) return at('contract', g, more) } else { const r = pick('contract', () => k.goals, g => !g.done && k.goals.includes(g)); if (r) return to('contract', r, more) } }
    const s = this.nearest(a, this.stations, inside), near = s && hyp(a, s) < 170, shop = key => to(key, pick('shop', () => this.stations, inside))
    if (near && a.cash >= PRICES.mate && this.mateOut(a)) return shop('buyMate')
    if (near && a.cash >= PRICES.gear) return shop('buyGear'); if (near && a.cash >= PRICES.selfrevive && !a.items.selfrevive) return shop('buySelf')
    const drop = this.nearest(a, this.crates, c => c.tier === 4 && !c.open && inside(c)); if (drop && hyp(a, drop) < 160) return drop.air ? at('drop', drop) : to('drop', this.sign.route(a, drop))
    const free = k => k.state === 'open' && inside(k), j = this.nearest(a, this.contracts, free); if (j && hyp(a, j) < 150) { const r = pick('job', () => this.contracts, free); return to('job', r, { kind: r.o.kind }) }
    const shut = c => open(c) && inside(c), c = this.nearest(a, this.crates, shut); if (c && hyp(a, c) < 90) return to('crate', pick('crate', () => this.crates, shut))
    if (out > 0) return at('ring', { x: z.nx, z: z.nz }, { d: Math.round(out) })
    return null
  }
  nearest(a, l, ok) { let b = null, d = 1e18; for (let i = 0; i < l.length; i++) { const o = l[i]; if (!ok(o)) continue; const e = (o.x - a.x) ** 2 + (o.z - a.z) ** 2; if (e < d) { d = e; b = o } } return b }
  // Whom you may watch: your mates, or anybody once they are all out. lookOn() goes to the next of them.
  watchable(a) { const ok = b => b !== a && (HERE[b.state] || b.state === 'fall' || b.state === 'chute'), l = this.squadOf(a).filter(ok); return l.length ? l : this.actors.filter(ok) }
  lookOn(a) { const l = this.watchable(a); if (l.length < 2) return false; a.look = l[(l.findIndex(b => b.id === a.look) + 1) % l.length].id; return true }
  // Whose eyes to look through: your own, a fighter's while you wait for your duel, or a mate's once you are out.
  eyes(a) {
    if (UP[a.state] || a.state === 'down') return a; if (a.state === 'duelwait' && this.duel) return this.byId[a.look = this.duel.a]
    if (a.state === 'dead' && (this.waits(a.id) || this.time - this.stats[a.id - 1].out < 3)) return a
    const now = this.byId[a.look], ok = b => b && (HERE[b.state] || b.state === 'fall' || b.state === 'chute'); if (ok(now)) return now
    const mate = this.squads[a.squad].ids.map(i => this.byId[i]).find(ok), foe = this.byId[this.stats[a.id - 1].by], b = mate || (ok(foe) ? foe : this.actors.find(ok)); a.look = b ? b.id : 0; return b || a
  }
  squadOf(a) { return this.squads[a.squad].ids.map(i => this.byId[i]) }
  wrap() { if (!this.story) this.story = { t: Math.round(this.time) } }
  // Everything the last page needs, in plain numbers. The words are the screen's.
  result(id) {
    const a = this.byId[id], s = this.stats[id - 1], q = this.squads[a.squad], t = this.story && a.squad === 0 ? this.story.t : Math.round(this.time)
    return { place: q.place || this.squadsLeft, final: !!q.place, squads: SQUADS, won: q.place === 1, id, alive: UP[a.state] || a.state === 'down' ? 1 : 0, squad: q.name, name: a.name, time: t, lived: Math.round(s.out || t), kills: a.kills, damage: Math.round(s.dealt), taken: Math.round(s.taken), storm: s.storm, shots: s.shots, hits: s.hits, heads: s.heads, far: s.far, crates: s.crates, contracts: s.contracts, revives: s.revives, earned: s.earned, spent: s.spent, worn: s.worn, how: s.how, by: s.by ? { id: s.by, name: this.byId[s.by].name, squad: this.squads[this.byId[s.by].squad].name } : null, got: s.got || null, left: s.left || null, chance: a.duelUsed, mates: q.ids.map(i => { const b = this.byId[i], m = this.stats[i - 1]; return { id: i, name: b.name, kills: b.kills, damage: Math.round(m.dealt), revives: m.revives, up: UP[b.state] ? 1 : 0 } }), log: this.log }
  }
}
export { worth }
