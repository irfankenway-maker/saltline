// Cuts layers out of a KTX2 texture array (BasisLZ) without touching the pixels: node scripts/world-tex.mjs
// The palettes stay, only the pictures of the layers we don't use go.
import fs from 'node:fs'
const SRC = new URL('../../cold-entry-test/public/tex/', import.meta.url), OUT = new URL('../public/tex/', import.meta.url)
const ALL = JSON.parse(fs.readFileSync(new URL('../../cold-entry-test/public/data/props.json', import.meta.url))).layers
// (layers whose name starts with ~ lie in another file, small.*.ktx2, with numbers of their own: not for here)
export const KEEP = ['plaster', 'tile_w', 'tile_a', 'tile_c', 'terrazzo', 'planks', 'parquet', 'laminate', 'carpet', 'ceiling', 'brick_a', 'brick_b', 'brick_c', 'stucco', 'pavement', 'asphalt', 'roof', 'linen', 'plate', 'paint', 'smooth', 'metal', 'oak', 'siding', 'shingle', 'zinc', 'rust', 'block', 'dirt', 'grass', 'ply', 'panel', 'boards',
  '#sofa_a', '#sofa_c', '#armchair_a', '#coffee_a', '#dining_chair', '#dining_table', '#round_table', '#desk', '#sideboard', '#drawers', '#commode', '#cupboard', '#dresser', '#bookshelf', '#daybed', '#stove',
  'paper_a', 'paper_b', 'tile_b', 'wool', '#frame_a', '#frame_b']
function cut(from, to) {
  const b = fs.readFileSync(new URL(from, SRC)), u = o => b.readUInt32LE(o), L = u(32), F = u(36), M = u(40), old = k => ALL[k]; if (u(44) !== 1) throw Error('not BasisLZ')
  const dfd = [u(48), u(52)], kvd = [u(56), u(60)], sgd = [Number(b.readBigUInt64LE(64)), Number(b.readBigUInt64LE(72))], lev = []; for (let i = 0; i < M; i++) lev.push([Number(b.readBigUInt64LE(80 + i * 24)), Number(b.readBigUInt64LE(88 + i * 24))])
  const n = KEEP.length, head = Buffer.alloc(80 + M * 24); b.copy(head, 0, 0, 80); head.writeUInt32LE(n, 32)
  const descs = Buffer.alloc(M * n * 20), data = []
  for (let m = 0; m < M; m++) { const parts = []; let at = 0; KEEP.forEach((k, i) => { const s = sgd[0] + 20 + (m * L * F + old(k)) * 20, d = (m * n + i) * 20; descs.writeUInt32LE(u(s), d); for (const e of [4, 12]) { const o = u(s + e), l = u(s + e + 4); if (l) parts.push(b.subarray(lev[m][0] + o, lev[m][0] + o + l)); descs.writeUInt32LE(l ? at : 0, d + e); descs.writeUInt32LE(l, d + e + 4); at += l } }); data.push(Buffer.concat(parts)) }
  const tail = b.subarray(sgd[0] + 20 + L * F * M * 20, sgd[0] + sgd[1]), S = Buffer.concat([b.subarray(sgd[0], sgd[0] + 20), descs, tail])
  let at = head.length; const out = [], put = (x, al) => { const p = (al - at % al) % al; if (p) { out.push(Buffer.alloc(p)); at += p } const o = at; out.push(x); at += x.length; return o }
  const D = b.subarray(dfd[0], dfd[0] + dfd[1]), K = b.subarray(kvd[0], kvd[0] + kvd[1]); head.writeUInt32LE(put(D, 4), 48); head.writeUInt32LE(put(K, 4), 56); head.writeBigUInt64LE(BigInt(put(S, 8)), 64); head.writeBigUInt64LE(BigInt(S.length), 72)
  for (let m = M - 1; m >= 0; m--) { const o = put(data[m], 1); head.writeBigUInt64LE(BigInt(o), 80 + m * 24); head.writeBigUInt64LE(BigInt(data[m].length), 88 + m * 24) }
  const f = Buffer.concat([head, ...out]); fs.writeFileSync(new URL(to, OUT), f); console.log(to, (b.length / 1e6).toFixed(1), '->', (f.length / 1e6).toFixed(1), 'MB,', n, 'layers')
}
if (process.argv[1]?.endsWith('world-tex.mjs')) { cut('big.col.ktx2', 'env-col.ktx2'); cut('big.nor.ktx2', 'env-nor.ktx2') }
