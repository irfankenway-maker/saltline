// What you see of yourself and of every shot: eyes, hands, gun, flashes, tracers, marks, blood, shells, smoke, explosions, cars.
//   const G = new GunView(renderer, scene, camera, world); await G.load(k => ...); G.warm() once everything else is in the scene; then G.update(dt, me, match, events) every picture (dt 0 = paused).
//   G.fov: how wide you see, in degrees up and down (75). G.people: the people view, so other people's flashes come out of their guns. loadGunModel(id, rarity) gives a whole gun as one mesh to others.
// The camera moves only when YOU move: turning, walking, stance, a small dip on landing. Shots, hits and explosions never touch it; the climb of a gun is in me.pitch and me.yaw already.
import * as THREE from 'three'
import { GUNS } from '../../combat/guns.js'
import { Flying } from './flying.js'
import { theStore, loadGunModel, MODEL, held, light } from './models.js'
import { Hands } from './hands.js'
import { FX } from './fx.js'
import { CarView } from './cars.js'
import { V3, clamp, ease, ramp, spring } from './pool.js'
import { gunStats, statsOf } from '../../combat/index.js'
export { loadGunModel, light }
export class GunView {
  constructor(renderer, scene, camera, world) { this.r = renderer; this.scene = scene; this.camera = camera; this.world = world; this.fov = camera.fov; this.hands = null; this.fx = null; this.cars = null; this.people = null; this.dip = { x: 0, v: 0 }; this.wide = 0; this.last = null; this.info = { dyaw: 0, dpitch: 0 }; this.time = 0; this.ahead = 0; this.eye = new V3(); camera.rotation.order = 'YXZ'; this.mine = []; this.D = [0, 0, 0]; this.H3 = new V3(); this.P = new V3(); this.mv = [0, 0, 0]; this.near = new Map() }
  async load(on = () => {}) { this.store = await theStore(this.r, on); this.hands = new Hands(this.store); this.hands.on = n => this.eject(n); this.scene.add(this.hands.root); this.fx = new FX(this.r, this.scene, this.store, this.world); await this.fx.load(); this.cars = new CarView(this.scene, this.world, this.fx); this.cars.load(); this.air = new Flying(this.scene, this.store, this.fx); on(1); return this }
  update(dt, me, match, events = []) {
    if (!this.hands || !me) return; const H = this.hands, cam = this.camera
    this.match = match; for (const e of events) this.hear(e, me)
    // Where the eyes are. The match moves in steps of 1/60 s; what is left of a picture's time is filled in with the speed, so walking is smooth at any rate.
    const steps = this.time !== match?.time; if (match) { if (match.time < this.time) { this.time = match.time; this.ahead = 0 } this.ahead = clamp(this.ahead + dt - (match.time - this.time), 0, 1 / 60); this.time = match.time }
    const on = me.state === 'alive' || me.state === 'duel' || me.state === 'down' ? this.ahead : 0; spring(this.dip, dt, 2.6, .8)
    cam.position.set(me.x + me.vx * on, me.y + me.eye + this.dip.x + (me.ground ? 0 : me.vy * on), me.z + me.vz * on); cam.rotation.set(me.pitch, me.yaw + Math.PI, 0)
    const st = gunStats(me.guns[me.slot]), aim = st ? me.aimT : 0, zoom = st ? st.zoom : 1, far = zoom > 2, z = 1 + (zoom - 1) * (far ? ramp(aim, .45, 1) : ease(aim)); this.wide += ((me.act === 'sprint' ? 2.5 : me.act === 'slide' ? 4 : me.state === 'fall' ? 7 : 0) - this.wide) * (1 - Math.exp(-dt * 7))
    const fov = 360 / Math.PI * Math.atan(Math.tan((this.fov + this.wide) * Math.PI / 360) / z); if (Math.abs(fov - cam.fov) > .001) { cam.fov = fov; cam.updateProjectionMatrix() } cam.updateMatrixWorld()
    const I = this.info, w = a => Math.atan2(Math.sin(a), Math.cos(a)), L = this.last ||= { yaw: me.yaw, pitch: me.pitch, id: me.id }; I.dyaw = w(me.yaw - L.yaw); I.dpitch = me.pitch - L.pitch; if (H.since < .15) { I.dpitch *= .25; I.dyaw *= .25 } L.yaw = me.yaw; L.pitch = me.pitch
    this.mv[0] = me.vx; this.mv[1] = me.ground ? 0 : me.vy; this.mv[2] = me.vz; this.out = false; this.cars.update(dt, me, match, cam, this.ahead); H.wheel = this.cars.mine && me.seat === 0 ? this.cars.hold : null; H.update(dt, me, I); H.place(cam); if (this.out) this.shell(me)
    for (const e of this.mine) this.fire(e, me); this.mine.length = 0; const W = H.world; this.air.update(dt, match, me, match ? this.ahead : 0, W.muzzle, this.P.set(.16, -.1, -.45).applyMatrix4(cam.matrixWorld)); this.fx.update(dt, cam, match)
  }
  // Your own shot, once the hands stand where they are in this picture.
  fire(e, me) {
    const H = this.hands, X = this.fx, st = gunStats(me.guns[me.slot]); if (!st || st.id !== e.gun) return; const D = this.D, w = H.world; D[0] = e.dx; D[1] = e.dy; D[2] = e.dz
    const h = H.set ? this.H3.set(...H.set.o.muzzle).applyMatrix4(H.G) : null, sup = !!e.sup; X.muzzle(st, w.muzzle, h ? h.toArray(this.h || (this.h = [0, 0, 0])) : null, D, sup, H.aim)
    this.lands(e, st, w.muzzle, true); if (!st.pump) this.shell(me)
  }
  shell(me) { const H = this.hands, w = H.world, st = gunStats(me.guns[me.slot]); if (st && H.set && st.kind !== 'launcher') this.fx.shell(w.port, w.right, w.up, w.dir, this.mv, st, held.uF.value) }
  // Tracers and what they hit. from: where the line starts to the eye.
  lands(e, st, from, mine) {
    const X = this.fx, one = (s, few) => { const x = e.x + s.dx * s.len, y = e.y + s.dy * s.len, z = e.z + s.dz * s.len; if (e.slow) { X.tracer(from.x, from.y, from.z, s.dx, s.dy, s.dz, s.len, st, mine); return } const a = x - from.x, b = y - from.y, c = z - from.z, l = Math.hypot(a, b, c) || 1; X.tracer(from.x, from.y, from.z, a / l, b / l, c / l, l, st, mine); if (s.mat && s.len < 415) X.impact(x, y, z, s.nx, s.ny, s.nz, s.dx, s.dy, s.dz, s.mat, RUNG(st), few) }
    one(e, !!e.more); if (e.more) for (const s of e.more) one(s, true)
  }
  hear(e, me) {
    const mine = e.id === me.id, H = this.hands
    const X = this.fx, A = this.match?.actors
    if (e.type === 'shot') {
      if (mine) { H.fire(me.guns[me.slot]); this.mine.push(e); return } const a = A?.[e.id], st = a && gunStats(a.guns[a.slot]) || null; if (!st) return
      const P = this.P; if (!this.people?.muzzle?.(e.id, P)) P.set(e.x + e.dx * .6, e.y + e.dy * .6 - .12, e.z + e.dz * .6); const D = this.D; D[0] = e.dx; D[1] = e.dy; D[2] = e.dz; if (this.fx.eye.distanceTo(P) < 320) X.muzzle(st, P, null, D, !!e.sup); this.lands(e, st, P, false)
    } else if (e.type === 'impact') { const st = e.gun ? statsOf(e.gun, 0) : null; X.impact(e.x, e.y, e.z, e.nx, e.ny, e.nz, e.dx, e.dy, e.dz, e.mat, st ? RUNG(st) : 1) }
    else if (e.type === 'pane') X.impact(e.x, e.y, e.z, e.nx, e.ny, e.nz, -e.nx, -e.ny, -e.nz, 'glass')
    else if (e.type === 'knock') X.impact(e.x, e.y, e.z, 0, 1, 0, 0, -1, 0, e.mat, .5, true)
    else if (e.type === 'hit') { if (e.dx || e.dy || e.dz) X.body(e, mine) }
    else if (e.type === 'break') { const a = A?.[e.id]; if (a && !mine) X.broke(a.x, a.y + 1.2, a.z) }
    else if (e.type === 'boom') X.boom(e.x, e.y, e.z, e.r || 7.5, e.kind)
    else if (e.type === 'crash') X.dust(e.x, e.y, e.z, Math.min(1.5, e.speed / 9))
    else if (e.type === 'land' && !mine) { const a = A?.[e.id]; if (a && e.v > 4) X.dust(a.x, a.y, a.z, .6) }
    else if (mine && e.type === 'reload') H.reload(e)
    else if (mine && e.type === 'pin') H.smoke = e.kind === 'smoke'
    else if (mine && e.type === 'throw') { H.thrown = 0; H.smoke = e.kind === 'smoke' }
    else if (mine && e.type === 'land') { const v = Math.min(e.v || 3, 12); this.dip.v -= v * .055; H.k.land.v -= v * .05 }
    else if (mine && e.type === 'melee') H.lookT = 9
  }
  inspect() { const H = this.hands; if (H.set && H.lookT > 3) H.lookT = 0 }
  eject() { this.out = true }
  // Call once when every view has loaded: draws every gun, sight, effect, thing in flight and car one time, so nothing is compiled, built or sent to the graphics chip while playing.
  // draw: how the game draws a picture (with all of its targets), for example () => env.draw(true).
  warm(draw = () => this.r.render(this.scene, this.camera)) {
    const H = this.hands, X = this.fx, keep = []; for (const id in GUNS) for (let r = 0; r < 5; r++) H.build(id, r)
    for (const t of Object.values(this.store.tex)) for (const q of t.isTexture ? [t] : Object.values(t)) if (q?.isTexture) this.r.initTexture(q)
    // The code runs a few times deep under the sea, so the first real shot is not the first one
    const st = gunStats({ id: 'kestrel', rarity: 1 }), P = new V3(0, -900, 0), D = [0, 0, 1]; for (let i = 0; i < 6; i++) { X.muzzle(st, P, [0, -900, 0], D, false, .5); X.tracer(0, -900, 0, 0, 0, 1, 40, st, true); X.impact(0, -900, i, 0, 1, 0, 0, -1, 0, ['concrete', 'wood', 'metal', 'dirt', 'glass', 'water'][i], 1); X.boom(0, -900, 0, 7, 'frag'); X.launch(P, D, true); X.dust(0, -900, 0, 1) } X.update(1 / 60, this.camera, null)
    for (const o of [H.root, X.air, X.marks, X.shells, ...this.air.mesh, ...Object.values(this.cars.S)]) o.traverse(q => { keep.push([q, q.visible, q.frustumCulled, q.count]); q.visible = true; q.frustumCulled = false; if (q.isInstancedMesh && !q.count) q.count = 1 })
    draw(); for (const [q, v, f, n] of keep) { q.visible = v; q.frustumCulled = f; if (q.isInstancedMesh) q.count = n }
  }
}
const RUNG = st => ({ sniper: 1.8, marksman: 1.35, lmg: 1.1, smg: .8, pistol: .75, shotgun: .9 })[st.kind] || 1
