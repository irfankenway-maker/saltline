// How one person stands, moves, aims, gets hit. No drawing, no garbage: everything is flat numbers, so 47 of them cost well under a millisecond.
// Space: x to the left hand, y up, z where the person aims (yaw 0). A posture fills a small control rig (`C`): hips, spine, head, ankles and
// wrists with the way knees and elbows point. `solve()` turns it into 22 bones. A new posture fades out of the last picture, so nothing pops.
import { clamp, sm, wrap, mix, ease, mul, unmul, rot, axis, euler, lerpq, part, frame, mat } from './maths.js'
export const BONES = 22
const HIP = 0, SP = 1, CH = 3, NE = 4, HE = 5, SL = 6, AL = 7, SR = 10, AR = 11, UL = 14, UR = 18
// The control rig: where each thing starts.
const HP = 0, HQ = 3, S1 = 7, S2 = 11, S3 = 15, NK = 19, HD = 23, QL = 27, QR = 31, LL = 35, LR = 45, TL = 55, TR = 59, WL = 63, WR = 73, SIZE = 83
const QUATS = [HQ, S1, S2, S3, NK, HD, QL, QR, LL + 3, LR + 3, TL, TR, WL + 3, WR + 3], VECS = [HP, LL, LL + 7, LR, LR + 7, WL, WL + 7, WR, WR + 7]
const PAR = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 3, 10, 11, 12, 0, 14, 15, 16, 0, 18, 19, 20]
const t0 = new Float64Array(16), t1 = new Float64Array(16), t2 = new Float64Array(16), t3 = new Float64Array(16), v0 = new Float64Array(3), v1 = new Float64Array(3), G = new Float64Array(12)
const l0 = new Float64Array(BONES * 4), w0 = new Float64Array(BONES * 4), p0 = new Float64Array(BONES * 3)

// What is the same for everybody with this body: bones, lengths, how the hands are made.
export function makeModel(rec, clips) {
  const J = new Float64Array(rec.J.flat()), D = new Float64Array(BONES * 3); for (let i = 1; i < BONES; i++) for (let c = 0; c < 3; c++) D[i * 3 + c] = J[i * 3 + c] - J[PAR[i] * 3 + c]
  const len = i => Math.hypot(D[i * 3], D[i * 3 + 1], D[i * 3 + 2]), m = { J, D, hip: J[1], clips, inv: new Float64Array(8), rest: new Float64Array(8 * 4), len: [len(8), len(9), len(12), len(13), len(15), len(16), len(19), len(20)], ank: J[16 * 3 + 1], hand: new Float64Array(6) }
  m.inv.set(rec.hand.Left.inv, 0); m.inv.set(rec.hand.Right.inv, 4)
  const rest = (k, a, b, nx, ny, nz) => { if (nx === undefined) { const u = D.subarray(a * 3, a * 3 + 3), l = D.subarray(b * 3, b * 3 + 3); nx = u[1] * l[2] - u[2] * l[1]; ny = u[2] * l[0] - u[0] * l[2]; nz = u[0] * l[1] - u[1] * l[0] } frame(t0, 0, D[a * 3], D[a * 3 + 1], D[a * 3 + 2], nx, ny, nz); t1[0] = -t0[0]; t1[1] = -t0[1]; t1[2] = -t0[2]; t1[3] = t0[3]; m.rest.set(t1.subarray(0, 4), k * 4); frame(t0, 0, D[b * 3], D[b * 3 + 1], D[b * 3 + 2], nx, ny, nz); t1[0] = -t0[0]; t1[1] = -t0[1]; t1[2] = -t0[2]; t1[3] = t0[3]; m.rest.set(t1.subarray(0, 4), (k + 1) * 4) }
  rest(0, 8, 9); rest(2, 12, 13); rest(4, 15, 16, 1, 0, 0); rest(6, 19, 20, 1, 0, 0)
  for (const [k, s] of [[0, 'Left'], [3, 'Right']]) { const h = (k ? 13 : 9) * 3; for (let c = 0; c < 3; c++) m.hand[k + c] = (rec.hand[s].tip[c] - J[h + c]) }
  return m
}
// Reads the motion capture and lines up walk, run, crouch: phase 0 is the left heel coming down in all of them.
export function makeClips(json, buf) {
  const C = {}
  for (const k in json.clips) { const e = json.clips[k]; C[k] = { n: e.n, v: e.v, loop: e.loop, q: new Int16Array(buf, e.q, e.n * BONES * 4), r: new Int16Array(buf, e.r, e.n * 3), at: 0, step: 1 } }
  return C
}
export function alignClips(m) {
  const C = new Float64Array(SIZE)
  for (const k of ['walk', 'run', 'crouch', 'creep']) {
    const c = m.clips[k]; if (c.done) continue; c.done = 1; let best = -9; const z = ph => (clip(m, k, ph + c.at, C), C[LL + 2])
    c.at = 0; for (let i = 0, at = 0; i < c.n; i++) { clip(m, k, i / c.n, C); if (C[LL + 2] > best) { best = C[LL + 2]; at = i / c.n } if (i === c.n - 1) c.at = at }
    const to = k === 'run' ? .22 : .45; c.per = (z(.08) - z(to)) / (to - .08); c.duty = k === 'run' ? .34 : .5; c.on = k === 'run' ? .03 : 0 // metres the standing foot goes back in one whole cycle, and which part of it the foot stands
  }
}
// One moment of a clip into a control rig. ph 0..1
function clip(m, k, ph, C) {
  const c = m.clips[k], n = c.n, q = c.q; let t = ph * n; if (c.loop) { t %= n; if (t < 0) t += n } else t = clamp(t, 0, n - 1.001)
  const i = Math.floor(t), j = c.loop ? (i + 1) % n : Math.min(n - 1, i + 1), f = t - i, a = i * BONES * 4, b = j * BONES * 4
  for (let o = 0; o < BONES * 4; o += 4) {
    const s = q[a + o] * q[b + o] + q[a + o + 1] * q[b + o + 1] + q[a + o + 2] * q[b + o + 2] + q[a + o + 3] * q[b + o + 3] < 0 ? -f : f, r = 1 - f
    const x = q[a + o] * r + q[b + o] * s, y = q[a + o + 1] * r + q[b + o + 1] * s, z = q[a + o + 2] * r + q[b + o + 2] * s, w = q[a + o + 3] * r + q[b + o + 3] * s, l = 1 / (Math.sqrt(x * x + y * y + z * z + w * w) || 1)
    l0[o] = x * l; l0[o + 1] = y * l; l0[o + 2] = z * l; l0[o + 3] = w * l
  }
  const u = m.hip / 8192, r = c.r; for (let e = 0; e < 3; e++) p0[e] = (r[i * 3 + e] * (1 - f) + r[j * 3 + e] * f) * u
  fk(m, l0, w0, p0); grab(l0, w0, p0, C)
}
function fk(m, L, W, P) { const D = m.D; for (let e = 0; e < 4; e++) W[e] = L[e]; for (let i = 1; i < BONES; i++) { const p = PAR[i], a = i * 3; mul(W, i * 4, W, p * 4, L, i * 4); rot(P, a, W, p * 4, D[a], D[a + 1], D[a + 2]); P[a] += P[p * 3]; P[a + 1] += P[p * 3 + 1]; P[a + 2] += P[p * 3 + 2] } }
const cp = (o, i, a, j, n) => { for (let e = 0; e < n; e++) o[i + e] = a[j + e] }
function grab(L, W, P, C) {
  cp(C, HP, P, 0, 3); cp(C, HQ, W, 0, 4); cp(C, S1, L, 4, 4); cp(C, S2, L, 8, 4); cp(C, S3, L, 12, 4); cp(C, NK, L, 16, 4); cp(C, HD, L, 20, 4); cp(C, QL, L, SL * 4, 4); cp(C, QR, L, SR * 4, 4)
  limb(P, W, UL, C, LL); limb(P, W, UR, C, LR); cp(C, TL, L, 17 * 4, 4); cp(C, TR, L, 21 * 4, 4); limb(P, W, AL, C, WL); limb(P, W, AR, C, WR)
}
function limb(P, W, i, C, o) { const a = i * 3, b = a + 3, c = a + 6; cp(C, o, P, c, 3); cp(C, o + 3, W, (i + 2) * 4, 4); let l = 0; for (let e = 0; e < 3; e++) { C[o + 7 + e] = P[b + e] - (P[a + e] + P[c + e]) / 2; l += C[o + 7 + e] ** 2 } l = Math.sqrt(l); if (l < .02) { C[o + 7] = 0; C[o + 8] = 0; C[o + 9] = i >= UL ? 1 : -1 } else for (let e = 0; e < 3; e++) C[o + 7 + e] /= l }
function blend(A, B, t, O) { for (const o of VECS) for (let e = 0; e < 3; e++) O[o + e] = A[o + e] + (B[o + e] - A[o + e]) * t; for (const o of QUATS) lerpq(O, o, A, o, B, o, t) }

