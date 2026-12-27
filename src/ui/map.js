// The island as a sea chart: painted once from the world's own heights, roads and houses, then used by the small map and the big one. North is up (-z), right is +x.
import { live } from './live.js'
import { settings } from './settings.js'
import { pad, stick, B } from './pad.js'
import { clock } from './words.js'
import { TONE } from './look.js'
import { profile } from './profile.js'
const PX = 1408, COL = { sand: [196, 184, 146], grass: [118, 134, 102], dirt: [146, 132, 104], asphalt: [112, 118, 116], concrete: [138, 142, 136], rock: [126, 128, 120] }
export const chart = { can: null, H: 330, px: PX, at: 0, world: null }
export const cu = x => (x + chart.H) / (2 * chart.H)
// A generator, so that the loading page keeps moving: one strip of the island each time.
export function* paint(w) {
  const H = chart.H = w.size / 2 * 1.03, N = 704, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), im = g.createImageData(N, N), D = im.data, cell = 2 * H / N, h = new Float32Array(N * N)
  for (let j = 0; j < N; j++) { const z = -H + (j + .5) * cell; for (let i = 0; i < N; i++) h[j * N + i] = w.height(-H + (i + .5) * cell, z); if (j % 44 === 43) yield j / N * .8 }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const o = j * N + i, y = h[o], d = y - w.water, a = h[j * N + Math.min(N - 1, i + 1)] - h[j * N + Math.max(0, i - 1)], b = h[Math.min(N - 1, j + 1) * N + i] - h[Math.max(0, j - 1) * N + i], s = Math.max(-.34, Math.min(.34, (a + b) / cell * -.22)); let r, q, u
    if (d < 0) { const k = d > -.6 ? 1 : d > -2 ? .72 : d > -5 ? .42 : d > -10 ? .18 : 0; r = 30 + 44 * k; q = 56 + 62 * k; u = 66 + 56 * k } else { const m = COL[w.ground?.(-H + (i + .5) * cell, -H + (j + .5) * cell)] || COL.grass, l = 1 + s + Math.min(.16, y * .004), line = Math.floor(y / 6) !== Math.floor(h[j * N + Math.min(N - 1, i + 1)] / 6) || Math.floor(y / 6) !== Math.floor(h[Math.min(N - 1, j + 1) * N + i] / 6); const e = line && d > 3 ? .84 : 1; r = m[0] * l * e; q = m[1] * l * e; u = m[2] * l * e }
    const p = o * 4; D[p] = r; D[p + 1] = q; D[p + 2] = u; D[p + 3] = 255
  }
  g.putImageData(im, 0, 0); yield .9; const out = document.createElement('canvas'); out.width = out.height = PX; const q = out.getContext('2d'), k = PX / (2 * H), X = v => (v + H) * k; q.imageSmoothingQuality = 'high'; q.drawImage(c, 0, 0, PX, PX); q.lineCap = q.lineJoin = 'round'
  for (const pass of [0, 1]) for (const r of w.roads || []) { q.strokeStyle = pass ? r.mat === 'asphalt' ? '#dcdccd' : '#c3b48d' : 'rgba(20,28,30,.7)'; q.lineWidth = Math.max(3, r.w * k * .8) + (pass ? 0 : 2.5); q.beginPath(); r.pts.forEach((p, i) => i ? q.lineTo(X(p.x), X(p.z)) : q.moveTo(X(p.x), X(p.z))); q.stroke() }
  for (const b of w.buildings || []) { q.save(); q.translate(X(b.x), X(b.z)); q.rotate(-(b.ry || 0)); q.fillStyle = '#1c2629'; q.strokeStyle = '#e4e6da'; q.lineWidth = 1.4; const a = b.hx * k, d = b.hz * k; q.beginPath(); q.rect(-a, -d, 2 * a, 2 * d); q.fill(); q.stroke(); q.restore() }
  chart.can = out; chart.world = w; yield 1
}
export const paintNow = w => { if (chart.world !== w) for (const _ of paint(w)); return chart.can }

