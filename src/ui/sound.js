// Everything you hear. `new Sound()`, `await load()`, then `update(me, match, events, dt)` once a picture; `menu(kind)` for the pages. Silent until the first press of a key or button, and always silent under a test robot.
// Own shots: a hard front, a body and a low push, then a tail that fits the place (room, street, open land). Others: quieter, darker and later with distance, dull behind walls.
// The recordings and where they come from: docs/CREDITS.md. scripts/match-audio.mjs packs them; scripts/match-ears.mjs renders scenes to files so they can be measured.
import { forge, heavy, sizeOf } from './shots.js'
import { live } from './live.js'
import { settings, on } from './settings.js'
import { each } from './beat.js'
import { tapOf, KINDS, engine } from './taps.js'
import { room, street, open } from './echo.js'
import { GUNS, CARS, statsOf } from '../combat/index.js'
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, hash = s => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h / 4294967296 }
// a: front and body, b: what lies under it, t: the low push [recording, speed, loudness]. top: how much is taken off above 5 kHz, in dB, so a full magazine never hurts.
const SAY = {
  kestrel: { a: ['shot', 1, 1], b: ['rifle', .88, .34], t: [1, .72], top: -3 }, drovna: { a: ['varga', .92, 1.05], b: ['heavy', .7, .42], t: [.84, 1], top: -4 }, tarn: { a: ['battle', 1.08, .95], b: ['shot', .84, .38], t: [.95, .8], top: -2 },
  wicket: { a: ['pistol', 1.14, .84], b: ['shot', 1.26, .3], t: [1.25, .5], top: -3.5 }, tern: { a: ['heavy', 1.2, .8], b: ['pistol', .88, .32], t: [1.12, .55], top: -4 }, sprat: { a: ['pistol', 1.32, .74], b: ['hushp', 1.15, .45], t: [1.4, .4], top: -4.5 },
  bulwark: { a: ['battle', .88, 1.08], b: ['varga', .74, .5], t: [.78, 1.1], top: -4 }, marram: { a: ['shotgun', 1, 1.1], b: ['bigshot', .86, .55], t: [.74, 1.35], top: -4 }, harrier: { a: ['rifle', .93, 1.08], b: ['battle', .78, .46], t: [.82, 1], top: -3 },
  heron: { a: ['rifle', 1.12, .92], b: ['varga', .82, .36], t: [1.06, .7], top: -3.5 }, corvid: { a: ['varga', 1.12, .92], b: ['pistol', .78, .36], t: [1.1, .6], top: -4 }, gannet: { a: ['battle', .97, 1.04], b: ['bigshot', .84, .4], t: [.8, 1.1], top: -3 }, shingle: { a: ['shotgun', 1.24, .92], b: ['pistol', .62, .62], t: [.88, 1.1], top: -4.5 },
  petrel: { a: ['bigshot', 1.24, .96], b: ['rifle', .9, .5], t: [.9, .85], top: -2.5 }, midge: { a: ['shot', 1.3, .74], b: ['pistol', 1.02, .3], t: [1.45, .38], top: -4 }, maul: { a: ['boom', 1.25, .8], b: ['shotgun', .62, .7], t: [.55, 1.4], top: -5 },
  curlew: { a: ['bigshot', 1.08, 1], b: ['rifle', 1, .4], t: [.88, .8], top: -2.5 },
  fathom: { a: ['bigshot', .82, 1.2], b: ['rifle', .66, .62], t: [.62, 1.5], top: -3 }, pip: { a: ['pistol', 1, .8], b: ['shot', 1.4, .16], t: [1.2, .45], top: -3 }, dray: { a: ['heavy', .88, 1.04], b: ['pistol', .72, .42], t: [.9, .95], top: -3.5 },
}
const CLASS = { ar: 'kestrel', smg: 'wicket', lmg: 'bulwark', shotgun: 'marram', marksman: 'harrier', sniper: 'fathom', pistol: 'pip', launcher: 'marram' }, said = new Map()
// A gun without a line of its own sounds like its class, moved a little by its name, so two of them still differ
export function sayOf(id) { let s = said.get(id); if (!s) { s = SAY[id]; if (!s) { const c = SAY[CLASS[GUNS[id]?.kind] || 'kestrel'], v = .9 + hash(id) * .2, w = .84 + hash(id + 'b') * .3; s = { a: [c.a[0], c.a[1] * v, c.a[2]], b: [c.b[0], c.b[1] * w, c.b[2]], t: [c.t[0] * v, c.t[1]], top: c.top } } said.set(id, s) } return s }
const STEP = { grass: ['grass', .5, 1], dirt: ['gravel', .5, .92], sand: ['soft', .75, .86], asphalt: ['stone', .62, 1], concrete: ['stone', .66, 1.04], brick: ['stone', .6, .96], wood: ['wood', .8, 1], metal: ['metalstep', .5, 1.05], glass: ['tile', .6, 1], water: ['puddle', .55, .95], flesh: ['soft', .5, 1] }
const HITS = { grass: 'insoft', dirt: 'insoft', sand: 'insoft', asphalt: 'inwall', concrete: 'inwall', brick: 'inwall', wood: 'inwood', metal: 'inmetal', glass: 'glass', water: 'splash', flesh: 'flesh' }
const TAP = { move: .17, tick: .16, press: .36, back: .32, turn: .28, no: .34, ping: .3, hit: .42, head: .6, crack: .55, down: .62, kill: .6, step: .34, done: .42, warn: .4, teach: .22, count: .3 }
const LOOPS = { sea: .6, wind: .5, gale: 1.35, rush: .8, fire: .5, plane: 1.9 }, FAR = 343, QUIET = ['pause', 'settings', 'binds', 'ask', 'title', 'guns', 'squad', 'news', 'load']

