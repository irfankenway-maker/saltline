// Every page as markup, with its neighbours written down. A page: { cls, html(ui, ctx), press(ui, key), adjust(ui, key, way, pressed), tab, key, back, chosen, tick, close, over: lies on top of the running match }
import { live } from './live.js'
import { settings, set, reset, ACTIONS, LIMITS, PRESETS, LEVELS, keyOf, padOf, DECK } from './settings.js'
import { profile, keep as keepProfile, has, nextUnlock, need, UNLOCKS, START, NAMES, finish, points } from './profile.js'
import { keep } from './keep.js'
import { pic, glyph } from './glyphs.js'
import { flag, cross, swatch, keyPic, say, btn } from './look.js'
import { B } from './pad.js'
import { SHOP, WHY, KIND, JOB, BARS, AMMO, LEVEL, NEWS, clock, th, money, story, verdict, gotYou } from './words.js'
import { chart, MapPage } from './map.js'
const it = (key, body, o = {}) => `<button class="it ${o.cls || ''} ${o.off ? 'off' : ''} ${o.sel ? 'sel' : ''}" data-it="${key}"${o.off ? ` data-off="${o.off}"` : ''}${o.adjust ? ' data-adjust' : ''}${o.first ? ' data-first' : ''}>${body}</button>`
const two = (t, sub) => `<span>${t}${sub ? `<span class="sub">${sub}</span>` : ''}</span>`
const zone = (id, body, o = {}) => `<div class="${o.cls || 'rows'}" data-zone="${id}"${['cols', 'left', 'right', 'up', 'down'].map(k => o[k] ? ` data-${k}="${o[k]}"` : '').join('')}${o.style ? ` style="${o.style}"` : ''}>${body}</div>`
const head = (t, p = '', more = '') => `<header class="head"><h1>${t}</h1>${p ? `<p>${p}</p>` : ''}${more}</header>`
const pk = (b, k) => live.device === 'pad' ? glyph(b) : keyPic(k)
const foot = (o = {}) => `<footer class="foot"><span>${pk(B.A, 'Enter')}${o.a || 'Choose'}</span>${o.b === false ? '' : `<span>${pk(B.B, 'Escape')}${o.b || 'Back'}</span>`}${o.more || ''}${o.right ? `<span class="right">${o.right}</span>` : ''}</footer>`
const arrow = d => `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${d < 0 ? 'M11 2L4 8l7 6z' : 'M5 2l7 6-7 6z'}"/></svg>`
const step = v => `<span class="to step">${arrow(-1)}<em>${v}</em>${arrow(1)}</span>`
const bar = v => `<span class="bar"><i style="transform:scaleX(${Math.max(0, Math.min(1, v)).toFixed(3)})"></i></span>`
const start = ui => { profile.level0 = 0; profile.begun = true; ui.fire('play') }

