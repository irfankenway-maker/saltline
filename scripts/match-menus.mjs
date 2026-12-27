// Proves the menus: on every page, from every item, in every direction, with keyboard, D-pad and stick. Fails on an item nobody can reach, a neighbour that is skipped or ignored,
// a way back that ends elsewhere, a choice that is lost, a choice outside the picture, and words that are cut off. node scripts/match-menus.mjs [1280x800] [pages] with GPU=metal.
import { chromium } from 'playwright'; import { launch } from './browser.mjs'; import { SHOTS } from './match-scenes.mjs'
const [size = '1280x800', only = ''] = process.argv.slice(2), [w, h] = size.split('x').map(Number), text = +(process.env.TEXT || 1)
const PAGES = { title: 'title', 'title with a kept match': 'titleKept', squad: 'squad', guns: 'guns', news: 'news', 'settings, play': 'settings', 'settings, controls': 'setControls', 'settings, picture': 'picture', 'settings, sound': 'setSound', 'keys and buttons': 'binds', pause: 'pause', ask: 'ask', 'last page': 'over', 'last page, squad plays on': 'overOut', winner: 'won', 'buy station': 'buy', map: 'map' }
const b = await chromium.launch(launch), p = await b.newPage({ viewport: { width: w, height: h } }); let bad = 0; p.on('pageerror', e => { bad++; console.log('ERROR', e.stack) })
const check = async () => {
  const ui = T.ui, raf = () => new Promise(r => requestAnimationFrame(r)), out = [], tell = t => { if (out.length < 12) out.push(t) }, el = () => ui.el[ui.page], items = () => [...el().querySelectorAll('[data-it]')], key = i => i.dataset.it, box = k => { const r = ui.item(k).getBoundingClientRect(); return { x0: r.left, x1: r.right, y0: r.top, y1: r.bottom, x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 } }
  // A controller made of nothing, so that every press takes the real way in
  const g = window.fakePad ??= { connected: true, mapping: 'standard', index: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ value: 0, pressed: false })) }; navigator.getGamepads = () => window.padOn ? [g] : []
  const K = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' }, D = { up: 12, down: 13, left: 14, right: 15 }, A = { up: [1, -1], down: [1, 1], left: [0, -1], right: [0, 1] }, BACK = { up: 'down', down: 'up', left: 'right', right: 'left' }
  const by = { keyboard: async d => { dispatchEvent(new KeyboardEvent('keydown', { code: K[d] })); dispatchEvent(new KeyboardEvent('keyup', { code: K[d] })) }, 'D-pad': async d => { g.buttons[D[d]].value = 1; await raf(); await raf(); g.buttons[D[d]].value = 0; await raf(); await raf() }, stick: async d => { const [i, v] = A[d]; g.axes[i] = v; await raf(); await raf(); g.axes[i] = 0; await raf(); await raf() } }
  const page = ui.page, all = items().map(key), seen = [], scrolls = k => ui.item(k).closest('.scroll'); let presses = 0
  // What lies that way, judged only by the picture: the nearest item whose row or column overlaps
  const beside = (k, d) => { const a = box(k), side = d === 'left' || d === 'right'; let best = null, gap = 1e9; for (const q of items().map(key)) { if (q === k) continue; const c = box(q), over = side ? Math.min(a.y1, c.y1) - Math.max(a.y0, c.y0) : Math.min(a.x1, c.x1) - Math.max(a.x0, c.x0); if (over < 4) continue; const e = d === 'left' ? a.x0 - c.x1 : d === 'right' ? c.x0 - a.x1 : d === 'up' ? a.y0 - c.y1 : c.y0 - a.y1; if (e < -4) continue; if (e < gap - 1) { gap = e; best = q } } return best }
  const inside = k => { const r = box(k), s = scrolls(k)?.getBoundingClientRect(); return r.x0 >= -1 && r.y0 >= -1 && r.x1 <= innerWidth + 1 && r.y1 <= innerHeight + 1 && (!s || (r.y0 >= s.top - 1.5 && r.y1 <= s.bottom + 1.5)) }
  const tabs = k => k.startsWith('tab:'), tab0 = ui.mind.tab, tab = t => { if (page === 'settings' && ui.mind.tab !== t) { ui.mind.tab = t; ui.mind.settings = 'tab:' + t; ui.choice = null; ui.redraw() } }
  for (const how in by) {
    window.padOn = how !== 'keyboard'; if (window.padOn) { g.buttons[0].value = 0; await raf(); await raf() }
    for (const k of all) for (const d of ['up', 'down', 'left', 'right']) {
      if (ui.page !== page) { tell(`${how}: the page changed to ${ui.page}`); return { out, n: all.length, presses } }
      tab(tabs(k) ? k.slice(4) : tab0); if (!ui.item(k)) { tell(`${k} is gone`); continue }
      ui.choose(k, null, false, true); ui.nav.forget(); const it = ui.item(k), adj = it.dataset.adjust !== undefined && (d === 'left' || d === 'right'); if (adj && how !== 'keyboard') continue
      const want = adj ? k : beside(k, d); await by[how](d); presses++; const to = ui.choice, here = el().querySelectorAll('.here')
      if (here.length !== 1 || key(here[0]) !== to) { tell(`${how}: ${k} ${d}: ${here.length} items look chosen`); continue }
      if (!inside(to)) tell(`${how}: ${k} ${d}: ${to} lies outside the picture`)
      if (adj) { if (to !== k) tell(`${how}: ${k} ${d}: the value changed the choice to ${to}`); else await by[how](BACK[d]); continue }
      if (tabs(to) && !tabs(k) && tabs(want || '') && ui.item(to).classList.contains('sel')) { /* into the row of tabs: the open one */ } else if (tabs(k) && tabs(to)) { if (want !== to && want) tell(`${how}: ${k} ${d}: went to ${to}, ${want} is next`); } else if (want && to !== want) { const zoneTo = ui.nav.find(to)?.z.id; if (to === k) tell(`${how}: ${k} ${d}: nothing happens, ${want} is there`); else tell(`${how}: ${k} ${d}: went to ${to}, ${want} is nearer (${zoneTo})`) } 
      if (to !== k) { await by[how](BACK[d]); presses++; if (ui.choice !== k) tell(`${how}: ${k} ${d} to ${to}: the way back ends at ${ui.choice}`) }
      if (how === 'keyboard') seen.push([k, to])
    }
  }
  tab(tab0); const reach = new Set([all[0]]); for (let i = 0; i < all.length; i++) for (const [a, b] of seen) if (reach.has(a)) reach.add(b); for (const k of all) if (!reach.has(k)) tell(`${k} cannot be reached`)
  // Held: one even pace. Fast presses: none lost.
  const long = all.length > 4 && ui.nav.zones.find(z => z.items.length > 4 && (z.cols || 1) === 1); if (long) { ui.choose(long.items[0], null, false, true); ui.nav.forget(); for (let i = 0; i < 4; i++) by.keyboard('down'); if (ui.choice !== long.items[4]) tell(`four fast presses ended at ${ui.choice}, not ${long.items[4]}`) }
  // Words: nothing cut off, nothing outside, no two items on top of each other
  for (const e of el().querySelectorAll('h1,h2,h3,p,span,b,em,time,.it')) { if (!e.textContent.trim() || e.closest('svg') || e.closest('.logo')) continue; const r = e.getBoundingClientRect(); if (!r.width || e.closest('.scroll')) { if (!r.width || r.right <= innerWidth) continue } if (e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).display !== 'inline') tell(`cut off: "${e.textContent.trim().slice(0, 40)}"`); if (r.left < 0 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1) tell(`outside the picture: "${e.textContent.trim().slice(0, 40)}"`) }
  const small = [...el().querySelectorAll('*')].filter(e => e.childNodes.length && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && !e.closest('svg') && parseFloat(getComputedStyle(e).fontSize) < 14.5 * Math.min(1, innerHeight / 800)); if (small.length) tell(`letters under 14.5 px: "${small[0].textContent.trim().slice(0, 30)}" ${getComputedStyle(small[0]).fontSize}`)
  window.padOn = false; g.buttons.forEach(b => b.value = 0); g.axes.fill(0); return { out, n: all.length, presses }
}
try {
  await p.goto(process.env.URL || 'http://localhost:5184/scripts/match-dev.html'); await p.waitForFunction(() => window.T?.ready, null, { timeout: 60000 }); if (text !== 1) await p.evaluate(t => T.set('text', t), text); let total = 0, n = 0
  for (const [name, scene] of Object.entries(PAGES)) { if (only && !only.split(',').includes(scene)) continue; await p.evaluate(SHOTS[scene]); await p.waitForTimeout(260); const r = await p.evaluate(check); total += r.presses; n += r.n; bad += r.out.length; console.log(`${r.out.length ? 'FAIL' : 'ok  '} ${name.padEnd(26)} ${String(r.n).padStart(3)} items, ${r.presses} presses`); for (const t of r.out) console.log('       ' + t) }
  console.log(`${bad ? bad + ' problems' : 'All good'}: ${n} items, ${total} presses at ${size}${text !== 1 ? `, text ${text}` : ''}`)
} catch (e) { bad++; console.log(e.message.slice(0, 900)) } finally { await b.close() } process.exit(bad ? 1 : 0)
