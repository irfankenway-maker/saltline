// You over many matches: experience, what you have unlocked, records and what you have been taught. Looks only, never power. No page needed: tests/match-ui.test.js.
const KEY = 'saltline.profile', store = globalThis.localStorage
// Signal flags, crosshairs and colours, in the order they open. [kind, id, name]
export const UNLOCKS = [
  ['flag', 'gull', 'Gull flag'], ['cross', 'dot', 'Dot crosshair'], ['flag', 'anchor', 'Anchor flag'], ['tone', 'tide', 'Tide colour'], ['flag', 'lamp', 'Lighthouse flag'], ['cross', 'open', 'Open crosshair'],
  ['flag', 'wave', 'Breaker flag'], ['tone', 'ember', 'Ember colour'], ['flag', 'rope', 'Knot flag'], ['cross', 'ring', 'Ring crosshair'], ['flag', 'storm', 'Storm flag'], ['tone', 'moss', 'Moss colour'], ['flag', 'crown', 'Last squad flag'],
]
export const START = { flag: ['salt', 'cross'], cross: ['lines'], tone: ['brass'] }
export const NAMES = { salt: 'Salt flag', cross: 'Cross flag', lines: 'Line crosshair', brass: 'Brass colour', ...Object.fromEntries(UNLOCKS.map(([, id, n]) => [id, n])) }
// Points a level costs: the first ones come after one or two matches.
export const need = l => 900 + l * 350
const NEW = () => ({ xp: 0, level: 0, flag: 'salt', cross: 'lines', tone: 'brass', games: 0, wins: 0, kills: 0, best: 0, bestKills: 0, taught: {}, guns: {}, seen: '' })
const read = () => { try { return JSON.parse(store?.getItem(KEY) || '{}') } catch { return {} } }
export const profile = { ...NEW(), ...read() }
export const keep = () => { try { store?.setItem(KEY, JSON.stringify(profile)) } catch { /* nothing to keep it in */ } }
export const wipe = () => { Object.assign(profile, NEW()); keep() }
export const has = (p, kind, id) => START[kind].includes(id) || UNLOCKS.slice(0, p.level).some(u => u[0] === kind && u[1] === id)
export const nextUnlock = p => p.level < UNLOCKS.length ? { name: UNLOCKS[p.level][2], kind: UNLOCKS[p.level][0], id: UNLOCKS[p.level][1], at: p.xp, of: need(p.level) } : null
// Points of one match, each line with its reason, so the last page can show where they come from.
export function points(r) {
  const l = [[`Place ${r.place} of ${r.squads}`, Math.round((r.squads - r.place) * 55 + (r.won ? 500 : 0))]], n = (k, one, many, each) => { if (k) l.push([k === 1 ? one : `${k} ${many}`, k * each]) }
  n(r.kills, '1 opponent out', 'opponents out', 90); if (r.damage) l.push(['Damage', Math.round(r.damage / 5)]); n(r.contracts, '1 contract', 'contracts', 120); n(r.revives, '1 revive', 'revives', 100); n(r.crates, '1 crate', 'crates', 20)
  return l.filter(e => e[1] > 0)
}
// was: what this same match has paid already, when you looked at the last page before your squad was through
export function finish(p, r, was = null) {
  const all = points(r).reduce((n, l) => n + l[1], 0), gain = Math.max(0, all - (was?.gain || 0)), from = { level: p.level, xp: p.xp, of: need(p.level), next: nextUnlock(p) }, got = []
  p.xp += gain; while (p.level < UNLOCKS.length && p.xp >= need(p.level)) { p.xp -= need(p.level); got.push(UNLOCKS[p.level]); p.level++ }
  const record = []; if (p.games && r.kills > p.bestKills) record.push('Most opponents out in one match'); if (p.games && (!p.best || r.place < p.best)) record.push('Best place so far')
  p.games += was ? 0 : 1; p.wins += (r.won ? 1 : 0) - (was?.won || 0); p.kills += r.kills - (was?.kills || 0); p.best = p.best ? Math.min(p.best, r.place) : r.place; p.bestKills = Math.max(p.bestKills, r.kills); return { gain: all, from, got, record, paid: { gain: Math.max(all, was?.gain || 0), won: r.won ? 1 : 0, kills: r.kills } }
}
