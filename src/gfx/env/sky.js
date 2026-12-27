// Sky, clouds, the picture that shiny things mirror, and the sea.
import * as THREE from 'three'
import { U, LIGHT, retire } from './light.js'
export const SKY = /* glsl */ `
uniform sampler2D uCloud; uniform float uSpin;
vec3 clear(vec3 d) { float y = max(d.y, 0.), s = max(0., dot(d, uSunDir)); vec3 low = airCol(vec3(d.x, 0., d.z)), top = vec3(.115, .235, .50); vec3 c = mix(low, mix(vec3(.30, .46, .73), top, smoothstep(.12, .75, y)), 1. - exp(-y * 5.2)); return c + vec3(1., .78, .5) * (.24 * pow(s, 10.) + .9 * pow(s, 180.)); }
vec3 skyCol(vec3 d, bool disc) {
  vec3 c = clear(d); float s = dot(d, uSunDir);
  if (d.y > 0.) { float a = atan(d.x, d.z) + uSpin; vec4 k = textureLod(uCloud, vec2(a * .15915494, sqrt(d.y)), 0.); float f = smoothstep(.0, .16, d.y); vec3 cl = k.rgb / max(k.a, .01); cl = mix(airCol(d) * 1.02, cl, f * .9 + .06); if (disc) c += vec3(90., 70., 44.) * smoothstep(.99991, .99996, s) * (1. - k.a); c = mix(c, cl, k.a * smoothstep(.0, .05, d.y)); }
  return c;
}`
// Clouds are marched once while loading: heaps of fair-weather cloud between 700 and 1500 m, lit from the side.
const CLOUD = /* glsl */ `
precision highp float; uniform vec3 uSunDir; in vec2 vU; out vec4 o;
float h3(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float vn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1)), f.x), f.y), f.z); }
float dens(vec3 p, bool fine) { float h = (p.y - 700.) / 900.; if (h < 0. || h > 1.) return 0.; vec3 q = p * .00062; float big = vn(q * .55 + 7.) * .6 + vn(q * 1.3 + 3.) * .4, cover = smoothstep(.5, .74, big), b = vn(q * 3.) * .5 + vn(q * 6.3) * .27 + vn(q * 13.) * .15; if (fine) b += vn(q * 29.) * .09 + vn(q * 61.) * .055 + vn(q * 131.) * .03; float shape = smoothstep(0., .07, h) * smoothstep(1., .15, h / max(cover, .05)); return max(0., b * shape * cover - .235 - .1 * h) * 3.2; }
void main() {
  float a = vU.x * 6.2831853, y = max(vU.y * vU.y, .004), r = sqrt(1. - y * y); vec3 d = vec3(sin(a) * r, y, cos(a) * r); float t0 = 700. / y, t1 = min(1600. / y, t0 + 9000.), T = 1.; vec3 L = vec3(0.); const int N = 72; float st = (t1 - t0) / float(N), g = dot(d, uSunDir), ph = .55 + 1.5 * pow(max(g, 0.), 6.) + 5. * pow(max(g, 0.), 60.), t = t0 + st * h3(vec3(gl_FragCoord.xy, 1.));
  for (int i = 0; i < N && T > .02; i++, t += st) { vec3 p = d * t; float s = dens(p, true); if (s <= 0.) continue; float sh = 0.; for (int j = 1; j <= 5; j++) sh += dens(p + uSunDir * float(j * j) * 26., false) * float(2 * j - 1) * 26.; float hh = (p.y - 700.) / 900., k = exp(-s * st * .0085), sun = exp(-sh * .0075) * .8 + exp(-sh * .0018) * .2; vec3 c = vec3(1.62, 1.34, 1.02) * sun * ph * (1. - .6 * exp(-s * 9.)) + mix(vec3(.36, .42, .53), vec3(.62, .72, .9), hh) * .82; L += T * (1. - k) * c; T *= k; }
  float A = 1. - T, wisp = smoothstep(.5, .95, vn(vec3(d.x / y * 1.1, d.z / y * .5, 3.)) * .6 + vn(vec3(d.x / y * 3.1, d.z / y * 1.1, 9.)) * .3 + vn(vec3(d.x / y * 9., d.z / y * 3., 1.)) * .15) * .34 * smoothstep(.1, .5, y); vec3 wc = vec3(1.15, 1.05, .98); o = vec4(L + wc * wisp * T, A + wisp * T);
}`
export const quad = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); return g }
export const FULL = 'out vec2 vU; void main() { vU = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }'
export class Sky {
  constructor(renderer) {
    this.cloud = new THREE.WebGLRenderTarget(4096, 1024, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping })
    this.env = new THREE.WebGLRenderTarget(256, 128, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping }); this.renderer = renderer
    this.uni = Object.assign({ uCloud: { value: this.cloud.texture }, uSpin: { value: 0 }, uInv: { value: new THREE.Matrix4() } }, U)
    this.mesh = new THREE.Mesh(quad(), new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthWrite: false, uniforms: this.uni, vertexShader: 'uniform mat4 uInv; out vec3 vD; void main() { vec4 p = uInv * vec4(position.xy, 1., 1.); vD = p.xyz / p.w - cameraPosition; gl_Position = vec4(position.xy, 1., 1.); }', fragmentShader: `precision highp float; ${LIGHT} ${SKY} in vec3 vD; out vec4 o; void main() { vec3 d = normalize(vD); vec3 c = skyCol(d, true); if (uStorm.w > .5) { vec4 s = stormAt(uCam + d * 3000., true); c = mix(c, s.rgb, s.a); } o = vec4(min(c, vec3(60.)), 1.); }` })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 50; this.mesh.matrixAutoUpdate = false
  }
  // The clouds, a strip at a time so that no single piece of work is long.
  async bake(wait) {
    const R = this.renderer, cam = new THREE.Camera(), m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, uniforms: { uSunDir: U.uSunDir }, vertexShader: FULL, fragmentShader: CLOUD }), s = new THREE.Mesh(quad(), m); s.frustumCulled = false; const ac = R.autoClear; R.autoClear = false
    for (let i = 0; i < 16; i++) { this.cloud.scissorTest = true; this.cloud.scissor.set(0, i * 64, 4096, 64); R.setRenderTarget(this.cloud); R.render(s, cam); if (i % 4 === 3) await wait() } this.cloud.scissorTest = false
    const e = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, uniforms: this.uni, vertexShader: FULL, fragmentShader: `precision highp float; ${LIGHT} ${SKY} in vec2 vU; out vec4 o; void main() { float a = (vU.x - .5) * 6.2831853, b = vU.y * PI; vec3 d = vec3(sin(a) * sin(b), cos(b), cos(a) * sin(b)); vec3 g = vec3(.2, .185, .155) * 1.5; o = vec4(min(mix(g, skyCol(normalize(vec3(d.x, abs(d.y) + .01, d.z)), false), smoothstep(-.06, .04, d.y)), vec3(8.)), 1.); }` })
    s.material = e; const keep = U.uEnv.value; U.uEnv.value = null; R.setRenderTarget(this.env); R.render(s, cam); U.uEnv.value = this.env.texture; R.setRenderTarget(null); retire(m, e); R.autoClear = ac
  }
  update(camera, t) { this.uni.uSpin.value = t * .0006; this.uni.uInv.value.copy(camera.matrixWorld).multiply(camera.projectionMatrixInverse) }
}
export function sea(world, wave) {
  const V = [], I = [], R = [0, 6, 14, 26, 44, 70, 110, 170, 260, 400, 640, 1100, 2400], n = 48; for (let i = 0; i < R.length; i++) for (let j = 0; j < n; j++) { const a = j / n * 6.2832; V.push(Math.cos(a) * R[i], 0, Math.sin(a) * R[i]) } for (let i = 0; i + 1 < R.length; i++) for (let j = 0; j < n; j++) { const a = i * n + j, b = i * n + (j + 1) % n; I.push(a, b, a + n, b, b + n, a + n) } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(V), 3)); g.setIndex(I)
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: true, side: THREE.DoubleSide, uniforms: Object.assign({ uWave: { value: wave } }, U), vertexShader: 'uniform vec3 uCam; out vec3 vP; void main() { vP = vec3(position.x + uCam.x, 0., position.z + uCam.z); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }',
    fragmentShader: `precision highp float; ${LIGHT} uniform sampler2D uWave; in vec3 vP; out vec4 o;
    void main() {
      vec2 p = vP.xz, g = p / uSize + .5; float d = distance(vP, uCam), h = max(abs(g.x - .5), abs(g.y - .5)) < .5 ? textureLod(uHgt, g, 0.).r : -9., deep = max(0., -h); vec2 w = (texture(uWave, p * .021 + uTime * vec2(.011, .006)).rg - .5) * 1.1 + (texture(uWave, p * .067 + uTime * vec2(-.017, .021)).rg - .5) * .8 + (texture(uWave, p * .23 + uTime * vec2(.05, -.043)).rg - .5) * .55; w *= mix(.35, 1., smoothstep(0., 2.5, deep));
      float lvl = textureLod(uNoise, p * .004 + uTime * .0012, 0.).r; vec3 v = normalize(uCam - vP), n = normalize(vec3(-w.x, 1.15 + d * .0035, -w.y)); float nv = max(dot(n, v), .03), F = .02 + .98 * pow(1. - nv, 5.) * mix(1., .62, smoothstep(30., 400., d)); float open; vec3 sk = skyAt(vP + vec3(0., .6, 0.), vec3(0., 1., 0.), open); float s = sunAt(vP, vec3(0., 1., 0.));
      vec3 body = mix(vec3(.10, .175, .15), vec3(.014, .052, .066), 1. - exp(-deep * .55)) * (sk * 1.2 + uSunCol * s * .16) * (.85 + .3 * lvl); vec3 c = mix(body, mirror(reflect(-v, n), .08, open), F); c += uSunCol * s * min(14., ggx(n, v, uSunDir, .012 + d * .00012)) * .02 * 1.1;
      float shore = exp(-deep * 2.1), f1 = texture(uNoise, p * .16 + uTime * vec2(.012, .02)).r, f2 = texture(uNoise, p * .55 - uTime * vec2(.03, .01)).g, wv = sin(deep * 7. + uTime * .9 + lvl * 9.) * .5 + .5, foam = smoothstep(.62, .85, shore * (.45 + .55 * wv) + (f1 - .5) * .75 + (f2 - .5) * .35) + smoothstep(.80, .93, f1 * .7 + length(w) * .62) * .35 * smoothstep(1.5, 5., deep); foam = clamp(foam, 0., 1.);
      c = mix(c, vec3(.82, .84, .84) * (sk + uSunCol * s * .16), foam * .85); float a = max(smoothstep(.0, .42, deep) * .72 + .28 * smoothstep(.3, 2.2, deep), foam * smoothstep(0., .05, deep)); o = vec4(haze(c, vP), a);
    }` })); m.frustumCulled = false; m.matrixAutoUpdate = false; m.renderOrder = 20; return m
}