// How each kind of gun is held: hand, front hand (z forward here, from the grip), length to the muzzle, and where the stock goes.
export const HOLD = {
  rifle: { grip: [0, -.055, .01], fore: [0, .005, .29], muzzle: .55, stock: .2 }, smg: { grip: [0, -.055, .01], fore: [0, .0, .2], muzzle: .34, stock: .2 }, sniper: { grip: [0, -.055, .01], fore: [0, .0, .31], muzzle: .8, stock: .22 },
  shotgun: { grip: [0, -.05, .0], fore: [0, -.01, .31], muzzle: .6, stock: .21 }, lmg: { grip: [0, -.055, .01], fore: [0, -.01, .3], muzzle: .62, stock: .2 }, launcher: { grip: [0, -.07, .02], fore: [0, -.05, .22], muzzle: .55, stock: .05 }, pistol: { grip: [0, -.04, 0], fore: [0, -.045, .01], muzzle: .16, stock: .47, one: 1 },
}
export const holdOf = kind => HOLD[kind] || (/pistol|hand/.test(kind || '') ? HOLD.pistol : /snip|mark/.test(kind || '') ? HOLD.sniper : /launch/.test(kind || '') ? HOLD.launcher : HOLD[kind] || HOLD.rifle)

const A = new Float64Array(SIZE), E = new Float64Array(SIZE), CLP = new Float64Array(SIZE)
const FALLBACK = { mode: 'stand' }
export class Pose {
  constructor(model, seed = 1) {
    this.m = model; this.C = new Float64Array(SIZE); this.S = new Float64Array(SIZE); this.W = new Float64Array(BONES * 4); this.P = new Float64Array(BONES * 3); this.gun = new Float64Array(7) /* place, turn: x right hand side.. see solve */
    this.seed = seed; this.reset()
  }
  reset() { this.pin = new Float64Array(10);
    this.mode = ''; this.fade = 1; this.fadeT = .2; this.ph = (this.seed * .37) % 1; this.t = this.seed * 7.7; this.by = null; this.vx = this.vz = 0; this.crouch = 0; this.aim = 0; this.run = 0; this.rl = this.pl = this.th = this.ml = -1; this.kick = 0; this.lift = 0; this.land = 0; this.turn = 0; this.air = 0; this.dir = 0; this.back = 0; this.holdK = 1
    this.open = [0, 0]; this.sp = new Float64Array(12); this.sv = new Float64Array(12); this.foot = new Float64Array(2); this.stag = 0; this.lean = 0; this.face = 0; this.pitch = 0; this.speed = 0; this.gy = 0
  }
  // ---- being hit: springs that push single parts. dir: where the bullet flies, in the person's own space; h: how high (0 feet .. 1 top); side: +1 left .. -1 right
  // sp: 0 torso pitch, 1 torso yaw, 2 torso roll, 3 head pitch, 4 head yaw, 5 head roll, 6 hips x, 7 hips z, 8 hips down, 9 left arm, 10 right arm, 11 gun dip
  hit(dx, dz, h, side, k, head) {
    const v = this.sv; if (this.mode === 'ragdoll') return; k *= 1.55
    if (head) { v[3] -= dz * 16 * k; v[4] += (side * dz - dx * .5) * 9 * k; v[5] -= dx * 14 * k; v[0] -= dz * 4 * k; v[8] += .5 * k }
    else if (h > .5) { v[0] -= dz * 8.5 * k; v[1] -= side * dz * 13 * k; v[2] -= dx * 7 * k; v[3] += dz * 5 * k; v[6] += dx * .8 * k; v[7] += dz * .8 * k; v[8] += .35 * k; v[side > 0 ? 9 : 10] += 9 * k; v[11] += 5 * k }
    else { v[8] += 1.5 * k; v[2] += side * 6 * k; v[0] += 5 * k; v[6] += dx * .5 * k; v[7] += dz * .5 * k; this.foot[side > 0 ? 0 : 1] = 1 }
  }
  stagger(dx, dz) { this.stag = 1; this.sx = dx; this.sz = dz; const v = this.sv; v[0] += 7; v[1] += dx * 9; v[2] -= dx * 8; v[3] += 7; v[8] += 1.6; v[6] += dx * 1.5; v[7] += dz * 1.5; v[11] += 11; v[9] += 12 }
  fire(k = 1) { this.kick = Math.min(1.4, this.kick + .75 * k) }
  go(mode, time) { if (this.mode === mode) return; if (this.mode) { this.S.set(this.C); this.fade = 0; this.fadeT = time } this.mode = mode; this.mt = 0 }

  // s: what the person does right now, see drive() in index.js
  update(dt, s) {
    const C = this.C, m = this.m; this.t += dt; this.mt = (this.mt || 0) + dt
    const sp = this.sp, sv = this.sv, h = Math.min(dt, .034)
    for (let i = 0; i < 12; i++) { const k = i < 3 ? 100 : i < 6 ? 130 : i < 9 ? 95 : 105, c = i < 3 ? 11.5 : i < 6 ? 13 : i < 9 ? 12.5 : 12; for (let n = dt > .02 ? 2 : 1, e = h / n; n--;) { sv[i] += (-k * sp[i] - c * sv[i]) * e; sp[i] += sv[i] * e } }
    sp[0] = clamp(sp[0], -.55, .6); sp[1] = clamp(sp[1], -.6, .6); sp[2] = clamp(sp[2], -.45, .45); sp[3] = clamp(sp[3], -.7, .6); sp[6] = clamp(sp[6], -.09, .09); sp[7] = clamp(sp[7], -.09, .09); sp[8] = clamp(sp[8], -.02, .13)
    this.kick *= Math.exp(-dt * 17); this.stag = Math.max(0, this.stag - dt / .62); this.foot[0] = Math.max(0, this.foot[0] - dt * 2.6); this.foot[1] = Math.max(0, this.foot[1] - dt * 2.6)
    this.vx += (s.vx - this.vx) * ease(11, dt); this.vz += (s.vz - this.vz) * ease(11, dt); const v = Math.hypot(this.vx, this.vz); this.speed = v
    this.pitch += (s.pitch - this.pitch) * ease(22, dt); this.aim += ((s.aim ? 1 : 0) - this.aim) * ease(s.aim ? 13 : 9, dt); this.crouch += ((s.mode === 'crouch' ? 1 : 0) - this.crouch) * ease(9, dt); this.run += ((s.sprint ? 1 : 0) - this.run) * ease(8, dt)
    const mode = s.mode === 'crouch' ? 'stand' : s.mode
    if (mode !== this.mode) this.go(mode, { stand: this.mode === 'prone' || this.mode === 'down' ? .5 : this.mode === 'air' ? .14 : .24, prone: .42, down: .5, slide: .16, air: .12, fall: .4, chute: .45, sit: .28, revive: .28, swim: .35, climb: .16 }[mode] || .22)
    switch (mode) {
      case 'prone': this.prone(dt, s, C); break
      case 'down': this.down(dt, s, C); break
      case 'slide': this.slide(dt, s, C); break
      case 'air': this.jump(dt, s, C); break
      case 'fall': this.freefall(dt, s, C); break
      case 'chute': this.hang(dt, s, C); break
      case 'sit': this.sit(dt, s, C); break
      case 'revive': this.kneel(dt, s, C); break
      case 'swim': this.swim(dt, s, C); break
      case 'climb': this.climb(dt, s, C); break
      default: this.ground(dt, s, C)
    }
    if (this.fade < 1) { this.fade = Math.min(1, this.fade + dt / this.fadeT); blend(this.S, C, sm(this.fade), C) }
    this.solve(dt, s, C)
  }

