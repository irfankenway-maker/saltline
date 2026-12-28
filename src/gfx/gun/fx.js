// Everything a shot leaves behind: flash, tracer, dust, chips, sparks, blood, marks, shells, smoke, fire. One picture sheet, one draw for all that flies, one for marks, one for shells.
// A speck is written once, when it is born; the graphics chip works out where it is from the time, so nothing is touched per picture and nothing is allocated per shot.
import * as THREE from 'three'
import { U, LIGHT, flash } from '../env/light.js'
import { light, held } from './models.js'
import { V3, clamp } from './pool.js'
const N = 1400, F = 20, ND = 512, FD = 16, NS = 36
// Without the island's light (test page): a plain sun and sky with the same function names.
const PLAIN = `uniform vec3 uSunDir, uFlC[2]; uniform vec4 uFlP[2]; const vec3 uSunCol = vec3(3.6, 3.3, 2.8);
float sunAt(vec3 p, vec3 n) { return 1.; } vec3 skyAt(vec3 p, vec3 n, out float open) { open = 1.; return vec3(.42, .47, .55); } vec3 haze(vec3 c, vec3 p) { return c; }
vec3 shine(vec3 p, vec3 n, vec3 gn, vec3 alb, float rough, float metal, float ao) { vec3 c = alb * (vec3(.42, .47, .55) * ao + uSunCol * max(0., dot(n, uSunDir)) * .3183); for (int i = 0; i < 2; i++) { vec3 d = uFlP[i].xyz - p; float q = dot(d, d); c += uFlC[i] * alb / (1. + q) * step(q, uFlP[i].w * uFlP[i].w); } return c; }`
const lights = () => (light.patch ? LIGHT : PLAIN), uni = o => Object.assign(o, U)
const VERT = `attribute vec4 a0, a1, a2, a3, a4; uniform float uT, uF; uniform vec3 uClear; varying vec2 vU; varying vec4 vC; varying vec3 vA, vB, vL, vS; varying float vM, vH;
void main() {
  float age = uT - a0.w, t = age / max(a1.w, .001); vU = vec2(0.); vC = vec4(0.); vA = vec3(1.); vB = vL = vS = vec3(0.); vM = vH = 0.; gl_Position = vec4(3., 3., 3., 1.); if (t < 0. || t >= 1.) return;
  float hand = step(9.5, a3.w), mode = a3.w - 10. * hand, k = a3.z, e = exp(-k * age), s = k > .01 ? (1. - e) / k : age; vec3 p = a0.xyz + a1.xyz * s, vel = a1.xyz * e; p.y -= a3.y * (k > .01 ? (age - s) / k : .5 * age * age); vel.y -= a3.y * s;
  bool cloud = a1.w > 8.; float grow = cloud ? 1. - exp(-age * 2.2) : 1. - (1. - t) * (1. - t), size = mix(a2.x, a2.y, grow), rot = a2.z + a2.w * s; vec2 c = position.xy; float cr = cos(rot), sr = sin(rot); vec2 r = vec2(c.x * cr - c.y * sr, c.x * sr + c.y * cr); float cell = a3.x; vU = (vec2(mod(cell, 4.), floor(cell / 4.)) + vec2(c.x + .5, .5 - c.y) * .985 + .0075) * .25;
  vec3 X = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), Y = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]), Z = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]); float a = a4.a; vM = mode;
  if (hand > .5) { // in front of your own gun: same view and depth as the hands
    vec3 q = p; if (mode > 1.5 && mode < 2.5) q += normalize(a1.xyz) * (c.x + .5) * a2.y + vec3(0., c.y * a2.x, 0.); else q += vec3(r * size, 0.); float w = -q.z, z = (6.012 * w - .144) / 5.988; gl_Position = vec4(projectionMatrix[0][0] * uF * q.x, projectionMatrix[1][1] * uF * q.y, .5 * (z + w) - w, w); p = cameraPosition + Z * -.6; if (mode > 1.5) mode = 5.; vL = vec3(q.xy / w, uClear.z); }
  else {
    vec3 to = cameraPosition - p; float d = length(to);
    if (mode < 1.5 || mode > 4.5) { if (size > .4 && mode < 1.5) { float n = cloud ? smoothstep(1.1, 2.4, d) : smoothstep(.35, 1.3, d); if (n <= 0.) { return; } a *= n; } vec3 q = p + (X * r.x + Y * r.y) * size + to / d * min(size * .3, d * .3); gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.); }
    else if (mode < 2.5 || mode > 3.5) { float v = max(length(vel), .01), len = min(a2.y, v * age + .02); vec3 D = vel / v, S = normalize(cross(D, to) + vec3(1e-5)); float w = max(a2.x, d * a2.z); a *= mix(1., a2.x / w, .45); gl_Position = projectionMatrix * viewMatrix * vec4(p + D * ((c.x - .5) * len) + S * (c.y * w), 1.); }
    else { gl_Position = projectionMatrix * viewMatrix * vec4(p + vec3(r.x, .04, r.y) * size, 1.); X = vec3(1., 0., 0.); Y = vec3(0., 0., 1.); Z = vec3(0., 1., 0.); } }
  if (mode > 1.5 && mode < 2.5 || mode > 3.5) { vC = vec4(a4.rgb, a * (1. - t * t * step(3.5, mode))); vM = 2.; vB = haze(vec3(0.), p); vA = haze(vec3(1.), p) - vB; vB *= 0.; return; }
  float fade = cloud ? smoothstep(0., .03, t) * (1. - smoothstep(.8, 1., t)) : mix((1. - t) * (1. - t * .4), 1. - t * t, smoothstep(1.5, 3.2, a2.y)), open, in0 = smoothstep(0., mode < .5 || mode > 2.5 ? .06 : .02, t); vH = 1. - t; vC = vec4(a4.rgb, a * in0 * (mode < .5 || mode > 2.5 ? fade : 1. - smoothstep(.55, 1., t)));
  if (vC.a < .002) { gl_Position = vec4(3., 3., 3., 1.); return; } vS = skyAt(p, vec3(0., 1., 0.), open) * 1.05; vL = uSunCol * sunAt(p, vec3(0., 1., 0.)) * .3183; for (int i = 0; i < 2; i++) { vec3 D = uFlP[i].xyz - p; float q = dot(D, D); vS += uFlC[i] * .3 / (1. + q) * step(q, uFlP[i].w * uFlP[i].w); }
  vB = haze(vec3(0.), p); vA = haze(vec3(1.), p) - vB; vec3 l = vec3(dot(uSunDir, X), dot(uSunDir, Y), dot(uSunDir, Z)); float back = pow(max(0., -l.z), 3.); vL *= 1. + back * .8; vN = vec3(l.x * cr + l.y * sr, -l.x * sr + l.y * cr, l.z);
}`.replace('varying float vM, vH;', 'varying vec3 vN; varying float vM, vH;').replace('vM = vH = 0.;', 'vM = vH = 0.; vN = vec3(0., 1., 0.);')
const FRAG = `uniform sampler2D uMap; uniform vec3 uClear; varying vec2 vU; varying vec4 vC; varying vec3 vA, vB, vL, vS, vN; varying float vM, vH;
void main() {
  vec4 x = texture2D(uMap, vU); float a = x.a * vC.a; if (a < .004) discard;
  if (vM > 1.5 && vM < 2.5) { a *= 1. - vL.z * (1. - smoothstep(uClear.x, uClear.y, length(vL.xy))); gl_FragColor = vec4(vC.rgb * (.35 + x.b * 1.3) * a * vA, 0.); }
  else { vec3 n = vec3(x.rg * 2. - 1., 0.); n.z = sqrt(max(0., 1. - dot(n, n))); float w = max(0., dot(n, vN) * .6 + .4);
    if (vM > .5 && vM < 1.5) { float h = clamp(x.b * (.4 + vH * 1.1) + (vH - .62) * .9, 0., 1.); vec3 e = vec3(1., .36, .06) * h * h * 1.5 + vec3(1., .8, .42) * pow(h, 6.) * 3.2; vec3 s = vec3(.055, .05, .046) * (vL * w * 1.4 + vS); gl_FragColor = vec4((s * vA + vB * .6 + e * vC.rgb) * a, a * mix(1., .3, h * h)); }
    else { vec3 c = vC.rgb * x.b * (vL * w * .95 + vS * .9); gl_FragColor = vec4((c * vA + vB) * a, a); } }
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`
const DV = `attribute vec4 b0, b1, b2, b3; uniform float uT; varying vec2 vU; varying vec4 vC; varying vec3 vP, vN, vX, vY; varying float vK;
void main() { gl_Position = vec4(3., 3., 3., 1.); vK = b2.x; vC = b3; if (b0.w <= 0.) return; float g = b2.z > 0. ? .15 + .85 * (1. - exp(-(uT - b2.y) / b2.z)) : 1.; vec3 n = b1.xyz, u = abs(n.y) > .9 ? vec3(1., 0., 0.) : vec3(0., 1., 0.), x = normalize(cross(u, n)), y = cross(n, x); float c = cos(b1.w), s = sin(b1.w); vX = x * c + y * s; vY = y * c - x * s; vN = n; vec2 p = position.xy * vec2(1., b2.w); vP = b0.xyz + (vX * p.x + vY * p.y) * b0.w * g + n * .006; float k = mod(b2.x, 16.); vU = (vec2(mod(k, 4.), floor(k / 4.)) + vec2(position.x + .5, .5 - position.y) * .98 + .01) * .25; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); gl_Position.z -= .0004 * gl_Position.w; }`
const DF = `uniform sampler2D uMap, uCol, uNor; varying vec2 vU; varying vec4 vC; varying vec3 vP, vN, vX, vY; varying float vK;
void main() { vec4 c; vec3 n = vN; float rough = .9; if (vK > 15.5) { vec4 x = texture2D(uMap, vU); c = vec4(vec3(1.), x.a); } else { c = texture2D(uCol, vU); vec4 t = texture2D(uNor, vU); vec2 b = vec2(t.r, t.a) * 2. - 1.; n = normalize(vN + (vX * b.x + vY * b.y) * 1.1); if (vK > 7.5) rough = .35; }
  float a = c.a * vC.a; if (a < .01) discard; vec3 col = haze(shine(vP, n, vN, c.rgb * vC.rgb, rough, 0., 1.), vP); gl_FragColor = vec4(col * a, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`
