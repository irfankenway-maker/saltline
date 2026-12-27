// Packs the guns built by scripts/combat-models.py: their meshes go to the end of public/data/guns/guns.bin, their pictures become public/tex/gun-NAME.{col,nor}.ktx2.
// node scripts/combat-models.mjs BAKED_DIR name...      Run it after scripts/combat-pack.mjs (which writes guns.bin from the start). Running it again replaces what it added.
// The pictures are block compressed (BC7) by the small encoder below: a quarter of the memory of plain ones on the graphics card, and nothing to unpack in the browser.
import fs from 'node:fs'
import zlib from 'node:zlib'
import { write, createDefaultContainer } from '../node_modules/three/examples/jsm/libs/ktx-parse.module.js'
const [dir, ...names] = process.argv.slice(2), pub = new URL('../public/', import.meta.url).pathname

// ---- reading: numpy's npz (a plain zip) and png ----
function npz(file) {
  const b = fs.readFileSync(file), out = {}; let e = b.length - 22; while (b.readUInt32LE(e) !== 0x06054b50) e--
  let c = b.readUInt32LE(e + 16)
  for (let i = b.readUInt16LE(e + 10); i > 0; i--) {
    const how = b.readUInt16LE(c + 10), size = b.readUInt32LE(c + 20), nl = b.readUInt16LE(c + 28), at = b.readUInt32LE(c + 42), name = b.toString('utf8', c + 46, c + 46 + nl).replace(/\.npy$/, '')
    const from = at + 30 + b.readUInt16LE(at + 26) + b.readUInt16LE(at + 28), len = size === 0xffffffff ? 0 : size; if (!len) throw new Error('zip64 entry without a size: ' + name)
    let d = b.subarray(from, from + len); if (how === 8) d = zlib.inflateRawSync(d)
    const v2 = d[6] > 1, hl = v2 ? d.readUInt32LE(8) : d.readUInt16LE(8), h = d.toString('latin1', v2 ? 12 : 10, (v2 ? 12 : 10) + hl), type = /'descr': '([^']+)'/.exec(h)[1], shape = /'shape': \(([^)]*)\)/.exec(h)[1].split(',').filter(s => s.trim()).map(Number), raw = Uint8Array.from(d.subarray((v2 ? 12 : 10) + hl)).buffer
    const T = { '<f4': Float32Array, '<f8': Float64Array, '<i4': Int32Array, '<u4': Uint32Array, '<i8': BigInt64Array, '<u2': Uint16Array }[type]; if (!T) throw new Error(type)
    out[name] = { a: type === '<i8' ? Array.from(new T(raw), Number) : new T(raw), shape }; c += 46 + nl + b.readUInt16LE(c + 30) + b.readUInt16LE(c + 32)
  }
  return out
}
function png(file) {
  const b = fs.readFileSync(file), w = b.readUInt32BE(16), h = b.readUInt32BE(20); if (b[24] !== 8 || b[25] !== 6 || b[28]) throw new Error('need a plain 8 bit rgba png')
  const parts = []; for (let p = 8; p < b.length;) { const n = b.readUInt32BE(p); if (b.toString('latin1', p + 4, p + 8) === 'IDAT') parts.push(b.subarray(p + 8, p + 8 + n)); p += 12 + n }
  const r = zlib.inflateSync(Buffer.concat(parts)), L = w * 4, o = new Uint8Array(L * h)
  for (let y = 0; y < h; y++) { const f = r[y * (L + 1)], s = y * (L + 1) + 1, d = y * L
    for (let x = 0; x < L; x++) { const a = x > 3 ? o[d + x - 4] : 0, u = y ? o[d + x - L] : 0, c = x > 3 && y ? o[d + x - L - 4] : 0; let q = 0; if (f === 1) q = a; else if (f === 2) q = u; else if (f === 3) q = (a + u) >> 1; else if (f === 4) { const p = a + u - c, pa = Math.abs(p - a), pb = Math.abs(p - u), pc = Math.abs(p - c); q = pa <= pb && pa <= pc ? a : pb <= pc ? u : c } o[d + x] = r[s + x] + q } }
  return { w, h, d: o }
}
const LIN = Float32Array.from({ length: 256 }, (_, i) => (i / 255) ** 2.2)
function half({ w, h, d }, srgb) {
  const W = Math.max(1, w >> 1), H = Math.max(1, h >> 1), o = new Uint8Array(W * H * 4)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let c = 0; c < 4; c++) { const x1 = Math.min(w - 1, x * 2 + 1), y1 = Math.min(h - 1, y * 2 + 1), q = [d[(y * 2 * w + x * 2) * 4 + c], d[(y * 2 * w + x1) * 4 + c], d[(y1 * w + x * 2) * 4 + c], d[(y1 * w + x1) * 4 + c]]; o[(y * W + x) * 4 + c] = srgb && c < 3 ? Math.round(((LIN[q[0]] + LIN[q[1]] + LIN[q[2]] + LIN[q[3]]) / 4) ** (1 / 2.2) * 255) : (q[0] + q[1] + q[2] + q[3] + 2) >> 2 }
  return { w: W, h: H, d: o }
}