// ---- Settings: [key, name, what it does, values or [from, to, step], how to write it] ----
const pct = v => Math.round(v * 100) + '%', yes = v => v ? 'On' : 'Off', YN = [false, true]
const SET = {
  play: ['Play', [
    ['level', 'Opponents', () => LEVEL[settings.level], [0, 1, 2, 3], v => LEVELS[v]], ['fov', 'Field of view', () => 'How much you see to the left and right. Wider shows more, but makes everything smaller.', [70, 120, 5], v => v + '°'],
    ['hints', 'Short explanations', () => 'One sentence the first time something matters.', YN, yes], ['chat', 'Squad talk', () => 'What your mates call out, written at the left.', YN, yes], ['holdAim', 'Aiming', () => 'Hold the button, or press once to aim and once more to stop.', [true, false], v => v ? 'Hold' : 'Press']]],
  controls: ['Controls', [
    ['padSens', 'Stick speed', () => 'How fast you turn with the right stick.', [.4, 2, .1], pct], ['sens', 'Mouse speed', () => 'How far you turn with the mouse.', [.2, 3, .1], pct], ['aimSens', 'Speed while aiming', () => 'Slower is steadier when you look down the sight.', [.3, 1.5, .1], pct],
    ['assist', 'Aim help', () => 'Only with a controller: your aim slows down a little on an opponent. It never aims or fires for you.', YN, yes], ['invert', 'Up and down swapped', () => 'Pushing up looks down.', YN, yes], ['rumble', 'Vibration', () => 'The controller answers to shots and hits.', YN, yes]]],
  picture: ['Picture', [
    ['preset', 'Quality', () => ({ deck: 'Made for a steady 60 on the Steam Deck.', high: 'Sharper shadows, more plants, longer views. For a computer with a good graphics chip.', ultra: 'Everything at its best. For a strong computer.' })[settings.preset], PRESETS, v => ({ deck: 'Deck', high: 'High', ultra: 'Ultra' })[v]], ['limit', 'Pictures a second', () => 'A steady number feels smoother than one that jumps. Fewer save battery.', LIMITS, v => v],
    ['text', 'Text size', () => 'For everything you read.', [1, 1.1], v => v > 1 ? 'Large' : 'Normal'], ['blur', 'Motion blur in menus', () => 'The choice leaves a short trail when it moves.', YN, yes], ['fps', 'Show pictures a second', () => 'A small number at the top right.', YN, yes]]],
  sound: ['Sound', [['master', 'Everything', () => 'The volume of the whole game.', [0, 1, .1], pct], ['fx', 'Guns and steps', () => 'The world: shots, steps, wind, the storm.', [0, 1, .1], pct], ['music', 'Music', () => 'Title, last circles and the end.', [0, 1, .1], pct], ['menu', 'Menus', () => 'The small sounds of the menus.', [0, 1, .1], pct]]],
}
const TABS = Object.keys(SET), row = k => { for (const t of TABS) for (const r of SET[t][1]) if (r[0] === k) return r }
const move = (r, way, round) => { const [k, , , v] = r; if (typeof v[0] === 'number' && v.length === 3 && v[2] < v[1] && !['level', 'limit'].includes(k)) { const n = Math.round((settings[k] + way * v[2]) * 100) / 100; if (n > v[1] + .001 || n < v[0] - .001) return round ? set(k, v[0]) : false; return set(k, n) } let i = v.indexOf(settings[k]) + way; if (i < 0 || i >= v.length) { if (!round && v.length > 2) return false; i = (i + v.length) % v.length } set(k, v[i]) }

const guns = () => { const G = live.guns || {}, by = {}; for (const id in G) (by[G[id].kind] ??= []).push(id); return Object.keys(KIND).filter(k => by[k]).map(k => [k, by[k]]) }
const val = (s, k) => k === 'ttk' ? Math.round(100 * Math.max(.04, Math.min(1, (1.7 - s.ttk) / 1.25))) : s.card?.[k] || 0
// s, old: the numbers of a gun and of the one it would replace
export const bars = (s, old) => `<div class="stats">${BARS.map(([k, n]) => { const v = val(s, k), o = old ? val(old, k) : undefined; return `<span>${n}</span><span class="bar"><i style="transform:scaleX(${(v / 100).toFixed(3)})"></i>${o === undefined ? '' : `<u class="${v < o ? 'less' : ''}" style="left:${Math.min(v, o)}%;width:${Math.abs(v - o)}%"></u>`}</span><b>${k === 'ttk' ? s.ttk.toFixed(2) + ' s' : Math.round(v)}</b>` }).join('')}</div>`

