// The real guns of src/gfx/gun in the hands of the nearest people, thinned out: a gun of 17,000 triangles is fine in your own hands, not in five others'.
// Points that fall into the same small box (and look the same way, and use the same bit of picture) become one. Further away guns.js takes over.
import * as THREE from 'three'
import { loadGunModel } from '../gun/index.js'
import { GUNS } from '../../combat/index.js'
import { holdOf } from './pose.js'
const NEAR = 5, CELL = .0085
function thin(g) {
  const A = g.attributes, p = A.position, n = A.normal, u = A.uv, ao = A.aAo, m = A.aMat, at = new Map(), to = new Int32Array(p.count), keep = [], q = v => Math.round(v / CELL)
  for (let i = 0; i < p.count; i++) { const k = `${q(p.getX(i))},${q(p.getY(i))},${q(p.getZ(i))},${Math.round(n.getX(i) * 1.2)}${Math.round(n.getY(i) * 1.2)}${Math.round(n.getZ(i) * 1.2)},${Math.round(u.getX(i) * 22)},${Math.round(u.getY(i) * 22)}`; let j = at.get(k); if (j === undefined) { at.set(k, j = keep.length); keep.push(i) } to[i] = j }
  const N = keep.length, P = new Float32Array(N * 3), R = new Int8Array(N * 4), U = new Float32Array(N * 2), M = new Uint8Array(N * 4), I = [], out = new THREE.BufferGeometry(), src = g.index.array
  keep.forEach((i, j) => { P.set([p.getX(i), p.getY(i), p.getZ(i)], j * 3); R.set([n.getX(i) * 127, n.getY(i) * 127, n.getZ(i) * 127, ao.getX(i) * 127], j * 4); U.set([u.getX(i), u.getY(i)], j * 2); for (let e = 0; e < 4; e++) M[j * 4 + e] = m.array[i * m.itemSize + e] })
  for (const s of g.groups) { const from = I.length; for (let k = s.start; k < s.start + s.count; k += 3) { const a = to[src[k]], b = to[src[k + 1]], c = to[src[k + 2]]; if (a !== b && b !== c && a !== c) I.push(a, b, c) } out.addGroup(from, I.length - from, s.materialIndex) }
  const nb = new THREE.InterleavedBuffer(R, 4); out.setAttribute('position', new THREE.BufferAttribute(P, 3)); out.setAttribute('normal', new THREE.InterleavedBufferAttribute(nb, 3, 0, true)); out.setAttribute('aAo', new THREE.InterleavedBufferAttribute(nb, 1, 3, true)); out.setAttribute('uv', new THREE.BufferAttribute(U, 2)); out.setAttribute('aMat', new THREE.BufferAttribute(M, 4)); out.setIndex(new THREE.BufferAttribute(N < 65536 ? new Uint16Array(I) : new Uint32Array(I), 1)); out.computeBoundingSphere()
  out.bytes = N * 28 + I.length * 2; return out
}
// A material of our own with the same shader: shared with an instanced mesh, three.js would work out its key again for every picture.
// clone() leaves the shader hooks behind and would copy the textures in userData, so both are done by hand.
function twin(m) { const u = m.userData; m.userData = {}; const c = m.clone(); m.userData = c.userData = u; c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; return c }
export class Arms {
  constructor(scene) { this.scene = scene; this.kinds = {}; this.slots = []; this.bytes = 0; this.tris = 0; this.m = new THREE.Matrix4() }
  // Needs GunView.load() to have been called; without it (a page with people only) everybody carries the simple shapes.
  async load() {
    const done = new Map(), mats = new Set(), mine = new Map()
    for (const id in GUNS) { const o = await loadGunModel(id, 1); let g = done.get(o.geometry); if (!g) { g = thin(o.geometry); done.set(o.geometry, g); this.bytes += g.bytes } const M = o.material.map(m => { if (!mine.has(m)) mine.set(m, twin(m)); return mine.get(m) }); for (const m of M) mats.add(m)
      const h = holdOf(GUNS[id].kind), r = o.userData.right, l = o.userData.left, z = v => v.z ?? v[2], y = v => v.y ?? v[1], up = h.grip[1] - y(r) - .004, on = h.grip[2] + z(r)
      this.kinds[id] = { g, mats: M, local: new THREE.Matrix4().makeRotationY(Math.PI).setPosition(0, up, on), hold: { ...h, fore: h.one ? h.fore : [0, y(l) + up + .03, on - z(l)], muzzle: on - z(o.userData.muzzle), up } } }
    const all = [...mats]; for (let i = 0; i < NEAR; i++) { const m = new THREE.Mesh(Object.values(this.kinds)[0].g, all); m.name = 'people-arms'; m.matrixAutoUpdate = false; m.matrixWorldAutoUpdate = false; m.frustumCulled = false; m.castShadow = false; m.receiveShadow = true; m.visible = false; this.scene.add(m); this.slots.push(m) }
    return this
  }
  // list: people who hold something and are near enough, mats: where the guns are. Marks those who got a real one (p.live).
  show(list, mats) {
    this.tris = 0; if (!this.slots.length) return; if (list.length > NEAR) list.sort((a, b) => b.px - a.px)
    for (let i = 0; i < NEAR; i++) { const m = this.slots[i], p = list[i], k = p && this.kinds[p.gunId]; m.visible = !!k; if (!k) continue; if (m.geometry !== k.g) { m.geometry = k.g; m.material = k.mats } m.matrix.fromArray(mats, p.row * 16).multiply(k.local); m.matrixWorld.copy(m.matrix); p.live = true; this.tris += k.g.index.count / 3 }
  }
}
