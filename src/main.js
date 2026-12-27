import { live } from './ui/live.js'
import * as THREE from 'three'
import { Events } from './core/events.js'
import { makeWorld } from './world/index.js'
import { Match } from './match/index.js'
import { Env } from './gfx/env/index.js'
import { GunView } from './gfx/gun/index.js'
import { People } from './gfx/people/index.js'
import { Ui } from './ui/index.js'
import { Things } from './ui/things.js'
import { Input } from './ui/input.js'
import { Sound } from './ui/sound.js'
import { Pace } from './ui/pace.js'
import { settings, on as onSetting } from './ui/settings.js'
const STEP = 1 / 60, q = new URLSearchParams(location.search)
const canvas = document.getElementById('view'), events = new Events()
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(75, 1, .05, 2500)
const G = window.G = { renderer, scene, camera, events, match: null, kept: null, paused: true }
const ui = G.ui = new Ui(document.getElementById('ui')), input = G.input = new Input(canvas), sound = G.sound = new Sound()
const seed = +(q.get('seed') || 1), world = G.world = makeWorld({ seed, size: 640 })
const views = [G.env = new Env(renderer, scene, camera, world), G.gun = new GunView(renderer, scene, camera, world), G.people = new People(renderer, scene, camera, world), G.things = new Things(renderer, scene, camera, world)]
G.gun.people = G.people // flashes come out of the guns other people hold
function resize() { const w = innerWidth, h = innerHeight; camera.aspect = w / h; camera.updateProjectionMatrix(); G.env.resize(w, h) }
addEventListener('resize', resize)
// The graphics chip can be taken away (sleep, a driver starting again): keep the match, load the page afresh, Continue is waiting. Not twice within half a minute.
canvas.addEventListener('webglcontextlost', e => {
  e.preventDefault(); renderer.setAnimationLoop(null); G.paused = true; ui.store()
  const k = 'saltline.lost', was = +sessionStorage.getItem(k) || 0; sessionStorage.setItem(k, Date.now()); if (Date.now() - was > 30000) setTimeout(() => location.reload(), 700)
})
// Settings that change the picture. The field of view is said as people know it (left to right on a 16:9 screen), the camera wants it from top to bottom.
const apply = () => { G.gun.fov = 360 / Math.PI * Math.atan(Math.tan(settings.fov * Math.PI / 360) * 9 / 16); if (G.env.name !== settings.preset) G.env.preset(settings.preset) }
apply(); onSetting(apply)
// How many pictures a second, evenly, also where something outside (the Steam Deck's own limiter) holds pictures back
const pace = G.pace = new Pace({ out: true }); window.deck?.onScreen?.(s => pace.told(s.hz, s.limit)); window.deck?.onUpdate?.(u => { const was = live.fresh?.ready; live.fresh = u; if (!!u?.ready !== !!was && ui.page === 'title') ui.redraw() }); ui.gives = n => pace.gives(n)
const me = () => G.match.byId[1] // you are always number 1, also when a test lets a bot play for you
G.start = data => { G.kept = null; events.drain(); G.match = data ? Match.load(world, data, events) : new Match({ seed: seed + Math.floor(performance.now()), world, events, level: settings.level }); left = 0; G.paused = false; ui.show('hud') }
G.pause = on => { G.paused = on; ui.show(on ? 'pause' : 'hud') }
ui.on('play', () => G.start()); ui.on('resume', d => { if (d) return G.start(d); G.match ??= G.kept; G.pause(false) }); ui.on('pause', () => G.pause(true)); ui.on('quit', () => { G.kept = G.match; G.match = null; G.paused = true; G.things.clear() })
let last = 0, left = 0, work = 0
function frame(now) {
  const quiet = !G.match || G.paused; if (!pace.wants(now, settings.limit, { draws: !quiet, busy: Math.max(work, G.env.stats?.gpu || 0), sure: false, late: performance.now() - now, work })) return
  const t0 = performance.now(), real = Math.min(.1, (now - last) / 1000 || 0), dt = quiet ? real : Math.min(.1, pace.even(real)); last = now
  if (G.match) {
    const m = G.match, p = me()
    if (!G.paused) { left += dt; let n = 0; while (left >= STEP && n++ < 4) { if (!G.auto) input.fill(p.cmd, p, STEP); m.step(STEP); left -= STEP } if (n > 4) left = 0 }
    const ev = events.drain(), t = G.paused ? 0 : dt, eyes = m.eyes(p) // after you are out you look through somebody else's eyes
    G.gun.update(t, eyes, m, ev); G.people.update(t, eyes, m, ev); G.things.update(t, eyes, m, ev); G.env.update(t, camera, m); sound.update(p, m, ev, dt); ui.hud(p, m, dt, ev)
  } else { G.env.update(dt, camera, null); sound.update(null, null, [], dt) }
  G.env.render(); work = performance.now() - t0
}
resize()
const done = views.map(() => 0)
await Promise.all([...views.map((v, i) => v.load(k => { done[i] = k; ui.loading?.(done.reduce((a, b) => a + b) / views.length) })), sound.load()])
apply(); G.gun.warm(() => { G.env.warm(); G.env.update(0, camera, null); G.env.render() }) // one real picture with everything in it, so no shader is built in the middle of a fight
ui.show('title'); G.ready = true; renderer.setAnimationLoop(frame)
if (q.has('play')) G.start()