  // Standing, walking, running, crouching, in any direction.
  ground(dt, s, C) {
    const m = this.m, v = this.speed, c = this.crouch, K = m.clips
    // which way the legs go: hips turn into it, more than a right angle goes backwards
    const mv = sm((v - .15) / .5), dir = Math.atan2(this.vx, this.vz); this.back = Math.abs(dir) > (this.back ? 1.55 : 1.95) ? 1 : 0
    const want = v > .25 ? (this.back ? wrap(dir - Math.PI) : dir) : 0; this.dir += wrap(want - this.dir) * ease(10, dt)
    // standing still the feet stay where they are until the aim has turned far enough, then he steps round
    if (this.by === null) this.by = s.yaw; let off = wrap(this.by - s.yaw)
    if (v > .4) { this.by = s.yaw; off *= 1 - ease(9, dt); this.turn = 0 } else { if (Math.abs(off) > .85 && !this.turn) { this.turn = 1e-3; this.tf = off } if (this.turn) { this.turn += dt / (Math.abs(this.tf) > 1.6 ? .5 : .4); const k = sm(this.turn); off = this.tf * (1 - k); if (this.turn >= 1) { this.turn = 0; off = 0 } this.tf += wrap(this.lastYaw - s.yaw) } }
    if (Math.abs(off) > 1.5) off = Math.sign(off) * 1.5; this.by = s.yaw + off; this.lastYaw = s.yaw
    const hy = clamp(this.dir, -1.05, 1.05) * mv + off * (1 - mv), fy = this.dir * mv + off * (1 - mv)
    // pace: how much walk, run; longer steps before quicker ones
    // Faster means a quicker foot and more time in the air, not longer legs: `ts` one foot on the ground, `tc` half a cycle, `air` the rest.
    const wr = sm((v - 1.7) / 1.3), walk = K.walk, run = K.run, cr = K.crouch, vp = mix(mix(walk.per, run.per, wr), cr.per, c), fly = wr * (1 - c), tc = mix(mix(clamp(1.25 - .2 * v, .84, 1.3), .8 - .027 * v, wr), clamp(1.02 - .11 * v, .72, 1.3), c) / 2
    const ts = mix(tc, clamp(.34 - .03 * v, .13, .3), fly), duty = mix(.5, run.duty, fly), stride = v < .05 ? 1 : clamp(v * ts / (duty * vp), .45, c > .5 ? 1.6 : 1.3), on = v / (stride * vp), half = (this.ph - run.on * fly + 1) % .5
    const rate = half < duty ? on : (.5 - duty) / Math.max(.03, tc - ts)
    this.ph = (this.ph + dt * rate * (this.back ? -1 : 1) + 1) % 1; const ph = this.ph
    if (mv > .001) {
      if (c < .999) { if (wr < .999) { clip(m, 'walk', ph + walk.at, C); if (wr > .001) { clip(m, 'run', ph + run.at, A); blend(C, A, wr, C) } } else clip(m, 'run', ph + run.at, C) }
      if (c > .001) { if (c < .999) { clip(m, 'crouch', ph + cr.at, A); blend(C, A, c, C) } else clip(m, 'crouch', ph + cr.at, C) }
      for (const o of [LL, LR]) { const up = clamp((C[o + 1] - m.ank - .06) / .2, 0, 1); C[o + 2] *= C[o + 2] < 0 ? mix(stride, Math.min(1, stride), up) : stride; if (c > 0) C[o] *= 1 + .25 * c } // a foot in the air behind him is not stretched
      C[HP + 1] -= c * .11 * m.hip
    }
    if (mv < .999) { this.idle(s, E, c); if (mv > .001) blend(E, C, mv, C); else C.set(E) }
    // turn all of it
    this.yawAll(C, hy, fy)
    // a foot that stands stays on its piece of ground; what is left over is let go in the air
    { const Z = this.pin; for (let i = 0; i < 10; i += 5) { const o = i ? LR : LL, t = (i ? UR + 3 : UL + 3) * 3; rot(v0, 0, C, o + 3, m.D[t], m.D[t + 1], m.D[t + 2]); const on = v > .3 && C[o + 1] + v0[1] < .05, tx = C[o] + v0[0], tz = C[o + 2] + v0[2]; if (on && Z[i + 2] && dt < .06) { const ex = Z[i] - s.vx * dt - tx, ez = Z[i + 1] - s.vz * dt - tz, l = Math.hypot(ex, ez), q = l > .13 ? .13 / l : 1; Z[i + 3] = ex * q; Z[i + 4] = ez * q } else { const k = Math.exp(-dt * 13); Z[i + 3] *= k; Z[i + 4] *= k } Z[i + 2] = on ? 1 : 0; C[o] += Z[i + 3]; C[o + 2] += Z[i + 4]; Z[i] = tx + Z[i + 3]; Z[i + 1] = tz + Z[i + 4] } } // the ball of the foot: x z, standing, left over x z
    const spr = this.run * mv
    // landing and getting shot: knees give
    if (s.ground && this.air > .25) this.land = Math.min(1, this.air * .9); this.air = 0; this.land *= Math.exp(-dt * 6.5); C[HP + 1] -= this.land * .3 * m.hip * (1 - .5 * c)
    if (this.turn) { const a = Math.max(0, Math.sin(this.turn * 2 * Math.PI)), b = Math.max(0, -Math.sin(this.turn * 2 * Math.PI)); C[LL + 1] += a * .07; C[LR + 1] += b * .07 }
    // the torso: chest to the target with the right shoulder back, only a part of the sway of the clip
    const legs = Math.sin(ph * 2 * Math.PI), pit = this.pitch, lean = mix(mix(.1, .17, c), .3, spr) + v * .012 * Math.cos(this.dir) * (this.back ? -1 : 1), blade = mix(-.42, -.1, spr) * (1 - .25 * this.pist) + legs * mix(.035, .13, spr) * mv
    this.torso(C, blade, lean - pit * mix(.5, .28, spr), Math.sin(ph * 4 * Math.PI) * .02 * mv * (1 - this.aim * .7), hy)
    this.look(C, s, blade)
  }
  // Feet of somebody who holds still: a shooter's stance, or one knee down.
  idle(s, C, c) {
    const m = this.m, h = m.hip, br = Math.sin(this.t * 1.55), sw = Math.sin(this.t * .43 + this.seed), up = 1 - c
    C[HP] = .012 * sw - .02 * up; C[HP + 1] = mix(h * .955, h * .5, c) + br * .003; C[HP + 2] = mix(-.02, -.1, c); euler(C, HQ, mix(.05, -.02, c), mix(-.28, -.35, c), .012 * sw)
    for (const o of [S1, S2, S3, NK, HD, QL, QR, TL, TR]) { C[o] = C[o + 1] = C[o + 2] = 0; C[o + 3] = 1 }
    foot(C, LL, .135, m.ank, mix(.2, .27, c), .12, 0, .12, .05, 1); foot(C, LR, mix(-.16, -.13, c), mix(m.ank, m.ank + .075, c), mix(-.19, -.42, c), -.62, mix(0, 1.0, c), mix(-.35, -.18, c), mix(.05, -.55, c), 1)
    if (c > .01) axis(C, TR, 1, 0, 0, -.75 * c)
    rest(C)
  }
  yawAll(C, hy, fy) {
    axis(t0, 0, 0, 1, 0, hy); mul(t1, 0, t0, 0, C, HQ); cp(C, HQ, t1, 0, 4); let x = C[HP], z = C[HP + 2]; const c = Math.cos(fy), n = Math.sin(fy); C[HP] = x * c + z * n; C[HP + 2] = z * c - x * n
    axis(t0, 0, 0, 1, 0, fy); for (const o of [LL, LR]) { x = C[o]; z = C[o + 2]; C[o] = x * c + z * n; C[o + 2] = z * c - x * n; mul(t1, 0, t0, 0, C, o + 3); cp(C, o + 3, t1, 0, 4); x = C[o + 7]; z = C[o + 9]; C[o + 7] = x * c + z * n; C[o + 9] = z * c - x * n }
  }
  // Bends the spine so that the chest ends up turned like this, shared out over three joints.
  torso(C, yaw, pitch, roll, hy) {
    const p = this.sp; euler(t0, 0, clamp(pitch + p[0], -1.1, 1.35), yaw + p[1], roll + p[2])
    unmul(t1, 0, C, HQ, t0, 0); part(t2, 0, t1, 0, 1 / 3); cp(C, S1, t2, 0, 4); cp(C, S2, t2, 0, 4); cp(C, S3, t2, 0, 4)
  }
  // The head looks where he aims, whatever the chest does. Down the sights it leans onto the stock.
  look(C, s, blade, extra = 0) {
    mul(t0, 0, C, HQ, C, S1); mul(t1, 0, t0, 0, C, S2); mul(t0, 0, t1, 0, C, S3); const p = this.sp, a = this.aim * (1 - this.pist * .8)
    euler(t2, 0, -this.pitch * .92 + p[3] + .06 + .06 * a + extra, clamp(this.face, -1.1, 1.1) + p[4], -.16 * a + p[5]); unmul(t1, 0, t0, 0, t2, 0); part(t3, 0, t1, 0, .42); cp(C, NK, t3, 0, 4); unmul(t2, 0, t3, 0, t1, 0); cp(C, HD, t2, 0, 4)
  }
  get pist() { return this.hold?.one ? 1 : 0 }