// ---- BC7: mode 6 (colour and roughness on one line, sixteen steps) and mode 5 (roughness on its own), whichever comes closer ----
const W4 = [0, 4, 9, 13, 17, 21, 26, 30, 34, 38, 43, 47, 51, 55, 60, 64], W2 = [0, 21, 43, 64], px = new Float32Array(64), best = new Uint8Array(16), tmp = new Uint8Array(16), bits = { o: null, at: 0, n: 0 }
const put = (v, n) => { for (let i = 0; i < n; i++, bits.n++) if ((v >> i) & 1) bits.o[bits.at + (bits.n >> 3)] |= 1 << (bits.n & 7) }
const mean = new Float32Array(4), ax = new Float32Array(4), E = new Float32Array(8), cov = new Float32Array(16)
function line(c0, c1) {   // the main direction of the sixteen points, and its two ends
  const n = c1 - c0; for (let c = c0; c < c1; c++) { let s = 0; for (let i = 0; i < 16; i++) s += px[i * 4 + c]; mean[c] = s / 16 }
  for (let a = c0; a < c1; a++) for (let b = a; b < c1; b++) { let s = 0; for (let i = 0; i < 16; i++) s += (px[i * 4 + a] - mean[a]) * (px[i * 4 + b] - mean[b]); cov[a * 4 + b] = cov[b * 4 + a] = s }
  let top = c0; for (let c = c0; c < c1; c++) if (cov[c * 5] > cov[top * 5]) top = c; for (let c = c0; c < c1; c++) ax[c] = cov[top * 4 + c]
  for (let k = 0; k < 5; k++) { const v = [0, 0, 0, 0]; let l = 0; for (let a = c0; a < c1; a++) { for (let b = c0; b < c1; b++) v[a] += cov[a * 4 + b] * ax[b]; l += v[a] * v[a] } l = Math.sqrt(l) || 1; for (let a = c0; a < c1; a++) ax[a] = v[a] / l }
  let lo = 0, hi = 0; for (let i = 0; i < 16; i++) { let t = 0; for (let c = c0; c < c1; c++) t += (px[i * 4 + c] - mean[c]) * ax[c]; if (t < lo) lo = t; if (t > hi) hi = t }
  for (let c = c0; c < c1; c++) { E[c] = mean[c] + ax[c] * lo; E[c + 4] = mean[c] + ax[c] * hi } return n
}
const clamp = v => v < 0 ? 0 : v > 255 ? 255 : v
function fit(q, idx, W, c0, c1) {   // nearest step for every point; returns the error
  let err = 0; const n = W.length, dx = [0, 0, 0, 0]; let len = 0; for (let c = c0; c < c1; c++) { dx[c] = q[c + 4] - q[c]; len += dx[c] * dx[c] }
  for (let i = 0; i < 16; i++) { let t = 0; for (let c = c0; c < c1; c++) t += (px[i * 4 + c] - q[c]) * dx[c]; t = len ? t / len * 64 : 0; let k = 0, b = 1e9; for (let j = 0; j < n; j++) { const d = Math.abs(W[j] - t); if (d < b) { b = d; k = j } } idx[i] = k; for (let c = c0; c < c1; c++) { const v = ((64 - W[k]) * q[c] + W[k] * q[c + 4] + 32) >> 6, d = v - px[i * 4 + c]; err += d * d } }
  return err
}
function solve(idx, W, c0, c1) {   // best ends for these steps
  let aa = 0, ab = 0, bb = 0; for (let i = 0; i < 16; i++) { const t = W[idx[i]] / 64; aa += (1 - t) * (1 - t); ab += t * (1 - t); bb += t * t } const D = aa * bb - ab * ab; if (Math.abs(D) < 1e-6) return false
  for (let c = c0; c < c1; c++) { let x = 0, y = 0; for (let i = 0; i < 16; i++) { const t = W[idx[i]] / 64, v = px[i * 4 + c]; x += (1 - t) * v; y += t * v } E[c] = clamp((x * bb - y * ab) / D); E[c + 4] = clamp((y * aa - x * ab) / D) } return true
}
const q6 = new Int32Array(8), b6 = new Int32Array(8), q5 = new Int32Array(8), b5 = new Int32Array(8), i6 = new Uint8Array(16), i5 = new Uint8Array(16), ia = new Uint8Array(16)
function end6(o) { let be = 1e9, bp = 0; for (let p = 0; p < 2; p++) { let e = 0; for (let c = 0; c < 4; c++) { const v = Math.max(0, Math.min(127, Math.round((E[o + c] - p) / 2))) * 2 + p; e += (v - E[o + c]) ** 2 } if (e < be) { be = e; bp = p } } for (let c = 0; c < 4; c++) q6[o + c] = Math.max(0, Math.min(127, Math.round((E[o + c] - bp) / 2))) * 2 + bp }
const end5 = () => { for (let c = 0; c < 8; c++) if ((c & 3) < 3) { const v = Math.max(0, Math.min(127, Math.round(E[c] / 255 * 127))); q5[c] = v << 1 | v >> 6 } }
function block(o, at) {
  let e6 = 1e9, e5 = 1e9
  line(0, 4); for (let k = 0; k < 3; k++) { end6(0); end6(4); const e = fit(q6, tmp, W4, 0, 4); if (e < e6) { e6 = e; b6.set(q6); i6.set(tmp) } if (e < 24 || !solve(tmp, W4, 0, 4)) break }
  if (e6 > 24) {
    let ec = 1e9, ea = 1e9; line(0, 3); for (let k = 0; k < 3; k++) { end5(); const e = fit(q5, tmp, W2, 0, 3); if (e < ec) { ec = e; for (let c = 0; c < 8; c++) if ((c & 3) < 3) b5[c] = q5[c]; i5.set(tmp) } if (!solve(tmp, W2, 0, 3)) break }
    let lo = 255, hi = 0; for (let i = 0; i < 16; i++) { const v = px[i * 4 + 3]; if (v < lo) lo = v; if (v > hi) hi = v } E[3] = lo; E[7] = hi; for (let k = 0; k < 3; k++) { q5[3] = Math.round(E[3]); q5[7] = Math.round(E[7]); const e = fit(q5, tmp, W2, 3, 4); if (e < ea) { ea = e; b5[3] = q5[3]; b5[7] = q5[7]; ia.set(tmp) } if (!solve(tmp, W2, 3, 4)) break }
    e5 = ec + ea
  }
  bits.o = o; bits.at = at; bits.n = 0
  if (e6 <= e5) {
    if (i6[0] > 7) { for (let c = 0; c < 4; c++) { const t = b6[c]; b6[c] = b6[c + 4]; b6[c + 4] = t } for (let i = 0; i < 16; i++) i6[i] = 15 - i6[i] }
    put(64, 7); for (let c = 0; c < 4; c++) { put(b6[c] >> 1, 7); put(b6[c + 4] >> 1, 7) } put(b6[0] & 1, 1); put(b6[4] & 1, 1); for (let i = 0; i < 16; i++) put(i6[i], i ? 4 : 3); return e6
  }
  if (i5[0] > 1) { for (let c = 0; c < 3; c++) { const t = b5[c]; b5[c] = b5[c + 4]; b5[c + 4] = t } for (let i = 0; i < 16; i++) i5[i] = 3 - i5[i] } if (ia[0] > 1) { const t = b5[3]; b5[3] = b5[7]; b5[7] = t; for (let i = 0; i < 16; i++) ia[i] = 3 - ia[i] }
  put(32, 6); put(0, 2); for (let c = 0; c < 3; c++) { put(b5[c] >> 1, 7); put(b5[c + 4] >> 1, 7) } put(b5[3], 8); put(b5[7], 8); for (let i = 0; i < 16; i++) put(i5[i], i ? 2 : 1); for (let i = 0; i < 16; i++) put(ia[i], i ? 2 : 1); return e5
}
export function bc7({ w, h, d }) {
  const W = Math.max(1, w + 3 >> 2), H = Math.max(1, h + 3 >> 2), o = new Uint8Array(W * H * 16); let err = 0
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { for (let i = 0; i < 16; i++) { const X = Math.min(w - 1, x * 4 + (i & 3)), Y = Math.min(h - 1, y * 4 + (i >> 2)), s = (Y * w + X) * 4; px[i * 4] = d[s]; px[i * 4 + 1] = d[s + 1]; px[i * 4 + 2] = d[s + 2]; px[i * 4 + 3] = d[s + 3] } err += block(o, (y * W + x) * 16) }
  return { o, err: Math.sqrt(err / (w * h * 4)) }
}
export function ktx2(img, srgb, file) {
  const c = createDefaultContainer(), levels = []; let first = 0; c.vkFormat = srgb ? 146 : 145; c.pixelWidth = img.w; c.pixelHeight = img.h; c.supercompressionScheme = 2; c.typeSize = 1   // BC7 sRGB / UNORM, zstd
  for (let m = img; ; m = half(m, srgb)) { const { o, err } = bc7(m); if (!levels.length) first = err; levels.push({ levelData: new Uint8Array(zlib.zstdCompressSync(o, { params: { [zlib.constants.ZSTD_c_compressionLevel]: 19 } })), uncompressedByteLength: o.length }); if (m.w === 1 && m.h === 1) break }
  c.levels = levels; c.levelCount = levels.length; const f = c.dataFormatDescriptor[0]; f.colorModel = 134; f.colorPrimaries = 1; f.transferFunction = srgb ? 2 : 1; f.texelBlockDimension = [3, 3, 0, 0]; f.bytesPlane = [16, 0, 0, 0, 0, 0, 0, 0]; f.samples = [{ bitOffset: 0, bitLength: 127, channelType: 0, samplePosition: [0, 0, 0, 0], sampleLower: 0, sampleUpper: 0xffffffff }]
  const b = write(c); fs.writeFileSync(file, b); return `${(b.length / 1e6).toFixed(2)} MB, off by ${first.toFixed(2)} of 255`
}

