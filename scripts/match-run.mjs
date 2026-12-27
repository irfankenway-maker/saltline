// Whole matches in node: how long, how fast something happens for you, what the rules and a save cost. node scripts/match-run.mjs [matches] [fake|half|real] [first seed]
import { Events } from '../src/core/events.js'
import { STORM } from '../src/match/rules.js'
// WAITS=95,105,... and RADII=.355,.25,... try another storm without changing the table
if (process.env.WAITS) process.env.WAITS.split(',').forEach((w, i) => { STORM[i].wait = +w }); if (process.env.RADII) process.env.RADII.split(',').forEach((r, i) => { STORM[i].r = +r })
const [n = 10, kind = 'fake', first = 1] = process.argv.slice(2), STEP = 1 / 60, real = kind === 'real'
const { MatchCore } = await import('../src/match/match.js'), F = await import('../tests/match-fakes.js')
let make = s => new MatchCore({ seed: s, world: F.fakeWorld(s), events: new Events(), parts: F.parts })
if (kind === 'half') { const { Combat } = await import('../src/combat/index.js'), { makeWorld } = await import('../src/world/index.js'), w = makeWorld({ seed: 1, size: 640 }); make = s => new MatchCore({ seed: s, world: w, events: new Events(), parts: { ...F.parts, Combat } }) }
if (real) { const { Match } = await import('../src/match/index.js'), { makeWorld } = await import('../src/world/index.js'), w = makeWorld({ seed: 1, size: 640 }); make = s => new Match({ seed: s, world: w, events: new Events() }) }
const pct = (l, p) => l.length ? l.sort((a, b) => a - b)[Math.min(l.length - 1, Math.floor(l.length * p))] : 0, all = { gap: [], len: [], rules: [], step: [], save: [], bytes: [], out: {}, duels: 0, wait: [] }
for (let i = 0; i < +n; i++) {
  const s = +first + i, m = make(s); m.actors[0].bot = true; let away = 0; const wrap = o => { const f = o.step.bind(o); o.step = d => { const a = performance.now(); f(d); away += performance.now() - a } }; wrap(m.combat); wrap(m.bots)
  const alive = {}, seen = {}
  while (m.state !== 'over' && m.time < 900) {
    away = 0; const a = performance.now(); m.step(STEP); const b = performance.now() - a; if (m.tick > 300) { all.rules.push(b - away); all.step.push(b) }
    for (const e of m.events.drain()) { seen[e.type] = (seen[e.type] || 0) + 1; if (e.type === 'duel') all.duels++ }
    if (m.tick % 3600 === 0) alive[m.tick / 3600] = m.alive; if (m.tick % 600 === 0) { const a = performance.now(), t = JSON.stringify(m.save()); all.save.push(performance.now() - a); all.bytes.push(t.length) }
  }
  const end = m.story ? m.story.t : m.time, B = m.beats.filter(b => b[0] <= end); for (let k = 1; k < B.length; k++) all.gap.push(B[k][0] - B[k - 1][0]); all.len.push(m.time); const r = m.result(1)
  console.log(`match ${s}: ${(m.time / 60).toFixed(1)} min, alive by minute ${Object.values(alive).join(' ')}, you: place ${r.place}, ${r.kills} kills, played ${(end / 60).toFixed(1)} min, ${B.length} moments, crates ${r.crates}, contracts ${r.contracts}${m.time >= 900 ? '  NOT ENDED' : ''}`)
}
const f = (l, d = 1) => `average ${(l.reduce((a, b) => a + b, 0) / l.length).toFixed(d)}, half under ${pct(l, .5).toFixed(d)}, 90% under ${pct(l, .9).toFixed(d)}, 99% under ${pct(l, .99).toFixed(d)}, longest ${pct(l, 1).toFixed(d)}`
console.log('length s    ', f(all.len, 0)); console.log('gaps s      ', f(all.gap)); console.log('gaps over 30 s:', (all.gap.filter(g => g > 30).length / all.gap.length * 100).toFixed(1) + '%'); console.log('duels       ', (all.duels / n).toFixed(1), 'a match'); console.log('rules ms    ', f(all.rules, 4)); console.log('whole step  ', f(all.step, 3)); console.log('save text ms', f(all.save, 2), '-', Math.round(pct(all.bytes, 1) / 1024), 'KB at most')