  prone(dt, s, C) {
    const v = this.speed, m = this.m; this.by = s.yaw; const back = this.vz < -.1 ? -1 : 1; this.ph = (this.ph + dt * v * .85 * back + 1) % 1; const a = Math.sin(this.ph * 2 * Math.PI) * sm(v / .5), side = this.vx * .05
    clear(C); C[HP] = .05 * a; C[HP + 1] = .135; C[HP + 2] = -.7; euler(C, HQ, 1.5, .1 * a + side, .1 * a); axis(C, S1, 1, 0, 0, -.17); axis(C, S2, 1, 0, 0, -.2); axis(C, S3, 1, 0, 0, -.2 - this.pitch * .3 + this.sp[0] * .3)
    const k = m.hip, L = Math.max(0, a), R = Math.max(0, -a); lie(C, LL, .2 + .2 * L, .1, -.7 - k * .93 + .36 * L, .5, L); lie(C, LR, -.24 - .2 * R, .1, -.7 - k * .9 + .36 * R, -.6, R)
    rest(C); this.look(C, s, 0); this.air = 0
  }
  // Knocked down: first onto the knees, then dragging himself along on one elbow, low as his hit shape, the other hand on the wound.
  down(dt, s, C) {
    const v = this.speed, m = this.m; this.by = s.yaw; this.ph = (this.ph + dt * (v * 1.05 + (v > .1 ? .12 : 0)) * (this.vz < -.1 ? -1 : 1) + 1) % 1; const mv = sm(v / .35), w = this.ph * 2 * Math.PI, a = Math.sin(w) * mv, b = Math.cos(w) * mv, br = Math.sin(this.t * 2.6), first = sm(1 - (this.mt - .34) / .5), kn = first * .5
    clear(C); C[HP] = .04 + .03 * a; C[HP + 1] = mix(.19, .52, first) + .008 * br; C[HP + 2] = mix(-.72, -.3, first); euler(C, HQ, mix(1.42, .35, first), .1 * a, mix(.34 + .1 * b, .05, first)); axis(C, S1, 1, 0, 0, mix(-.1, .25, first)); axis(C, S2, 1, 0, 0, mix(-.14 + .02 * br, .3, first) + this.sp[0] * .4); axis(C, S3, 1, 0, 0, mix(-.14, .22, first) + this.sp[0] * .4)
    const k = m.hip, L = Math.max(0, a), R = Math.max(0, -a) * .5; lie(C, LL, .22 + .2 * L, .1, -.72 - k * .86 + .42 * L, .6, L); lie(C, LR, -.16 - .1 * R, .09, -.72 - k * .93 + .2 * R, -.4, R)
    if (first > 0) { E.set(C); foot(E, LL, .15, .09, -.72, .1, 1.35, 0, -.6, .8); foot(E, LR, -.16, .09, -.68, -.1, 1.35, 0, -.6, .8); blend(C, E, first, C) }
    hand(C, WR, -.24 - .03 * a, .06 + Math.max(0, b) * .06, .3 - a * .17 - kn * .2, .15, 0, 1, 0, -1, 0, -1, .1, -.7, m, 1); hand(C, WL, .0, mix(.13, .45, first) + .01 * br, mix(-.42, -.06, first), -.75, 0, .6, 0, .75 * (1 - first), .3 - first, 1, .1, -.3, m, 0)
    const p = this.sp; euler(t0, 0, mix(-.62, .35, first) + .05 * br + p[3], .22 * Math.sin(this.t * .7), p[5]); cp(C, NK, t0, 0, 4); euler(t0, 0, mix(-.38, .2, first), 0, .12); cp(C, HD, t0, 0, 4); this.air = 0
  }
  slide(dt, s, C) {
    const j = Math.sin(this.t * 21) * .006; this.by = s.yaw; const d = Math.atan2(this.vx, this.vz), y = clamp(this.speed > .5 ? d : 0, -1, 1); clear(C); C[HP] = -.04; C[HP + 1] = .3 + j; C[HP + 2] = -.12; euler(C, HQ, -.5, -.25, .12); rest(C)
    foot(C, LL, .1, .15 + j, .74, .05, -.55, .1, .9, .5); foot(C, LR, -.2, .13, .2, -.9, .5, -.75, .6, .3); this.yawAll(C, y, y); this.torso(C, -.3, .12 - this.pitch * .5, .1, 0); this.look(C, s, 0); this.air = 0
  }
  jump(dt, s, C) {
    this.air += dt; const m = this.m, u = clamp(s.vy / 5, -1, 1), t = sm(this.air / .16); this.by = s.yaw; clear(C); rest(C); const f = Math.min(1, this.speed / 4), y = this.speed > .4 ? clamp(Math.atan2(this.vx, this.vz), -1, 1) : 0
    C[HP + 1] = m.hip * .97; euler(C, HQ, .12, -.2, 0); foot(C, LL, .12, .16 + .15 * t - .08 * u, .1 + .22 * f, .1, .3 - .2 * u, .1, .2, 1); foot(C, LR, -.13, .14 + .1 * t - .1 * u, -.18 - .24 * f, -.25, .7, -.12, .1, 1)
    this.yawAll(C, y * .6, y * .6); this.torso(C, -.38, .2 - this.pitch * .5 - u * .06, 0, 0); this.look(C, s, 0)
  }
  // Falling with arms and legs out; looking down he dives.
  freefall(dt, s, C) {
    const t = this.t, dive = clamp((-this.pitch - .35) / .8, 0, 1), n = Math.sin(t * 5.1 + this.seed) * .03, o = Math.sin(t * 3.3 + 1) * .04, bank = clamp(-this.vx * .02, -.4, .4); this.dv = mix(this.dv ?? 0, dive, ease(4, dt)); const d = this.dv; this.by = s.yaw
    clear(C); C[HP] = 0; C[HP + 1] = 1; C[HP + 2] = -.1; euler(C, HQ, mix(1.36, 2.35, d) + n * .5, 0, bank + o * .4); for (const q of [S1, S2, S3]) axis(C, q, 1, 0, 0, mix(-.13, -.02, d)); axis(C, NK, 1, 0, 0, mix(-.4, -.25, d)); axis(C, HD, 1, 0, 0, -.35)
    // everything in the space of the hips, then turned with them
    const p = (o, x, y, z, a, b, c) => { rot(t0, 0, C, HQ, x, y, z); C[o] = C[HP] + t0[0]; C[o + 1] = C[HP + 1] + t0[1]; C[o + 2] = C[HP + 2] + t0[2]; rot(t0, 0, C, HQ, a, b, c); C[o + 7] = t0[0]; C[o + 8] = t0[1]; C[o + 9] = t0[2] }
    p(LL, mix(.36, .1, d) + n, mix(-.68, -.86, d), mix(-.34, -.05, d) + o, .4, .1, 1); p(LR, mix(-.36, -.1, d) + o, mix(-.68, -.86, d), mix(-.34, -.05, d) - n, -.4, .1, 1); euler(t1, 0, .75, .2, 0); mul(C, LL + 3, C, HQ, t1, 0); euler(t1, 0, .75, -.2, 0); mul(C, LR + 3, C, HQ, t1, 0)
    p(WL, mix(.62, .4, d) + n, mix(.62, -.02, d) + o, mix(-.02, -.12, d), .3, -.8, -.4); p(WR, mix(-.62, -.4, d) - o, mix(.62, -.02, d) + n, mix(-.02, -.12, d), -.3, -.8, -.4)
    for (const [w, q, si] of [[WL, 0, 1], [WR, 1, -1]]) { rot(t0, 0, C, HQ, mix(si * .75, si * .2, d), mix(.65, -.97, d), .1); rot(t0, 4, C, HQ, 0, 0, 1); palm(C, w + 3, t0[0], t0[1], t0[2], t0[4], t0[5], t0[6], this.m, q) }
    this.air = 0
  }
  hang(dt, s, C) {
    const t = this.t, n = Math.sin(t * 1.7 + this.seed) * .06, o = Math.sin(t * 1.1) * .05, bank = clamp(-this.vx * .035, -.35, .35), first = sm(1 - this.mt / .9); this.by = s.yaw; clear(C); C[HP + 1] = 1; euler(C, HQ, -.1 - first * .5 + n * .3, 0, bank); axis(C, S1, 1, 0, 0, .06); axis(C, S2, 1, 0, 0, .05); axis(C, S3, 1, 0, 0, .03)
    foot(C, LL, .13 + bank * .2, .14 + n * .4, .12 + n + first * .35, .1, .6, .1, .2, 1); foot(C, LR, -.14 + bank * .2, .12 - o * .3, -.02 + o + first * .3, -.15, .7, -.1, .2, 1)
    const l = clamp(this.vx * .02, -.15, .15); hand(C, WL, .3, 1.82 - Math.max(0, l) * 1.5 + n * .1, .16, -.1, 1, .1, .1, 0, 1, 1, -.4, .1, this.m, 0); hand(C, WR, -.3, 1.82 + Math.min(0, l) * 1.5 - n * .1, .16, .1, 1, .1, -.1, 0, 1, -1, -.4, .1, this.m, 1)
    euler(t0, 0, .12 - this.pitch * .5, this.sp[4], 0); cp(C, NK, t0, 0, 4); euler(t0, 0, .1 - this.pitch * .3, 0, 0); cp(C, HD, t0, 0, 4); this.air = 0
  }
  sit(dt, s, C) {
    const j = Math.sin(this.t * 17) * .003 * Math.min(1, s.fast || 0), st = s.steer || 0; this.by = s.yaw; clear(C); rest(C); C[HP + 1] = .42 + j; C[HP + 2] = -.05; euler(C, HQ, -.18, 0, 0); axis(C, S1, 1, 0, 0, .05); axis(C, S2, 1, 0, 0, .05); axis(C, S3, 1, 0, 0, .04)
    foot(C, LL, .17, .13, .52, .1, -.25, .15, 1, .3); foot(C, LR, -.17, .13, s.seat ? .5 : .56, -.1, s.seat ? -.2 : -.35, -.15, 1, .3); euler(t0, 0, -.05 - this.pitch * .4, clamp(this.face, -1, 1) * .5, 0); cp(C, NK, t0, 0, 4); cp(C, HD, t0, 0, 4)
    if (!s.seat) { const y = 1.0, z = .4, r = .17, c = Math.cos(st), n = Math.sin(st); hand(C, WL, r * c, y - r * n * .9, z + r * n * .3, .05, .55, .8, -.6, -.2, .4, .8, -.7, -.2, this.m, 0); hand(C, WR, -r * c, y + r * n * .9, z - r * n * .3, -.05, .55, .8, .6, -.2, .4, -.8, -.7, -.2, this.m, 1) }
  }
  // Helping somebody up, or pressing on his own wound.
  kneel(dt, s, C) {
    const p = Math.sin(this.t * 5.2) * .5 + .5; this.by = s.yaw; clear(C); const m = this.m; C[HP] = 0; C[HP + 1] = .4; C[HP + 2] = -.2; euler(C, HQ, .28, 0, 0); axis(C, S1, 1, 0, 0, .22); axis(C, S2, 1, 0, 0, .2); axis(C, S3, 1, 0, 0, .16 + .05 * p)
    foot(C, LL, .17, m.ank, .22, .2, 0, .25, .1, 1); foot(C, LR, -.14, m.ank + .07, -.55, -.2, 1.1, -.1, -.55, .8); axis(C, TR, 1, 0, 0, -.8)
    hand(C, WL, .07, .36 - .05 * p, .46, -.35, -.35, .85, 0, -1, -.25, .9, .1, -.4, m, 0); hand(C, WR, -.08, .37 - .05 * p, .44, .35, -.35, .85, 0, -1, -.25, -.9, .1, -.4, m, 1); euler(t0, 0, .22, 0, 0); cp(C, NK, t0, 0, 4); euler(t0, 0, .12, .1 * Math.sin(this.t * .9), 0); cp(C, HD, t0, 0, 4); this.air = 0
  }
  swim(dt, s, C) {
    this.by = s.yaw; const v = Math.max(.35, this.speed / 2); this.ph = (this.ph + dt * v * .75) % 1; const w = this.ph * 2 * Math.PI, a = Math.sin(w), b = Math.cos(w), r = sm(.5 + .5 * b); clear(C); C[HP + 1] = .95 + .03 * a; C[HP + 2] = -.55; euler(C, HQ, 1.25, 0, .06 * a); for (const q of [S1, S2, S3]) axis(C, q, 1, 0, 0, -.1)
    foot(C, LL, .16 + .16 * r, .86 + .12 * a, -1.3 + .22 * r, .2, 1.6, .3, -.5, .3); foot(C, LR, -.16 - .16 * r, .86 - .12 * a, -1.3 + .22 * r, -.2, 1.6, -.3, -.5, .3)
    const x = .16 + .42 * (1 - r), z = .62 * r + .05; hand(C, WL, x, 1.18 - .14 * (1 - r), z, .1 - .6 * (1 - r), 0, 1, 0, -1, 0, .8, -.4, -.4, this.m, 0); hand(C, WR, -x, 1.18 - .14 * (1 - r), z, -.1 + .6 * (1 - r), 0, 1, 0, -1, 0, -.8, -.4, -.4, this.m, 1)
    axis(C, NK, 1, 0, 0, -.55); axis(C, HD, 1, 0, 0, -.4); this.air = 0
  }
  // Over a ledge or up a ladder. s.k: 0 hands on, 1 standing on top (ladder: runs on)
  climb(dt, s, C) {
    this.by = s.yaw; clear(C); const m = this.m, k = s.k ?? .3, up = sm(k * 1.6), over = sm(k * 1.8 - .8); C[HP + 1] = mix(.85, .75, up) + .1 * over; C[HP + 2] = mix(-.18, 0, over); euler(C, HQ, mix(.1, .75, up) * (1 - over * .6), 0, 0); for (const q of [S1, S2, S3]) axis(C, q, 1, 0, 0, .12 * up)
    foot(C, LL, .14, mix(.1, .5, up), mix(.05, .32, up), .1, .2, .2, .2, 1); foot(C, LR, -.14, mix(.12, .02, up) + .3 * over, mix(0, -.15, up), -.1, .7, -.1, .1, 1); const y = mix(1.75, .62, up); hand(C, WL, .23, y, .34, 0, .5, .85, 0, -.85, .5, .7, -.6, -.4, m, 0); hand(C, WR, -.23, y, .34, 0, .5, .85, 0, -.85, .5, -.7, -.6, -.4, m, 1); axis(C, NK, 1, 0, 0, -.3); axis(C, HD, 1, 0, 0, -.2); this.air = 0
  }

