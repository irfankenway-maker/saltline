// Smooth random hills: the same numbers for the same seed, without tables that need saving.
const h2 = (x, y, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1442695041); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296 }
export const hash = h2
export function noise(x, y, s = 0) { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * u * (u * (u * 6 - 15) + 10), b = v * v * v * (v * (v * 6 - 15) + 10), p = h2(i, j, s), q = h2(i + 1, j, s), r = h2(i, j + 1, s), t = h2(i + 1, j + 1, s); return (p + (q - p) * a + (r - p + (p - q - r + t) * a) * b) * 2 - 1 }
export function fbm(x, y, s, o = 4) { let a = .5, f = 1, r = 0; for (let i = 0; i < o; i++) { r += a * noise(x * f, y * f, s + i * 17); a *= .5; f *= 2.03 } return r }
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v
export const smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v) }
export const mix = (a, b, t) => a + (b - a) * t
