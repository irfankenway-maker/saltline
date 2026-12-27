// What my things cost the graphics chip: the same picture with and without them, many times, middle value. Run through match-game.mjs.
export async function gpu(G, wait, when = [100, 240, 420]) {
  const { set } = await import('/src/ui/settings.js'); set('preset', 'deck'); const R = G.renderer, out = [], T = G.things, all = () => [...T.sets, T.prop, T.ring, T.fire, ...[...T.real.values()].map(r => r.mesh)].filter(Boolean); let calls = 0, count = false; const o = R.renderBufferDirect.bind(R); R.renderBufferDirect = (c, s, g, m, b, gr) => { if (count && all().includes(b)) calls++; o(c, s, g, m, b, gr) }
  const m = G.match; m.byId[1].bot = true
  for (const t of when) { G.paused = true; while (m.time < t && m.state !== 'over') { m.step(1 / 60); if (m.tick % 240 === 0) { G.events.drain(); await wait(0) } } G.events.drain(); G.paused = false; const real = m.step; m.step = () => { m.time += 1 / 60 }; await wait(1500); const V = { on: [], off: [] }, upd = T.update.bind(T)
    for (let r = 0; r < 14; r++) for (const k of ['on', 'off']) { T.update = k === 'on' ? upd : (...a) => { upd(...a); for (const x of all()) x.visible = false }; if (k === 'on') for (const B of T.sets) B.visible = true; await wait(260); V[k].push(G.env.stats.gpu) }
    T.update = upd; for (const B of T.sets) B.visible = true; await wait(200); count = true; calls = 0; let f = 0; const e = G.env.render.bind(G.env); G.env.render = () => { f++; e() }; await wait(1000); G.env.render = e; count = false; const mid = a => a.sort((x, y) => x - y)[a.length >> 1]; out.push({ at: t, with: +mid(V.on).toFixed(2), without: +mid(V.off).toFixed(2), 'draw calls a picture': +(calls / f).toFixed(1), 'pictures a second': f, seen: T.stats.shown, tris: T.stats.tris }); delete m.step }
  return out
}
