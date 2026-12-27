// Who wears what: a squad shares camouflage, colours and a style, each man has his own face and kit. Always the same for the same match. No drawing.
const TINT = { black: [.19, .19, .2], green: [.31, .34, .23], tan: [.6, .5, .36], grey: [.4, .41, .42], brown: [.36, .26, .18], red: [.4, .06, .05] }
// camouflage page, webbing, helmets and hats, and the kind of gear they like
export const STYLES = [
  { camo: 0, web: 'match', cover: 'camo', kind: 'heavy' }, { camo: 1, web: 'tan', cover: 'tan', kind: 'light' }, { camo: 2, web: 'black', cover: 'black', kind: 'raid' }, { camo: 3, web: 'green', cover: 'camo', kind: 'light' },
  { camo: 4, web: 'black', cover: 'grey', kind: 'raid' }, { camo: 5, web: 'brown', cover: 'camo', kind: 'field' }, { camo: 6, web: 'black', cover: 'black', kind: 'heavy' }, { camo: 7, web: 'grey', cover: 'camo', kind: 'field' },
  { camo: 8, web: 'brown', cover: 'green', kind: 'raid' }, { camo: 9, web: 'match', cover: 'tan', kind: 'heavy' }, { camo: 10, web: 'match', cover: 'camo', kind: 'field' }, { camo: 11, web: 'grey', cover: 'black', kind: 'light' }, { camo: 13, web: 'match', cover: 'brown', kind: 'field' },
]
export const FLAG = ['#d9a441', '#c4574b', '#4f9fc9', '#6fae5c', '#b06fb8', '#d97f3c', '#5a7fd6', '#c9c9c2', '#8d6a45', '#49a99a', '#93b344', '#7f8b99', '#a3484f'] // for parachutes
export const MODELS = ['s1', 's2', 's3', 's4', 's5', 's6', 's7']
const HEADS = { heavy: ['high', 'full', 'high', 'full', 'high'], raid: ['high', 'beanie', 'high', 'peak', 'bare'], light: ['peak', 'back', 'beanie', 'high', 'boonie'], field: ['boonie', 'high', 'peak', 'boonie', 'back'] }
const VEST = { heavy: ['heavy', 'carrier'], raid: ['carrier', 'slim'], light: ['slim', 'rig'], field: ['rig', 'carrier'] }
const hash = n => { n = Math.imul(n ^ n >>> 15, 0x2c1b3c6d); n = Math.imul(n ^ n >>> 12, 0x297a2d39); return (n ^ n >>> 15) >>> 0 }
export function lookOf(squad, n, id) { // squad: its number, n: which one of the four
  const S = STYLES[squad % STYLES.length]; let h = hash(id * 7919 + squad * 131 + 17); const roll = m => { h = hash(h + 0x9e3779b9); return h % m }, one = L => L[roll(L.length)]
  // four different faces in a squad, and hardly ever the same pair twice
  const at = hash(squad * 31 + 5) % 7, k = MODELS[(at + n * (1 + squad % 3)) % 7], head = HEADS[S.kind][(n + squad) % 5], soft = !['high', 'full'].includes(head), L = ['base'], cut = ['brow']
  if (head === 'bare') cut.push('hair'); else L.push(head)
  const face = one(['bare', 'bare', 'bare', 'knit', 'camo', 'paint', S.kind === 'raid' ? 'half' : 'bare', S.kind === 'heavy' ? 'gas' : 'bare']), mask = face === 'half' || face === 'gas'; if (mask) L.push(face)
  if (head !== 'full' && roll(3) > 0 && face !== 'gas') { L.push('cups'); if (soft && head !== 'boonie') L.push('band') }
  if (!mask) { const e = one(['none', 'glasses', 'goggles', 'none', 'glasses']); if (e !== 'none' && !(e === 'goggles' && soft)) L.push(e) }
  if (!mask && roll(4) === 0) L.push('scarf')
  const vest = one(VEST[S.kind]); if (vest === 'heavy') L.push('carrier', 'heavy'); else L.push(vest)
  const back = one(['pack', 'large', 'water', 'tools', 'none', S.kind === 'field' ? 'large' : 'pack']); if (back !== 'none') L.push(back)
  if (roll(2)) L.push('radio'); if (roll(3)) L.push('knee', roll(2) ? 'cap' : 'quilt'); if (S.kind === 'heavy' && roll(2)) L.push('arms'); if (roll(2)) L.push('straps')
  return { k, L, cut, face, style: S, gloves: one(['black', 'tan', 'green', 'grey', 'brown']), boots: one(['tan', 'brown', 'black', 'tan']), tone: one([[1, 1, 1], [1.08, 1.03, .98], [.8, .74, .7], [.62, .54, .49], [.92, .87, .82], [.5, .42, .37]]), tall: .985 + roll(100) / 100 * .04 }
}
// What the shader needs, 14 numbers of four from place `o` on: see KIT in crowd.js.
export function dress(D, o, look, rec, layer, camos) {
  const S = look.style, own = camos[S.camo].web, of = k => k === 'camo' ? [...own, 1] : [...(k === 'match' ? own : TINT[k]), 0], web = of(S.web), lin = (c, f = 1) => [(c[0] * f) ** 2.2, (c[1] * f) ** 2.2, (c[2] * f) ** 2.2, c[3] || 0], put = (i, a) => { for (let e = 0; e < 4; e++) D[o + i * 4 + e] = a[e] ?? 0 }
  put(0, lin(web)); put(1, lin(web, .82)); put(2, lin(TINT[look.gloves], look.gloves === 'black' ? 1 : .76)); put(3, lin(TINT[look.boots])); put(4, lin([.22, .22, .225])); put(5, lin(of(S.cover)))
  put(6, [rec.eye[0], rec.eye[1], Math.abs(rec.J[9][0]), look.face === 'knit' || look.face === 'camo' ? 1 : look.face === 'paint' ? 2 : 0]); put(7, [rec.J[4][1] - .025, layer, S.camo, 0]); put(8, [0, 0, 0, 0]); put(9, [...look.tone, look.face === 'knit' ? 1 : 0]); for (let i = 10; i < 14; i++) put(i, [0, 0, 0, 0])
}