  // Bones from the control rig, the gun into the hands, then arms and legs reach their goals.
  solve(dt, s, C) {
    const { W, P, m } = this, D = m.D, sp = this.sp; cp(P, 0, C, HP, 3); P[0] += sp[6]; P[1] -= sp[8]; P[2] += sp[7]
    if (this.stag > 0) { const k = Math.sin(this.stag * Math.PI); P[0] += this.sx * .06 * k; P[2] += this.sz * .06 * k }
    // legs that cannot reach pull the hips down
    { let low = 0; for (const o of [LL, LR]) { const i = o === LL ? UL : UR; rot(v0, 0, C, HQ, D[i * 3], D[i * 3 + 1], D[i * 3 + 2]); const g = o === LL ? s.gl || 0 : s.gr || 0, dx = C[o] - P[0] - v0[0], dy = C[o + 1] + g - P[1] - v0[1], dz = C[o + 2] - P[2] - v0[2], M = (m.len[4] + m.len[5]) * .996, f = dx * dx + dz * dz; if (dy < 0 && f < M * M) { const y = -Math.sqrt(M * M - f); if (dy < y) low = Math.max(low, y - dy) } } P[1] -= Math.min(low, .35) }
    cp(W, 0, C, HQ, 4); const bone = (i, L, j) => { const p = PAR[i], a = i * 3; mul(W, i * 4, W, p * 4, L, j); rot(P, a, W, p * 4, D[a], D[a + 1], D[a + 2]); P[a] += P[p * 3]; P[a + 1] += P[p * 3 + 1]; P[a + 2] += P[p * 3 + 2] }
    bone(1, C, S1); bone(2, C, S2); bone(3, C, S3); bone(4, C, NK); bone(5, C, HD); bone(SL, C, QL); bone(SR, C, QR)
    for (const i of [AL, AR, UL, UR]) { const p = PAR[i], a = i * 3; rot(P, a, W, p * 4, D[a], D[a + 1], D[a + 2]); P[a] += P[p * 3]; P[a + 1] += P[p * 3 + 1]; P[a + 2] += P[p * 3 + 2] }
    // legs
    const st = this.stag > 0 ? Math.sin(this.stag * Math.PI * 2) : 0
    for (const [o, i, k, g, f] of LEGS) { const y = C[o + 1] + (s[g] || 0) + this.foot[f] * .02 + Math.max(0, f ? -st : st) * .05; this.reach(i, C[o] + (this.sx || 0) * this.stag * .05 * (f ? 1 : .4), y, C[o + 2] + (this.sz || 0) * this.stag * .05 * (f ? 1 : .4), C, o + 7, k); cp(W, (i + 2) * 4, C, o + 3, 4); if (s[f ? 'nr' : 'nl']) { const n = s[f ? 'nr' : 'nl']; between(t0, 0, 0, 1, 0, n[0], n[1], n[2]); mul(t1, 0, t0, 0, W, (i + 2) * 4); cp(W, (i + 2) * 4, t1, 0, 4) } mul(W, (i + 3) * 4, W, (i + 2) * 4, C, f ? TR : TL); const a = (i + 3) * 3; rot(P, a, W, (i + 2) * 4, D[a], D[a + 1], D[a + 2]); for (let e = 0; e < 3; e++) P[a + e] += P[a - 3 + e] }
    // arms: on the gun, or where the posture puts them
    const free = s.free ? 1 : 0; this.holdK += ((free ? 0 : 1) - this.holdK) * ease(free ? 12 : 9, dt); const k = s.gun ? this.holdK : 0
    this.hold = s.gun ? s.hold : null
    if (k > .01) this.carry(dt, s, C, k); else { this.arm(AL, C, WL, 0); this.arm(AR, C, WR, 2); if (s.gun) this.sling(1) }
    if (s.gun && k > .01 && k < .99) { cp(t3, 0, this.gun, 0, 7); this.sling(1); for (let e = 0; e < 3; e++) this.gun[e] = mix(this.gun[e], t3[e], sm(k)); lerpq(this.gun, 3, this.gun, 3, t3, 3, sm(k)) }
    this.open[0] += ((k > .5 && !this.lh ? 0 : 1) - this.open[0]) * ease(16, dt); this.open[1] += ((k > .5 ? 0 : s.mode === 'sit' && !s.seat ? .1 : 1) - this.open[1]) * ease(16, dt)
    // shoulders that were hit
    if (Math.abs(sp[9]) > .01 || Math.abs(sp[10]) > .01) { /* carried by the gun dipping and the torso */ }
  }
  sling() { // on the back, muzzle down, across
    const { W, P, gun } = this; rot(t0, 0, W, CH * 4, -.05, .02, -.2); gun[0] = P[9] + t0[0]; gun[1] = P[10] + t0[1]; gun[2] = P[11] + t0[2]; mat(t1, 0, 0, 0, -1, .55, .83, 0, .83, -.55, 0); mul(gun, 3, W, CH * 4, t1, 0)
  }
  arm(i, C, o, k) { this.reach(i, C[o], C[o + 1], C[o + 2], C, o + 7, k); cp(this.W, (i + 2) * 4, C, o + 3, 4); this.twist(i) }

