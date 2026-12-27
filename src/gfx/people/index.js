// Everybody you see: soldiers, the guns in their hands, parachutes, names over your own squad. Reads actors and events, never changes them.
// Cost is ruled by size on the screen: small people get fewer triangles and fewer pose updates, but nobody is ever left out because of distance.
import * as THREE from 'three'
import { ktx2, ktx2Done } from '../env/ktx2.js'
import { BONES, HOLD, Pose, alignClips, holdOf, makeClips, makeModel } from './pose.js'
import { Rag } from './rag.js'
import { Batch, COLS, KIT, ROWS, geometry, materials, stack } from './crowd.js'
import { FLAG, MODELS, dress, lookOf } from './looks.js'
import { Guns } from './guns.js'
import { Arms } from './arms.js'
import { rot, mul } from './maths.js'
import { gunStats } from '../../combat/index.js'
const LV = [230, 76, 22], RATE = [60, 26, 12] // pixels tall: which model, and a new pose every 1, 2, 3 or 5 pictures
const CAP = 26 // most new poses in one picture
const q0 = new Float64Array(4), q1 = new Float64Array(4), v0 = new Float64Array(3), V = new THREE.Vector3(), SPH = new THREE.Sphere(new THREE.Vector3(), 1.6), FR = new THREE.Frustum(), M4 = new THREE.Matrix4(), M5 = new THREE.Matrix4(), QT = new THREE.Quaternion(), ONE = new THREE.Vector3(1, 1, 1), COL = new THREE.Color()
const url = p => new URL(p, document.baseURI).href
export class People {
  constructor(renderer, scene, camera, world) {
    this.r = renderer; this.scene = scene; this.camera = camera; this.world = world; this.list = []; this.by = new Map(); this.n = 0; this.match = null; this.ready = false; this.near = []
    this.stats = { posed: 0, drawn: 0, tris: 0, shadowTris: 0, ms: 0, bytes: 0 }; this.shadowTo = 42 // the sun's shadow map covers the nearest 35 m
  }
  async load(on = () => {}) {
    const k2 = ktx2(this.r), step = (() => { let n = 0; return x => { on(Math.min(1, ++n / 18)); return x } })(), bytes = p => fetch(url(p)).then(r => { if (!r.ok) throw new Error(p + ' ' + r.status); return r })
    const [J, buf, camo, ...pics] = await Promise.all([bytes('data/people/crowd.json').then(r => r.json()).then(step), bytes('data/people/crowd.bin').then(r => r.arrayBuffer()).then(step), this.camo().then(step), ...MODELS.flatMap(k => ['col', 'nor'].map(t => k2.loadAsync(url(`tex/people-${k}.${t}.ktx2`)).then(step)))])
    ktx2Done(); const col = pics.filter((_, i) => i % 2 === 0), nor = pics.filter((_, i) => i % 2); for (const t of col) t.colorSpace = THREE.SRGBColorSpace; for (const t of nor) t.colorSpace = THREE.NoColorSpace
    this.J = J; const clips = makeClips(J, buf); this.models = {}; for (const k of MODELS) { const m = makeModel(J.models[k], clips); alignClips(m); this.models[k] = m }
    this.D = new Float32Array(COLS * ROWS * 4); const T = this.tex = new THREE.DataTexture(this.D, COLS, ROWS, THREE.RGBAFormat, THREE.FloatType); T.minFilter = T.magFilter = THREE.NearestFilter; T.needsUpdate = true
    const uni = { uRows: { value: T }, uCol: { value: stack(col, this.r) }, uNor: { value: stack(nor, this.r) }, uCamo: { value: camo } }, g = geometry(J, buf), a = materials(uni, J), b = materials(uni, J, true)
    this.body = new Batch(g, a.m, a.d); this.hair = new Batch(g, b.m, null); this.guns = new Guns(); this.canopy = canopies(); this.body.name = 'people'; this.hair.name = 'people-hair'; this.guns.mesh.name = 'people-guns'
    this.scene.add(this.body, this.hair, this.guns.mesh, this.canopy.cloth, this.canopy.away, this.canopy.lines); this.all = [this.body, this.hair, this.guns.mesh]
    this.stats.bytes = uni.uCol.value.bytes + uni.uNor.value.bytes + camo.bytes + this.D.byteLength + Object.values(g.attributes).reduce((n, t) => n + t.array.byteLength, 0) + g.index.array.byteLength
    this.arms = new Arms(this.scene); try { await this.arms.load(); this.stats.bytes += this.arms.bytes } catch (e) { if (!/GunView/.test(e.message)) console.warn('people: simple guns only,', e) }
    this.tags(); this.ready = true; on(1)
  }
  async camo() {
    const n = this.pages = 14, S = 512, b = await createImageBitmap(await (await fetch(url('tex/people-camo.jpg'))).blob()), c = new OffscreenCanvas(S, S * n).getContext('2d', { willReadFrequently: true }); c.drawImage(b, 0, 0); b.close()
    const t = new THREE.DataArrayTexture(new Uint8Array(c.getImageData(0, 0, S, S * n).data.buffer), S, S, n); t.format = THREE.RGBAFormat; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; t.bytes = S * S * 4 * n * 4 / 3; return t
  }
  tags() { const d = this.box = document.createElement('div'); d.style.cssText = 'position:fixed;inset:0;overflow:hidden;pointer-events:none;contain:strict'; document.body.insertBefore(d, document.getElementById('ui')); this.tag = [0, 1, 2].map(() => { const e = document.createElement('div'); e.style.cssText = 'position:absolute;left:0;top:0;padding:2px 7px;border-radius:3px;background:rgba(10,14,16,.62);color:#eef3f1;font:600 12px/1.25 system-ui,sans-serif;white-space:nowrap;will-change:transform;display:none'; d.append(e); return { e, text: '', on: false, tint: '' } }) }
  // A new match, or somebody we have not met.
  meet(a, squad, n) {
    const row = this.list.length, look = lookOf(squad, n, a.id), m = this.models[look.k], rec = this.J.models[look.k], o = (row * COLS + KIT) * 4
    dress(this.D, o, look, rec, MODELS.indexOf(look.k), this.J.camos); const L = [0, 1, 2, 3].map(l => look.L.map(g => rec.groups[g]?.[l]).filter(p => p && p[1])), cut = look.cut.map(g => rec.cut[g]).filter(Boolean)
    const p = { a, id: a.id, row, squad, look, m, L, cut, o, pose: new Pose(m, a.id * 13 + 7), rag: null, fresh: true, last: 0, px: 0, seen: false, wound: 0, push: { dx: 0, dy: 0, dz: 0, x: 0, y: 0, z: 0, k: 0, boom: false, t: -9 }, air: 0, gunId: '', shape: null, rarity: 0, hold: HOLD.rifle, hot: 0, x: a.x, y: a.y, z: a.z, yaw: a.yaw, gl: 0, gr: 0, was: '', chute: 0, gx: 0, gone: false,
      s: { mode: 'stand', vx: 0, vz: 0, vy: 0, yaw: 0, pitch: 0, aim: false, sprint: false, ground: true, firing: false, gun: true, hold: HOLD.rifle, kind: 'ar', rl: -1, pl: -1, th: -1, ml: -1, gl: 0, gr: 0, seat: 0, steer: 0, fast: 0, k: 0 } }
    this.list.push(p); this.by.set(a.id, p); return p
  }
  start(match) { this.match = match; this.list.length = 0; this.by.clear(); this.canopy.cloth.count = this.canopy.away.count = this.canopy.lines.count = 0; const seen = {}, ids = [...new Set(match.actors.map(a => a.squad))]; for (const a of match.actors) { const s = ids.indexOf(a.squad); this.meet(a, s, seen[s] = (seen[s] ?? -1) + 1) } }
  // The place where a bullet leaves this person's gun, for flashes and tracers. False: use the eye.
  muzzle(id, out) { const p = this.by.get(id); if (!p || p.fresh || !p.s.gun) return false; const g = p.pose.gun; rot(v0, 0, g, 3, 0, p.hold.up ?? .012, p.hold.muzzle ?? .55); const x = g[0] + v0[0], y = g[1] + v0[1], z = g[2] + v0[2], c = Math.cos(p.yaw), s = Math.sin(p.yaw); out.x = p.x + x * c + z * s; out.y = p.y + y; out.z = p.z + z * c - x * s; return true }
  hear(e) {
    if (e.type === 'shot') { const p = this.by.get(e.id); if (p) { p.pose.fire(1); p.hot = 1.1 } return }
    if (e.type === 'hit') {
      const p = this.by.get(e.id); if (!p) return; const u = p.push, d = Math.hypot(e.dx || 0, e.dz || 0) || 1; u.dx = (e.dx || 0) / d; u.dz = (e.dz || 0) / d; u.dy = e.dy || 0; u.x = e.x; u.y = e.y; u.z = e.z; u.boom = !e.part && e.gun !== undefined && !e.dx && !e.dz ? true : e.gun === 'frag' || e.gun === 'strike'; u.k = Math.min(3.4, 1.1 + e.amount / 42); u.t = this.t
      if (p.rag || p.fresh) return; const c = Math.cos(p.yaw), s = Math.sin(p.yaw), wx = e.x - p.x, wz = e.z - p.z, lx = wx * c - wz * s, lz = wx * s + wz * c, h = e.y - p.y; p.pose.hit(u.dx * c - u.dz * s, u.dx * s + u.dz * c, Math.min(1, Math.max(0, h / Math.max(.6, p.a.eye + .12))), lx, Math.min(1.5, .35 + e.amount / 45), !!e.head)
      if (!e.armor) this.stain(p, lx, h, lz, e.head, e.amount)
    } else if (e.type === 'break') { const p = this.by.get(e.id); if (p && !p.rag) { const u = p.push, c = Math.cos(p.yaw), s = Math.sin(p.yaw); p.pose.stagger(u.dx * c - u.dz * s, u.dx * s + u.dz * c) } }
    else if (e.type === 'boom') this.boom = e
    else if (e.type === 'back' || e.type === 'revive') { const p = this.by.get(e.id); if (p && e.type === 'back') this.clean(p) }
  }
  clean(p) { for (let i = 0; i < 12; i++) this.D[p.o + 40 + i] = 0; p.wound = 0 }
  // Blood on the cloth, at the place on the body that was hit: the nearest limb, brought back to the man in his rest pose.
  stain(p, x, y, z, head, amount) {
    const P = p.pose.P, W = p.pose.W, J = p.m.J; let b = 1, best = 9; for (let i = 0; i < BONES; i++) { if (i === 9 || i === 13 || i === 17 || i === 21) continue; const d = (P[i * 3] - x) ** 2 + (P[i * 3 + 1] - y) ** 2 + (P[i * 3 + 2] - z) ** 2; if (d < best) { best = d; b = i } } if (head) b = 5
    let dx = x - P[b * 3], dy = y - P[b * 3 + 1], dz = z - P[b * 3 + 2]; const l = Math.hypot(dx, dy, dz) || 1, far = Math.min(l, head ? .14 : .2) / l; dx *= far; dy *= far; dz *= far; q0[0] = -W[b * 4]; q0[1] = -W[b * 4 + 1]; q0[2] = -W[b * 4 + 2]; q0[3] = W[b * 4 + 3]; rot(v0, 0, q0, 0, dx, dy, dz)
    const o = p.o + 40 + p.wound++ % 3 * 4, D = this.D; D[o] = J[b * 3] + v0[0]; D[o + 1] = J[b * 3 + 1] + v0[1]; D[o + 2] = J[b * 3 + 2] + v0[2]; D[o + 3] = .05 + Math.min(.07, amount * .0011)
  }
  gun(p, a) {
    const g = a.guns?.[a.slot]; if (!g) { p.gunId = ''; p.s.gun = false; return } if (g.id !== p.gunId || g.rarity !== p.rarity) { const st = gunStats(g); p.gunId = g.id; p.rarity = g.rarity; p.shape = this.guns.shape(g.id, st.kind, g.rarity); p.hold = this.arms.kinds[g.id]?.hold ?? holdOf(st.kind); p.s.hold = p.hold; p.s.kind = st.kind } p.s.gun = true
  }
  // What the pose engine wants to know about this person now.
  read(p, a, dt) {
    const s = p.s, c = Math.cos(a.yaw), n = Math.sin(a.yaw), st = a.state, h = a.hand; this.gun(p, a)
    s.vx = a.vx * c - a.vz * n; s.vz = a.vx * n + a.vz * c; s.vy = a.vy; s.yaw = a.yaw; s.pitch = a.pitch; s.sprint = a.act === 'sprint'; s.ground = a.ground; p.air = a.ground ? 0 : p.air + dt; p.hot = Math.max(0, p.hot - dt); s.firing = p.hot > .9; s.aim = a.aimT > .35 || p.hot > 0 && !s.sprint
    s.rl = h === 'reload' ? a.handT : -1; s.pl = h === 'plate' ? a.handT : -1; s.th = h === 'nade' ? a.handT : -1; s.ml = h === 'melee' ? a.handT : -1; s.fast = 0; s.steer = 0; s.k = 0; s.gl = s.gr = 0; s.free = false
    if (a.vehicle !== null && a.vehicle !== undefined) { s.mode = 'sit'; s.seat = a.seat; const v = this.match.combat?.vehicles?.[a.vehicle]; s.steer = v ? v.turn || 0 : 0; s.vx = s.vz = 0 }
    else if (st === 'fall') { s.mode = 'fall'; s.fast = Math.min(1, Math.max(0, -a.pitch)) } else if (st === 'chute') { s.mode = 'chute'; s.steer = a.cmd?.mx || 0 } else if (st === 'down') s.mode = 'down'
    else if (a.act === 'slide') s.mode = 'slide'; else if (a.act === 'swim') s.mode = 'swim'; else if (a.act === 'mantle') { s.mode = 'climb'; s.k = a.sim?.man ? a.sim.man[6] : a.handT } else if (h === 'revive') s.mode = 'revive'
    else if (p.air > .09) s.mode = 'air'; else s.mode = a.stance === 'prone' ? 'prone' : a.stance === 'crouch' ? 'crouch' : 'stand'
    s.free = s.mode === 'fall' || s.mode === 'chute' || s.mode === 'down' || s.mode === 'swim' || s.mode === 'climb' || s.mode === 'revive' || s.mode === 'sit' && !a.seat // the gun goes on the back
  }
  // Feet on stairs and slopes, only where one could see it.
  feet(p, a, dt) { const P = p.pose.P, c = Math.cos(a.yaw), n = Math.sin(a.yaw), w = this.world, at = i => { const x = P[i], z = P[i + 2], y = w.floorAt(a.x + x * c + z * n, a.y + .45, a.z + z * c - x * n) - a.y; return y > .42 || y < -.42 || !Number.isFinite(y) ? 0 : y }, k = 1 - Math.exp(-dt * 16); p.gl += (at(48) - p.gl) * k; p.gr += (at(60) - p.gr) * k; p.s.gl = p.gl; p.s.gr = p.gr }
  fall(p, a) { const u = p.push, hot = this.t - u.t < .4, B = this.boom; let push = hot && u.k ? u : null; if (B && Math.hypot(B.x - a.x, B.z - a.z) < 9) { const dx = a.x - B.x, dz = a.z - B.z, d = Math.hypot(dx, dz) || 1; push = { dx: dx / d, dy: -.35, dz: dz / d, x: B.x, y: B.y, z: B.z, k: 4.3 * Math.max(.3, 1 - d / 9), boom: true } } let h = p.id * 97 + Math.floor(this.t * 60); p.yaw = a.yaw; p.x = a.x; p.y = a.y; p.z = a.z; p.rag = new Rag(p.pose, a, this.world, push, () => { h = Math.imul(h ^ h >>> 13, 0x5bd1e995) + 0x3c6ef35f | 0; return (h >>> 8 & 0xffff) / 65536 }); p.dropped = 1 }
  update(t, me, match, events) {
    if (!this.ready || !match) return; const t0 = performance.now(), cam = this.camera, S = this.stats; if (match !== this.match) { this.start(match); this.t = 0 } this.t += t; this.n++; this.boom = null
    for (const e of events) this.hear(e)
    cam.updateMatrixWorld(); M4.multiplyMatrices(cam.projectionMatrix, M5.copy(cam.matrixWorld).invert()); FR.setFromProjectionMatrix(M4); const cx = cam.matrixWorld.elements[12], cy = cam.matrixWorld.elements[13], cz = cam.matrixWorld.elements[14], tall = 1.8 * (this.high || this.r.domElement.clientHeight || 800) * .5 * cam.projectionMatrix.elements[5]
    const B = this.body, H = this.hair, G = this.guns.mesh; for (const b of this.all) { b.eyes.clear(); b.sun.clear() } let posed = 0, drawn = 0, sails = 0, aways = 0, moved = false; this.near.length = 0
    for (let i = 0; i < this.list.length; i++) {
      const p = this.list[i], a = p.a, st = a.state, row = p.row, dead = st === 'dead' || st === 'duelwait' || st === 'spectate'
      if (st === 'plane' || dead && p.fresh) { p.fresh = true; p.rag = null; p.was = st; continue }
      if (dead && !p.rag) this.fall(p, a)
      if (!dead && p.rag) { p.rag = null; p.pose.reset(); p.fresh = true; this.clean(p) }
      if (!p.rag) { p.x = a.x; p.y = a.y; p.z = a.z; p.yaw = a.yaw }
      const dx = p.x - cx, dy = p.y + 1 - cy, dz = p.z - cz, d = Math.sqrt(dx * dx + dy * dy + dz * dz), px = tall / Math.max(.3, d); p.px = px; SPH.center.set(p.x, p.y + .95, p.z); const own = !p.rag && d < 1.6 && (dx * dx + dz * dz) < .3 && a.id === me?.id, inside = FR.intersectsSphere(SPH), sail = st === 'chute' // you do not see your own head from inside
      p.last += t; const every = p.fresh ? 1 : !inside && d > 30 ? 6 : px > RATE[0] ? 1 : px > RATE[1] ? 2 : px > RATE[2] ? 3 : 5, due = p.fresh || (this.n + row) % every === 0 && (posed < CAP || p.last > .2) || p.last > .25
      if (p.rag) { if (p.rag.live && t > 0) { p.rag.step(Math.min(t, .05)); p.pose.write(this.D, row * COLS * 4); posed++; moved = true } }
      else if (due) { const dt = p.fresh ? 1 / 60 : Math.min(.25, p.last); this.read(p, a, dt); if (px > LV[1] && p.s.ground && !p.fresh && (p.s.mode === 'stand' || p.s.mode === 'crouch')) this.feet(p, a, dt); p.pose.update(dt, p.s); p.pose.write(this.D, row * COLS * 4); this.D[p.o + 32] = p.pose.open[0]; this.D[p.o + 33] = p.pose.open[1]; p.last = 0; p.fresh = false; posed++; moved = true }
      B.put(row, p.x, p.y, p.z, p.yaw, p.look.tall)
      const l = px > LV[0] ? 0 : px > LV[1] ? 1 : px > LV[2] ? 2 : 3, hold = p.s.gun && p.shape && !(p.rag && p.rag.t > 6) && p.s.mode !== 'down'
      if (hold) this.place(p, G, row)
      if (inside && !own) { drawn++; const L = p.L[l]; for (let k = 0; k < L.length; k++) B.eyes.add(row, L[k]); if (l < 2) for (let k = 0; k < p.cut.length; k++) H.eyes.add(row, p.cut[k]); p.live = false; if (hold) { if (px > 70) this.near.push(p); else G.eyes.add(row, p.shape) } }
      if (d < this.shadowTo) { const L = p.L[Math.min(3, d < 14 ? Math.max(2, l) : 3)]; for (let k = 0; k < L.length; k++) B.sun.add(row, L[k]); if (hold && d < 45) G.sun.add(row, p.shape) }
      if (sail) { const e = this.camera.matrixWorld.elements, x = a.x - cx, y = a.y + 5 - cy, z = a.z - cz, d = x * x + y * y + z * z; if (d < 900 || x * e[8] + y * e[9] + z * e[10] < 0) { if (d < 3600) this.sail(p, sails++, a, this.canopy.cloth); else this.sail(p, aways++, a, this.canopy.away) } } else p.chute = 0
      p.was = st
    }
    const C = this.canopy; C.cloth.count = C.lines.count = sails; C.away.count = aways; if (sails) { C.cloth.instanceMatrix.needsUpdate = C.lines.instanceMatrix.needsUpdate = C.cloth.instanceColor.needsUpdate = true } if (aways) C.away.instanceMatrix.needsUpdate = C.away.instanceColor.needsUpdate = true
    this.arms.show(this.near, G.mats); for (const p of this.near) if (!p.live) G.eyes.add(p.row, p.shape)
    H.mats.set(B.mats); for (const b of this.all) { b.eyes.done(); b.sun.done(); b._matricesTexture.needsUpdate = true } this.tex.needsUpdate = true
    this.names(me, match, cx, cy, cz); S.posed = posed; S.drawn = drawn; S.tris = B.eyes.tris + H.eyes.tris + G.eyes.tris + this.arms.tris; S.shadowTris = B.sun.tris + G.sun.tris; S.ms = performance.now() - t0
  }
  // The gun follows the hand: pose space into the world. A dead hand lets go of it, and it lies beside the body.
  place(p, G, row) {
    const g = p.pose.gun, m = G.mats, o = row * 16
    if (p.rag) { if (p.dropped) { p.dropped = 0; const r = p.drop ??= new Float64Array(9), c = Math.cos(p.yaw), s = Math.sin(p.yaw); r[0] = p.x + g[0] * c + g[2] * s; r[1] = p.y + g[1]; r[2] = p.z + g[2] * c - g[0] * s; r[3] = p.a.vx * .4 + p.push.dx * .8; r[4] = .4; r[5] = p.a.vz * .4 + p.push.dz * .8; r[6] = p.yaw; r[7] = 0; r[8] = this.world.floorAt(r[0], p.y + .6, r[2]) + .035 } const r = p.drop, dt = 1 / 60; if (r[1] > r[8]) { r[4] -= 11 * dt; r[0] += r[3] * dt; r[1] = Math.max(r[8], r[1] + r[4] * dt); r[2] += r[5] * dt; r[6] += dt * 2.2; r[7] = Math.min(1, r[7] + dt * 2.6) } QT.setFromEuler(EU.set(0, r[6], r[7] * 1.5, 'YXZ')); V.set(r[0], r[1], r[2]); M4.compose(V, QT, ONE); m.set(M4.elements, o); return }
    q0[0] = 0; q0[1] = Math.sin(p.yaw / 2); q0[2] = 0; q0[3] = Math.cos(p.yaw / 2); mul(q1, 0, q0, 0, g, 3); rot(v0, 0, q0, 0, g[0], g[1], g[2]); QT.set(q1[0], q1[1], q1[2], q1[3]); V.set(p.x + v0[0], p.y + v0[1], p.z + v0[2]); M4.compose(V, QT, ONE); m.set(M4.elements, o)
  }
  sail(p, i, a, to) { const C = this.canopy, k = p.chute = Math.min(1, p.chute + .035), w = this.t * 1.3 + p.id, lean = (a.cmd?.mx || 0) * .22; EU.set(.1 + Math.sin(w) * .03, a.yaw, -lean + Math.sin(w * .7) * .04, 'YXZ'); QT.setFromEuler(EU); V.set(a.x, a.y + 1.42, a.z); M4.compose(V, QT, SC.set(.25 + .75 * k, .55 + .45 * k, .3 + .7 * k)); to.setMatrixAt(i, M4); if (to === C.cloth) C.lines.setMatrixAt(i, M4); to.setColorAt(i, COL.set(FLAG[p.squad % FLAG.length])) }
  names(me, match, cx, cy, cz) {
    let n = 0; const W = this.r.domElement.clientWidth, Hh = this.r.domElement.clientHeight
    const far = me && (me.state === 'duel' || me.state === 'duelwait') // in the arena nobody can help the ones on the island
    if (me) for (const p of this.list) {
      const a = p.a; if (a.squad !== me.squad || a.id === me.id || n > 2) continue; const T = this.tag[n++], ok = a.state === 'alive' || a.state === 'down' || a.state === 'chute' || a.state === 'fall'; V.set(p.x, p.y + a.eye + .42, p.z).project(this.camera); const on = ok && !far && !this.quiet && V.z < 1 && Math.abs(V.x) < 1.05 && Math.abs(V.y) < 1.05
      if (T.on !== on) { T.on = on; T.e.style.display = on ? '' : 'none' } if (!on) continue; const d = Math.hypot(a.x - cx, a.y - cy, a.z - cz), text = a.state === 'down' ? `${a.name} needs help` : d > 25 ? `${a.name}  ${Math.round(d / 5) * 5} m` : a.name, tint = a.state === 'down' ? '#ffb35c' : '#eef3f1'
      if (T.text !== text) T.e.textContent = T.text = text; if (T.tint !== tint) T.e.style.color = T.tint = tint; T.e.style.transform = `translate(${((V.x * .5 + .5) * W).toFixed(1)}px,${((.5 - V.y * .5) * Hh).toFixed(1)}px) translate(-50%,-100%)`; T.e.style.opacity = d < 3 ? '.35' : '1'
    }
    for (; n < 3; n++) { const T = this.tag[n]; if (T.on) { T.on = false; T.e.style.display = 'none' } }
  }
}
const EU = new THREE.Euler(), SC = new THREE.Vector3()
// A square parachute: nine cells, bent like a wing, and the lines down to the shoulders. The origin is the harness.
function sheet(nx, nz) {
  const P = [], I = [], U = [], W = 6.6, D = 2.5, top = 5.6
  const at = (i, j, under) => { const u = i / nx * 2 - 1, v = j / nz, ang = u * .62, cell = Math.abs(Math.sin((i / nx) * 9 * Math.PI)), th = (.34 * Math.sin(Math.PI * Math.min(1, .12 + v * .88)) + .05) * (under ? -.25 : .75 + .25 * cell); return [Math.sin(ang) * W * .83, top - (1 - Math.cos(ang)) * W * .83 + th, D * (.62 - v) * (1 - .16 * u * u)] }
  for (const under of [0, 1]) for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { P.push(...at(i, j, under)); U.push(i / nx, j / nz) }
  const row = nx + 1, n = row * (nz + 1); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * row + i, b = a + 1, c = a + row, d = c + 1; I.push(a, b, c, b, d, c, n + a, n + c, n + b, n + b, n + c, n + d) } for (let i = 0; i < nx; i++) { I.push(i, n + i, i + 1, i + 1, n + i, n + i + 1) }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); return { g, at, nx }
}
function canopies() {
  const near = sheet(28, 6), far = sheet(9, 2) // far: beyond 60 m, no lines, no shadow
  const mat = new THREE.MeshStandardMaterial({ roughness: .78, side: THREE.DoubleSide }), sail = g => { const m = new THREE.InstancedMesh(g, mat, 48); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(48 * 3).fill(1), 3); return m }, cloth = sail(near.g), away = sail(far.g), { at, nx } = near
  const Q = [], K = [], line = (a, b, w) => { for (const s of [0, 1]) { const o = Q.length / 3, x = s ? 0 : w, z = s ? w : 0; Q.push(a[0] - x, a[1], a[2] - z, a[0] + x, a[1], a[2] + z, b[0] + x, b[1], b[2] + z, b[0] - x, b[1], b[2] - z); K.push(o, o + 1, o + 2, o, o + 2, o + 3) } }
  for (const s of [-1, 1]) { const ring = [s * .2, .12, 0], split = [s * .42, 1.5, 0]; line(ring, split, .012); for (const i of [0, 4, 8, 12]) for (const j of [1, 4]) line(split, at(s < 0 ? i : nx - i, j, 1), .006) }
  const h = new THREE.BufferGeometry(); h.setAttribute('position', new THREE.Float32BufferAttribute(Q, 3)); h.setIndex(K); h.computeVertexNormals(); h.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); const lines = new THREE.InstancedMesh(h, new THREE.MeshStandardMaterial({ color: '#2a2c28', roughness: .9, side: THREE.DoubleSide }), 48)
  for (const m of [cloth, away, lines]) { m.frustumCulled = false; m.count = 0; m.castShadow = m === cloth; m.receiveShadow = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage) } return { cloth, away, lines }
}
