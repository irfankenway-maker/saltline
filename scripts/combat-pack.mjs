// Takes the guns, the hands and the small things we use out of Cold Entry's packed meshes into public/data/guns, and copies their pictures to public/tex/gun-*.
// node scripts/combat-pack.mjs [folder of Cold Entry]      Guns made here (tools of src/gfx/gun/make) are added by scripts/combat-models.mjs.
import fs from 'node:fs'
const from = process.argv[2] || new URL('../../cold-entry-test/', import.meta.url).pathname, to = new URL('../public/', import.meta.url).pathname
const J = JSON.parse(fs.readFileSync(from + 'public/data/people.json')), B = fs.readFileSync(from + 'public/data/people.bin'), extra = {}
const GUNS = ['carbine', 'smg', 'shotgun', 'pistol', 'battle', 'varga', 'bullpup', 'auto12', 'heavy', 'wasp', 'falk5', 'falk7', 'singa', 'falk41', 'remora', 'halberd'], ONE = ['holo.body', 'bang', 'lever', 'pin', 'smokecan', 'smokelever', 'smokepin', 'armL', 'armR']
const file = f => extra[f] ||= fs.readFileSync(from + `public/data/people/${f}.bin`)
const out = [], mesh = {}; let at = 0
const put = b => { const pad = (4 - at % 4) % 4; if (pad) { out.push(Buffer.alloc(pad)); at += pad } const o = at; out.push(b); at += b.length; return o }
for (const k in J.mesh) {
  if (!GUNS.includes(k.split('.')[0]) && !ONE.includes(k)) continue
  const e = J.mesh[k], b = e.f ? file(e.f) : B, cut = (o, n) => b.subarray(o, o + n), m = { n: e.n }
  m.i = [put(cut(e.i[0], e.i[1] * 2)), e.i[1]]; m.p = [put(cut(e.p[0], e.n * 6)), e.p[1]]; m.nrm = put(cut(e.nrm, e.n * 4)); m.u = [put(cut(e.u[0], e.n * 4)), e.u[1]]; m.m = put(cut(e.m, e.n * 4))
  if (e.b !== undefined) { m.b = put(cut(e.b, e.n * 4)); m.w = put(cut(e.w, e.n * 4)); m.t = put(cut(e.t, e.n * 4)) }
  mesh[k] = m
}
fs.writeFileSync(to + 'data/guns/guns.bin', Buffer.concat(out)); fs.writeFileSync(to + 'data/guns/guns.json', JSON.stringify({ arms: J.arms, mesh }))
for (const k of [...GUNS, 'holo', 'gear', 'marks']) for (const e of ['col', 'nor']) fs.copyFileSync(from + `public/tex/${k}.${e}.ktx2`, to + `tex/gun-${k}.${e}.ktx2`)
console.log(Object.keys(mesh).length, 'meshes', (at / 1e6).toFixed(1), 'MB')
