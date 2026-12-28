// The screen while you play. Built once; after that a value touches the page only when it changes, and what moves every frame moves with transform and opacity.
import { rumble } from './pad.js'
import { heavy } from './shots.js'
import { live } from './live.js'
import { settings } from './settings.js'
import { profile, keep as keepProfile } from './profile.js'
import { pic } from './glyphs.js'
import { flag, btn, say, TONE } from './look.js'
import { chart, paintNow, marks, cu } from './map.js'
import { TEACH, ADVICE, CONTRACT, PICK, KIND, JOB, clock, th, money, gotYou } from './words.js'
import { bars } from './pages.js'
const W = (e, v) => { if (e._t !== v) { e._t = v; e.textContent = v } }, H = (e, v) => { if (e._h !== v) { e._h = v; e.innerHTML = v } }, C = (e, c, on) => { const k = '_c' + c; if (e[k] !== !!on) { e[k] = !!on; e.classList.toggle(c, !!on) } }, V = (e, on) => C(e, 'no-show', !on)
const M = (e, v) => { if (e._m !== v) { e._m = v; e.style.transform = v } }, O = (e, v) => { v = Math.round(v * 50) / 50; if (e._o !== v) { e._o = v; e.style.opacity = v } }, X = (e, v) => M(e, `scaleX(${Math.max(0, Math.min(1, v)).toFixed(3)})`)
const PARTS = `<div id="veil" class="at no-show"></div><div id="edge" class="at"></div><div id="salted" class="at"></div>
<div id="mini" class="at"><div class="sheet"><canvas id="mc"></canvas><canvas id="mo"></canvas></div><svg class="you" viewBox="0 0 24 24"><path d="M12 2l8 19-8-4-8 4z"/></svg><i class="n" style="font-style:normal">N</i></div>
<div id="zone" class="at pl">${pic('storm')}<span id="zt"></span><b id="zn"></b><span class="bar"><i id="zb"></i></span></div><div id="job" class="at pl"><span id="jp"></span><b id="jn"></b><em id="jt" style="font-style:normal;font-weight:700"></em><span id="jd"></span></div>
<div id="comp" class="at pl"><div class="tape" id="tape"></div><div class="mark" id="cmark"></div><div class="mid"></div></div><div id="next" class="at pl"></div>
<div id="count" class="at"><div class="pl">${pic('person')}<span id="alive"></span></div><div class="pl"><span id="squads"></span><small>squads</small></div><div class="pl">${pic('hunt')}<span id="kills"></span></div></div><div id="feed" class="at"></div>
<div id="talk" class="at"></div><div id="squadbox" class="at">${[0, 1, 2].map(i => `<div class="mate pl"><i class="no" style="font-style:normal">${i + 2}</i><b></b><em></em><span class="bar"><i></i></span></div>`).join('')}</div>
<div id="self" class="at pl"><span id="sf"></span><div class="arm"><div><i></i></div><div><i></i></div><div><i></i></div></div><span class="spare">${pic('plates')}<span id="spare"></span></span><div class="hp" id="hp"><i class="late"></i><i></i></div><span class="hpn" id="hpn"></span></div>
<div id="bag" class="at"><div class="pl" id="b0">${pic('grenade')}<span></span><u style="text-decoration:none"></u></div><div class="pl" id="b1">${pic('strike')}<u style="text-decoration:none"></u></div><div class="pl" id="b2">${pic('selfrevive')}</div><div class="pl money"><span id="cash"></span></div></div><div id="side" class="at"><div id="got"></div><div id="card" class="pl"></div></div>
<div id="gun" class="at pl"><div class="icon" id="gi"></div><div class="mag" id="mag"></div><div class="name" id="gn"></div><div class="res" id="res"></div><div class="other" id="other"></div></div>
<div id="cross" class="at"><i class="v"></i><i class="v"></i><i class="h"></i><i class="h"></i><i class="o"></i><i class="c"></i></div>
<div id="hitm" class="at">${['', 'arm', 'head', 'brk arm', 'down'].map(c => `<svg class="${c}" viewBox="0 0 46 46">${['un', ''].map(u => `<path class="${u}" d="${c === 'down' ? 'M5 5l12 12M41 5L29 17M5 41l12-12M41 41L29 29' : c.startsWith('brk') ? 'M8 14l9 3M38 14l-9 3M8 32l9-3M38 32l-9-3M14 8l3 9M32 8l-3 9M14 38l3-9M32 38l-3-9' : 'M10 10l8 8M36 10l-8 8M10 36l8-8M36 36l-8-8'}"/>`).join('')}</svg>`).join('')}</div>
<div id="dirs" class="at">${'<svg viewBox="0 0 200 200"><path d="M74 14.500A89 89 0 0 1 126 14.500"/><path d="M92 5l8-5 8 5" style="stroke-width:3"/></svg>'.repeat(4)}</div>
<div id="way" class="at"></div><div id="act" class="at"><div class="ask pl" id="ask1"></div><div class="work pl" id="work"><span></span><div class="bar"><i></i></div></div></div><div id="teach" class="at pl"></div><div id="shout" class="at pl"></div><div id="goal" class="at pl"></div><div id="gotme" class="at pl"></div>
<div id="duel" class="at"><div class="side pl"><span id="da"></span><span class="bar" style="display:block"><i id="dab"></i></span></div><div class="mid pl" id="dt"></div><div class="side foe pl"><span id="db"></span><span class="bar" style="display:block"><i id="dbb"></i></span></div></div><div id="ready" class="at pl"><b></b><span></span></div><div id="watch" class="at pl"></div><div id="fps" class="at pl"></div>`
const MAPM = 118, RAR = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary'], HOW = { storm: 'The storm', bleed: 'Bled out', fall: 'A fall' }
const ON_FOOT = ['alive'], AUTO = { ar: 1, smg: 1, lmg: 1 }, FITS = { jump: ['plane'], fall: ['plane', 'fall', 'chute'], down: ['down'], chance: ['duelwait', 'duel'] }
export class Hud {
  constructor(el, ui) {
    this.ui = ui; this.root = el; el.innerHTML = PARTS; this.e = {}; for (const n of el.querySelectorAll('[id]')) this.e[n.id] = n; const e = this.e
    this.mates = [...e.squadbox.children].map(m => ({ m, n: m.children[1], s: m.children[2], b: m.querySelector('.bar i') })); this.arm = [...el.querySelectorAll('#self .arm i')]; [this.late, this.hpb] = e.hp.children; this.cr = [...e.cross.children]; this.hm = [...e.hitm.children]; this.dv = [...e.dirs.children].map(s => ({ s, t: 0, x: 0, z: 0 })); this.mo = e.mo.getContext('2d'); this.workT = e.work.children[0]; this.workB = e.work.querySelector('i')
    let h = ''; for (let a = -180; a <= 540; a += 15) { const d = (a + 360) % 360, n = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' }[d]; h += `<span class="${n ? 'main' : ''}" style="left:${(a * .25).toFixed(2)}rem">${n || d}</span><i style="left:${(a * .25).toFixed(2)}rem;width:1.875rem;background:var(--salt)"></i><i style="left:${(a * .25 + 1.875).toFixed(2)}rem;width:1.875rem;background:var(--ink)"></i>` } e.tape.innerHTML = h
    this.n = 0; this.tq = []; this.sq = []; this.t = 0; this.lastHp = 100
  }
  begin(m) { this.tq = []; this.tip = this.teachNow = null; this.sq = []; this.t = 0; this.teachT = this.shoutT = 0; this.near = null; for (const k of ['feed', 'talk', 'got']) { this.e[k].innerHTML = '' } for (const k of ['teach', 'shout', 'ready', 'way', 'goal', 'gotme']) V(this.e[k], false); this.cutK = null; this.watching = false; this.burst = { n: 0, hit: 0, t: -9 }; const c = paintNow(m.world), k = this.e.mc; k.width = c.width; k.height = c.height; k.getContext('2d').drawImage(c, 0, 0); this.resize(); this.refresh() }
  resize() { const r = this.root.querySelector('#mini'); if (!r) return; this.mw = r.clientWidth || 200; this.fh = innerHeight; const k = this.k = this.mw / MAPM, s = 2 * chart.H * k; if (chart.can) { this.e.mc.style.cssText = `transform:translate(${-s / 2}px,${-s / 2}px) scale(${s / chart.can.width})` } const d = Math.min(2, devicePixelRatio || 1), n = this.on = Math.round(this.mw * 1.5 * d); this.e.mo.width = this.e.mo.height = n; this.od = d; this.rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16 }
  // After a change of device, colour or flag: everything with a drawn button is written again.
  refresh() { for (const k of ['next', 'ask1', 'card', 'teach', 'other', 'watch', 'gotme', 'sf']) if (this.e[k]) this.e[k]._h = null; this.nearK = null; if (this.e.b0) { H(this.e.b0.children[2], btn('grenade') + ' '); H(this.e.b1.children[1], btn('strike') + ' ') } H(this.e.sf, flag(profile.flag)); if (this.teachNow) H(this.e.teach, this.teachNow()) }
  name(id) { const a = this.m.byId[id]; return a ? a.name : '' }
  who(id) { const a = this.m.byId[id]; return a ? `<span class="${a === this.me ? 'you' : a.squad === this.me.squad ? 'us' : ''}">${a.name}</span>` : '' }
  // Lines that come, stay a while and go: kill feed, squad talk, what you picked up.
  line(box, html, max, sec, style = '') { const d = document.createElement('div'); d.className = 'pl'; d.innerHTML = html; if (style) d.style.cssText = style; d.until = this.t + sec; box.append(d); while (box.children.length > max) box.firstChild.remove() }
  shout(t, sub = '', kind = '') { if (this.sq.length < 4) this.sq.push([t, sub, kind]) }
  update(me, m, dt, ev) {
    const T0 = performance.now(), e = this.e; this.me = me; this.m = m; this.t += dt; const n = this.n++, slow = n % 6 === 0, a = m.eyes(me), own = a === me, z = m.zone, st = me.state
    for (const q of ev) this.hear(q, me, m)
    this.fade(m, st, a, dt)
    // Direction: the compass strip and the small map turn with you
    const head = 180 - a.yaw * 57.29578, h = ((head % 360) + 360) % 360; M(e.tape, `translateX(${(-h * .25 * this.rem).toFixed(1)}px)`)
    const c = Math.cos(a.yaw), s = Math.sin(a.yaw), k = this.k, px = a.x * k, pz = a.z * k, tr = `rotate(${(-h).toFixed(2)}deg) translate(${(-px).toFixed(1)}px,${(-pz).toFixed(1)}px)`; M(e.mini.firstChild, tr)
    const nr = this.mw * .5 - 11; { const x = -Math.sin(h / 57.29578), y = -Math.cos(h / 57.29578), q = nr / Math.max(Math.abs(x), Math.abs(y)); M(this.nn ??= e.mini.lastElementChild, `translate(${(x * q).toFixed(1)}px,${(y * q).toFixed(1)}px)`) }
    if (n % 9 === 3) { const g = this.mo, N = this.on, d = this.od, q = k * d; g.clearRect(0, 0, N, N); marks(g, m, a, x => (x - a.x) * q + N / 2, v => (v - a.z) * q + N / 2, q, this.rem * 1.02 * d, h / 57.29578); const f = N / d / 2; e.mo.style.cssText = `transform:translate(${(px - f).toFixed(1)}px,${(pz - f).toFixed(1)}px) scale(${1 / d})` }
    // The one thing worth doing now: words under the compass, a mark on it, and a sign out in the world
    if (slow) { const p = own ? m.advice(me) : null, w = p && ADVICE[p.key], job = p?.key === 'contract' ? CONTRACT[p.kind] : null, ping = m.pings[me.squad]; this.aim = p && p.key !== 'plate' ? p.go ? { ...p, ...p.go } : p : null; /* the door or the stairs first */ this.ping = ping && (ping.by === me.id ? m.time - ping.t < 90 : m.time - ping.t < 15 && !['gun', 'mate'].includes(p?.key)) ? ping : null /* a mate's mark is news for a moment, your own stays */
      V(e.next, !!w && !['plane', 'fall'].includes(st)); if (w) { H(e.next, `${pic(job ? job[0] : w[0])}<span>${say(job ? job[2] : w[1], { name: p.id ? m.byId[p.id].name : m.mateOut(me)?.name || '' })}${p.floor ? p.floor > 0 ? ', upstairs' : ', downstairs' : ''}</span>${p.key === 'plate' ? '' : `<b>${p.d} m</b>`}`); C(e.next, 'hot', p.key === 'storm' && p.hot) } V(e.cmark, !!this.aim); if (this.aim) H(e.cmark, pic(job ? job[0] : w[0])) }
    if (this.aim) { let d = 180 - Math.atan2(this.aim.x - a.x, this.aim.z - a.z) * 57.29578 - h; d = ((d + 540) % 360) - 180; M(e.cmark, `translateX(${(Math.max(-58, Math.min(58, d)) * .25 * this.rem).toFixed(1)}px)`) } this.way(a)
    if (slow) this.calm(me, m, a, own, z, st)
    // You
    const hp = Math.max(0, st === 'down' ? me.bleed : me.hp); X(this.hpb, hp / 100); if (hp !== this.lastHp) { X(this.late, hp / 100); this.lastHp = hp } W(e.hpn, String(Math.ceil(hp))); C(e.hp, 'low', hp < 35 || st === 'down'); for (let i = 0; i < 3; i++) X(this.arm[i], (me.armor - i * 50) / 50); W(e.spare, String(me.plates))
    const hurt = st === 'alive' || st === 'duel' ? Math.max(0, 1 - hp / 50) : st === 'down' ? .8 : 0; this.pain = Math.max(hurt, (this.pain || 0) - dt * 1.8); O(e.edge, this.pain * .9); const salt = z.on && own && (st === 'alive' || st === 'down') && (me.x - z.x) ** 2 + (me.z - z.z) ** 2 > z.r * z.r; this.salt = (this.salt || 0) + ((salt ? 1 : 0) - (this.salt || 0)) * Math.min(1, dt * 3); O(e.salted, this.salt)
    const g = me.guns[me.slot], G = live.guns, up = st === 'alive' || st === 'duel', show = up && g && me.vehicle == null; V(e.gun, up && !!g)
    if (g) { const D = G?.[g.id]; W(e.mag, String(g.mag)); C(e.mag, 'few', D && g.mag <= D.mag * .25); if (this.gk !== g.id + g.rarity) { this.gk = g.id + g.rarity; W(e.gn, D?.name || g.id); e.gn.style.setProperty('--rare', `var(--r${g.rarity})`); H(e.gi, live.icons?.[g.id] ? `<img src="${live.icons[g.id]}" alt="">` : '') } W(e.res, String(me.ammo[D?.ammo] ?? 0)); const o = me.guns[1 - me.slot]; if (slow) { V(e.other, !!o); if (o) H(e.other, `${btn('swap')} ${G?.[o.id]?.name || o.id}`) } }
    // Crosshair: as wide as the next bullet may fly
    const cross = own && show && (me.aimT || 0) < .55 && !['reload', 'plate', 'nade'].includes(me.hand) && me.act !== 'sprint'; V(e.cross, cross); if (cross) { const wide = (live.spreadOf?.(me) ?? .02), gap = Math.round(Math.max(3, Math.tan(wide) / Math.tan((live.camera?.fov || 60) / 114.59) * this.fh / 2) + 5); if (gap !== this.gap || this.ck !== profile.cross) { this.gap = gap; const o = this.cr, K = this.ck = profile.cross, line = K === 'lines' || K === 'open'; V(o[0], K === 'lines'); V(o[1], line); V(o[2], line); V(o[3], line); V(o[4], K !== 'lines'); V(o[5], K === 'ring'); M(o[0], `translateY(${-gap}px)`); M(o[1], `translateY(${gap}px)`); M(o[2], `translateX(${-gap}px)`); M(o[3], `translateX(${gap}px)`); M(o[5], `scale(${Math.max(1, gap / 12).toFixed(2)})`) } }
    for (const q of this.dv) if (q.t > 0) { q.t -= dt; let d = Math.atan2(q.x - a.x, q.z - a.z) - a.yaw; M(q.s, `rotate(${(-d * 57.29578).toFixed(1)}deg)`); O(q.s, Math.min(1, q.t * 1.6)); if (q.t <= 0) O(q.s, 0) }
    this.hands(me, m, st, n); this.words(dt, m, st, me)
    if (settings.fps) { this.fa = (this.fa || 0) + dt; this.fc = (this.fc || 0) + 1; if (this.fa > .5) { W(e.fps, Math.round(this.fc / this.fa) + ' a second'); this.fa = this.fc = 0 } } V(e.fps, settings.fps)
    this.cost = performance.now() - T0; if (live.costs) live.costs.push(this.cost)
  }
  // No hard cuts: the picture goes dark just before you are somewhere else and comes back softly there
  fade(m, st, a, dt) {
    const D = m.duel, me = this.me, cut = a.id * 2 + (st === 'duel' ? 1 : 0); let left = 9
    if (st === 'dead') { const q = m.queue.find(q => q.id === me.id); left = q ? q.at - m.time : a === me ? m.stats[me.id - 1].out + 3 - m.time : 9 } else if (st === 'duel' && D?.state === 'end' && D.win === me.id) left = D.t
    if (cut !== this.cutK) { this.cutK = cut; this.veil = 1 } else this.veil = Math.max(0, (this.veil || 0) - dt / .5)
    const v = Math.max(this.veil, left > -.1 && left < .4 ? Math.min(1, 1 - left / .4) : 0); V(this.e.veil, v > .01); if (v > .01) O(this.e.veil, v * v * (3 - 2 * v))
  }
  // Ten times a second is plenty for these
  calm(me, m, a, own, z, st) {
    const e = this.e, duel = m.duel && (m.duel.a === me.id || m.duel.b === me.id || (st === 'duelwait' && !own)) ? m.duel : null, air = st === 'plane' || st === 'fall' || st === 'chute', out = st === 'dead' || st === 'spectate' || st === 'duelwait', wait = z.moving ? z.t : z.t, P = m.zone
    V(e.zone, !duel); V(e.mini, !duel); W(e.zt, z.r <= 0 ? 'No circle left' : !z.on ? 'Storm forms in' : z.moving ? 'Storm is moving' : 'Storm moves in'); W(e.zn, z.r <= 0 ? '' : clock(wait)); this.zmax = Math.max(z.t, this.zp === z.phase + (z.moving ? .5 : 0) ? this.zmax : 0); this.zp = z.phase + (z.moving ? .5 : 0); X(e.zb, z.t / (this.zmax || 1)); C(e.zone, 'hot', z.moving)
    const k = m.contractOf(me.squad), q = k && CONTRACT[k.kind]; V(e.job, !!k && !duel); if (k) { H(e.jp, pic(q[0])); W(e.jn, q[1]); W(e.jt, clock(k.left)); W(e.jd, k.kind === 'crates' ? `${k.goals.filter(g => g.done).length} of ${k.goals.length} opened` : k.kind === 'scout' && k.stay > 0 ? `Hold it, ${Math.max(0, Math.ceil(12 - k.stay))} s` : q[2]) }
    V(e.count, !duel); V(e.comp, !duel); if (duel) V(e.next, false); W(e.alive, String(m.alive)); W(e.squads, String(m.squadsLeft)); W(e.kills, String(me.kills))
    let i = 0; for (const b of m.squadOf(me)) { if (b === me) continue; const o = this.mates[i++]; if (!o) break; const dead = b.state === 'dead' || b.state === 'spectate', w = b.state === 'down'; W(o.n, b.name); C(o.m, 'down', w); C(o.m, 'out', dead); W(o.s, w ? `Down, ${Math.round(Math.hypot(b.x - a.x, b.z - a.z))} m` : dead ? 'Out' : b.state === 'duel' ? 'In a duel' : b.state === 'duelwait' ? 'Waits for a duel' : b.armor > 0 ? '' : ''); X(o.b, (w ? b.bleed : dead ? 0 : b.hp) / 100) } V(e.squadbox, !duel); V(e.self, !out); V(e.bag, !out && !duel && !air)
    V(e.b0, me.grenades > 0 || me.items.smoke > 0); W(e.b0.children[1], String((me.grenades || 0) + (me.items.smoke || 0))); V(e.b1, !!me.items.strike); V(e.b2, !!me.items.selfrevive); W(e.cash, money(me.cash))
    V(e.duel, !!duel); if (duel) { const A = st === 'duelwait' ? m.byId[duel.a] : me, B2 = m.byId[A.id === duel.a ? duel.b : duel.a]; W(e.da, A.name); W(e.db, B2.name); X(e.dab, (A.hp + A.armor) / 250); X(e.dbb, (B2.hp + B2.armor) / 250); W(e.dt, clock(Math.max(0, duel.t || 0))) }
    const ready = duel && duel.state === 'ready' && st === 'duel'; V(e.ready, ready || st === 'duelwait'); if (ready) { W(e.ready.children[0], String(Math.max(1, Math.ceil(duel.t)))); W(e.ready.children[1], 'Win and you drop back in') } else if (st === 'duelwait') { W(e.ready.children[0], 'Second chance'); W(e.ready.children[1], 'Your fight comes next. One opponent, same gun for both.') } C(e.ready, 'small', st === 'duelwait')
    // What it is all about, until you jump
    const fly = st === 'plane', p = m.plane; V(e.goal, fly); if (fly) H(e.goal, `<b>Be the last one standing</b><span>${m.squads.length} squads of four. ${!p.open || !p.auto || me.bot ? 'One island.' : `Yours jumps ${p.place ? `over ${p.place} ` : ''}in ${Math.max(1, Math.ceil(p.auto - p.t))} s.`}</span>`)
    // Who got you and what you can do about it: one plate, from the ground to the duel
    const S = m.stats[me.id - 1], again = m.waits(me.id), low = st === 'down', fresh = low || st === 'duelwait' || (st === 'dead' && (again || m.time - S.out < 7)); V(e.gotme, fresh)
    if (fresh) {
      const g = gotYou(S.got, id => m.byId[id].name, id => live.guns?.[id]?.name, low), h = low ? m.help.indexOf(me.id) : -1; let b = null, d = 1e9; if (low) for (const o of m.squadOf(me)) if (o.state === 'alive') { const q = Math.hypot(o.x - me.x, o.z - me.z); if (q < d) { d = q; b = o } }
      const what = low ? h >= 0 ? `${m.byId[h + 1].name} is picking you up` : me.items.selfrevive ? `Hold ${btn('use')} to get up` : b ? d < 60 ? `Crawl to ${b.name}, ${Math.round(d)} m` : `${b.name} is ${Math.round(d)} m away` : '' : again || st === 'duelwait' ? 'One fight brings you back' : m.squadOf(me).some(o => o.state === 'alive') ? 'Your mates can still buy you back' : ''
      H(e.gotme, `<b>${g.title}</b>${g.how ? `<span>${g.how}</span>` : ''}${what ? `<em>${what}</em>` : ''}`)
    }
    this.watching = st === 'dead' && !again && m.time - S.out > 1.2; V(e.watch, this.watching)
    if (this.watching) H(e.watch, `<span>${own ? 'You are out' : `You watch ${a.name}`}</span><span>${btn('jump')} Next match</span>${!own && m.watchable(me).length > 1 ? `<span>${btn('swap')} Watch another ${a.squad === me.squad ? 'mate' : 'player'}</span>` : ''}<span class="mute">${btn('pause')} Pause</span>`)
    for (const k of ['feed', 'talk', 'got']) for (const d of [...e[k].children]) if (d.until < this.t) d.remove()
  }
  // What the use button would do, the gun card, and the bar for everything that takes time
  hands(me, m, st, n) {
    const e = this.e; if (n % 4 === 1) {
      const q = m.nearby(me), key = q ? q.type + q.id + (q.type === 'gun' ? me.slot + (me.guns[0]?.id || '') + (me.guns[1]?.id || '') : q.type === 'door' ? q.ref.open : q.leave ? 'out' : '') : st === 'plane' ? 'plane' + m.plane.open : st === 'fall' ? 'fall' : ''; live.near = q
      if (key !== this.nearK) {
        this.nearK = key; const gun = q?.type === 'gun'; V(e.card, gun); let t = ''
        if (gun) { const o = me.guns[m.slotFor(me, q.ref.item)]; this.card(me, m, q.ref.item, o); t = `${btn('use')}<span>Take ${live.guns[q.ref.item.id].name}</span>` } else if (q) { const w = q.type === 'item' ? { strike: 'Strike', selfrevive: 'Self-revive' }[q.ref.item] || 'Take' : q.leave ? PICK.leave : q.type === 'door' ? q.ref.open ? 'Close' : 'Open' : q.type === 'contract' ? `${CONTRACT[q.ref.kind][1]}: ${CONTRACT[q.ref.kind][2].toLowerCase()}` : PICK[q.type]; t = `${btn('use')}<span>${w}${q.type === 'revive' ? ' ' + m.byId[q.id].name : ''}</span>` } else if (st === 'plane') t = m.plane.open ? `${btn('jump')}<span>Jump out</span>` : '<span>Doors open over the coast</span>'; else if (st === 'fall') t = `${btn('jump')}<span>Open the parachute</span>`
        if (q?.type === 'selfrevive') t = '' /* the plate says it */; H(e.ask1, t); V(e.ask1, !!t)
      }
    }
    const busy = (me.aimT || 0) > .4 || !!me.cmd?.fire; if (busy) this.busyT = m.time; C(e.card, 'away', busy || m.time - (this.busyT ?? -9) < .7) // never in the way of a fight
    let t = '', v = 0; if (me.reviveT > 0) { t = st === 'down' ? 'Getting up' : 'Picking up'; v = me.reviveT / (st === 'down' ? 6 : 4) } else if (me.hand === 'plate') { t = 'Putting on a plate'; v = me.handT } else if (me.hand === 'reload') { t = 'Reloading'; v = me.handT } else if (me.hand === 'nade') { t = 'Let go to throw'; v = 1 } V(e.work, !!t); if (t) { W(this.workT, t); X(this.workB, v) }
  }
  card(me, m, g, old) {
    const S = m.parts.gunStats, D = live.guns[g.id], s = S(g), o = old && S(old), e = this.e.card; e.style.setProperty('--rare', `var(--r${g.rarity})`)
    H(e, `<div class="top">${live.icons?.[g.id] ? `<img src="${live.icons[g.id]}" alt="">` : ''}<div><b>${D.name}</b><span class="rare">${RAR[g.rarity]} ${KIND[D.kind]?.toLowerCase() || ''}</span></div></div>${old ? `<p class="old">${old.id === g.id ? 'You carry one already' : `Instead of ${live.guns[old.id].name}`}</p>` : ''}${bars(s, o)}<p>${s.job || JOB[D.kind]}</p>`)
  }
  // A sign in the world for the advice and the squad's mark, seen through everything, with its distance
  way(a) {
    const e = this.e.way, cam = live.camera, p = this.ping || (this.aim && this.aim.d > (this.aim.floor == null ? 7 : 3) ? this.aim : null); if (!cam || !p || a !== this.me || !['alive', 'chute', 'fall', 'down'].includes(a.state)) return V(e, false)
    const E = cam.matrixWorldInverse.elements, Pm = cam.projectionMatrix.elements, x = p.x, y = (p.y || 0) + 1.7, z = p.z, vx = E[0] * x + E[4] * y + E[8] * z + E[12], vy = E[1] * x + E[5] * y + E[9] * z + E[13], vz = E[2] * x + E[6] * y + E[10] * z + E[14]; if (vz > -1) return V(e, false)
    const sx = Pm[0] * vx / -vz; let sy = Pm[5] * vy / -vz; if (p.floor != null) sy = Math.max(-.5, Math.min(.6, sy)) /* up a flight of stairs it stays in the picture */; if (Math.abs(sx) > .92 || Math.abs(sy) > .8 || (Math.abs(sx) < .05 && Math.abs(sy) < .09 && (this.me.aimT || 0) > .3)) return V(e, false); V(e, true)
    const w = p === this.ping ? 'flag' : p.key === 'contract' ? CONTRACT[p.kind][0] : ADVICE[p.key][0]; H(e, `${pic(w)}<b>${Math.max(5, Math.round((p.floor == null ? Math.hypot(a.x - x, a.z - z) : p.d) / 5) * 5)} m</b>${p.floor ? pic(p.floor > 0 ? 'rise' : 'sink', 'lvl') : ''}`); M(e, `translate(${((sx * .5 + .5) * innerWidth).toFixed(1)}px,${((.5 - sy * .5) * innerHeight).toFixed(1)}px) translate(-50%,-100%)`)
  }
  mark(i) { const s = this.hm[i]; s.classList.remove('go'); s.getBoundingClientRect(); s.classList.add('go') }
  hear(q, me, m) {
    const e = this.e, mine = q.by === me.id && q.id !== me.id
    switch (q.type) {
      case 'hit': if (mine) { this.mk = Math.max(this.mk || 0, q.head ? 3 : q.armor ? 2 : 1); this.burst.hit++ } else if (q.id === me.id) { this.pain = Math.min(1, (this.pain || 0) + q.amount / 90); if (live.device === 'pad') rumble(.35, .9, 70); const b = m.byId[q.by]; if (b) { const d = this.dv.find(d => d.who === q.by && d.t > 0) || this.dv.reduce((a, b) => a.t < b.t ? a : b); d.who = q.by; d.x = b.x; d.z = b.z; d.t = 1.5 } } break
      case 'break': if (mine) this.mk = 4; break
      case 'shot': if (q.id === me.id) { const g = live.guns?.[me.guns[me.slot]?.id], w = heavy(g?.kind) * (q.sup ? .5 : 1); if (g && live.device === 'pad') rumble(.28 + w * .72, .45 + w * .4, 45 + w * 110) } if (q.id === me.id && AUTO[live.guns?.[me.guns[me.slot]?.id]?.kind]) { const b = this.burst; if (this.t - b.t > .3) b.n = b.hit = 0; b.n++; b.t = this.t } break
      case 'down': if (mine) this.mk = 5; if (q.id === me.id) { this.sq.length = 0; this.shoutT = 0 } break
      case 'kill': { if (mine) { this.mk = 5; this.line(e.got, `${pic('check')}Took out ${m.byId[q.id].name}`, 5, 4) } const by = q.by && q.by !== q.id ? this.who(q.by) : `<span class="mute">${HOW[q.how] || (q.gun ? '' : 'The storm')}</span>`; this.line(e.feed, `${by}${live.icons?.[q.gun] ? `<img src="${live.icons[q.gun]}" alt="">` : pic(q.head ? 'head' : 'skull')}${this.who(q.id)}`, 5, 6); break }
      case 'pickup': if (q.id === me.id) { const n = q.kind === 'gun' ? live.guns?.[q.item]?.name || q.item : { plate: 'Armour plates', ammo: 'Ammunition', cash: 'Cash', grenade: 'Grenade', item: { strike: 'Strike', selfrevive: 'Self-revive' }[q.item] }[q.kind] || 'Smoke'; const p = { gun: 'guns', plate: 'plates', ammo: 'crate', cash: 'cash', grenade: 'grenade' }[q.kind] || q.item; this.line(e.got, `${pic(p)}${n}${q.kind === 'cash' ? ' ' + money(q.n) : q.n > 1 ? ' +' + q.n : ''}`, 5, 2.6, q.kind === 'gun' ? `--rare:var(--r${q.rarity})` : '') } break
      case 'cash': if (q.id === me.id) this.line(e.got, `${pic('cash')}${money(q.n)}`, 5, 3); break
      case 'chat': { const a = m.byId[q.id]; if (a && settings.chat && (a.squad === me.squad || Math.hypot(a.x - me.x, a.z - me.z) < 25)) this.line(e.talk, `<b class="${a.squad === me.squad ? '' : 'foe'}">${a.name}</b> ${q.text}`, 3, 5.5); break }
      case 'zone': if (q.moving) this.shout('The storm is moving', 'Get inside the white circle', 'storm'); else if (q.phase > 0) this.shout(`Circle ${q.phase + 1}`, 'A new circle is on your map'); break
      case 'contract': if (q.squad === me.squad) { if (q.done) this.shout(q.late ? 'Somebody else was faster' : 'Contract done', `${money(q.pay)} for each of you`); else if (q.failed) this.shout('Contract over', 'Out of time', 'bad'); else if (q.last) this.shout('The last squads are marked', 'Yours too. Find them first'); else this.shout(CONTRACT[q.kind][1], CONTRACT[q.kind][2]) } break
      case 'contractStep': if (q.squad === me.squad) this.line(e.got, `${pic('check')}Contract, step ${q.n}`, 5, 3); break
      case 'burning': if (me.vehicle === q.v) this.shout('The car is burning', 'Get out before it blows up', 'bad'); break
      case 'dropLand': this.shout('Supply drop', 'The best guns are inside'); break
      case 'duelGo': if (q.a === me.id || q.b === me.id) this.shout('Go', ''); break
      case 'duelEnd': if (q.winner === me.id) this.shout('You won', 'You drop back in'); break // when you lose, the plate says who and how
      case 'back': if (q.id === me.id && q.how === 'free') this.shout('You drop back in', 'Nobody is there to fight you'); else if (m.byId[q.id].squad === me.squad && q.id !== me.id) this.shout(`${m.byId[q.id].name} is back`, q.how === 'bought' ? 'Bought back' : 'Won the duel'); break
      case 'revive': if (q.id === me.id) this.shout('You are up again', q.by && q.by !== me.id ? `Thanks to ${m.byId[q.by].name}` : ''); break
      case 'squadOut': if (q.squad !== me.squad && m.squadsLeft <= 5 && m.squadsLeft > 1) this.shout(`${m.squadsLeft} squads left`, ''); break
      case 'strike': { const near = Math.hypot(q.x - me.x, q.z - me.z) < 60; if (q.id === me.id) this.shout('Your strike is on its way', near ? 'Stay clear of it' : ''); else if (m.byId[q.id].squad === me.squad) this.shout(`${m.byId[q.id].name} calls a strike`, near ? 'Stay clear of it' : ''); else if (near) this.shout('Shells are coming', 'Get inside a house', 'bad'); break }
      case 'over': this.sq.length = 0; this.shoutT = 0; this.shout(q.place === 1 ? 'Last squad standing' : 'Your squad is out', q.place === 1 ? 'You won' : `${th(q.place)} place`, q.place === 1 ? '' : 'bad'); break
      case 'teach': if (settings.hints && TEACH[q.key] && (profile.taught[q.key] || 0) < (q.key === 'climb' ? 1 : 2)) this.tq.push({ k: q.key, t: this.t }); break
    }
  }
  // A tip comes only while it fits what you are doing: nothing about shops while you lie on the ground or fight a duel. What has waited 20 s is left for the next match,
  // and only a tip that stood long enough to be read counts as told
  tips(dt, st) {
    const e = this.e, fits = k => (FITS[k] || ON_FOOT).includes(st); this.teachT = (this.teachT || 0) - dt
    if (this.tip) {
      this.tipFor += dt; if ((this.teachT > 0 || this.tip === 'jump') && fits(this.tip)) return // how to jump stays until you have jumped
      if (this.tipFor > 2) { profile.taught[this.tip] = (profile.taught[this.tip] || 0) + 1; keepProfile() } this.tip = this.teachNow = null; this.teachT = 0; V(e.teach, false)
    }
    if (this.teachT > -.4 || !this.tq.length) return
    this.tq = this.tq.filter(q => this.t - q.t < 20); const i = this.tq.findIndex(q => fits(q.k)); if (i < 0) return
    const k = this.tip = this.tq.splice(i, 1)[0].k; this.tipFor = 0; this.teachT = 3 + TEACH[k][1].length * .05
    this.teachNow = () => `${pic(TEACH[k][0])}<span>${say(TEACH[k][1])}</span>`; H(e.teach, this.teachNow()); V(e.teach, true); e.teach.classList.remove('come'); e.teach.getBoundingClientRect(); e.teach.classList.add('come')
  }
  // One explanation and one headline at a time
  words(dt, m, st) {
    const e = this.e; if (this.mk) { this.mark(this.mk - 1 === 0 ? 0 : this.mk === 2 ? 1 : this.mk === 3 ? 2 : this.mk === 4 ? 3 : 4); this.mk = 0 }
    const b = this.burst; if (b.n && this.t - b.t > .35) { if (b.n >= 9 && b.hit <= b.n * .12) this.hear({ type: 'teach', key: 'climb' }, this.me, m); b.n = 0 } // a long burst went past them
    this.tips(dt, st)
    this.shoutT = (this.shoutT || 0) - dt; if (this.shoutT <= -.15 && this.sq.length) { const [t, s, c] = this.sq.shift(); H(e.shout, `<b>${t}</b>${s ? `<span>${s}</span>` : ''}`); C(e.shout, 'storm', c === 'storm'); C(e.shout, 'bad', c === 'bad'); V(e.shout, true); e.shout.classList.remove('come'); e.shout.getBoundingClientRect(); e.shout.classList.add('come'); this.shoutT = 2.6 } else if (this.shoutT <= 0) V(e.shout, false)
  }
}
export { TONE, cu }