  // The gun: place of its grip and turn (its own x is up.. see below) from what he does, then both hands onto it.
  carry(dt, s, C, w) {
    const { P, W, gun, m, sp } = this, H = s.hold, pist = H.one, a = sm(this.aim), spr = this.run * sm(this.speed / 3) * (this.mode === 'stand' ? 1 : 0), pr = this.mode === 'prone' ? 1 : 0, N = NE * 3
    const p = this.pitch, br = Math.sin(this.t * 1.55), sway = (1 - a) * .008, legs = Math.sin(this.ph * 2 * Math.PI) * sm(this.speed / 2), step = Math.abs(Math.cos(this.ph * 2 * Math.PI)) * sm(this.speed / 2)
    // ready: pointing ahead, stock under the shoulder. aim: at the eye. sprint: across the chest. The shot always leaves along the aim: firing pulls it up into the line.
    this.hot = Math.max(s.firing ? 1 : 0, (this.hot || 0) - dt * 1.6); const line = Math.max(a, sm(this.hot * 1.6)), low = (1 - line) * (1 - spr)
    let yaw = .1 * low + legs * .03 * low, pit = p - .3 * low + br * sway, roll = -.05 * low, x = -.095 + .02 * a, y = mix(-.125, .025, a) - .02 * low + br * .003 - step * .012 * (1 - a), z = mix(.2, .235, a)
    if (pist) { x = mix(-.06, -.02, a); y = mix(-.16, .045, a) - .06 * low; z = mix(.36, .47, line) }
    if (s.kind === 'launcher') { y += .1; x -= .03 }
    if (spr > .001) { const e = sm(spr); yaw = mix(yaw, pist ? .2 : .95 + legs * .16, e); pit = mix(pit, pist ? -.9 : .52 + step * .1, e); x = mix(x, (pist ? -.2 : -.2) + legs * .035, e); y = mix(y, (pist ? -.3 : -.36) + step * .03, e); z = mix(z, .23 - legs * .03, e); roll = mix(roll, -.25, e) }
    if (pr) { y = mix(-.06, .02, a); z = .27; x = -.06 }
    // reload: the gun tips, the left hand fetches a magazine from the belt
    let lx = 0, ly = 0, lz = 0, lw = 0, lk = 0; this.lh = 0
    const act = (q, len) => q < 0 ? 0 : sm(q / .14) * sm((1 - q) / .16)
    if (s.rl >= 0) { const q = s.rl, e = act(q); pit += .32 * e; yaw += .3 * e; roll -= .5 * e; y -= .06 * e * (1 + a); z -= .02 * e; const g = sm((q - .1) / .16) * sm((.84 - q) / .14); if (g > 0) { this.lh = 1; lw = g; lk = clamp((q - .22) / .5, 0, 1) } }
    if (s.pl >= 0) { const e = act(s.pl); pit -= .75 * e; yaw += .35 * e; y -= .13 * e; lw = e; this.lh = e > .3 ? 1 : 0 }
    if (s.th >= 0) { const e = act(s.th); pit -= .5 * e; y -= .1 * e; lw = e; this.lh = 1 }
    if (s.ml >= 0) { const e = Math.sin(clamp(s.ml, 0, 1) * Math.PI); z += .2 * e; roll -= .9 * e; yaw += .5 * e; y -= .03 * e }
    const f = this.kick; z -= f * (pist ? .035 : .028); pit += f * (pist ? .11 : .035) - sp[11] * .55; y += f * .006 - Math.max(0, sp[11]) * .1; yaw += sp[1] * .35 + (sp[9] - sp[10]) * .25; roll += sp[2] * .4
    if (this.stag) { const e = sm(this.stag * 1.4); pit -= .4 * e; y -= .07 * e }
    // place of the grip, from the neck; the gun's own frame: d ahead, u up, r right
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp_ = Math.cos(pit), spt = Math.sin(pit), dx = sy * cp_, dy = spt, dz = cy * cp_; let rx = -cy, ry = 0, rz = sy, ux = ry * dz - rz * dy, uy = rz * dx - rx * dz, uz = rx * dy - ry * dx // r x d
    if (roll) { const c = Math.cos(roll), n = Math.sin(roll), qx = rx * c + ux * n, qy = ry * c + uy * n, qz = rz * c + uz * n; ux = ux * c - rx * n; uy = uy * c - ry * n; uz = uz * c - rz * n; rx = qx; ry = qy; rz = qz }
    const cb = Math.cos(p * (pr ? .3 : .6)), sb = Math.sin(p * (pr ? .3 : .6)), bz = z * cb - y * sb, by = y * cb + z * sb // the whole stance tips with the aim
    let gx = P[N] + x, gy = P[N + 1] + by, gz = P[N + 2] + bz; if (pr) gy = Math.max(gy, .2)
    gun[0] = gx; gun[1] = gy; gun[2] = gz; mat(gun, 3, -rx, -ry, -rz, ux, uy, uz, dx, dy, dz)
    const at = (h, o) => { o[0] = gx - rx * h[0] + ux * h[1] + dx * h[2]; o[1] = gy - ry * h[0] + uy * h[1] + dy * h[2]; o[2] = gz - rz * h[0] + uz * h[1] + dz * h[2] }
    // right hand: fingers ahead and a little down, palm from the right against the grip
    at(H.grip, v0); { let fx = dx - ux * .12 - rx * .22, fy = dy - uy * .12 - ry * .22, fz = dz - uz * .12 - rz * .22; const l = 1 / Math.hypot(fx, fy, fz); fx *= l; fy *= l; fz *= l; const nx = -rx - dx * .25, ny = -ry - dy * .25, nz = -rz - dz * .25, nl = 1 / Math.hypot(nx, ny, nz)
      const tx = v0[0] - nx * nl * .03 - fx * .075 - ux * .008, ty = v0[1] - ny * nl * .03 - fy * .075 - uy * .008, tz = v0[2] - nz * nl * .03 - fz * .075 - uz * .008; palm(t2, 0, fx, fy, fz, nx * nl, ny * nl, nz * nl, m, 1)
      E[7] = rx * .55 - dx * .25 + (pr ? rx * .8 : 0); E[8] = -1 + ry * .55 - dy * .25 + spr * .35; E[9] = rz * .55 - dz * .25 - spr * .5; this.put(AR, C, WR, tx, ty, tz, w, 2) }
    // left hand: under the front, or both round a pistol
    at(H.fore, v0); { let fx, fy, fz, nx, ny, nz, bx, byy, bzz; if (pist) { fx = dx - rx * .55 - ux * .2; fy = dy - ry * .55 - uy * .2; fz = dz - rz * .55 - uz * .2; nx = rx; ny = ry; nz = rz } else { fx = dx * .62 + rx * .75 + ux * .12; fy = dy * .62 + ry * .75 + uy * .12; fz = dz * .62 + rz * .75 + uz * .12; nx = ux + rx * .45; ny = uy + ry * .45; nz = uz + rz * .45 }
      let l = 1 / Math.hypot(fx, fy, fz); fx *= l; fy *= l; fz *= l; l = 1 / Math.hypot(nx, ny, nz); nx *= l; ny *= l; nz *= l; const kk = pist ? .04 : .034; bx = v0[0] - nx * kk - fx * .075; byy = v0[1] - ny * kk - fy * .075; bzz = v0[2] - nz * kk - fz * .075; palm(t2, 0, fx, fy, fz, nx, ny, nz, m, 0)
      if (lw > 0) { // away from the gun
        if (s.rl >= 0) { const j = sm(lk * 2) - sm(lk * 2 - 1), mx = gx - ux * .1 + dx * .05, my = gy - uy * .1 + dy * .05 - .03, mz = gz - uz * .1 + dz * .05; rot(v1, 0, W, 0, .17, .07, .1); lx = mix(mx, P[0] + v1[0], j); ly = mix(my, P[1] + v1[1], j); lz = mix(mz, P[2] + v1[2], j) + .05 * Math.sin(j * Math.PI) }
        else if (s.pl >= 0) { const q = s.pl, j = sm((q - .1) / .3) - .0, tap = Math.max(0, Math.sin((q - .5) * 16)) * .04; rot(v1, 0, W, CH * 4, .04, .04, .24 + tap); rot(v0, 0, W, 0, .2, .08, .06); lx = mix(P[0] + v0[0], P[9] + v1[0], j); ly = mix(P[1] + v0[1], P[10] + v1[1] - .06, j); lz = mix(P[2] + v0[2], P[11] + v1[2], j) }
        else { const q = s.th, b = sm(q / .45), c = sm((q - .5) / .22); lx = P[N] + mix(.3, .1, c); ly = P[N + 1] + mix(mix(-.35, .2, b), -.02, c); lz = P[N + 2] + mix(mix(.1, -.22, b), .55, c) }
        bx = mix(bx, lx, lw); byy = mix(byy, ly, lw); bzz = mix(bzz, lz, lw); palm(t1, 0, -.45, .1, .85, -.7, 0, -.5, m, 0); lerpq(t2, 0, t2, 0, t1, 0, lw * .8)
      }
      E[7] = -rx * .6 - dx * .1 + (pr ? -rx * .7 : 0); E[8] = -1 - ry * .6 - dy * .1; E[9] = -rz * .6 - dz * .1; this.put(AL, C, WL, bx, byy, bzz, w, 0) }
  }
  // An arm to this place with the turn in t2, or part of the way there from the posture's own goal.
  put(i, C, o, x, y, z, w, k) {
    if (w < .99) { const e = sm(w); x = mix(C[o], x, e); y = mix(C[o + 1], y, e); z = mix(C[o + 2], z, e); for (let c = 0; c < 3; c++) E[7 + c] = mix(C[o + 7 + c], E[7 + c], e); lerpq(t2, 0, C, o + 3, t2, 0, e) }
    this.reach(i, x, y, z, E, 7, k); cp(this.W, (i + 2) * 4, t2, 0, 4); this.twist(i)
  }
  // Two bones to a goal, bending towards the pole.
  reach(i, x, y, z, Q, o, k) {
    const { P, W, m } = this, a = i * 3, sx = P[a], sy = P[a + 1], sz = P[a + 2], n = k >= 4 ? k : k, la = m.len[n], lb = m.len[n + 1]; let dx = x - sx, dy = y - sy, dz = z - sz, d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6; const M = (la + lb) * .998
    dx /= d; dy /= d; dz /= d; if (d > M) d = M; const lo = Math.abs(la - lb) + .06; if (d < lo) d = lo; x = sx + dx * d; y = sy + dy * d; z = sz + dz * d
    const f = (la * la - lb * lb + d * d) / (2 * d), h = Math.sqrt(Math.max(0, la * la - f * f)), pk = Q[o] * dx + Q[o + 1] * dy + Q[o + 2] * dz; let px = Q[o] - dx * pk, py = Q[o + 1] - dy * pk, pz = Q[o + 2] - dz * pk, l = Math.sqrt(px * px + py * py + pz * pz); if (l < 1e-4) { px = 0; py = 0; pz = 1; l = 1 } px /= l; py /= l; pz /= l
    const ex = sx + dx * f + px * h, ey = sy + dy * f + py * h, ez = sz + dz * f + pz * h, ux = ex - sx, uy = ey - sy, uz = ez - sz, wx = x - ex, wy = y - ey, wz = z - ez
    let nx = dy * pz - dz * py, ny = dz * px - dx * pz, nz = dx * py - dy * px; nx = -nx; ny = -ny; nz = -nz // the axis the joint turns round: upper x lower
    frame(t0, 0, ux, uy, uz, nx, ny, nz); mul(W, i * 4, t0, 0, m.rest, n * 4); frame(t0, 0, wx, wy, wz, nx, ny, nz); mul(W, (i + 1) * 4, t0, 0, m.rest, n * 4 + 4)
    P[a + 3] = ex; P[a + 4] = ey; P[a + 5] = ez; P[a + 6] = x; P[a + 7] = y; P[a + 8] = z
  }
  // Half of the turn of a hand is in the forearm, or the wrist wrings like a cloth.
  twist(i) {
    const { W, m } = this, f = (i + 1) * 4, a = (i + 2) * 3, D = m.D, l = 1 / Math.hypot(D[a], D[a + 1], D[a + 2]), x = D[a] * l, y = D[a + 1] * l, z = D[a + 2] * l; unmul(t0, 0, W, f, W, f + 4); let t = 2 * Math.atan2(t0[0] * x + t0[1] * y + t0[2] * z, t0[3]); t = clamp(wrap(t), -2.4, 2.4)
    axis(t1, 0, x, y, z, t * .5); mul(t0, 0, W, f, t1, 0); cp(W, f, t0, 0, 4)
  }
  // The bones for the graphics chip: three rows of four each.
  write(out, o) {
    const { W, P } = this, J = this.m.J
    for (let i = 0; i < BONES; i++, o += 12) {
      const q = i * 4, a = i * 3, x = W[q], y = W[q + 1], z = W[q + 2], w = W[q + 3], jx = J[a], jy = J[a + 1], jz = J[a + 2], xx = 2 * x * x, yy = 2 * y * y, zz = 2 * z * z, xy = 2 * x * y, xz = 2 * x * z, yz = 2 * y * z, wx = 2 * w * x, wy = 2 * w * y, wz = 2 * w * z
      const a0 = 1 - yy - zz, a1 = xy - wz, a2 = xz + wy, b0 = xy + wz, b1 = 1 - xx - zz, b2 = yz - wx, c0 = xz - wy, c1 = yz + wx, c2 = 1 - xx - yy
      out[o] = a0; out[o + 1] = a1; out[o + 2] = a2; out[o + 3] = P[a] - (a0 * jx + a1 * jy + a2 * jz); out[o + 4] = b0; out[o + 5] = b1; out[o + 6] = b2; out[o + 7] = P[a + 1] - (b0 * jx + b1 * jy + b2 * jz); out[o + 8] = c0; out[o + 9] = c1; out[o + 10] = c2; out[o + 11] = P[a + 2] - (c0 * jx + c1 * jy + c2 * jz)
    }
  }
}
const LEGS = [[LL, UL, 4, 'gl', 0], [LR, UR, 6, 'gr', 1]]
function clear(C) { C.fill(0); for (const o of QUATS) C[o + 3] = 1; C[LL + 9] = C[LR + 9] = 1; C[WL + 9] = C[WR + 9] = -1 }
// Arms that hang, for somebody without a gun.
function rest(C) { C[WL] = .27; C[WL + 1] = C[HP + 1] - .12; C[WL + 2] = .08; C[WR] = -.27; C[WR + 1] = C[HP + 1] - .12; C[WR + 2] = .08; for (const [o, s] of [[WL, 1], [WR, -1]]) { C[o + 7] = s * .4; C[o + 8] = -.1; C[o + 9] = -1; axis(C, o + 3, 0, 0, 1, -s * 1.1) } }
function foot(C, o, x, y, z, yaw, pitch, px, py, pz) { C[o] = x; C[o + 1] = y; C[o + 2] = z; euler(C, o + 3, pitch, yaw, 0); C[o + 7] = px; C[o + 8] = py; C[o + 9] = pz }
function lie(C, o, x, y, z, out, bend) { C[o] = x; C[o + 1] = y; C[o + 2] = z; euler(C, o + 3, 1.45, out, 0); C[o + 7] = Math.sign(x) * (.3 + bend); C[o + 8] = -.25; C[o + 9] = .15 + bend * .3 }
// Wrist at x y z, fingers along f, palm facing n, elbow towards e.
function hand(C, o, x, y, z, fx, fy, fz, nx, ny, nz, ex, ey, ez, m, k) { C[o] = x; C[o + 1] = y; C[o + 2] = z; palm(C, o + 3, fx, fy, fz, nx, ny, nz, m, k); C[o + 7] = ex; C[o + 8] = ey; C[o + 9] = ez }
function palm(O, i, fx, fy, fz, nx, ny, nz, m, k) {
  let l = 1 / Math.hypot(fx, fy, fz); fx *= l; fy *= l; fz *= l; let x = fy * nz - fz * ny, y = fz * nx - fx * nz, z = fx * ny - fy * nx; l = 1 / (Math.hypot(x, y, z) || 1); x *= l; y *= l; z *= l // across the hand
  mat(t0, 8, fx, fy, fz, y * fz - z * fy, z * fx - x * fz, x * fy - y * fx, x, y, z); mul(O, i, t0, 8, m.inv, k * 4)
}
function between(o, i, ax, ay, az, bx, by, bz) { const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, w = 1 + ax * bx + ay * by + az * bz, l = 1 / Math.sqrt(x * x + y * y + z * z + w * w); o[i] = x * l; o[i + 1] = y * l; o[i + 2] = z * l; o[i + 3] = w * l }
