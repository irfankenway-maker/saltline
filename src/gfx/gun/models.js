// Shapes, pictures and materials of the guns, the hands and the small things in them. Everything is lit by the scene: these are MeshStandardMaterials with our packed pictures put in.
// Metres: x right, y up, the barrel points to -z, the origin sits at the back of the receiver on the line of the barrel.
import * as THREE from 'three'
import { ktx2, ktx2Done } from '../env/ktx2.js'
import { trim, PART } from './irons.js'
import { LOOK, outfit } from './looks.js'
import { statsOf } from '../../combat/index.js'
import { lit } from '../env/light.js'
const url = p => new URL(p, typeof document === 'undefined' ? 'http://localhost/' : document.baseURI).href
// Which model stands for which gun, and what it wears. sight and muzzle follow the gun's own numbers.
export const MODEL = {
  kestrel: { base: 'carbine', grip: 'upright' }, drovna: { base: 'varga' }, tarn: { base: 'falk41', grip: 'slant', paint: 'sand' },
  wicket: { base: 'smg', grip: 'upright' }, tern: { base: 'falk5' }, sprat: { base: 'falk7' },
  marram: { base: 'shotgun' }, pip: { base: 'pistol' }, dray: { base: 'heavy' }, bulwark: { base: 'bulwark' }, harrier: { base: 'halberd', grip: 'slant' }, fathom: { base: 'fathom' }, curlew: { base: 'curlew' },
  heron: { base: 'bullpup' }, corvid: { base: 'remora', grip: 'upright' }, gannet: { base: 'battle', grip: 'slant' }, petrel: { base: 'singa' }, shingle: { base: 'auto12' }, midge: { base: 'wasp' }, maul: { base: 'maul' },
}
export const add = (id, m) => { MODEL[id] = m }
const SIGHT = { iron: 'iron', dot: 'dot', holo: 'holo', mini: 'mini', scope: 'dot' }
export function fitOf(id, rarity) { const m = MODEL[id] || MODEL.kestrel, s = statsOf(id, rarity); return outfit(m.base, { sight: SIGHT[s.sight], muzzle: s.sup ? 'can' : 'none', grip: m.grip, lamp: rarity > 2 && s.kind !== 'pistol' ? 'on' : 'none', laser: 'none', paint: m.paint, glow: m.glow }) }

// Env's light goes into our materials too. The little test page has lamps of its own and turns this off.
export const light = { patch: lit }
const F = { value: 1 }, SKY = { value: 1 }, SEE = { value: new THREE.Vector4(0, 0, 0, 0) }
// uF: the hands have a field of view of their own. uSky: how much open sky is over you, so a gun does not shine in a cellar.
// uClear: while you aim, your own flash stays out of the middle of the picture (from, to: how far from the middle, as a slope; how much).
export const held = { uF: F, uSky: SKY, uSee: SEE, uClear: { value: new THREE.Vector3(.06, .1, 0) } }
const HELD_VERT = `#include <project_vertex>
  { vec4 P = projectionMatrix * mvPosition; P.x = projectionMatrix[0][0] * uF * mvPosition.x + projectionMatrix[2][0] * mvPosition.z; P.y = projectionMatrix[1][1] * uF * mvPosition.y + projectionMatrix[2][1] * mvPosition.z;
    float w = -mvPosition.z, z = (6.012 * w - .144) / 5.988; gl_Position = vec4(P.xy, .5 * (z + w) - w, w); }`
