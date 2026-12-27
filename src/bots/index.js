// The 47 others. They play through `cmd` like you do: same speed, same recoil, same guns, and they know only what they have seen, heard, felt or been told (sense.js).
// mind.js who they are, sense.js eyes and ears, plan.js what to do, walk.js getting there, hand.js aiming, talk.js the chat. No drawing; runs in node; everything saves as JSON.
// Work is spread out: a look round every 6 steps each, a thought about every quarter of a second, one path search a step for all of them together.
import { gunStats, GUNS } from '../combat/index.js'
import { worth } from '../match/loot.js'
import { HABITS, LEVEL, clamp, makeMind, mix, wrap } from './mind.js'
import { hear, see, tell } from './sense.js'
import { shoot, turn } from './hand.js'
import { follow, go, halt, roadNet, route, steer, wheel } from './walk.js'
import { hold, press, spotted, think, vital } from './plan.js'
import { say, speak } from './talk.js'
const hyp = Math.hypot, O = { x: 0, z: 0, len: 0, turn: 0, last: false }, NONE = { zoom: 1, kind: 'none', mag: 0, ammo: '' }, UP = { alive: 1, down: 1, fall: 1, chute: 1 }
const HEARD = { shot: 1, hit: 1, break: 1, step: 1, boom: 1, kill: 1, down: 1, revive: 1, zone: 1, duelEnd: 1, strike: 1, land: 1 }
const DOWN = { x: 0, z: 0 }
export class Bots {
  constructor(world, actors, combat, match, rng) {
    this.world = world; this.actors = this.act = actors; this.combat = combat; this.match = match; this.rng = rng; this.events = match.events; this.GUNS = GUNS; this.HABITS = HABITS; this.spotted = (b, a, e, m, d) => spotted(this, b, a, e, m, d)
    this.by = []; this.index = []; actors.forEach((a, i) => { this.by[a.id] = a; this.index[a.id] = i }); this.hero = this.by[1] ? this.by[1].squad : -1; this.cache = new Map(); this.values = new Map()
    this.minds = actors.map(a => makeMind(a, rng, this.hero)); this.squads = match.squads.map(s => ({ ids: s.ids.slice(), lead: 0, seen: {}, x: undefined, z: undefined, plan: null, planT: 0, car: -1, drop: null }))
    this.q = []; this.queue = []; this.tells = []; this.shotT = new Array(64).fill(-99); this.toldT = new Array(64).fill(-99); this.talk = { all: -20, own: -20, own2: {}, last: [], wait: [] }; this.tick = 0; this.now = match.time || 0; this.pingT = -99; this.stuckN = 0; this.first = 0; this.care = 0
    this.net = roadNet(world); this.groups = this.squads.map(s => s.ids.map(id => this.minds[this.index[id]]))
    // Ears: whatever is said in the simulation also lands here. One ear for each list of events, however often a match starts again.
    const E = this.events; if (!E.ear_) { const emit = E.emit; E.emit = function (type, data) { emit.call(this, type, data); if (HEARD[type]) this.ear_.push({ type, ...data }) } } E.ear_ = this.q
  }
  get level() { return LEVEL[this.match.level ?? 1] || LEVEL[1] }
  statsOf(g) { const k = g.id + (g.rarity | 0); let s = this.cache.get(k); if (!s) { s = gunStats(g); this.cache.set(k, s) } return s }
  stats(a) { const g = a.guns[a.slot]; return g ? this.statsOf(g) : NONE }
  worth(g) { const k = g.id + (g.rarity | 0); let v = this.values.get(k); if (v === undefined) { v = worth(g, gunStats); this.values.set(k, v) } return v }
  spread(a) { return this.combat.spreadOf(a) }
  get crates() { return this.match.crates || [] }
  squadOf(b) { return this.groups[this.act[this.index[b.id]].squad] }
  actOf(b) { return this.act[this.index[b.id]] }
  mindOf(a) { return this.minds[this.index[a.id]] }
  // From above: nobody can stand on a pitched roof, they slide off. The nearest place down its slope where one can, a few metres past the edge: nobody lands to the metre.
  flat(x, z) { const W = this.world; for (let k = 0, off = 0; k < 22; k++) { if (W.slick(x, W.floorAt(x, 300, z), z, DOWN) > 0) off = 0; else if (!k || ++off > 2) break; x += DOWN.x * 1.6; z += DOWN.z * 1.6 } return { x, z } }
  // Would the use button help this person now? The match knows its own rule: how far, how high, what is in between.
  canHelp(a, id) { const n = this.match.nearby(a); return !!n && n.type === 'revive' && n.id === id }
  floor(p) { return this.world.floorAt(p.x, (p.y ?? this.world.height(p.x, p.z)) + 1.6, p.z) }
  itemNear(a, id) { const l = this.match.lootNear(a.x, a.z, 14); for (let i = 0; i < l.length; i++) if (l[i].id === id) return l[i]; return null }
  placeOf(x, z) { const p = this.match.placeOf?.(x, z); return typeof p === 'string' && p ? p : 'there' }
  zoneOut(x, z, next) { const o = this.match.zone; if (!o || !o.on) return false; return next ? hyp(x - o.nx, z - o.nz) > o.nr : hyp(x - o.x, z - o.z) > o.r - 1 }
  // Whom the squad follows: you, as long as you are in it; otherwise the first one standing.
  leader(s) { const S = this.squads[s], me = this.by[1]; if (s === this.hero && UP[me.state]) return me; const l = this.by[S.lead]; if (l && l.state === 'alive') return l; for (const id of S.ids) if (this.by[id].state === 'alive') { S.lead = id; return this.by[id] } return null }
  ask(b) { if (!b.ask) { b.ask = 1; this.queue.push(b.id) } }
  tellMates(b, a, id, m) { for (const o of this.squadOf(b)) { const c = this.actOf(o); if (o === b || !c.bot || c.state !== 'alive' || hyp(c.x - a.x, c.z - a.z) > 160 || this.tells.length > 60) continue; this.tells.push({ at: this.now + .5 + this.rng.next() * .9, to: o.id, id, x: m.x, y: m.y, z: m.z }) } }
  intent(a) { return this.mindOf(a)?.why || '' }

