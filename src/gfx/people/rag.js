// Somebody who falls: fifteen points held together by sticks, pushed by the shot that stopped him, on the real ground and against real walls.
// The muscles let go over half a second, so nobody drops like a cloth. Written back into the bones of his pose. No drawing.
import { BONES } from './pose.js'
import { mul, rot, frame, lerpq, clamp } from './maths.js'
const BONE = [0, 4, 5, 7, 8, 9, 11, 12, 13, 14, 15, 16, 18, 19, 20], N = 15 // hips neck head, left arm elbow wrist, right .., left hip knee ankle, right ..
const R = [.12, .1, .11, .09, .05, .04, .09, .05, .04, .11, .07, .06, .11, .07, .06], MASS = [1.6, 1.2, 1, .9, .6, .5, .9, .6, .5, 1.2, .8, .7, 1.2, .8, .7]
const STICK = [[0, 9], [0, 12], [9, 12], [1, 3], [1, 6], [3, 6], [0, 1], [0, 3], [0, 6], [9, 3], [12, 6], [9, 6], [12, 3], [1, 2], [2, 3], [2, 6], [3, 4], [4, 5], [6, 7], [7, 8], [9, 10], [10, 11], [12, 13], [13, 14], [1, 9], [1, 12]]
const MUSCLE = [[2, 0], [4, 1], [7, 1], [5, 3], [8, 6], [11, 9], [14, 12], [10, 0], [13, 0], [10, 3], [13, 6], [10, 13], [4, 0], [7, 0]]
const NEAR = [[5, 3, .2], [8, 6, .2], [11, 9, .32], [14, 12, .32], [2, 9, .45], [2, 12, .45], [10, 13, .1], [11, 14, .1], [2, 5, .16], [2, 8, .16], [10, 1, .3], [13, 1, .3]]
const q0 = new Float64Array(16), q1 = new Float64Array(16), v = new Float64Array(3)
export class Rag {
  // pose: the last picture, in the space of the person; yaw and x y z put it into the world. push: { dx, dy, dz, x, y, z, k } or nothing
  constructor(pose, a, world, push, rnd) {
    this.x = a.x; this.y = a.y; this.z = a.z; this.w = world; this.X = new Float64Array(N * 3); this.O = new Float64Array(N * 3); this.G = new Float64Array(N); this.t = 0; this.still = 0; this.live = true; this.left = 0; this.thud = 0
    const c = Math.cos(a.yaw), s = Math.sin(a.yaw), X = this.X, P = pose.P, W = pose.W
    q0[0] = 0; q0[1] = Math.sin(a.yaw / 2); q0[2] = 0; q0[3] = Math.cos(a.yaw / 2)
    for (let i = 0; i < BONES; i++) { const x = P[i * 3], z = P[i * 3 + 2]; P[i * 3] = x * c + z * s; P[i * 3 + 2] = z * c - x * s; mul(q1, 0, q0, 0, W, i * 4); for (let e = 0; e < 4; e++) W[i * 4 + e] = q1[e] }
    for (let i = 0; i < N; i++) for (let e = 0; e < 3; e++) X[i * 3 + e] = P[BONE[i] * 3 + e]
    this.L = STICK.map(([i, j]) => this.far(i, j)); this.M = MUSCLE.map(([i, j]) => this.far(i, j)); this.pose = pose; this.W0 = W.slice(); this.rest(pose.m)
    // what each lot of muscles does: collapse on the spot, go over stiff, or twist round
    const k = push?.k || 0, style = rnd(); this.stiff = style < .45 ? .1 : style < .8 ? .24 : .16; this.relax = style < .45 ? 6 : 3.4
    const spin = (style > .72 ? 1 : .3) * (rnd() - .5) * 5, step = 1 / 90, vx = a.vx || 0, vy = Math.max(-6, a.vy || 0), vz = a.vz || 0
    for (let i = 0; i < N; i++) {
      const i3 = i * 3, low = i > 8; let ux = vx * (low ? .85 : 1.05), uy = vy, uz = vz * (low ? .85 : 1.05)
      if (push) { const d = Math.hypot(X[i3] + this.x - push.x, X[i3 + 1] + this.y - push.y, X[i3 + 2] + this.z - push.z), f = push.boom ? k * Math.max(.45, 1.55 - .75 * X[i3 + 1]) : k * (.28 + 1.9 * Math.exp(-d * d * 7)) / MASS[i]; ux += push.dx * f; uy += (push.dy + (push.boom ? .9 : .06)) * f; uz += push.dz * f; ux += -(X[i3 + 2]) * spin * .5; uz += X[i3] * spin * .5 }
      if (style < .45 && (i === 10 || i === 13)) { const n = i === 10 ? 1 : .8; ux += s * 1.3 * n; uz += c * 1.3 * n } // knees buckle forwards
      this.O[i3] = X[i3] - ux * step; this.O[i3 + 1] = X[i3 + 1] - uy * step; this.O[i3 + 2] = X[i3 + 2] - uz * step
    }
    this.box = []; for (const b of world.near(this.x, this.z, 2.4)) if (!b.open && b.y + b.hy > this.y + .3 && b.y - b.hy < this.y + 1.8 && this.box.length < 10) this.box.push(b)
    this.ground(true)
  }
  far(i, j) { const X = this.X; return Math.hypot(X[i * 3] - X[j * 3], X[i * 3 + 1] - X[j * 3 + 1], X[i * 3 + 2] - X[j * 3 + 2]) }
  // Each picture looks up the ground under a few points only.
  ground(all) { const X = this.X, w = this.w; for (let n = all ? N : 4; n--;) { const i = this.gi = ((this.gi ?? -1) + 1) % N, x = this.x + X[i * 3], z = this.z + X[i * 3 + 2]; this.G[i] = w.floorAt(x, this.y + X[i * 3 + 1] + .35, z) - this.y } }
  rest(m) { const J = m.J, d = (a, b) => [J[b * 3] - J[a * 3], J[b * 3 + 1] - J[a * 3 + 1], J[b * 3 + 2] - J[a * 3 + 2]], f = (k, u, l) => { frame(q0, 0, ...u, ...l); q0[0] *= -1; q0[1] *= -1; q0[2] *= -1; for (let e = 0; e < 4; e++) this.R0[k * 4 + e] = q0[e] }; this.R0 = new Float64Array(12); f(0, d(0, 4), d(18, 14)); f(1, d(0, 4), d(11, 7)); f(2, d(4, 5), d(11, 7)) }
  step(dt) {
    if (!this.live) return
    this.left = Math.min(this.left + dt, .1); this.ground(false); const h = 1 / 90, X = this.X, O = this.O; let ran = false
    while (this.left >= h) {
      this.left -= h; this.t += h; ran = true; let e = 0; const mu = this.stiff * Math.exp(-this.t * this.relax), g = 9.81 * 1.15 * h * h
      for (let i = 0; i < N * 3; i += 3) {
        const n = i / 3, on = X[i + 1] <= this.G[n] + R[n] + .012, k = on ? .72 : .994, dx = (X[i] - O[i]) * k, dy = (X[i + 1] - O[i + 1]) * .994, dz = (X[i + 2] - O[i + 2]) * k; O[i] = X[i]; O[i + 1] = X[i + 1]; O[i + 2] = X[i + 2]; X[i] += dx; X[i + 1] += dy - g; X[i + 2] += dz; e = Math.max(e, dx * dx + dy * dy + dz * dz)
        if (n < 3 && on && !this.thud && this.t > .12) this.thud = 1
      }
      for (let it = 0; it < 6; it++) {
        for (let c = 0; c < STICK.length; c++) this.pull(STICK[c][0], STICK[c][1], this.L[c], .5)
        if (mu > .004) for (let c = 0; c < MUSCLE.length; c++) this.pull(MUSCLE[c][0], MUSCLE[c][1], this.M[c], mu * .5)
        for (let c = 0; c < NEAR.length; c++) { const q = NEAR[c]; if (this.far(q[0], q[1]) < q[2]) this.pull(q[0], q[1], q[2], .35) }
        if (it % 2) this.knees()
        for (let n = 0; n < N; n++) { const i = n * 3, f = this.G[n] + R[n]; if (X[i + 1] < f) X[i + 1] = f; for (const b of this.box) this.wall(b, i, R[n]) }
      }
      this.still = e < 1.1e-6 ? this.still + h : 0
    }
    if (ran) this.write()
    if (this.still > .3 || this.t > 5) this.live = false
  }
  pull(i, j, L, k) { const X = this.X, a = i * 3, b = j * 3, dx = X[b] - X[a], dy = X[b + 1] - X[a + 1], dz = X[b + 2] - X[a + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6, f = (d - L) / d * k * 2, wi = MASS[j] / (MASS[i] + MASS[j]), u = f * wi, w = f * (1 - wi); X[a] += dx * u; X[a + 1] += dy * u; X[a + 2] += dz * u; X[b] -= dx * w; X[b + 1] -= dy * w; X[b + 2] -= dz * w }
  // Knees bend one way only.
  knees() { const X = this.X, lx = X[27] - X[36], ly = X[28] - X[37], lz = X[29] - X[38], ux = X[3] - X[0], uy = X[4] - X[1], uz = X[5] - X[2]; let fx = ly * uz - lz * uy, fy = lz * ux - lx * uz, fz = lx * uy - ly * ux; const l = 1 / (Math.hypot(fx, fy, fz) || 1); fx *= l; fy *= l; fz *= l; for (const h of [27, 36]) { const k = h + 3, a = h + 6, d = (X[k] - (X[h] + X[a]) / 2) * fx + (X[k + 1] - (X[h + 1] + X[a + 1]) / 2) * fy + (X[k + 2] - (X[h + 2] + X[a + 2]) / 2) * fz; if (d < .015) { const p = (.015 - d) * .5; X[k] += fx * p; X[k + 1] += fy * p; X[k + 2] += fz * p; X[a] -= fx * p * .5; X[a + 1] -= fy * p * .5; X[a + 2] -= fz * p * .5; X[h] -= fx * p * .5; X[h + 1] -= fy * p * .5; X[h + 2] -= fz * p * .5 } } }
  wall(b, i, r) {
    const X = this.X, y = X[i + 1] + this.y; if (y > b.y + b.hy + r * .5 || y < b.y - b.hy) return; const dx = X[i] + this.x - b.x, dz = X[i + 2] + this.z - b.z, c = b.ry ? Math.cos(b.ry) : 1, s = b.ry ? Math.sin(b.ry) : 0, lx = dx * c - dz * s, lz = dx * s + dz * c, px = b.hx + r - Math.abs(lx), pz = b.hz + r - Math.abs(lz); if (px <= 0 || pz <= 0) return
    const top = b.y + b.hy + r - y; if (top < px && top < pz && top < .3) { X[i + 1] += top; return }
    let ex = 0, ez = 0; if (px < pz) ex = lx < 0 ? -px : px; else ez = lz < 0 ? -pz : pz; X[i] += ex * c + ez * s; X[i + 2] += -ex * s + ez * c
  }
  // Points into bones.
  write() {
    const { X, pose } = this, { W, P, m } = pose, D = m.D, at = (i, j) => { v[0] = X[j * 3] - X[i * 3]; v[1] = X[j * 3 + 1] - X[i * 3 + 1]; v[2] = X[j * 3 + 2] - X[i * 3 + 2] }
    at(0, 1); const ux = v[0], uy = v[1], uz = v[2]; at(12, 9); frame(q0, 0, ux, uy, uz, v[0], v[1], v[2]); mul(W, 0, q0, 0, this.R0, 0); at(6, 3); const sx = v[0], sy = v[1], sz = v[2]; frame(q0, 0, ux, uy, uz, sx, sy, sz); mul(W, 12, q0, 0, this.R0, 4); lerpq(W, 4, W, 0, W, 12, .33); lerpq(W, 8, W, 0, W, 12, .66)
    P[0] = X[0]; P[1] = X[1]; P[2] = X[2]; const put = (i, p) => { const a = i * 3; rot(P, a, W, p * 4, D[a], D[a + 1], D[a + 2]); P[a] += P[p * 3]; P[a + 1] += P[p * 3 + 1]; P[a + 2] += P[p * 3 + 2] }
    put(1, 0); put(2, 1); put(3, 2); put(4, 3); at(1, 2); frame(q0, 0, v[0], v[1], v[2], sx, sy, sz); mul(W, 20, q0, 0, this.R0, 8); lerpq(W, 16, W, 12, W, 20, .5); put(5, 4); for (const s of [6, 10]) { for (let e = 0; e < 4; e++) W[s * 4 + e] = W[12 + e]; put(s, 3); put(s + 1, s) } put(14, 0); put(18, 0)
    for (const [i, a, k] of [[7, 3, 0], [11, 6, 2], [14, 9, 4], [18, 12, 6]]) {
      at(a, a + 1); const ax = v[0], ay = v[1], az = v[2]; at(a + 1, a + 2); const bx = v[0], by = v[1], bz = v[2]; let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const l = Math.hypot(nx, ny, nz), bend = clamp((l - .004) / .02, 0, 1), sgn = 1 // nearly straight: turn with the body instead
      const b = k < 4 ? 12 : 0; rot(v, 0, W, b, k < 4 ? 0 : 1, k < 4 ? 1 : 0, 0); if (k < 4) { v[0] *= i === 7 ? -1 : 1; v[1] *= i === 7 ? -1 : 1; v[2] *= i === 7 ? -1 : 1 } nx = nx / (l || 1) * bend * sgn + v[0] * (1 - bend); ny = ny / (l || 1) * bend * sgn + v[1] * (1 - bend); nz = nz / (l || 1) * bend * sgn + v[2] * (1 - bend)
      frame(q0, 0, ax, ay, az, nx, ny, nz); mul(W, i * 4, q0, 0, m.rest, k * 4); frame(q0, 0, bx, by, bz, nx, ny, nz); mul(W, (i + 1) * 4, q0, 0, m.rest, k * 4 + 4); put(i + 1, i); put(i + 2, i + 1)
      for (let e = 0; e < 4; e++) W[(i + 2) * 4 + e] = W[(i + 1) * 4 + e] // hands and feet go limp along the limb
      if (k >= 4) { q1[0] = Math.sin(.32); q1[1] = q1[2] = 0; q1[3] = Math.cos(.32); mul(q0, 0, W, (i + 2) * 4, q1, 0); for (let e = 0; e < 4; e++) W[(i + 2) * 4 + e] = W[(i + 3) * 4 + e] = q0[e]; put(i + 3, i + 2) }
    }
  }
}
