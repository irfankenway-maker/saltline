// Packs the soldiers for src/gfx/people from the owner's earlier game: node scripts/bots-pack.mjs [../cold-entry-test]
// Seven men with every piece of gear, each piece in four levels of detail that share one set of points, 22 bones (fingers are baked
// into a gripping and an open hand), motion capture, and the camouflage patterns woven once instead of while loading.
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import * as THREE from 'three'
import { MeshoptSimplifier as MS } from 'three/examples/jsm/libs/meshopt_simplifier.module.js'
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), FROM = path.resolve(process.argv[2] || path.join(ROOT, '../cold-entry-test'))
const { BUILD, shaper } = await import(FROM + '/src/gfx/figure.js'), { CAMOS, weave } = await import(FROM + '/src/camos.js')
await MS.ready
const V3 = THREE.Vector3, Q4 = THREE.Quaternion, M4 = THREE.Matrix4
const J = JSON.parse(fs.readFileSync(FROM + '/public/data/people.json')), MAIN = fs.readFileSync(FROM + '/public/data/people.bin')
const B = Object.fromEntries(J.bones.map((n, i) => [n, i])), KEEP = J.keep, SLOT = J.bones.map((n, i) => KEEP.indexOf(i))
const slotOf = i => { while (SLOT[i] < 0) i = J.parent[i]; return SLOT[i] } // a finger belongs to its hand
const DROP = new Set(['quad', 'dual', 'mono', 'flat'])
const POS = 2.2, CURL = .16
const FING = [['Index1', 'Index2', 'Index3'], ['Grip1', 'Grip2', 'Grip3'], ['Ring1', 'Ring2', 'Ring3'], ['Pinky1', 'Pinky2', 'Pinky3'], ['Thumb', 'Thumb2', 'Thumb3']]
// How far each joint of a finger closes: index, middle, ring, little (three each), thumb across the palm, its three joints, how spread they stay.
const HAND = {
  open: [.2, .34, .18, .3, .42, .22, .38, .46, .25, .44, .46, .25, .3, .1, .12, .16, .3],
  Right: [.36, .8, .4, 1, 1.35, .75, 1.08, 1.35, .75, 1.15, 1.3, .75, .55, .22, .35, .3, .05],
  Left: [.5, .75, .42, .58, .8, .45, .64, .82, .45, .68, .8, .45, .2, .08, .14, .18, .25],
}
const basis = (f, n) => { const x = new V3().crossVectors(f, n).normalize(), y = new V3().crossVectors(x, f).normalize(); return new Q4().setFromRotationMatrix(new M4().makeBasis(f.clone().normalize(), y, x)) }
const chunks = []; let size = 0
const put = a => { const pad = (4 - size % 4) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); size += pad } const at = size, b = Buffer.from(a.buffer, a.byteOffset, a.byteLength); chunks.push(b); size += b.length; return at }
const read = (buf, T, at, n) => new T(buf.buffer.slice(buf.byteOffset + at, buf.byteOffset + at + n * T.BYTES_PER_ELEMENT))

const out = { pos: POS, curl: CURL, bones: KEEP.map(i => J.bones[i]), parent: KEEP.map(i => J.parent[i] < 0 ? -1 : slotOf(J.parent[i])), models: {}, clips: {} }
const P = [], N = [], U = [], I4 = [], W4 = [], C = [], IX = [[], [], [], []], CUT = []
let base = 0

