// Open sights you can see through. The pieces come with rings as thick as their hole and ears taller than the line of sight; here they get a thin ring, short ears and a fine post when they are read.
// The Tern's drum and front hood are part of its body: they become a piece of their own, so they are gone ("folded") when the gun wears a lit sight.
import * as THREE from 'three'
// Which vertices hang together: a number for every loose piece, and its box in millimetres.
function islands(p, I) {
  const n = p.count, id = new Map(), at = new Int32Array(n), P = new Int32Array(n), find = a => { while (P[a] !== a) a = P[a] = P[P[a]]; return a }
  for (let i = 0; i < n; i++) { P[i] = i; const k = `${Math.round(p.getX(i) * 2e4)},${Math.round(p.getY(i) * 2e4)},${Math.round(p.getZ(i) * 2e4)}`, o = id.get(k); if (o === undefined) id.set(k, i); at[i] = o ?? i }
  for (let i = 0; i < I.length; i += 3) { const a = find(at[I[i]]); P[find(at[I[i + 1]])] = a; P[find(at[I[i + 2]])] = a }
  const box = new Map(), of = i => box.get(find(at[i])); for (let i = 0; i < n; i++) { const r = find(at[i]), x = p.getX(i) * 1e3, y = p.getY(i) * 1e3, z = p.getZ(i) * 1e3; let b = box.get(r); if (!b) box.set(r, b = { lo: [x, y, z], hi: [x, y, z] }); const q = [x, y, z]; for (let k = 0; k < 3; k++) { b.lo[k] = Math.min(b.lo[k], q[k]); b.hi[k] = Math.max(b.hi[k], q[k]) } }
  return of
}
const ring = (q, cy, r0, r1, R0, R1) => { const r = Math.hypot(q[0], q[1] - cy) || 1, w = (R0 + (r - r0) / (r1 - r0) * (R1 - R0)) / r; q[0] *= w; q[1] = cy + (q[1] - cy) * w }
// q: a point in millimetres, b: the box of the piece it belongs to
const SHAPE = {
  'carbine.rear'(q, b) { if (b.hi[1] > 70) ring(q, 66.1, 5.4, 8.4, 7.1, 7.9); else if (b.hi[1] > 55) { q[0] *= .5; if (q[1] > 57) q[1] = 58.7 } },
  'carbine.front'(q, b) { if (b.hi[1] > 70) { q[0] = Math.sign(q[0]) * (7.7 + (Math.abs(q[0]) - 7.2) * .55); if (q[1] > 45) q[1] = 45 + (q[1] - 45) * .42 } else if (b.hi[1] > 60) { q[0] *= .74; if (q[1] < 55) q[1] -= 6 } else if (b.hi[1] > 45 && q[1] > 40) q[1] = 40 + (q[1] - 40) * .5 },
  'falk5.sights'(q, b) {
    if (b.lo[2] < -300) { if (b.hi[1] > 55) ring(q, 48.2, 9.2, 11.8, 10.7, 11.8); else if (b.hi[1] < 49) q[0] *= .72; return } // the hood in front and its post
    if (b.hi[1] - b.lo[1] > 25) { q[0] = Math.sign(q[0]) * (5.5 + (Math.abs(q[0]) - 8.8) * .6); if (q[1] > 40) q[1] = 43.6; q[2] = -4.2 + (q[2] + 4.2) * .36 } // two arms that hold the ring
    else { ring(q, 48.2, 3.2, 8.8, 7, 7.9); q[2] = -4.2 + (q[2] + 4.2) * .4 }
  },
}
const DRUM = b => b.hi[1] > 47 && (b.lo[2] < -324 && b.hi[2] < -324 || b.lo[2] > -17) || b.lo[1] > 38 && b.lo[2] > -10, NOTCH = b => b.lo[2] > -8 && b.hi[2] < 0 && b.hi[0] - b.lo[0] < 3 // the little nubs around the drum go
export const PART = { 'falk5.sights': 'falk5.body' }
export function trim(k, g) {
  if (k !== 'falk5.body' && !SHAPE[k]) return g
  const p = g.attributes.position, I = g.index.array, of = islands(p, I), own = k.startsWith('falk5.')
  if (own) { const keep = []; for (let i = 0; i < I.length; i += 3) { const b = of(I[i]), s = DRUM(b); if (k === 'falk5.sights' ? s && !NOTCH(b) : !s) keep.push(I[i], I[i + 1], I[i + 2]) } g.setIndex(new THREE.BufferAttribute(new Uint16Array(keep), 1)) }
  const f = SHAPE[k]; if (f) { const q = [0, 0, 0]; for (let i = 0; i < p.count; i++) { q[0] = p.getX(i) * 1e3; q[1] = p.getY(i) * 1e3; q[2] = p.getZ(i) * 1e3; f(q, of(i)); p.setXYZ(i, q[0] / 1e3, q[1] / 1e3, q[2] / 1e3) } }
  if (own && k !== 'falk5.body') { // only the corners it uses
    const J = g.index.array, m = new Map(), old = []; for (let i = 0; i < J.length; i++) { let a = m.get(J[i]); if (a === undefined) { m.set(J[i], a = old.length); old.push(J[i]) } J[i] = a }
    const pick = (a, C, n) => { const o = new C(old.length * n); old.forEach((v, i) => { for (let c = 0; c < n; c++) o[i * n + c] = a.data ? a.data.array[v * n + c] : a.array[v * n + c] }); return o }
    const A = g.attributes, nb = new THREE.InterleavedBuffer(pick(A.normal, Int8Array, 4), 4), uv = A.uv, mat = A.aMat; g.setAttribute('position', new THREE.BufferAttribute(pick(p, Float32Array, 3), 3)); g.setAttribute('uv', new THREE.BufferAttribute(pick(uv, uv.array.constructor, 2), 2, uv.normalized)); g.setAttribute('aMat', new THREE.BufferAttribute(pick(mat, Uint8Array, 4), 4)); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(nb, 3, 0, true)); g.setAttribute('aAo', new THREE.InterleavedBufferAttribute(nb, 1, 3, true))
  }
  return g
}
