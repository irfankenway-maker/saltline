// Your flag and colour where they can be seen: a signal flag beside the squad behind the pages, and on every one of the four a patch with the flag and a band in the colour.
// Six small meshes, made once, only on the stage behind the pages. The matches never pay for them.
import * as THREE from 'three'
import { flag as art, TONE } from './look.js'
const V = THREE.Vector3, N = 14, M = 9, SIDE = .84, RAD = .083
const a = new V(), b = new V(), d = new V(), n = new V(), t = new V(), o = new V(), m4 = new THREE.Matrix4(), up = new V(0, 1, 0)

export class Marks {
  constructor(scene) {
    this.pics = new Map(); this.flag = this.tone = ''; this.gust = 0; const G = this.group = new THREE.Group(); G.visible = false; scene.add(G)
    const cloth = this.cloth = new THREE.Mesh(new THREE.PlaneGeometry(SIDE, SIDE, N, M).translate(SIDE / 2, 0, 0), new THREE.MeshStandardMaterial({ roughness: .92, side: THREE.DoubleSide })); this.rest = cloth.geometry.attributes.position.array.slice()
    const metal = new THREE.MeshStandardMaterial({ color: '#8d9493', roughness: .5, metalness: .7 }), pole = this.pole = new THREE.Mesh(new THREE.CylinderGeometry(.014, .018, 2.44, 10).translate(0, 1.22, 0), metal), knob = new THREE.Mesh(new THREE.SphereGeometry(.03, 12, 8).translate(0, 2.46, 0), metal); this.stand = new THREE.Group(); this.stand.add(pole, knob, cloth); cloth.position.set(.012, 1.97, 0); G.add(this.stand)
    this.patch = new THREE.InstancedMesh(new THREE.CylinderGeometry(RAD, RAD, .096, 8, 1, true, -.6, 1.2), new THREE.MeshStandardMaterial({ roughness: .95, side: THREE.DoubleSide }), 4)
    this.band = new THREE.InstancedMesh(new THREE.CylinderGeometry(RAD - .004, RAD - .007, .042, 18, 1, true), new THREE.MeshStandardMaterial({ roughness: .8, side: THREE.DoubleSide }), 4)
    for (const q of [this.patch, this.band]) { q.frustumCulled = false; q.receiveShadow = true; G.add(q) } cloth.frustumCulled = false; cloth.receiveShadow = true
  }
  picture(id) {
    let q = this.pics.get(id); if (q) return q; const c = document.createElement('canvas'); c.width = c.height = 192; q = new THREE.CanvasTexture(c); q.colorSpace = THREE.SRGBColorSpace; q.anisotropy = 4; this.pics.set(id, q)
    const i = new Image(); i.onload = () => { c.getContext('2d').drawImage(i, 0, 0, 192, 192); q.needsUpdate = true }; i.src = 'data:image/svg+xml,' + encodeURIComponent(art(id).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="192" height="192" ')); return q
  }
  wear(flag, tone) {
    if (flag !== this.flag) { const first = !this.flag; this.flag = flag; const p = this.picture(flag); for (const q of [this.cloth, this.patch]) { const had = !!q.material.map; q.material.map = p; if (!had) q.material.needsUpdate = true } if (!first) this.gust = 1 }
    if (tone !== this.tone) { this.tone = tone; this.band.material.color.set(TONE[tone] || TONE.brass) }
  }
  // x, y, z: where the pole stands. yaw: where the wind blows the cloth
  update(time, dt, people, x, y, z, yaw) {
    this.group.visible = true; this.stand.position.set(x, y, z); this.stand.rotation.y = yaw; this.gust = Math.max(0, this.gust - dt * 1.6)
    const p = this.cloth.geometry.attributes.position, r = this.rest, g = 1 + this.gust * 1.5; for (let i = 0; i < p.count; i++) { const u = r[i * 3], v = r[i * 3 + 1], k = u / SIDE, w = time * 4.4 - k * 5.4 + v * 1.3 + this.gust * 5; p.array[i * 3] = u * (.955 - .02 * g * k); p.array[i * 3 + 1] = v - k * k * .07 + Math.sin(w * .7) * .012 * k; p.array[i * 3 + 2] = (Math.sin(w) * .062 + Math.sin(w * 1.9 + v * 4) * .016) * k * g } p.needsUpdate = true; this.cloth.geometry.computeVertexNormals()
    let i = 0; for (const s of people?.list || []) {
      if (i > 3 || !s.pose) break; const P = s.pose.P, c = Math.cos(s.yaw), e = Math.sin(s.yaw), at = (q, k) => q.set(s.x + P[k] * c + P[k + 2] * e, s.y + P[k + 1], s.z + P[k + 2] * c - P[k] * e)
      at(a, 21); at(b, 24); d.subVectors(b, a); const L = d.length() || 1; d.divideScalar(L); n.set(c * .75 + e * .8, 0, c * .8 - e * .75); n.addScaledVector(d, -n.dot(d)).normalize(); t.crossVectors(up.copy(d).negate(), n) // out of the left arm and a little to the front
      m4.makeBasis(t, up, n); o.copy(a).addScaledVector(d, L * .42); m4.setPosition(o); this.patch.setMatrixAt(i, m4); o.copy(a).addScaledVector(d, L * .78); m4.setPosition(o); this.band.setMatrixAt(i, m4); i++
    }
    this.patch.count = this.band.count = i; this.patch.instanceMatrix.needsUpdate = this.band.instanceMatrix.needsUpdate = true
  }
  hide() { this.group.visible = false }
}
