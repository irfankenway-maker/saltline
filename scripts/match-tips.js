// Tips only at the right moment, in the real game: GPU=metal node scripts/match-game.mjs "const { tips } = await import('/scripts/match-tips.js'); return await tips(G, wait, pic)"
export async function tips(G, wait, pic) {
  G.start(); await wait(300); const m = G.match, p = m.byId[1], box = document.getElementById('teach'), out = []; let last = ''
  const now = () => box.checkVisibility({ checkVisibilityCSS: true, checkOpacity: true }) ? box.textContent.trim().slice(0, 34) : '', say = (t, ok) => out.push((ok ? 'ok    ' : 'WRONG ') + t + ' [' + now() + ']')
  p.bot = true; G.paused = true; while (m.time < 70) m.step(1 / 60); G.events.drain(); G.paused = false; m.step = () => { m.time += 1 / 60 }; const put = async s => { p.state = s; await wait(700) }
  await put('alive'); await wait(9000); last = now(); say('nothing left over', last === '')
  await put('duel'); G.events.emit('teach', { key: 'buy', id: 1 }); await wait(900); say('in a duel: nothing about shops', now() === ''); G.events.emit('teach', { key: 'chance', id: 1 }); await wait(900); say('in a duel: the tip about the duel', now() !== ''); const c = now(); await pic('tip-duel')
  await put('alive'); await wait(900); say('back on your feet: the shop comes now', now() !== '' && now() !== c); await pic('tip-shop')
  await put('down'); say('knocked down: it goes at once', now() === ''); G.events.emit('teach', { key: 'down', id: 1 }); await wait(900); say('on the ground: the tip for that', now() !== '')
  await put('alive'); await wait(600); say('up again: it goes', now() === ''); return out
}