export const PAGES = {
  load: { cls: 'solid', html: () => `<div class="logo"><b>SALTLINE</b><b aria-hidden="true">SALTLINE</b></div><div><div class="scale tide"></div><p>Bringing the island up</p></div>` },
  title: {
    cls: 'shade', first: () => keep.meta ? 'continue' : 'play', back: () => true,
    html() {
      const m = keep.meta, n = nextUnlock(profile), games = profile.games
      return `<header class="head"><div class="logo"><b>SALTLINE</b><b aria-hidden="true">SALTLINE</b></div><aside class="me">${flag(profile.flag)}<b style="font-size:1.35rem;font-weight:720">Level ${profile.level + 1}</b><span class="mute">${games ? `${games} ${games === 1 ? 'match' : 'matches'}, ${profile.wins} won, best place ${profile.best}` : m ? 'Your first match is under way' : profile.begun ? 'No match finished yet' : 'Your first match is waiting'}</span>${n ? `<span class="bar"><i style="transform:scaleX(${(n.at / n.of).toFixed(3)})"></i></span><span class="mute" style="grid-column:1/-1;font-size:.98rem">Next: ${n.name}</span>` : ''}</aside></header><div class="body">${zone('list', (m ? it('continue', two('Continue', `Minute ${Math.floor(m.time / 60) + 1}, ${m.alive} people left, ${LEVELS[m.level]}`), { cls: 'main' }) : '') + it('play', two(m ? 'New match' : 'Play', m ? '' : games ? `Be the last of 12 squads, ${LEVELS[settings.level]}` : 'Land, find a gun, be the last squad standing'), { cls: m ? '' : 'main' }) + it('squad', 'Your squad') + it('guns', 'Guns') + it('news', `What’s new${profile.seen !== NEWS[0].v ? `<span class="to">${NEWS[0].v}</span>` : ''}`) + it('settings', 'Settings') + (live.fresh?.ready ? it('restart', two('Restart to update', `Version ${live.fresh.version} is ready`)) : '') + (window.deck?.quit ? it('quit', 'Leave the game') : ''), { cls: 'list' })}</div>${foot({ b: false })}`
    },
    async press(ui, k) { if (ui.going) return /* the kept match is being loaded: once is enough */; if (k === 'play') { if (keep.meta) return ui.ask('Start a new match?', `The kept one ends here, at minute ${Math.floor(keep.meta.time / 60) + 1}.`, 'New match', 'Keep it', () => { keep.clear(); start(ui) }); start(ui) } else if (k === 'continue') { if (ui.left) { ui.left = null; return ui.fire('resume') } ui.going = true; let d; try { d = await keep.load() } finally { ui.going = false } if (d) ui.fire('resume', d); else { keep.clear(); ui.redraw() } } else if (k === 'restart') window.deck.restart(); else if (k === 'quit') window.deck.quit(); else ui.open(k) },
  },
  squad: {
    cls: 'shade', first: () => 'flag:' + profile.flag,
    html() {
      const row = (kind, t, art, up, down) => { const all = [...START[kind], ...UNLOCKS.filter(u => u[0] === kind).map(u => u[1])]; return `<div><h3>${t}</h3>${zone(kind, all.map(id => { const ok = has(profile, kind, id), l = UNLOCKS.findIndex(u => u[1] === id); return it(`${kind}:${id}`, `${art(id)}${ok ? '' : `<span class="lock">Level ${l + 2}</span>`}`, { sel: profile[kind] === id, off: ok ? '' : `Opens at level ${l + 2}` }) }).join(''), { cls: 'tiles', cols: 5, up, down, style: `--n:5` })}</div>` }
      return `${head('Your squad', 'Marks only. They never make anybody stronger.')}<div class="body"><div class="picks">${row('flag', 'Flag', flag, '', 'cross')}${row('cross', 'Crosshair', cross, 'flag', 'tone')}${row('tone', 'Colour', swatch, 'cross', '')}</div><div class="tell" id="mark" style="align-self:end;justify-self:end;width:24rem"></div></div>${foot({ a: 'Use it' })}`
    },
    chosen(ui, k) { const [kind, id] = k.split(':'), ok = has(profile, kind, id), l = UNLOCKS.findIndex(u => u[1] === id), e = ui.el.squad.querySelector('#mark'); if (e) e.innerHTML = `<h2>${NAMES[id]}</h2><p>${ok ? profile[kind] === id ? 'In use.' : 'Open. Choose it to use it.' : `Opens at level ${l + 2}. You are at level ${profile.level + 1}.`}</p>`; live.stage?.squad?.(kind, id) },
    press(ui, k) { const [kind, id] = k.split(':'); profile[kind] = id; keepProfile(); ui.root.dataset.tone = profile.tone; ui.redraw(); ui.screen.refresh() },
  },
  guns: {
    cls: 'shade', html() { return `${head('Guns', 'All of them lie somewhere on the island.')}<div class="body"><div class="scroll">${zone('list', guns().map(([k, l]) => `<h3>${KIND[k]}</h3>${l.map(id => it(id, `${live.guns[id].name}`)).join('')}`).join(''))}</div><div class="tell" id="gunCard"></div></div>${foot({ a: 'Turn it round' })}` },
    chosen(ui, k, d) { const g = live.guns?.[k], e = ui.el.guns.querySelector('#gunCard'); if (!g) return; const s = live.gunStats({ id: k, rarity: 1, mag: g.mag }); if (e) e.innerHTML = `<h2>${g.name}</h2><p style="margin-bottom:1rem">${s.job || JOB[g.kind]}</p>${bars(s)}<p style="margin-top:1rem">${s.rounds} ${s.rounds === 1 ? 'hit brings' : 'hits bring'} down somebody in full armour${s.reach < 400 ? `, up to ${s.reach} m` : ''}.</p><p class="mute">${g.mag} ${g.mag === 1 ? 'shot' : 'shots'} before you reload, ${AMMO[g.ammo] || g.ammo}</p>`; live.stage?.gun?.(k, d) },
    press() { live.stage?.spin?.() }, close() { live.stage?.gun?.(null) },
  },
  news: {
    cls: 'shade', html() { profile.seen = NEWS[0].v; keepProfile(); return `${head('What’s new')}<div class="body scroll">${zone('list', NEWS.map(n => `<h2>${n.title}</h2><p class="mute" style="margin-bottom:.8rem">Version ${n.v}, ${n.date}</p>${n.lines.map((l, i) => it(n.v + ':' + i, pic(l[0]) + two(l[1], l[2]))).join('')}`).join(''))}</div>${foot({ a: 'Fine' })}` }, press: ui => ui.back(),
  },
  settings: {
    cls: 'dark', first: ui => ui.mind['set:' + (ui.mind.tab ||= 'play')] || SET[ui.mind.tab][1][0][0],
    html(ui) {
      const t = ui.mind.tab ||= 'play', rows = SET[t][1].map(r => it(r[0], `${r[1]}${step(r[4](settings[r[0]]))}`, { adjust: true })).join('') + (t === 'controls' ? it('binds', 'Keys and buttons') : '') + (t === 'play' ? it('again', 'Show all explanations again') : '') + (t === 'sound' ? it('reset', 'All settings as they were') : '')
      return `${head('Settings')}<div class="body"><div class="tabs" data-zone="tabs" data-cols="${TABS.length}" data-down="list">${pk(B.LB, 'KeyQ')}${TABS.map(k => it('tab:' + k, SET[k][0], { sel: k === t })).join('')}${pk(B.RB, 'KeyE')}</div><div class="two"><div class="scroll">${zone('list', rows, { up: 'tabs' })}</div><div class="tell" id="setTell"></div></div></div>${foot({ a: 'Change' })}`
    },
    chosen(ui, k) { if (k.startsWith('tab:')) { if (ui.mind.tab !== k.slice(4)) { ui.mind.tab = k.slice(4); ui.redraw() } } else ui.mind['set:' + ui.mind.tab] = k; const r = row(k), e = ui.el.settings.querySelector('#setTell'); if (e) e.innerHTML = r ? `<h2>${r[1]}</h2><p>${r[2]()}</p>` : { binds: '<h2>Keys and buttons</h2><p>Give every action the key or button you like.</p>', again: '<h2>Explanations</h2><p>You will see every short explanation once more.</p>', reset: '<h2>As they were</h2><p>Every setting, key and button goes back to how it came.</p>' }[k] || `<h2>${SET[ui.mind.tab][0]}</h2><p>${{ play: 'How the match plays.', controls: 'How you move and aim.', picture: 'How it looks and how smooth it runs.', sound: 'How loud everything is.' }[ui.mind.tab]}</p>` },
    adjust(ui, k, way, pressed) { const r = move(row(k), way, pressed); if (r === false) return false; ui.redraw() },
    press(ui, k) { if (k === 'binds') ui.open('binds'); else if (k === 'again') { profile.taught = {}; keepProfile(); ui.sound('tick') } else if (k === 'reset') ui.ask('Everything as it was?', 'All settings, keys and buttons go back to how they came.', 'Put back', 'Leave it', () => { reset(); ui.back() }); else if (k.startsWith('tab:')) { const f = SET[ui.mind.tab][1][0][0]; ui.choose(ui.mind['set:' + ui.mind.tab] || f, 'down') } },
    tab(ui, d) { const i = TABS.indexOf(ui.mind.tab) + d; if (i < 0 || i >= TABS.length) return; const on = ui.choice?.startsWith('tab:'); ui.mind.tab = TABS[i]; ui.sound('move'); const k = on ? 'tab:' + TABS[i] : ui.mind['set:' + TABS[i]] || SET[TABS[i]][1][0][0]; ui.choice = null; ui.mind.settings = k; ui.redraw() },
  },
  binds: {
    cls: 'dark', first: () => { const k = live.device === 'pad' ? 'pads' : 'keys', of = k === 'pads' ? padOf : keyOf; return k + ':' + Object.keys(ACTIONS).find(a => of(a) !== null && a !== 'pause') }, html(ui) {
      const w = ui.wait, all = Object.keys(ACTIONS), cell = (kind, a) => { const v = kind === 'keys' ? keyOf(a) : padOf(a), on = w && w.kind === kind && w.action === a; return it(`${kind}:${a}`, on ? 'Press one' : v === null ? glyph('L') : kind === 'keys' ? keyPic(v) : glyph(v), { cls: on ? 'wait' : '', off: v === null || a === 'pause' ? 'This one stays' : '' }) }
      return `${head('Keys and buttons', 'Choose one, then press what you want instead.')}<div class="body" style="grid-template-rows:minmax(0,1fr)"><div class="scroll"><div class="binds" data-zone="grid" data-cols="2">${all.map(a => `<div class="bind"><span>${ACTIONS[a][0]}</span>${cell('keys', a)}${cell('pads', a)}</div>`).join('')}</div></div></div>${foot({ a: 'Change', b: w ? 'Leave it' : 'Back' })}`
    },
    press(ui, k) { const [kind, action] = k.split(':'); ui.wait = { kind, action }; ui.redraw(); ui.wait = { kind, action } },
  },
  pause: {
    cls: 'dark', first: () => 'on', back(ui) { ui.fire('resume'); return true },
    html() {
      const m = live.match; return `${head('Pause', m ? `Minute ${Math.floor(m.time / 60) + 1}, ${m.alive} people left` : '')}<div class="body">${zone('list', it('on', 'Go on', { cls: 'main' }) + it('map', 'Map') + it('settings', 'Settings') + it('leave', two('Leave for now', 'It is kept for later')) + it('end', 'End this match'), { cls: 'list' })}</div>${foot({ b: 'Go on' })}`
    },
    press(ui, k) { if (k === 'on') ui.fire('resume'); else if (k === 'map' || k === 'settings') ui.open(k); else if (k === 'leave') { ui.store(); ui.leave(true) } else ui.ask('End this match?', 'You keep what you earned so far.', 'End it', 'Go on', () => { ui.inMatch = false; keep.clear(); ui.last(live.match, { ended: true }) }) },
  },
  over: {
    cls: 'dark', over: true, first: () => 'again',
    html(ui, { r, m }) {
      const c = ui.ctx; if (!c.got) { c.got = finish(profile, r, m.paid); m.paid = c.got.paid; keepProfile() } const g = c.got, v = verdict(r), n = nextUnlock(profile), who = id => m.byId[id]?.name || 'the storm', gun = id => live.guns?.[id]?.name, L = story(r.log, who, gun), more = m.state !== 'over' && !c.ended, end = !r.won && r.got && !r.alive ? gotYou(r.got, who, gun) : null
      return `<header class="head${r.won ? ' won' : ''}"><div class="place">${r.won ? 'Winner' : th(r.place)}<small>${r.won ? `${r.squad} is the last squad standing` : `of ${r.squads} squads${r.final || c.ended ? '' : ' so far'}`}</small></div>${end ? `<div class="end"><b>${end.title}</b>${end.how ? `<span>${end.how}</span>` : ''}</div>` : ''}</header>
      <div class="body"><div><div class="nums">${[[r.kills, r.kills === 1 ? 'opponent out' : 'opponents out'], [r.damage, 'damage'], [r.shots ? Math.round(r.hits / r.shots * 100) + '%' : '0%', 'shots that hit'], [clock(r.lived), 'alive']].map(([a, b]) => `<div><b>${a}</b><span>${b}</span></div>`).join('')}</div>
      <div class="well"><div>${pic('check')}<div><h3>What went well</h3>${v.good.join(' ')}</div></div><div>${pic('bulb')}<div><h3>Try this next time</h3>${v.next}</div></div></div>
      <div class="gain"><b>${g.got.length ? `<span class="new">New: ${g.got.map(u => u[2]).join(', ')}</span>` : n ? `Next: ${n.name}` : 'Everything is open'}</b><span class="mute">+${g.gain}${n ? `, ${Math.max(0, n.of - n.at)} to go` : ''}</span>${n ? bar(n.at / n.of) : ''}${g.record.length ? `<span class="new" style="grid-column:1/-1">${g.record.join('. ')}.</span>` : ''}</div></div>
      <div class="tale">${L.map(e => `<div class="${e.big ? 'big' : ''}"><time>${clock(e.t)}</time>${pic(e.pic)}<span>${e.text}</span></div>`).join('')}</div></div>
      <div>${zone('acts', it('again', 'Next match', { cls: 'main' }) + (more ? it('watch', r.final ? 'Watch the rest' : 'Keep watching') : '') + it('title', 'To the title'), { cls: 'acts', cols: more ? 3 : 2 })}</div>`
    },
    // Your mates are still at it behind this page: when their match ends, so does the count
    tick(ui) { const c = ui.ctx; if (c.r.final || c.ended) return; const r = c.m.result(c.r.id); if (r.final) { c.r = r; c.got = null; ui.told = c.m; keep.clear(); ui.redraw() } },
    back(ui) { return ui.ctx.ended || ui.ctx.m.state === 'over' }, press(ui, k) { if (k === 'again') { keep.clear(); start(ui) } else if (k === 'watch') ui.back(); else ui.leave(false) },
  },
  buy: {
    cls: 'dark', over: true, first: ui => { const l = SHOP.map(s => s[0]); return ui.mind.buy && live.match.canBuy(live.me, ui.mind.buy) === true ? ui.mind.buy : l.find(k => live.match.canBuy(live.me, k) === true) || l[0] },
    html() { const m = live.match, a = live.me; return `<header class="head"><h1>Buy station</h1><p>The match goes on while you shop.</p><span class="purse">${money(a.cash)}</span></header><div class="body two"><div>${zone('list', SHOP.map(([k, n, t]) => { const w = m.canBuy(a, k); return it(k, pic(k) + two(n, w === true || w === 'cash' ? '' : WHY[w]) + `<span class="to cost">${money(m.PRICES[k])}</span>`, { off: w === true ? '' : WHY[w] || 'Not now' }) }).join(''))}</div><div class="tell" id="buyTell"></div></div>${foot({ a: 'Buy', b: 'Done' })}` },
    chosen(ui, k) { const s = SHOP.find(s => s[0] === k), w = live.match.canBuy(live.me, k), e = ui.el.buy.querySelector('#buyTell'), c = live.match.PRICES[k] - live.me.cash; if (e && s) e.innerHTML = `<h2>${s[1]}</h2><p>${s[2]}</p>${w === true ? '' : `<p style="margin-top:.8rem;color:var(--salt)">${w === 'cash' ? `${money(c)} more needed.` : WHY[w] + '.'}</p>`}` },
    press(ui, k) { if (live.match.buy(live.me, k)) { ui.sound('buy'); ui.redraw() } },
    tick(ui) { const m = live.match, a = live.me; if (a.state !== 'alive' || !m.stationNear(a)) return ui.back(); const s = a.cash + SHOP.map(q => m.canBuy(a, q[0])).join(); if (s !== this.was) { this.was = s; ui.redraw() } },
  },
  map: MapPage({ zone, it, two, head, foot, pic, pk }),
  ask: { cls: 'dark', first: () => 'no', html: (ui, c) => `<div class="box"><h2>${c.title}</h2><p>${c.text}</p>${zone('pair', it('no', c.no) + it('yes', c.yes), { cls: 'pair', cols: 2 })}</div>`, press(ui, k) { const c = ui.ctx; ui.back(); if (k === 'yes') c.f() } },
}
export { btn, say, points, chart, DECK, need }
