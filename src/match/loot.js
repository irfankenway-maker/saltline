// What lies on the island. Loot sits in a grid of 8 metre squares, so "what is near me" costs next to nothing for 48 people.
import { CAP, CLASS, HEAP, ODDS } from './rules.js'
const CELL = 8, W = 1024 // squares a row; the grid is a Map, so empty land costs nothing
const key = (x, z) => (Math.floor(x / CELL) + 512) * W + Math.floor(z / CELL) + 512
export const cap = k => CAP[k] ?? 6, pile = k => HEAP[k] ?? 2

export class Grid {
  constructor() { this.m = new Map(); this.out = [] }
  add(o) { const k = key(o.x, o.z), l = this.m.get(k); if (l) l.push(o); else this.m.set(k, [o]) }
  drop(o) { const l = this.m.get(key(o.x, o.z)); if (!l) return; const i = l.indexOf(o); if (i >= 0) l.splice(i, 1) }
  // The list is used again by the next call: read it, don't keep it.
  near(x, z, r) {
    const out = this.out; out.length = 0
    const a = Math.floor((x - r) / CELL), b = Math.floor((x + r) / CELL), c = Math.floor((z - r) / CELL), d = Math.floor((z + r) / CELL)
    for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) {
      const l = this.m.get((i + 512) * W + j + 512); if (!l) continue
      for (let k = 0; k < l.length; k++) { const o = l[k], dx = o.x - x, dz = o.z - z; if (dx * dx + dz * dz <= r * r) out.push(o) }
    }
    return out
  }
}

export function rarityOf(rng, tier) {
  const odds = ODDS[tier] || ODDS[1]; let n = rng.next() * 100
  for (let i = 0; i < 5; i++) { n -= odds[i]; if (n < 0) return i }
  return 0
}
// Every place on the island likes other classes of guns, and that changes from match to match. `dealt` counts what is already out there.
export function mixOf(rng, pois, GUNS) {
  const all = [...new Set(Object.values(GUNS).map(g => g.kind))].filter(k => k !== 'launcher')
  return { dealt: {}, likes: pois.map(() => { const l = all.slice(), pull = () => l.splice(Math.floor(rng.next() * l.length), 1)[0]; return [pull(), pull(), pull()] }) } // two it has more of, one it hardly has
}
// A gun for a spot: the class by tier and place, the gun by tier, and what already lies about gets rarer. So every match has another useful mix.
export function gunOf(rng, tier, { GUNS, makeGun }, mix, place = -1) {
  const likes = place >= 0 ? mix.likes[place] : null, ids = [], w = []; let sum = 0
  for (const id in GUNS) {
    const g = GUNS[id], t = g.tier || 0; if (g.noloot || t > tier) continue
    let n = (CLASS[g.kind] || [1, 1, 1, 1])[tier - 1]; if (!n) continue
    if (tier === 4 && t < 1) n *= .15; else n *= t === tier - 1 ? 1.4 : t === tier ? .7 : 1
    if (likes) n *= g.kind === likes[0] || g.kind === likes[1] ? 2.2 : g.kind === likes[2] ? .35 : 1
    n /= 1 + (mix.dealt[id] || 0) * .3; ids.push(id); w.push(n); sum += n
  }
  let n = rng.next() * sum, i = 0; while (i < ids.length - 1 && (n -= w[i]) > 0) i++
  mix.dealt[ids[i]] = (mix.dealt[ids[i]] || 0) + 1; return makeGun(ids[i], rarityOf(rng, tier))
}
// One find on the ground: [kind, item, n] entries.
export function heap(rng, tier, parts, mix, place) {
  const n = rng.next()
  if (n < 0.46) { const g = gunOf(rng, tier, parts, mix, place), k = parts.GUNS[g.id].ammo; return [['gun', g, 1], ['ammo', k, pile(k)]] }
  if (n < 0.60) { const k = rng.pick(['rifle', 'smg', 'rifle', 'smg', 'shotgun', 'sniper', 'pistol']); return [['ammo', k, pile(k)]] }
  if (n < 0.79) return [['plate', 'plate', rng.int(1, 2)]]
  if (n < 0.93) return [['cash', 'cash', rng.int(2, 5) * 50 * tier]]
  return [['grenade', 'frag', 1]]
}
export function inCrate(rng, tier, parts, mix, place) {
  const g = gunOf(rng, tier, parts, mix, place), k = parts.GUNS[g.id].ammo, out = [['gun', g, 1], ['ammo', k, pile(k) * 2], ['plate', 'plate', tier > 2 ? 3 : 2], ['cash', 'cash', (tier > 3 ? 1000 : 250 * tier) + rng.int(0, 4) * 50]]
  if (tier > 3) { const h = gunOf(rng, tier, parts, mix, place), j = parts.GUNS[h.id].ammo; out.push(['gun', h, 1], ['ammo', j, pile(j)], ['item', rng.next() < .5 ? 'strike' : 'selfrevive', 1]) }
  else if (rng.next() < .06 * tier) out.push(['item', rng.next() < .5 ? 'strike' : 'selfrevive', 1])
  else if (rng.next() < .3) out.push(['grenade', 'frag', 1])
  return out
}
export const room = (a, kind, item) => kind === 'ammo' ? cap(item) - (a.ammo[item] || 0) : kind === 'plate' ? CAP.plates - a.plates : kind === 'grenade' ? CAP.grenades - a.grenades : kind === 'cash' ? Infinity : 0
// How good a gun is for general use, as one number: damage a second at the distance it is made for, with a little for reach, magazine and quick reloads. Only for comparing.
export function worth(gun, gunStats) {
  const s = gunStats(gun); if (!s) return 0; if (s.kind === 'launcher') return 34 + gun.rarity * 5
  const dps = s.dmg * (s.pellets || 1) * Math.min(s.rpm, 420 + s.rpm * .3) / 60, reach = s.falloff ? s.falloff[0] : 30
  return Math.round(dps * .16 + Math.min(reach, 160) * .13 + Math.min(s.mag, 60) * .16 - s.reload * 2.2 + gun.rarity * 5 - (s.kind === 'pistol' ? 22 : 0) + (s.kind === 'sniper' ? 12 : 0) + 20)
}
