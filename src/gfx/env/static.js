// Everything that never moves, in one buffer and one draw call: houses and props are pieces ("chunks") of a shared
// buffer, and every picture only says which pieces to draw, near ones first.
import * as THREE from 'three'
import { ktx2, ktx2Done } from './ktx2.js'
import { U, LIGHT } from './light.js'
// Some scans are darker or browner than the thing they stand for here.
const GAIN = { pavement: [1.42, 1.55, 2.1], brick_b: [2.7, 2.5, 2.8], brick_a: [1.75, 1.6, 1.5], rust: [1.7, 2.7, 3.2], boards: [1.75, 1.95, 2.4, .62], terrazzo: [1.5, 2, 3], carpet: [.8, .8, .8], planks: [1.4, 1.6, 1.8], parquet: [1.15, 1.2, 1.3], roof: [1.2, 1.15, 1.1], ply: [1.5, 1.6, 1.8] }
const NONE = new Uint8Array(0)
export async function loadSurfaces(renderer, onProgress) {
  const L = ktx2(renderer), get = async (f, col) => { const t = await L.loadAsync(f); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.colorSpace = col ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; renderer.initTexture(t); for (const m of t.mipmaps) m.data = NONE /* it is on the graphics chip now: 77 MB less in main memory */; onProgress?.(); return t }
  const [col, nor, J, bin] = await Promise.all([get('tex/env-col.ktx2', 1), get('tex/env-nor.ktx2', 0), fetch('data/env-furniture.json').then(r => r.json()), fetch('data/env-furniture.bin').then(r => r.arrayBuffer())]); ktx2Done()
  const index = {}, gain = Array.from({ length: 64 }, () => new THREE.Vector4(1, 1, 1, 0)); J.layers.forEach((k, i) => { index[k] = i; if (GAIN[k]) gain[i].set(...GAIN[k], ...(GAIN[k].length < 4 ? [0] : [])) }); return { gain, col, nor, index, tile: J.tile, items: J.items, verts: J.verts, bin }
}
// The surface shader. Shared by the big buffer, the furniture and the doors.
export const SURF = /* glsl */ `
uniform highp sampler2DArray uCol, uNor; uniform vec4 uGain[64];
vec4 surface(vec3 p, vec3 gn0, vec2 uv, vec4 mt, vec4 tint, float dirt) {
  vec3 dx = dFdx(p), dy = dFdy(p), gn = normalize(gn0); if (dot(gn, uCam - p) < 0.) gn = -gn; vec2 ux = dFdx(uv), uy = dFdy(uv); float lay = floor(mt.x + .5);
  vec4 c = texture(uCol, vec3(uv, lay)), nt = texture(uNor, vec3(uv, lay)); vec2 q = vec2(nt.r, nt.a) * 2. - 1.;
  vec3 t = dx * uy.y - dy * ux.y, b = dy * ux.x - dx * uy.x; float inv = inversesqrt(max(max(dot(t, t), dot(b, b)), 1e-20)); vec3 n = normalize(gn * sqrt(max(.1, 1. - dot(q, q))) + (t * q.x + b * q.y) * inv * (ux.x * uy.y - ux.y * uy.x < 0. ? -1. : 1.));
  vec4 gk = uGain[int(lay)]; vec3 a = c.rgb * gk.rgb; a = mix(a, vec3(dot(a, vec3(.3, .59, .11))), gk.w) * tint.rgb * tint.rgb * 1.02; float rough = clamp(c.a * mt.y * 1.275, .06, 1.), metal = mt.z, ao = tint.a;
  vec2 w = abs(gn.y) > .7 ? p.xz : vec2(p.x + p.z, p.y); float m1 = texture(uNoise, w * .031).r, m2 = texture(uNoise, w * vec2(.23, abs(gn.y) > .7 ? .23 : .045)).r;
  a *= dirt > .01 ? .82 + .36 * m1 : .95 + .1 * m1; // no wall is one even colour, but rooms are kept clean
  if (dirt > .01) { float up = p.y - textureLod(uHgt, p.xz / uSize + .5, 0.).r, fl = smoothstep(.5, .8, gn.y), g = dirt * clamp(smoothstep(1.5, -.1, up + (m2 - .5) * 1.6) * .75 * (1. - fl) + smoothstep(.5, .85, m2) * .42 + fl * (smoothstep(.52, .7, m1) * .9 + smoothstep(.35, .2, m1) * .4), 0., 1.); a = mix(a, a * vec3(.42, .39, .35), g); rough = mix(rough, .95, g); }
  if (mt.w > 1.5) return vec4(a * (mt.w > 2.5 ? 5. : 1.6) * vec3(1., .9, .72), 1.);
  if (mt.w > .5) { rough = .05; a = tint.rgb * tint.rgb * .3; metal = 0.; n = normalize(gn + (vec3(m1, m2, m1 * m2) - .5) * .03); }
  return vec4(shine(p, n, gn, a, rough, metal, ao), 1.);
}
`
const VERT = /* glsl */ `
in vec4 aN, aM, aT; in vec2 aU; out vec3 vP; out vec3 vN; out vec2 vU; flat out vec4 vM; out vec4 vT; out float vD;
void main() { vP = position; vN = aN.xyz; vD = max(0., aN.w); vU = aU / 1024.; vM = vec4(aM.x, aM.y / 255., aM.z / 255., aM.w); vT = aT; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }
`
const FRAG = /* glsl */ `
precision highp float; ${LIGHT} ${SURF}
in vec3 vP; in vec3 vN; in vec2 vU; flat in vec4 vM; in vec4 vT; in float vD; out vec4 o;
void main() { vec4 c = surface(vP, vN, vU, vM, vT, vD); o = vec4(haze(c.rgb, vP), 1.); }
`
// The gain table goes into the shader itself: as a list of numbers sent every frame it was the dearest single call
export const gains = (S, src) => src.replace('uniform vec4 uGain[64];', 'const vec4 uGain[64] = vec4[64](' + S.gain.map(g => `vec4(${g.toArray().map(v => v.toFixed(3)).join(', ')})`).join(', ') + ');')
export function surfUniforms(S) { return Object.assign({ uCol: { value: S.col }, uNor: { value: S.nor } }, U) }
export const DEPTH = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide })
// The same for my many-piece meshes: three's own material would look for the tables of its batched mesh.
export const DEPTHM = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, colorWrite: false, side: THREE.DoubleSide, vertexShader: 'void main() { gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }', fragmentShader: 'void main() {}' })
// One draw call for many pieces of one buffer (the way three.js draws a batched mesh, without its own bookkeeping).
export function Multi(g, mat, n) { const m = new THREE.Mesh(g, mat); m.isBatchedMesh = true; m._multiDrawStarts = new Int32Array(n); m._multiDrawCounts = new Int32Array(n); m._multiDrawCount = 0; m._multiDrawInstances = m._colorsTexture = m._matricesTexture = m._indirectTexture = null; m.frustumCulled = false; m.matrixAutoUpdate = false; return m }
export class Static {
  constructor(S, geo, chunks) {
    const g = new THREE.BufferGeometry(), n = geo.nv, A = (k, a, size, norm) => g.setAttribute(k, new THREE.BufferAttribute(a, size, norm))
    A('position', geo.f.slice(0, n * 3), 3); A('aN', geo.i8.slice(0, n * 4), 4, true); A('aU', geo.s.slice(0, n * 2), 2); A('aM', geo.m.slice(0, n * 4), 4); A('aT', geo.b.slice(0, n * 4), 4, true); g.setIndex(new THREE.BufferAttribute(geo.idx.slice(0, geo.ni), 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4)
    for (const k in g.attributes) g.attributes[k].onUpload(function () { this.array = null }); g.index.onUpload(function () { this.array = new Uint32Array(1) })
    this.geometry = g; this.tris = geo.ni / 3; this.bytes = n * 28 + geo.ni * 4; this.material = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: surfUniforms(S), vertexShader: VERT, fragmentShader: gains(S, FRAG) }); this.chunks = chunks
    this.mesh = this.multi(this.material, chunks.length); this.shadow = this.multi(DEPTHM, chunks.length)
    chunks.forEach(c => { c.x = (c.lo[0] + c.hi[0]) / 2; c.y = (c.lo[1] + c.hi[1]) / 2; c.z = (c.lo[2] + c.hi[2]) / 2; c.r = Math.hypot(c.hi[0] - c.lo[0], c.hi[1] - c.lo[1], c.hi[2] - c.lo[2]) / 2; c.d = 0 }); this.list = []; this.keep = chunks.slice()
  }
  multi(mat, n) { return Multi(this.geometry, mat, n) }
  // Which pieces does this view need? pick(chunk, distance) says yes or no; planes: the six sides of the view.
  cull(m, planes, cx, cy, cz, pick, sort) { return cull(this.chunks, this.list, m, planes, cx, cy, cz, pick, sort) }
}
// How far the chunk being asked about is. Handed over in a typed array, since a number given to a callback becomes garbage.
export const AT = new Float64Array(1)
export function cull(chunks, L, m, planes, cx, cy, cz, pick, sort) {
    let n = 0; for (const c of chunks) {
      const dx = Math.max(c.lo[0] - cx, 0, cx - c.hi[0]), dy = Math.max(c.lo[1] - cy, 0, cy - c.hi[1]), dz = Math.max(c.lo[2] - cz, 0, cz - c.hi[2]), d = Math.sqrt(dx * dx + dy * dy + dz * dz); AT[0] = d; if (!pick(c)) continue
      let out = false; for (let i = 0; i < 6; i++) { const p = planes[i], a = p.normal; if (a.x * (a.x > 0 ? c.hi[0] : c.lo[0]) + a.y * (a.y > 0 ? c.hi[1] : c.lo[1]) + a.z * (a.z > 0 ? c.hi[2] : c.lo[2]) + p.constant < 0) { out = true; break } } if (out) continue
      c.d = d; L[n++] = c
    }
    if (sort) for (let i = 1; i < n; i++) { const c = L[i]; let j = i - 1; while (j >= 0 && L[j].d > c.d) { L[j + 1] = L[j]; j-- } L[j + 1] = c }
    let t = 0; for (let i = 0; i < n; i++) { m._multiDrawStarts[i] = L[i].start * 4; m._multiDrawCounts[i] = L[i].count; t += L[i].count } m._multiDrawCount = n; m.visible = n > 0; return t / 3
}