// What each surface throws up: dust colour, how much, chips, sparks, which mark, how big.
const S = { concrete: { d: [.62, .59, .54], n: 1, chips: 5, mark: 0, big: .19 }, stone: { d: [.55, .52, .47], n: 1, chips: 5, mark: 0, big: .19 }, plaster: { d: [.8, .77, .7], n: 1.2, chips: 4, mark: 1, big: .24 }, brick: { d: [.56, .33, .25], n: 1, chips: 6, mark: 4, big: .21 }, wood: { d: [.5, .39, .27], n: .45, chips: 6, splint: 1, mark: 2, big: .15 }, metal: { d: [.4, .4, .4], n: .22, chips: 0, sparks: 7, mark: 5, big: .12 }, glass: { d: [.8, .86, .9], n: .3, chips: 7, mark: 6, big: .3 }, dirt: { d: [.36, .28, .2], n: 1.5, chips: 6, up: 1, mark: -1 }, grass: { d: [.3, .27, .17], n: 1.2, chips: 7, up: 1, mark: -1 }, sand: { d: [.72, .62, .45], n: 1.7, chips: 4, up: 1, mark: -1 }, leaves: { d: [.24, .3, .13], n: .3, chips: 5, up: 1, mark: -1 } }
const RUNG = { shotgun: 1.25, sniper: 1.9, marksman: 1.35, lmg: 1.15, smg: .85, pistol: .8, launcher: 0 }
export class FX {
  constructor(renderer, scene, store, world) { this.r = renderer; this.scene = scene; this.store = store; this.world = world; this.t = 0; this.i = this.d = this.s = 0; this.seed = 7; this.lo = 1e9; this.hi = -1; this.dlo = 1e9; this.dhi = -1; this.seen = new Map(); this.eye = new V3(); this.wind = [.5, .25] }
  rnd(a = 0, b = 1) { this.seed = Math.imul(this.seed ^ this.seed >>> 15, 0x2c1b3c6d) + 0x9e3779b9 | 0; let t = Math.imul(this.seed ^ this.seed >>> 12, 0x297a2d39); return a + (b - a) * ((t ^ t >>> 15) >>> 0) / 4294967296 }
  async load() {
    const t = this.map = await new THREE.TextureLoader().loadAsync((import.meta.env?.BASE_URL || '/') + 'tex/gun-fx.png'); t.colorSpace = THREE.NoColorSpace; t.flipY = false; t.premultiplyAlpha = false; t.anisotropy = 2; t.needsUpdate = true; this.r.initTexture(t)
    const [col, nor] = await this.store.pair('marks'), quad = (n, arr, size, names) => { const g = new THREE.InstancedBufferGeometry(); g.setIndex([0, 1, 2, 2, 1, 3]); g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, -.5, 0, .5, -.5, 0, -.5, .5, 0, .5, .5, 0], 3)); const b = new THREE.InstancedInterleavedBuffer(arr, size, 1); b.setUsage(THREE.DynamicDrawUsage); names.forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(b, 4, i * 4))); g.instanceCount = n; g.boundingSphere = new THREE.Sphere(new V3(), 1e9); return [g, b] }
    this.A = new Float32Array(N * F); for (let i = 0; i < N; i++) this.A[i * F + 3] = -99; const [g, b] = quad(N, this.A, F, ['a0', 'a1', 'a2', 'a3', 'a4']); this.buf = b; this.uT = { value: 0 }
    const blend = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide }
    this.air = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...blend, uniforms: uni({ uMap: { value: t }, uT: this.uT, uF: held.uF, uClear: held.uClear }), vertexShader: lights() + VERT, fragmentShader: FRAG })); this.air.frustumCulled = false; this.air.renderOrder = 12; this.air.name = 'gun-air'
    this.B = new Float32Array(ND * FD); const [dg, db] = quad(ND, this.B, FD, ['b0', 'b1', 'b2', 'b3']); this.dbuf = db; this.marks = new THREE.Mesh(dg, new THREE.ShaderMaterial({ ...blend, side: THREE.FrontSide, uniforms: uni({ uMap: { value: t }, uCol: { value: col }, uNor: { value: nor }, uT: this.uT }), vertexShader: DV, fragmentShader: lights() + DF })); this.marks.frustumCulled = false; this.marks.renderOrder = 3; this.marks.name = 'gun-marks'
    // Shells: three lengths out of one brass shape.
    const L = new THREE.LatheGeometry([[0, 0], [.0047, 0], [.0048, .0012], [.0040, .002], [.0048, .003], [.0048, .033], [.0034, .037], [.0033, .045], [.0028, .045], [.0028, .037]].map(p => new THREE.Vector2(...p)), 10); L.translate(0, -.022, 0); L.computeVertexNormals(); const M = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: .95, roughness: .32 }); this.shells = new THREE.InstancedMesh(L, M, NS); this.shells.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(NS * 3).fill(1), 3); this.shells.frustumCulled = false; this.shells.receiveShadow = true; this.shells.name = 'gun-shells'
    this.sh = Array.from({ length: NS }, () => ({ on: false, p: new V3(), v: new V3(), q: new THREE.Quaternion(), w: new V3(), y: 0, s: 1, l: 1, k: 1, t: 0 })); this.m = new THREE.Matrix4(); this.qq = new THREE.Quaternion(); this.sc = new V3(); const zero = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < NS; i++) this.shells.setMatrixAt(i, zero)
    this.scene.add(this.air, this.marks, this.shells); this.range = [{ start: 0, count: 0 }, { start: 0, count: 0 }]
  }
  // mode: 0 lit dust or smoke, 1 fire that cools into smoke, 2 glowing streak along its way, 3 lit and flat on the ground, 5 plain glow; + 10 in front of your own gun, in the hands' space.
  puff(x, y, z, vx, vy, vz, life, s0, s1, cell, r, g, b, a, mode = 0, grav = 0, drag = 0, spin = 0, late = 0, rot = this.rnd(0, 6.283)) {
    const i = this.i, A = this.A, o = i * F; this.i = (i + 1) % N; if (i < this.lo) this.lo = i; if (i > this.hi) this.hi = i
    A[o] = x; A[o + 1] = y; A[o + 2] = z; A[o + 3] = this.t + late; A[o + 4] = vx; A[o + 5] = vy; A[o + 6] = vz; A[o + 7] = life; A[o + 8] = s0; A[o + 9] = s1; A[o + 10] = rot; A[o + 11] = spin; A[o + 12] = cell; A[o + 13] = grav; A[o + 14] = drag; A[o + 15] = mode; A[o + 16] = r; A[o + 17] = g; A[o + 18] = b; A[o + 19] = a
  }
  // A glowing line: w wide, len long, never thinner on the screen than thin (radians).
  streak(x, y, z, vx, vy, vz, life, w, len, r, g, b, a, grav = 0, drag = 0, thin = .0011, late = 0, fade = 0) { this.puff(x, y, z, vx, vy, vz, life, w, len, 15, r, g, b, a, fade ? 4 : 2, grav, drag, 0, late, thin) }
  mark(cell, x, y, z, nx, ny, nz, size, r = 1, g = 1, b = 1, a = 1, grow = 0, turn = this.rnd(0, 6.283), tall = 1) {
    const i = this.d, B = this.B, o = i * FD; this.d = (i + 1) % ND; if (i < this.dlo) this.dlo = i; if (i > this.dhi) this.dhi = i
    B[o] = x; B[o + 1] = y; B[o + 2] = z; B[o + 3] = size; B[o + 4] = nx; B[o + 5] = ny; B[o + 6] = nz; B[o + 7] = turn; B[o + 8] = cell; B[o + 9] = this.t; B[o + 10] = grow; B[o + 11] = tall; B[o + 12] = r; B[o + 13] = g; B[o + 14] = b; B[o + 15] = a
  }
  // A round lands. big: 1 for a rifle; few: one of many pellets.
  impact(x, y, z, nx, ny, nz, dx, dy, dz, mat, big = 1, few = false) {
    const E = this.eye; const d = Math.hypot(x - E.x, y - E.y, z - E.z); if (d > 260) return; const R = (a, b) => this.rnd(a, b), sea = this.world.water ?? -1e9
    if (y < sea - .05 || mat === 'water') { if (y < sea && dy < -.001) { const k = (y - sea) / dy; x -= dx * k; z -= dz * k } this.splash(x, Math.max(sea, y), z, big * (few ? .6 : 1)); return }
    if (mat === 'flesh' || !mat) return; const s = S[mat] || S.concrete, D = s.d, k = big * (few ? .7 : 1) * (d > 60 ? 1.6 : 1), dot = dx * nx + dy * ny + dz * nz, rx = dx - 2 * dot * nx, ry = dy - 2 * dot * ny, rz = dz - 2 * dot * nz, near = d < 45
    // dust: a fast jet straight out and a slower cloud
    const n = (few ? 1 : 3) * (d < 90 ? 1 : .5); for (let i = 0; i < n; i++) { const v = (s.up ? 3.2 : 3.4) * k * (1 - i * .34), ux = nx * .75 + rx * .3 + R(-.2, .2), uy = ny * .75 + ry * .3 + R(-.15, .25) + (s.up ? .3 : 0), uz = nz * .75 + rz * .3 + R(-.2, .2); this.puff(x + nx * .03, y + ny * .03, z + nz * .03, ux * v, uy * v, uz * v, R(.5, .9) * (.75 + .35 * k), .07 * k, (s.up ? .85 : .8) * k * s.n ** .5 * R(.75, 1.2) * (1 - i * .18), i + (this.i & 1) & 3, D[0] * .9, D[1] * .9, D[2] * .9, (s.up ? .62 : i ? .42 : .3) * Math.min(1, s.n * 1.4), 0, s.up ? 2.6 : .4, 4.4, R(-1.5, 1.5)) }
    if (!few && s.up) this.puff(x, y + .02, z, nx * 1.2, 2.9 * k, nz * 1.2, .42, .06, .42 * k, 12, D[0] * .8, D[1] * .8, D[2] * .8, .9, 0, 7, 1.5)
    if (near) { const c = few ? 2 : s.chips; for (let i = 0; i < c; i++) { const v = R(1.2, 4.2), ux = nx + rx * .4 + R(-.7, .7), uy = ny + ry * .4 + R(-.4, .9), uz = nz + rz * .4 + R(-.7, .7), z0 = R(.008, .02) * (s.splint ? .8 : 1); if (mat === 'glass') this.puff(x, y, z, ux * v, uy * v, uz * v, R(.3, .6), z0 * .8, z0 * .8, 13, .9, 1, 1.05, .8, 0, 9.8, .5, R(-20, 20)); else this.puff(x + nx * .02, y + ny * .02, z + nz * .02, ux * v, uy * v, uz * v, R(.35, .8), z0 * 1.25, z0 * 1.25, 13, D[0] * .75, D[1] * .75, D[2] * .75, 1, 0, 9.8, .6, R(-18, 18)) } }
    if (s.sparks || (!few && !s.up && mat !== 'wood' && this.rnd() < .5)) { const c = s.sparks ? (few ? 3 : s.sparks) : 2; for (let i = 0; i < c; i++) { const v = R(3, 11); this.streak(x + nx * .02, y + ny * .02, z + nz * .02, (rx * .6 + nx * .5 + R(-.6, .6)) * v, (ry * .6 + ny * .5 + R(-.4, .7)) * v, (rz * .6 + nz * .5 + R(-.6, .6)) * v, R(.1, .32), .004, R(.05, .16), 14, 7, 2.4, 1, 9.8, 2.2, .0009, 0, 1) } if (s.sparks) this.puff(x + nx * .04, y + ny * .04, z + nz * .04, 0, 0, 0, .05, .1, .34 * k, 7, 12, 6.5, 2.6, .9, 5) }
    if (s.mark >= 0 && d < 70) { const f = .85 + .3 * this.rnd(), g = mat === 'brick' ? [.8, .62, .55] : mat === 'wood' ? [.85, .75, .62] : [1, 1, 1]; this.mark(s.mark, x, y, z, nx, ny, nz, s.big * f * (.75 + .25 * big) * (few ? .7 : 1), g[0], g[1], g[2], 1); if (mat !== 'glass' && d < 45) this.mark(23, x, y, z, nx, ny, nz, (mat === 'metal' ? .055 : .075) * (few ? .7 : 1) * (.8 + .2 * big), .012, .011, .01, 1) }
    else if (s.up && d < 45 && !few) this.mark(16, x, y, z, nx, ny, nz, .13 * k, D[0] * .32, D[1] * .32, D[2] * .32, .75)
  }
  splash(x, y, z, k) { const R = (a, b) => this.rnd(a, b); this.puff(x, y + .05, z, 0, 3.6 * k, 0, .55, .08, .5 * k, 12, .8, .86, .9, .95, 0, 8, .6); this.puff(x, y, z, 0, 2.2 * k, 0, .5, .1, .55 * k, 0, .75, .8, .84, .4, 0, 5, 1.5); this.puff(x, y + .01, z, 0, 0, 0, .9, .1, 1.1 * k, 14, .8, .86, .9, .45, 3); for (let i = 0; i < 4; i++) this.puff(x, y + .03, z, R(-1, 1), R(1.6, 4) * k, R(-1, 1), .6, .02, .02, 13, .8, .86, .9, .7, 0, 9.8) }
  // Somebody is hit. Armour: plate dust and a few sparks. Body: a small dark mist that is gone at once, and a splash on the wall behind.
  body(e, mine) {
    const R = (a, b) => this.rnd(a, b), { x, y, z, dx, dy, dz } = e, d = this.eye.distanceTo(this.sc.set(x, y, z)); if (d > 160 || mine) return; const far = 1 + Math.min(1.2, d / 60), bx = x - dx * .12, by = y - dy * .12, bz = z - dz * .12
    if (e.armor) { this.puff(bx, by, bz, -dx * .9 + R(-.3, .3), .5, -dz * .9 + R(-.3, .3), .32, .06, .3 * far, 0, .5, .5, .47, .6, 0, 0, 4); for (let i = 0; i < 3; i++) { const v = R(2, 5); this.streak(bx, by, bz, (-dx + R(-.9, .9)) * v, R(-.3, 1) * v, (-dz + R(-.9, .9)) * v, R(.08, .2), .004, .07, 9, 6, 3, .9, 9.8, 2, .0009, 0, 1) } if (!e.head) return }
    const k = (e.head ? 1.35 : 1) * far; this.puff(bx, by, bz, -dx * .6, .25, -dz * .6, .3, .07, .3 * k, 12, .23, .012, .01, .85, 0, 2, 3); this.puff(x + dx * .2, y + dy * .2, z + dz * .2, dx * 2.2, .3 + dy * 2, dz * 2.2, .36, .08, .42 * k, 0, .17, .012, .01, .4, 0, 1, 4)
    if (d < 40) { const h = this.world.ray(x + dx * .3, y + dy * .3, z + dz * .3, dx, dy, dz, 2.4); if (h && h.mat !== 'glass') this.mark(8 + (this.rnd() * 3 | 0), x + dx * (.3 + h.t), y + dy * (.3 + h.t), z + dz * (.3 + h.t), h.nx, h.ny, h.nz, R(.25, .5) * (e.head ? 1.3 : 1), 1, 1, 1, .9, .05) }
  }
  // The last plate goes: shards and a ring of dust you can read across a street.
  broke(x, y, z) { const R = (a, b) => this.rnd(a, b); this.puff(x, y, z, 0, .4, 0, .42, .15, .75, 0, .55, .55, .52, .6, 0, 0, 3); for (let i = 0; i < 12; i++) this.puff(x, y, z, R(-3, 3), R(0, 3.4), R(-3, 3), R(.4, .8), R(.02, .045), .02, 13, .2, .21, .18, 1, 0, 9.8, .6, R(-14, 14)); for (let i = 0; i < 6; i++) this.streak(x, y, z, R(-6, 6), R(-1, 5), R(-6, 6), R(.12, .28), .005, .12, 8, 8, 7, 1, 9.8, 2, .001, 0, 1) }
  // The flash of your own gun sits in the hands' space (hx, hy, hz), so it stays on the muzzle; other people's in the world.
  // aim: how far the sight is up. Then the flash is small and low, none of it reaches the middle of the picture (uClear), and the smoke leaves to both sides: the punch comes from the gun, the sound and the light on the walls.
  muzzle(st, w, h, dir, sup, aim = 0) {
    const big = RUNG[st.kind] || 1, R = (a, b) => this.rnd(a, b), A = h ? aim : 0, f = (sup ? .28 : 1) * (1 - A * .45); if (st.kind === 'launcher') return this.launch(w, dir, !!h, A)
    if (h) {
      const [x, y, z] = h, k = Math.min(big, 1 + (big - 1) * (1 - .8 * A)); if (!sup) { const s = .21 * k * R(.75, 1.25) * (1 + .12 * A); this.puff(x, y - .016 * A, z - .015, 0, 0, 0, .042, s, s * 1.15, 8 + (this.rnd() * 3 | 0), 22, 14, 7, .95 - .25 * A, 15); this.puff(x, y - .01 * A, z - .02, 0, 0, -.001, .034, .05 * k, (.17 - .08 * A) * k, 11, 26, 15, 6, .8 - .3 * A, 12) }
      const wide = A > .5 && held.uClear.value.x > .15; this.puff(x, y - (wide ? .12 : .035) * A, z - .02, 0, 0, 0, .05, wide ? 1 : .12 * k, wide ? 1.3 : (.34 - .06 * A) * k, 7, 9 * f, 5 * f, 2 * f, (sup ? .2 : .42) * (1 - .45 * A), 15) // wide: a warm glow around the tube of a scope
    } else if (!sup) { const s = .34 * big * R(.85, 1.25); this.puff(w.x, w.y, w.z, 0, 0, 0, .05, s, s * 1.2, 8 + (this.rnd() * 3 | 0), 26, 16, 8, 1, 5); this.puff(w.x, w.y, w.z, 0, 0, 0, .055, .5 * big, .95 * big, 7, 8, 4.6, 2, .5, 5) }
    flash(w.x + dir[0] * .25, w.y + dir[1] * .25 + .03, w.z + dir[2] * .25, 7.5 * big * f, 4.7 * big * f, 2.3 * big * f, 14, .05)
    if (A > .5) { const rx = -dir[2], rz = dir[0], l = Math.hypot(rx, rz) || 1; for (let e = -1; e < 2; e += 2) { const v = R(2.4, 3.4) * e / l, o = .1 * e / l; this.puff(w.x + rx * o, w.y - .05, w.z + rz * o, rx * v + dir[0] * .5, R(-.35, .1), rz * v + dir[2] * .5, R(.28, .45), .04 * big, R(.2, .3) * big, 6, .7, .7, .69, (sup ? .07 : .13) * Math.min(big, 1.3), 0, -.1, 5, R(-1, 1)) } return }
    const n = big > 1.2 ? 2 : 1; for (let i = 0; i < n; i++) { const v = R(1.6, 2.6) + i * 1.6; this.puff(w.x + dir[0] * .1, w.y + dir[1] * .1, w.z + dir[2] * .1, dir[0] * v + this.wind[0] * .3, dir[1] * v + .32, dir[2] * v + this.wind[1] * .3, R(.5, .85) * (h ? .8 : 1), .05 * big, R(.32, .5) * big, 6 - (i ? 6 : 0), .7, .7, .69, (h ? .15 : .3) * big, 0, -.15, 5, R(-1, 1)) }
  }
  tracer(x, y, z, dx, dy, dz, len, st, mine) { if (st.sup && !mine || st.kind === 'launcher' || len < 5) return; const v = st.vel || 620, L = Math.min(len, st.vel ? 260 : 420), k = st.pellets > 1 ? .5 : 1, l = Math.min(9, len * .4); this.streak(x, y, z, dx * v, dy * v, dz * v, Math.max(.018, L / v), .018, l, 15 * k, 9.5 * k, 4.4 * k, mine ? .55 : .85, st.vel ? 9.81 : 0, 0, .00095, 0) }
  dust(x, y, z, k) { for (let i = 0; i < 5; i++) { const a = i * 1.26; this.puff(x, y + .1, z, Math.cos(a) * 1.8 * k, .5, Math.sin(a) * 1.8 * k, .8, .2 * k, .95 * k, i & 3, .5, .45, .37, .35, 0, 0, 3) } }
  // An explosion. Never touches the camera.
  // A rocket leaves: fire and a hard cloud out of the back of the tube, a pale ring in front.
  launch(w, d, mine, aim = 0) {
    const R = (a, b) => this.rnd(a, b), T = mine ? .95 : .85, x = w.x - d[0] * T, y = w.y - d[1] * T, z = w.z - d[2] * T; flash(w.x, w.y + .1, w.z, 15, 9.5, 4.5, 11, .06)
    for (let i = 0; i < 5; i++) { const v = R(9, 17); this.puff(x, y, z, -d[0] * v + R(-1, 1), -d[1] * v + R(-.6, 1), -d[2] * v + R(-1, 1), R(.16, .3), .3, R(.9, 1.5), 4 + (i & 1), 9, 7.6, 5.4, .9, 1, -1, 6, R(-2, 2)) }
    for (let i = 0; i < 12; i++) { const v = R(5, 15); this.puff(x, y, z, -d[0] * v + R(-1.6, 1.6), -d[1] * v + R(-.3, 1.4), -d[2] * v + R(-1.6, 1.6), R(1, 2.1), .35, R(1.6, 2.8), i & 3, .62, .61, .59, .5, 0, -.25, 3.6, R(-.6, .6), i * .006) }
    if (aim > .5) return
    for (let i = 0; i < 7; i++) { const a = i * .9, v = R(2.2, 4); this.puff(w.x + d[0] * .15, w.y + d[1] * .15, w.z + d[2] * .15, d[0] * v * 1.6 + Math.cos(a) * d[2] * .9, Math.sin(a) * .9 + .2, d[2] * v * 1.6 - Math.cos(a) * d[0] * .9, R(.4, .75), .08, R(.45, .8), i & 3, .74, .74, .73, mine ? .2 : .34, 0, -.1, 4.5, R(-1, 1)) }
  }
  boom(x, y, z, r, kind) {
    const R = (a, b) => this.rnd(a, b), k = r / 7.5, far = this.eye.distanceTo(this.sc.set(x, y, z)), n = far < 140 ? 1 : .6; flash(x, y + .8, z, 320 * k, 200 * k, 92 * k, 28 * k, .28); this.puff(x, y + .7, z, 0, 0, 0, .075, 3 * k, 7.5 * k, 7, 24, 14, 6, .5, 5)
    for (let i = 0; i < 9 * n; i++) { const a = i * 2.4, q = R(.4, 1), up = R(.2, 1.15); this.puff(x + Math.cos(a) * .3, y + .35 + up * .3, z + Math.sin(a) * .3, Math.cos(a) * 12 * q * k, 9.5 * up * k, Math.sin(a) * 12 * q * k, R(.5, 1.05), 1 * k, R(2.8, 4.4) * k, 4 + (i & 1), 9, 8.4, 7.4, .95, 1, -1.5, 5.2, R(-1.4, 1.4), i * .004) }
    for (let i = 0; i < 9 * n; i++) { const a = i * 2.4 + 1, q = R(.3, 1), up = R(.35, 1.3), g = R(.07, .13); this.puff(x + Math.cos(a) * .5, y + .6, z + Math.sin(a) * .5, Math.cos(a) * 8 * q * k + this.wind[0], 9 * up * k, Math.sin(a) * 8 * q * k + this.wind[1], R(2, 3.9), 1.3 * k, R(3.6, 5.4) * k, i & 3, g, g * .95, g * .9, .8, 0, -.35, 3.4, R(-.5, .5), .07) }
    const h = this.world.ray(x, y + .5, z, 0, -1, 0, 3), m = h ? h.mat : '', D = (S[m] || S.concrete).d; if (h) { const gy = y + .5 - h.t; if (gy < (this.world.water ?? -1e9)) { this.splash(x, this.world.water, z, 4 * k); return } this.puff(x, gy + .05, z, 0, 0, 0, .75, 1.2 * k, 9.5 * k, 14, D[0], D[1], D[2], .6, 3); this.mark(16 + (this.rnd() * 4 | 0), x, gy, z, h.nx, h.ny, h.nz, 3.4 * k, .035, .03, .026, .9); for (let i = 0; i < 8 * n; i++) { const a = i * .785 + R(0, .5), v = R(5, 9) * k; this.puff(x, gy + .25, z, Math.cos(a) * v, R(.6, 2.4), Math.sin(a) * v, R(.9, 1.7), .5 * k, R(1.6, 2.5) * k, i & 3, D[0], D[1], D[2], .5, 0, .3, 3.4, R(-.8, .8)) } for (let i = 0; i < 20 * n; i++) this.puff(x, gy + .2, z, R(-7, 7), R(4, 13), R(-7, 7), R(.8, 1.7), R(.03, .11), .06, 13, D[0] * .6, D[1] * .6, D[2] * .6, 1, 0, 9.8, .45, R(-14, 14)) }
    for (let i = 0; i < 22 * n; i++) { const a = R(0, 6.283), v = R(7, 24) * k, u = R(-.1, 1); this.streak(x, y + .4, z, Math.cos(a) * v, u * v, Math.sin(a) * v, R(.25, .9), .014, R(.2, .6), 16, 8, 2.6, 1, 9.8, 1.7, .0011, 0, 1) }
  }
  // A smoke grenade's cloud: placed by its number, so a saved match shows the same one. Drawn from the match's list, not from an event.
  cloud(s, age) { const h = i => { const q = Math.sin(s.id * 12.9898 + i * 78.233) * 43758.5453; return q - Math.floor(q) }, r = s.r || 5.2, last = 16; for (let i = 0; i < 15; i++) { const a = i * 2.39996, q = Math.sqrt((i + .5) / 15) * r * .78, y = h(i) * (1 - q / r * .5) * 2.6, start = i * .06, born = start - age, T = last - start - h(i + 40) * 1.5; this.puff(s.x, s.y + .3, s.z, Math.cos(a) * q * 1.1, y * 1.1 + .2, Math.sin(a) * q * 1.1, T, 1.2, 4.5 + h(i + 9) * .9, i & 3, .5, .505, .515, .97, 0, 0, 1.1, (h(i + 3) - .5) * .12, born, a) } }
  // One case out of the port. k: how much bigger things look in the hands' view.
  shell(port, right, up, dir, mv, st, k = 1) {
    const s = this.sh[this.s], i = this.s, R = (a, b) => this.rnd(a, b), g = st.kind === 'shotgun', p = st.kind === 'pistol' || st.kind === 'smg', v = R(3.6, 4.8); this.s = (i + 1) % NS; s.on = true; s.t = 0; s.k = k; s.p.copy(port); s.v.copy(right).multiplyScalar(v).addScaledVector(up, R(.9, 1.7)).addScaledVector(dir, R(.5, 1.3)); s.v.x += mv[0]; s.v.y += mv[1]; s.v.z += mv[2]; s.w.set(R(-26, 26), R(-9, 9), R(-26, 26)); this.sc.crossVectors(up, dir); s.q.setFromUnitVectors(this.sc.set(0, 1, 0), dir); s.s = g ? 2 : st.kind === 'sniper' ? 1.45 : 1; s.l = g ? 1.25 : p ? .5 : s.s
    const h = this.world.ray(port.x, port.y, port.z, 0, -1, 0, 4); s.y = h ? port.y - h.t + .005 : -1e9; const C = this.shells.instanceColor.array, c = g ? [.42, .035, .025] : [.83, .58, .25]; C[i * 3] = c[0]; C[i * 3 + 1] = c[1]; C[i * 3 + 2] = c[2]; this.shells.instanceColor.needsUpdate = true
  }
  update(dt, cam, match) {
    this.t += dt; this.uT.value = this.t; this.eye.copy(cam.position)
    if (match?.combat) { for (const s of match.combat.smokes) if (!this.seen.has(s.id)) { this.seen.set(s.id, 1); this.cloud(s, s.t || 0) } if (this.seen.size > 40) this.seen.clear() }
    let any = false; for (let i = 0; i < NS; i++) { const s = this.sh[i]; if (!s.on) continue; any = true; s.t += dt; if (s.t > 14) { s.on = false; this.m.makeScale(0, 0, 0); this.shells.setMatrixAt(i, this.m); continue }
      if (s.v.x || s.v.y || s.v.z) { s.v.y -= 9.81 * dt; s.p.addScaledVector(s.v, dt); s.k += (1 - s.k) * Math.min(1, dt * 16); const w = s.w.length(); if (w > .01) s.q.premultiply(this.qq.setFromAxisAngle(this.sc.copy(s.w).divideScalar(w), w * dt)); if (s.p.y < s.y) { s.p.y = s.y; if (s.v.y > -.7) { s.v.set(0, 0, 0); s.q.setFromUnitVectors(this.sc.set(0, 1, 0), this.eye.clone().set(Math.cos(i * 2.4), 0, Math.sin(i * 2.4))) } else { s.v.y *= -.32; s.v.x *= .55; s.v.z *= .55; s.w.multiplyScalar(.6) } } }
      this.m.compose(s.p, s.q, this.sc.set(s.s * s.k, s.l * s.k, s.s * s.k)); this.shells.setMatrixAt(i, this.m) }
    if (any) this.shells.instanceMatrix.needsUpdate = true; this.shells.visible = any
    const up = (b, r, lo, hi, f) => { if (hi < 0) return; let a = lo * f, z = (hi + 1) * f; if (b.updateRanges.length) { a = Math.min(a, r.start); z = Math.max(z, r.start + r.count) } else b.updateRanges.push(r); r.start = a; r.count = z - a; b.needsUpdate = true } // what has not been sent yet stays in the range
    up(this.buf, this.range[0], this.lo, this.hi, F); up(this.dbuf, this.range[1], this.dlo, this.dhi, FD); this.lo = this.dlo = 1e9; this.hi = this.dhi = -1
  }
}
