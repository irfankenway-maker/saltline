// The cars you see: bodies on their springs, turning and steering wheels, dust behind them, fire and smoke when they are hurt, black wrecks. Everything comes from match.combat.vehicles.
import * as THREE from 'three'
import { CARS } from '../../combat/index.js'
import { light, held } from './models.js'
import { truck, rover, wheel, steering } from './carmesh.js'
import { V3, clamp } from './pool.js'
const N = 20, PAINT = [[.16, .17, .11], [.34, .29, .2], [.1, .12, .14], [.27, .28, .27], [.2, .12, .08], [.12, .16, .13]], STEER = { truck: { at: [.44, 1.5, .64], tilt: .5 }, rover: { at: [.4, 1.23, .4], tilt: .46 } }
function paintwork() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 }); m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec3 aCar; attribute vec4 aTint; attribute float aSh; varying vec3 vCar, vAt; varying vec4 vTint; varying float vSh;`).replace('#include <begin_vertex>', `#include <begin_vertex>\nvCar = aCar; vAt = position; vTint = aTint; vSh = aSh;`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vCar, vAt; varying vec4 vTint; varying float vSh; float gR, gM;
      float h3(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); } float n3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', `vec3 c = vCar.z > .5 ? vTint.rgb : vColor.rgb; float a = n3(vAt * 3.1), b = n3(vAt * 13.), e = n3(vAt * 47.), low = 1. - smoothstep(.35, 1.5, vAt.y + (a - .5) * .9), dust = clamp(low * .75 + (a * b - .2) * .55, 0., 1.) * (.45 + .55 * e) * step(-.5, vCar.z); gR = vCar.x; gM = vCar.y; c *= .86 + .28 * b;
      if (vCar.z > .5) { float chip = smoothstep(.74, .8, b * .55 + e * .45); c = mix(c, vec3(.13, .115, .1), chip * .8); gR = mix(gR + (b - .5) * .22, .7, chip); } c = mix(c, vec3(.3, .245, .17), dust * .8); gR = mix(gR, .95, dust); gM *= 1. - dust;
      float burn = vTint.a; c = mix(c, vec3(.022, .02, .019) + vec3(.09, .045, .02) * smoothstep(.45, .8, a * .5 + b * .5), burn); gR = mix(gR, .92, burn); gM *= 1. - burn * .8; diffuseColor.rgb = c;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(gR, .08, 1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gM;').replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= vSh; reflectedLight.indirectSpecular *= vSh * vSh;')
    light.patch?.(s) }; m.customProgramCacheKey = () => 'car' + (light.patch ? 'e' : ''); return m
}
// How much sky reaches each corner of a body: little in the cab and in the wheel arches, least at the floor.
function shade(k, g) {
  const p = g.attributes.position, a = new Float32Array(p.count), lo = k.startsWith('truck'), T = lo ? { x: .925, z0: -.64, z1: 1.04, y0: .74, y1: 2.3, open: .34 } : { x: .8, z0: -1.35, z1: .8, y0: .45, y1: 1.14, open: .5 }, st = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v) }
  for (let i = 0; i < p.count; i++) { const x = Math.abs(p.getX(i)), y = p.getY(i), z = p.getZ(i); if (k === 'steer') { a[i] = .55; continue } if (k.startsWith('wheel')) { a[i] = .8; continue }
    const deep = (1 - st(T.x - .02, T.x + .02, x)) * st(T.z0, T.z0 + .06, z) * (1 - st(T.z1 - .05, T.z1, z)) * (1 - st(T.y1 - .04, T.y1, y)), h = clamp((y - T.y0) / (Math.min(1.5, T.y1) - T.y0), 0, 1), under = 1 - st(.35, .75, y); a[i] = Math.min(1 - deep * (1 - T.open * (.3 + .7 * h)), 1 - under * .55) }
  g.setAttribute('aSh', new THREE.BufferAttribute(a, 1))
}
export class CarView {
  constructor(scene, world, fx) { this.scene = scene; this.world = world; this.fx = fx; this.S = {}; this.m = new THREE.Matrix4(); this.b = new THREE.Matrix4(); this.e = new THREE.Euler(0, 0, 0, 'YXZ'); this.q = new THREE.Quaternion(); this.p = new V3(); this.one = new V3(1, 1, 1); this.sc = new V3(); this.puffs = []; this.fr = new THREE.Frustum(); this.pv = new THREE.Matrix4(); this.sp = new THREE.Sphere(new V3(), 3.6); this.hold = [{ p: new V3(), f: new V3(), n: new V3() }, { p: new V3(), f: new V3(), n: new V3() }]; this.near = 0 }
  load() {
    const mat = this.mat = paintwork(), mk = (k, g, n, shadow) => { shade(k, g); g.setAttribute('aTint', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage)); const q = new THREE.InstancedMesh(g, mat, n); q.instanceMatrix.setUsage(THREE.DynamicDrawUsage); q.count = 0; q.visible = false; q.frustumCulled = false; q.castShadow = shadow; q.receiveShadow = true; q.name = 'car-' + k; this.scene.add(q); this.S[k] = q }
    mk('truck', truck(), 6, true); mk('truckLo', truck(true), N, true); mk('rover', rover(), 6, true); mk('roverLo', rover(true), N, true); mk('wheel', wheel(1, .62), 24, true); mk('wheelLo', wheel(1, .62, false), N * 4, true); mk('steer', steering(), 1, false)
  }
  put(k, m, tint, burn) { const q = this.S[k], i = q.count; if (i >= q.instanceMatrix.count) return; q.count = i + 1; q.setMatrixAt(i, m); q.geometry.attributes.aTint.setXYZW(i, tint[0], tint[1], tint[2], burn) }
  // How fast a car goes, in the world: used to fill in the time between two steps.
  static speed(v, out) { const s = Math.sin(v.yaw), c = Math.cos(v.yaw); out.x = s * v.u - c * v.w; out.z = c * v.u + s * v.w; out.y = 0; return out }
  update(dt, me, match, cam, on) {
    const cars = match?.combat?.vehicles, S = this.S; for (const k in S) S[k].count = 0; this.mine = null; if (!cars) return
    this.fr.setFromProjectionMatrix(this.pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const E = cam.position, X = this.fx
    for (const v of cars) {
      const K = CARS[v.kind], d = Math.hypot(v.x - E.x, v.y - E.y, v.z - E.z), mine = me.vehicle === v.id; if (d > 420) continue; const go = CarView.speed(v, this.p), x = v.x + go.x * on, z = v.z + go.z * on, y = v.y, P = this.puffs[v.id] ||= { t: 0, s: 0 }
      this.trail(dt, v, K, d, x, y, z, P); this.sp.center.set(x, y + 1, z); if (!mine && d > 40 && !this.fr.intersectsSphere(this.sp)) continue
      const hi = d < 38, tint = PAINT[v.id * 7 % PAINT.length], burn = v.dead ? 1 : 0, sag = v.dead ? .16 : 0; this.e.set(-v.pitch, v.yaw, v.roll); this.q.setFromEuler(this.e); this.p.set(x, y - sag, z); this.b.compose(this.p, this.q, this.one); this.put(hi ? v.kind : v.kind + 'Lo', this.b, tint, burn)
      const s = Math.sin(v.yaw), c = Math.cos(v.yaw); for (let i = 0; i < 4; i++) { const r = i & 1 ? K.track : -K.track, f = i < 2 ? K.base : -K.base, ny = y + f * Math.sin(v.pitch) - r * Math.sin(v.roll), gy = v.air ? ny - .16 : clamp(v.rest[i], ny - .18, ny + .14); this.e.set(v.spin, 0, 0); this.q.setFromEuler(this.e); this.m.makeRotationFromQuaternion(this.q); this.e.set(-v.pitch * .5, v.yaw - (i < 2 ? v.turn : 0), v.roll * .6); const w = K.wheel; this.q.setFromEuler(this.e); this.p.set(x - c * r + s * f, gy + w - sag * .9, z + s * r + c * f); this.pv.compose(this.p, this.q, this.sc.set(w, w, w)).multiply(this.m); this.put(hi ? 'wheel' : 'wheelLo', this.pv, [.03, .03, .03], burn) }
      this.pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
      if (mine && !v.dead) { const T = STEER[v.kind], a = -clamp(v.turn * 3.4, -1.9, 1.9); this.m.makeRotationX(Math.PI + T.tilt).setPosition(...T.at); this.pv.makeRotationZ(a); this.m.multiply(this.pv).premultiply(this.b); this.put('steer', this.m, tint, 0); this.mine = v; if (me.seat === 0) this.grips(a, cam) }
    }
    for (const k in S) { const q = S[k]; q.visible = q.count > 0; if (q.count) { q.instanceMatrix.needsUpdate = true; q.geometry.attributes.aTint.needsUpdate = true } }
  }
  // Where the two hands hold the wheel, in the camera's space.
  grips(a, cam) { const r = .185, lim = clamp(a, -1.15, 1.15); for (let i = 0; i < 2; i++) { const g = this.hold[i], s = i ? 1 : -1, t = (s > 0 ? Math.PI : 0) + lim - a + s * .25, c = Math.cos(t), n = Math.sin(t); g.p.set(c * (r + .012), n * (r + .012), .02).applyMatrix4(this.m).applyMatrix4(cam.matrixWorldInverse); g.n.set(-c, -n, -.55).transformDirection(this.m).transformDirection(cam.matrixWorldInverse); g.f.set(-n * s * .75, c * s * .75, -.7).transformDirection(this.m).transformDirection(cam.matrixWorldInverse) } }
  trail(dt, v, K, d, x, y, z, P) {
    if (d > 130 || dt <= 0) return; const X = this.fx, sp = Math.abs(v.u), s = Math.sin(v.yaw), c = Math.cos(v.yaw)
    if (sp > 4 && !v.air) { P.t += dt * (3 + sp * .55) * (d < 60 ? 1 : .5); if (P.t > 1) { P.t -= 1; P.n = (P.n || 0) + 1; const r = (P.n & 1 ? 1 : -1) * K.track, h = this.world.ray(x, y + .6, z, 0, -1, 0, 2), m = h ? h.mat : 'dirt', soft = m === 'sand' || m === 'dirt' || m === 'grass', D = m === 'sand' ? [.6, .52, .38] : m === 'grass' ? [.34, .31, .2] : m === 'dirt' ? [.4, .32, .23] : [.45, .43, .4], k = clamp(sp / 18, .3, 1.2); X.puff(x - c * r - s * K.base, y + .15, z + s * r - c * K.base, s * v.u * .22, .7, c * v.u * .22, soft ? 1.5 : .8, .3, (soft ? 2.3 : 1.1) * k, P.n & 3, D[0], D[1], D[2], soft ? .34 : .13, 0, -.1, 1.6, X.rnd(-.6, .6)) } }
    if (v.fire > 0 || v.dead || v.hp < v.max * .45) { P.s += dt * (v.fire > 0 ? 15 : v.dead ? 5.5 : 4); if (P.s > 1) { P.s -= 1; P.q = (P.q || 0) + 1; const f = K.base * .85, fx = x + s * f, fz = z + c * f, j = X.rnd(-.35, .35), g = v.fire > 0 || v.dead ? .07 : .3; if (v.fire > 0 || v.dead && P.q % 3 === 0 && (P.old = (P.old || 0) + 1) < 60) X.puff(fx + j, y + 1.38, fz + j, 0, 1.6, 0, .7, .55, 1.25, 4 + (P.q & 1), 7, 6, 5, .9, 1, -1, .8, X.rnd(-1, 1)); if (v.fire > 0 ? P.q & 1 : true) X.puff(fx + j, y + 1.4, fz - j, .5, 2.1, .25, 2.6, .5, 2.4, P.q & 3, g, g, g, .5, 0, -.3, .5, X.rnd(-.4, .4)) } }
  }
}
