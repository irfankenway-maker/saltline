// Turns and directions in flat arrays, so posing 47 people makes no garbage. q is x y z w. No drawing, runs in node.
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v
export const sm = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t)
export const wrap = a => { a %= 2 * Math.PI; return a > Math.PI ? a - 2 * Math.PI : a < -Math.PI ? a + 2 * Math.PI : a }
export const mix = (a, b, t) => a + (b - a) * t
export const ease = (rate, dt) => 1 - Math.exp(-rate * dt)
export function mul(o, i, a, j, b, k) {
  const ax = a[j], ay = a[j + 1], az = a[j + 2], aw = a[j + 3], bx = b[k], by = b[k + 1], bz = b[k + 2], bw = b[k + 3]
  o[i] = ax * bw + aw * bx + ay * bz - az * by; o[i + 1] = ay * bw + aw * by + az * bx - ax * bz; o[i + 2] = az * bw + aw * bz + ax * by - ay * bx; o[i + 3] = aw * bw - ax * bx - ay * by - az * bz
}
// b turned back: a^-1 * b
export function unmul(o, i, a, j, b, k) {
  const ax = -a[j], ay = -a[j + 1], az = -a[j + 2], aw = a[j + 3], bx = b[k], by = b[k + 1], bz = b[k + 2], bw = b[k + 3]
  o[i] = ax * bw + aw * bx + ay * bz - az * by; o[i + 1] = ay * bw + aw * by + az * bx - ax * bz; o[i + 2] = az * bw + aw * bz + ax * by - ay * bx; o[i + 3] = aw * bw - ax * bx - ay * by - az * bz
}
export function rot(o, i, q, j, x, y, z) {
  const a = q[j], b = q[j + 1], c = q[j + 2], w = q[j + 3], tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x)
  o[i] = x + w * tx + b * tz - c * ty; o[i + 1] = y + w * ty + c * tx - a * tz; o[i + 2] = z + w * tz + a * ty - b * tx
}
export function axis(o, i, x, y, z, a) { const s = Math.sin(a / 2); o[i] = x * s; o[i + 1] = y * s; o[i + 2] = z * s; o[i + 3] = Math.cos(a / 2) }
// yaw, then pitch (over the nose), then roll
export function euler(o, i, pitch, yaw, roll) {
  const a = Math.sin(pitch / 2), b = Math.cos(pitch / 2), c = Math.sin(yaw / 2), d = Math.cos(yaw / 2), e = Math.sin(roll / 2), f = Math.cos(roll / 2)
  o[i] = a * d * f + b * c * e; o[i + 1] = b * c * f - a * d * e; o[i + 2] = b * d * e - a * c * f; o[i + 3] = b * d * f + a * c * e
}
export function lerpq(o, i, a, j, b, k, t) {
  const d = a[j] * b[k] + a[j + 1] * b[k + 1] + a[j + 2] * b[k + 2] + a[j + 3] * b[k + 3], s = d < 0 ? -t : t, r = 1 - t
  const x = a[j] * r + b[k] * s, y = a[j + 1] * r + b[k + 1] * s, z = a[j + 2] * r + b[k + 2] * s, w = a[j + 3] * r + b[k + 3] * s, n = 1 / (Math.sqrt(x * x + y * y + z * z + w * w) || 1)
  o[i] = x * n; o[i + 1] = y * n; o[i + 2] = z * n; o[i + 3] = w * n
}
// A share of a turn.
export function part(o, i, a, j, t) { ID[3] = 1; lerpq(o, i, ID, 0, a, j, t) }
const ID = new Float64Array([0, 0, 0, 1])
// The turn whose first axis is d, second is n made square to d, third the rest.
export function frame(o, i, dx, dy, dz, nx, ny, nz) {
  let l = 1 / (Math.sqrt(dx * dx + dy * dy + dz * dz) || 1); dx *= l; dy *= l; dz *= l
  const k = dx * nx + dy * ny + dz * nz; nx -= dx * k; ny -= dy * k; nz -= dz * k; l = Math.sqrt(nx * nx + ny * ny + nz * nz)
  if (l < 1e-6) { if (Math.abs(dy) < .9) { nx = -dx * dy; ny = 1 - dy * dy; nz = -dz * dy } else { nx = 1 - dx * dx; ny = -dy * dx; nz = -dz * dx } l = Math.sqrt(nx * nx + ny * ny + nz * nz) }
  nx /= l; ny /= l; nz /= l
  mat(o, i, dx, dy, dz, nx, ny, nz, dy * nz - dz * ny, dz * nx - dx * nz, dx * ny - dy * nx)
}
// The turn with these three columns.
export function mat(o, i, a, b, c, d, e, f, g, h, k) {
  const t = a + e + k; let x, y, z, w, s
  if (t > 0) { s = .5 / Math.sqrt(t + 1); w = .25 / s; x = (f - h) * s; y = (g - c) * s; z = (b - d) * s }
  else if (a > e && a > k) { s = 2 * Math.sqrt(1 + a - e - k); w = (f - h) / s; x = .25 * s; y = (d + b) / s; z = (g + c) / s }
  else if (e > k) { s = 2 * Math.sqrt(1 + e - a - k); w = (g - c) / s; x = (d + b) / s; y = .25 * s; z = (h + f) / s }
  else { s = 2 * Math.sqrt(1 + k - a - e); w = (b - d) / s; x = (g + c) / s; y = (h + f) / s; z = .25 * s }
  o[i] = x; o[i + 1] = y; o[i + 2] = z; o[i + 3] = w
}