if (names.length) {
  const J = JSON.parse(fs.readFileSync(pub + 'data/guns/guns.json')); let B = fs.readFileSync(pub + 'data/guns/guns.bin'); J.made ||= { from: B.length, names: [] }; const out = [], keep = []; let at = J.made.from
  const add = b => { const pad = (4 - at % 4) % 4; if (pad) { out.push(Buffer.alloc(pad)); at += pad } const o = at; out.push(Buffer.from(b.buffer, b.byteOffset, b.byteLength)); at += b.byteLength; return o }
  const cut = (o, n) => new Uint8Array(B.subarray(o, o + n))
  for (const k in J.mesh) { const g = k.split('.')[0]; if (!J.made.names.includes(g)) continue; if (names.includes(g)) delete J.mesh[k]; else keep.push(k) }
  for (const k of keep) { const e = J.mesh[k]; e.i = [add(cut(e.i[0], e.i[1] * 2)), e.i[1]]; e.p = [add(cut(e.p[0], e.n * 6)), e.p[1]]; e.nrm = add(cut(e.nrm, e.n * 4)); e.u = [add(cut(e.u[0], e.n * 4)), e.u[1]]; e.m = add(cut(e.m, e.n * 4)) }
  for (const g of names) {
    const z = npz(`${dir}/${g}.npz`); let tris = 0
    for (const k in z) {
      if (!k.endsWith('_p')) continue
      const q = k.slice(0, -2), p = z[k].a, n = p.length / 3, ix = Uint16Array.from(z[q + '_i'].a), N = z[q + '_n'].a, u = z[q + '_u'].a, m = z[q + '_m'].a, mw = m.length / n; if (n > 65535) throw new Error('too many points in ' + q)
      let top = 0; for (const v of p) top = Math.max(top, Math.abs(v)); const s = 32000 / top, P = Int16Array.from(p, v => Math.round(v * s)), R = new Int8Array(n * 4), U = Uint16Array.from(u, v => Math.round(Math.max(0, Math.min(1, v)) * 65535)), M = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) R[i * 4 + c] = Math.round(N[i * 3 + c] * 127); M[i * 4 + 1] = 127; M[i * 4 + 2] = Math.round(m[i * mw] * 255) }
      J.mesh[`${g}.${q}`] = { n, i: [add(ix), ix.length], p: [add(P), 1 / s], nrm: add(R), u: [add(U), 0], m: add(M) }; tris += ix.length / 3
    }
    let c = png(`${dir}/${g}.col.png`), r = png(`${dir}/${g}.nor.png`); while (r.w > 1024) r = half(r, false)
    console.log(g, tris, 'triangles; colour', ktx2(c, true, `${pub}tex/gun-${g}.col.ktx2`), '; normals', ktx2(r, false, `${pub}tex/gun-${g}.nor.ktx2`))
  }
  J.made.names = [...new Set([...J.made.names, ...names])]; fs.writeFileSync(pub + 'data/guns/guns.bin', Buffer.concat([B.subarray(0, J.made.from), ...out])); fs.writeFileSync(pub + 'data/guns/guns.json', JSON.stringify(J)); console.log((at / 1e6).toFixed(1), 'MB of meshes')
}
