// What flies through the air: grenades, smoke cans and rockets of match.combat.projectiles. Three pooled meshes, nothing made while playing.
import * as THREE from 'three'
import { flash } from '../env/light.js'
const MAX = 12, KIND = { frag: 0, smoke: 1, rocket: 2 }, FORE = new THREE.Vector3(0, 0, -1)
export class Flying {
  constructor(scene, store, fx) {
    this.fx = fx; this.n = [0, 0, 0]; this.at = Array.from({ length: MAX * 2 }, () => ({ id: -1, on: false, turn: 0, age: 0, trail: 0, x: 0, y: 0, z: 0, ox: 0, oy: 0, oz: 0 })); this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.q2 = new THREE.Quaternion(); this.p = new THREE.Vector3(); this.a = new THREE.Vector3(); this.one = new THREE.Vector3(1, 1, 1); this.shift = new THREE.Matrix4().makeTranslation(0, 0, .39)
    this.mesh = [['bang', 'gear'], ['smokecan', 'gear'], ['maul.mag', 'maul']].map(([g, pic]) => { const q = new THREE.InstancedMesh(store.geo(g), store.mat(pic), MAX); q.count = 0; q.frustumCulled = false; q.castShadow = g === 'maul.mag'; q.instanceMatrix.setUsage(THREE.DynamicDrawUsage); q.visible = false; scene.add(q); return q })
  }
  // ahead: how much of the next step has already passed in this picture. muzzle, hand: where your own rockets and throws leave from.
  update(dt, match, me, ahead, muzzle, hand) {
    const L = match?.combat?.projectiles, n = this.n; n[0] = n[1] = n[2] = 0; for (const s of this.at) s.on = false
    if (L) for (let i = 0; i < L.length; i++) {
      const p = L[i], k = KIND[p.kind]; if (k === undefined || n[k] >= MAX) continue; let s = null, free = null; for (const q of this.at) { if (q.id === p.id) { s = q; break } if (!free && !q.on && q.id < 0) free = q }
      const x = p.x + p.vx * ahead, y = p.y + p.vy * ahead, z = p.z + p.vz * ahead
      if (!s) { if (!free) continue; s = free; s.id = p.id; s.turn = p.id * 1.7; s.age = k === 2 ? p.t : 0; s.trail = 0; const f = p.by === me.id ? (k === 2 ? muzzle : hand) : null, back = k === 2 ? p.t + ahead : 0; s.ox = f ? f.x - (x - p.vx * back) : 0; s.oy = f ? f.y - (y - p.vy * back) : -.12; s.oz = f ? f.z - (z - p.vz * back) : 0; s.x = x + s.ox; s.y = y + s.oy; s.z = z + s.oz }
      s.on = true; s.age += dt; const v = Math.hypot(p.vx, p.vy, p.vz), o = Math.exp(-s.age * (k === 2 ? 5 : 7)); this.p.set(x + s.ox * o, y + s.oy * o, z + s.oz * o)
      if (k === 2) {
        this.a.set(p.vx, p.vy, p.vz).divideScalar(v || 1); this.q.setFromUnitVectors(FORE, this.a); this.q.multiply(this.q2.setFromAxisAngle(FORE, s.age * 9)); this.m.compose(this.p, this.q, this.one).multiply(this.shift); this.smoke(s, this.p, this.a, dt)
      } else { s.turn += Math.min(16, v * 1.6) * dt; this.a.set(Math.cos(p.id * 2.1), .35, Math.sin(p.id * 2.1)).normalize(); this.q.setFromAxisAngle(this.a, s.turn); this.m.compose(this.p, this.q, this.one) }
      this.mesh[k].setMatrixAt(n[k]++, this.m)
    }
    for (const s of this.at) if (!s.on) s.id = -1
    for (let k = 0; k < 3; k++) { const q = this.mesh[k]; if (n[k] || q.count) q.instanceMatrix.needsUpdate = true; q.count = n[k]; q.visible = n[k] > 0 }
  }
  // A white line of smoke that hangs in the air and thins out, and the bright end of the motor.
  smoke(s, p, d, dt) {
    const X = this.fx, dx = p.x - s.x, dy = p.y - s.y, dz = p.z - s.z, l = Math.hypot(dx, dy, dz), step = .62; let t = step - s.trail
    for (; t < l; t += step) { const k = t / l; if (s.age < .1) continue; X.puff(s.x + dx * k - d.x * .4, s.y + dy * k - d.y * .4, s.z + dz * k - d.z * .4, X.wind[0] * .5 - d.x * 2, .25 - d.y * 2, X.wind[1] * .5 - d.z * 2, X.rnd(.7, 1.3), .1, X.rnd(.38, .62), 6 - (X.rnd() * 7 | 0) % 4, .74, .74, .73, .3, 0, -.05, 3, X.rnd(-1, 1)) }
    s.trail = l - (t - step); s.x = p.x; s.y = p.y; s.z = p.z
    const g = Math.min(1, .25 + s.age * 1.8); X.puff(p.x - d.x * .2, p.y - d.y * .2, p.z - d.z * .2, 0, 0, 0, .04, .5 * g, .3 * g, 7, 26, 15, 6, .9, 5); X.puff(p.x - d.x * .3, p.y - d.y * .3, p.z - d.z * .3, d.x * 60, d.y * 60, d.z * 60, .035, .16 * g, .1 * g, 7, 40, 30, 18, 1, 5); flash(p.x - d.x * .5, p.y, p.z - d.z * .5, 9, 5.6, 2.8, 8, .05)
  }
}