export class Sound {
  constructor() { this.b = {}; this.ctx = null; this.live = 0; this.count = {}; this.last = {}; this.bed = {}; this.wall = new Map(); this.space = { room: 0, street: 0, open: 1 }; this.t = 0; this.robot = !!globalThis.navigator?.webdriver; live.sound = this }
  async load(progress = () => {}) {
    const url = f => new URL('audio/' + f, globalThis.document?.baseURI || 'http://localhost/').href, get = async f => { const r = await fetch(url(f)); if (!r.ok) throw Error(f); return r }
    try {
      const [J, B, mj, mb] = await Promise.all([get('sounds.json').then(r => r.json()), get('sounds.bin').then(r => r.arrayBuffer()), get('music.json').then(r => r.json()), get('music.bin').then(r => r.arrayBuffer())]); this.mj = mj; this.mb = mb; this.J = J
      const c = this.off = new OfflineAudioContext(1, 1, 48000), names = Object.keys(J); let i = 0; const work = async () => { while (i < names.length) { const k = names[i++]; this.b[k] = await Promise.all(J[k].map(([o, n]) => c.decodeAudioData(B.slice(o, o + n)))); progress(i / names.length) } }; await Promise.all([work(), work(), work(), work()])
      const put = (k, d) => { const q = c.createBuffer(1, d.length, 48000); q.copyToChannel(d, 0); (this.b[k] ||= []).push(q) }; for (const k of KINDS) for (const s of [1, 2, 3]) put('~' + k, tapOf(k, 48000, s)); put('truck', engine(48000, { cyl: 6, rpm: 1100, pipe: [62, 128, 230], rough: .3 })); put('rover', engine(48000, { cyl: 4, rpm: 1700, pipe: [96, 190, 345], rough: .2, seed: 5 }))
      this.ir = { room: room(48000), street: street(48000), open: open(48000) }; this.own3 = await forge(this.b, Object.entries(GUNS).map(([id, g]) => [id, sayOf(id), g.kind]), this.ir)
    } catch (e) { console.warn('Playing without sound:', e.message) }
    if (globalThis.addEventListener) { const w = () => this.wake(); for (const e of ['pointerdown', 'keydown', 'touchend']) addEventListener(e, w, { capture: true, passive: true }); each(() => this.beat()); on(k => { if (['master', 'fx', 'music', 'menu'].includes(k) || !k) this.volume() }) }
  }
  wake() { if (this.robot) return; if (!this.ctx) { try { this.start(new AudioContext({ latencyHint: 'interactive' })) } catch { this.robot = true; return } } if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}) }
  start(c) {
    this.ctx = c; const G = (g, to) => { const n = c.createGain(); n.gain.value = g; if (to) n.connect(to); return n }, F = (type, f, to, o = {}) => { const n = c.createBiquadFilter(); n.type = type; n.frequency.value = f; for (const k in o) n[k].value = o[k]; n.connect(to); return n }
    const end = c.createDynamicsCompressor(); Object.entries({ threshold: -9, knee: 8, ratio: 10, attack: .002, release: .16 }).forEach(([k, v]) => end[k].value = v); end.connect(c.destination); this.main = G(1, end); this.dull = F('lowpass', 20000, this.main, { Q: .4 }); this.world = G(1, this.dull); this.dip = G(1, this.world); this.beds = G(1, this.dip); this.own = G(1, this.world); this.marks = G(1, this.main); this.pages = G(1, this.main)
    this.echo = {}; for (const [k, f] of [['room', room], ['street', street], ['open', open]]) { const d = f(c.sampleRate), b = c.createBuffer(2, d[0].length, c.sampleRate); d.forEach((x, i) => b.copyToChannel(x, i)); const v = c.createConvolver(); v.normalize = false; v.buffer = b; v.connect(this.world); this.echo[k] = F('highpass', k === 'open' ? 170 : 120, F('highshelf', 3800, v, { gain: k === 'open' ? -7 : -4 }), { Q: .5 }) }
    this.tune = G(1, this.main); this.duck = G(1, this.tune); this.volume(); this.scene = null; this.tunes = {}; if (this.want) this.music(this.want)
  }
  volume() { if (!this.ctx) return; const s = settings, t = this.ctx.currentTime, q = v => v * v; this.main.gain.setTargetAtTime(this.robot && !this.test ? 0 : q(s.master) * 1.2, t, .03); this.world.gain.setTargetAtTime(this.held ? 0 : q(s.fx) * 1.1, t, .06); this.marks.gain.setTargetAtTime(q(s.fx), t, .03); this.pages.gain.setTargetAtTime(q(s.menu), t, .03); this.tune.gain.setTargetAtTime(q(s.music) * (this.held ? .7 : 1), t, .2) }
  // One recording. at: seconds from now. pan -1..1. cut: everything above is taken off. wet: how much goes into the echo of the place
  play(k, { g = 1, rate = 1, at = 0, pan = 0, cut = 0, wet = 0, to = this.dip, top = 0, take = -1, long = 0 } = {}) {
    const L = this.b[k], c = this.ctx; if (!L || !c || g < .003 || this.live > 46 && g < .2) return null; const n = L.length; let i = take; if (i < 0) { i = Math.floor(Math.random() * n); if (n > 1 && i === this.last[k]) i = (i + 1) % n; this.last[k] = i }
    const s = c.createBufferSource(), v = c.createGain(), t = c.currentTime + at; s.buffer = L[i % n]; s.playbackRate.value = rate; let x = s; if (cut && cut < 15000) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cut; f.Q.value = .3; x.connect(f); x = f } if (top) { const f = c.createBiquadFilter(); f.type = 'highshelf'; f.frequency.value = 5000; f.gain.value = top; x.connect(f); x = f }
    v.gain.value = g; x.connect(v); if (pan) { const p = c.createStereoPanner(); p.pan.value = clamp(pan, -.92, .92); v.connect(p); p.connect(to) } else v.connect(to); if (wet > .01) for (const e in this.space) { const w = this.space[e] * wet; if (w > .02) { const q = c.createGain(); q.gain.value = w; v.connect(q); q.connect(this.echo[e]) } }
    if (long) { v.gain.setValueAtTime(g, t + long * .5); v.gain.linearRampToValueAtTime(0, t + long); s.start(t, 0, long * rate + .05) } else s.start(t); this.live++; this.peak = Math.max(this.peak || 0, this.live); s.onended = () => { this.live--; v.disconnect() }; return s
  }
  menu(k, g = 1) { if (!this.ctx || !this.b['~move']) return; if (k === 'buy') { this.play('chips', { g: .34 * g, to: this.pages }); this.play('note', { g: .4 * g, at: .1, to: this.pages }); return } if (this.b['~' + k]) this.play('~' + k, { g: (TAP[k] || .3) * g, to: this.pages }) }
  mark(k, g = 1, at = 0) { this.play('~' + k, { g: TAP[k] * g, at, to: this.marks }) }
  // Where it is for your ears: how loud, from which side, how dull, how late
  place(x, y, z, near = 6, pow = 1.2) { const e = this.ear, dx = x - e.x, dy = y - e.y, dz = z - e.z, d = Math.hypot(dx, dy, dz), f = d > .3 ? (dx * e.fx + dz * e.fz) / d : 1, r = d > .3 ? (dx * e.rx + dz * e.rz) / d : 0; return { d, g: 1 / (1 + (d / near) ** pow), pan: r * Math.min(1, d / 2.5) * .85, cut: clamp(17000 * Math.exp(-d / 95) * (f < 0 ? 1 + f * .4 : 1), 420, 17000), late: Math.min(1.1, d / FAR) } }
  // Is there a wall between? Asked rarely, kept for a third of a second
  behind(id, x, y, z) { const w = this.wall.get(id); if (w && this.t - w[0] < .33) return w[1]; const e = this.ear, d = Math.hypot(x - e.x, y - e.y, z - e.z); if (d < 1.5 || d > 160 || this.asked > 4) return w ? w[1] : 0; this.asked++; const h = this.w.ray(e.x, e.y, e.z, (x - e.x) / d, (y - e.y) / d, (z - e.z) / d, d - .5), v = h ? h.mat === 'wood' || h.mat === 'glass' ? .55 : 1 : 0; if (this.wall.size > 200) this.wall.clear(); this.wall.set(id, [this.t, v]); return v }
  at(k, x, y, z, o = {}, id = 0) { const p = this.place(x, y, z, o.near, o.pow), g = (o.g ?? 1) * p.g; if (g < .006) return null; const w = o.wall === false ? 0 : this.behind(id || Math.round(x) * 1000 + Math.round(z), x, y, z); return this.play(k, { ...o, g: g * (1 - .5 * w), pan: p.pan, cut: Math.min(o.cut || 2e4, p.cut * (1 - .74 * w)), at: (o.at || 0) + (p.d > 25 ? p.late : 0), wet: (o.wet ?? .25) * (1 + w * .5) }) }
  once(k, gap) { const w = this.count[k] ?? -99; if (this.t - w < gap) return false; this.count[k] = this.t; return true }

  // ---- A shot ----
  shot(id, x, y, z, mine, hush, who) {
    const S = sayOf(id), v = 1 + (Math.random() - .5) * .03, kind = GUNS[id]?.kind, small = kind === 'pistol' || kind === 'smg'
    if (mine) {
      this.run = this.t - (this.shotT ?? -9) < .22 ? (this.run || 0) + 1 : 0; this.shotT = this.t; const n = Math.min(1, this.run / 14); this.duckAll(hush ? .25 : .55)
      // Your own gun is one finished sound (shots.js) and one echo that starts again with every shot.
      const set = this.own3?.shot[hush ? small ? 'small-' : 'big-' : id]; if (!set) this.play(S.a[0], { g: .68 * S.a[2], rate: S.a[1] * v, to: this.own, wet: .36 }); else { this.voice(set, { g: (hush ? .8 : 1) * (1 - .1 * n), rate: v, key: id }); this.roll(sizeOf(heavy(kind)), hush ? .07 : .42) }
      return
    }
    const p = this.place(x, y, z, hush ? 5 : small ? 13 : 18, 1.32); if (p.g < .012) return; const w = this.behind(who, x, y, z), g = p.g * (1 - .42 * w) * (hush ? .7 : 1.05), cut = p.cut * (1 - .7 * w), t = p.d > 12 ? p.late : 0
    this.play(hush ? small ? 'hushp' : 'hush9' : S.a[0], { g: g * S.a[2], rate: S.a[1] * v, pan: p.pan, cut, at: t, wet: hush ? .25 : .5 + Math.min(1.1, p.d / 90) }); if (hush) return
    if (p.d < 130 && this.live < 34) this.play(S.b[0], { g: g * S.b[2] * 1.2, rate: S.b[1] * v, pan: p.pan * .8, cut: Math.min(cut, 2400), at: t + .004, wet: .3 }); if (p.d < 45) this.play('thump', { g: g * S.t[1] * .5, rate: S.t[0] * v, pan: p.pan * .5, at: t })
  }
  voice(set, { g, rate, key }) { const c = this.ctx, s = c.createBufferSource(), v = c.createGain(), n = set.length; let i = Math.floor(Math.random() * n); if (i === this.last[key]) i = (i + 1) % n; this.last[key] = i; s.buffer = set[i]; s.playbackRate.value = rate; v.gain.value = g; s.connect(v); v.connect(this.own); s.start(); this.live++; s.onended = () => { this.live--; v.disconnect() } }
  roll(size, g) {
    const c = this.ctx, t = c.currentTime; for (const v of this.rolling || []) { v.gain.cancelScheduledValues(t); v.gain.setTargetAtTime(0, t, .035) } this.rolling = []
    for (const p in this.space) { const w = this.space[p] * g * (p === 'room' ? 1.7 : p === 'street' ? 1.35 : 1); if (w < .01) continue; const s = c.createBufferSource(), v = c.createGain(); s.buffer = this.own3.tail[p][size]; s.playbackRate.value = .97 + Math.random() * .06; v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(w, t + .018); s.connect(v); v.connect(this.own); s.start(t); this.live++; s.onended = () => { this.live--; v.disconnect() }; this.rolling.push(v) }
  }
  duckAll(k, t = .16) { const n = this.ctx.currentTime, a = this.dip.gain, m = this.duck.gain; a.cancelScheduledValues(n); a.setTargetAtTime(1 - k, n, .004); a.setTargetAtTime(1, n + .05, t); m.cancelScheduledValues(n); m.setTargetAtTime(1 - k * .5, n, .01); m.setTargetAtTime(1, n + .12, .25) }
  boom(x, y, z, r) {
    const p = this.place(x, y, z, 26, 1.15), w = this.behind(0, x, y, z), at = p.d > 12 ? p.late : 0
    if (p.d > 90) this.play('blastfar', { g: Math.min(1.1, p.g * 3.2), pan: p.pan, cut: p.cut * 1.4, at, wet: .5 }); else { this.play('blast', { g: p.g * 1.15 * (1 - .35 * w), rate: r > 7 ? .86 : 1.06, pan: p.pan * .7, cut: p.cut * (1 - .6 * w), at, wet: .6 }); this.play('boom', { g: p.g * .8 * (1 - .3 * w), pan: p.pan * .7, cut: p.cut, at, wet: .3 }) }
    this.duckAll(clamp(p.g * 1.1, 0, .7), .3); if (p.d < r * 1.3) this.stun = Math.max(this.stun || 0, 1 - p.d / (r * 1.6))
  }

  // ---- What happened ----
  hear(e, me, m) {
    const mine = e.id === me.id, a = e.id !== undefined ? m.byId[e.id] : null, ours = e.squad === me.squad, by = e.by === me.id && !mine, duel = e.a === me.id || e.b === me.id
    const A = (k, o = {}) => a && (mine ? this.play(k, { to: this.own, wet: .12, ...o }) : this.at(k, a.x, a.y + 1, a.z, { near: 4, ...o }, a.id)), P = (k, o = {}) => this.at(k, e.x, e.y, e.z, o), I = (k, o = {}) => this.play(k, { to: this.own, ...o })
    switch (e.type) {
      case 'shot': { const g = a?.guns?.[a.slot]; this.shot(e.gun, e.x ?? a.x, e.y ?? a.y + 1.4, e.z ?? a.z, mine, e.sup ?? !!(g && statsOf(g.id, g.rarity).sup), e.id); break }
      case 'impact': {
        if (e.mat !== 'flesh' && this.once('i' + mine, .03)) P(HITS[e.mat] || 'inwall', { g: .5, near: 5, wet: .2, rate: .94 + Math.random() * .12 }); if (mine) break
        const q = this.ear, t = (q.x - e.x) * e.dx + (q.y - e.y) * e.dy + (q.z - e.z) * e.dz; if (t > 2 || !Number.isFinite(t)) break // a round that went by your head cracks
        const X = e.x + e.dx * t - q.x, Y = e.y + e.dy * t - q.y, Z = e.z + e.dz * t - q.z, o = Math.hypot(X, Y, Z); if (o < 3.2 && this.once('crack', .07)) this.play('crack', { g: .62 * (1 - o / 4), rate: .92 + Math.random() * .16, pan: clamp((X * q.rx + Z * q.rz) / 2, -.9, .9), wet: .2 }); break
      }
      case 'hit':
        if (by) { if (this.once('mark', .035)) { this.mark(e.head ? 'head' : 'hit', e.armor && !e.head ? .8 : 1); this.play(e.armor && !e.head ? 'plate' : e.head ? 'skull' : 'meat', { g: e.head ? .5 : .34, rate: (e.head ? 1 : 1.15) + Math.random() * .1, to: this.marks }) } }
        else if (mine) { if (e.gun === 'storm' || !this.once('hurt', .06)) break; I(e.armor ? 'plate' : 'meat', { g: e.armor ? .6 : .75, rate: e.armor ? 1.12 : .9 + Math.random() * .1 }); if (!e.armor && this.once('grunt', .8)) I('hurt', { g: .4 }) } else if (this.once('flesh', .08)) A('flesh', { g: .4 }); break
      case 'break': if (by) this.mark('crack'); else if (mine) { I('plate', { g: .85, rate: .82 }); I('glass', { g: .22, rate: .7, cut: 2600 }) } break
      case 'down': if (by) this.mark('down'); A('fall', { g: .85, near: 6 }); break
      case 'kill': if (by) { this.mark('kill', 1, .02); this.play('thump', { g: .7, rate: .62, to: this.marks }) } if (!mine) A('flop', { g: .7, near: 6 }); break
      case 'reload': { const t = e.time || 2, k = GUNS[e.gun]?.kind, o = { g: mine ? .52 : .7, near: 3 }; if (k === 'shotgun') { A('shellin', { ...o, at: t * .3 }); if (e.empty) A('pumpfwd', { ...o, at: t * .8 }) } else { A('cloth', { ...o, g: .3 }); A('magout', { ...o, at: t * .2 }); A('magin', { ...o, at: t * .6 }); if (e.empty) A(k === 'pistol' ? 'slide' : 'bolt', { ...o, at: t * .82 }) } break }
      case 'shell': { const k = GUNS[e.gun]?.kind, soft = ['grass', 'dirt', 'sand'].includes(this.under); if (mine) I(k === 'shotgun' ? 'hull' : 'brass', { g: soft ? .1 : .3, at: .34 + Math.random() * .1, pan: .4, rate: .9 + Math.random() * .2, wet: .15 }); if (k === 'shotgun') { A('pumpback', { g: .55, at: .24 }); A('pumpfwd', { g: .6, at: .38 }) } else if (k === 'sniper') A('bolt', { g: .55, at: .42, rate: .92 }); break }
      case 'dry': A('dry', { g: .6 }); break
      case 'swap': if (mine || this.once('swap', .3)) { A('sling', { g: .5 }); A('gear', { g: .3, at: .08 }) } break
      case 'plateStart': A('velcro', { g: .2, cut: 3800 }); A('rustle', { g: .5, at: .3 }); break
      case 'plate': A('plate', { g: .62 }); A('latch', { g: .3, at: .07 }); break
      case 'pin': A('pin', { g: .7 }); break
      case 'throw': A('swish', { g: .5 }); break
      case 'bounce': P(['grass', 'sand', 'dirt'].includes(e.mat) ? 'insoft' : 'clink', { g: clamp(e.v / 7, .15, .8), near: 5 }); break
      case 'smoke': P('rush', { g: .5, near: 6, long: 2.4, cut: 5000 }); break
      case 'boom': this.boom(e.x, e.y, e.z, e.r || 7); break
      case 'melee': A('swish', { g: .7, rate: .86 }); break
      case 'knock': P(HITS[e.mat] || 'inwall', { g: .7, rate: .75, near: 5 }); if (e.mat === 'flesh') P('meat', { g: .8, near: 6 }); break
      case 'step': {
        const s = STEP[e.mat] || STEP.dirt, soft = e.soft ? .3 : e.run ? 1 : .6; if (mine) { this.under = e.mat; I(s[0], { g: s[1] * soft * .5, rate: s[2] * (.95 + Math.random() * .1), wet: .16, pan: this.foot = -(this.foot || .1) }); if (e.run) I('gear', { g: .1, rate: .95 + Math.random() * .1 }); break }
        const foe = a.squad !== me.squad, d = Math.hypot(a.x - this.ear.x, a.z - this.ear.z); if (d < (foe ? 42 : 20)) this.at(s[0], a.x, a.y + .1, a.z, { g: s[1] * soft * (foe ? 1.9 : .8), rate: s[2] * (.93 + Math.random() * .1), near: foe ? 7 : 4, pow: 1.5, wet: .2 }, a.id); break
      }
      case 'jump': A('gear', { g: .3 }); A('cloth', { g: .3 }); break
      case 'land': A('drop', { g: clamp((e.v || 4) / 12, .2, .9) }); if (mine) I((STEP[this.under] || STEP.dirt)[0], { g: .4, rate: .8 }); if (e.chute) A('flag', { g: .5, at: .1 }); break
      case 'slide': A('cloth', { g: .6, rate: .8 }); A('gravel', { g: .4, rate: .7, at: .06 }); break
      case 'mantle': A('gear', { g: .5 }); A('rustle', { g: .4 }); A('drop', { g: .35, at: .34 }); break
      case 'chute': if (mine || this.once('chute', .15)) A('chute', { g: mine ? .8 : .7, near: 10 }); break
      case 'jumped': if (mine) { I('swish', { g: .5, rate: .7 }); I('cloth', { g: .5 }) } break
      case 'enter': A('open', { g: .5, rate: 1.1 }); A('crash', { g: .6, at: .3 }); break
      case 'leave': A('crash', { g: .6 }); break
      case 'crash': P('crash', { g: clamp(e.speed / 9, .3, 1.3), near: 12, rate: .9 }); P('inmetal', { g: clamp(e.speed / 12, .2, .8), near: 10, rate: .6 }); if (e.speed > 9) P('glass', { g: .4, near: 9 }); break
      case 'pane': P('glass', { g: .8, near: 9 }); break
      case 'pickup': if (mine) { const k = e.kind; if (k === 'gun') { I('sling', { g: .55 }); I('bolt', { g: .34, at: .1 }); if (e.up) this.mark('step', .7, .12) } else if (k === 'ammo') I('shellin', { g: .4 }); else if (k === 'plate') I('plate', { g: .3, rate: 1.3 }); else if (k === 'cash') { I('note', { g: .6 }); I('rustle', { g: .16 }) } else I('gear', { g: .45 }) } break
      case 'cash': if (mine && e.n > 0 && this.once('cash', .3)) I('note', { g: .4, at: .05 }); break
      case 'crate': P('latch', { g: .8, near: 6 }); P('latch', { g: .6, near: 6, at: .09, rate: 1.1 }); P('push', { g: .3, near: 5, at: .14, rate: 1.2 }); if (e.tier > 2 && mine) this.mark('step', .8, .3); break
      case 'door': P(e.open ? 'push' : 'bang', { g: .7, near: 6 }); P('latch', { g: .5, near: 5 }); break
      case 'buy': if (mine) { this.play('chips', { g: .5, to: this.marks }); this.play('notes', { g: .3, at: .08, to: this.marks }); this.mark('done', .7, .2) } break
      case 'contract': if (!ours) break; if (e.done) { this.mark('done'); this.play('notes', { g: .4, at: .22, to: this.marks }) } else if (e.failed) this.mark('no'); else { this.play('shutter', { g: .34, to: this.marks }); this.mark('step', .9, .1) } break
      case 'contractStep': if (ours) this.mark('step'); break
      case 'ping': if (ours && !mine) this.mark('ping', .8); break
      case 'teach': if (mine) this.mark('teach'); break
      case 'zone': this.mark('warn', e.moving ? 1 : .6); if (e.moving) this.play('far', { g: .5, cut: 1800, at: .2, pan: .3 }); break
      case 'salt': if (mine && this.once('salt', 1.1)) I('breath', { g: .28 }); break
      case 'doorOpen': if (me.state === 'plane') { I('push', { g: .8, rate: .7 }); this.mark('step') } break
      case 'drop': this.at('rumble', e.x, 120, e.z, { g: .7, near: 120, wall: false }); break
      case 'dropLand': P('blastfar', { g: .3, near: 40 }); P('crash', { g: 1, near: 25, rate: .6 }); break
      case 'strike': this.mark('ping'); this.at('far', e.x, e.y + 60, e.z, { g: .4, near: 80, rate: 1.3, wall: false }); break
      case 'shop': if (mine) { I('open', { g: .34, rate: .9, cut: 3600 }); I('rustle', { g: .3, at: .05 }) } break
      case 'allOut': this.mark('step', .7); break // everybody has left the plane: the match is on
      case 'burning': P('rush', { g: 1.5, near: 14, long: 2.6, rate: .7, cut: 3200 }); if (me.vehicle === e.v) { this.mark('warn'); this.mark('warn', .8, .5) } break
      case 'regen': if (mine) I('breath', { g: .2, rate: .9 }); break
      case 'chat': if (ours && !mine && settings.chat) this.play('click', { g: .13, to: this.marks, cut: 3200 }); break
      case 'win': if (e.squad === me.squad) { this.mark('done'); this.mark('kill', .8, .16) } break
      case 'duel': if (duel) this.mark('warn'); break
      case 'duelGo': if (duel) this.mark('done'); break
      case 'duelEnd': if (e.winner === me.id) this.mark('done'); break
      case 'back': if (mine) this.mark('done'); break
      case 'revive': if (mine || e.by === me.id) this.mark('done', .8); break
      case 'squadOut': if (!ours && this.once('out', 1)) this.mark('teach'); break
    }
  }
  // ---- Once a picture ----
  update(me, m, events = [], dt = 1 / 60) {
    if (!this.ctx || !this.b.shot || this.robot && !this.test) return; this.t += dt; this.asked = 0; this.w = m.world || live.world; if (this.m !== m) { this.m = m; this.wall.clear(); this.count = {} } const v = m.eyes?.(me) || me, f = this.ear ||= {}
    f.x = v.x; f.y = v.y + (v.eye || 1.6); f.z = v.z; f.fx = Math.sin(v.yaw); f.fz = Math.cos(v.yaw); f.rx = -f.fz; f.rz = f.fx; for (let i = 0; i < events.length; i++) this.hear(events[i], me, m); if ((this.slow = (this.slow || 0) - dt) <= 0) { this.slow = .16; this.around(me, m) }
  }
  // Wind, sea, storm, plane, engines, your own heart: six times a second is enough, the values glide
  loop(k, buf) { let L = this.bed[k]; if (!L) { const c = this.ctx, b = this.b[buf]?.[0]; if (!b) return null; const s = c.createBufferSource(), f = c.createBiquadFilter(), p = c.createStereoPanner(), g = c.createGain(), J = this.J[buf]; s.buffer = b; s.loop = true; if (J) { s.loopStart = .1; s.loopEnd = .1 + J[0][2] } f.type = 'lowpass'; f.frequency.value = 16000; f.Q.value = .3; g.gain.value = 0; s.connect(f); f.connect(p); p.connect(g); g.connect(this.beds); s.start(c.currentTime, J ? .1 + Math.random() * J[0][2] : 0); L = this.bed[k] = { s, f, p, g, idle: 0 } } return L }
  set(k, g, { rate = 1, cut = 16000, pan = 0, buf = k, glide = .25 } = {}) {
    if (g < .004 && !this.bed[k]) return; const L = this.loop(k, buf), t = this.ctx.currentTime; if (!L) return; if (g < .004) { if (++L.idle > 25) { L.s.stop(); L.g.disconnect(); delete this.bed[k]; return } g = 0 } else L.idle = 0
    L.g.gain.setTargetAtTime(g, t, glide); L.s.playbackRate.setTargetAtTime(rate, t, glide * .7); L.f.frequency.setTargetAtTime(cut, t, glide); L.p.pan.setTargetAtTime(clamp(pan, -.9, .9), t, glide)
  }
  around(me, m) {
    const w = this.w, e = this.ear, t = this.ctx.currentTime, plane = me.state === 'plane', air = plane || me.state === 'fall' || me.state === 'chute', fall = air && !plane, side = (x, z, d) => ((x - e.x) * e.rx + (z - e.z) * e.rz) / (d || 1) * .8; this.in = (this.in ?? 0) + ((!air && w.ray(e.x, e.y, e.z, 0, 1, 0, 14) ? 1 : 0) - (this.in ?? 0)) * .45
    if ((this.look = (this.look || 0) + 1) % 4 === 1) { // the shape of the place: walls around you, water within 120 m
      let n = 0, sea = 0, sx = 0, sz = 0; if (!air) for (let i = 0; i < 6; i++) if (w.ray(e.x, e.y + .6, e.z, Math.sin(i * 1.047), 0, Math.cos(i * 1.047), 26)) n++; this.walls = n / 6
      for (let i = 0; i < 10; i++) { const s = Math.sin(i * .6283), c = Math.cos(i * .6283); for (const [r, k] of [[22, 1], [60, .5], [120, .22]]) if (w.height(e.x + s * r, e.z + c * r) < w.water) { sea += k; sx += s * k; sz += c * k } } this.sea = clamp(sea / 6, 0, 1); this.seaPan = sea ? (sx * e.rx + sz * e.rz) / sea : 0
    }
    const S = this.space, I = this.in, W = this.walls || 0, out = 1 - I * .72, dark = 1 - I * .8, high = clamp((e.y - w.water) / 60, 0, 1); S.room = I * .55; S.street = (1 - I) * W * .8; S.open = (1 - I) * (1 - W * .75) * .7
    this.set('sea', LOOPS.sea * (this.sea || 0) * out * (air ? .15 : 1), { cut: 9000 * dark, pan: (this.seaPan || 0) * .7 }); this.set('wind', plane ? 0 : LOOPS.wind * (.45 + high * .55) * out, { cut: 7000 * dark + 300, rate: .94 + high * .1 })
    const z = m.zone, dx = e.x - z.x, dz = e.z - z.z, q = Math.hypot(dx, dz) || 1, to = z.r - q, storm = plane || me.state === 'duel' ? 0 : to < 0 ? 1 : clamp(1 - to / 110, 0, 1) ** 2 * .6; this.set('gale', LOOPS.gale * storm * (1 - I * .5), { cut: (to < 0 ? 6500 : 2600) * (1 - I * .6), rate: .86, pan: to < 0 ? 0 : (dx * e.rx + dz * e.rz) / q * .7 })
    const V = Math.hypot(me.vx || 0, me.vy || 0, me.vz || 0), P = m.plane, pd = Math.hypot(P.x - e.x, P.y - e.y, P.z - e.z); this.set('rush', fall ? clamp(V / 46, .12, 1.1) * LOOPS.rush : plane && P.open ? .28 : 0, { rate: fall ? .7 + V / 90 : 1, cut: fall ? 2500 + V * 160 : 3000, glide: .18 })
    this.set('plane', P.gone ? 0 : plane ? LOOPS.plane * .62 : LOOPS.plane * .9 / (1 + (pd / 45) ** 1.5), { cut: plane ? P.open ? 5200 : 2600 : clamp(9000 - pd * 26, 500, 9000), pan: plane ? 0 : side(P.x, P.z, pd), rate: plane ? 1 : 1.03 }); if (me.state === 'chute' && this.once('flap', 1.5 + Math.random())) this.play('flag', { g: .16, rate: .8, to: this.own, cut: 3000 })
    // The three nearest cars that run, and the nearest that burns
    const C = m.combat?.vehicles || [], L = [], seen = new Set(); let fire = 1e9, F = null, hot = 1; for (const c of C) { const d = Math.hypot(c.x - e.x, c.z - e.z); if (c.fire > 0 && d < fire) { fire = d; F = c; hot = 3 + (6 - Math.min(6, c.fire)) * .55 /* it grows until the car goes up */ } if (c.hp <= 0) { if (d < fire) { fire = d; F = c; hot = 1 } } else if (d < 130 && (c.seats?.some(s => s) || Math.abs(c.u) > 1)) L.push([d, c]) } L.sort((a, b) => a[0] - b[0])
    for (const [d, c] of L.slice(0, 3)) { const k = 'car' + c.id, s = Math.abs(c.u) / CARS[c.kind].top, gas = Math.abs(c.gas || 0), gear = s * 3.6 % 1 * .5 + Math.min(1, s * 1.4) * .42, inside = d < 2.6; seen.add(k); this.set(k, (inside ? .5 : .85 / (1 + (d / 13) ** 1.4)) * (.55 + gas * .45), { buf: c.kind, rate: .62 + gear * 1.25, cut: inside ? 2600 : clamp((1200 + gas * 4200) * Math.exp(-d / 80), 350, 6000), pan: inside ? 0 : side(c.x, c.z, d), glide: .1 }); if (Math.abs(c.slip || 0) > .55 && this.once('ty' + c.id, 1.4)) this.at('tyres', c.x, c.y, c.z, { g: .4, near: 10, long: 1.1 }) }
    for (const k in this.bed) if (k.startsWith('car') && !seen.has(k)) this.set(k, 0, { glide: .15 }); this.set('fire', F && fire < 60 ? LOOPS.fire / (1 + (fire / 7) ** 1.5) * hot : 0, { pan: F ? side(F.x, F.z, fire) : 0, cut: hot > 1 ? 14000 : 6000 }); if (storm > .5 && this.once('roll', 9 + Math.random() * 8)) this.play('far', { g: .3 * storm, cut: 1500, pan: Math.random() - .5 })
    // Your own body: a near blast, water, wounds make everything dull for a while. No ringing.
    this.stun = Math.max(0, (this.stun || 0) - .1); const hp = me.hp ?? 100, down = me.state === 'down', low = me.state === 'alive' && hp < 40; this.dull.frequency.setTargetAtTime(e.y < w.water ? 480 : down ? 950 : this.stun > .05 ? 700 + (1 - this.stun) * 5000 : low ? 3800 + hp * 130 : 20000, t, .12); if ((low || down) && this.once('heart', .62 + hp * .008)) this.play('heart', { g: .5 * (1 - Math.min(hp, 45) / 60), to: this.marks })
    if (m.state === 'over') { this.end ||= m.result?.(me.id)?.place === 1 ? 'won' : 'lost'; this.music(this.end) } else { this.end = null; const left = m.squadsLeft ?? 12, late = (z.phase ?? 0) >= (m.circles?.length || 7) - 2, d = m.duel && (m.duel.a === me.id || m.duel.b === me.id); this.music(d || left <= 2 ? 'fight' : left <= 4 || late ? 'tense' : null) }
  }
  // ---- Music: the title, the last circles, the end. Two layers of the same bars, so tense grows into fight without a break ----
  music(k) {
    this.want = k; if (!this.ctx || !this.mj || k === this.scene) return; const pair = x => x === 'tense' || x === 'fight', both = pair(k) && pair(this.scene), t = this.ctx.currentTime, end = k === 'won' || k === 'lost'; this.scene = k; if (both) { this.mix(k); return }
    for (const n in this.tunes) { const T = this.tunes[n], s = end ? .12 : .8; T.g.gain.cancelScheduledValues(t); T.g.gain.setTargetAtTime(0, t, s); T.s.stop(t + s * 6) } this.tunes = {}; if (!k) return; const list = pair(k) ? ['tense', 'fight'] : [k]
    Promise.all(list.map(n => this.decode(n))).then(bs => { const now = this.scene; if (!(now === k || pair(k) && pair(now)) || this.tunes[list[0]]) return; const c = this.ctx, T = c.currentTime + .06; list.forEach((n, i) => { const s = c.createBufferSource(), g = c.createGain(), one = n === 'won' || n === 'lost'; s.buffer = bs[i]; s.playbackRate.value = .944; if (!one) { s.loop = true; s.loopStart = this.mj.lead; s.loopEnd = this.mj.lead + this.mj[n][2] } g.gain.value = one ? .62 : 0; s.connect(g); g.connect(this.duck); s.start(T, one ? 0 : this.mj.lead); this.tunes[n] = { s, g } }); if (pair(k)) this.mix(now); else if (k === 'menu') this.tunes.menu.g.gain.setTargetAtTime(.5, T, 1.2) }).catch(() => {})
  }
  mix(k) { const t = this.ctx.currentTime; this.tunes.tense?.g.gain.setTargetAtTime(k === 'tense' ? .3 : .2, t, 1.6); this.tunes.fight?.g.gain.setTargetAtTime(k === 'fight' ? .36 : 0, t, 1.2) }
  decode(n) { return (this.tuned ||= {})[n] ||= this.off.decodeAudioData(this.mb.slice(this.mj[n][0], this.mj[n][0] + this.mj[n][1])) }
  // Pages: the world falls silent when you pause, the title has its music, the last page keeps the theme of how it ended
  beat() { if (!this.ctx) return; const p = live.ui?.page, held = QUIET.includes(p) || document.hidden; if (held !== this.held) { this.held = held; this.volume() } if (p === 'title' || !live.match && p && p !== 'load' && p !== 'hud') this.music('menu') }
}
