// The outside world as one sees it: builds everything while loading, then decides for every picture what to draw.
import * as THREE from 'three'
import { Peek } from './peek.js'
import { U, SUN, patchAll, fade } from './light.js'
import { Geo } from './geo.js'
import { loadSurfaces, Static, Multi, cull, AT, DEPTH } from './static.js'
import { buildHouses } from './houses.js'
import { buildProps } from './props.js'
import { Ground, noiseMaps, roadPaint } from './ground.js'
import { Grass, Trees } from './plants.js'
import { Furniture, signBoards } from './furn.js'
import { Sky, sea } from './sky.js'
import { Sun, bakeSky, aim, matrix } from './bake.js'
import { Post } from './post.js'
patchAll()
// area: most pixels drawn; low: smallest share of them when the chip is busy; far: how far things keep their detail.
export const PRESETS = {
  deck: { area: 1280 * 800, low: .8, near: 2048, move: 1024, samples: 4, grass: .8, reach: 40, detail: 1, sharp: .5, ao: 0, budget: 12.5 },
  high: { area: 2.4e6, low: .7, near: 3072, move: 1536, samples: 4, grass: 1, reach: 46, detail: 1.35, sharp: .35, ao: 1, budget: 11 },
  ultra: { area: 9e6, low: .75, near: 4096, move: 2048, samples: 4, grass: 1, reach: 46, detail: 1.9, sharp: .3, ao: 1, budget: 13 },
}
const ALL = Array.from({ length: 6 }, () => new THREE.Plane(new THREE.Vector3(), 1)), tick = () => new Promise(r => setTimeout(r)), YES = () => true, FAR = new Float64Array([-1, 1e12, -1, 1e12, 1e12]), NEAR = new Float64Array([1024, 1e12, 1024, 1e12, 1e12]), TREES = new Float64Array(5)
export class Env {
  constructor(renderer, scene, camera, world) {
    Object.assign(this, { renderer, scene, camera, world }); this.name = 'high'; this.set = PRESETS.high; this.w = this.h = 1; this.ready = false; this.time = 0; this.root = new THREE.Group(); this.root.matrixAutoUpdate = false; scene.add(this.root); this.dark = new THREE.Scene(); this.dark.matrixWorldAutoUpdate = false
    this.frustum = new THREE.Frustum(); this.lightView = new THREE.Frustum(); this.m = new THREE.Matrix4(); this.stats = { calls: 0, tris: 0, gpu: 0, js: 0 }; this.casters = []; this.depths = new WeakMap(); this.keep = []; this.look = 0; this.doorWait = false; this.fixed = 0; this.hold = 0; this.late = 16.7; this.queries = []; this.gpuList = new Float32Array(120); this.gpuN = 0
    renderer.autoClear = false; renderer.shadowMap.enabled = false; renderer.toneMapping = THREE.NoToneMapping; renderer.info.autoReset = false; renderer.outputColorSpace = THREE.SRGBColorSpace; this.timer = renderer.getContext().getExtension('EXT_disjoint_timer_query_webgl2')
  }
  // 'deck', 'high' or 'ultra'. May be called at any time.
  preset(name) { const p = PRESETS[name]; if (!p) return; this.name = name; this.set = p; if (this.post) this.fit() }
  resize(w, h) { this.w = w; this.h = h; this.fit() }
  fit() {
    const dpr = globalThis.devicePixelRatio || 1, s = this.set, k = Math.min(dpr, Math.sqrt(s.area / (this.w * this.h))), W = Math.max(2, Math.round(this.w * k)), H = Math.max(2, Math.round(this.h * k)), R = this.renderer; R.setPixelRatio(1); R.setSize(W, H, false); if (!this.post) return
    this.post.resize(W, H, s.samples, s.ao); this.post.last.uniforms.uSharp.value = s.sharp; if (this.fixed) this.post.scale = this.fixed; else this.post.scale = 1
    if (this.sun && (this.sun.ofs[0] !== s.near || this.sun.ofs[2] !== s.move)) this.sun.size(s.near, s.move); if (this.grass) { this.grass.density = s.grass; this.grass.mesh.material.uniforms.uReach.value = s.reach }
  }
  async load(progress = () => {}) {
    const R = this.renderer, W = this.world, S = this.scene; let step = 0; const go = async () => { progress(Math.min(1, ++step / 26)); await tick() }; const [noise, wave] = noiseMaps(); U.uNoise.value = noise; await go()
    const surf = this.surf = await loadSurfaces(R, () => progress(Math.min(1, ++step / 26))); this.ground = new Ground(W, surf, Multi); await go()
    const G = new Geo(surf, 3 << 20), signs = [], chunks = buildHouses(G, W, signs); await go(); chunks.push(...buildProps(G, W)); this.solid = new Static(surf, G, chunks); await go()
    this.furn = new Furniture(W, surf); await go(); this.trees = new Trees(W, R); this.grass = new Grass([this.ground.w1, this.ground.w2]); await go(); this.sky = new Sky(R); this.sea = sea(W, wave); this.paint = roadPaint(W, surf); this.signs = signBoards(signs)
    this.root.add(this.solid.mesh, this.furn.mesh, this.furn.blob, this.signs, this.ground.mesh, this.paint, this.grass.mesh, this.trees.group, this.sky.mesh, this.sea); this.solid.mesh.renderOrder = -3; this.furn.mesh.renderOrder = -4; this.ground.mesh.renderOrder = -1
    this.dark.add(this.solid.shadow, this.ground.shadow, this.trees.shadow, this.furn.shadow); this.gl = []; await go()
    // The sun over the whole island, then the light of the sky
    const s = this.set; this.sun = new Sun(R, s.near, 4096, s.move); this.cast(ALL, 0, 0, 0, 1); this.sun.bakeFar(this.dark); await go(); await this.sky.bake(go); await bakeSky(R, W, this.dark, () => this.cast(ALL, 0, 0, 0, 2), go)
    this.post = new Post(R); this.fit(); this.part = 0; this.again = false; this.shadowAt = new THREE.Vector3(1e9, 0, 0); this.ready = true; this.warm(); progress(1)
  }
  // Compile every shader now, so that nothing has to be compiled while playing.
  warm() { const R = this.renderer, t = R.getRenderTarget(); R.setRenderTarget(this.post.main); this.scene.updateMatrixWorld(); R.compile(this.scene, this.camera); R.setRenderTarget(this.sun.near); R.compile(this.dark, this.sun.cn); R.setRenderTarget(t)
    // What others let throw shadows is drawn with DEPTH, single or in numbers; the first of them (the plane) only comes with the match
    const D = new THREE.Scene(), g = new THREE.PlaneGeometry(.01, .01), c = new THREE.OrthographicCamera(); for (const m of [new THREE.Mesh(g, DEPTH), new THREE.InstancedMesh(g, DEPTH, 1)]) { m.frustumCulled = false; D.add(m) } this.sun.draw(this.sun.move, c, D); g.dispose()
    for (let i = 0; i < 2; i++) this.draw(true) }
  // Choose what throws shadows. how: 0 near map, 1 the whole island, 2 the whole island with rooms, for the sky light.
  // part: 0 everything at once, 1 the houses, 2 the props and the ground, 3 the trees and the furniture
  cast(planes, x, y, z, how, part = 0) {
    if (part === 3) this.solid.shadow.visible = this.ground.shadow.visible = false; else {
    const near = how === 0 ? 18 : 0; cull(this.solid.chunks, this.solid.list, this.solid.shadow, planes, x, y, z, c => part && (c.t === 'house') !== (part === 1) ? false : c.t === 'house' ? how === 0 ? c.lod === (c.inside || AT[0] > 20 ? 1 : 0) /* skirtings and lamps throw no shadow worth drawing */ : how === 1 ? c.lod === (c.inside ? 1 : 0) : c.lod === (c.inside ? 1 : 0) : c.lod === (AT[0] < near ? 0 : 1), false)
    this.ground.level(x, z); if (how) for (const c of this.ground.chunks) { c.start = c.lods[0].start; c.count = c.lods[0].count } if (part === 1) this.ground.shadow.visible = false; else cull(this.ground.chunks, this.solid.list, this.ground.shadow, planes, x, y, z, YES, false) }
    this.trees.shadow.visible = part === 0 || part === 3; if (!this.trees.shadow.visible) { this.furn.shadow.visible = false; return }
    this.trees.cull(1, how ? null : planes, x, z, how ? FAR : NEAR); if (how) this.furn.shadow.visible = false; else this.furn.cull(this.furn.shadow, planes, x, y, z, 15)
  }
  // The fort of the second-chance duel lies outside the circle, but the rules keep the storm out of it: clear air there.
  update(dt, camera, match) {
    if (!this.ready) return; this.time += dt; U.uTime.value = this.time % 3600; fade(dt); this.dt = dt; if (dt > 0) { this.late += (Math.min(60, dt * 1e3) - this.late) * .05; if (!this.timer) this.scaleTo() } if (!match) this.vista(camera); const z = match?.zone; const A = this.world.duelArena; if (z) U.uStorm.value.set(z.x, z.z, z.r, A && Math.abs(camera.position.x - A.x) < 26 && Math.abs(camera.position.z - A.z) < 21 ? 0 : 1); else if (!this.keepStorm) U.uStorm.value.w = 0
    if (dt > 0) { const m = this.furn.swing(dt); if (this.doorWait && !m) this.again = true; this.doorWait = m } let hurt = 0; if (match?.actors) for (const a of match.actors) if (!a.bot) { hurt = a.state === 'down' ? .8 : 0; break } const uh = this.post.last.uniforms.uHurt; uh.value += (hurt - uh.value) * Math.min(1, dt * 6)
  }
  // Behind the title: a slow look over the town.
  vista(c) { if (this.free) return; const t = this.time * .012, y = this.world.height(20, -40) + 9; c.position.set(20, y, -40); c.rotation.set(0, 0, 0); c.lookAt(20 + Math.sin(t + .6) * 50, y - 3, -40 + Math.cos(t + .6) * 50); c.updateMatrixWorld() }
  render() { if (!this.ready) return; const a = performance.now(); this.renderer.info.reset(); this.clock(true); this.draw(false); this.clock(false); this.stats.js = performance.now() - a; this.stats.calls = this.renderer.info.render.calls; this.stats.tris = this.renderer.info.render.triangles }
  draw(all) {
    const R = this.renderer, C = this.camera, s = this.set, P = this.post, D = s.detail, ac = R.autoClear; C.updateMatrixWorld(); const x = C.matrixWorld.elements[12], y = C.matrixWorld.elements[13], z = C.matrixWorld.elements[14]; U.uCam.value.set(x, y, z); U.uView.value.copy(C.matrixWorld); this.frustum.setFromProjectionMatrix(this.m.multiplyMatrices(C.projectionMatrix, C.matrixWorldInverse)); const F = this.frustum.planes; this.scene.updateMatrixWorld(); this.scene.matrixWorldAutoUpdate = false; R.autoClear = false; this.multi = 0; R.setClearColor(0, 0)
    // Shadows near you: drawn again after six metres or when a door has moved. It takes three frames, in a map nobody looks at yet; until then, and after a jump, the far map serves.
    const S = this.sun, c = S.cn, far = Math.hypot(x - this.shadowAt.x, y - this.shadowAt.y, z - this.shadowAt.z), now = all || S.stale
    if (now || (this.part === 0 && (far > 6 || this.again))) { S.stale = this.again = false; this.shadowAt.set(x, y, z); const p = S.snap(c, x, y, z, S.half, S.ofs[0], S.p); p.addScaledVector(SUN, 120); aim(c, p, S.half, 1, 240); this.lightView.setFromProjectionMatrix(this.m.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)); this.part = now ? 0 : 1; if (now) { this.cast(this.lightView.planes, x, y, z, 0); S.draw(S.near, c, this.dark); matrix(c, U.uMN.value); this.count(this.dark) } }
    if (this.part) { const q = this.shadowAt; this.cast(this.lightView.planes, q.x, q.y, q.z, 0, this.part); S.draw(S.spare, c, this.dark, this.part > 1); this.count(this.dark); if (this.part === 3) { S.swap(); matrix(c, U.uMN.value); this.part = 0 } else this.part++ }
    this.movers(x, y, z, C)
    const Z = Math.max(1, C.projectionMatrix.elements[5] / 2.6) * D /* through a scope everything is nearer */, h1 = 34 * Z, h2 = 84 * Z, h3 = 160 * Z, p1 = 52 * Z, p2 = 120 * Z, K = this.peek ||= new Peek(), home = this.furn.home(x, y, z); K.look(home, x, y, z); this.multi += cull(this.solid.chunks, this.solid.list, this.solid.mesh, F, x, y, z, c => (!K.on || c.house === home || K.sees(c.x, c.z, c.r)) && (c.t === 'house' ? c.inside ? (AT[0] < h1 ? c.lod === 0 : c.lod === 1 && AT[0] < h3) : c.lod === (AT[0] < h2 ? 0 : 1) : c.lod === (AT[0] < p1 ? 0 : AT[0] < p2 ? 1 : 2)), true)
    this.ground.level(x, z); this.multi += cull(this.ground.chunks, this.solid.list, this.ground.mesh, F, x, y, z, YES, true); this.multi += this.furn.cull(this.furn.mesh, F, x, y, z, 24 * Math.sqrt(D), K); this.multi += this.grass.update(C.matrixWorld.elements[13] > 90 ? HIGH : U.uCam.value, F, this.ground.height)
    const T = TREES, D2 = D * D; T[0] = 676 * D2; T[1] = 6400 * D2; T[2] = 256 * D2; T[3] = 2025 * D2; T[4] = 57600; this.trees.cull(0, F, x, z, T); this.signs.visible = y < 90; this.sky.update(C, this.time); if (this.hide) for (const k of ['solid', 'furn', 'ground', 'grass']) if (this.hide[k]) this[k].mesh.visible = false
    if (this.hide) { this.trees.group.visible = !this.hide.trees; this.sky.mesh.visible = !this.hide.sky; this.sea.visible = !this.hide.sea }
    const [w, h] = P.size(), M = P.main; M.viewport.set(0, 0, w, h); M.scissor.set(0, 0, w, h); M.scissorTest = true; R.setRenderTarget(M); R.clear(true, true, false); R.render(this.scene, C); this.scene.matrixWorldAutoUpdate = true; P.run(all ? 99 : Math.min(.1, this.dt || .016), C); R.autoClear = ac
  }
  count(o) { for (const c of o.children) if (c.isBatchedMesh && c.visible) for (let i = 0; i < c._multiDrawCount; i++) this.multi += c._multiDrawCounts[i] / 3 }
  // People, cars and whatever else moves and throws a shadow
  // An ordinary render with an orthographic camera; keep it orthographic, the people choose their cheaper shapes by that.
  movers(x, y, z, C) {
    if ((this.look -= 1) <= 0) { this.look = 24; this.casters.length = 0; this.scene.traverse(o => { if (o.isMesh && o.castShadow) { this.casters.push(o); o.layers.enable(3) } }) } const L = this.casters, S = this.sun, c = S.cm, R = this.renderer; let any = false; for (const o of L) if (o.visible) { any = true; break }
    if (!any) { if (this.empty) return; this.empty = true } else this.empty = false
    const e = C.matrixWorld.elements, q = Math.hypot(e[8], e[10]) || 1, half = 34, p = S.snap(c, x - e[8] / q * 22, y, z - e[10] / q * 22, half, S.ofs[2], S.p); p.addScaledVector(SUN, 90); aim(c, p, half, 1, 180); matrix(c, U.uMM.value); c.layers.set(3); for (let i = 0; i < L.length; i++) { this.keep[i] = L[i].material; L[i].material = L[i].customDepthMaterial || this.depthOf(L[i]) } S.draw(S.move, c, this.scene); for (let i = 0; i < L.length; i++) L[i].material = this.keep[i]
  }
  // One depth material for each thing that moves: shared between single and many-fold meshes three.js would look for the shader anew every picture
  depthOf(o) { let m = this.depths.get(o); if (!m) this.depths.set(o, m = DEPTH.clone()); return m }
  // How long the graphics chip takes, asked without waiting for it; the size of the picture follows from that.
  clock(start) {
    const T = this.timer; if (!T) return; const gl = this.renderer.getContext()
    if (start) { this.q = this.queries.find(q => !q.busy); if (!this.q) { if (this.queries.length > 7) return; this.queries.push(this.q = { q: gl.createQuery(), busy: false }) } gl.beginQuery(T.TIME_ELAPSED_EXT, this.q.q); return } if (this.q) { gl.endQuery(T.TIME_ELAPSED_EXT); this.q.busy = true; this.q = null }
    for (const q of this.queries) if (q.busy && gl.getQueryParameter(q.q, gl.QUERY_RESULT_AVAILABLE)) { q.busy = false; if (gl.getParameter(T.GPU_DISJOINT_EXT)) continue; const ms = gl.getQueryParameter(q.q, gl.QUERY_RESULT) / 1e6; this.stats.gpu = ms; this.gpuList[this.gpuN++ % 120] = ms; this.mean = (this.mean ?? ms) * .95 + ms * .05; this.scaleTo(ms) }
  }
  // The picture gets coarser only when the chip is over its budget and frames do come late (or it is far over), and finer again when there is room for it. Without a timer the frame time decides.
  scaleTo() {
    if (this.fixed || !this.post || --this.hold > 0) return; const b = this.set.budget, P = this.post, over = this.timer ? this.mean > b && this.late > 17.5 || this.mean > b * 1.25 : this.late > 18.6, room = this.timer ? this.mean < b * .72 : this.late < 17
    if (over && P.scale > this.set.low) { P.scale = Math.max(this.set.low, P.scale - .05); this.hold = 40 } else if (room && P.scale < 1) { P.scale = Math.min(1, P.scale + .05); this.hold = this.timer ? 120 : 900 }
  }
}
const HIGH = new THREE.Vector3(0, 1e4, 0)
