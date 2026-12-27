// The interface on its own, with the real rules and the real island but plain drawing and simple opponents. For pictures and checks: window.T has everything.
// ?at=seconds plays a match forward to that moment first. Never makes a sound.
import * as THREE from 'three'
import { SHOTS } from './match-scenes.mjs'
import { Events } from '../src/core/events.js'
import { makeWorld } from '../src/world/index.js'
import { MatchCore } from '../src/match/match.js'
import { Combat } from '../src/combat/index.js'
import { parts } from '../tests/match-fakes.js'
import { Ui, keep } from '../src/ui/index.js'
import { Things } from '../src/ui/things.js'
import { Input } from '../src/ui/input.js'
import { live } from '../src/ui/live.js'
import { settings, set } from '../src/ui/settings.js'
import { profile } from '../src/ui/profile.js'
import { pad } from '../src/ui/pad.js'
const Q = new URLSearchParams(location.search), can = document.getElementById('view'), renderer = new THREE.WebGLRenderer({ canvas: can, antialias: true }), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, .05, 2500), events = new Events(), STEP = 1 / 60
const ui = new Ui(document.getElementById('ui')), input = new Input(can), world = makeWorld({ seed: 1, size: 640 }), things = new Things(renderer, scene, camera, world), P = { ...parts, Combat }
renderer.shadowMap.enabled = true; renderer.toneMapping = THREE.ACESFilmicToneMapping
scene.background = new THREE.Color('#9fb2b8'); scene.fog = new THREE.Fog('#9fb2b8', 80, 700); scene.add(new THREE.HemisphereLight('#cfe0ea', '#6b6a55', 1.6)); const sun = new THREE.DirectionalLight('#fff0d8', 3); sun.position.set(60, 90, 40); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); for (const k of ['left', 'bottom']) sun.shadow.camera[k] = -30; for (const k of ['right', 'top']) sun.shadow.camera[k] = 30; sun.shadow.camera.far = 300; scene.add(sun, sun.target)
{ const g = new THREE.PlaneGeometry(700, 700, 350, 350).rotateX(-Math.PI / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, world.height(p.getX(i), p.getZ(i))); g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#76806a', roughness: 1 })); m.receiveShadow = true; scene.add(m); const w = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#33525c', roughness: .3 })); w.position.y = world.water; scene.add(w); const b = new THREE.InstancedMesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshStandardMaterial({ color: '#a39c8c', roughness: .9 }), world.solids.length), o = new THREE.Object3D(); world.solids.forEach((s, i) => { o.position.set(s.x, s.y, s.z); o.rotation.y = s.ry || 0; o.scale.set(s.hx, s.hy, s.hz); o.updateMatrix(); b.setMatrixAt(i, o.matrix) }); b.castShadow = b.receiveShadow = true; b.frustumCulled = false; scene.add(b) }
const size = () => { renderer.setPixelRatio(1); renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix() }; size(); addEventListener('resize', size)
const T = window.T = { ui, input, live, things, renderer, scene, camera, world, events, settings, set, profile, pad, keep, THREE, S: SHOTS, m: null, run: true, costs: [], step: 1 }
T.start = (seed = 5, data = null) => { T.m = data ? MatchCore.load(world, data, events, P) : new MatchCore({ seed, world, events, parts: P, level: settings.level }); T.m.byId[1].bot = true; ui.show('hud'); return T.m }
T.to = t => { while (T.m.time < t && T.m.state !== 'over') { T.m.step(STEP); if (events.list.length > 300) events.drain() } events.drain() }
ui.on('play', () => T.start(5 + Math.floor(performance.now()))).on('resume', d => d ? T.start(0, d) : ui.show('hud')).on('pause', () => ui.show('pause')).on('quit', () => { T.m = null })
let was = performance.now(); live.costs = T.costs
const frame = now => {
  const dt = Math.min(.05, (now - was) / 1000); was = now; const m = T.m
  if (m) { const me = m.byId[1]; if (T.run && ['hud', 'buy', 'map', 'over'].includes(ui.page)) { if (!me.bot) input.fill(me.cmd, me, STEP); m.step(STEP) } const ev = events.drain(), a = m.eyes(me); camera.position.set(a.x, a.y + (a.eye || 1.6), a.z); camera.rotation.set(a.pitch, a.yaw + Math.PI, 0, 'YXZ'); sun.position.set(a.x + 60, a.y + 90, a.z + 40); sun.target.position.set(a.x, a.y, a.z); camera.updateMatrixWorld(); things.update(dt, me, m, ev); ui.hud(me, m, dt, ev) } else { things.clear(); live.stage?.update?.(dt) }
  renderer.render(scene, camera)
}
;(async () => { try { await (await import('../src/gfx/gun/models.js')).theStore(renderer); } catch (e) { console.log('no guns yet', e.message) } await things.load(k => ui.loading(k)); await document.fonts.ready; if (Q.has('at')) { T.start(+(Q.get('seed') || 5)); T.to(+Q.get('at')) } else await ui.show('title'); renderer.setAnimationLoop(frame); T.ready = true })()
