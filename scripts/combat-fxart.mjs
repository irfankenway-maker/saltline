// Draws the picture sheet for smoke, fire, flashes, dust and spray: public/tex/gun-fx.png, 4 x 4 cells of 256. Red, green = which way the surface faces, blue = heat or brightness, alpha = how thick.
// node scripts/combat-fxart.mjs
import fs from 'node:fs'; import zlib from 'node:zlib'
const N = 256, W = 1024, D = new Uint8Array(W * W * 4), cl = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, S = (a, b, x) => { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x) }
const rng = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
const H = (i, j, s) => { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(s, 1442695041) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296 }
const vn = (x, y, s) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (H(i, j, s) * (1 - a) + H(i + 1, j, s) * a) * (1 - b) + (H(i, j + 1, s) * (1 - a) + H(i + 1, j + 1, s) * a) * b }
const fbm = (x, y, s, o = 5) => { let a = .5, t = 0, n = 0; for (let i = 0; i < o; i++) { t += a * vn(x, y, s + i * 17); n += a; x = x * 2.03 + 7.1; y = y * 2.03 + 3.7; a *= .52 } return t / n }
// h: a height for the light, a: thickness, b: heat. Each gets x, y from -1 to 1 (y up).
function cell(k, a, h, b) {
  const X = k % 4 * N, Y = (k >> 2) * N, hh = new Float32Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) hh[j * N + i] = h((i + .5) / N * 2 - 1, 1 - (j + .5) / N * 2)
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = (i + .5) / N * 2 - 1, y = 1 - (j + .5) / N * 2, g = (p, q) => hh[cl(q, 0, N - 1) * N + cl(p, 0, N - 1)], gx = (g(i + 2, j) - g(i - 2, j)) * N / 8, gy = (g(i, j - 2) - g(i, j + 2)) * N / 8, l = 1 / Math.hypot(gx, gy, 1), o = ((Y + j) * W + X + i) * 4, e = S(1, .9, Math.max(Math.abs(x), Math.abs(y))); D[o] = 127.5 - gx * l * 127; D[o + 1] = 127.5 - gy * l * 127; D[o + 2] = cl(b(x, y)) * 255; D[o + 3] = cl(a(x, y) * e) * 255 }
}
// Billows: a heap of balls, their tops joined softly, roughened by noise.
function puff(seed, balls = 46, spread = .6, big = .4) {
  const r = rng(seed), B = Array.from({ length: balls }, (_, i) => { const t = r() * 6.283, d = Math.sqrt(r()) * spread, s = big * (.45 + .55 * r()) * (1 - .45 * d / spread); return [Math.cos(t) * d, Math.sin(t) * d, s, r() * .25] })
  const top = (x, y) => { const wx = x + (fbm(x * 2.6 + 9, y * 2.6, seed) - .5) * .5, wy = y + (fbm(x * 2.6, y * 2.6 + 5, seed + 3) - .5) * .5; let m = 0; for (const [bx, by, s, z] of B) { const q = s * s - (wx - bx) ** 2 - (wy - by) ** 2; if (q > 0) { const u = q / s * .9 + z * S(0, .04, q); m = Math.sqrt(m * m + u * u * .5 + m * u * .18) } } return m }
  const h = (x, y) => Math.sqrt(Math.max(0, 1.05 - x * x - y * y)) * .38 + fbm(x * 2.6, y * 2.6, seed + 40, 2) * .5 + fbm(x * 7, y * 7, seed + 50, 2) * .045, a = (x, y) => S(.0, .75, S(1.02, .25, Math.hypot(x, y) + (fbm(x * 2.4 + 4, y * 2.4, seed + 71) - .5) * .75) * .95 + (fbm(x * 4.2, y * 4.2, seed + 70) - .5) * .7 - .08) * S(1, .7, Math.hypot(x, y)) * .92; return { h, a, top }
}
for (const [k, s] of [[0, 11], [1, 23], [2, 37], [3, 58]]) { const p = puff(s); cell(k, p.a, p.h, (x, y) => .6 + .4 * S(.3, .7, fbm(x * 3 + 2, y * 3, s + 90, 4))) }
// Fire: billows with hot folds.
for (const [k, s] of [[4, 71], [5, 97]]) { const p = puff(s, 34, .5, .4); cell(k, p.a, p.h, (x, y) => S(.4, .95, fbm(x * 3.4 + s, y * 3.4, s + 5) * .8 + p.top(x, y) * .4) * S(.95, .4, Math.hypot(x, y))) }
// A thin torn wisp, and a soft round glow.
cell(6, (x, y) => S(.42, .78, fbm(x * 2.1 + 3, y * 4.4 + 1, 5) * (1.18 - Math.hypot(x, y) * .55)) * S(1, .35, Math.hypot(x, y)) * .8, (x, y) => fbm(x * 4, y * 7, 9) * .5, () => .8)
cell(7, (x, y) => Math.exp(-((x * x + y * y) / .11)) * S(1, .75, Math.hypot(x, y)), () => 0, (x, y) => Math.exp(-((x * x + y * y) / .05)))
// Flashes seen from behind the gun: petals of torn, burning gas round a white heart. Three of them, so no two shots look the same.
for (const [k, s, n] of [[8, 3, 5], [9, 8, 4], [10, 14, 6]]) {
  const r = rng(s), P = Array.from({ length: n }, (_, i) => [i / n * 6.283 + (r() - .5) * .6, .45 + r() * .5, .16 + r() * .13]), f = (x, y) => { const R = Math.hypot(x, y), t = Math.atan2(y, x), w = fbm(x * 6 + s, y * 6, s) - .5; let m = Math.exp(-((R / .2) ** 2)) * 1.3; for (const [a, l, b] of P) { const d = Math.cos(t - a), u = R * d, v = R * Math.sin(t - a) + w * .5 * R; if (u > 0) m = Math.max(m, Math.exp(-((v / (b * (.25 + u) * (1.15 - u / l * .75) + .004)) ** 2)) * S(l + w * .7, l * .05, u)) } return cl(m + .2 * Math.exp(-((R / .42) ** 2))) }
  cell(k, (x, y) => f(x, y) ** 1.2, () => 0, (x, y) => S(.25, 1, f(x, y)) * S(.8, .05, Math.hypot(x, y)))
}
// The flame from the side: a tongue that starts left and breaks up to the right.
cell(11, (x, y) => { const u = (x + .95) / 1.9, w = fbm(x * 3.2, y * 4 + 2, 31) - .5, v = Math.abs(y + w * .3 * u); return S(.34 * Math.sin(Math.min(1, u * 1.25 + .04) * 3.1) + .05, .0, v) * S(1, .5, u + w * .5) * S(0, .05, u) }, () => 0, (x, y) => S(.9, .1, (x + .95) / 1.9) * S(.24, .02, Math.abs(y)))
// Spray of drops (blood, water, dirt): cell 12 fine mist with drops, 13 clods.
{ const r = rng(5), B = Array.from({ length: 150 }, () => { const t = r() * 6.283, d = Math.abs(r() + r() - 1) * .95; return [Math.cos(t) * d, Math.sin(t) * d, .008 + r() * r() * .05 * (1.2 - d)] }), dr = (x, y) => { let m = 0; for (const [a, b, s] of B) m = Math.max(m, S(s, s * .35, Math.hypot(x - a, y - b))); return m }, mi = (x, y) => S(.42, .85, fbm(x * 4, y * 4, 77) + .3 - Math.hypot(x, y) * .55) * .7; cell(12, (x, y) => Math.max(dr(x, y), mi(x, y) * S(.9, .2, Math.hypot(x, y))), (x, y) => dr(x, y) * .06 + mi(x, y) * .2, () => .7) }
{ const p = (x, y, s) => { const R = Math.hypot(x, y), t = Math.atan2(y, x); return R / (.62 + .17 * Math.sin(t * 3 + s) + .1 * Math.sin(t * 5 + s * 2) + (fbm(x * 4, y * 4, 90) - .5) * .25) }; cell(13, (x, y) => S(1, .9, p(x, y, 1)), (x, y) => Math.sqrt(Math.max(0, 1 - p(x, y, 1) ** 2)) * .8 + fbm(x * 7, y * 7, 91) * .3, () => .7) }
// A ring of dust that runs out over the ground, and a streak (tracers, sparks): long in x, hot in the middle.
cell(14, (x, y) => { const R = Math.hypot(x, y), t = Math.atan2(y, x), w = fbm(Math.cos(t) * 3 + 5, Math.sin(t) * 3 + R * 3, 44); return S(.35 + w * .25, .72, R) * S(.98, .74, R) * (.35 + w) }, (x, y) => fbm(x * 6, y * 6, 45) * .5, () => .8)
cell(15, (x, y) => Math.exp(-((y / .2) ** 2)) * S(1, .35, Math.abs(x)) * S(-1, .3, x), () => 0, (x, y) => Math.exp(-((y / .1) ** 2)) * S(-.9, .7, x))
const T = new Int32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ n >>> 1 : n >>> 1; return n }), crc = b => { let c = -1; for (const x of b) c = T[(c ^ x) & 255] ^ c >>> 8; return (c ^ -1) >>> 0 }, chunk = (t, b) => { const o = Buffer.alloc(b.length + 12); o.writeUInt32BE(b.length); o.write(t, 4); b.copy(o, 8); o.writeUInt32BE(crc(o.subarray(4, 8 + b.length)), 8 + b.length); return o }
const raw = Buffer.alloc(W * (W * 4 + 1)); for (let y = 0; y < W; y++) { raw[y * (W * 4 + 1)] = 1; for (let x = 0; x < W * 4; x++) raw[y * (W * 4 + 1) + 1 + x] = D[y * W * 4 + x] - (x > 3 ? D[y * W * 4 + x - 4] : 0) & 255 }
const head = Buffer.alloc(13); head.writeUInt32BE(W); head.writeUInt32BE(W, 4); head[8] = 8; head[9] = 6; const out = new URL('../public/tex/gun-fx.png', import.meta.url).pathname; fs.writeFileSync(out, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))])); console.log(out, (fs.statSync(out).size / 1e6).toFixed(2), 'MB')
if (process.argv[2]) { const g = Buffer.alloc(W * W * 3); for (let i = 0; i < W * W; i++) { const a = D[i * 4 + 3] / 255, nx = D[i * 4] / 127.5 - 1, ny = D[i * 4 + 1] / 127.5 - 1, nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny)), l = cl(-nx * .5 + ny * .6 + nz * .5) * .75 + .2, k = i / W / N | 0, hot = k === 1 && (i % W) / N < 2 || k === 2, b = D[i * 4 + 2] / 255; for (let c = 0; c < 3; c++) g[i * 3 + c] = 255 * (a * (hot ? cl(b * [2.4, 1.3, .6][c] + [.5, .12, .02][c]) : l * b) + (1 - a) * [.25, .3, .38][c]) } fs.writeFileSync(process.argv[2], Buffer.concat([Buffer.from(`P6 ${W} ${W} 255\n`), g])) }
