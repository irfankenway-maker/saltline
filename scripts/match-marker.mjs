// node scripts/match-marker.mjs [landings per island] : a walker that knows nothing but the marker. It jumps somewhere, walks to where the sign stands (round walls by world.path),
// opens doors, takes what the sign shows, and tells how long it was without a gun. SRC=/other/src/ measures another copy of the game.
const R = process.env.SRC || new URL('../src/', import.meta.url).href
const { makeWorld } = await import(R + 'world/index.js'), { Match } = await import(R + 'match/index.js'), { Events } = await import(R + 'core/events.js')
const N = +(process.argv[2] || 20), DT = 1 / 60, all = [], islands = (process.env.ISLANDS || '1,2,3').split(',').map(Number)
let q = 11; const rnd = () => (q = q * 16807 % 2147483647) / 2147483647, hyp = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
for (const seed of islands) {
  const world = makeWorld({ seed, size: 640 })
  for (let k = 0; k < N; k++) {
    const m = new Match({ seed: seed * 100 + k, world, events: new Events() }), a = m.byId[1], c = a.cmd, P = m.plane, h = world.houses[Math.floor(rnd() * world.houses.length)]
    // over the point of the line nearest to a house, then towards it
    const along = Math.max(P.from + .2, Math.min(P.len - P.from - .5, ((h.x - P.ox) * P.dx + (h.z - P.oz) * P.dz) / 34 - 1)), tick = () => { a.hp = 100; m.step(DT); m.events.drain() }
    for (let i = 0; i < 9000 && a.state !== 'alive'; i++) { c.jump = a.state === 'plane' && P.t >= along; c.yaw = Math.atan2(h.x - a.x, h.z - a.z); c.pitch = a.state === 'fall' ? -.5 : -.3; c.mz = a.state !== 'plane' && hyp(a, h) > 12 ? 1 : 0; tick() }
    c.jump = false; c.pitch = 0; const t0 = m.time, first = m.advice(a), from = { x: a.x, y: a.y, z: a.z }; let last = '', turns = 0, way = null, at = 0, stuck = 0, px = a.x, pz = a.z, side = 0, len = 0, cost = 0, asks = 0, most = 0
    while (!a.guns[0] && !a.guns[1] && m.time - t0 < 240 && a.state === 'alive') {
      if (m.tick % 6 === 0) {
        const s = performance.now(), p = m.advice(a), d = performance.now() - s; cost += d; asks++; most = Math.max(most, d); if (!p) { c.mz = 0; tick(); continue }
        if (process.env.TRACE === seed + '/' + k && m.tick % 60 < 6) console.log((m.time - t0).toFixed(0) + ' s', 'at', [a.x, a.y, a.z].map(v => v.toFixed(1)).join(' '), a.act || '', '| to', [p.x, p.y, p.z].map(v => v.toFixed(1)).join(' '), p.d + ' m floor', p.floor, '| first', p.go ? [p.go.x, p.go.y, p.go.z].map(v => v.toFixed(1)).join(' ') : '-', '| way', (way || []).slice(at, at + 4).map(w => [w.x, w.y ?? 0, w.z].map(v => v.toFixed(1)).join(' ') + (w.door != null ? ' door' : '')).join(', '))
        const id = p.key + (p.key === 'gun' ? p.id ?? p.x.toFixed(1) + p.z.toFixed(1) : ''); if (last && id !== last) turns++; last = id
        const g = p.go || p; if (!way || m.time - way.t > 6 || at >= way.length - 1 && hyp(a, way[at]) < .3 || hyp(way.sign, g) > .6 || Math.abs((way.sign.y ?? 0) - (g.y ?? 0)) > 1 || stuck > 1) { way = world.path(a, g); at = 0; if (!way.length) way = [g]; way.sign = { ...g }; way.t = m.time }
      }
      while (way && at < way.length - 1 && hyp(a, way[at]) < .45) at++
      const g = way?.[at]; c.use = false; c.jump = false
      if (g) { c.yaw = a.yaw = Math.atan2(g.x - a.x, g.z - a.z); c.mz = hyp(a, g) > .25 ? 1 : 0; c.sprint = true }
      if (side > 0) { side--; c.mx = side % 120 < 60 ? 1 : -1 } else c.mx = 0
      if (!a.guns[0] && m.tick % 12 === 0) { const n = m.nearby(a); if (n && ((n.type === 'door' && !n.ref.open && way?.some((w, i) => i >= at && i < at + 3 && w.door === n.id)) || n.type === 'gun' || n.type === 'crate')) c.use = true }
      if (last.startsWith('mate') && m.nearby(a)?.type === 'revive') { c.use = true; c.mz = 0; c.sprint = false }
      if (m.tick % 60 === 0) { const d = Math.hypot(a.x - px, a.z - pz); len += d; if (d < .5 && ++stuck > 1) { side = 40; c.jump = true } else if (d >= .5) stuck = 0; px = a.x; pz = a.z }
      tick()
    }
    const t = m.time - t0, got = !!(a.guns[0] || a.guns[1]); all.push({ seed, k, t: got ? t : 999, turns, state: a.state, first, from, len, cost: cost / Math.max(1, asks), most })
    if (process.env.ALL || !got || t > 40) console.log(`island ${seed}, landing ${k}: ${got ? t.toFixed(0) + ' s' : 'no gun, ' + a.state + ' after ' + t.toFixed(0) + ' s'}, sign first at ${first ? `${first.d} m, height ${(first.y - from.y).toFixed(1)}` : '-'}, walked ${len.toFixed(0)} m, sign changed its mind ${turns} times; now at ${a.x.toFixed(1)} ${a.y.toFixed(1)} ${a.z.toFixed(1)}, started ${from.x.toFixed(1)} ${from.y.toFixed(1)} ${from.z.toFixed(1)}, sign ${way?.sign ? [way.sign.x, way.sign.y, way.sign.z].map(v => v?.toFixed(1)).join(' ') : ''}`)
  }
}
const s = all.map(o => o.t).sort((a, b) => a - b), n = s.length, up = all.filter(o => o.first && Math.abs(o.first.y - o.from.y) > 1.8).length
console.log(`${n} landings: gun within 40 s in ${s.filter(t => t <= 40).length} (${Math.round(s.filter(t => t <= 40).length / n * 100)}%), within 20 s in ${s.filter(t => t <= 20).length}, middle ${s[n >> 1].toFixed(0)} s, slowest ${s[n - 1] > 900 ? 'never' : s[n - 1].toFixed(0) + ' s'}; first sign on another height in ${up}; the sign changed its mind ${all.reduce((q, o) => q + o.turns, 0)} times in all; asking costs ${(all.reduce((q, o) => q + o.cost, 0) / n).toFixed(3)} ms, at most ${Math.max(...all.map(o => o.most)).toFixed(2)} ms`)