const SQ = '#6fcac3', RED = '#ff7350', SALT = '#eef2ea', INK = '#0b1113'
const SPOTS = [[0, -2.7], [0, 2.7], [1.9, 0], [-1.9, 0], [1.3, -2.1], [-1.3, -2.1], [1.3, 2.1], [-1.3, 2.1], [0, -4.4], [0, 4.4], [1.9, -3.6], [-1.9, -3.6], [1.9, 3.6], [-1.9, 3.6], [0, -6.1], [0, 6.1]]
// Everything that moves on the chart. X, Z turn metres into pixels, k is pixels a metre, u the size of a sign, turn keeps signs upright when the map itself is turned.
export function marks(g, m, me, X, Z, k, u, turn = 0, big = false, names = null) {
  const z = m.zone, brass = TONE[profile.tone], W = g.canvas.width, H = g.canvas.height
  if (z.on || z.phase || z.r < m.world.size * .7) { g.save(); g.beginPath(); g.rect(0, 0, W, H); g.arc(X(z.x), Z(z.z), Math.max(0, z.r * k), 0, 7, true); g.fillStyle = 'rgba(226,234,234,.46)'; g.fill(); g.beginPath(); g.arc(X(z.x), Z(z.z), Math.max(0, z.r * k), 0, 7); g.strokeStyle = SALT; g.lineWidth = u * .14; g.setLineDash([u * .5, u * .5]); g.stroke(); g.restore() }
  if (z.nr > 0 || z.phase < 7) { g.beginPath(); g.arc(X(z.nx), Z(z.nz), z.nr * k, 0, 7); g.strokeStyle = INK; g.lineWidth = u * .34; g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = u * .17; g.stroke() }
  const ahead = m.squads[me.squad].ahead, c = ahead && m.circles[ahead]; if (c) { g.beginPath(); g.arc(X(c.x), Z(c.z), c.r * k, 0, 7); g.strokeStyle = brass; g.lineWidth = u * .14; g.setLineDash([u * .3, u * .3]); g.stroke(); g.setLineDash([]) }
  if (me.state === 'plane' && m.plane) { const p = m.plane, L = m.world.size; g.strokeStyle = SALT; g.lineWidth = u * .16; g.beginPath(); g.moveTo(X(p.x), Z(p.z)); g.lineTo(X(p.x + p.dx * L), Z(p.z + p.dz * L)); g.stroke() }
  names?.()
  const at = (x, zz, f) => { g.save(); g.translate(X(x), Z(zz)); g.rotate(turn); f(); g.restore() }, disc = (r, a, b) => { g.beginPath(); g.arc(0, 0, r, 0, 7); g.fillStyle = a; g.fill(); if (b) { g.strokeStyle = b; g.lineWidth = u * .12; g.stroke() } }, sq = (r, a, b) => { g.fillStyle = a; g.fillRect(-r, -r, 2 * r, 2 * r); if (b) { g.strokeStyle = b; g.lineWidth = u * .12; g.strokeRect(-r, -r, 2 * r, 2 * r) } }
  const word = (t, col, s = .85) => { g.fillStyle = col; g.font = `800 ${u * s}px 'Archivo Variable', sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 0, u * .05) }
  for (const s of m.stations) at(s.x, s.z, () => { sq(u * .52, INK, brass); word('$', brass) })
  for (const o of m.crates) if (o.tier === 4 && !o.open) at(o.x, o.z, () => { g.rotate(Math.PI / 4); sq(u * .45, '#f5ab45', INK) })
  const job = m.contractOf(me.squad); for (const o of m.contracts) if (o.state === 'open') at(o.x, o.z, () => { disc(u * .5, INK, SALT); word('!', SALT) })
  if (job) for (const q of job.goals) if (!q.done) at(q.x, q.z, () => { if (job.kind === 'hunt') { g.beginPath(); g.arc(0, 0, 26 * k, 0, 7); g.fillStyle = 'rgba(255,115,80,.3)'; g.fill(); g.strokeStyle = RED; g.lineWidth = u * .16; g.stroke() } else { disc(u * .58, brass, INK); word('!', INK) } })
  const p = m.pings[me.squad]; if (p && (big || m.time - p.t < 90)) at(p.x, p.z, () => { g.beginPath(); g.moveTo(0, 0); g.lineTo(-u * .48, -u * .9); g.arc(0, -u * .95, u * .5, Math.PI * .95, Math.PI * .05); g.closePath(); g.fillStyle = brass; g.fill(); g.strokeStyle = INK; g.lineWidth = u * .12; g.stroke() })
  m.squadOf(me).forEach((a, i) => { if (a === me && !big) return; if (a.state === 'dead' || a.state === 'duelwait' || a.state === 'duel') return; at(a.x, a.z, () => { if (a === me) { g.rotate(Math.PI - a.yaw); g.beginPath(); g.moveTo(0, -u * .8); g.lineTo(u * .55, u * .6); g.lineTo(0, u * .3); g.lineTo(-u * .55, u * .6); g.closePath(); g.fillStyle = brass; g.fill(); g.strokeStyle = INK; g.lineWidth = u * .14; g.stroke() } else { disc(u * .52, a.state === 'down' ? RED : SQ, INK); word(i + 1, INK, .8) } }) })
}
// The big map. A list to choose from and, for free hands, a cross on the chart: right stick or mouse.
export const MapPage = ({ zone, it, two, head, foot, pic, pk }) => {
  let t = 0, cur = null, sig = ''; const far = (a, o) => Math.round(Math.hypot(a.x - o.x, a.z - o.z)) + ' m'
  // Whoever watches a mate wants to know how far things are from there, not from where they fell
  const eyes = () => live.match.eyes?.(live.me) || live.me
  const places = () => { const m = live.match, a = eyes(), z = m.zone, l = [], k = m.contractOf(live.me.squad), g = k?.goals.find(g => !g.done), s = m.nearest(a, m.stations, s => m.inZone(s.x, s.z)) || m.nearest(a, m.stations, () => true); if (z.nr > 0) l.push({ k: 'zone', pic: 'ring', n: 'Next circle', x: z.nx, z: z.nz }); if (g) l.push({ k: 'job', pic: 'hunt', n: 'Your contract', x: g.x, z: g.z }); if (s) l.push({ k: 'shop', pic: 'station', n: 'Buy station', x: s.x, z: s.z }); for (const p of m.world.pois) l.push({ k: 'p' + m.world.pois.indexOf(p), pic: 'flag', n: p.name, x: p.x, z: p.z }); return l }
  const mark = (ui, p) => { const m = live.match, a = live.me; m.ping(a, { x: p.x, y: m.world.height(p.x, p.z), z: p.z, kind: 'go' }); ui.sound('press'); sig = ''; ui.redraw() }
  return {
    cls: 'solid', over: true,
    html(ui) { const m = live.match, a = eyes(), p = m.pings[live.me.squad], z = m.zone, L = places(); sig = L.length + !!p + z.phase; return `${head('Map', 'Set a mark and your squad goes there with you.')}<div class="body"><div class="chart"><canvas></canvas><canvas></canvas></div><div class="side"><div class="tell" style="padding:.8rem 1.1rem"><b>${z.r <= 0 ? 'The storm is everywhere' : z.moving ? 'The storm is moving' : 'The storm waits'}</b><p class="mute">${z.t > 0 ? clock(z.t) + (z.moving ? ' until it stops' : ' until it moves') : ''}</p></div><div class="scroll">${zone('list', (p ? it('none', pic('flag') + 'Take the mark away') : '') + L.map(q => it(q.k, pic(q.pic) + q.n + `<span class="to mute">${far(a, q)}</span>`)).join(''))}</div></div></div>${foot({ a: 'Set a mark', b: 'Close', more: `<span>${live.device === 'pad' ? pk('R', '') + 'Free cross' : 'Click on the map for a mark'}</span>` })}` },
    ready(ui, el) { const [a, b] = el.querySelectorAll('canvas'), r = a.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1), n = Math.max(200, Math.round(r.width * d)); a.width = a.height = b.width = b.height = n; const g = a.getContext('2d'); g.imageSmoothingQuality = 'high'; if (chart.can) g.drawImage(chart.can, 0, 0, n, n); this.can = b; t = 0 },
    // Every name looks for the free place nearest to its spot: not over another name, a buy station, a contract, or any place where the cross can stand
    names(g, n) {
      const u = n / 52, m = live.match, h = u * 1.6; g.font = `640 ${u * 1.02}px 'Archivo Variable', sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'
      const used = [...m.stations, ...m.contracts.filter(c => c.state === 'open')].map(s => ({ x: cu(s.x) * n, y: cu(s.z) * n, w: u * 1.5, h: u * 1.5 })), over = (a, b) => Math.max(0, (a.w + b.w) / 2 + u * .2 - Math.abs(a.x - b.x)) * Math.max(0, (a.h + b.h) / 2 + u * .2 - Math.abs(a.y - b.y))
      for (const p of [...m.world.pois, { x: m.zone.nx, z: m.zone.nz }]) used.push({ x: cu(p.x) * n, y: cu(p.z) * n, w: u * 3.1, h: u * 3.1 })
      for (const p of m.world.pois) {
        const w = g.measureText(p.name).width + u * .9, X = cu(p.x) * n, Y = cu(p.z) * n; let b = null, best = 1e9
        for (const [dx, dy] of SPOTS) { const q = { x: Math.max(w / 2 + 3, Math.min(n - w / 2 - 3, X + dx * u + Math.sign(dx) * w / 2)), y: Math.max(h, Math.min(n - h, Y + dy * u)), w, h }, e = used.reduce((t, o) => t + over(q, o), 0) * 9 + Math.hypot(q.x - X, q.y - Y); if (e < best) { best = e; b = q } }
        used.push(b); g.fillStyle = 'rgba(11,17,19,.84)'; g.fillRect(b.x - w / 2, b.y - h / 2, w, h); g.fillStyle = SALT; g.fillText(p.name, b.x, b.y + u * .06)
      }
    },
    chosen(ui, k) { cur = null; this.key_ = k; t = 0 },
    press(ui, k) { if (cur) return mark(ui, cur); if (k === 'none') { delete live.match.pings[live.me.squad]; ui.choice = null; return ui.redraw() } const p = places().find(p => p.k === k); if (p) mark(ui, p) },
    point(ui, e) { const c = this.can?.getBoundingClientRect(); if (!c || e.clientX < c.left || e.clientX > c.right || e.clientY < c.top || e.clientY > c.bottom) return; const H = chart.H; mark(ui, { x: (e.clientX - c.left) / c.width * 2 * H - H, z: (e.clientY - c.top) / c.height * 2 * H - H }) },
    tick(ui, dt) {
      const m = live.match, a = live.me; if (!m || !this.can) return; const H = chart.H, r = pad.on ? stick(2) : [0, 0]
      if (r[0] || r[1]) { cur ??= { x: a.x, z: a.z }; const v = 260 * dt; cur.x = Math.max(-H, Math.min(H, cur.x + r[0] * Math.abs(r[0]) * v)); cur.z = Math.max(-H, Math.min(H, cur.z + r[1] * Math.abs(r[1]) * v)); t = 0 }
      const s = places().length + !!m.pings[a.squad] + m.zone.phase; if (s !== sig) { sig = s; return ui.redraw() }
      if ((t -= dt) > 0) return; t = .12; const n = this.can.width, g = this.can.getContext('2d'), k = n / (2 * H), u = n / 46, X = x => (x + H) * k; g.clearRect(0, 0, n, n); marks(g, m, a, X, X, k, u, 0, true, () => this.names(g, n))
      const p = cur || places().find(p => p.k === this.key_); if (p) { const x = X(p.x), y = X(p.z), R = u * 1.25; for (const [c, w] of [[INK, .42], [SALT, .2]]) { g.strokeStyle = c; g.lineWidth = u * w; g.beginPath(); for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.moveTo(x + i * R, y + j * R); g.lineTo(x + i * R * 1.9, y + j * R * 1.9) } g.stroke(); g.strokeRect(x - R, y - R, 2 * R, 2 * R) } }
    },
    close() { cur = null; this.can = null },
  }
}
export { settings, B }