function hands(j, tips, ends) {
  const side = (s, tip) => {
    const h = j[B[s + 'Hand']], f = tip.clone().sub(h).normalize(), ac = j[B[s + 'Thumb']].clone().sub(h); ac.addScaledVector(f, -ac.dot(f)).normalize()
    const n = new V3().crossVectors(f, ac).normalize(); if (n.x * (s === 'Left' ? -1 : 1) < 0) n.negate()
    const opp = new V3().crossVectors(ac, n).normalize()
    return { f, n, opp, inv: basis(f, n).invert(), fing: FING.map((q, i) => { const b = q.map(x => B[s + x]), d = new V3(...ends[i + (s === 'Right' ? 5 : 0)]).sub(j[b[0]]).normalize(), flat = d.clone().addScaledVector(n, -d.dot(n)).normalize(); return { b, ax: new V3().crossVectors(d, n).normalize(), fan: i < 4 ? Math.atan2(new V3().crossVectors(flat, f).dot(n), flat.dot(f)) : 0 } }) }
  }
  return { Left: side('Left', tips[3]), Right: side('Right', tips[4]) }
}
// Turns and places of the finger bones when a hand that has not moved closes like A.
function curl(R, s, A, j) {
  const W = new Map([[B[s + 'Hand'], new Q4()]]), O = new Map([[B[s + 'Hand'], j[B[s + 'Hand']].clone()]])
  R.fing.forEach(({ b, ax, fan }, g) => { let p = B[s + 'Hand']; b.forEach((o, i) => {
    const q = new Q4().setFromAxisAngle(ax, A[g * 3 + i + (g === 4 ? 1 : 0)]); if (!i) q.premultiply(g === 4 ? new Q4().setFromAxisAngle(R.opp, A[12]) : new Q4().setFromAxisAngle(R.n, fan * (1 - A[16])))
    W.set(o, W.get(p).clone().multiply(q)); O.set(o, j[o].clone().sub(j[p]).applyQuaternion(W.get(p)).add(O.get(p))); p = o
  }) })
  return { W, O }
}

