// Draws everybody in one go. All bodies and all pieces of gear lie in one buffer; each picture gets a list of pieces to draw (`List`),
// one for the eyes and a coarser one for the sun's shadows. The bones of a person are one row of a small picture (`uRows`).
import * as THREE from 'three'
import { lit } from '../env/light.js'
export const ROWS = 64, COLS = 80, KIT = 66 // columns: 66 for the bones, then what he wears
const MAX = 1024
class List {
  constructor() { this.starts = new Int32Array(MAX); this.counts = new Int32Array(MAX); this.n = 0; this.ids = new Uint32Array(MAX); this.tex = new THREE.DataTexture(this.ids, 32, 32, THREE.RedIntegerFormat, THREE.UnsignedIntType); this.tex.needsUpdate = true; this.tris = 0; this.dirty = false }
  clear() { this.n = 0; this.tris = 0 }
  add(row, piece) { if (!piece || !piece[1] || this.n >= MAX) return; const i = this.n++; this.starts[i] = piece[0] * 4; this.counts[i] = piece[1]; if (this.ids[i] !== row) { this.ids[i] = row; this.dirty = true } this.tris += piece[1] / 3 }
  done() { if (this.dirty) { this.tex.needsUpdate = true; this.dirty = false } }
}
// three.js draws anything that says it is a BatchedMesh with one multi-draw call; this one shares its points between pieces and levels.
export class Batch extends THREE.Mesh {
  constructor(geo, mat, depth) {
    super(geo, mat); this.isBatchedMesh = true; if (depth) this.customDepthMaterial = depth; this.frustumCulled = false; this.castShadow = !!depth; this.receiveShadow = true; this.eyes = new List(); this.sun = new List(); this._colorsTexture = null
    this.mats = new Float32Array(16 * 16 * 4); this._matricesTexture = new THREE.DataTexture(this.mats, 16, 16, THREE.RGBAFormat, THREE.FloatType); this._matricesTexture.needsUpdate = true; this.use(this.eyes)
  }
  use(l) { this._multiDrawStarts = l.starts; this._multiDrawCounts = l.counts; this._multiDrawCount = l.n; this._indirectTexture = l.tex }
  // Where this person stands, turned round the upright axis.
  put(row, x, y, z, yaw, k = 1) { const m = this.mats, o = row * 16, c = Math.cos(yaw) * k, s = Math.sin(yaw) * k; m[o] = c; m[o + 1] = 0; m[o + 2] = -s; m[o + 3] = 0; m[o + 4] = 0; m[o + 5] = k; m[o + 6] = 0; m[o + 7] = 0; m[o + 8] = s; m[o + 9] = 0; m[o + 10] = c; m[o + 11] = 0; m[o + 12] = x; m[o + 13] = y; m[o + 14] = z; m[o + 15] = 1 }
  // The island draws its shadow map as an ordinary pass with the sun's straight camera: that one gets the short list, which also holds the people behind you.
  onBeforeRender(r, s, camera) { this.use(camera.isOrthographicCamera ? this.sun : this.eyes) }
  onBeforeShadow() { this.use(this.sun) }
}
const VERT = /* glsl */`
uniform highp sampler2D uRows; attribute vec4 aBone; attribute vec4 aWeight; attribute vec4 aCurl;
mat4 bone_(int r, float b) { int c = int(b + .5) * 3; vec4 x = texelFetch(uRows, ivec2(c, r), 0), y = texelFetch(uRows, ivec2(c + 1, r), 0), z = texelFetch(uRows, ivec2(c + 2, r), 0); return mat4(x.x, y.x, z.x, 0., x.y, y.y, z.y, 0., x.z, y.z, z.z, 0., x.w, y.w, z.w, 1.); }
mat4 skin_(int r) { mat4 m = bone_(r, aBone.x) * aWeight.x; if (aWeight.y > 0.) m += bone_(r, aBone.y) * aWeight.y; if (aWeight.z > 0.) m += bone_(r, aBone.z) * aWeight.z; if (aWeight.w > 0.) m += bone_(r, aBone.w) * aWeight.w; return m; }
vec3 at_(int r) { vec4 h = texelFetch(uRows, ivec2(${KIT + 8}, r), 0); return position * POS + aCurl.xyz * CURL * (position.x > 0. ? h.x : h.y); }
`
const FRAG = /* glsl */`
uniform highp sampler2D uRows; uniform mediump sampler2DArray uCol, uNor, uCamo; varying vec2 vU; varying vec3 vRest, vRn; varying float vAo; flat varying int vRow;
vec4 kit_(int i) { return texelFetch(uRows, ivec2(${KIT} + i, vRow), 0); }
vec3 camo_(float o, float l) { vec3 n = abs(vRn), p = vRest / .62 + o * vec3(.37, .21, .43); n *= n; n *= n; n *= n; n /= n.x + n.y + n.z; vec2 s = step(0., vRn.xz) * vec2(.31, .47); vec3 c = vec3(0.); vec2 a = vec2(p.z + s.x, -p.y), b = p.xz, d = vec2(p.x + s.y, -p.y), ax = dFdx(a), ay = dFdy(a), bx = dFdx(b), by = dFdy(b), dx = dFdx(d), dy = dFdy(d);
  if (n.x > .04) c += textureGrad(uCamo, vec3(a, l), ax, ay).rgb * n.x; if (n.y > .04) c += textureGrad(uCamo, vec3(b, l), bx, by).rgb * n.y; if (n.z > .04) c += textureGrad(uCamo, vec3(d, l), dx, dy).rgb * n.z; return mix(vec3(dot(c, vec3(.3, .55, .15))), c, .9) * 1.12 + .008; }
float skinK = 0., clothK = 0.;
// Pictures hold grey cloth, leather and plastic; the colours come from what the person wears.
void wear_(inout vec3 al, inout float ro) {
  vec2 u = vU; vec4 E = kit_(6), F = kit_(7); float gear = u.x > .5 && u.y > .5 && !(u.x > .75 && u.y < .75) ? 1. : 0.; vec3 G = al * 3.133; float l0 = kit_(7).y;
  // the picture has its folds painted in with pale ridges: deepen the creases, take most of the light off the ridges (and see nn below: full folds look like satin)
  if (u.x > .5 && u.y < .75) { float soft = dot(textureLod(uCol, vec3(u, l0), 5.).rgb, vec3(.333)) + .004, k = (dot(al, vec3(.333)) + .004) / soft; k = (k > 1. ? 1. + (k - 1.) * .3 : pow(k, 1.9)) / k; G *= k; }
  if (u.x > .5) { vec4 k; if (u.y < .5) k = vec4(0., 0., 0., 1.); else if (u.y < .75) { if (u.x < .75 && u.y > .625) return; k = u.x < .75 ? kit_(5) : kit_(3); } else if (u.y < .875) return; else if (u.x < .75) k = kit_(0); else if (u.x < .875) k = kit_(4); else if (u.y > .907) k = kit_(1); else if (u.x > .971) k = vec4(.05, .05, .05, 0.); else return; al = min(G * (k.w > .5 ? camo_(gear, F.z) : k.rgb), .92); if (u.y < .75) { clothK = 1.; ro = max(ro, .88); } return; }
  float g = clamp((abs(vRest.x) - E.z + .042) * 140., 0., 1.); skinK = 1. - g; if (u.y > .5 && g > 0.) { al = mix(al, G * kit_(2).rgb, g); return; }
  al *= kit_(9).rgb; { float L = dot(al, vec3(.3, .55, .15)); al = mix(vec3(L), al, .9) * mix(.96, .7, smoothstep(.06, .42, L)); }
  if (E.w < .5 || (u.y > .5 && vRest.y < F.x)) return; vec2 e = vec2(vRest.x, vRest.y - E.x); bool front = vRest.z > E.y - .05;
  if (E.w > 1.5) { float m = smoothstep(-.35, .5, sin(e.x * 41. + e.y * 62. + 2.2 * sin(e.y * 33. + e.x * 17.))) * .5 + .38; al = mix(al, camo_(0., F.z) * .55 + al * .12, m); ro = .74; return; }
  float h = front ? clamp((1. - length(vec2(e.x / .064, (e.y + .002) / .0205))) * 9., 0., 1.) : 0., r = .75 + .25 * sin(u.x * 6430.) * sin(u.y * 5800.); al = mix(kit_(9).w > .5 ? vec3(.0072, .0072, .0084) * r : camo_(.3, F.z) * .5 * r, al, h); ro = mix(.95, ro, h);
}
float rag_(vec3 p) { return sin(p.x + 1.7 * sin(p.y * 1.3 + p.z)) * sin(p.y * 1.1 + 1.3 * sin(p.z * 1.7 - p.x)) * sin(p.z * 1.2 + p.y * .6); }
`
const swap = (s, a, b) => { if (!s.includes(a)) throw new Error('people shader: ' + a); return s.replace(a, b) }
// uni: { uRows, uCol, uNor, uCamo }. cut: hair, brows and lashes, with holes.
export function materials(uni, meta, cut) {
  const defs = { POS: meta.pos.toFixed(4), CURL: meta.curl.toFixed(4) }
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, side: cut ? THREE.DoubleSide : THREE.FrontSide }); m.defines = { ...m.defines, ...defs }; if (cut) m.defines.CUT_ = 1
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, uni)
    s.vertexShader = swap(swap(swap(s.vertexShader, '#include <common>', '#include <common>\n' + VERT + 'varying vec2 vU; varying vec3 vRest, vRn; varying float vAo; flat varying int vRow;'), '#include <beginnormal_vertex>', 'int row_ = int(getIndirectIndex(gl_DrawID) + .5); mat4 sk_ = skin_(row_); vec3 objectNormal = normalize(mat3(sk_) * normal); vU = uv; vRn = normal; vAo = aCurl.w; vRow = row_;'), '#include <begin_vertex>', 'vRest = position * POS; vec3 transformed = (sk_ * vec4(at_(row_), 1.)).xyz;')
    let f = swap(s.fragmentShader, '#include <common>', '#include <common>\n' + FRAG)
    f = swap(f, '#include <map_fragment>', `float l_ = kit_(7).y; vec4 c_ = texture(uCol, vec3(vU, l_)); vec3 al_ = c_.rgb; float ro_ = c_.a;
#ifdef CUT_
  if (vU.x > .625 && vU.x < .875 && vU.y > .75 && vU.y < .875) { if (c_.a < .3) discard; al_ = mix(textureLod(uCol, vec3(.389, .251, l_), 5.).rgb * .62, max(al_, vec3(.004)), smoothstep(.1, vU.x < .75 ? .95 : .7, c_.a)); } else if (c_.a < .42) discard; ro_ = .62;
#else
  wear_(al_, ro_);
  { float px_ = length(fwidth(vRest)); // metres a pixel: threads and pores only where they can be seen
    if (clothK > 0.) { float n_ = 1. - smoothstep(.0004, .0014, px_); if (n_ > 0.) { vec3 t_ = vRest * 2300.; al_ *= 1. + n_ * .16 * (sin(t_.x + t_.z) * sin(t_.y) ); } }
    if (skinK > 0.) { al_ = mix(al_, vec3(dot(al_, vec3(.3, .55, .15))), .16 * skinK); float n_ = 1. - smoothstep(.0007, .0026, px_), big_ = rag_(vRest * 62.), fine_ = rag_(vRest * 830.) + .6 * rag_(vRest.yzx * 1370.); al_ *= mix(vec3(1.), vec3(1.01, .975, .97), clamp(big_ * 1.6, 0., 1.) * skinK) * (1. + .1 * n_ * fine_ * skinK); ro_ = mix(ro_, clamp(ro_ * .55 + .42 + .1 * n_ * fine_, .52, .95), skinK); } }
  for (int i = 0; i < 3; i++) { vec4 w = kit_(10 + i); if (w.w > 0.) { vec3 q = vRest - w.xyz; if (q.y < 0.) q.y *= .55; float d = length(q) / w.w + rag_(vRest * 95.) * .22 + rag_(vRest * 38.) * .3, k = smoothstep(1.05, .7, d); al_ = mix(al_, mix(vec3(.115, .0035, .003), vec3(.045, .0014, .001), smoothstep(.75, .1, d)), k * .92); ro_ = mix(ro_, .5, k * .85); } }
#endif
  diffuseColor.rgb = al_ * (1. + 1.05 * exp(al_ * -8.)) + .004;`) // dark cloth is never as dark as its picture: people must be seen in the shade
    f = swap(f, '#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(ro_, .08, 1.);')
    f = swap(f, '#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n  { float k_ = 1. - .62 * clothK - .35 * skinK; material.specularColor *= k_; material.specularColorBlended *= k_; }')
    f = swap(f, '#include <normal_fragment_maps>', cut ? '' : `{ vec2 nn = texture(uNor, vec3(vU, l_)).ra * 2. - 1.; nn *= 1. - .5 * clothK - .35 * skinK; vec3 P_ = -vViewPosition, dx = dFdx(P_), dy = dFdy(P_); vec2 ux = dFdx(vU), uy = dFdy(vU); vec3 px = cross(dy, normal), py = cross(normal, dx), T = px * ux.x + py * uy.x, B = px * ux.y + py * uy.y; float q = max(dot(T, T), dot(B, B)); if (q > 0.) { float s = inversesqrt(q); normal = normalize(T * s * nn.x - B * s * nn.y + normal * sqrt(max(.05, 1. - dot(nn, nn)))); } }`)
    f = swap(f, '#include <aomap_fragment>', '{ float a_ = .5 + .5 * vAo, rim_ = pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 3.); reflectedLight.indirectDiffuse *= a_ * (1.15 + 1.2 * rim_ * (1. - .5 * clothK)) * mix(vec3(1.), vec3(1.03, 1., .985), skinK); reflectedLight.indirectSpecular *= a_ * a_; reflectedLight.directDiffuse *= .55 + .45 * vAo; reflectedLight.directSpecular *= .3 + .7 * vAo; }')
    s.fragmentShader = f; if (THREE.MeshStandardMaterial.prototype.onBeforeCompile === lit) lit(s) // on the island: its sun, sky, shadows and haze
  }
  m.customProgramCacheKey = () => 'people' + (cut ? 1 : 0)
  if (cut) return { m }
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); d.defines = { ...d.defines, ...defs }
  d.onBeforeCompile = s => { s.uniforms.uRows = uni.uRows; s.vertexShader = swap(swap(s.vertexShader, '#include <common>', '#include <common>\n' + VERT), '#include <begin_vertex>', 'int row_ = int(getIndirectIndex(gl_DrawID) + .5); vec3 transformed = (skin_(row_) * vec4(at_(row_), 1.)).xyz;') }
  d.customProgramCacheKey = () => 'people-depth'
  return { m, d }
}
// The sleeves came out puffed up. Pull them towards the arm, less at the shoulder and nothing at the wrist where the glove begins. Once, while loading, the same for every detail level.
function tailor(J, P, idx, skin, weight) {
  const done = new Uint8Array(J.n), U = J.pos / 32767, ARM = [[7, 8, 7, 8], [8, 9, 8, 8], [11, 12, 11, 12], [12, 13, 12, 12]], sm = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x) }
  for (const k in J.models) { const M = J.models[k], joint = M.J, seg = ARM.map(([a, b]) => { const A = joint[a], B = joint[b], d = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], l = Math.hypot(...d); return { A, d: d.map(v => v / l), l } })
    for (const g in M.groups) for (const [from, count] of M.groups[g]) for (let i = from; i < from + count; i++) {
      const v = idx[i]; if (done[v]) continue; done[v] = 1; let up = 0, lo = 0, side = 0
      for (let j = 0; j < 4; j++) { const b = skin[v * 4 + j], w = weight[v * 4 + j] / 255; if (b === 7 || b === 11) up += w; else if (b === 8 || b === 12) lo += w; else continue; side = b > 10 ? 2 : 0 }
      if (up + lo < .15) continue; const q = lo > up ? side + 1 : side, S = seg[q], o = v * 4, x = P[o] * U, y = P[o + 1] * U, z = P[o + 2] * U, dx = x - S.A[0], dy = y - S.A[1], dz = z - S.A[2], t = dx * S.d[0] + dy * S.d[1] + dz * S.d[2], along = t / S.l
      const rx = dx - S.d[0] * t, ry = dy - S.d[1] * t, rz = dz - S.d[2] * t, rad = Math.hypot(rx, ry, rz); if (rad < .03) continue
      const much = (lo > up ? .17 * (1 - sm(.62, .95, along)) : .17 * sm(-.25, .2, along)) * Math.min(1, (up + lo) * 1.2), f = Math.max(1 - much, .034 / rad)
      P[o] = Math.round((S.A[0] + S.d[0] * t + rx * f) / U); P[o + 1] = Math.round((S.A[1] + S.d[1] * t + ry * f) / U); P[o + 2] = Math.round((S.A[2] + S.d[2] * t + rz * f) / U)
    } }
}
export function geometry(J, buf) {
  tailor(J, new Int16Array(buf, J.at.position, J.n * 4), new Uint32Array(buf, J.at.index, J.ni), new Uint8Array(buf, J.at.skin, J.n * 4), new Uint8Array(buf, J.at.weight, J.n * 4))
  const g = new THREE.BufferGeometry(), a = J.at, n = J.n
  g.setAttribute('position', new THREE.BufferAttribute(new Int16Array(buf, a.position, n * 4), 4, true)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(buf, a.normal, n * 4), 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(buf, a.uv, n * 2), 2, true))
  g.setAttribute('aBone', new THREE.BufferAttribute(new Uint8Array(buf, a.skin, n * 4), 4)); g.setAttribute('aWeight', new THREE.BufferAttribute(new Uint8Array(buf, a.weight, n * 4), 4, true)); g.setAttribute('aCurl', new THREE.BufferAttribute(new Int8Array(buf, a.curl, n * 4), 4, true))
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(buf, a.index, J.ni), 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); g.boundingBox = new THREE.Box3(new THREE.Vector3(-1e5, -1e5, -1e5), new THREE.Vector3(1e5, 1e5, 1e5)); return g
}
// Seven compressed pictures of the same size on top of each other, so one material does for everybody.
export function stack(list, r) {
  const a = list[0], L = a.mipmaps.map((m, l) => { const n = m.data.byteLength, d = new Uint8Array(n * list.length); list.forEach((t, i) => { const q = t.mipmaps[l].data; d.set(new Uint8Array(q.buffer, q.byteOffset, q.byteLength), n * i) }); return { data: d, width: m.width, height: m.height, depth: list.length } })
  const t = new THREE.CompressedArrayTexture(L, a.image.width, a.image.height, list.length, a.format, a.type); t.colorSpace = a.colorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = Math.min(4, r.capabilities.getMaxAnisotropy()); t.needsUpdate = true; t.bytes = L.reduce((q, m) => q + m.data.byteLength, 0); for (const q of list) q.dispose(); return t
}
