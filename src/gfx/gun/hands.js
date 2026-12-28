// The two hands and the gun in them. Works in the camera's own space (x right, y up, -z ahead). Every movement is a plain function of what the actor is doing (hand, handT, act, aimT),
// so a pause holds it still and a saved match carries on in the middle of a reload. Only the springs (kick, sway, landing) have a memory.
import * as THREE from 'three'
import { V3, Q4, M4, v, vc, va, q, m, turn, at, rotX, clamp, ease, ramp, lerp, basis, between, elbow, spring, kickFor, reset } from './pool.js'
import { fitOf, held } from './models.js'
import { statsOf } from '../../combat/index.js'
const FOV = 50, TAN = Math.tan(FOV * Math.PI / 360), DEG = Math.PI / 180, HP = Math.PI / 2, ONE = new V3(1, 1, 1), IDENT = new M4()
const HOLDT = [.55, .2, .3, .3, 0], FLAT = [.1, 0, .05, .05, 0], PLT = [.35, .1, .2, .2, 0], REACH = { p: [-.06, -.27, -.5], f: [.1, -.35, -1], n: [.1, -1, .3], o: .3, t: FLAT }
// Empty hands, in the camera's space (left; the right one is its mirror). p: middle of the palm, f: where the fingers point, n: out of the palm, o: how closed.
const FREE = {
  fists: { p: [-.17, -.2, -.36], f: [.35, .5, -1], n: [.8, -.35, .35], o: 1.35, t: [.6, .35, .5, .5] },
  fall: { p: [-.27, -.15, -.5], f: [-.3, .3, -1], n: [-.1, -1, -.25], o: .22, t: [.05, 0, .05, .05] },
  chute: { p: [-.235, .125, -.44], f: [.25, 1, .1], n: [.15, .1, -1], o: 1.25, t: [.6, .3, .5, .5] },
  crawl: { p: [-.17, -.19, -.5], f: [.05, .05, -1], n: [0, -1, .15], o: .3, t: [.2, 0, .1, .1] },
}
// The left hand with a grenade: when, where the palm is, where the fingers point, which way the palm faces. The pin goes at .28, it waits at .41, leaves the hand at .5.
const THROW = [[.13, [-.2, -.4, -.16], [0, .2, -1], [1, 0, -.1]], [.3, [-.115, -.105, -.335], [.12, .25, -1], [1, .05, .12]], [.41, [-.18, .01, -.27], [-.05, 1, .12], [.45, .1, -1]], [.5, [-.07, 0, -.5], [.08, .62, -.8], [.2, -.8, -.6]], [.62, [-.13, -.2, -.42], [.2, -.3, -1], [.8, -.7, -.1]]]
// Into the pouch, up with a plate, down behind the vest.
const PLATE = [[.16, [-.24, -.42, -.12], [.1, .3, -1], [1, 0, 0]], [.4, [-.085, -.155, -.36], [.75, .3, -.6], [.35, -.35, .9]], [.52, [-.07, -.15, -.35], [.78, .3, -.55], [.3, -.3, .9]], [.74, [-.05, -.27, -.2], [.8, .1, -.4], [.3, -.1, 1]], [.86, [-.07, -.36, -.16], [.7, -.2, -.6], [.5, -.1, 1]]]
const SPARES = [0, 1, 2, 3, 4, 5].map(i => ({ p: [-.058, -.012, -.0495 - .0252 * i], f: [.18, .55, -1], n: [1, .05, .1], o: .55 })), UNDER = { p: [-.02, -.095, -.075], f: [.4, .22, -1], n: [.35, 1, 0], o: .5 }
const MORE = { // gun poses on top of those in looks.js: [x, y, z, rx, ry, rz], long guns then short ones
  slide: [[.05, -.115, -.2, .02, .06, .42], [.05, -.1, -.3, .02, .05, .4]], plate: [[.13, -.2, -.2, -.18, -.12, -.5], [.12, -.19, -.28, -.2, -.1, -.45]], reach: [[.12, -.2, -.2, -.35, .1, -.25], [.1, -.16, -.28, -.3, .1, -.2]],
  butt0: [[.1, -.13, -.12, .1, .75, .25], [.06, -.1, -.2, .5, .5, .2]], butt1: [[-.05, -.09, -.36, .1, 1.35, .35], [-.03, -.05, -.46, .2, .9, .3]], look0: [[0, -.1, -.34, .12, .95, .3], [0, -.07, -.36, .1, .95, .2]], look1: [[.05, -.1, -.3, .1, -.75, -.5], [.02, -.08, -.34, .1, -.8, -.6]],
}
const fingers = () => ({ i: [0, 0, 0], m: [1.12, 1.35, .7], r: [1.18, 1.35, .7], p: [1.25, 1.3, .7], t: [0, 0, 0, 0, 0] })
class Arm {
  constructor(S, side, root) {
    const A = S.J.arms[side], J = this.J = A.J.map(a => new V3(...a)), f = new V3(...A.fdir), n = new V3(...A.palm), ac = new V3(...A.across)
    n.addScaledVector(f, -n.dot(f)).normalize(); this.inv = basis(f, n, new Q4()).invert(); this.W = J.map(() => new Q4()); this.P = J.map(() => new V3()); this.la = J[0].distanceTo(J[1]); this.lb = J[1].distanceTo(J[2])
    this.curl = new V3().crossVectors(f, n).normalize(); this.opp = new V3().crossVectors(ac, n).normalize(); this.fwd = new V3().crossVectors(ac, f).normalize(); this.up = new V3().subVectors(J[1], J[0]); this.lo = new V3().subVectors(J[2], J[1]); this.ax = this.lo.clone().normalize()
    this.off = J[6].clone().add(J[15]).multiplyScalar(.5).sub(J[2]).multiplyScalar(.8); this.tc = new V3().crossVectors(new V3().subVectors(J[4], J[3]).normalize(), n).normalize(); this.step = J.map((p, i) => i < 3 ? null : p.clone().sub(J[i % 3 ? i - 1 : 2]))
    this.bones = J.map(() => { const b = new THREE.Bone(); b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; return b })
    const k = this.mesh = new THREE.SkinnedMesh(S.geo('arm' + side), S.mat('cloth', { hand: true, skin: true, see: true })); k.bindMode = THREE.DetachedBindMode; k.bind(new THREE.Skeleton(this.bones, J.map(p => new M4().makeTranslation(-p.x, -p.y, -p.z))), new M4()); k.bindMatrixInverse.identity()
    k.frustumCulled = false; k.receiveShadow = true; k.matrixAutoUpdate = false; root.add(k)
    this.p = new V3(); this.f = new V3(0, 0, -1); this.n = new V3(1, 0, 0); this.F = fingers(); this.sh = new V3() // the goal: palm, fingers, out of the palm, how the fingers bend, how far the shoulder comes along
  }
  // S: shoulder, pole: where the elbow wants to be.
  pose(S, pole) {
    const { J, W, P, F } = this, H = basis(this.f, this.n).multiply(this.inv), T = vc(this.p).sub(vc(this.off).applyQuaternion(H)).addScaledVector(this.n, -.017); S.add(this.sh); const Eb = elbow(S, T, this.la, this.lb, pole, v())
    P[0].copy(S); between(this.up, v().subVectors(Eb, S), W[0]); P[1].copy(Eb); between(this.lo, v().subVectors(T, Eb), W[1])
    { const u = q().copy(W[1]).invert().multiply(H), d = u.x * this.ax.x + u.y * this.ax.y + u.z * this.ax.z, tw = 2 * Math.atan2(d, u.w); W[1].multiply(q().setFromAxisAngle(this.ax, (tw > Math.PI ? tw - 2 * Math.PI : tw < -Math.PI ? tw + 2 * Math.PI : tw) * .55)) } // the forearm takes half of the wrist's twist
    P[2].copy(T); W[2].copy(H); this.finger(6, F.i); this.finger(9, F.m); this.finger(12, F.r); this.finger(15, F.p)
    const t = F.t, u = q(); let p = 2; for (let i = 0; i < 3; i++) { u.setFromAxisAngle(this.tc, t[i + 1]); if (!i) { if (t[4]) u.premultiply(q().setFromAxisAngle(this.fwd, t[4])); u.premultiply(q().setFromAxisAngle(this.opp, t[0])) } W[3 + i].multiplyQuaternions(W[p], u); P[3 + i].copy(this.step[3 + i]).applyQuaternion(W[p]).add(P[p]); p = 3 + i }
    for (let i = 0; i < J.length; i++) this.bones[i].matrixWorld.compose(P[i], W[i], ONE)
  }
  finger(b, a) { const { W, P } = this, u = q(); let p = 2; for (let i = 0; i < 3; i++) { W[b + i].multiplyQuaternions(W[p], u.setFromAxisAngle(this.curl, a[i])); P[b + i].copy(this.step[b + i]).applyQuaternion(W[p]).add(P[p]); p = b + i } }
  // One number for the whole fist, and the thumb.
  close(o, t) { const F = this.F, e = .7 * Math.min(1, o); F.i[0] = 1.08 * o; F.i[1] = 1.3 * o; F.i[2] = .7 * o; F.m[0] = 1.12 * o; F.m[1] = 1.32 * o; F.r[0] = 1.16 * o; F.r[1] = 1.32 * o; F.p[0] = 1.2 * o; F.p[1] = 1.3 * o; F.m[2] = F.r[2] = F.p[2] = e; for (let j = 0; j < 5; j++) F.t[j] = t[j] || 0 }
  goal(p, f, n, k) { if (k >= .999) { this.p.copy(p); this.f.copy(f) } else { this.p.lerp(p, k); this.f.lerp(f, k) } this.f.normalize(); k >= .999 ? this.n.copy(n) : this.n.lerp(n, k); this.n.addScaledVector(this.f, -this.n.dot(this.f)).normalize() }
}
// The glass of a sight. The dot, ring or cross hangs in the distance: while you aim it is exactly where the round goes, whatever the gun does around it.
const glassMat = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uF: held.uF, uSky: held.uSky, uDot: { value: new THREE.Vector2() }, uKind: { value: 0 }, uGlow: { value: new V3(1, .045, .02) }, uTan: { value: new THREE.Vector2(1, 1) }, uOpen: { value: 0 }, uDrop: { value: 0 }, uLight: { value: 5 } },
  vertexShader: `uniform float uF; varying vec3 vC; varying vec2 vU; void main() { vU = uv; vec4 mvPosition = modelViewMatrix * vec4(position, 1.); vec2 P = vec2(projectionMatrix[0][0] * uF * mvPosition.x, projectionMatrix[1][1] * uF * mvPosition.y); float w = -mvPosition.z, z = (6.012 * w - .144) / 5.988; vC = vec3(P, w); gl_Position = vec4(P + projectionMatrix[2].xy * mvPosition.z, .5 * (z + w) - w, w); }`,
  fragmentShader: `uniform vec2 uDot, uTan; uniform vec3 uGlow; uniform float uKind, uOpen, uDrop, uLight, uSky; varying vec3 vC; varying vec2 vU;
    float bar(float x, float w, float px) { return smoothstep(w + px * .7, w - px * .5, abs(x)); }
    void main() { vec2 d = (vC.xy / vC.z - uDot) * uTan; float px = length(vec2(dFdx(d.y), dFdy(d.y))) + 1e-6, r = length(d);
      if (uKind > 2.5) { float R = length(vU - .5) * 2.; if (R > 1.) discard; float dark = max(smoothstep(uOpen * .93, uOpen + .001, R), .55 * smoothstep(.72, .97, R)), t = max(.0003, px * .55), k = bar(min(abs(d.x), abs(d.y)), t, px) * step(.0035, r); k = max(k, bar(min(abs(d.x), abs(d.y)), max(.0011, px * 1.5), px) * step(.036, max(abs(d.x), abs(d.y))));
        for (int i = 1; i < 4; i++) k = max(k, bar(d.y + uDrop * float(i), t, px) * bar(d.x, .0045 - .0009 * float(i), px)); for (int i = 1; i < 4; i++) k = max(k, bar(abs(d.x) - .009 * float(i), t, px) * bar(d.y, .002, px));
        k *= .9 * (1. - dark); float g = smoothstep(px * 1.6, px * .5, r) * (1. - dark); vec3 sky = vec3(.05, .06, .075) * uSky; gl_FragColor = vec4(sky * dark * .15 + sky * .3 * smoothstep(.55, 1., R) * (1. - dark) + uGlow * g * uLight, max(max(dark, k), g)); return; }
      float w = max(uKind > .5 ? .0008 : .0011, px * 1.05), k = smoothstep(w + px * .7, w - px * .5, r) + .05 * exp(-r * r / (w * w * 7.));
      if (uKind > .5) { float c = max(.0003, px * .45), e = abs(r - .0165); k = max(k, .34 * smoothstep(c + px * .8, c - px * .4, e)); vec2 a = abs(d); k = max(k, .42 * bar(min(a.x, a.y), max(.0004, px * .5), px) * bar(max(a.x, a.y) - .0196, .0031, px)); }
      vec2 e = abs(vU - .5) * 2.; float edge = smoothstep(.8, 1., max(e.x, e.y)); vec3 sky = vec3(.05, .07, .1) * uSky; gl_FragColor = vec4(sky * (.35 + edge) + uGlow * k * uLight, min(.035 + .2 * edge * edge + k * 1.7, 1.)); }`,
})
export class Hands {
  constructor(store) {
    this.S = store; this.root = new THREE.Group(); this.root.matrixAutoUpdate = false; this.root.name = 'gun-hands'; this.sets = {}; this.set = null; this.glass = glassMat()
    this.L = new Arm(store, 'L', this.root); this.R = new Arm(store, 'R', this.root); this.things()
    this.w = {}; for (const k of ['ads', 'sprint', 'crouch', 'slide', 'load', 'nade', 'free', 'low']) this.w[k] = 0
    const s = () => ({ x: 0, v: 0 }); this.k = { z: s(), p: s(), r: s(), y: s(), b: s(), land: s() }; this.f = 11; this.z = .62; this.sx = this.sy = this.pace = this.lean = this.fallK = this.idx = 0; this.stride = this.t = this.swimT = 0; this.boltT = this.since = this.thrown = this.lookT = 9; this.trig = this.shots = this.mark = 0; this.rl = null; this.kind = this.last = 'fists'; this.out = 1; this.locked = false
    this.carry = this.boltHand = this.pullK = this.pumpK = this.boltK = this.lift = this.draw = this.lastT = 0; this.pull = [0, 0]; this.fist = 1; this.grip = HOLDT; this.shut = 0; this.wheel = null; this.on = () => {}; this.smoke = false
    this.p = new V3(); this.e = new THREE.Euler(); this.G = new M4(); this.MM = new M4(); this.P = [0, 0, 0, 0, 0, 0]; this.D = [0, 0, 0, 0, 0, 0]; this.aim = 0; this.world = { muzzle: new V3(), port: new V3(), dir: new V3(), right: new V3(), up: new V3() }
    this.CT = { p: [0, 0, 0], f: null, n: null, o: .45 }; this.UT = { p: [0, 0, 0], f: UNDER.f, n: UNDER.n, o: .5 }
  }
  things() {
    const S = this.S, mk = (geo, pic) => { const q = new THREE.Mesh(S.geo(geo), S.mat(pic, { hand: true })); q.matrixAutoUpdate = false; q.frustumCulled = false; q.receiveShadow = true; return q }, grp = (...L) => { const q = new THREE.Group(); q.matrixAutoUpdate = false; q.visible = false; q.add(...L); this.root.add(q); return q }
    const pin = mk('pin', 'gear'), pin2 = mk('smokepin', 'gear'); this.frag = grp(mk('bang', 'gear'), mk('lever', 'gear'), pin); this.can = grp(mk('smokecan', 'gear'), mk('smokelever', 'gear'), pin2); this.frag.pin = pin; this.can.pin = pin2
    // An armour plate: a curved slab with cut corners in a cloth cover.
    const s = new THREE.Shape([[-.105, -.15], [.105, -.15], [.125, -.13], [.125, .075], [.075, .15], [-.075, .15], [-.125, .075], [-.125, -.13]].map(a => new THREE.Vector2(...a))), G = new THREE.ExtrudeGeometry(s, { depth: .014, bevelEnabled: true, bevelSize: .006, bevelThickness: .005, bevelSegments: 3, curveSegments: 4, steps: 1 }), P = G.attributes.position, n = P.count, uv = G.attributes.uv
    for (let i = 0; i < n; i++) P.setZ(i, P.getZ(i) - P.getX(i) ** 2 * 1.9 - (P.getY(i) - .02) ** 2 * .5); G.computeVertexNormals(); for (let i = 0; i < n; i++) uv.setXY(i, .31 + P.getX(i) * 1.6, .37 + P.getY(i) * 1.6)
    G.setAttribute('aAo', new THREE.BufferAttribute(new Float32Array(n), 1)); G.setAttribute('aMat', new THREE.BufferAttribute(new Uint8Array(n * 4).map((_, i) => [24, 122, 0, 0][i % 4]), 4)); G.setAttribute('aTint', new THREE.BufferAttribute(new Uint8Array(n * 3).map((_, i) => [112, 116, 96][i % 3]), 3, true)); G.clearGroups()
    const pm = new THREE.Mesh(G, S.mat('cloth', { hand: true, skin: true, see: true, of: 'plain' })); pm.matrixAutoUpdate = false; pm.frustumCulled = false; this.plate = grp(pm)
    // The parachute's four straps: from the harness through each fist up to the lines.
    const w = new THREE.BoxGeometry(.03, 1, .003, 1, 6, 1), m = w.attributes.position.count, wu = w.attributes.uv; for (let i = 0; i < m; i++) wu.setXY(i, wu.getX(i) * .05, wu.getY(i) * 1.7)
    w.setAttribute('aAo', new THREE.BufferAttribute(new Float32Array(m), 1)); w.setAttribute('aMat', new THREE.BufferAttribute(new Uint8Array(m * 4).map((_, i) => [24, 122, 0, 0][i % 4]), 4)); w.setAttribute('aTint', new THREE.BufferAttribute(new Uint8Array(m * 3).map((_, i) => [128, 126, 104][i % 3]), 3, true)); w.clearGroups()
    this.straps = [0, 1, 2, 3].map(() => { const q = new THREE.Mesh(w, pm.material); q.matrixAutoUpdate = false; q.frustumCulled = false; q.visible = false; this.root.add(q); return q }); this.strapM = new THREE.Matrix4()
  }
  // One strap from a to b, w: which. Points in front of the eyes.
  strap(w, ax, ay, az, bx, by, bz) {
    const q = this.straps[w], y = v(bx - ax, by - ay, bz - az), l = y.length(); y.multiplyScalar(1 / l); const x = v(1, 0, 0); x.addScaledVector(y, -x.dot(y)).normalize(); const z = v().crossVectors(x, y); q.matrix.makeBasis(x, y.multiplyScalar(l), z).setPosition((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2); q.matrixWorldNeedsUpdate = true; q.visible = true
  }
  // Builds a gun once; after that it is only shown and hidden.
  build(id, rarity) {
    const key = id + rarity; if (this.sets[key]) return this.sets[key]
    const S = this.S, o = fitOf(id, rarity), g = new THREE.Group(), on = { gun: g }, st = statsOf(id, rarity); g.matrixAutoUpdate = false; g.visible = false
    const mesh = (geo, mat, x = 0, y = 0, z = 0) => { const q = new THREE.Mesh(geo, mat); q.matrixAutoUpdate = false; q.frustumCulled = false; q.receiveShadow = true; q.matrix.makeTranslation(x, y, z); return q }
    for (const p of o.parts) { if (!on[p.on]) { const q = on[p.on] = new THREE.Group(); q.matrixAutoUpdate = false; g.add(q) } on[p.on].add(mesh(S.geo(p.geo), S.mat(p.pic, { hand: true, tone: 1.5, see: !!o.sight.scope, paint: o.paint[3] ? o.paint : null }), ...p.at)) }
    if (o.sight.lens) { const [x, y, z, w, h] = o.sight.lens, q = mesh(new THREE.PlaneGeometry(w, h), this.glass, x, y, z); q.receiveShadow = false; q.renderOrder = 9; on[o.sight.on || 'gun'].add(q) }
    const set = { key, id, g, on, o, L: o.L, st, small: o.L.small ? 1 : 0 }
    if (o.L.pump) { const M = S.mat('shotgun', { hand: true }), one = i => { const q = mesh(S.geo('shotgun.shell'), M); g.add(q); if (i >= 0) q.matrix.makeRotationX(HP).setPosition(-.0302, -.0468, -.0495 - .0252 * i); return q }; set.spare = [0, 1, 2, 3, 4, 5].map(one); set.shell = one(-1); set.shell.visible = false }
    this.root.add(g); return (this.sets[key] = set)
  }
  use(gun) {
    if (this.set) this.set.g.visible = false; this.set = gun ? this.build(gun.id, gun.rarity | 0) : null; if (!gun) return; const { o, st } = this.set, U = this.glass.uniforms; this.set.g.visible = true; this.spent = gun.mag <= 0; this.locked = gun.mag <= 0 && !!o.L.lock; this.boltT = this.since = 9
    U.uKind.value = o.sight.scope ? 3 : o.sight.ring ? 1 : 0; U.uGlow.value.set(...o.glow); U.uDrop.value = st.vel ? 9.81 * 100 / (2 * st.vel * st.vel) : 0; this.f = st.kick.freq; this.z = st.kick.damp
  }
  // One shot: a hard push back and up that the spring brings home before the next one. Left and right take turns in a fixed order, no dice.
  // The first shot after a rest kicks hardest. None of this moves the camera or the aim.
  fire(gun) { // no gun: whoever fired died before this picture was drawn
    const set = this.set; if (!set || !gun) return; const K = set.st.kick, a = this.aim, side = [.55, -.35, .9, -.7, .2, -1, .75, -.15][this.shots++ % 8], f = this.f, z = this.z, k = this.k
    const eye = set.o.sight.lens ? Math.abs(set.o.sight.eye + set.o.sight.lens[2]) : Math.abs(set.o.sight.eye) + .05, hard = 1 + .3 * Math.min(1, this.since / .5), back = lerp(K.back * 1.75, Math.min(K.back * 1.5, eye * .3), a) * hard; k.z.v += kickFor(back, f, z); k.p.v += kickFor(K.up * DEG * (2.7 - 1.75 * a) * hard, f, z); k.y.v += kickFor(K.side * DEG * side * (1.7 - 1.15 * a), f, z); k.r.v += kickFor(K.side * DEG * -side * (5.4 - 2.6 * a), f * .8, z); k.b.v += back * 1.7
    this.boltT = 0; this.trig = 1; this.since = 0; this.lookT = 9; if (gun.mag <= 0 && set.L.lock) this.locked = true; this.spent = gun.mag <= 0
  }
  reload(e) { this.rl = { empty: !!e.empty }; this.mark = 0; this.lookT = 9 }
  // info: { dyaw, dpitch } how far the eyes turned since the last picture.
  update(dt, me, info) {
    reset(); const gun = me.guns[me.slot], W = this.w, k = this.k, go = (n, to, r) => { W[n] += (to - W[n]) * (1 - Math.exp(-dt * r)); if (Math.abs(to - W[n]) < .0005) W[n] = to }, act = me.act, hand = me.hand, sp = Math.hypot(me.vx, me.vz), T = me.handT
    this.t += dt; this.since += dt; this.thrown += dt; this.lookT += dt
    // Which hands: with the gun, or empty in the air, in the water, at the wheel, on the ground.
    const kind = me.state === 'fall' ? 'fall' : me.state === 'chute' ? 'chute' : act === 'swim' ? 'swim' : act === 'drive' ? 'drive' : me.state === 'down' ? 'crawl' : hand === 'mantle' ? 'mantle' : !gun ? 'fists' : 'gun'
    if (kind !== 'gun') this.last = kind; this.kind = kind; const free = kind !== 'gun'; go('free', free ? 1 : 0, free ? 16 : 11)
    // Changing guns: the old one goes down in the first part, the new one comes up in the second.
    const key = gun ? gun.id + (gun.rarity | 0) : ''; if (hand === 'swap') { if (T < .4 && this.set && this.set.key !== key) this.out = Math.max(this.out, ease(T / .4)); else { if (this.set?.key !== key) this.use(gun); this.out = 1 - ease((T - .4) / .6) } } else { if ((this.set?.key || '') !== key) { this.use(gun); this.out = 1 } this.out *= Math.exp(-dt * 12) }
    const hide = clamp(Math.max(this.out, W.free)), set = this.set, rl = hand === 'reload', shells = set?.st.shells, pl = hand === 'plate', nade = hand === 'nade', butt = hand === 'melee'; this.aim = 0
    if (!rl) this.rl = null; else if (!this.rl) this.rl = { empty: gun && gun.mag === 0 }
    W.ads = me.aimT; go('sprint', act === 'sprint' && !hand ? 1 : 0, 10); go('slide', act === 'slide' ? 1 : 0, 13); go('crouch', me.stance !== 'stand' ? 1 : 0, 8); go('load', rl && shells ? 1 : 0, 10); go('nade', nade || this.thrown < .16 ? 1 : 0, 14); go('low', hand === 'revive' ? 1 : 0, 9)
    const RT = rl && !shells ? T : 0, R = rl && !shells ? Math.min(ramp(RT, 0, .14), 1 - ramp(RT, .86, 1)) : 0, PT = pl ? T : 0, PK = pl ? Math.min(ramp(PT, 0, .16), 1 - ramp(PT, .84, 1)) : 0, BT = butt ? T : 0
    // Springs, exact for any picture length.
    spring(k.z, dt, this.f, this.z); spring(k.p, dt, this.f, this.z); spring(k.y, dt, this.f, this.z); spring(k.r, dt, this.f * .8, this.z); spring(k.b, dt, 3.2, .85); spring(k.land, dt, 3.4, .6); this.trig = Math.max(0, this.trig - dt * 9)
    // Sway behind the eyes, steps, breath.
    const A = ease(W.ads), scope = !!set?.o.sight.scope, iron = set && !set.o.sight.lens, loose = 1 - A * (iron || scope ? .985 : .95), rate = dt > 0 ? 1 / dt : 0, sw = 1 - Math.exp(-dt * 11)
    this.sx += (clamp(-info.dyaw * rate * .011, -.065, .065) - this.sx) * sw; this.sy += (clamp(info.dpitch * rate * .011, -.055, .055) - this.sy) * sw
    this.pace += ((me.ground ? clamp(sp / 4.5, 0, 1.55) : 0) - this.pace) * (1 - Math.exp(-dt * 9)); if (me.ground) this.stride += dt * sp * 1.72 / (1 + .16 * W.sprint)
    const s = this.stride, amp = this.pace * loose * (act === 'slide' ? .15 : 1), run = W.sprint, bx = Math.sin(s) * (.0062 + .015 * run) * amp, by = (-(Math.cos(s) ** 2) * (.0078 + .012 * run) + .004) * amp, br = (Math.sin(this.t * 1.35) * .0016 + Math.sin(this.t * .7) * .0008) * (me.stance === 'prone' ? .4 : 1) * lerp(1, .12, A), side = clamp((me.vx * -Math.cos(me.yaw) + me.vz * Math.sin(me.yaw)) / 5, -1, 1)
    this.lean += (side - this.lean) * (1 - Math.exp(-dt * 8)); this.fallK += (clamp(-me.vy * .02, -.05, .05) * (me.ground ? 0 : 1) - this.fallK) * (1 - Math.exp(-dt * 9)); this.L.sh.set(0, 0, 0); this.R.sh.set(0, 0, 0); this.plate.visible = this.frag.visible = this.can.visible = false; for (let i = 0; i < 4; i++) this.straps[i].visible = false
    if (set) {
      const { L, o, small } = set, PO = L.pose, SI = o.sight, P = this.P, D = this.D, mix = (a, n) => { if (n > 0) for (let i = 0; i < 6; i++) P[i] += (a[i] - P[i]) * n }; for (let i = 0; i < 6; i++) P[i] = PO.hip[i]
      mix(PO.crouch, W.crouch * (1 - A)); mix(PO.sprint, ease(W.sprint) * (1 - R)); mix(MORE.slide[small], ease(W.slide) * (1 - R)); if (this.lookT < 3.1) { const t = this.lookT; mix(MORE.look0[small], ramp(t, 0, .35) * (1 - ramp(t, 2.75, 3.1))); mix(MORE.look1[small], ramp(t, 1.25, 1.65) * (1 - ramp(t, 2.6, 3.05))) }
      D[1] = -SI.y; D[2] = SI.eye; mix(D, A); mix(PO.reload, R); if (PO.load) mix(PO.load, ease(W.load)); mix(PO.toss, ease(W.nade)); mix(MORE.plate[small], PK); mix(MORE.reach[small], ease(W.low)); if (butt) { mix(MORE.butt0[small], ramp(BT, 0, .16) * (1 - ramp(BT, .2, .34))); mix(MORE.butt1[small], ramp(BT, .16, .3) * (1 - ramp(BT, .48, .95))) } mix(PO.away, ease(hide))
      // The reload has weight: the gun follows the hand that pulls and pushes.
      if (R > 0) { P[0] += (small ? -.02 : .015) * R; P[1] += (small ? .035 : .045) * R; P[2] -= (small ? .02 : .1) * R; P[3] += (small ? .07 : .02) * R; P[4] -= (small ? 0 : .12) * R; P[5] -= (small ? .2 : .5) * R; const t = RT, pull = ramp(t, .15, .2) * (1 - ramp(t, .22, .34)), push = ramp(t, .585, .645) * (1 - ramp(t, .67, .8)); P[1] += -.012 * pull + .017 * push; P[3] += -.05 * pull + .06 * push; P[5] += .1 * ramp(t, .3, .42) * (1 - ramp(t, .52, .62)) }
      const p = this.p.set(P[0] + bx + this.sx * .18 * loose - this.lean * .006 * loose, P[1] + by + br - this.sy * .14 * loose + k.land.x * lerp(1, .15, A) + this.fallK * loose * .5, P[2] + k.z.x + k.b.x * (1 - .6 * A) + .004 * amp * Math.sin(s * 2))
      const e = this.e.set(P[3] + br * 1.6 * loose + k.p.x - this.sy * loose + .006 * amp * Math.cos(s * 2) + this.fallK * loose, P[4] + k.y.x + this.sx * loose * 1.1 + bx * .6 * (1 + run * 2), P[5] + k.r.x - this.lean * .035 * loose + this.sx * .5 * loose + bx * (1.2 + run * 1.5))
      // While you aim the kick turns the gun around its sight, so the sight stays in front of your eye.
      if (A > .01) { const c = v(0, SI.y, SI.lens ? SI.lens[2] : -.06), d = vc(c).applyQuaternion(turn(e.x - P[3], e.y - P[4], e.z - P[5])).sub(c); p.addScaledVector(d, -A) } this.aim = A * (1 - hide); { const g = SI.scope ? SI.scope / Math.abs(SI.eye + SI.lens[2]) : small ? .026 : .058; held.uClear.value.set(g, g * (SI.scope ? 1.2 : 1.55), this.aim) }
      const G = this.G.compose(p, turn(e.x, e.y, e.z), ONE); set.g.matrix.copy(G); set.g.visible = hide < .985
      if (scope) { const c = va(SI.lens).applyMatrix4(G), op = ramp(W.ads, .55, .98) * (1 - hide); held.uSee.value.set(c.x, c.y, c.z, SI.scope * op); this.glass.uniforms.uOpen.value = op } else held.uSee.value.w = 0
      this.parts(dt, set, rl && !shells ? RT : -1); this.right(dt, set, me); this.left(set, me, T, PT, PK, nade)
    }
    if (!set || W.free > .001) this.empties(dt, me, sp, info, set ? ease(W.free) : 1)
    this.L.pose(v(-.12, -.28, -.05 - .05 * W.ads), v(-.75, -1, .1)); this.R.pose(v(.19, -.27, .08), v(.75, -1, .15))
  }
  // Slide, bolt, pump, trigger, magazine. t: how far the reload is, or -1.
  parts(dt, set, t) {
    const { L, on, st } = set, k = this.k, put = (n, z) => { const g = on[n]; if (g) { g.matrix.makeTranslation(0, 0, z); g.matrixWorldNeedsUpdate = true } }, ev = (n, x) => { if (!(this.mark & 1 << n) && t >= x) { this.mark |= 1 << n; return true } return false }
    this.boltT = Math.min(9, this.boltT + dt); const fast = Math.min(.075, st.gap * .7); let back = this.locked && L.lock ? 1 : this.boltT < fast ? Math.sin(Math.min(1, this.boltT / fast + .12) * Math.PI) : 0, pump = 0, pull = 0; this.boltK = 0
    if (st.pump) { // worked by hand after every shot
      const from = st.pump, u = (this.since - from) / Math.min(L.turn ? 1.05 : .5, st.gap - from - .04); if (this.since < from) this.outM = this.inM = 0
      if (L.turn) this.boltK = clamp(u); else { back = 0; if (u > 0 && u < 1) back = pump = ramp(u, .05, .38) * (1 - ramp(u, .48, .82)) }
      if (u > .4 && u < 1 && !this.outM) { this.outM = 1; this.on('eject'); k.p.v += 5 * DEG; k.z.v += .12 } if (u > (L.turn ? .66 : .8) && u < 1 && !this.inM) { this.inM = 1; k.z.v -= .25; k.p.v -= 9 * DEG }
    }
    this.pumpK = pump; { const [x, y, z] = L.trig, g = on.trigger; if (g) { g.matrix.makeTranslation(x, y, z).multiply(rotX(-this.trig * .3)).multiply(at(-x, -y, -z)); g.matrixWorldNeedsUpdate = true } }
    let mx = 0, my = 0, mz = 0, rot = 0, carry = 0, bolt = 0, gone = false; if (st.shells && this.rl) this.locked = false
    if (t >= 0) {
      const [ax, ay, az] = L.axis || [0, -1, 0], down = ramp(t, .17, .25), off = ramp(t, .235, .37), up = ramp(t, .385, .585), seat = ramp(t, .61, .665), D = .11, E = this.rl?.empty && !!L.catch
      if (t < .38) { mx = ax * D * down - .12 * off; my = ay * D * down - .24 * off; mz = az * D * down + .12 * off; rot = L.catch ? .12 * down + .5 * off : .3 * off } else { const g = .1 * (1 - seat); mx = -.1 * (1 - up) + ax * g; my = -.26 * (1 - up) + ay * g; mz = .13 * (1 - up) + az * g + (az ? 0 : .012 * (1 - seat)); rot = .45 * (1 - up) + (az ? 0 : .09 * (1 - seat)) }
      carry = ramp(t, .03, .15) * (1 - ramp(t, E ? .69 : .74, E ? .77 : .93)); gone = t > .36 && t < .4; if (E) { bolt = ramp(t, .69, .78) * (1 - ramp(t, .84, .97)); if (L.catch.pull) pull = ramp(t, .735, .785) * (t < .79 ? 1 : 0) }
      if (ev(0, .17)) k.p.v -= 7 * DEG; if (ev(1, .655)) { k.p.v += 16 * DEG; k.z.v -= .3; k.y.v += 5 * DEG } if (this.rl?.empty && ev(2, .79)) { this.locked = false; this.boltT = fast * .45; k.z.v -= .35; k.r.v += 30 * DEG }
    }
    if (t >= 0 && L.tube) { const u = 1 - ramp(t, .4, .59), g = .175 * (1 - ramp(t, .62, .7)); mx = -.22 * u; my = -.44 * u; mz = .2 * u - g; rot = .8 * u; if (t > .7) this.spent = false; carry = ramp(t, .2, .36) * (1 - ramp(t, .72, .86)) }   // a rocket goes in from the front
    if (t >= 0 && L.turn && this.rl?.empty) this.boltK = clamp((t - .7) / .27) % 1   // an empty magazine: the bolt brings up the first round
    this.carry = carry; this.boltHand = bolt; this.pullK = pull
    if (L.turn) { const u = this.boltK, h = on.handle, up = ramp(u, .2, .32) * (1 - ramp(u, .7, .8)), dr = ramp(u, .34, .48) * (1 - ramp(u, .52, .68)); this.lift = up; this.draw = dr; back = dr; if (h) { const [x, y, z] = L.turn.axis; h.matrix.makeTranslation(x, y, z + dr * L.bolt).multiply(m().makeRotationZ(up * L.turn.angle)).multiply(at(-x, -y, -z)); h.matrixWorldNeedsUpdate = true } }
    put('bolt', Math.max(back, pull) * L.bolt); put('slide', back * L.bolt); put('pump', pump * (L.pump || 0)); if (L.catch?.pull) put('charge', pull * L.catch.pull)
    const mm = this.MM; if (on.mag) { const [x, y, z] = L.pivot; mm.makeTranslation(mx + x, my + y, mz + z).multiply(rotX(rot)).multiply(at(-x, -y, -z)); on.mag.matrix.copy(mm); on.mag.visible = L.tube ? (t >= 0 ? t > .34 : !this.spent) : !gone; on.mag.matrixWorldNeedsUpdate = true } else mm.identity()
    set.g.matrixWorldNeedsUpdate = true
  }
  right(dt, set, me) {
    const L = set.L, G = this.G, H = L.hand, A = this.R, F = A.F; this.idx += ((this.w.ads > .3 || this.trig > 0 || me.cmd.fire ? 1 : 0) - this.idx) * Math.min(1, dt * 14); const i = this.idx, t = H.t || RT_
    A.p.set(...H.p).applyMatrix4(G); A.f.set(...H.f).normalize().transformDirection(G); A.n.set(...H.n).normalize().transformDirection(G); for (let j = 0; j < 5; j++) F.t[j] = t[j] || 0
    F.i[0] = .42 + .22 * i; F.i[1] = .38 + .75 * i; F.i[2] = .2 + .35 * i; F.m[0] = 1.12; F.m[1] = F.r[1] = 1.35; F.r[0] = 1.18; F.p[0] = 1.25; F.p[1] = 1.3; F.m[2] = F.r[2] = F.p[2] = .7
    const u = this.boltK; if (L.turn && u > 0 && u < 1) { // off the grip, onto the bolt
      const T = L.turn, w = ramp(u, .02, .18) * (1 - ramp(u, .82, .99)), a = this.lift * T.angle, kx = T.knob[0] - T.axis[0], ky = T.knob[1] - T.axis[1], c = Math.cos(a), n = Math.sin(a)
      A.goal(v(T.axis[0] + kx * c - ky * n + .014, T.axis[1] + kx * n + ky * c - .004, T.knob[2] + this.draw * L.bolt + .02).applyMatrix4(G), v(-.55, .25, -.8).normalize().transformDirection(G), v(-.8, -.35, -.35).normalize().transformDirection(G), w); for (const q of [F.i, F.m, F.r, F.p]) { q[0] = lerp(q[0], .75, w); q[1] = lerp(q[1], 1.05, w) }
    }
  }
  // Bends the left hand's goal towards another one by k. M: which space that goal is in.
  to(g, k, M) { if (k <= 0) return; this.L.goal(va(g.p).applyMatrix4(M), va(g.f).normalize().transformDirection(M), va(g.n).normalize().transformDirection(M), k); if (g.o !== undefined) this.shut += (g.o - this.shut) * k; if (g.t && k > .5) this.grip = g.t }
  keys(K, t, end) { // along a row of keys, starting from the hand's place on the gun and ending there
    const A = this.L; for (let i = 0; i <= K.length; i++) { const x1 = i < K.length ? K[i][0] : end; if (t > x1 && i < K.length) continue; const x0 = i ? K[i - 1][0] : 0, u = ease((t - x0) / (x1 - x0)), z = (j, own) => (i ? va(K[i - 1][j]) : vc(own)).lerp(i < K.length ? va(K[i][j]) : vc(own), u); A.goal(z(1, A.p), z(2, A.f), z(3, A.n), 1); return }
  }
  left(set, me, T, PT, PK, nade) {
    const { L, o } = set, G = this.G, H = o.left, W = this.w, A = this.L, k = this.k; this.shut = H.o; this.grip = H.t || HOLDT
    A.p.set(H.p[0], H.p[1], H.p[2] + this.pumpK * (L.pump || 0)).applyMatrix4(G); A.f.set(...H.f).normalize().transformDirection(G); A.n.set(...H.n).normalize().transformDirection(G)
    if (L.mag && this.carry > 0) { this.to(L.mag, this.carry, m().multiplyMatrices(G, this.MM)); if (this.carry > .5) this.grip = HOLDT; this.shut -= .35 * Math.sin(Math.PI * clamp(this.carry)) * this.shut }
    if (L.catch && this.boltHand > 0) { const C = L.catch, c = this.CT; c.f = C.f; c.n = C.n; c.p[0] = C.p[0]; c.p[1] = C.p[1]; c.p[2] = C.p[2] + this.pullK * (C.pull || 0); this.to(c, this.boltHand, G) }
    if (set.spare) { // shells from the side of the gun into its belly, one by one
      const have = Math.min(6, me.ammo[set.st.ammo] || 0); for (let i = 0; i < 6; i++) set.spare[i].visible = i < have; set.shell.visible = false
      if (W.load > .01) { const j = Math.max(0, Math.min(5, have - 1)), t = me.hand === 'reload' ? T : 1, push = ramp(t, .56, .78), U = this.UT, l = ease(W.load); U.p[0] = UNDER.p[0]; U.p[1] = UNDER.p[1] + .012 * push; U.p[2] = UNDER.p[2] - .045 * push; this.to(SPARES[j], l, G); this.to(U, l * ramp(t, .12, .5) * (1 - ramp(t, .84, 1)), G)
        if (t > .1 && t < .78) { const g = ramp(t, .12, .5), s = set.shell; s.visible = true; s.matrix.makeRotationX((1 - g) * 1.4 + .22 * g * (1 - push)).setPosition(v(-.036, -.03, -.0495 - .0252 * j).lerp(v(0, -.058, -.052), g).add(v(0, .02 * push, -.055 * push))); s.matrixWorldNeedsUpdate = true; set.spare[j].visible = false; if (t > .7 && this.lastT <= .7) { k.p.v += 9 * DEG; k.z.v -= .12 } } this.lastT = t }
    }
    if (PK > 0) { this.keys(PLATE, PT, 1); this.shut = .52; this.grip = PLT; if (PT > .12 && PT < .8) { const u = v().crossVectors(A.n, A.f).normalize(); this.plate.matrix.makeBasis(u, A.f, A.n).setPosition(vc(A.p).addScaledVector(A.n, .012).addScaledVector(A.f, .1)); this.plate.visible = true; this.plate.matrixWorldNeedsUpdate = true } if (PT < .3) this.plateMark = 0; else if (PT > .62 && !this.plateMark) { this.plateMark = 1; k.land.v -= .28 } }
    const go = this.thrown < .3; if (nade || go) { // the pin while you hold, the throw when you let go
      const t = go ? .41 + this.thrown * 1.75 : Math.min(.41, T * .41); this.keys(THROW, t, .94); this.shut = t < .12 ? .55 : t < .47 ? .72 : t < .62 ? .14 : .7; this.grip = HOLDT
      if (t > .1 && t < .47) { const c = this.smoke ? this.can : this.frag, u = v().crossVectors(A.n, A.f).normalize(); if (u.y < 0 && t < .32) u.negate(); c.visible = true; c.matrix.makeBasis(v().crossVectors(u, A.n), u, A.n).setPosition(vc(A.p).addScaledVector(A.n, .021).addScaledVector(A.f, .012).addScaledVector(u, .012)); c.matrixWorldNeedsUpdate = true; c.pin.visible = t < .27 }
    }
    if (W.low > .01) this.to(REACH, ease(W.low), IDENT); A.close(this.shut, this.grip)
  }
  // Hands without a gun, both sides at once; k blends them over what the gun hands do.
  empties(dt, me, sp, info, k) {
    const kind = this.kind === 'gun' ? this.last : this.kind, t = this.t, sprint = this.w.sprint; if (this.kind !== 'gun') this.swimT += dt * (kind === 'swim' ? .45 + sp * .22 : kind === 'crawl' ? sp * .95 : 1)
    if (me.hand === 'melee' && me.handT < .06 && this.lastFist > .1) this.fist = -this.fist; this.lastFist = me.hand === 'melee' ? me.handT : 1
    for (const s of [-1, 1]) { // -1 is the left hand
      const A = s < 0 ? this.L : this.R, p = v(), f = v(), n = v(); let o = .5, th = HOLDT; const set = (H, x = 0, y = 0, z = 0) => { p.set(-s * H.p[0] + s * x, H.p[1] + y, H.p[2] + z); f.set(-s * H.f[0], H.f[1], H.f[2]); n.set(-s * H.n[0], H.n[1], H.n[2]); o = H.o; th = H.t }
      if (kind === 'swim') { const u = this.swimT % 1, out = ramp(u, .32, .72), back = ramp(u, .74, .98), reach = ramp(u, 0, .28), w = out * (1 - back); p.set(s * lerp(lerp(.07, .42, out), .07, back), -.17 - .07 * w + Math.sin(t * 1.3) * .006, lerp(lerp(-.3, -.56, reach) + .3 * out, -.3, back)); f.set(s * lerp(-.1, .9, w), .02, -1); n.set(s * lerp(.35, .8, out), -.75, lerp(-.1, .75, w)); o = .14; th = FLAT }
      else if (kind === 'crawl') { const u = (this.swimT + (s > 0 ? .5 : 0)) * 6.283; set(FREE.crawl, 0, Math.max(0, Math.cos(u)) * .05, -Math.sin(u) * .1) }
      else if (kind === 'mantle') { const u = me.hand === 'mantle' ? me.handT : 1, up = ramp(u, 0, .2), push = ramp(u, .25, .85); p.set(s * .19, lerp(-.24, -.02, up) - .36 * push, lerp(-.3, -.42, up) + .16 * push); f.set(s * -.12, .3 - .4 * push, -1); n.set(0, -1, -.25); o = .24; th = FLAT }
      else if (kind === 'drive' && this.wheel) { const w = this.wheel[s < 0 ? 0 : 1]; p.copy(w.p); f.copy(w.f); n.copy(w.n); o = 1.12 }
      else if (kind === 'fall') { const dive = me.cmd.mz > .3 ? 1 : 0; this.dive = (this.dive || 0) + (dive - (this.dive || 0)) * (1 - Math.exp(-dt * 3)); set(FREE.fall, Math.sin(t * 5.1 + s) * .006 + .02 * this.dive, Math.sin(t * 7.3 + s * 2) * .008 - .07 * this.dive, .16 * this.dive); A.sh.set(s * .1 * k, .06 * k, 0) }
      else if (kind === 'chute') { const j = s < 0 ? 0 : 1, pull = clamp(me.cmd.mx * s) * .13 + clamp(-me.cmd.mz) * .12; this.pull[j] += (pull - this.pull[j]) * (1 - Math.exp(-dt * 6)); set(FREE.chute, 0, -this.pull[j] + Math.sin(t * 1.7 + s) * .004); A.sh.set(0, .1 * k, 0); const fx = p.x - s * .004, fy = p.y + .035, fz = p.z - .012, u = s < 0 ? 0 : 2; this.strap(u, fx, fy, fz, s * .3, 1.35, -.62); this.strap(u + 1, fx, fy, fz, s * .2, -.42, -.16) }
      else { set(FREE.fists, Math.sin(this.stride) * .012 * this.pace, -(Math.cos(this.stride) ** 2) * .014 * this.pace + Math.sin(t * 1.4) * .003 - .05 * sprint, Math.sin(this.stride) * s * .09 * sprint); if (me.hand === 'melee' && s === this.fist) { const u = ramp(me.handT, .06, .26) * (1 - ramp(me.handT, .34, .8)); p.lerp(v(s * .03, -.07, -.72), u); f.normalize().lerp(v(-s * .1, .15, -1), u); n.normalize().lerp(v(0, -1, 0), u) } }
      p.y += this.k.land.x; A.goal(p, f.normalize(), n.normalize(), k); if (k > .5) A.close(o, th)
    }
  }
  // Puts everything in front of the camera and tells where things leave the gun, as points in the world that lie on the same spot of the picture.
  place(cam) {
    this.root.matrix.copy(cam.matrixWorld); this.root.matrixWorldNeedsUpdate = true; const T = Math.tan(cam.fov * Math.PI / 360), dr = this.kind === 'drive' ? ease(this.w.free) : 0, k = held.uF.value = lerp(T / TAN, 1, dr), w = this.world, set = this.set, to = (a, out) => { out.set(a[0], a[1], a[2]).applyMatrix4(this.G); out.x *= k; out.y *= k; return out.applyMatrix4(cam.matrixWorld) }
    w.right.setFromMatrixColumn(cam.matrixWorld, 0); w.up.setFromMatrixColumn(cam.matrixWorld, 1); if (set) { to(set.o.muzzle, w.muzzle); to(set.L.port, w.port); w.dir.set(0, 0, -1).transformDirection(this.G).transformDirection(cam.matrixWorld) } else w.muzzle.copy(cam.position)
    const d = v(0, 0, -1).transformDirection(this.G), U = this.glass.uniforms, far = 1 - ramp(this.aim, .6, .95); U.uTan.value.set(T * cam.aspect, T); U.uDot.value.set(d.x / -d.z / T / cam.aspect * far, d.y / -d.z / T * far)
  }
}
const RT_ = [.35, .25, .35, .3, 0]