const LODS = [1, .34, .1, .03], stats = {}
for (const k of ['s1', 's2', 's3', 's4', 's5', 's6', 's7']) {
  const O = J.people[k], F = shaper(J.bones, J.parent, O.J, BUILD[k]), j = F.J.map(a => new V3(...a)), TI = ['Head', 'LeftToeBase', 'RightToeBase', 'LeftGrip3', 'RightGrip3']
  const tips = O.tips.map((a, i) => new V3(...F.tip(a, TI[i]))), ends = O.ends.map((a, i) => F.tip(a, i < 5 ? 'LeftHand' : 'RightHand')), H = hands(j, tips, ends)
  const pose = { Left: [curl(H.Left, 'Left', HAND.Left, j), curl(H.Left, 'Left', HAND.open, j)], Right: [curl(H.Right, 'Right', HAND.Right, j), curl(H.Right, 'Right', HAND.open, j)] }
  const rec = out.models[k] = { J: KEEP.map(i => j[i].toArray().map(v => +v.toFixed(5))), hand: {}, groups: {}, cut: {} }
  for (const s of ['Left', 'Right']) rec.hand[s] = { inv: H[s].inv.toArray().map(v => +v.toFixed(6)), tip: tips[s === 'Left' ? 3 : 4].toArray().map(v => +v.toFixed(5)) }
  rec.toe = tips[1].toArray().map(v => +v.toFixed(5)); rec.top = tips[0].toArray().map(v => +v.toFixed(5))
  for (const part of [0, 1]) {
    const e = J.mesh[k + part], buf = e.f ? fs.readFileSync(`${FROM}/public/data/people/${e.f}.bin`) : MAIN, n = e.n
    const p = read(buf, Int16Array, e.p[0], n * 3), nr = read(buf, Int8Array, e.nrm, n * 4), b = read(buf, Uint8Array, e.b, n * 4), w = read(buf, Uint8Array, e.w, n * 4), ix = read(buf, Uint16Array, e.i[0], e.i[1])
    const uv = e.u[1] ? Uint16Array.from(read(buf, Int16Array, e.u[0], n * 2), v => Math.max(0, Math.min(65535, v * e.u[1] * 65535))) : read(buf, Uint16Array, e.u[0], n * 2)
    const g = e.g || { [part ? 'brow' : 'base']: [0, e.i[1]] }, use = new Set(); for (const name in g) if (!DROP.has(name)) for (let i = 0; i < g[name].length; i += 2) for (let q = 0; q < g[name][i + 1]; q++) use.add(ix[g[name][i] + q])
    const map = new Map(); let m = 0; const pos = [], nor = []; let eyeY = 0, eyeN = 0, eyeZ = -9
    for (let i = 0; i < n; i++) {
      if (!use.has(i)) continue
      map.set(i, m++)
      const Pn = [0, 0, 0], Mn = [0, 0, 0], i4 = i * 4; F.move([p[i * 3] * e.p[1], p[i * 3 + 1] * e.p[1], p[i * 3 + 2] * e.p[1]], [nr[i4], nr[i4 + 1], nr[i4 + 2]], b.subarray(i4, i4 + 4), w.subarray(i4, i4 + 4), Pn, Mn)
      let a = new V3(...Pn), c = new V3(), no = new V3(...Mn).normalize()
      let hw = 0, s = null; for (let q = 0; q < 4; q++) if (w[i4 + q]) { const nm = J.bones[b[i4 + q]]; if (/(Hand|Grip|Thumb|Index|Ring|Pinky)/.test(nm)) { hw += w[i4 + q]; s = nm.startsWith('Left') ? 'Left' : 'Right' } }
      if (s) { // bake the closed hand, and remember the way to the open one
        const at = (S) => { const o = new V3(); let nn = new V3(), sum = 0; for (let q = 0; q < 4; q++) { const x = w[i4 + q] / 255; if (!x) continue; sum += x; const bo = b[i4 + q], T = S.W.get(bo); if (!T) { o.addScaledVector(a, x); nn.addScaledVector(no, x); continue } o.addScaledVector(a.clone().sub(j[bo]).applyQuaternion(T).add(S.O.get(bo)), x); nn.addScaledVector(no.clone().applyQuaternion(T), x) } return [o.divideScalar(sum), nn.normalize()] }
        const [shut, nn] = at(pose[s][0]), [open] = at(pose[s][1]); c = open.sub(shut); a = shut; no = nn
      }
      const wt = new Map(); for (let q = 0; q < 4; q++) if (w[i4 + q]) { const t = slotOf(b[i4 + q]); wt.set(t, (wt.get(t) || 0) + w[i4 + q]) }
      const L = [...wt].sort((x, y) => y[1] - x[1]).slice(0, 4), S = L.reduce((x, y) => x + y[1], 0); let left = 255; L.forEach((x, q) => { x[1] = q === L.length - 1 ? left : Math.round(x[1] / S * 255); left -= x[1] }); while (L.length < 4) L.push([0, 0])
      pos.push(a.x, a.y, a.z); nor.push(no.x, no.y, no.z)
      P.push(...[a.x, a.y, a.z].map(v => Math.round(Math.max(-1, Math.min(1, v / POS)) * 32767)), 0); N.push(...[no.x, no.y, no.z].map(v => Math.round(v * 127)), 0); U.push(uv[i * 2], uv[i * 2 + 1]); I4.push(...L.map(x => x[0])); W4.push(...L.map(x => x[1])); C.push(...[c.x, c.y, c.z].map(v => Math.round(Math.max(-1, Math.min(1, v / CURL)) * 127)), Math.max(0, nr[i4 + 3]))
      const u = uv[i * 2] / 65535, v = uv[i * 2 + 1] / 65535; if (!part && u > .5 && u < .625 && v > .75 && v < .875) { eyeY += a.y; eyeN++; eyeZ = Math.max(eyeZ, a.z) }
    }
    if (!part) { rec.eye = [+(eyeY / (eyeN || 1)).toFixed(4), +eyeZ.toFixed(4)]; stats[k] = m }
    const fp = new Float32Array(pos), at = new Float32Array(m * 5); for (let i = 0; i < m; i++) { at.set([nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2], U[(base + i) * 2] / 65535, U[(base + i) * 2 + 1] / 65535], i * 5) }
    for (const name in g) {
      if (DROP.has(name)) continue
      const L = []; for (let i = 0; i < g[name].length; i += 2) for (let q = 0; q < g[name][i + 1]; q++) L.push(map.get(ix[g[name][i] + q]))
      const src = new Uint32Array(L)
      if (part) { (rec.cut[name === 'base' ? 'brow' : name] = [CUT.length, src.length]); for (const v of src) CUT.push(v + base); continue }
      rec.groups[name] = LODS.map((q, l) => {
        let r = src
        if (l) { const want = Math.max(l === 3 ? 12 : 36, Math.round(src.length * q / 3) * 3); r = MS.simplifyWithAttributes(src, fp, 3, at, 5, [.5, .5, .5, 1.2, 1.2], null, want, [0, .02, .06, .2][l], [])[0]; if (r.length > want * 1.5 && l > 1) r = MS.simplifySloppy(src, fp, 3, null, want, 1)[0] }
        const o = IX[l].length; for (const v of r) IX[l].push(v + base); return [o, r.length]
      })
    }
    base += m
  }
}
// One list of triangles, the finest level first.
const all = []; const start = IX.map(L => { const o = all.length; for (const v of L) all.push(v); return o }), cutAt = all.length; for (const v of CUT) all.push(v)
for (const k in out.models) { const m = out.models[k]; for (const g in m.groups) m.groups[g] = m.groups[g].map(([o, n], l) => [o + start[l], n]); for (const g in m.cut) m.cut[g][0] += cutAt }
out.n = base; out.at = { position: put(new Int16Array(P)), normal: put(new Int8Array(N)), uv: put(new Uint16Array(U)), skin: put(new Uint8Array(I4)), weight: put(new Uint8Array(W4)), curl: put(new Int8Array(C)), index: put(new Uint32Array(all)) }; out.ni = all.length
for (const k of ['walk', 'run', 'crouch', 'creep', 'ready', 'stand', 'look', 'down', 'cower']) { const [o, n, v, loop] = J.clips[k], m = KEEP.length; out.clips[k] = { n, v, loop, q: put(read(MAIN, Int16Array, o, n * m * 4)), r: put(read(MAIN, Int16Array, o + n * m * 8, n * 3)) } }
fs.mkdirSync(ROOT + '/public/data/people', { recursive: true }); fs.mkdirSync(ROOT + '/public/tex', { recursive: true })
fs.writeFileSync(ROOT + '/public/data/people/crowd.bin', Buffer.concat(chunks))
// Camouflage: one tall picture, a page of 512 points for each pattern.
const WEAR = ['woodland', 'desert', 'urban', 'tiger', 'black', 'highland', 'navy', 'arctic', 'coyote', 'splinter', 'jungle', 'citypixel', 'contour', 'autumn'], S = 512
out.camos = WEAR.map(id => { const c = CAMOS.find(q => q.id === id); if (!c) throw new Error(id); const w = typeof c.web === 'string' ? [1, 3, 5].map(i => parseInt(c.web.slice(i, i + 2), 16) / 255) : c.web; return { id, web: w.map(v => +v.toFixed(3)) } })
{
  const h = S * WEAR.length, raw = Buffer.alloc((S * 3 + 1) * h); WEAR.forEach((id, l) => { const a = weave(CAMOS.find(q => q.id === id), S); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const o = (l * S + y) * (S * 3 + 1) + 1 + x * 3, i = (y * S + x) * 4; raw[o] = a[i]; raw[o + 1] = a[i + 1]; raw[o + 2] = a[i + 2] } })
  const crc = zlib.crc32, chunk = (t, d) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length, 0); b.write(t, 4); d.copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, 8 + d.length)) >>> 0, 8 + d.length); return b }, hd = Buffer.alloc(13); hd.writeUInt32BE(S, 0); hd.writeUInt32BE(h, 4); hd[8] = 8; hd[9] = 2
  const tmp = (process.env.TMPDIR || '/tmp') + '/people-camo.png'; fs.writeFileSync(tmp, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', hd), chunk('IDAT', zlib.deflateSync(raw, { level: 6 })), chunk('IEND', Buffer.alloc(0))]))
  execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '88', tmp, '--out', ROOT + '/public/tex/people-camo.jpg'], { stdio: 'ignore' }); fs.unlinkSync(tmp)
}
fs.writeFileSync(ROOT + '/public/data/people/crowd.json', JSON.stringify(out))
for (const k in out.models) for (const e of ['col', 'nor']) fs.copyFileSync(`${FROM}/public/tex/${k}.${e}.ktx2`, `${ROOT}/public/tex/people-${k}.${e}.ktx2`)
const wear = ['base', 'high', 'carrier', 'pack', 'knee', 'cap', 'radio', 'tools'], tri = l => wear.reduce((a, g) => a + out.models.s4.groups[g][l][1] / 3, 0)
console.log('points', base, 'triangles', all.length / 3, 'MB', (size / 1e6).toFixed(1), 'a dressed man by level:', LODS.map((_, l) => Math.round(tri(l))).join(' / '), JSON.stringify(stats))
