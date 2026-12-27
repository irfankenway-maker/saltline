// What belongs to the match and lies or flies about: loot, cases, buy stations, contract desks, the supply drop, the plane. Nearly all of it is one BatchedMesh, so one draw call and one for its shadow.
// Only what is near the camera sits in it; the list is made new five times a second and at once when somebody takes something. Measured with scripts/match-things.mjs.
import * as THREE from 'three'
import { live } from './live.js'
import { paint } from './map.js'
import { Stage } from './stage.js'
import { sheet, material, RARE, Shape, PROPS, ammo, plates, cash, nade, kit, radio, cloth, stick, crate, drop, canopy, station, desk, flagpole, plane } from './shapes.js'
const V3 = THREE.Vector3, MAX = 320, NEAR = 52, GUNS = 78, REAL = 5.5, UP = new V3(0, 1, 0)
const hash = i => { const v = Math.sin(i * 91.7) * 43758.5; return v - Math.floor(v) }
// A few hundred triangles instead of ten thousand: corners that share a small cell become one. Good from a few steps away, nearer the real model lies there.
function lighter(g, cell, col, surf) {
  const P = g.attributes.position, I = g.index, id = new Map(), at = new Int32Array(P.count), sum = []; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = Math.round(x / cell) * 4e6 + Math.round(y / cell) * 2e3 + Math.round(z / cell); let j = id.get(k); if (j === undefined) { j = sum.length; id.set(k, j); sum.push([0, 0, 0, 0]) } const s = sum[j]; s[0] += x; s[1] += y; s[2] += z; s[3]++; at[i] = j }
  const tri = [], seen = new Set(); for (let i = 0; i < I.count; i += 3) { const a = at[I.getX(i)], b = at[I.getX(i + 1)], c = at[I.getX(i + 2)]; if (a === b || b === c || a === c) continue; const l = [a, b, c].sort((p, q) => p - q), k = l[0] * 1e10 + l[1] * 1e5 + l[2]; if (seen.has(k)) continue; seen.add(k); tri.push(a, b, c) }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.BufferAttribute(new Float32Array(sum.flatMap(s => [s[0] / s[3], s[1] / s[3], s[2] / s[3]])), 3)); o.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(sum.length * 2), 2)); o.setIndex(tri); o.computeVertexNormals(); return new Shape().add(o, col, surf).done()
}
// The same thing for further away: corners of one side and colour that share a cell become one, so small parts vanish and big edges stay hard.
function thin(g, cell) {
  const A = g.attributes, P = A.position, N = A.normal, K = A.color, I = g.index, id = new Map(), at = new Int32Array(P.count), rep = [], sum = []; for (let i = 0; i < P.count; i++) {
    const n = [N.getX(i), N.getY(i), N.getZ(i)], m = n.reduce((b, v, j) => Math.abs(v) > Math.abs(n[b]) + 1e-3 ? j : b, 0), k = [Math.round(P.getX(i) / cell), Math.round(P.getY(i) / cell), Math.round(P.getZ(i) / cell), m * 2 + (n[m] > 0), K ? Math.round(K.getX(i) * 9) * 100 + Math.round(K.getY(i) * 9) * 10 + Math.round(K.getZ(i) * 9) : 0].join()
    let j = id.get(k); if (j === undefined) { j = rep.length; id.set(k, j); rep.push(i); sum.push([0, 0, 0, 0]) } const q = sum[j]; q[0] += P.getX(i); q[1] += P.getY(i); q[2] += P.getZ(i); q[3]++; at[i] = j }
  const tri = [], seen = new Set(); for (let i = 0; i < I.count; i += 3) { const a = at[I.getX(i)], b = at[I.getX(i + 1)], c = at[I.getX(i + 2)]; if (a === b || b === c || a === c) continue; const k = [a, b, c].sort((p, q) => p - q).join(); if (seen.has(k)) continue; seen.add(k); tri.push(a, b, c) }
  const o = new THREE.BufferGeometry(); for (const k in A) { const a = A[k], n = a.itemSize, v = new a.array.constructor(rep.length * n); rep.forEach((i, j) => { for (let c = 0; c < n; c++) v[j * n + c] = k === 'position' ? sum[j][c] / sum[j][3] : a.array[i * n + c] }); o.setAttribute(k, new THREE.BufferAttribute(v, n, a.normalized)) } o.setIndex(tri); return o
}
const CRATE = 26 * 26, SMALL = 18 * 18 // from here on the coarser copy lies there
export class Things {
  constructor(renderer, scene, camera, world) { Object.assign(this, { renderer, scene, camera, world }); live.camera = camera; live.world = world; this.stats = { ms: 0, shown: 0, tris: 0 }; this.t = 0; this.real = new Map(); this.up = []; live.stage = new Stage(this); live.things = this }
  async load(on = () => {}) {
    await document.fonts?.load?.("800 40px 'Archivo Variable'").catch(() => {}); for (const k of paint(this.world)) { on(k * .4); await new Promise(r => setTimeout(r)) }
    this.map = sheet(); this.mat = material(this.map); const G = this.shape = {}, L = { plate: plates, cash, grenade: () => nade(false), smoke: () => nade(true), selfrevive: kit, strike: radio, station, flagpole, canopy, plane, drop0: () => drop(false), drop1: () => drop(true), mark: () => stick('#ffcf5a'), flare: () => stick('#ff5a3c'), hunt: () => desk('hunt'), crates: () => desk('crates'), scout: () => desk('scout') }
    for (const k of ['rifle', 'smg', 'sniper', 'shotgun', 'pistol', 'rocket']) L['ammo:' + k] = () => ammo(k); for (let i = 0; i < 5; i++) { L['cloth' + i + '~'] = () => cloth(i); if (i > 1) L['stick' + i] = () => stick(RARE[i]) } for (const t of [1, 2, 3]) { L[`crate${t}0`] = () => crate(t, false); L[`crate${t}1`] = () => crate(t, true) }
    for (const k in L) G[k] = L[k]().done(); on(.6); await this.arms(G); for (const k of Object.keys(G)) { const c = k.startsWith('crate') && k !== 'crates' ? .16 : k.startsWith('gun:') ? .06 : k.startsWith('ammo:') || ['cash', 'grenade', 'smoke', 'plate', 'selfrevive', 'strike'].includes(k) ? .06 : 0; if (c) G[k + '~'] = thin(G[k], c) } on(.9)
    // Two bundles, one draw call each: what throws a shadow, and small things further away, which throw none
    const small = k => k.endsWith('~') && !k.startsWith('crate'); this.gid = {}; this.tri = {}; this.of = {}; this.bytes = 0; this.mesh = this.bundle(G, Object.keys(G).filter(k => !small(k)), 'things', true); this.far = this.bundle(G, Object.keys(G).filter(small), 'things-far', false); const B = this.mesh; this.sets = [B, this.far]
    // Propellers: four turning discs. forceSinglePass: see-through and two-sided would else be drawn twice, asking for its shader key each time
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.translate(64, 64); const r = g.createRadialGradient(0, 0, 6, 0, 0, 62); r.addColorStop(0, 'rgba(30,34,36,.55)'); r.addColorStop(.9, 'rgba(30,34,36,.16)'); r.addColorStop(1, 'rgba(30,34,36,0)'); g.fillStyle = r; g.fillRect(-64, -64, 128, 128); g.fillStyle = 'rgba(20,24,26,.34)'; for (let i = 0; i < 6; i++) { g.rotate(Math.PI / 3); g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 60, -.16, .16); g.fill() }
    this.prop = new THREE.InstancedMesh(new THREE.CircleGeometry(2.05, 28), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, forceSinglePass: true, depthWrite: false, side: THREE.DoubleSide }), 4); this.prop.frustumCulled = false; this.prop.visible = false; this.scene.add(this.prop)
    // A line on the ground: where to scout, where shells will fall
    this.ring = this.line('#e8bd55', .72); this.fire = this.line('#ff5a3c', .85); this.warm(); on(1)
  }
  // Builds the code for the shadow of all this while loading, or the first loot near you costs a long picture in the middle of the game.
  warm() {
    const R = this.renderer, B = this.mesh, was = R.getRenderTarget(), t = new THREE.WebGLRenderTarget(8, 8), s = new THREE.Scene(), c = new THREE.PerspectiveCamera(60, 1, .1, 50), dim = B.customDepthMaterial = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide }), mat = B.material, home = B.parent
    s.add(B); B.setVisibleAt(0, true); B.setMatrixAt(0, new THREE.Matrix4().makeTranslation(0, 0, -5)); R.setRenderTarget(t); B.material = dim; R.render(s, c); B.material = mat
    const more = [this.prop, this.ring, this.fire], see = more.map(o => o.visible); s.remove(B); for (const o of more) { o.visible = true; s.add(o) } R.render(s, c); more.forEach((o, i) => { o.visible = see[i]; home.add(o) })
    R.setRenderTarget(was); B.setVisibleAt(0, false); home.add(B); t.dispose()
  }
  bundle(G, keys, name, shadow) {
    let nv = 0, ni = 0; for (const k of keys) { nv += G[k].attributes.position.count; ni += G[k].index.count } const B = new THREE.BatchedMesh(MAX, nv, ni, this.mat); for (const k of keys) { this.gid[k] = B.addGeometry(G[k]); this.tri[k] = G[k].index.count / 3; this.of[k] = B } for (let i = 0; i < MAX; i++) { B.addInstance(this.gid[keys[0]]); B.setVisibleAt(i, false) }
    B.sortObjects = false; B.castShadow = shadow; B.receiveShadow = true; B.frustumCulled = false; B.name = name; B.n = B.was = 0; this.scene.add(B); this.bytes += nv * 60 + ni * 4; return B
  }
  line(col, opacity) { const n = 97, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3)); const i = []; for (let k = 0; k < n - 1; k++) i.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 1, k * 2 + 3, k * 2 + 2); g.setIndex(i); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: col, transparent: true, forceSinglePass: true, opacity, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); m.visible = false; m.frustumCulled = false; this.scene.add(m); return m }
  lay(m, x, z, r, y0 = null) { const k = x + z * 7 + r * 13; m.visible = true; if (m.k === k) return; m.k = k; const p = m.geometry.attributes.position, w = this.world; for (let i = 0; i < 97; i++) { const a = i / 96 * Math.PI * 2, s = Math.sin(a), c = Math.cos(a); for (const [j, q] of [[0, r - .16], [1, r + .16]]) { const X = x + s * q, Z = z + c * q; p.setXYZ(i * 2 + j, X, Math.max(w.water, y0 === null ? w.height(X, Z) : w.floorAt(X, y0 + 1.5, Z)) + .07, Z) } } p.needsUpdate = true }
  // The real guns: a light copy for the distance, and small pictures of them for the screen. If the gun view is not there yet, simple stand-ins.
  async arms(G) {
    let load = null; try { load = live.loadGun || (await import('../gfx/gun/index.js')).loadGunModel } catch { /* not built yet */ } this.loadGun = load; this.fit = {}; live.icons = {}; this.sized = {}
    for (const id in live.guns) {
      let m = null; try { m = load && await load(id, 1) } catch { m = null }
      if (m) { m.updateMatrixWorld(true); m.geometry.computeBoundingBox(); const b = m.geometry.boundingBox; this.fit[id] = b; G['gun:' + id] = lighter(m.geometry, .0125, '#2b2f31', [.5, .5, 0, .8]) } else { const s = new Shape(), k = { pistol: .22, smg: .55, sniper: 1.1, launcher: .95, lmg: 1 }[live.guns[id].kind] || .85; s.box(0, 0, -k * .2, .05, .08, k, '#2b2f31', [.5, .5, 0, .8]).box(0, -.09, .02, .035, .14, .05, '#2b2f31', [.6, .2, 0, .8]).box(0, -.1, -k * .22, .03, .16, .06, '#2b2f31', [.6, .2, 0, .8]); G['gun:' + id] = s.done(); this.fit[id] = G['gun:' + id].boundingBox }
    }
    if (load && Object.keys(live.guns).some(id => G['gun:' + id].index.count > 900)) this.pictures(load).catch(() => {}); else this.loadGun = null
  }
  // Side views of all guns in light grey, 320 x 120, for the ammunition box, the kill feed and the card
  async pictures(load) {
    const W = 384, H = 144, R = this.renderer, t = new THREE.WebGLRenderTarget(W, H, { samples: 4 }), sc = new THREE.Scene(), px = new Uint8Array(W * H * 4), c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), mat = new THREE.MeshNormalMaterial()
    for (const id in live.guns) { const m = await load(id, 1); if (!m) continue; m.material = mat; sc.clear(); sc.add(m); const b = this.fit[id], w = b.max.z - b.min.z, h = b.max.y - b.min.y, k = Math.max(w / 2 * 1.03, h / 2 * W / H * 1.05), cam = new THREE.OrthographicCamera(-k, k, k * H / W, -k * H / W, .01, 10); cam.position.set(3, (b.max.y + b.min.y) / 2, (b.max.z + b.min.z) / 2); cam.up.set(0, 1, 0); cam.lookAt(0, cam.position.y, cam.position.z); const old = R.getRenderTarget(), cc = R.getClearColor(new THREE.Color()), ca = R.getClearAlpha(), am = R.autoClear; R.autoClear = true; R.setRenderTarget(t); R.setClearColor(0, 0); R.clear(); R.render(sc, cam); R.setRenderTarget(old); R.setClearColor(cc, ca); R.autoClear = am
      await R.readRenderTargetPixelsAsync(t, 0, 0, W, H, px); const im = g.createImageData(W, H), D = im.data; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const s = ((H - 1 - y) * W + x) * 4, o = (y * W + x) * 4, a = px[s + 3], l = a ? .5 + .5 * Math.max(0, px[s + 1] / 255 * .75 + px[s + 2] / 255 * .45) : 0; D[o] = 238 * l; D[o + 1] = 242 * l; D[o + 2] = 234 * l; D[o + 3] = a } g.putImageData(im, 0, 0); live.icons[id] = c.toDataURL() }
    t.dispose(); live.ui?.screen.refresh(); if (live.ui) live.ui.screen.gk = null
  }
  // ---- Every picture ----
  begin() { for (const B of this.sets) B.n = 0; this.stats.tris = 0; this.up.length = 0 }
  put(k, x, y, z, ry = 0, n = null, m = null) {
    const B = this.of[k]; if (!B || B.n >= MAX) return -1; const i = B.n++, M = this.M ??= new THREE.Matrix4(), q = this.q ??= new THREE.Quaternion(), e = this.e ??= new THREE.Quaternion(), one = this.one ??= new V3(1, 1, 1), p = this.p ??= new V3()
    q.setFromAxisAngle(UP, ry); if (n) q.premultiply(e.setFromUnitVectors(UP, n)); M.compose(p.set(x, y, z), q, one); if (m) M.multiply(m); B.setGeometryIdAt(i, this.gid[k]); B.setMatrixAt(i, M); B.setVisibleAt(i, true); this.stats.tris += this.tri[k]; return i
  }
  end() { this.stats.shown = 0; for (const B of this.sets) { for (let i = B.n; i < B.was; i++) B.setVisibleAt(i, false); B.was = B.n; this.stats.shown += B.n; B.visible = B.n > 0 } }
  slope(x, y, z) { const w = this.world, h = w.height(x, z), N = this.N ??= new V3(); if (Math.abs(h - y) > .15) return null; return N.set(w.height(x - .35, z) - w.height(x + .35, z), .7, w.height(x, z - .35) - w.height(x, z + .35)).normalize() }
  // Lying on its side with the middle over its place
  side(id) { return this.sized[id] ??= (() => { const b = this.fit[id], c = b.getCenter(new V3()); return new THREE.Matrix4().makeTranslation(0, (b.max.x - b.min.x) / 2 + .04, 0).multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2)).multiply(new THREE.Matrix4().makeRotationZ(Math.PI / 2)).multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z)) })() }
  update(dt, me, m, ev = []) {
    if (!this.mesh) return; const T0 = performance.now(), cam = this.camera.position; this.t += dt; if (this.m !== m) { this.m = m; this.next = 0 } for (const e of ev) if (e.type === 'pickup' || e.type === 'crate' || e.type === 'contract' || e.type === 'contractStep' || e.type === 'over') this.next = 0; const fly = m.crates.some(c => c.air) || !m.plane.gone
    if (this.t >= (this.next || 0) || fly) { if (this.t >= (this.next || 0)) { this.next = this.t + .2; this.gather(m, cam) } this.fill(m, cam) }
    const p = m.plane, on = !p.gone; this.prop.visible = on; if (on) { const a = Math.atan2(p.dx, p.dz), M = this.M, q = this.q.setFromAxisAngle(UP, a), z = this.e, o = this.o ??= new V3(); PROPS.forEach((s, i) => { o.set(...s).applyQuaternion(q); z.setFromAxisAngle(this.fw ??= new V3(0, 0, 1), this.t * 23 + i); M.compose(this.p.set(p.x + o.x, p.y + o.y, p.z + o.z), this.q2 ??= new THREE.Quaternion(), this.one); this.q2.copy(q).multiply(z); M.compose(this.p, this.q2, this.one); this.prop.setMatrixAt(i, M) }); this.prop.instanceMatrix.needsUpdate = true }
    const k = m.contractOf(me.squad), g = k?.kind === 'scout' && k.goals[0]; if (g && !g.done) this.lay(this.ring, g.x, g.z, 9); else this.ring.visible = false; const b = m.bombs[0]; if (b) this.lay(this.fire, b.x, b.z, 10, b.y); else this.fire.visible = false; this.stats.ms = performance.now() - T0
  }
  gather(m, cam) { const l = this.near ??= []; l.length = 0; const L = m.lootGrid.near(cam.x, cam.z, GUNS); for (let i = 0; i < L.length; i++) { const o = L[i], d = (o.x - cam.x) ** 2 + (o.z - cam.z) ** 2; if (o.taken || d > (o.kind === 'gun' ? GUNS * GUNS : NEAR * NEAR)) continue; o._d = undefined; l.push([d, o]) } l.sort((a, b) => a[0] - b[0]); if (l.length > 210) l.length = 210 }
  fill(m, cam) {
    this.begin(); const d2 = o => (o.x - cam.x) ** 2 + (o.z - cam.z) ** 2, p = m.plane, squad = live.me?.squad ?? 0; if (!p.gone) this.put('plane', p.x, p.y, p.z, Math.atan2(p.dx, p.dz))
    for (const s of m.stations) if (d2(s) < 62500) this.put('station', s.x, s.y, s.z, s.ry); for (const c of m.crates) { const d = d2(c); if (c.tier === 4 ? d > 250000 : d > 16900) continue; this.put(c.tier === 4 ? 'drop' + (c.open ? 1 : 0) : `crate${c.tier}${c.open ? 1 : 0}${d > CRATE ? '~' : ''}`, c.x, c.y, c.z, c.ry || 0, c.tier === 4 || c.air ? null : this.slope(c.x, c.y, c.z)); if (c.air) this.put('canopy', c.x, c.y, c.z, c.ry + Math.sin(this.t * .7) * .15); if (c.mark === squad + 1 && !c.open) this.put('mark', c.x, c.y + .47, c.z, c.ry) }
    for (const k of m.contracts) { if (k.state === 'open' && d2(k) < 22500) this.put(k.kind, k.x, k.y, k.z, k.ry || 0); else if (k.state === 'active' && k.squad === squad && k.kind === 'scout') { const g = k.goals[0]; if (g) this.put('flagpole', g.x, g.y ?? this.world.height(g.x, g.z), g.z, .6) } }
    for (const b of m.bombs) this.put('flare', b.x, b.y, b.z, 1); let real = 0; const keep = this.real
    for (const e of this.near) { const o = e[1], far = e[0] > SMALL ? '~' : ''; if (o.taken) continue; const y = hash(o.id) * 6.283
      if (o.kind === 'gun') { const g = o.item, N = this.slope(o.x, o.y, o.z), r = g.rarity | 0; this.put('cloth' + r + '~', o.x, o.y, o.z, y, N); if (r > 1) this.put('stick' + r, o.x + Math.cos(y) * .1 + Math.sin(y) * .3, o.y + .012, o.z - Math.sin(y) * .1 + Math.cos(y) * .3, y, N); if (e[0] < REAL * REAL && real < 2 && this.loadGun && this.whole(o, y, N, real)) { real++; continue } this.put('gun:' + g.id + far, o.x, o.y, o.z, y, N, this.side(g.id)) }
      else this.put((o.kind === 'ammo' ? 'ammo:' + o.item : o.kind === 'item' ? o.item : o.kind) + far, o.x, o.y, o.z, y, this.slope(o.x, o.y, o.z)) }
    for (const [k, w] of keep) if (w.mesh && w.seen !== this.t) w.mesh.visible = false; this.end()
  }
  // Within a few steps the gun on the ground is the very model you will hold
  whole(o, ry, N) {
    const g = o.item, k = g.id + ':' + (g.rarity | 0); let w = this.real.get(k); if (!w) { w = { mesh: null, seen: 0 }; this.real.set(k, w); this.loadGun(g.id, g.rarity | 0).then(m => { m.matrixAutoUpdate = false; m.visible = false; m.castShadow = false; m.receiveShadow = true; this.scene.add(m); w.mesh = m; if (this.real.size > 14) { const old = this.real.keys().next().value; if (old !== k) { const q = this.real.get(old); if (q.mesh) this.scene.remove(q.mesh); this.real.delete(old) } } }).catch(() => { w.bad = true }) }
    if (!w.mesh || w.bad || w.seen === this.t) return false; w.seen = this.t; const q = new THREE.Quaternion().setFromAxisAngle(UP, ry); if (N) q.premultiply(new THREE.Quaternion().setFromUnitVectors(UP, N)); w.mesh.matrix.compose(new V3(o.x, o.y, o.z), q, new V3(1, 1, 1)).multiply(this.side(g.id)); w.mesh.matrixWorldNeedsUpdate = true; w.mesh.visible = true; return true
  }
  // Nothing of a match is left standing behind the menus
  clear() { if (!this.mesh) return; this.begin(); this.end(); this.prop.visible = this.ring.visible = this.fire.visible = false; for (const w of this.real.values()) if (w.mesh) w.mesh.visible = false; this.m = null }
}
