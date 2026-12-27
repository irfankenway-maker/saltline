// The interface: which page is up, which item is chosen, and what a press does. Pages are plain markup (pages.js) that name their own neighbours; nav.js walks them; the screen in play is hud.js.
// Markup: data-zone="list" with data-cols and data-left/right/up/down="other zone" holds items data-it="key". data-adjust: left and right change its value. data-off="why": can be chosen, not pressed.
import './ui.css'
import './skin.css'
import { live } from './live.js'
import { each } from './beat.js'
import { pad, B, mute, rumble, setPad, stick } from './pad.js'
import { Nav, Steer } from './nav.js'
import { Smear } from './smear.js'
import { settings, on as onSetting, rebind } from './settings.js'
import { profile, keep as keepProfile } from './profile.js'
import { keep } from './keep.js'
import { PAGES } from './pages.js'
import { Hud } from './hud.js'
import { GUNS, gunStats, spreadOf } from '../combat/index.js'
Object.assign(live, { guns: GUNS, gunStats, spreadOf })
const KEYS = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' }
export class Ui {
  constructor(root) {
    this.root = root; root.id = 'ui'; this.ears = {}; this.page = ''; this.trail = []; this.mind = {}; this.choice = null; this.at = {}; this.wait = null; this.held = new Set(); this.ctx = {}
    root.innerHTML = `<div id="hud"></div>${Object.entries(PAGES).map(([id, p]) => `<section class="page ${p.cls || ''}" id="${id}" aria-hidden="true"></section>`).join('')}<div id="smear"></div>`
    this.el = {}; for (const id in PAGES) this.el[id] = root.querySelector('#' + id); this.smear = new Smear(root.querySelector('#smear')); this.hudEl = root.querySelector('#hud'); this.screen = new Hud(this.hudEl, this)
    this.nav = new Nav(k => { const r = this.item(k)?.getBoundingClientRect(); return r ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : { x: 0, y: 0 } }); this.hold = new Steer(); this.steer = new Steer(); live.ui = this
    const size = () => { const k = Math.min(innerWidth / 1280, innerHeight / 800); this.k = (k > 1 ? k ** .85 : k) * settings.text; document.documentElement.style.fontSize = (16 * this.k).toFixed(3) + 'px'; this.screen.resize?.() }
    size(); addEventListener('resize', size); root.dataset.tone = profile.tone
    onSetting(k => { if (k === 'text') { size(); this.redraw() } })
    addEventListener('keydown', e => this.key(e)); addEventListener('keyup', e => this.held.delete(e.code)); addEventListener('blur', () => this.held.clear())
    root.addEventListener('pointermove', e => { if (e.movementX || e.movementY) { this.device('keys'); const it = e.target.closest?.('[data-it]'); if (it && it.dataset.it !== this.choice && this.el[this.page]?.contains(it)) this.choose(it.dataset.it, null, true) } })
    root.addEventListener('pointerdown', e => { this.device('keys'); if (this.wait) { e.preventDefault(); return this.caught('keys', 'Mouse' + e.button) } const it = e.target.closest?.('[data-it]'); if (it && e.button === 0) { this.choose(it.dataset.it, null, true); this.press(e) } else if (e.button === 0) this.def?.point?.(this, e); if (e.button === 2) this.back() })
    root.addEventListener('contextmenu', e => e.preventDefault()); root.addEventListener('wheel', e => { const s = e.target.closest?.('.scroll'); if (!s) this.el[this.page]?.querySelector('.scroll')?.scrollBy(0, e.deltaY) }, { passive: true })
    addEventListener('device', () => this.device(pad.on ? 'pad' : 'keys')); each((dt, t) => this.tick(dt, t))
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this.store(); if (this.page === 'hud' || PAGES[this.page]?.over) this.fire('pause') } }); addEventListener('pagehide', () => this.store())
    this.show('load')
  }
  on(n, f) { (this.ears[n] ??= []).push(f); return this }
  fire(n, ...a) { for (const f of this.ears[n] || []) f(...a) }
  get def() { return PAGES[this.page] }
  item(k) { return this.el[this.page]?.querySelector(`[data-it="${k}"]`) }
  device(d) { if (live.device === d) return; live.device = d; setPad(d === 'pad'); this.root.dataset.device = d; this.redraw(); this.screen.refresh() }
  store() { const m = live.match; if (m && m.state !== 'over' && this.inMatch) keep.save(m) }

  // ---- Pages ----
  // show() goes to a page and forgets the way there; open() goes one deeper, back() one step up.
  async show(page, ctx = {}) {
    if (page === 'title') { this.inMatch = false; const n = this.turns; if (!keep.meta) await keep.look(); if (n !== this.turns) return /* a match began while the saved one was looked up */ } if (page === 'hud') this.inMatch = true
    if (page === 'pause') { this.store(); if (this.page && !['hud', 'buy', 'map'].includes(this.page)) return } this.trail.length = 0; delete this.mind[page]; this.turn(page, ctx, 'in')
  }
  open(page, ctx = {}) { this.trail.push([this.page, this.ctx]); this.turn(page, ctx, 'in') }
  back() { if (this.wait) { this.wait = null; return this.redraw() } if (this.def?.back?.(this) === true) return; const b = this.trail.pop(); if (b) { this.sound('back'); this.turn(b[0], b[1], 'out') } }
  turn(page, ctx, way) { this.turns = (this.turns || 0) + 1;
    const was = this.el[this.page], el = this.el[page]; this.def?.close?.(this); if (was && was !== el) { was.dataset.way = way === 'in' ? 'out' : 'in'; was.classList.remove('up'); was.setAttribute('aria-hidden', 'true') }
    this.page = page; this.ctx = ctx; this.choice = null; this.nav.forget(); this.wait = null; const menu = page !== 'hud'; live.menu = menu; live.page = page; mute(); this.steer.x = this.steer.y = 0
    this.hudEl.classList.toggle('up', !menu || !!PAGES[page].over && page !== 'over'); this.hudEl.classList.toggle('dimmed', menu); if (menu) globalThis.document.exitPointerLock?.(); else { live.input?.grab?.(); return }
    if (was !== el) { el.style.transition = 'none'; el.dataset.way = way; el.offsetWidth; el.style.transition = '' } this.redraw(); el.classList.add('up'); el.removeAttribute('aria-hidden')
  }
  // Writes the page again from what is true now. The choice stays on its item; if that is gone, on the one that took its place.
  redraw() {
    const p = this.def, el = this.el[this.page]; if (!p) return; const old = this.choice ?? this.mind[this.page], place = this.nav.find(old), top = el.querySelector('.scroll')?.scrollTop || 0
    el.innerHTML = p.html(this, this.ctx); const s = el.querySelector('.scroll'); if (s) s.scrollTop = top
    this.zones(); let k = this.nav.find(old) ? old : null; if (k === null && place) { const z = this.nav.zones.find(z => z.id === place.z.id); if (z) k = z.items[Math.min(z.items.length - 1, place.i)] }
    if (k === null) k = p.first?.(this) ?? el.querySelector('[data-first]')?.dataset.it ?? this.nav.zones[0]?.items[0] ?? null; if (k !== null && !this.nav.find(k)) k = this.nav.zones[0]?.items[0] ?? null
    this.choice = null; if (k !== null) this.choose(k, null, false, true); p.ready?.(this, el)
  }
  zones() { const el = this.el[this.page]; this.nav.set([...el.querySelectorAll('[data-zone]')].map(z => { const d = z.dataset, l = s => s ? s.split(' ') : null, items = [...z.querySelectorAll('[data-it]')].filter(i => i.closest('[data-zone]') === z); return { id: d.zone, cols: +d.cols || 1, items: items.map(i => i.dataset.it), on: d.zone === 'tabs' ? items.find(i => i.classList.contains('sel'))?.dataset.it : undefined, left: l(d.left), right: l(d.right), up: l(d.up), down: l(d.down) } })) }
  choose(k, d = null, mouse = false, quiet = false) {
    const a = this.item(this.choice), b = this.item(k); if (!b) return; if (k !== this.choice) this.wait = null
    const r = a && a !== b && a.getBoundingClientRect(); a?.classList.remove('here'); this.choice = this.mind[this.page] = k; if (mouse) this.nav.forget()
    if (!mouse) this.see(b); b.classList.add('here'); this.dir = d
    if (r && !quiet) { this.sound('move'); if (settings.blur && this.page !== 'load') { const q = b.getBoundingClientRect(); this.smear.go({ x: r.x, y: r.y, w: r.width, h: r.height }, { x: q.x, y: q.y, w: q.width, h: q.height }) } } this.def.chosen?.(this, k, d)
  }
  see(b) { const s = b.closest('.scroll'); if (!s) return; const a = s.getBoundingClientRect(), r = b.getBoundingClientRect(), pad = Math.min(r.height * .9, a.height / 4), first = s.querySelector('[data-it]') === b; if (first) s.scrollTop = 0; else if (r.top - pad < a.top) s.scrollTop += r.top - pad - a.top; else if (r.bottom + pad > a.bottom) s.scrollTop += r.bottom + pad - a.bottom }

  // ---- Input. Never waits for a movement on the screen. ----
  go(d, fresh = true) {
    if (this.wait) return; const it = this.item(this.choice); if (!it) return this.redraw()
    if ((d === 'left' || d === 'right') && it.dataset.adjust !== undefined) { if (it.dataset.off) return this.no(it); if (this.def.adjust(this, this.choice, d === 'left' ? -1 : 1) !== false) this.sound('tick'); return }
    const k = this.nav.go(this.choice, d); if (k !== null && k !== this.choice) { this.choose(k, d); if (live.device === 'pad' && fresh) rumble(.0, .18, 14) } else if (fresh) this.def.edge?.(this, d)
  }
  press() { const it = this.item(this.choice); if (!it || this.wait) return; if (it.dataset.off) return this.no(it); it.classList.remove('hit'); it.offsetWidth; it.classList.add('hit'); this.sound('press'); if (it.dataset.adjust !== undefined) return this.def.adjust(this, this.choice, 1, true); this.def.press?.(this, this.choice) }
  no(it) { it.classList.remove('hit'); it.offsetWidth; it.classList.add('hit'); this.sound('no') }
  sound(k) { live.sound?.menu?.(k) }
  key(e) {
    if (!live.menu) return; const c = e.code; if (c === 'F5' || c === 'F12' || e.metaKey) return; e.preventDefault(); this.device('keys')
    if (this.wait) { if (c === 'Escape') { this.wait = null; return this.redraw() } if (this.wait.kind === 'keys') this.caught('keys', c); return }
    if (KEYS[c]) { this.held.add(c); return void (e.repeat || this.go(KEYS[c])) } if (e.repeat) return
    if (c === 'Enter' || c === 'Space') this.press(); else if (c === 'Escape' || c === 'Backspace') this.back(); else if (c === 'KeyQ' || c === 'PageUp') this.def.tab?.(this, -1); else if (c === 'KeyE' || c === 'PageDown') this.def.tab?.(this, 1); else if (c === 'KeyM' && this.page === 'map') this.back(); else this.def.key?.(this, c)
  }
  caught(kind, v) { const w = this.wait; if (!w || w.kind !== kind) return; this.wait = null; rebind(kind, w.action, v); mute(); this.sound('press'); this.redraw() }
  // Held keys repeat at one even pace, like a held stick: the browser's own repeat is not used.
  tick(dt, now) {
    if (!live.menu || !this.def) return; if (pad.on && pad.hit.some(Boolean)) this.device('pad'); const h = pad.hit
    if (this.wait) { if (this.wait.kind === 'pads') { if (h[B.MENU]) { this.wait = null; this.redraw() } else for (let i = 0; i < 16; i++) if (h[i]) return this.caught('pads', i) } else if (h[B.B] || h[B.MENU]) { this.wait = null; mute(); this.redraw() } return }
    let x = 0, y = 0; if (pad.on) { const [sx, sy] = stick(0, .45), dn = i => pad.down[i]; x = Math.abs(sx) > .1 ? sx : 0; y = Math.abs(sy) > .1 ? sy : 0; if (Math.abs(x) < .3) x = 0; if (Math.abs(y) < .3) y = 0; if (dn(B.LEFT) || dn(B.RIGHT) || dn(B.UP) || dn(B.DOWN)) { x = dn(B.RIGHT) - dn(B.LEFT); y = dn(B.DOWN) - dn(B.UP) } }
    const p = this.steer.read(x, y, now); if (p) this.go(p.d, p.fresh)
    const d = this.held.size && !x && !y ? KEYS[[...this.held].pop()] : '', k = this.hold.read((d === 'right') - (d === 'left'), (d === 'down') - (d === 'up'), now); if (k && !k.fresh) this.go(k.d, false) // the first step was made by the press itself
    if (h[B.A]) this.press(); else if (h[B.B]) this.back(); else if (h[B.LB]) this.def.tab?.(this, -1); else if (h[B.RB]) this.def.tab?.(this, 1); else if (h[B.MENU] && this.page === 'pause') this.def.back(this); else if (h[B.VIEW] && this.page === 'map') this.back(); else if (h[B.X] || h[B.Y]) this.def.key?.(this, h[B.X] ? 'x' : 'y')
    this.def?.tick?.(this, dt) // a press may just have left the pages
  }
  ask(title, text, yes, no, f) { this.open('ask', { title, text, yes, no, f }) }

  // The last page: at the end of your match, or as soon as you want it once you are out. Nobody leaves a match without what they earned.
  last(m, more) { const r = m.result(live.me.id); if (r.final) { this.told = m; keep.clear() } this.open('over', { r, m, ...more }) }
  next() { if (live.match && this.page === 'hud') { this.sound('press'); this.last(live.match) } }
  other() { if (live.match?.lookOn(live.me)) this.sound('move') }
  // Back to the title. waits: the match stays where it is and "Continue" goes on with it.
  leave(waits) { this.left = waits ? live.match : null; this.inMatch = false; live.match = live.me = null; this.fire('quit'); this.show('title') }

  // ---- Called by the game ----
  loading(k) { if (k !== undefined) this.el.load.querySelector('.tide')?.style.setProperty('--left', (1 - Math.max(0, Math.min(1, k))).toFixed(3)) }
  hud(me, m, dt, ev) {
    if (live.match !== m) { live.match = m; this.saved = 0; this.doneAt = 0; this.screen.begin(m) } live.me = me; this.inMatch = m.state !== 'over' || !this.doneAt
    this.screen.update(me, m, dt, ev); for (const e of ev) if (e.type === 'shop' && e.id === me.id && this.page === 'hud') this.open('buy'); else if (e.type === 'over') this.doneAt = m.time + (e.place === 1 ? 5 : 3)
    if (this.doneAt && m.time >= this.doneAt && this.page === 'hud' && !this.told) this.last(m); if (this.told && this.told !== m) this.told = null
    if (m.state !== 'over' && !this.doneAt && m.time - this.saved > 6) { this.saved = m.time; keep.save(m) }
  }
}
export { keep, keepProfile }
