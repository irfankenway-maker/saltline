// The light of the island, shared by everything that is drawn: sun with three shadow maps (the whole island once, the
// surroundings now and then, moving things every frame), sky light baked into a volume, haze and the salt storm.
import * as THREE from 'three'
const V3 = THREE.Vector3, V4 = THREE.Vector4, M4 = THREE.Matrix4
export const SUN = new V3(-.64, .5, -.585).normalize()
export const U = {
  uSunDir: { value: SUN.clone() }, uSunCol: { value: new V3(5.3, 4.15, 2.85) }, uCam: { value: new V3() }, uView: { value: new M4() }, uTime: { value: 0 },
  uShN: { value: null }, uShF: { value: null }, uShM: { value: null }, uMN: { value: new M4() }, uMF: { value: new M4() }, uMM: { value: new M4() }, uShK: { value: new V4(1 / 2048, 1 / 4096, 1 / 1024, 0) },
  uVolA: { value: null }, uVolB: { value: null }, uHgt: { value: null }, uSize: { value: 640 }, uOpen: { value: new V3(.5, .6, .8) }, uOpenV: { value: new V3(0, .25, 0) },
  uEnv: { value: null }, uNoise: { value: null }, uFogA: { value: new V3(.60, .70, .82) }, uFogB: { value: new V3(1.5, 1.12, .76) }, uFogK: { value: new V4(.0016, .02, 0, 0) },
  uStorm: { value: new V4(0, 0, 1e4, 0) }, uFlP: { value: [new V4(0, -99, 0, 1), new V4(0, -99, 0, 1)] }, uFlC: { value: [new V3(), new V3()] },
}
export const VOLH = 24, VOLK = 1.6
export const LIGHT = /* glsl */ `
#ifndef PI
#define PI 3.14159265
#endif
precision highp sampler2DShadow; precision highp sampler3D;
uniform vec3 uSunDir, uSunCol, uCam, uOpen, uOpenV, uFogA, uFogB; uniform mat4 uMN, uMF, uMM; uniform vec4 uShK, uFogK, uStorm; uniform float uTime, uSize;
uniform sampler2DShadow uShN, uShF, uShM; uniform sampler3D uVolA, uVolB; uniform sampler2D uHgt, uEnv, uNoise; uniform vec4 uFlP[2]; uniform vec3 uFlC[2];
float pcf(sampler2DShadow s, vec3 q, float t) { return (texture(s, q) * 2. + texture(s, q + vec3(t, t * .4, 0.)) + texture(s, q + vec3(-t * .4, t, 0.)) + texture(s, q + vec3(-t, -t * .4, 0.)) + texture(s, q + vec3(t * .4, -t, 0.))) * (1. / 6.); }
float sunAt(vec3 p, vec3 n) {
  float s = 1.; vec3 q = (uMN * vec4(p + n * .035, 1.)).xyz; vec2 e = abs(q.xy - .5); float m = max(e.x, e.y);
  if (m < .485) { s = pcf(uShN, q, uShK.x * 1.3); if (m > .43) { vec3 f = (uMF * vec4(p + n * .22, 1.)).xyz; s = mix(s, pcf(uShF, f, uShK.y * 1.2), smoothstep(.43, .485, m)); } }
  else { vec3 f = (uMF * vec4(p + n * .22, 1.)).xyz; if (max(abs(f.x - .5), abs(f.y - .5)) < .5) s = pcf(uShF, f, uShK.y * 1.2); }
  vec3 v = (uMM * vec4(p + n * .04, 1.)).xyz; if (s > 0. && max(abs(v.x - .5), abs(v.y - .5)) < .49) s *= pcf(uShM, v, uShK.z);
  if (uStorm.w > .5) s *= 1. - .78 * smoothstep(-2., 14., distance(p.xz, uStorm.xy) - uStorm.z);
  return s;
}
// Light from the sky and from sunny ground, seen from p in direction n (divided by pi). Ceilings ask further down, out of the dark loft above them.
vec3 skyAt(vec3 p, vec3 n, out float open) {
  vec2 g = (p.xz + n.xz * .62) / uSize + .5; float h = textureLod(uHgt, g, 0.).r, y = (p.y + n.y * (n.y < 0. ? 1.45 : .7) - h) / ${VOLH.toFixed(1)}; vec3 r = uOpen, v = uOpenV;
  if (y < 1. && min(g.x, g.y) > 0. && max(g.x, g.y) < 1.) { vec3 c = vec3(g, clamp(y, .02, .98)); vec3 a = textureLod(uVolA, c, 0.).rgb, b = textureLod(uVolB, c, 0.).rgb * 2. - 1.; float k = smoothstep(.9, 1., y); r = mix(a * a * ${VOLK.toFixed(1)}, r, k); v = mix(b, v, k); }
  open = min(1., dot(r, vec3(.33)) / dot(uOpen, vec3(.33)));
  // Rooms: light that has bounced many times is warmer and comes from everywhere, and eyes are used to it.
  float in_ = 1. - smoothstep(.02, .5, open), dn = max(0., -n.y); r = mix(r, dot(r, vec3(.3, .45, .25)) * vec3(1.12, 1., .84), max(.85 * in_, .8 * dn)) * (1. + 2.5 * in_) + vec3(.080, .073, .062) * in_; // white ceilings get back what the sunny floor below them throws up
  return r * (max(mix(.12, .62, in_), 1. + mix(2., 1.1, in_) * dot(v, n)) + .85 * max(in_, .55) * dn);
}
vec2 dome(vec3 d) { return vec2(atan(d.x, d.z) * .15915494 + .5, acos(clamp(d.y, -1., 1.)) * .31830989); }
vec3 mirror(vec3 d, float rough, float open) { d.y = abs(d.y) * .98 + .01; vec3 e = textureLod(uEnv, dome(d), 1. + rough * 5.).rgb * smoothstep(.0, .6, open); return mix(dot(e, vec3(.3, .45, .25)) * vec3(1.08, 1., .88), e, smoothstep(.25, .85, open)); }
float ggx(vec3 n, vec3 v, vec3 l, float a) { vec3 h = normalize(l + v); float nh = max(dot(n, h), 0.), lh = max(dot(l, h), .05), a2 = a * a, d = nh * nh * (a2 - 1.) + 1.; return a2 / (4. * d * d * max(.1, lh * lh) * (a + .5)); }
vec3 envF(vec3 f0, float rough, float nv) { vec4 r = rough * vec4(-1., -.0275, -.572, .022) + vec4(1., .0425, 1.04, -.04); float a = min(r.x * r.x, exp2(-9.28 * nv)) * r.x + r.y; vec2 k = vec2(-1.04, 1.04) * a + r.zw; return f0 * k.x + k.y; }
// Everything at once for one point: colour, roughness, metal, small-scale occlusion. gn is the flat side of the surface.
vec3 shine(vec3 p, vec3 n, vec3 gn, vec3 alb, float rough, float metal, float ao) {
  vec3 v = normalize(uCam - p); float open, nl = dot(n, uSunDir), s = nl > 0. && dot(gn, uSunDir) > -.05 ? sunAt(p, gn) : 0.; vec3 f0 = mix(vec3(.04), alb, metal), dif = alb * (1. - metal), sky = skyAt(p, n, open) * ao; float nv = max(dot(n, v), .02);
  vec3 c = dif * sky + mirror(reflect(-v, n), rough, open) * envF(f0, rough, nv) * ao;
  if (s > 0.) c += uSunCol * (nl * s * .3183) * (dif + f0 * min(8., ggx(n, v, uSunDir, rough * rough + .002)));
  for (int i = 0; i < 2; i++) if (uFlC[i].x > 0.) { vec3 d = uFlP[i].xyz - p; float q = dot(d, d); c += uFlC[i] * dif * max(0., dot(n, d) / sqrt(q) * .8 + .2) / (1. + q) * smoothstep(uFlP[i].w * uFlP[i].w, 0., q); }
  return c;
}
vec3 airCol(vec3 d) { float s = max(0., dot(d, uSunDir)); return mix(uFogA, uFogB, .16 * s + .5 * pow(s, 7.)) * (1. - .14 * clamp(d.y * 2., 0., 1.)); }
float puff(vec2 e, vec2 n, float y, float k, vec2 o) { float w = smoothstep(.25, .75, n.x * n.x); return mix(textureLod(uNoise, vec2(e.x, y) * k + o, 0.).r, textureLod(uNoise, vec2(e.y, y) * k + o, 0.).r, w); }
// Heaps of dust: round heads of three sizes, rolling upward, on a wall that is unrolled by its angle (all scales close round the circle).
float billow(vec2 q, float fine) { vec2 a = q * .0023873 + vec2(uTime * .0011, -uTime * .0036), b = q * .0055704 + vec2(-uTime * .002, -uTime * .010), c = q * .0143239 + vec2(uTime * .004, -uTime * .026); float x = textureLod(uNoise, a, 0.).b, y = textureLod(uNoise, b, 0.).b, z = textureLod(uNoise, c, 0.).b; return (1. - x * x) * .52 + (1. - y * y) * .3 + (1. - z * z) * .18 * fine; }
// The storm: rgb = its colour, a = how much of it lies in front of p. far = p is the sky.
vec4 stormAt(vec3 p, bool far) {
  vec3 D = p - uCam; float l = max(length(D.xz), .001), slope = D.y / l; vec2 u = D.xz / l, o = uCam.xz - uStorm.xy; float b = dot(o, u), c = dot(o, o) - uStorm.z * uStorm.z, q = b * b - c, a = 0., t1 = -1., t0 = 1e9; if (far) l = 4000.;
  if (q > 0.) { float s = sqrt(q); t0 = -b - s; t1 = -b + s; }
  vec3 inner = vec3(.86, .82, .75) * (.55 + .25 * clamp(slope * 3. + .5, 0., 1.)) + uFogB * .22 * pow(max(0., dot(normalize(D), uSunDir)), 3.), col = inner;
  if (c > 0. || q <= 0.) { // you stand in it
    float run = q > 0. && t0 > 0. ? min(l, t0) : l, dr = textureLod(uNoise, uCam.xz * .004 + u * .22 + vec2(uTime * .05, slope * .4 - uTime * .013), 0.).r, d2 = textureLod(uNoise, u * .6 + vec2(-uTime * .09, slope * .9), 0.).r; float deep = smoothstep(0., 16., sqrt(max(c + uStorm.z * uStorm.z, 0.)) - uStorm.z); a = 1. - exp(-run * length(vec2(1., slope)) * (.016 + .062 * deep) * (.55 + .5 * dr + .45 * d2)); col = inner * (.78 + .5 * dr * d2 + .18 * d2);
  }
  if (t1 > 0. && t1 < l + 14.) { // its wall, seen from the clear side
    vec2 e = uCam.xz + u * t1, n = (e - uStorm.xy) / uStorm.z; float y = uCam.y + slope * t1, H0, H1, toward = .5 - .5 * dot(n, normalize(uSunDir.xz)); float kq = clamp(200. / uStorm.z, .7, 3.2); vec2 q = vec2(atan(n.x, n.y) * 200., y * kq), warp = textureLod(uNoise, q * .0063662 + vec2(uTime * .002, -uTime * .006), 0.).rg - .5; q += warp * vec2(15., 12.);
    vec2 ld = vec2(uSunDir.x * n.y - uSunDir.z * n.x, .75) * 6. * kq; H0 = billow(q, 1.); H1 = billow(q + ld, .8); float f = textureLod(uNoise, q * .0350141 + vec2(uTime * .012, -uTime * .035), 0.).r - .5, base = max(0., y - uCam.y + 6.), top = 46. + H0 * 58. + warp.x * 30., w = (1. - exp(-max(0., l - t1 + (H0 - .5) * 30. + 4.) * .16)) * smoothstep(top, top - 9., y), lump = clamp((H0 - H1) * 2.9 + .40 + f * .5 + warp.x * .7, 0., 1.), h = clamp(y / 85., 0., 1.);
    vec3 dark = mix(vec3(.075, .070, .066), vec3(.25, .25, .262), h * h), light = mix(vec3(.27, .24, .205), vec3(.92, .83, .70), smoothstep(.05, 1., h)) * (.42 + .72 * toward); vec3 wall = mix(dark, light, lump * lump * (3. - 2. * lump) * (.25 + .85 * H0)); wall *= mix(.4, 1., smoothstep(20., 190., t1)); wall += uFogB * .5 * smoothstep(top - 16., top, y) * (1. - toward); wall = mix(wall, vec3(.27, .245, .215) * (.9 + .9 * f), .8 * smoothstep(22., 0., base - 10. * H0));
    wall = mix(wall, airCol(normalize(D)), 1. - exp(-t1 * uFogK.x * .8)); col = mix(wall, col, a); a = a + (1. - a) * w;
  }
  return vec4(col, a);
}
vec3 haze(vec3 c, vec3 p) {
  vec3 D = p - uCam; float l = length(D); vec3 d = D / max(l, .001); float y0 = max(0., min(p.y, uCam.y)) * uFogK.y, y1 = max(0., max(p.y, uCam.y)) * uFogK.y, h = max(.05, (exp(-y0) - exp(-y1)) / max(y1 - y0, .02)); h = y1 - y0 < .02 ? exp(-y0) : h; float f = 1. - exp(-l * uFogK.x * h - max(0., l - 260.) * .0011 * h); c = mix(c, airCol(d), f * .94);
  if (uStorm.w > .5) { vec4 s = stormAt(p, false); c = mix(c, s.rgb, s.a); } return c;
}
`
// Built-in materials get the same light: their own light loop stays for the odd lamp, sun and sky come from here.
function patch(shader) {
  Object.assign(shader.uniforms, U); let f = shader.fragmentShader; if (f.includes('uSunDir')) return
  const lit = f.includes('#include <lights_fragment_begin>'); if (!f.includes('vViewPosition') && !lit) return
  f = f.replace('#include <common>', '#include <common>\nuniform mat4 uView;\n' + LIGHT)
  f = f.replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>
  vec3 eP = (uView * vec4(-vViewPosition, 1.)).xyz, eN = normalize((uView * vec4(normal, 0.)).xyz); float eOpen; { IncidentLight eSun; eSun.direction = normalize((viewMatrix * vec4(uSunDir, 0.)).xyz); eSun.color = dot(eN, uSunDir) > 0. ? uSunCol * sunAt(eP, eN) : vec3(0.); eSun.visible = true;
  RE_Direct(eSun, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight); }
  #ifdef RE_IndirectDiffuse
  irradiance += skyAt(eP, eN, eOpen) * PI;
  #endif
  #ifdef RE_IndirectSpecular
  radiance += mirror(reflect(-normalize(uCam - eP), eN), material.roughness, eOpen);
  #endif
  for (int i = 0; i < 2; i++) if (uFlC[i].x > 0.) { vec3 d = uFlP[i].xyz - eP; float q = dot(d, d); reflectedLight.directDiffuse += uFlC[i] * diffuseColor.rgb * max(0., dot(eN, d) / sqrt(q) * .8 + .2) / (1. + q) * smoothstep(uFlP[i].w * uFlP[i].w, 0., q); }`)
  f = f.replace('#include <opaque_fragment>', `${lit ? '' : 'vec3 eP = (uView * vec4(-vViewPosition, 1.)).xyz;'} outgoingLight = haze(outgoingLight, eP);\n#include <opaque_fragment>`)
  shader.fragmentShader = f
}
let done = false
export function patchAll() { if (done) return; done = true; for (const k of ['MeshStandardMaterial', 'MeshLambertMaterial', 'MeshPhongMaterial']) { THREE[k].prototype.onBeforeCompile = patch; THREE[k].prototype.customProgramCacheKey = function () { return this.onBeforeCompile === patch ? 'saltline' : this.onBeforeCompile.toString() } } }
// For a material with its own onBeforeCompile: call this at the end of it.
// Shaders used once are thrown away later: the browser may still be asking whether they are finished, and complains when they are gone.
export const retire = (...m) => { setTimeout(() => { for (const x of m) x.dispose() }, 6000) }
export const lit = patch
// A short light at a point: a shot, an explosion. Two at a time, the newest win. Fades by itself.
const life = [0, 0]; let turn = 0
export function flash(x, y, z, r, g, b, reach = 9, time = .06) { const i = turn = 1 - turn; U.uFlP.value[i].set(x, y, z, reach); U.uFlC.value[i].set(r, g, b); life[i] = time }
export function fade(dt) { for (let i = 0; i < 2; i++) if (life[i] > 0) { const k = Math.max(0, 1 - dt / Math.max(life[i], 1e-4)); life[i] -= dt; if (life[i] <= 0) U.uFlC.value[i].set(0, 0, 0); else U.uFlC.value[i].multiplyScalar(k) } }
