// node scripts/bots-run.mjs [matches 3] [first seed 1] [level 1] [say]: whole matches on the real parts, everybody played by the computer. What they did, how well they shot, what it cost.
import { Events } from '../src/core/events.js'; import { Match } from '../src/match/index.js'; import { makeWorld } from '../src/world/index.js'; import { GUNS } from '../src/combat/index.js'
const [N = 3, S = 1, LV = 1, SAY] = process.argv.slice(2), STEP = 1 / 60, world = makeWorld({ seed: 1, size: 640 }), pct = (l, p) => l.length ? l.sort((a, b) => a - b)[Math.min(l.length - 1, Math.floor(l.length * p))] : 0
const use = {}, G = id => use[id] ??= { shots: 0, hits: 0, kills: 0, wins: 0, held: 0, taken: 0 }, bands = [10, 20, 35, 60, 100, 400].map(m => ({ m, shots: 0, hits: 0 })), all = { len: [], ms: [], when: new Array(16).fill(0), kd: [], why: {}, stuck: 0, blind: 0, fails: 0, unseen: [] }, faults = {}
for (let k = 0; k < +N; k++) {
  const events = new Events(), m = new Match({ seed: +S + k, world, events, level: +LV }), B = m.bots, A = m.actors; A[0].bot = true; const ms = [], still = {}, last = A.map(a => [a.x, a.z, 0]); let worst = 0, chat = 0; const step = B.step.bind(B); B.step = dt => { const t = performance.now(); step(dt); const q = performance.now() - t; if (m.tick > 200) ms.push(q); worst = Math.max(worst, q) }
  const by = {}; for (const a of A) by[a.id] = a; let land = 0, before = []
  while (m.state !== 'over' && m.time < 900) {
    m.step(STEP); const ev = events.drain()
    for (const e of ev) {
      if (e.type === 'shot') { const g = G(e.gun); g.shots++; const a = by[e.id], b = B.mindOf(a), t = b.mem[b.tgt]; if (t) { const d = Math.hypot(t.x - a.x, t.z - a.z), q = bands.find(o => d < o.m); if (q) { q.shots++; b.band_ = q } } let known = false; for (const i in b.mem) if (b.mem[i].s) known = true; if (!known) all.blind++ }
      if (e.type === 'hit' && e.by && by[e.by] && e.gun && GUNS[e.gun]) { G(e.gun).hits++; const b = B.mindOf(by[e.by]); if (b.band_) b.band_.hits++; if (!b.mem[e.id]?.s) all.unseen.push(b.why) }
      if (e.type === 'kill') { all.when[Math.min(15, Math.floor(m.time / 60))]++; if (e.gun) G(e.gun).kills++; else all.why[e.how || (e.by ? 'other' : 'storm/fall')] = (all.why[e.how || (e.by ? 'other' : 'storm/fall')] || 0) + 1 }
      if (e.type === 'pickup' && e.kind === 'gun') G(e.item).taken++
      if (e.type === 'chat') { chat++; if (SAY) console.log(`${(m.time / 60).toFixed(1)}  ${by[e.id].name}: ${e.text}`) }
    }
    if (m.tick % 60 === 0) for (let i = 0; i < A.length; i++) { const a = A[i], l = last[i], b = B.minds[i]; if (a.state !== 'alive' || a.vehicle !== null || !b.goal || b.at || b.still || b.use || Math.hypot(a.x - l[0], a.z - l[1]) > .5 || b.mode === 'fight' || b.mode === 'patch' || b.pauseT > m.time) { l[0] = a.x; l[1] = a.z; l[2] = 0 } else if (++l[2] === 6) { all.stuck++; const w = `${b.goal.k} ${b.why}`; faults[w] = (faults[w] || 0) + 1 } }
    if (m.tick % 300 === 0) for (const a of A) if (a.state === 'alive') { const g = a.guns[a.slot]; if (g) G(g.id).held++ }
  }
  const w = m.winner ?? -1, win = A.filter(a => a.squad === (w.id ?? w)); for (const a of win) for (const g of a.guns) if (g) G(g.id).wins++
  all.len.push(m.time / 60); all.ms.push(...ms); const kills = A.map(a => a.kills).sort((p, q) => q - p); all.fails += B.minds.reduce((n, b) => n + b.fails, 0)
  console.log(`match ${+S + k}: ${(m.time / 60).toFixed(1)} min ${m.state}, squads left ${m.squadsLeft}, best ${kills.slice(0, 5).join(' ')}, chat ${chat}, bots ms avg ${(ms.reduce((a, b) => a + b, 0) / ms.length).toFixed(3)} p99 ${pct(ms, .99).toFixed(2)} worst ${worst.toFixed(1)}, gave up walking ${B.stuckN}`)
}
const n = +N; console.log('\nkills by minute', all.when.map(v => (v / n).toFixed(1)).join(' '), ' without a gun', JSON.stringify(all.why)); console.log('hit rate by distance', bands.map(b => `<${b.m}m ${(100 * b.hits / (b.shots || 1)).toFixed(0)}% of ${b.shots}`).join(', ')); console.log('shots with nobody in mind', all.blind, ' hits on people not known', all.unseen.length, JSON.stringify(all.unseen.slice(0, 6)), ' standing still for 6 s on the way', all.stuck, JSON.stringify(faults))
console.log('\ngun        class      taken  held%  shots  hit%  kills  wins'); const held = Object.values(use).reduce((a, g) => a + g.held, 0), rows = Object.entries(use).filter(([id]) => GUNS[id]).sort((a, b) => b[1].kills - a[1].kills); for (const [id, g] of rows) console.log(id.padEnd(10), GUNS[id].kind.padEnd(10), String(g.taken).padStart(5), (100 * g.held / held).toFixed(1).padStart(6), String(g.shots).padStart(6), (100 * g.hits / (g.shots || 1)).toFixed(0).padStart(5), String(g.kills).padStart(6), String(g.wins).padStart(5))
console.log(`\nlength ${all.len.map(v => v.toFixed(1)).join(' ')} min; bots.step avg ${(all.ms.reduce((a, b) => a + b, 0) / all.ms.length).toFixed(3)} ms, 99th ${pct(all.ms, .99).toFixed(3)} ms`)
