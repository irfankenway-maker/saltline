// Test page for hands, guns, effects and cars (combat.html). Not part of the game. ?real: the island instead of a small yard. ?play: walk about with mouse and keys.
import * as THREE from 'three'
import { Events } from '../../core/events.js'
import { Rng } from '../../core/rng.js'
import { makeActor } from '../../core/actor.js'
import { Combat, makeGun, GUNS, gunStats } from '../../combat/index.js'
import { makeCar, enter, leave } from '../../combat/cars.js'
import { makeWorld as yard } from '../../stub/world.js'
import { GunView, loadGunModel, light } from './index.js'
import { MODEL, Store } from './models.js'
import { LOOK } from './looks.js'
import { U, fade } from '../env/light.js'
const q = new URLSearchParams(location.search); if (q.has('all')) Store.all = true
const canvas = document.getElementById('view'), events = new Events()
const renderer = new THREE.WebGLRenderer({ canvas, antialias: q.has('aa'), powerPreference: 'high-performance', preserveDrawingBuffer: true }), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(75, 1, .05, 2500)
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .62; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; const real = q.has('real') || q.has('env'); if (!q.has('env')) light.patch = null
const world = real ? (await import('../../world/index.js')).makeWorld({ seed: 1, size: 640 }) : yard()
// ?env: the real island as the game draws it, with its light and its pictures' last steps
const env = q.has('env') ? new (await import('../env/index.js')).Env(renderer, scene, camera, world) : null; if (env) env.preset(q.get('env') || 'deck')
if (!env) { // a sky, a sun, ground and boxes
  const S = new THREE.Scene(), up = new THREE.Mesh(new THREE.SphereGeometry(50, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 p; void main() { p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec3 p; void main() { vec3 d = normalize(p), s = normalize(vec3(-.64, .5, -.585)); float h = max(d.y, 0.); vec3 c = d.y > 0. ? mix(vec3(.75, .82, .9), vec3(.17, .33, .65), pow(h, .5)) : vec3(.16, .14, .11); c += vec3(1.1, .85, .55) * pow(max(dot(d, s), 0.), 18.); gl_FragColor = vec4(c, 1.); }' })); S.add(up)
  const P = new THREE.PMREMGenerator(renderer), t = P.fromScene(S, .02).texture; scene.environment = t; scene.background = t; scene.backgroundBlurriness = .05
  const sun = new THREE.DirectionalLight(0xfff0d8, 3.4); sun.position.set(-64, 50, -58.5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 260 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .03; scene.add(sun, sun.target); scene.userData.sun = sun
  const col = { concrete: 0x8d8a84, brick: 0x7d4a3a, wood: 0x8a6a48, metal: 0x6a7076, sand: 0xb9a57c, dirt: 0x6e5a41, grass: 0x59683a }, N = {}; for (const s of world.solids) if (!s.shell && !s.step) (N[s.mat] ||= []).push(s)
  const box = new THREE.BoxGeometry(1, 1, 1), O = new THREE.Object3D(); for (const k in N) { const m = new THREE.InstancedMesh(box, new THREE.MeshStandardMaterial({ color: col[k] || 0x888888, roughness: .85 }), N[k].length); N[k].forEach((s, i) => { O.position.set(s.x, s.y, s.z); O.rotation.y = s.ry || 0; O.scale.set(s.hx * 2, s.hy * 2, s.hz * 2); O.updateMatrix(); m.setMatrixAt(i, O.matrix) }); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m) }
  const n = 240, size = Math.min(world.size, 640), g = new THREE.PlaneGeometry(size, size, n, n); g.rotateX(-Math.PI / 2); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, world.height(p.getX(i), p.getZ(i))); g.computeVertexNormals(); const gm = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x77704f, roughness: 1 })); gm.receiveShadow = true; scene.add(gm)
}
// Env's two short lights, as lamps for this page's plain surfaces.
const lamps = [0, 1].map(() => { const l = new THREE.PointLight(0xffffff, 0, 0, 2); scene.add(l); return l })
const names = Object.keys(GUNS), squads = [0, 0, 1, 1, 2, 2, 3, 3], A = squads.map((s, i) => { const a = makeActor(i, 'P' + i, s, i > 0); a.state = 'alive'; a.ground = true; a.x = i ? 3 * (i - 4) : 0; a.z = i ? 24 : 0; a.y = world.floorAt(a.x, 50, a.z); a.ammo.rocket = 9; for (const k in a.ammo) a.ammo[k] = 300; a.grenades = 9; a.plates = 9; a.items.smoke = 9; return a }), me = A[0]
me.guns = [makeGun(q.get('gun') || 'kestrel', +(q.get('rarity') || 1)), makeGun('pip', 1)]
const match = { time: 0, actors: A, combat: new Combat(world, A, events, new Rng(5)) }, G = new GunView(renderer, scene, camera, world), say = document.getElementById('say')
// Plain figures to shoot at.
const men = A.slice(1).map(() => { const g = new THREE.Mesh(new THREE.CapsuleGeometry(.24, 1.25, 6, 12), new THREE.MeshStandardMaterial({ color: 0x5a5f4c, roughness: .9 })); g.castShadow = true; scene.add(g); return g })
// ?people: the real people of the game instead of the plain figures.
const folk = q.has('people') ? new (await import('../people/index.js')).People(renderer, scene, camera, world) : null; if (folk) for (const m of men) m.scale.setScalar(0)
const step = (dt = 1 / 60) => { me.cmd.yaw ??= me.yaw; match.combat.step(1 / 60); match.time += 1 / 60 }
const T = window.T = { renderer, events, bases: Object.keys(LOOK), async rawGun(b) { const old = MODEL.kestrel; MODEL.kestrel = { base: b }; try { return await loadGunModel('kestrel', 0) } finally { MODEL.kestrel = old } }, THREE, G, me, A, match, world, scene, camera, renderer, events, names, makeGun, makeCar, enter, leave, stats: gunStats, loadGunModel, log: [],
  size(w, h) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); env?.resize(w, h) },
  // n steps of 1/60 s with f(cmd, i) deciding what to do, drawing none but the last.
  run(n = 1, f = null, draw = true) { for (let i = 0; i < n; i++) { const c = me.cmd; c.yaw = me.yaw; c.pitch = me.pitch; if (typeof f === 'string') f = new Function('c', 'i', 'me', 'T', f); f?.(c, i, me, T); step(); if (T.force) me.act = T.force; const ev = events.drain(); T.log.push(...ev); fade(1 / 60); G.update(1 / 60, me, match, ev); folk?.update(1 / 60, me, match, ev) } if (draw) T.draw() },
  env, draw() { men.forEach((m, i) => { const a = A[i + 1]; m.position.set(a.x, a.y + .87, a.z); m.visible = a.state !== 'dead' && !T.noMen }); if (env) { env.update(0, camera, null, env.free = true); env.render(); return } lamps.forEach((l, i) => { const p = U.uFlP.value[i], c = U.uFlC.value[i], m = Math.max(c.x, c.y, c.z); l.position.set(p.x, p.y, p.z); l.intensity = m * 2.2; l.distance = p.w; if (m > 0) l.color.setRGB(c.x / m, c.y / m, c.z / m) }); const s = scene.userData.sun; s.position.set(me.x - 64, me.y + 50, me.z - 58.5); s.target.position.set(me.x, me.y, me.z); men.forEach((m, i) => { const a = A[i + 1]; m.visible = a.state !== 'dead'; m.position.set(a.x, a.y + (a.state === 'down' ? .3 : .87), a.z); m.rotation.x = a.state === 'down' ? 1.5 : 0 }); renderer.render(scene, camera) },
}
T.size(innerWidth, innerHeight); addEventListener('resize', () => T.size(innerWidth, innerHeight)); await Promise.all([G.load(), env?.load(() => {}), folk?.load(() => {})]); if (!q.has('cold')) G.warm(env ? () => env.draw(true) : undefined); T.run(30); window.ready = true
if (q.has('play')) {
  const K = {}, M = { x: 0, y: 0 }; addEventListener('keydown', e => { K[e.code] = 1 }); addEventListener('keyup', e => { K[e.code] = 0 }); canvas.onclick = () => canvas.requestPointerLock(); addEventListener('mousemove', e => { if (document.pointerLockElement) { M.x += e.movementX; M.y += e.movementY } }); addEventListener('mousedown', e => { K['m' + e.button] = 1 }); addEventListener('mouseup', e => { K['m' + e.button] = 0 }); addEventListener('contextmenu', e => e.preventDefault()); let gi = 0, last = 0, left = 0
  renderer.setAnimationLoop(t => { left = Math.min(.1, left + (t - last) / 1000); const dt = Math.min(.1, (t - last) / 1000); last = t; const ev = []; while (left >= 1 / 60) { left -= 1 / 60; const c = me.cmd; c.yaw = me.yaw - M.x * .0022 / (1 + me.aimT * .6); c.pitch = me.pitch - M.y * .0022 / (1 + me.aimT * .6); M.x = M.y = 0; c.mz = (K.KeyW || 0) - (K.KeyS || 0); c.mx = (K.KeyD || 0) - (K.KeyA || 0); c.sprint = !!K.ShiftLeft; c.crouch = !!K.KeyC; c.jump = !!K.Space; c.fire = !!K.m0; c.aim = !!K.m2; c.reload = !!K.KeyR; c.plate = !!K.KeyX; c.grenade = !!K.KeyG; c.melee = !!K.KeyV; c.slot = K.Digit1 ? 0 : K.Digit2 ? 1 : -1; if (K.KeyN && !K.n0) { me.guns[me.slot] = makeGun(names[++gi % names.length], gi % 5) } K.n0 = K.KeyN; if (K.KeyI) G.inspect(); step(); ev.push(...events.drain()) } fade(dt); G.update(dt, me, match, ev); T.draw(); say.textContent = `${me.guns[me.slot]?.id} ${me.guns[me.slot]?.mag}  hp ${me.hp | 0} armour ${me.armor | 0}  calls ${renderer.info.render.calls} tris ${renderer.info.render.triangles}` })
}
