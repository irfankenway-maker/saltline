// The living picture behind the menus: your squad on a slope above the town, the storm far out over the sea, and the gun you are looking at turning in the light. It answers to what is chosen.
// It draws nothing itself: the real soldiers (gfx/people), the real guns (gfx/gun) and the real island (gfx/env) stand here, only the camera and a few made-up people are ours.
import * as THREE from 'three'
import { live } from './live.js'
import { each } from './beat.js'
import { settings } from './settings.js'
import { profile } from './profile.js'
import { Marks } from './marks.js'
import { U } from '../gfx/env/light.js'
const V3 = THREE.Vector3, M4 = THREE.Matrix4, ease = t => 1 - (1 - t) ** 3, clamp = (x, a, b) => x < a ? a : x > b ? b : x
// Where it plays: the spot, the way the camera looks, and where the storm stands
export const SPOT = { x: 7.61, z: -44.09, a: .7 }, STORM = [40, 60, 215]
// The four of you: right, ahead (away from the camera), which way they turn (0 looks into the camera), and how they stand
const SQUAD = [[0, 0, .42, 'stand', 'kestrel', 2], [1.35, 1.7, .1, 'stand', 'harrier', 3], [-1.7, 2.5, -.5, 'crouch', 'wicket', 1], [2.9, 3.2, .75, 'stand', 'bulwark', 2]]
// Camera for every page and choice: [right, up, ahead] of the eye, [right, up, ahead] of what it looks at, how wide
const VIEW = {
  title: [[-1.02, 1.38, -3.5], [-.92, 1.22, 0], 40], play: [[-1.02, 1.38, -3.5], [-.92, 1.22, 0], 40], continue: [[-1.02, 1.38, -3.5], [-.92, 1.22, 0], 40], squad: [[-1.5, 1.5, -4.9], [-.75, 1.12, .6], 40], guns: [[-.62, 1.3, -2.1], [-.46, 1.2, 0], 40], news: [[-1.3, 3.1, -5.4], [-1.2, 1.9, 2], 42], settings: [[-2.2, 1.7, -4.1], [-2.6, 1.75, 2], 42],
  'page:squad': [[-.72, 1.56, -2.25], [-.62, 1.4, 0], 38], 'page:guns': [[-7.2, 1.62, -1.7], [-7.2, 1.5, 1], 40], 'page:news': [[-2.4, 3.6, -6], [-3, 2.4, 3], 44], 'page:settings': [[-2.6, 1.9, -4.6], [-3.3, 2.1, 3], 44], 'page:binds': [[-2.6, 1.9, -4.6], [-3.3, 2.1, 3], 44], 'page:ask': [[-1.02, 1.38, -3.5], [-.92, 1.22, 0], 40],
}
const GHOSTS = 4, SWAP = .17
export class Stage {
  constructor(T) { this.T = T; this.t = 0; this.eye = new V3(); this.at = new V3(); this.fov = 42; this.ve = new V3(); this.va = new V3(); this.shown = null; this.turn = .5; this.speed = .32; this.old = null; this.cache = new Map(); this.on = false; this.idle = null; each(dt => { if (this.T.mesh && !live.match && live.menu !== false && globalThis.G?.ready !== false) this.update(dt); else if (this.on) this.leave() }) }
  world(r, u, f, out) { const s = SPOT, S = Math.sin(s.a), C = Math.cos(s.a); return out.set(s.x - C * r + S * f, this.floor + u, s.z + S * r + C * f) }
  begin() {
    this.on = true; this.floor = this.T.world.height(SPOT.x, SPOT.z); const env = globalThis.G?.env; if (env) { env.free = true; env.keepStorm = true } U.uStorm.value.set(STORM[0], STORM[1], STORM[2], 1); this.T.clear(); this.place(true)
    const p = new V3(), w = this.T.world; this.actors = SQUAD.map(([r, f, a, stance, gun, rarity], i) => { this.world(r, 0, f, p); return { id: i + 1, squad: 0, bot: i > 0, name: '', state: 'alive', x: p.x, y: w.floorAt(p.x, w.height(p.x, p.z) + 1, p.z), z: p.z, yaw: SPOT.a + Math.PI - a, pitch: -.04, vx: 0, vy: 0, vz: 0, ground: true, stance, act: '', hand: '', handT: 0, aimT: 0, guns: [{ id: live.guns?.[gun] ? gun : 'kestrel', rarity, mag: 9 }, null], slot: 0, vehicle: null, seat: -1, health: 100, armor: 100, eye: 1.6, cmd: {}, sim: {} } }); this.match = { actors: this.actors, byId: Object.fromEntries(this.actors.map(a => [a.id, a])), combat: { vehicles: [] }, zone: null, squads: [{ ids: [1, 2, 3, 4] }] }
  }
  leave() { this.on = false; this.marks?.hide(); const env = globalThis.G?.env, c = this.T.camera; if (env) env.free = env.keepStorm = false; for (const g of this.cache.values()) if (g.box) g.box.visible = false; this.shown = this.old = null; c.fov = live.fov || 75; c.updateProjectionMatrix() }
  view() { const u = live.ui, p = u?.page; return VIEW['page:' + p] || (p === 'title' ? VIEW[u.choice] : null) || VIEW.title }
  place(now) { const v = this.view(); this.world(...v[0], this.te ??= new V3()); this.world(...v[1], this.ta ??= new V3()); this.tf = v[2]; if (now) { this.eye.copy(this.te); this.at.copy(this.ta); this.ve.set(0, 0, 0); this.va.set(0, 0, 0); this.fov = this.tf } }
  // A spring without overshoot, the same at every frame rate
  glide(x, v, to, dt, s) { const w = 2 / s, k = w * dt, e = 1 / (1 + k + .48 * k * k + .235 * k * k * k); for (const c of ['x', 'y', 'z']) { const d = x[c] - to[c], q = (v[c] + w * d) * dt; v[c] = (v[c] - w * q) * e; x[c] = to[c] + (d + q) * e } }
  update(dt) {
    if (!this.on) this.begin(); this.t += dt; const c = this.T.camera, page = live.ui?.page, s = page === 'guns' || this.page === 'guns' ? .16 : .26; this.page = page; this.place(); this.glide(this.eye, this.ve, this.te, dt, s); this.glide(this.at, this.va, this.ta, dt, s * .9); this.fov += (this.tf - this.fov) * (1 - Math.exp(-dt * 6))
    const k = this.t, slow = settings.blur === false ? .5 : 1; c.position.copy(this.eye); c.position.y += Math.sin(k * .37) * .018 * slow; c.position.x += Math.sin(k * .23) * .05 * slow; c.up.set(0, 1, 0); c.lookAt(this.at); if (Math.abs(c.fov - this.fov) > .01) { c.fov = this.fov; c.updateProjectionMatrix() } c.updateMatrixWorld()
    // They look around now and then; the nearest looks at you when it is your squad that is chosen
    const A = this.actors, P = globalThis.G?.people; for (let i = 0; i < 4; i++) { const a = A[i], b = SPOT.a + Math.PI - SQUAD[i][2], q = Math.sin(k * (.21 + i * .043) + i * 2.1); a.yaw = b + q * .1 + (i === 0 && page === 'squad' ? .2 : 0); a.pitch = -.05 + Math.sin(k * .33 + i) * .035 } if (P?.ready) P.update(dt, { id: -1, squad: -1 }, this.match, [])
    if (page !== 'squad') this.try = null; const M = this.marks ??= new Marks(this.T.scene), q = this.world(-1, 0, 2.3, this.mp ??= new V3()); M.wear(this.try?.flag || profile.flag, this.try?.tone || profile.tone); M.update(this.t, dt, P, q.x, this.T.world.height(q.x, q.z), q.z, SPOT.a + Math.PI - .12)
    this.guns(dt)
  }
  // ---- The gun on its page ----
  async want(id) {
    let g = this.cache.get(id); if (g) return g; g = { id, box: null }; this.cache.set(id, g); if (!this.T.loadGun) return g; const m = await this.T.loadGun(id, 1), b = this.T.fit[id], L = b.max.z - b.min.z, mid = b.getCenter(new V3()), box = new THREE.Group(); m.position.copy(mid).negate(); m.castShadow = false; const all = [m]
    for (let i = 0; i < GHOSTS; i++) { const q = new THREE.Mesh(m.geometry, [].concat(m.material).map(o => this.ghost(o, i))); q.position.copy(m.position); q.renderOrder = 5 + i; q.visible = false; all.push(q) } if (!Array.isArray(m.material)) for (const q of all.slice(1)) q.material = q.material[0]
    box.matrixAutoUpdate = false; box.add(...all); box.visible = false; box.userData = { all, L }; this.T.scene.add(box); g.box = box; if (this.cache.size > 24) { const k = this.cache.keys().next().value; if (k !== id && k !== this.shown) { const o = this.cache.get(k); if (o.box) this.T.scene.remove(o.box); this.cache.delete(k) } } return g
  }
  ghost(o, i) { const key = o.uuid + i; return (this.ghosts ??= new Map()).get(key) || (() => { const u = o.userData; o.userData = {}; const m = o.clone(); o.userData = m.userData = u /* three would write the pictures in there out as text */; m.onBeforeCompile = o.onBeforeCompile; m.customProgramCacheKey = o.customProgramCacheKey; m.transparent = true; m.forceSinglePass = true; m.depthWrite = false; m.opacity = [.34, .22, .13, .07][i]; this.ghosts.set(key, m); return m })() }
  gun(id, dir) { const from = this.shown; this.wanted = id; if (!id) { this.shown = null; if (from) this.old = null; for (const g of this.cache.values()) if (g.box) g.box.visible = false; return } if (id === from) return; const way = dir === 'up' || dir === 'left' ? -1 : 1; this.want(id).then(() => { if (this.wanted !== id) return; this.old = this.shown && this.shown !== id ? this.shown : null; this.shown = id; this.way = way; this.since = 0 }) }
  spin() { this.speed = 9 }
  // The flag or colour you are looking at, also one that is not yet yours: this is what it would be like
  squad(kind, id) { this.try = kind === 'cross' ? null : { [kind]: id } }
  guns(dt) {
    if (!this.shown) return; this.since = (this.since ?? 1) + dt; this.speed += (.32 - this.speed) * (1 - Math.exp(-dt * 2.6)); this.turn += this.speed * dt; const blur = settings.blur !== false, k = clamp(this.since / (blur ? SWAP : .001), 0, 1), c = this.T.camera
    for (const [id, g] of this.cache) { if (!g.box) continue; const now = id === this.shown, was = id === this.old && k < .55; g.box.visible = now || was; if (!g.box.visible) continue; const { all, L } = g.box.userData
      // In: it comes from the side it was chosen from, long and thin with speed, and stands still at once. Out: the other way, faster.
      const e = now ? ease(k) : clamp(k / .55, 0, 1) ** 2, side = now ? (1 - e) * this.way : -e * this.way, far = clamp(.62 + L * 1.42, .82, 2.3), wide = far * .42, v = blur ? now ? 1 - e : e : 0; this.put(g.box, c, far, side * wide * 1.5, 1 + v * 1.5, L)
      for (let i = 1; i <= GHOSTS; i++) { const q = all[i]; q.visible = v > .02; if (q.visible) { q.position.copy(all[0].position); q.userData.off = side * wide * .22 * i; q.matrixAutoUpdate = false; const M = this.gm ??= new M4(), I = this.gi ??= new M4(); I.copy(g.box.matrix).invert(); M.makeTranslation(this.rx.x * q.userData.off, this.rx.y * q.userData.off, this.rx.z * q.userData.off); q.matrix.copy(I).multiply(M).multiply(g.box.matrix).multiply(this.gt ??= new M4()); q.matrix.multiply(this.gp ??= new M4()); q.matrix.multiply(new M4().makeTranslation(q.position.x, q.position.y, q.position.z)) } }
    }
  }
  put(box, c, far, side, long, L) { // in front of the camera, turned about its own middle, then stretched along the picture
    const R = this.rx ??= new V3(), F = this.fx ??= new V3(), Up = this.ux ??= new V3(), m = box.matrix; c.matrixWorld.extractBasis(R, Up, F); const X = c.position.x - F.x * far + R.x * (side + far * this.off(0)) + Up.x * far * this.off(1), Y = c.position.y - F.y * far + R.y * (side + far * this.off(0)) + Up.y * far * this.off(1), Z = c.position.z - F.z * far + R.z * (side + far * this.off(0)) + Up.z * far * this.off(1)
    const S = this.sm ??= new M4(), B = this.bm ??= new M4(), t = this.rm ??= new M4(); B.makeBasis(R, Up, F); t.copy(B).invert(); S.makeScale(long, 1 - Math.min(.12, (long - 1) * .1), 1); m.makeTranslation(X, Y, Z).multiply(B).multiply(S).multiply((this.r1 ??= new M4()).makeRotationX(.16)).multiply((this.r2 ??= new M4()).makeRotationY(Math.PI / 2 + Math.sin(this.turn) * .5 + (this.speed > 1 ? this.turn : 0) * 0 + this.whole())); box.matrixWorldNeedsUpdate = true
  }
  whole() { if (this.speed > .6) this.lap = (this.lap || 0) + this.speed * .016; else if (this.lap) { const full = Math.ceil(this.lap / (Math.PI * 2) - .02) * Math.PI * 2; this.lap += (full - this.lap) * .09; if (full - this.lap < .004) this.lap = 0 } return this.lap || 0 }
  off(i) { return i ? .135 : .15 }
}
