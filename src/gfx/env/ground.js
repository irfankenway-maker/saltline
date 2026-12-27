// The land: pieces of 32 m with a 2, 4 or 8 m grid; what lies on it comes from blurred maps of the world's own ground
// numbers, so that grass frays into earth and sand into rock. Also the paint on the roads and the shared noise picture.
import * as THREE from 'three'
import { U, LIGHT } from './light.js'
import { DEPTHM } from './static.js'
const tex = (a, w, h, fmt, type, o = {}) => { const t = new THREE.DataTexture(a, w, h, fmt, type); t.minFilter = o.mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = o.repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.generateMipmaps = !!o.mip; t.anisotropy = o.aniso || 1; t.needsUpdate = true; return t }
// A picture of noise that repeats: r clouds, g finer clouds, b cells, a and the waves' slopes in a second picture.
export function noiseMaps() {
  const N = 256, a = new Uint8Array(N * N * 4), w = new Uint8Array(N * N * 4), h2 = (x, y, s) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1274126177) | 0; n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967296 }
  const val = (x, y, p, s) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, f = u * u * (3 - 2 * u), g = v * v * (3 - 2 * v), m = q => ((q % p) + p) % p, A = h2(m(i), m(j), s), B = h2(m(i + 1), m(j), s), C = h2(m(i), m(j + 1), s), D = h2(m(i + 1), m(j + 1), s); return A + (B - A) * f + (C - A + (A - B - C + D) * f) * g }
  const fb = (x, y, p, s, o) => { let r = 0, k = .5, t = 0; for (let i = 0; i < o; i++) { r += k * val(x * p, y * p, p, s + i); t += k; p *= 2; k *= .55 } return r / t }, H = new Float32Array(N * N), W = []; for (let i = 0; i < 26; i++) { const an = -.6 + (h2(i, 1, 7) - .5) * 2.4, f = 2 + Math.floor(h2(i, 2, 7) * h2(i, 5, 7) * 22), kx = Math.round(Math.cos(an) * f), ky = Math.round(Math.sin(an) * f); W.push([kx, ky, h2(i, 3, 7) * 6.283, 1 / Math.max(1, Math.hypot(kx, ky))]) }
  const stretch = v => Math.max(0, Math.min(1, (v - .5) * 1.9 + .5)) * 255
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const o = (y * N + x) * 4, u = x / N, v = y / N; a[o] = stretch(fb(u, v, 4, 11, 6)); a[o + 1] = stretch(fb(u, v, 16, 41, 4)); let d = 9; const P = 16, cx = Math.floor(u * P), cy = Math.floor(v * P); for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const X = cx + i, Y = cy + j, mx = (X + P) % P, my = (Y + P) % P; d = Math.min(d, Math.hypot(X + h2(mx, my, 3) - u * P, Y + h2(mx, my, 4) - v * P)) } a[o + 2] = Math.min(1, d) * 255; a[o + 3] = h2(x, y, 9) * 255; let sx = 0, sy = 0; for (const [kx, ky, p, amp] of W) { const c = Math.cos((kx * u + ky * v) * 6.2832 + p) * amp; sx += c * kx; sy += c * ky } w[o] = 127.5 + sx * 11; w[o + 1] = 127.5 + sy * 11; w[o + 2] = a[o]; w[o + 3] = 255 }
  return [tex(a, N, N, THREE.RGBAFormat, THREE.UnsignedByteType, { mip: 1, repeat: 1, aniso: 4 }), tex(w, N, N, THREE.RGBAFormat, THREE.UnsignedByteType, { mip: 1, repeat: 1, aniso: 8 })]
}
// Turf from above, painted here: thousands of blades over each other. Red: how light, green: how dry, blue and alpha: which way it leans. The colour comes from meadow(), the same as the blades that stand on it.
function turf() {
  const N = 1024, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d', { willReadFrequently: true }); let q = 77; const R = (a = 0, b = 1) => { q = Math.imul(q ^ q >>> 15, 2246822519) + 0x9E3779B9 | 0; return a + ((Math.imul(q ^ q >>> 13, 3266489917) ^ q >>> 16) >>> 0) / 4294967296 * (b - a) }
  x.fillStyle = 'rgb(52,120,0)'; x.fillRect(0, 0, N, N); x.lineCap = 'round'; const M = 17000
  for (let i = 0; i < M; i++) { const k = i / M, px = R(0, N), py = R(0, N), way = Math.sin(px / N * 6.283 * 2 + 1) * 1.3 + Math.cos(py / N * 6.283 * 3) * 1.3 + R(-1.5, 1.5), l = R(16, 58), w = R(1.6, 3.6), dry = R() < .13 ? R(190, 250) : R(70, 150), br = (64 + 132 * k) * R(.72, 1.2), dx = Math.cos(way) * l, dy = Math.sin(way) * l, bx = R(-7, 7), by = R(-7, 7)
    for (let ox = px < 70 ? 1 : 0; ox >= (px > N - 70 ? -1 : 0); ox--) for (let oy = py < 70 ? 1 : 0; oy >= (py > N - 70 ? -1 : 0); oy--) { const X = px + ox * N, Y = py + oy * N; for (const [a, b, v, h] of [[0, .55, .72, .75], [.5, 1, 1.12, 1]]) { x.strokeStyle = `rgb(${Math.min(255, br * v) | 0},${dry | 0},${(40 + 200 * k) * h | 0})`; x.lineWidth = w * (a ? .75 : 1); x.beginPath(); x.moveTo(X + dx * a + bx * a, Y + dy * a + by * a); x.lineTo(X + dx * b + bx * b, Y + dy * b + by * b); x.stroke() } } }
  const s = x.getImageData(0, 0, N, N).data, d = new Uint8Array(N * N * 4), at = (i, j) => s[((j & N - 1) * N + (i & N - 1)) * 4 + 2]; let sum = 0; for (let i = 0; i < s.length; i += 4) sum += s[i]; const mean = sum / (N * N)
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const o = (j * N + i) * 4; d[o] = Math.min(255, s[o] / mean * 110); d[o + 1] = s[o + 1]; d[o + 2] = Math.max(0, Math.min(255, 128 + (at(i - 1, j) - at(i + 1, j)) * .55)); d[o + 3] = Math.max(0, Math.min(255, 128 + (at(i, j - 1) - at(i, j + 1)) * .55)) }
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t
}
export const MEADOW = /* glsl */ `
vec3 meadow(vec2 p, float m1, float m2) { return mix(mix(vec3(.052, .082, .02), vec3(.098, .125, .036), smoothstep(.3, .7, m1)), vec3(.2, .172, .078), smoothstep(.5, .85, m2) * .8); }
`
const FRAG = /* glsl */ `
precision highp float; ${LIGHT} ${MEADOW}
uniform highp sampler2DArray uCol, uNor; uniform sampler2D uW1, uW2, uTurf; uniform vec4 uLay, uLay2; in vec3 vP; in vec3 vN; out vec4 o; vec2 gx, gy;
void put(float lay, float s, vec3 tint, float w, float bump, inout vec4 c, inout vec2 n) { vec2 u = vP.xz * s; vec4 a = textureGrad(uCol, vec3(u, lay), gx * s, gy * s), b = textureGrad(uNor, vec3(u, lay), gx * s, gy * s); c += vec4(a.rgb * tint, a.a) * w; n += (vec2(b.r, b.a) * 2. - 1.) * bump * w; }
void main() {
  gx = dFdx(vP.xz); gy = dFdy(vP.xz); vec2 g = vP.xz / uSize + .5; vec4 k1 = texture(uNoise, vP.xz * .043), k2 = texture(uNoise, vP.xz * .0071 + .3), k3 = texture(uNoise, vP.xz * .31); vec3 gn = normalize(vN); float dist = distance(vP, uCam);
  vec2 q = g + (vec2(k3.r, k3.g) - .5) * 1.5 / uSize; vec4 w1 = texture(uW1, q), w2 = texture(uW2, q); // earth, asphalt, concrete, sand; rock, field, wear
  float under = smoothstep(.25, -.5, vP.y); w1.w = max(w1.w, under); w1.xyz *= 1. - under; w2.x = max(w2.x, smoothstep(.86, .72, gn.y + (k1.r - .5) * .1)); float edge = (k3.r - .5) * .8 + (k1.g - .5) * .5;
  w1 = clamp((w1 - .5 + edge * (1. - abs(w1 * 2. - 1.)) * .8) * 2.4 + .5, 0., 1.); w2.x = clamp((w2.x - .5 + edge * .6) * 2.4 + .5, 0., 1.); float rk = w2.x, sa = w1.w * (1. - rk), as = w1.y * (1. - rk) * (1. - sa), co = w1.z * (1. - rk) * (1. - sa) * (1. - as), di = w1.x * (1. - rk) * (1. - sa) * (1. - as) * (1. - co), gr = max(0., 1. - rk - sa - as - co - di);
  vec4 c = vec4(0.); vec2 n = vec2(0.); vec3 mw = meadow(vP.xz, k2.r * .6 + k1.r * .4, k2.g * .5 + k1.r * .5);
  if (gr > .01) { // turf in two directions so that it never repeats, over it the slow changes of the photo; between the standing blades near you it is dark
    vec4 big = vec4(0.); put(uLay.x, .083, vec3(7., 8.4, 19.), 1., .5 * gr, big, n); vec2 u2 = mat2(.829, -.559, .559, .829) * vP.xz * .52; vec4 tf = mix(textureGrad(uTurf, vP.xz * .43, gx * .43, gy * .43), textureGrad(uTurf, u2, gx * .52, gy * .52), smoothstep(.42, .58, k1.b));
    float lit = tf.r * 2.318; c += vec4(mw * mix(vec3(.84, 1.05, .8), vec3(1.42, 1.1, .92), smoothstep(.3, .8, tf.g)) * mix(vec3(1.), big.rgb, .7) * lit * (.82 + .36 * k3.g) * mix(.62, 1., smoothstep(2., 20., dist)), .97) * gr; n += (tf.ba * 2. - 1.) * 1.1 * gr; }
  if (di > .01) put(uLay.y, .5, vec3(1.35, 1.3, 1.25) * (.8 + .4 * k1.r), di, 1.2, c, n);
  if (as > .01) { float wear = smoothstep(.55, .8, k2.g * .5 + k1.r * .5); put(uLay.z, .4, mix(vec3(1.05, 1.03, 1.02), vec3(1.75, 1.66, 1.52), wear) * (.88 + .24 * k1.g), as, 1., c, n); float ck = smoothstep(.016, .0, abs(texture(uNoise, vP.xz * .013 + (k3.rg - .5) * .02).r - .5)) * smoothstep(.4, .6, k1.g) * smoothstep(60., 20., dist); c.rgb *= 1. - ck * as * .6; }
  if (co > .01) { // cast slabs of five metres with worn joints, oil and rust stains, cracks
    vec2 q5 = vP.xz / 5., f5 = abs(fract(q5) - .5), cell = floor(q5); float px = fwidth(vP.x) + fwidth(vP.z), j = max(f5.x, f5.y), joint = smoothstep(.5 - .006 - px * .15, .5 - .002, j) / (1. + px * 14.), tone = .84 + .3 * textureLod(uNoise, cell * .137 + .06, 0.).a, stain = smoothstep(.58, .8, k1.g * .6 + k3.r * .25 + k2.b * .15), ck = smoothstep(.012, .0, abs(texture(uNoise, vP.xz * .017 + (k3.rg - .5) * .02).g - .5)) * smoothstep(.45, .6, k2.g) * smoothstep(50., 15., dist);
    vec4 cc = vec4(0.); put(uLay2.y, .23, vec3(1.), co, .7, cc, n); cc.rgb = mix(vec3(dot(cc.rgb, vec3(.3, .59, .11))), cc.rgb, .12) * vec3(1.95, 1.9, 1.8) * tone * (.86 + .3 * k1.r); c += cc; c.rgb *= 1. - co * (.55 * joint + .38 * stain + .5 * ck + .16 * smoothstep(.44, .5, j)); c.a -= stain * co * .2; }
  if (sa > .01) { float wet = smoothstep(.55, -.05, vP.y + (k1.r - .5) * .3); put(uLay2.x, .33, vec3(1.32, 1.16, .9) * mix(1., .5, wet) * (.9 + .2 * k1.g), sa, .8 - .5 * wet, c, n); c.a -= wet * sa * .45; vec2 rp = vec2(sin(vP.x * 9. + vP.z * 5. + k1.r * 14.), 0.) * .12; n += rp * sa * (1. - wet) * smoothstep(30., 6., dist); }
  if (rk > .01) { put(uLay2.y, .42, vec3(.72, .68, .6) * (.7 + .6 * k1.r), rk * .5, 2., c, n); put(uLay2.y, .12, vec3(.72, .68, .6) * (.8 + .4 * k3.r), rk * .5, 2.4, c, n); }
  c.rgb *= .9 + .2 * k2.r; if (w2.y > .1 && di > .05) { float r = sin(vP.x * 7.4 * uLay2.z + vP.z * 7.4 * uLay2.w); n.x += r * .35 * w2.y * di; c.rgb *= 1. - .16 * max(0., -r) * w2.y * di; }
  vec3 nn = normalize(gn + vec3(n.x, 0., n.y) * (1. - .5 * smoothstep(20., 120., dist))); float rough = clamp(c.a, .25, 1.);
  o = vec4(haze(shine(vP, nn, gn, c.rgb, rough, 0., 1. - .25 * gr), vP), 1.);
}`
const VERT = `in vec4 aN; out vec3 vP; out vec3 vN; void main() { vP = position; vN = aN.xyz; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`
export class Ground {
  constructor(world, S, Multi) {
    const L = world.land, n = L.n, H = L.H, half = L.half, V = [], N = [], I = [], chunks = [], CS = 32, C = L.size / CS, g3 = {}
    const at = (i, j) => H[Math.max(0, Math.min(n - 1, j)) * n + Math.max(0, Math.min(n - 1, i))]
    for (let cz = 0; cz < C; cz++) for (let cx = 0; cx < C; cx++) {
      const i0 = cx * 16, j0 = cz * 16; let lo = 99, hi = -99; for (let j = 0; j <= 16; j++) for (let i = 0; i <= 16; i++) { const y = at(i0 + i, j0 + j); if (y < lo) lo = y; if (y > hi) hi = y } if (hi < -3.5) continue; const lods = []
      for (const st of [1, 2, 4]) {
        const m = 16 / st, b = V.length / 3, s0 = I.length, w = m + 3 // one ring more: a skirt that hides the seams
        for (let j = -1; j <= m + 1; j++) for (let i = -1; i <= m + 1; i++) { const a = Math.max(0, Math.min(m, i)), c = Math.max(0, Math.min(m, j)), I2 = i0 + a * st, J2 = j0 + c * st, sk = a !== i || c !== j, nx = at(I2 - 1, J2) - at(I2 + 1, J2), nz = at(I2, J2 - 1) - at(I2, J2 + 1), l = Math.hypot(nx, 4, nz); V.push(I2 * 2 - half, at(I2, J2) - (sk ? .3 + st * .5 : 0), J2 * 2 - half); N.push(nx / l * 127, 4 / l * 127, nz / l * 127, 0) }
        for (let j = 0; j < m + 2; j++) for (let i = 0; i < m + 2; i++) { const a = b + j * w + i, c = a + 1, d = a + w, e = d + 1; I.push(a, e, c, a, d, e) }
        lods.push({ start: s0, count: I.length - s0 })
      }
      chunks.push({ lo: [cx * CS - half, lo - 2, cz * CS - half], hi: [(cx + 1) * CS - half, hi, (cz + 1) * CS - half], lods, start: 0, count: 0, t: 'ground' })
    }
    const g = this.geometry = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(V), 3)); g.setAttribute('aN', new THREE.BufferAttribute(new Int8Array(N), 4, true)); g.setIndex(I); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4); this.chunks = chunks; this.tris = I.length / 3
    // Maps with one point per metre: height, and how much of each ground
    const M = L.size, ht = new Float32Array(M * M), a = new Uint8Array(M * M * 4), b = new Uint8Array(M * M * 4), K = [new Float32Array(M * M), new Float32Array(M * M), new Float32Array(M * M), new Float32Array(M * M), new Float32Array(M * M)], idx = [-1, 0, 1, 2, 3, 4]
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) ht[j * M + i] = L.height(i + .5 - half, j + .5 - half)
    for (let j = 1; j < M - 1; j++) for (let i = 1; i < M - 1; i++) for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) { const s = idx[L.S[(j + q) * M + i + p]]; if (s >= 0) K[s][j * M + i] += (p ? 1 : 2) * (q ? 1 : 2) / 16 }
    for (let q = 0; q < M * M; q++) { a[q * 4] = K[0][q] * 255; a[q * 4 + 1] = K[1][q] * 255; a[q * 4 + 2] = K[2][q] * 255; a[q * 4 + 3] = K[3][q] * 255; b[q * 4] = K[4][q] * 255 }
    for (const f of world.fields || []) this.field(b, f, M); this.height = ht
    // No grass comes up through a floor
    for (const h of world.houses) { const c = Math.cos(h.ry), s = Math.sin(h.ry), r = Math.hypot(h.W, h.D) / 2 + 1; for (let j = Math.max(0, Math.floor(h.z - r + half)); j < Math.min(M, h.z + r + half); j++) for (let i = Math.max(0, Math.floor(h.x - r + half)); i < Math.min(M, h.x + r + half); i++) { const x = i + .5 - half - h.x, z = j + .5 - half - h.z; if (Math.abs(x * c - z * s) > h.W / 2 - .1 || Math.abs(x * s + z * c) > h.D / 2 - .1) continue; const q = (j * M + i) * 4; a[q] = a[q + 1] = a[q + 3] = b[q] = 0; a[q + 2] = 255 } }
    U.uHgt.value = tex(ht, M, M, THREE.RedFormat, THREE.FloatType); this.w1 = tex(a, M, M, THREE.RGBAFormat, THREE.UnsignedByteType, { aniso: 4 }); this.w2 = tex(b, M, M, THREE.RGBAFormat, THREE.UnsignedByteType)
    const x = S.index; this.material = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, uniforms: Object.assign({ uCol: { value: S.col }, uNor: { value: S.nor }, uW1: { value: this.w1 }, uW2: { value: this.w2 }, uTurf: { value: turf() }, uLay: { value: new THREE.Vector4(x.grass, x.dirt, x.asphalt, x.pavement) }, uLay2: { value: new THREE.Vector4(x.stucco, x.dirt, .7, .7) } }, U) })
    this.mesh = Multi(g, this.material, chunks.length); this.shadow = Multi(g, DEPTHM, chunks.length)
  }
  level(cx, cz) { for (const c of this.chunks) { const dx = Math.max(c.lo[0] - cx, 0, cx - c.hi[0]), dz = Math.max(c.lo[2] - cz, 0, cz - c.hi[2]), d = dx * dx + dz * dz, l = c.lods[d < 1600 ? 0 : d < 16900 ? 1 : 2]; c.start = l.start; c.count = l.count } }
}
// White paint on the roads: a middle line, edge lines, stripes to cross. Laid on the ground's own height, worn by noise.
export function roadPaint(world, S) {
  const V = [], X = [], I = [], L = world.land, strip = (pts, off, w, from, to) => { let b = -1; for (let i = from; i <= to; i++) { const p = pts[i], q = pts[Math.min(pts.length - 1, i + 1)], r = pts[Math.max(0, i - 1)], dx = q.x - r.x, dz = q.z - r.z, l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l; for (const e of [-1, 1]) { const x = p.x + nx * (off + e * w), z = p.z + nz * (off + e * w); V.push(x, L.height(x, z) + .018, z); X.push(e, i * 2.5) } const c = V.length / 3 - 2; if (b >= 0) I.push(b, b + 1, c + 1, b, c + 1, c); b = c } }
  for (const r of world.roads) { if (r.mat !== 'asphalt' && r.mat !== 2) continue; const P = []; for (let i = 0; i + 1 < r.pts.length; i++) { const a = r.pts[i], b = r.pts[i + 1], ax = a.x ?? a[0], az = a.z ?? a[1], bx = b.x ?? b[0], bz = b.z ?? b[1]; for (let k = 0; k < 2; k++) P.push({ x: ax + (bx - ax) * k / 2, z: az + (bz - az) * k / 2 }) } for (let i = 2; i + 3 < P.length; i += 6) strip(P, 0, .07, i, i + 2); for (const s of [-1, 1]) strip(P, s * (r.w / 2 - .32), .055, 1, P.length - 2) }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(V), 3)); g.setAttribute('aE', new THREE.BufferAttribute(new Float32Array(X), 2)); g.setIndex(I)
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide, uniforms: U, vertexShader: 'in vec2 aE; out vec3 vP; out float vE; void main() { vP = position; vE = aE.x; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', fragmentShader: `precision highp float; ${LIGHT} in vec3 vP; in float vE; out vec4 o; void main() { vec4 a = texture(uNoise, vP.xz * .9), b = texture(uNoise, vP.xz * .11); if (a.r * .6 + b.r * .6 < .47 + .1 * step(.9, abs(vE))) discard; o = vec4(haze(shine(vP, vec3(0., 1., 0.), vec3(0., 1., 0.), vec3(.6, .58, .53) * (.7 + .4 * a.g), .7, 0., 1.), vP), 1.); }` })); m.matrixAutoUpdate = false; m.renderOrder = 1; return m
}