  step(dt) {
    this.now = this.match.time; this.tick++; const { minds, act, now, tick, q } = this; if (this.first === 0) { this.first = 1; for (const s of this.squads) this.pickDrop(s) }
    for (let i = 0; i < q.length; i++) { hear(this, q[i]); this.gossip(q[i]) } q.length = 0
    for (let i = this.tells.length - 1; i >= 0; i--) { const t = this.tells[i]; if (t.at <= now) { tell(this, minds[this.index[t.to]], null, t.id, t); this.tells.splice(i, 1) } }
    while (this.queue.length) { const b = minds[this.index[this.queue.shift()]], a = this.actOf(b); if (b.goal && a.bot && (a.state === 'alive' || a.state === 'duel' || a.state === 'down')) { route(this, b, a); break } b.ask = 0 }
    // Everybody sees how many squads are left. When it goes faster than the clock, people get careful: fewer fights picked, more houses held. When there are many left late on, bolder.
    if (tick % 60 === 1) { const t = now / 60, L = this.match.squadsLeft || 12, plan = t < 1 ? 12 : t < 4 ? 12 - (t - 1) * .9 : t < 7 ? 9.3 - (t - 4) * 1.2 : t < 10 ? 5.7 - (t - 7) * 1.05 : 2; let n = 0; for (const a of act) if (a.state === 'alive') n++; const men = t < 1.5 ? 0 : t < 5 ? 34 - (t - 1.5) * 3 : t < 10 ? 23.5 - (t - 5) * 3.3 : 5; this.care = clamp(Math.max((plan - L) / 2.5, (men - n) / 5), -.5, t > 7.2 ? 0 : 1) }
    this.thinks = 5; for (let i = 0; i < act.length; i++) if (act[i].bot) this.one(minds[i], act[i], dt, i + tick)
    speak(this)
  }
  one(b, a, dt, n) {
    const c = a.cmd, st = a.state; c.fire = c.aim = c.jump = c.crouch = c.prone = c.sprint = c.reload = c.use = c.plate = c.melee = c.grenade = c.chute = false; c.slot = -1; c.mx = c.mz = 0; c.yaw = a.yaw; c.pitch = a.pitch
    if (b.st !== st) this.changed(b, a, b.st, st)
    if (st === 'plane') return this.ride(b, a); if (st === 'fall' || st === 'chute') return this.air(b, a, dt, n); if (st !== 'alive' && st !== 'duel' && st !== 'down') return
    b.calm += dt; b.fear = Math.max(0, b.fear - dt * .13); if (n % 6 === 0) { see(this, b, a); const m = b.mem[b.tgt]; if (m && m.v) b.calm = 0 }
    if (this.now >= (b.due || 0) && this.thinks > 0) { this.thinks--; b.still = b.low = false; b.due = this.now + .19 + this.rng.next() * .09; think(this, b, a) }
    if (a.vehicle !== null) return this.car(b, a, dt); if (b.car && b.car.p.length && st === 'alive' && !b.use) b.car = null
    const m = b.mode === 'fight' && b.tgt ? b.mem[b.tgt] : null; O.x = O.z = O.len = O.turn = 0; O.last = false; if (m) this.battle(b, a, m, dt); else this.quiet(b, a, dt, n)
    if (b.hop) { b.hop = 0; c.jump = a.stance === 'stand' } if (b.slot !== undefined && b.slot !== null && b.slot >= 0) { if (a.slot !== b.slot && a.guns[b.slot]) c.slot = b.slot; else b.slot = -1 }
    if (st === 'down') { c.fire = c.aim = c.sprint = c.jump = false }
  }
  changed(b, a, was, st) {
    b.st = st; b.use = null; b.goal = null; b.path.length = 0; b.pi = 0; b.tgt = 0; b.mode = ''; b.tac = ''; b.cov = null; b.nade = null; b.wy = b.wp = 0; b.stuck = 0; b.plateT = 0; b.car = null; b.saves = 0; b.due = 0
    if (st === 'dead' || st === 'duelwait' || st === 'duel') { b.mem = {}; b.noise = [] } if (st === 'down') { b.why = 'down'; say(this, b, a, 'help', this.where(b, a), .9) }
    if (st === 'alive' && (was === 'fall' || was === 'chute')) { const S = this.squads[a.squad]; S.down ??= this.now; b.why = 'landed'; b.fails = 0; if (this.now < 130) say(this, b, a, 'land', { place: this.placeOf(a.x, a.z) }, .25) }
    if (st === 'fall' && was !== 'plane') { const L = this.leader(a.squad), Z = this.match.zone; b.drop = L && L !== a ? this.flat(L.x + 4, L.z + 4) : this.flat(mix(a.x, Z.nx, .3), mix(a.z, Z.nz, .3)); b.why = 'coming back' }
    if (st === 'alive' && was === 'down') { b.calm = 0; say(this, b, a, 'thanks', { who: '' }, .4) }
  }
  where(b, a) { let n = null; for (const k in b.mem) if (!n || b.mem[k].t > n.t) n = b.mem[k]; if (!n) return { dir: 'somewhere' }; const d = Math.round(Math.atan2(n.x - a.x, n.z - a.z) / (Math.PI / 4) + 8) % 8; return { dir: ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][d] } }

  // ---- The plane and the way down
  pickDrop(S) {
    const { rng, world } = this, lead = this.minds[this.index[S.ids[0]]], P = world.pois, p = this.match.plane; let sum = 0; const w = P.map(q => { let n = 0; for (const s of world.lootSpots) if (hyp(s.x - q.x, s.z - q.z) < q.r) n++; const off = p ? Math.abs((q.x - p.x) * p.dz - (q.z - p.z) * p.dx) : 0, v = n < 4 ? .01 : mix(Math.sqrt(n), n * .3, lead.hot) * (off > 190 ? .4 : 1); sum += v; return v }); let r = rng.next() * sum, i = 0; while (i < P.length - 1 && (r -= w[i]) > 0) i++
    // the hot-headed drop onto others, most look for a house where nobody else is heading
    const q = P[i], l = world.lootSpots; let h = null, v = -1e9; for (let k = 0, n = 0; k < 160 && n < 9; k++) { const s = l[Math.floor(rng.next() * l.length)]; if (hyp(s.x - q.x, s.z - q.z) > q.r + 25) continue; n++; let near = 160; for (const o of this.squads) if (o !== S && o.drop) near = Math.min(near, hyp(o.drop.x - s.x, o.drop.z - s.z)); const w = near * (1.1 - lead.hot) + rng.next() * 25; if (w > v) { v = w; h = s } } S.drop = { x: h ? h.x : q.x, z: h ? h.z : q.z, name: q.name }; S.x = S.drop.x; S.z = S.drop.z
    // each of them takes another door
    const D = []; for (const b of world.buildings) { const d = hyp(b.x - S.x, b.z - S.z); if (d < 48) for (const e of b.doors) D.push([d + rng.next() * 24, e, b.id]) } D.sort((a, b) => a[0] - b[0]); const used = {}
    for (const id of S.ids) { const b = this.minds[this.index[id]]; let e = D.find(o => !used[o[2]] && (used[o[2]] = 1)); e ??= D[Math.floor(rng.next() * D.length)]; b.drop = e ? this.flat(e[1].x, e[1].z) : this.flat(S.x + rng.range(-8, 8), S.z + rng.range(-8, 8)); b.jumpAt = 38 + rng.next() * 34 }
  }
  ride(b, a) {
    const p = this.match.plane, me = this.by[1]; if (!p.open) return; if (a.squad === this.hero && !me.bot) { if (me.state !== 'plane') { b.jumpT ??= this.now + .3 + this.rng.next() * .9; if (this.now > b.jumpT) { a.cmd.jump = true; b.why = 'jumping with you' } } return }
    const t = b.drop, along = (t.x - p.x) * p.dx + (t.z - p.z) * p.dz; b.why = `dropping at ${this.squads[a.squad].drop.name}`; if (along < b.jumpAt) a.cmd.jump = true
  }
  air(b, a, dt, n) {
    const c = a.cmd, me = this.by[1]; if (a.squad === this.hero && !me.bot && UP[me.state] && a.id !== 1 && n % 15 === 0) { const w = a.id * 1.7; const p = this.match.pings?.[a.squad], q = p && p.by === me.id && this.now - p.t < 60 && me.state !== 'alive' ? p : me; b.drop = this.flat(q.x + Math.sin(w) * 7, q.z + Math.cos(w) * 7) } // with the player, or where the player pinged; never where another mate did
    const t = b.drop || { x: 0, z: 0 }, dx = t.x - a.x, dz = t.z - a.z, D = hyp(dx, dz), f = this.world.floorAt(a.x, a.y, a.z), high = a.y - f, w = this.now * .7 + b.id, wob = D > 20 ? Math.sin(w) * .07 : 0; if (n % 12 === 0) see(this, b, a)
    if (high < 16 && n % 10 === 0 && this.world.slick(a.x, f, a.z, DOWN) > 0) b.drop = this.flat(a.x, a.z) // a roof below: away from it while there is height
    turn(b, a, Math.atan2(dx, dz) + wob, a.state === 'fall' ? (D < high * .35 ? -1.1 : -.35) : -.25, 3.2, 2.4, .16, dt)
    const face = Math.cos(wrap(Math.atan2(dx, dz) - a.yaw)); c.mz = D < 3 ? -.6 : face > .3 ? 1 : .1; if (a.state === 'fall') { if (D < high * .22) c.mz = D / Math.max(6, high * .22); if (D > 1.55 * (high - 14) && high > 12) c.chute = true } else if (D < 9 && high > 14) c.mz = -1
  }

  // ---- Nobody to fight just now
  quiet(b, a, dt, n) {
    const c = a.cmd, { now, rng } = this, g = b.goal, down = a.state === 'down'; let done = false, run = g ? g.run : 0; if (g) { done = follow(this, b, a, dt, O); if (done && g.k === 'spot') b.due = Math.min(b.due, now + .15 + rng.next() * .3 * b.wander) }
    if (b.fails > 3 && !b.goal && !down) { b.fails = 0; const w = rng.next() * 6.283; b.goal = { k: 'off', x: a.x + Math.sin(w) * 14, y: a.y - 1, z: a.z + Math.cos(w) * 14, r: 2, run: 1, t: now }; b.path = [b.goal.x, b.goal.y, b.goal.z, -1]; b.pi = 0; b.busyT = now + 3 } // on a roof with no way down: walk off
    const move = O.len > 0 && !b.still && !(b.pauseT > now); if (move) this.apart(b, a)
    // plates, reloading
    const plate = a.armor <= 100 && a.plates > 0 && b.plateT > now - .1 && !down; if (plate && (b.calm > 1 || b.at)) { c.plate = true; run = Math.min(run, 1) }
    const gun = a.guns[a.slot], s = gun && this.statsOf(gun); if (gun && a.hand === '' && a.ammo[s.ammo] > 0 && gun.mag < s.mag * (b.calm > 3 ? .85 : b.habit === 'newcomer' ? .8 : .45)) c.reload = true
    if (gun && b.calm > 4 && a.guns[1 - a.slot] && n % 120 === 0) { const l = a.guns.map(q => { const t = this.statsOf(q); return t.kind === 'sniper' || t.kind === 'marksman' ? .6 : (q.mag + (a.ammo[t.ammo] || 0) > 0 ? 1 : .1) * (.5 + this.worth(q) / 200) }); if (l[1 - a.slot] > l[a.slot] + .1) b.slot = 1 - a.slot } // walk about with the close one in hand
    const U = b.use; if (U) this.press(b, a, U, dt)
    // where to look
    if (!U) {
      const N = b.noise.length ? b.noise[b.noise.length - 1] : null, fresh = N && now - N.t < 2.2 && hyp(N.x - a.x, N.z - a.z) < (N.k === 'step' ? 20 : 75) * (b.nerve * .4 + .8), sp = move && run === 2 && O.len > 1.8 && O.turn < .5 && !c.plate && !down
      let yaw = a.yaw, pitch = -.03, gain = 4.6, max = 4.2; const L = b.look && now < b.lookT ? b.look : null
      if (sp && !(fresh && hyp(N.x - a.x, N.z - a.z) < 14)) { yaw = Math.atan2(O.x, O.z); if (this.glance(b, now)) yaw += b.gl; c.sprint = Math.abs(wrap(Math.atan2(O.x, O.z) - a.yaw)) < .8 } else if (fresh) { yaw = Math.atan2(N.x - a.x, N.z - a.z); pitch = Math.atan2(N.y - a.y, hyp(N.x - a.x, N.z - a.z)) * .8; gain = 6; if (!move && b.nerve < .8) c.aim = hyp(N.x - a.x, N.z - a.z) < 30; run = Math.min(run, 1) } else if (L) { yaw = Math.atan2(L.x - a.x, L.z - a.z); pitch = Math.atan2(L.y - a.y - a.eye, hyp(L.x - a.x, L.z - a.z)); gain = 3.4; max = 2.6 }
      else if (move) { yaw = Math.atan2(O.x, O.z) + (this.glance(b, now) ? b.gl : 0) } else if (!down) { hold(this, b, a); gain = 2.6; max = 2 }
      turn(b, a, yaw, clamp(pitch, -.9, .9), gain, max, .11, dt)
    }
    if (move) { steer(a, O.x, O.z, run === 0 && !down ? .5 : 1); if (!c.sprint && b.crouchy > .7 && b.calm < 12 && run < 2) c.crouch = true } else if (b.low || b.mode === 'patch' && b.cov && b.cov.h < 1.45) c.crouch = true
    if (b.hoppy > .4 && move && c.sprint && b.calm > 20 && rng.next() < b.hoppy * .004) b.hop = 1
    if (n % 200 === 0 && b.noise.length && now - b.noise[0].t > 25) b.noise.shift()
  }
  glance(b, now) { if (now > (b.glT || 0)) { b.glT = now + 1.3 + this.rng.next() * 3.2; b.gl = this.rng.next() < .4 ? (this.rng.next() - .5) * 1.3 : 0 } return b.gl && b.glT - now > 1.6 }
  // Nobody walks through his mates.
  apart(b, a) { for (const o of this.squadOf(b)) { if (o === b) continue; const c = this.actOf(o), x = a.x - c.x, z = a.z - c.z, d = x * x + z * z; if (d > 1.1 || d < 1e-6 || c.state === 'dead' || Math.abs(a.y - c.y) > 1.5) continue; const k = .55 / Math.sqrt(d) * (1.05 - Math.sqrt(d)); O.x += x * k; O.z += z * k } }
  press(b, a, U, dt) {
    const { now } = this, c = a.cmd; if (now - U.t > 1.1) { b.use = null; return } const d = hyp(U.x - a.x, U.z - a.z); if (d > .15) turn(b, a, Math.atan2(U.x - a.x, U.z - a.z), clamp(Math.atan2(U.y - a.y - a.eye, d), -1.2, .8), 8, 6, .07, dt)
    if (U.k === 'revive' || U.k === 'selfrevive') {
      const o = this.by[U.id], on = a.reviveT > 0; if (o.state !== 'down') { b.use = null; return }
      if (U.k === 'revive' && !on && (hyp(o.x - a.x, o.z - a.z) > 1.95 || Math.abs(o.y - a.y) > 1.5) && !this.canHelp(a, o.id)) { b.use = null; b.still = false; b.due = 0; return } // out of reach: go to him first
      c.use = on || (this.tick + b.id) % 12 < 6; c.crouch = U.k === 'revive'; U.t = now - .2; O.x = O.z = 0; if (U.k === 'revive' && a.reviveT > 3.9) say(this, b, a, 'got', {}, .6); return // help begins with a fresh press, then the button is held
    }
    if (now < b.useT || (this.tick + b.id) % 3) return; const n = this.match.nearby(a); if (!n) return; const k = U.k === 'car' ? 'vehicle' : U.k; if (n.type === k && (k === 'vehicle' || n.id === U.id)) { c.use = true; b.useT = now + .28; b.use = null; if (k === 'gun' || k === 'item' || k === 'crate') { b.item = 0; b.due = now + .25; if (b.goal?.k === 'item') halt(b); if (k === 'gun') { b.had ??= {}; for (const g of a.guns) if (g) b.had[g.id + g.rarity] = now } if (k === 'gun' && n.ref.item.rarity >= 2) say(this, b, a, 'loot', {}, .2) } }
  }

  // ---- With somebody in mind
  battle(b, a, m, dt) {
    const c = a.cmd, { now, rng } = this, dx = m.x - a.x, dz = m.z - a.z, d = hyp(dx, dz) || .1, gun = a.guns[a.slot], s = gun ? this.statsOf(gun) : NONE; let wx = 0, wz = 0, crouch = false, look = true, k = 1; const fx = dx / d, fz = dz / d
    if (now > b.sideT) { b.sideT = now + (b.tac === 'close' ? .22 + rng.next() * .55 : .4 + rng.next() * 1) * (1.3 - .4 * b.skill); b.side = rng.next() < .28 ? 0 : rng.next() < .5 ? -1 : 1; if (b.tac === 'close' && rng.next() < b.hoppy * .5) b.hop = 1; b.dip = rng.next() < b.crouchy * .6 }
    const weave = f => { wx = -fz * b.side + fx * f; wz = fx * b.side + fz * f }, going = () => { follow(this, b, a, dt, O); this.apart(b, a); wx = O.x; wz = O.z }
    const like = s.kind === 'shotgun' ? 5 : s.kind === 'smg' ? 9 : s.kind === 'pistol' ? 10 : 18
    if (b.tac === 'break') {
      going(); if (O.len) { const run = !(m.v && d < 7 && b.nerve > .5) && !(b.plateT > now); if (run) { look = false; turn(b, a, Math.atan2(O.x, O.z), -.03, 9, 8, .07, dt); c.sprint = O.len > 1.2 } }
      else {
        // there. Can he see me from where I know him? Then this is no cover: keep moving and find something better.
        if ((this.tick + b.id) % 6 === 0) { b.open = this.combat.clear(m.x, m.y + (m.h || 1.6), m.z, a.x, a.y + a.eye, a.z); if (b.at && b.cov && !b.open) b.hidT ||= now; else if (b.open && b.at) { b.hidT = 0; if (b.cov) b.badC = { x: b.cov.x, z: b.cov.z, t: now }; b.tacT = 0; b.due = Math.min(b.due, now + .1) } }
        if (b.at && b.cov && !b.open) crouch = b.cov.h < 1.45 || b.patience > .5; else { b.side ||= rng.next() < .5 ? -1 : 1; weave(-.15) }
      }
    }
    else if (b.tac === 'cover' && b.cov) {
      const q = b.cov, off = hyp(q.x - a.x, q.z - a.z); if (now > b.outT) { b.out = b.out ? 0 : 1; const hurt = gun && gun.mag < s.mag * .3; b.outT = now + (b.out ? 1 + rng.next() * 1.8 + (m.v ? .5 : 0) : (hurt ? 1.6 : .5) + rng.next() * (1.5 - b.nerve * .7)) }
      if (off > 1.5) { going(); if (!O.len) { wx = (q.x - a.x) / off; wz = (q.z - a.z) / off } if (!m.v && off > 4) c.sprint = false } else if (q.h < 1.45) { crouch = !b.out; if (off > .35) { wx = (q.x - a.x) / off * .7; wz = (q.z - a.z) / off * .7 } else if (b.out) { wx = -fz * b.side * .4; wz = fx * b.side * .4 } } else { const tx = q.x + (b.out ? (q.px || 0) * .85 : 0) - a.x, tz = q.z + (b.out ? (q.pz || 0) * .85 : 0) - a.z, l = hyp(tx, tz); if (l > .14) { wx = tx / l * Math.min(1, l * 3); wz = tz / l * Math.min(1, l * 3) } }
    } else if (b.tac === 'push' || b.tac === 'search') {
      if (!b.goal || b.goal.k !== 'push' || hyp(b.goal.x - m.x, b.goal.z - m.z) > 3.5) go(this, b, a, 'push', m.x, m.y, m.z, 1.6, 1); going(); if (m.v && d < like) weave(-.1); else if (m.v) { wx += -fz * b.side * .6; wz += fx * b.side * .6 } if (!m.v && d > 26 && now - m.t > 1) { c.sprint = true; look = !O.len; if (!look) turn(b, a, Math.atan2(O.x, O.z), -.03, 6, 6, .08, dt) }
      if (b.at && !m.v) { m.s = 2; m.t = now - 8; b.due = 0; b.why = 'lost him' } } else if (b.tac === 'close') weave(d > like * .7 ? .75 : d < 2.6 ? -.4 : .1); else if (b.tac === 'hold') { crouch = b.patience > .45 && d > 14; if (m.v) weave(0) } else { weave(d > like * 1.6 ? .35 : d < 6 ? -.4 : 0); crouch = !!b.dip }
    if (b.call) { // the strike: point at the place, then press
      const q = b.call; look = false; c.aim = false; turn(b, a, q.yaw, q.pitch, 8, 6, .05, dt); if (now - q.t > 2.4 || !a.items.strike || b.hurtT > now - .25) b.call = null; else if (now - q.t > .5 && Math.abs(wrap(q.yaw - a.yaw)) < .035 && Math.abs(q.pitch - a.pitch) < .035) { c.strike = true; b.call = null; b.callT = now + 25 }
    }
    if (look && !b.nade) {
      if (gun && (m.v || now - m.t < .6)) shoot(this, b, a, m, dt); else { const dy = m.y + 1.35 - a.y - a.eye, h = b.low ? .02 : .012; if (now > b.oT) { b.oT = now + .5 + rng.next(); b.gx = (rng.next() - .5) * 7 / Math.max(6, d) * (1.3 - b.skill); b.gy = (rng.next() - .5) * h * 4 } b.ox += (b.gx - b.ox) * .06; b.oy += (b.gy - b.oy) * .06; turn(b, a, Math.atan2(dx, dz) + b.ox, Math.atan2(dy, d) + b.oy, 5.5, 4.5, .09, dt); if (d > 7 && !c.sprint && now - m.t < 5) c.aim = b.tac !== 'search' || d < 30 } }
    if (b.nade) this.lob(b, a, dt)
    const safe = b.tac === 'break' && b.hidT > 0 && now - b.hidT > .3, hidden = !m.v && (now - m.t > .7 || safe); if (hidden && a.hand === '' && !b.nade) { if (a.armor <= 100 && a.plates > 0 && (b.at || b.tac === 'cover' && !b.out || b.tac === 'hold') && (now - m.t > 1.4 || safe)) c.plate = true; else if (gun && gun.mag < s.mag * (b.habit === 'newcomer' ? .8 : .5) && a.ammo[s.ammo] > 0) c.reload = true }
    if (a.hand === 'plate' && hidden) { c.plate = true; c.aim = c.fire = false } if (d < 1.9 && m.v && now > b.react && a.hand !== 'melee' && (!gun || gun.mag === 0 || rng.next() < .02)) c.melee = true
    if (b.use && b.use.k === 'door') this.press(b, a, b.use, dt)
    if ((s.kind === 'sniper' || s.kind === 'marksman') && m.v && d > 25 && b.tac !== 'break' && a.aimT > .4 && now > (b.rest || 0) - (s.kind === 'sniper' ? .55 : .2)) wx = wz = 0 // nobody hits far away while walking
    // Standing in plain view without doing anything: nobody does that for long.
    if ((this.tick + b.id) % 12 === 0) { b.dumb = !b.nade && !b.call && !c.fire && a.hand === '' && a.reloadT <= 0 && hyp(wx, wz) < .05 && this.combat.clear(m.x, m.y + (m.h || 1.6), m.z, a.x, a.y + a.eye, a.z) ? (b.dumb || 0) + 1 : 0; if (b.dumb > 11) { b.dumb = 0; if (b.cov) b.badC = { x: b.cov.x, z: b.cov.z, t: now }; b.cov = null; b.tac = 'strafe'; b.tacT = now + 1.1; b.side = rng.next() < .5 ? -1 : 1; b.sideT = now + .9 } }
    const l = hyp(wx, wz); if (l > .05) steer(a, l > 1 ? wx / l : wx, l > 1 ? wz / l : wz, k); c.crouch = crouch && !c.sprint
  }
  // Pull the pin, look up a little, let go.
  lob(b, a, dt) { const N = b.nade, now = this.now, dx = N.x - a.x, dz = N.z - a.z, d = hyp(dx, dz), v = 18, g = 14, q = v * v * v * v - g * (g * d * d + 2 * (N.y - a.y - 1.4) * v * v), p = q > 0 ? Math.atan((v * v - Math.sqrt(q)) / (g * d)) : .6; if (!N.p) N.p = p + (this.rng.next() - .5) * .14 * (1.3 - b.skill); turn(b, a, Math.atan2(dx, dz), N.p, 7, 6, .07, dt); const age = now - N.t; a.cmd.fire = a.cmd.aim = false; if (age > .15 && age < .95) a.cmd.grenade = true; if (age > 1.3 || a.grenades <= 0) b.nade = null }

  // ---- In a car: one drives, the others look out and may shoot
  car(b, a, dt) {
    const v = this.combat.vehicles[a.vehicle], c = a.cmd, S = this.squads[a.squad]; if (!v) return; const out = () => { if (Math.abs(v.u) > 4.5 && a.seat === 0) { c.mz = v.u > 0 ? -1 : 1; return } if (this.now > b.useT) { c.use = true; b.useT = this.now + .5 } }
    if (a.seat === 0) { S.car = v.id; if (!b.car || b.car.leave || v.dead || v.fire > 0 || b.car.off || !b.car.p.length) { b.rideT = this.now + 25; S.car = -1; return out() } if ((b.car.wait = (b.car.wait || 0) + dt) < 3.5 && this.squadOf(b).some(o => { const q = this.actOf(o); return o !== b && q.state === 'alive' && q.vehicle === null && hyp(q.x - a.x, q.z - a.z) < 18 }) && v.seats.some(s => s < 0)) return; if (!wheel(this, b, a, v, dt)) b.car.off = 1; if (b.hurtT > this.now - .5 && vital(a) < 70) b.car.off = 1; turn(b, a, v.yaw, -.02, 4, 4, .1, dt); b.why = 'driving'; return }
    const L = v.seats[0] >= 0 ? this.by[v.seats[0]] : null; if (v.dead || v.fire > 0 || !L || L.squad !== a.squad) { if (this.now > (b.outT2 || 0)) { b.outT2 = this.now + 1; if (Math.abs(v.u) < 6) out() } return } b.why = 'riding along'
    let m = null; for (const k in b.mem) { const q = b.mem[k]; if (q.v && (!m || q.t > m.t) && hyp(q.x - a.x, q.z - a.z) < 70) m = q } if (m) { b.react = Math.max(b.react, m.up + .3); shoot(this, b, a, m, dt) } else turn(b, a, v.yaw + (a.seat % 2 ? -1 : 1) * (a.seat > 1 ? 1.2 : .5) + Math.sin(this.now * .4 + b.id) * .5, -.03, 3, 3, .12, dt)
  }

  // ---- Something to talk about
  gossip(e) {
    const { by, minds, now } = this, M = id => minds[this.index[id]], match = this.match
    if (e.type === 'kill') {
      const v = by[e.id], k = by[e.by], b = v && M(v.id), q = k && M(k.id); if (b && v.bot) say(this, b, v, !k ? (now - b.hurtT < 4 ? 'storm' : 'fell') : 'died', { who: k?.name ?? '' }, k ? .5 : .35)
      if (q && k.bot && k !== v) { const d = Math.round(hyp(k.x - v.x, k.z - v.z)), g = e.gun || ''; q.kn = now - (q.kt ?? -99) < 25 ? (q.kn || 0) + 1 : 1; q.kt = now; if (q.kn === 2) say(this, q, k, 'kill2', {}, .6); else if (d > 90 && g) say(this, q, k, 'far', { who: v.name, n: d, gun: g }, .9); else if (e.head && this.rng.next() < .4) say(this, q, k, 'headshot', { who: v.name }, .4); else if (g) say(this, q, k, 'kill', { who: v.name, gun: g }, .4); delete q.mem[e.id] }
      const s = match.squadsLeft; if (s && s < 5 && s !== this.fewSaid) { this.fewSaid = s; const l = minds.filter((_, i) => this.act[i].bot && this.act[i].state === 'alive'); if (l.length) { const o = this.rng.pick(l); say(this, o, this.actOf(o), 'few', { n: s }, 1) } }
    } else if (e.type === 'down') { const k = by[e.by]; if (k?.bot) { const q = M(k.id).mem[e.id]; if (q) q.st = 1; M(k.id).due = 0 } }
    else if (e.type === 'break') { const k = by[e.by], v = by[e.id]; if (k?.bot && v) { const a = k; say(this, M(k.id), a, 'cracked', { dir: this.dir(v.x - a.x, v.z - a.z) }, .5); M(k.id).due = 0 } }
    else if (e.type === 'duelEnd') { const w = by[e.winner], l = by[e.loser]; if (w?.bot) say(this, M(w.id), w, 'duelWin', {}, .8); else if (l?.bot) say(this, M(l.id), l, 'duelLose', { who: w?.name ?? '' }, .9) }
    else if (e.type === 'strike') { const k = by[e.id]; if (k?.bot) say(this, M(k.id), k, 'strike', {}, .6) }
    else if (e.type === 'hit' && e.id === undefined) return
  }
  dir(x, z) { return ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][Math.round(Math.atan2(x, z) / (Math.PI / 4) + 8) % 8] }

  // What people remember of others is most of a saved match, so it is packed: one list of field names, then only numbers.
  save() { const keys = [], K = new Set(); for (const b of this.minds) for (const id in b.mem) for (const k in b.mem[id]) if (!K.has(k)) { K.add(k); keys.push(k) }
    const minds = this.minds.map(b => ({ ...b, mem: Object.keys(b.mem).map(id => { const m = b.mem[id]; return [+id, ...keys.map(k => m[k] === true ? 1 : m[k] === false ? 0 : m[k] === undefined ? '' : m[k])] }) }))
    const { squads, q, queue, tells, shotT, toldT, talk, tick, pingT, stuckN, first, fewSaid, care } = this; return { v: 2, keys, care, minds, squads, q, queue, tells, shotT, toldT, talk, tick, pingT, stuckN, first, fewSaid } }
  load(d) { if (!d || !d.minds) return; const minds = d.minds.map(b => { if (!Array.isArray(b.mem)) return b; const mem = {}; for (const q of b.mem) { const m = mem[q[0]] = {}; d.keys.forEach((k, i) => { const v = q[i + 1]; if (v !== '' && v !== undefined) m[k] = k === 'v' || k === 'head' ? !!v : v }) } return { ...b, mem } }); Object.assign(this, { minds, squads: d.squads, queue: d.queue, tells: d.tells, shotT: d.shotT, toldT: d.toldT, talk: d.talk, tick: d.tick, pingT: d.pingT, stuckN: d.stuckN, first: d.first, fewSaid: d.fewSaid, care: d.care || 0 }); this.q.length = 0; this.q.push(...d.q); this.groups = this.squads.map(s => s.ids.map(id => this.minds[this.index[id]])) }
}
