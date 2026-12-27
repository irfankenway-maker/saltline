import test from 'node:test'
import assert from 'node:assert/strict'
import { Nav, Steer, BACK, WAIT, STEP } from '../src/ui/nav.js'
import { settings, set, reset, rebind, keyOf, padOf, ACTIONS } from '../src/ui/settings.js'
import { profile, finish, points, nextUnlock, need, UNLOCKS } from '../src/ui/profile.js'
import { story, verdict, clock, th, money, gotYou } from '../src/ui/words.js'
import { tapOf, KINDS } from '../src/ui/taps.js'

const grid = () => { const n = new Nav(k => ({ x: +k.slice(1) % 3 * 100, y: Math.floor(+k.slice(1) / 3) * 50 })); n.set([{ id: 'a', cols: 3, items: [...Array(8)].map((_, i) => 'a' + i), down: 'b' }, { id: 'b', cols: 1, items: ['b0', 'b3', 'b6'], up: 'a' }]); return n }
test('one press goes to the very next item, never past one', () => {
  const n = grid(); assert.equal(n.go('a0', 'right'), 'a1'); assert.equal(n.go('a1', 'right'), 'a2'); assert.equal(n.go('a2', 'right'), null); assert.equal(n.go('a1', 'down'), 'a4'); n.forget(); assert.equal(n.go('a5', 'down'), 'a7', 'a short last row: the nearest one, not nothing'); n.forget(); assert.equal(n.go('a7', 'down'), 'b0')
})
test('turning round always leads back to where you came from', () => {
  const n = grid(); for (const d of ['up', 'down', 'left', 'right']) for (let i = 0; i < 8; i++) { n.forget(); const to = n.go('a' + i, d); if (to) assert.equal(n.go(to, BACK[d]), 'a' + i, `a${i} ${d}`) }
})
test('everything can be reached from everywhere', () => {
  const n = grid(), all = n.zones.flatMap(z => z.items); for (const s of all) { const seen = new Set([s]), q = [s]; while (q.length) { const k = q.pop(); for (const d in BACK) { n.forget(); const t = n.go(k, d); if (t && !seen.has(t)) { seen.add(t); q.push(t) } } } assert.equal(seen.size, all.length, 'from ' + s) }
})
test('a held direction waits, then repeats evenly; a trembling stick changes nothing', () => {
  const s = new Steer(), hits = []; for (let t = 0; t < 1200; t += 1000 / 60) { const p = s.read(0, 1 + Math.sin(t) * .04, t); if (p) hits.push(t) }
  assert.ok(hits[0] === 0); assert.ok(Math.abs(hits[1] - WAIT) < 20); for (let i = 2; i < hits.length; i++) assert.ok(Math.abs(hits[i] - hits[i - 1] - STEP) < 18, String(hits[i] - hits[i - 1]))
  const q = new Steer(); assert.ok(q.read(0, 1, 1000)); assert.equal(q.read(0, 1, 1016), null); assert.equal(q.read(0, 1, 1700), null, 'a stall of the machine is no holding')
  const w = new Steer(); let n = 0; for (let t = 0; t < 300; t += 16) if (w.read(.7 + Math.sin(t) * .05, .7 + Math.cos(t * 1.3) * .05, t)) n++; assert.equal(n, 1, 'on the diagonal it keeps one way')
})
test('a new key never leaves anything without one', () => {
  reset(); const acts = Object.keys(ACTIONS), used = () => acts.map(keyOf); assert.equal(new Set(used()).size, acts.filter(a => keyOf(a)).length || new Set(used()).size)
  const old = keyOf('jump'), other = keyOf('reload'); rebind('keys', 'jump', other); assert.equal(keyOf('jump'), other); assert.equal(keyOf('reload'), old); assert.ok(acts.every(a => ACTIONS[a][1] === null || keyOf(a))); rebind('pads', 'jump', padOf('melee')); assert.ok(acts.every(a => ACTIONS[a][2] === null || Number.isInteger(padOf(a)))); reset(); assert.equal(keyOf('jump'), ACTIONS.jump[1])
})
test('a match brings you nearer to the next thing, a better one more so', () => {
  const sum = r => points(r).reduce((n, l) => n + l[1], 0), r = { squads: 12, place: 12, won: false, kills: 0, damage: 0, contracts: 0, revives: 0, crates: 0, lived: 60 }, g = { ...r, place: 1, won: true, kills: 6, damage: 1400, contracts: 2 }; assert.ok(sum(g) > sum(r) + 1000); const p = structuredClone(profile), before = p.level; const o = finish(p, g); assert.ok(o.gain === sum(g)); assert.ok(p.level >= before); assert.ok(!nextUnlock(p) || nextUnlock(p).at <= nextUnlock(p).of); for (let i = 0; i < 200; i++) finish(p, g); assert.equal(nextUnlock(p), null, 'some day everything is open'); assert.ok(need(3) > need(2)); assert.ok(UNLOCKS.length > 8)
})
test('numbers are said as people say them', () => { assert.equal(clock(61), '1:01'); assert.equal(clock(-3), '0:00'); assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22].map(th), ['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd']); assert.equal(money(1250), '$1,250') })
test('taps: short, never loud, nothing that rings high', () => {
  const rate = 48000; for (const k of KINDS) for (const seed of [1, 2, 3]) {
    const x = tapOf(k, rate, seed); let top = 0; for (const v of x) { assert.ok(Number.isFinite(v)); top = Math.max(top, Math.abs(v)) } assert.ok(top <= 1 && top > .02, `${k} ${top}`); assert.ok(x.length < rate * 1.2, k)
    // loudest narrow tone above 3 kHz against everything: a ring would stand out
    const n = Math.min(4096, x.length); let all = 0; for (let i = 0; i < n; i++) all += x[i] * x[i]; for (let f = 3000; f < 12000; f += 250) { let c = 0, s = 0; for (let i = 0; i < n; i++) { c += x[i] * Math.cos(6.28319 * f * i / rate); s += x[i] * Math.sin(6.28319 * f * i / rate) } assert.ok((c * c + s * s) * 2 / n / all < .08, `${k} rings at ${f}`) }
  }
})
test('every match gets a story one can read at a glance and exactly one thing to try', async () => {
  const { MatchCore } = await import('../src/match/match.js'), { Events } = await import('../src/core/events.js'), { fakeWorld, parts } = await import('./match-fakes.js')
  for (let seed = 1; seed <= 6; seed++) { const events = new Events(), m = new MatchCore({ seed, world: fakeWorld(seed), events, parts }); m.actors[0].bot = true; while (m.state !== 'over' && m.time < 1000) { m.step(1 / 60); events.drain() }
    const r = m.result(1), L = story(r.log, id => m.byId[id].name, id => id), v = verdict(r); assert.ok(L.length >= 1 && L.length <= 9); for (const e of L) assert.ok(e.text && !/undefined|NaN|null/.test(e.text), e.text); assert.ok(v.good.length <= 2 && v.good.every(t => typeof t === 'string')); assert.ok(typeof v.next === 'string' && v.next.length > 10 && !/undefined|NaN/.test(v.next)); assert.ok(r.place >= 1 && r.place <= 12) }
})
test('pictures come evenly at every limit on screens of 60, 90 and 120', async () => {
  const { Pace, evenly } = await import('../src/ui/pace.js'); for (const hz of [60, 90, 120]) for (const limit of [30, 45, 60, 90, 120]) {
    const p = new Pace({ out: true }), at = []; let k = 0; for (let t = 0; t < 30000; t = ++k * 1000 / hz) if (p.wants(t, limit, { draws: true, busy: 4, sure: false, late: .3, work: 3 })) at.push(t)
    const rate = hz / evenly(hz, limit), late = at.filter(t => t > 22000), n = late.length / 8, odd = late.slice(1).filter((t, i) => Math.abs(t - late[i] - 1000 / rate) > 1.5).length; assert.ok(Math.abs(n - rate) < 1.5, `${hz} Hz, limit ${limit}: ${n}, wanted ${rate}`); assert.ok(odd <= 2, `${hz} Hz, limit ${limit}: ${odd} uneven`); assert.ok(rate <= limit + .1 || rate === hz) }
})
test('leaving while the squad fights on pays at once, and later only what came on top', () => {
  const a = { ...profile, xp: 0, level: 0, games: 0, wins: 0, kills: 0, best: 0, bestKills: 0 }, b = { ...a }, r = (place, kills, won) => ({ place, kills, won, damage: 300, alive: 400, revives: 1, contracts: 1, dealt: 300, time: 500, storm: 0 })
  const one = finish(a, r(6, 2, false)), two = finish(a, r(1, 3, true), one.paid), all = finish(b, r(1, 3, true)); assert.ok(one.gain > 0 && two.gain > one.gain); assert.deepEqual([a.xp, a.level, a.games, a.wins, a.kills, a.best], [b.xp, b.level, b.games, b.wins, b.kills, b.best]); assert.equal(two.gain, all.gain)
  const again = finish(a, r(1, 3, true), two.paid); assert.deepEqual([a.xp, a.level, a.games, a.wins, a.kills], [b.xp, b.level, b.games, b.wins, b.kills]); assert.equal(again.got.length, 0)
})
test('the words for who got you: name, gun, distance, side', () => {
  const who = () => 'Alder', gun = () => 'Drovna 62'; let g = gotYou({ by: 9, gun: 'drovna', d: 38, side: 'behind' }, who, gun, true); assert.match(g.title, /Knocked down by Alder/); assert.match(g.how, /Drovna 62/); assert.match(g.how, /38 m/); assert.match(g.how, /behind/)
  g = gotYou({ by: 0, gun: '', d: 0, side: '' }, who, gun, true); assert.doesNotMatch(g.title + g.how, /undefined|Alder|0 m/)
})