const NORMAL = `{ vec2 nn = texture2D(uNor, vU).ra * 2. - 1.; vec3 dx = dFdx(vViewPosition), dy = dFdy(vViewPosition), px = cross(dy, normal), py = cross(normal, dx); vec2 ux = dFdx(vU), uy = dFdy(vU); vec3 T = px * ux.x + py * uy.x, B = px * ux.y + py * uy.y; float m = max(dot(T, T), dot(B, B)); if (m > 0.) { m = inversesqrt(m); normal = normalize(normal + (T * nn.x + B * nn.y) * m * uBump); } }`
// One curve smaller than a pixel shines softly instead of sparkling.
const CALM = `{ vec3 nx = dFdx(normal), ny = dFdy(normal); float r4 = roughnessFactor * roughnessFactor; r4 *= r4; roughnessFactor = sqrt(sqrt(min(1., r4 + min(.18, .5 * (dot(nx, nx) + dot(ny, ny)))))); }`
export function material(tex, { hand = false, paint = null, see = false, skin = false, tone = 1 } = {}) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1 }), U = { uCol: { value: tex.col }, uNor: { value: tex.nor }, uPaint: { value: new THREE.Vector4(...(paint || [0, 0, 0, 0])) }, uBump: { value: 1 }, uTone: { value: tone }, ...held }
  m.userData.uniforms = U
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U)
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute float aAo; attribute vec4 aMat; ${skin ? 'attribute vec3 aTint; varying vec3 vTi; varying float vLa;' : ''} varying vec2 vU; varying float vAo; varying vec2 vMt; uniform float uF; ${see ? 'varying vec3 vSee;' : ''}`)
      .replace('#include <uv_vertex>', `#include <uv_vertex>
      vU = uv; vAo = 1. - clamp(aAo, 0., 1.); vMt = ${skin ? 'vec2(aMat.z / 255., aMat.y / 127.); vTi = aTint * aTint; vLa = aMat.x' : 'vec2(aMat.z / 255., 1.)'};`)
      .replace('#include <project_vertex>', (hand ? HELD_VERT : '#include <project_vertex>') + (see ? ' vSee = mvPosition.xyz;' : ''))
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vU; varying float vAo; varying vec2 vMt; ${skin ? '' : 'uniform sampler2D uCol, uNor;'} uniform float uBump, uSky, uTone; uniform vec4 uPaint; ${skin ? 'precision highp sampler2DArray; uniform sampler2DArray uCol, uNor; varying vec3 vTi; varying float vLa;' : ''} ${see ? 'uniform vec4 uSee; varying vec3 vSee;' : ''}`)
      .replace('#include <map_fragment>', `${see ? 'if (uSee.w > 0.) { vec2 q = vSee.xy * (uSee.z / vSee.z) - uSee.xy; if (dot(q, q) < uSee.w * uSee.w) discard; }' : ''}
      ${skin ? 'vec3 tuv = vec3(vU, floor((vLa - 22.) * .5 + .5)); vec4 gT = texture(uCol, tuv); diffuseColor.rgb = gT.rgb * vTi * uTone * 1.45;' : 'vec4 gT = texture2D(uCol, vU); diffuseColor.rgb = gT.rgb * uTone;'}
      float gMe = vMt.x; if (uPaint.a > 0.) { float L = dot(diffuseColor.rgb, vec3(.3, .55, .15)), k = uPaint.a * smoothstep(.0165, .0205, L) * (1. - smoothstep(.07, .16, L)); diffuseColor.rgb = mix(diffuseColor.rgb, uPaint.rgb * clamp(L / .029, .35, 1.9), k); gMe *= 1. - .75 * k; }`)
      .replace('#include <roughnessmap_fragment>', skin ? 'float roughnessFactor = clamp(gT.a * vMt.y * 1.1 + .16, .58, 1.);' : 'float roughnessFactor = clamp(gT.a * vMt.y, .09, 1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gMe;')
      .replace('#include <normal_fragment_maps>', (skin ? NORMAL.replace('texture2D(uNor, vU)', 'texture(uNor, tuv)') : NORMAL) + CALM)
      .replace('#include <aomap_fragment>', `{ float a = vAo * ${hand && !light.patch ? 'uSky' : '1.'}; reflectedLight.indirectDiffuse *= a; reflectedLight.indirectSpecular *= clamp(a * 1.15, 0., 1.);
        ${hand && light.patch ? 'float up = reflect(-normalize(uCam - eP), eN).y; reflectedLight.indirectSpecular *= .16 + .5 * smoothstep(-.1, .85, up);' : ''} }`) // your own head and shoulders keep much of the sky off your hands
    if (hand) s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', `{ IncidentLight f; f.direction = normalize(vec3(-.55, .7, .5)); f.color = vec3(.95, .98, 1.) * ${light.patch ? '1.7' : '.62'} * uSky; f.visible = true; RE_Direct(f, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight); }
      #include <lights_fragment_end>`) // a soft light over your shoulder, so a black gun keeps its shapes in the shade
    light.patch?.(s)
    // Half a metre from your eye there is no haze and no storm to see, and the near shadow map always covers you: two looks into it instead of up to fifteen.
    if (hand && light.patch) s.fragmentShader = s.fragmentShader.replace('sunAt(eP, eN)', 'heldSun(eP + eN * .035)').replace('outgoingLight = haze(outgoingLight, eP);', '').replace('void main() {', `float heldSun(vec3 p) { vec3 q = (uMN * vec4(p, 1.)).xyz; float t = uShK.x * .6; return .5 * (texture(uShN, q + vec3(t, t * .5, 0.)) + texture(uShN, q - vec3(t, t * .5, 0.))); }
void main() {`)
  }
  m.customProgramCacheKey = () => 'gun' + (light.patch ? 'e' : '') + (hand ? 'h' : '') + (see ? 's' : '') + (skin ? 'k' : ''); return m
}
// Cloth and skin of the gloves: four surfaces in a strip, colour above and roughness below.
async function strip(renderer) {
  const S = 512, read = async p => { const b = await createImageBitmap(await (await fetch(url(p))).blob()), c = new OffscreenCanvas(b.width, b.height).getContext('2d', { willReadFrequently: true }); c.drawImage(b, 0, 0); b.close(); return new Uint8Array(c.getImageData(0, 0, c.canvas.width, c.canvas.height).data.buffer) }
  const [a, n] = await Promise.all([read('tex/gun-cloth.col.jpg'), read('tex/gun-cloth.nor.jpg')]), N = S * S * 4 * 4, col = a.slice(0, N), nor = new Uint8Array(N)
  for (let i = 0; i < N; i += 4) { col[i + 3] = a[N + i]; nor[i] = n[i]; nor[i + 3] = n[i + 1]; nor[i + 1] = nor[i + 2] = 255 }
  return Object.fromEntries([['col', col], ['nor', nor]].map(([k, d]) => { const t = new THREE.DataArrayTexture(d, S, S, 4); t.format = THREE.RGBAFormat; t.colorSpace = k === 'col' ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.generateMipmaps = true; t.needsUpdate = true; renderer.initTexture(t); return [k, t] }))
}
// Everything loaded, once for the whole page.
export class Store {
  constructor(renderer) { this.r = renderer; this.geos = {}; this.tex = {}; this.mats = {}; this.bytes = 0 }
  async load(on = () => {}) {
    let n = 0; const pics = [...new Set(Object.values(Store.all ? Object.fromEntries(Object.keys(LOOK).map(k => [k, { base: k }])) : MODEL).flatMap(m => outfit(m.base, { sight: 'dot' }).parts.concat(outfit(m.base, { sight: 'holo', laser: 'on', muzzle: 'can' }).parts, outfit(m.base, { sight: 'iron' }).parts, outfit(m.base, { sight: 'mini' }).parts).map(p => p.pic)).concat('gear', 'shotgun', 'marks'))], all = 3 + pics.length * 2, step = x => { on(Math.min(1, ++n / all)); return x }
    const k2 = ktx2(this.r)
    const get = async (k, e) => { const t = await k2.loadAsync(url(`tex/gun-${k}.${e}.ktx2`)); t.colorSpace = e === 'col' ? THREE.SRGBColorSpace : THREE.NoColorSpace; if (e === 'nor' && t.mipmaps.length > 11) { t.mipmaps.shift(); t.image = { ...t.image, width: t.mipmaps[0].width, height: t.mipmaps[0].height } } t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; this.r.initTexture(t); this.bytes += t.mipmaps.reduce((s, m) => s + m.data.byteLength, 0); (this.tex[k] ||= {})[e] = t; step() }
    const [J, B, cloth] = await Promise.all([fetch(url('data/guns/guns.json')).then(r => r.json()).then(step), fetch(url('data/guns/guns.bin')).then(r => r.arrayBuffer()).then(step), strip(this.r).then(step), ...pics.flatMap(k => [get(k, 'col'), get(k, 'nor')])])
    ktx2Done(); this.J = J; this.buf = B; this.tex.cloth = cloth; this.bytes += 512 * 512 * 16 * 2 * 4 / 3; return this
  }
  pair(k) { const t = this.tex[k]; return [t.col, t.nor] }
  geo(k) {
    if (this.geos[k]) return this.geos[k]
    const e = this.J.mesh[PART[k] || k], b = this.buf, g = new THREE.BufferGeometry(), raw = new Int16Array(b, e.p[0], e.n * 3), p = new Float32Array(e.n * 3), s = e.p[1]; for (let i = 0; i < p.length; i++) p[i] = raw[i] * s
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); const N = new THREE.InterleavedBuffer(new Int8Array(b, e.nrm, e.n * 4), 4); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(N, 3, 0, true)); g.setAttribute('aAo', new THREE.InterleavedBufferAttribute(N, 1, 3, true))
    if (e.u[1]) { const r = new Int16Array(b, e.u[0], e.n * 2), u = new Float32Array(e.n * 2); for (let i = 0; i < u.length; i++) u[i] = r[i] * e.u[1]; g.setAttribute('uv', new THREE.BufferAttribute(u, 2)) } else g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(b, e.u[0], e.n * 2), 2, true))
    g.setAttribute('aMat', new THREE.BufferAttribute(new Uint8Array(b, e.m, e.n * 4), 4))
    if (e.b !== undefined) { g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(b, e.b, e.n * 4), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(b, e.w, e.n * 4), 4, true)); g.setAttribute('aTint', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(new Uint8Array(b, e.t, e.n * 4), 4), 3, 0, true)) }
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(b, e.i[0], e.i[1]), 1)); trim(k, g).computeBoundingSphere(); return (this.geos[k] = g)
  }
  // of: a word for meshes of another kind (plain, instanced). A material shared by two kinds makes three.js work out its shader again for every picture.
  mat(pic, o = {}) { const k = [pic, o.hand ? 1 : 0, o.see ? 1 : 0, o.skin ? 1 : 0, (o.paint || []).join(), o.tone || 1, o.of || ''].join('|'); return this.mats[k] ||= material(this.tex[pic], o) }
}
let store = null, waiting = null
export const theStore = (renderer, on) => waiting ||= (store = new Store(renderer)).load(on)
// A whole gun as one mesh for others: in people's hands and lying on the ground. Same axes as above. userData: muzzle, left (where the other hand holds), length.
const whole = new Map()
export async function loadGunModel(id, rarity = 1) {
  if (!waiting) throw new Error('GunView.load() comes first'); const S = await waiting, key = id + (fitOf(id, rarity).parts.map(p => p.geo + p.at).join())
  if (!whole.has(key)) {
    const o = fitOf(id, rarity), P = [], N = [], U = [], M = [], I = [], groups = [], mats = [], by = new Map(); for (const p of o.parts) by.set(p.pic, [...(by.get(p.pic) || []), p])
    let n = 0; for (const [pic, list] of by) { const from = I.length; for (const p of list) { const g = S.geo(p.geo), q = g.attributes, c = q.position.count, d = q.normal.data.array, u = q.uv; for (let i = 0; i < c; i++) { P.push(q.position.getX(i) + p.at[0], q.position.getY(i) + p.at[1], q.position.getZ(i) + p.at[2]); N.push(d[i * 4], d[i * 4 + 1], d[i * 4 + 2], d[i * 4 + 3]); U.push(u.getX(i), u.getY(i)); M.push(q.aMat.array[i * 4], q.aMat.array[i * 4 + 1], q.aMat.array[i * 4 + 2], 0) } for (const i of g.index.array) I.push(i + n); n += c } groups.push([from, I.length - from, mats.length]); mats.push(S.mat(pic, { paint: o.paint[3] ? o.paint : null })) }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); const nb = new THREE.InterleavedBuffer(new Int8Array(N), 4); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(nb, 3, 0, true)); g.setAttribute('aAo', new THREE.InterleavedBufferAttribute(nb, 1, 3, true)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('aMat', new THREE.BufferAttribute(new Uint8Array(M), 4)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(I), 1)); for (const [a, c, m] of groups) g.addGroup(a, c, m); g.computeBoundingSphere(); g.computeBoundingBox()
    whole.set(key, { g, mats, o })
  }
  const { g, mats, o } = whole.get(key), m = new THREE.Mesh(g, mats); m.castShadow = true; m.receiveShadow = true; m.userData = { muzzle: o.muzzle, left: o.left.p, right: o.L.hand.p, small: !!o.L.small, length: g.boundingBox.max.z - g.boundingBox.min.z }; return m
}
