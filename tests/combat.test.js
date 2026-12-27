import test from 'node:test'
import assert from 'node:assert/strict'
import { Combat, GUNS, makeGun, gunStats, spreadOf, partsOf, MOVE, PLATE, CARS } from '../src/combat/index.js'
import { makeActor } from '../src/core/actor.js'
import { Events } from '../src/core/events.js'
import { Rng } from '../src/core/rng.js'
import { makeWorld } from '../src/stub/world.js'
import { statsOf } from '../src/combat/guns.js'
const DT = 1 / 60, deg = 180 / Math.PI
// A field with whatever boxes a test wants.
function field(solids = [], more = {}) {
  const w = makeWorld(); w.solids.length = 0; w.solids.push(...solids.map(([x, y, z, hx, hy, hz, mat = 'concrete']) => ({ x, y, z, hx, hy, hz, ry: 0, mat }))); w.vehicleSpots = []; return Object.assign(w, more)
}
function game(world = field(), squads = [0, 1], seed = 3) {
  const ev = new Events(), A = squads.map((s, i) => { const a = makeActor(i, 'P' + i, s, i > 0); a.state = 'alive'; a.x = i * 3; a.z = i ? 60 : 0; a.guns[0] = makeGun('kestrel'); for (const k in a.ammo) a.ammo[k] = 200; return a })
  const C = new Combat(world, A, ev, new Rng(seed)); for (const a of A) { a.ground = true; a.sim.gun = 'kestrel0' }
  const log = []
  const run = (n, f) => { for (let i = 0; i < n; i++) { for (const a of A) { a.cmd.yaw = a.yaw; a.cmd.pitch = a.pitch } f && f(i); C.step(DT); for (const e of ev.drain()) log.push({ ...e, at: C.n }) } }
  const of = t => log.filter(e => e.type === t)
  return { C, A, me: A[0], foe: A[1], run, log, of, ev, world }
}

test('walking is quick to start, sprint is faster, stopping is clean', () => {
  const g = game(), { me, run } = g; me.cmd.mz = 1; run(9); assert.ok(me.vz > 3.9, `after 0.15 s ${me.vz}`); run(20); const walk = me.vz
  me.cmd.sprint = true; run(30); assert.ok(me.vz > walk * 1.4 && me.act === 'sprint'); me.cmd.mz = 0; run(14); assert.ok(Math.abs(me.vz) < .4); run(20); assert.equal(me.vz, 0)
})
test('right is right and forward is forward for every yaw', () => {
  const { me, run } = game(); me.yaw = Math.PI / 2; me.cmd.mz = 1; run(30); assert.ok(me.x > 1.5 && Math.abs(me.z) < .1); me.cmd.mz = 0; me.cmd.mx = 1; const z = me.z; run(30); assert.ok(me.z - z > 1.3, 'right of +x is +z')
})
test('slide, crouch, prone and standing up', () => {
  const g = game(), { me, run, of } = g; me.cmd.mz = 1; me.cmd.sprint = true; run(40); me.cmd.crouch = true; run(3); assert.equal(me.act, 'slide'); assert.ok(me.vz > MOVE.sprint * 1.15); run(60); assert.equal(of('slide').length, 1); assert.notEqual(me.act, 'slide'); assert.equal(me.stance, 'stand', 'sprint wins over a crouch that is still held')
  me.cmd.sprint = false; me.cmd.mz = 0; run(20); assert.equal(me.stance, 'crouch'); assert.ok(me.eye < 1.2); me.cmd.crouch = false; me.cmd.prone = true; run(60); assert.ok(me.eye < .4); me.cmd.prone = false; run(60); assert.ok(me.eye > 1.6)
})
test('walls stop people, also turned ones, and nobody gets through at full speed', () => {
  const w = field([[0, 1.5, 6, 4, 1.5, .1]]); const g = game(w), { me, run } = g; me.cmd.mz = 1; me.cmd.sprint = true; run(200); assert.ok(me.z < 5.6, `z ${me.z}`)
  const w2 = field([[0, 1.5, 6, 4, 1.5, .1]]); w2.solids[0].ry = .7; const h = game(w2); h.me.cmd.mz = 1; h.me.cmd.sprint = true; h.run(60)
  for (let i = 0; i < 200; i++) { h.run(1); const b = w2.solids[0], dx = h.me.x - b.x, dz = h.me.z - b.z, lx = dx * Math.cos(.7) - dz * Math.sin(.7), lz = dx * Math.sin(.7) + dz * Math.cos(.7); assert.ok(Math.hypot(Math.max(0, Math.abs(lx) - b.hx), Math.max(0, Math.abs(lz) - b.hz)) > .33, 'inside a turned wall') }
})
test('steps are walked up without a jerk of the eyes, ledges are climbed, low windows too', () => {
  const steps = Array.from({ length: 10 }, (_, i) => [0, .09 * (i + 1), 3 + i * .3, 1, .09 * (i + 1), .15]), g = game(field(steps)), { me, run } = g; me.cmd.mz = 1; let last = me.y + me.eye, worst = 0; run(20)
  for (let i = 0; i < 70; i++) { run(1); const e = me.y + me.eye; worst = Math.max(worst, Math.abs(e - last)); last = e } assert.ok(me.y > 1.2, `y ${me.y}`); assert.ok(worst < .1, `eyes jump ${worst}`)
  const c = game(field([[0, 1, 4, 3, 1, 2]])); c.me.cmd.mz = 1; c.run(60); c.me.cmd.jump = true; c.run(1); assert.equal(c.me.act, 'mantle'); c.run(60); assert.ok(c.me.y > 1.9, `on top ${c.me.y}`)
  const win = game(field([[0, .5, 4, 3, .5, .1], [0, 2.6, 4, 3, .4, .1]])); win.me.cmd.mz = 1; win.run(60); win.me.cmd.jump = true; win.run(70); assert.ok(win.me.z > 4.3, `through the window ${win.me.z}`)
})
test('jumping, a low ceiling, and falling hurts from high up only', () => {
  const g = game(), { me, run } = g; me.cmd.jump = true; let top = 0; run(60, () => { top = Math.max(top, me.y) }); assert.ok(top > .95 && top < 1.3, `${top}`); assert.equal(me.y, 0); assert.equal(g.of('jump').length, 1)
  const low = game(field([[0, 2.2, 0, 3, .2, 3]])); low.me.cmd.jump = true; low.run(20); assert.ok(low.me.y < .4)
  for (const [h, min, max] of [[3, 100, 100], [8, 30, 85], [18, -1, 1]]) { const f = game(field([[0, h / 2, 0, 1, h / 2, 1]]), [0, 1]); f.me.y = h; f.me.cmd.mz = 1; f.me.cmd.sprint = true; f.run(150); assert.ok(f.me.hp >= min && f.me.hp <= max, `${h} m leaves ${f.me.hp}`) }
})
test('swimming keeps the head up, no guns, and you get out again', () => {
  const g = game(field([], { water: -1, height: (x, z) => z > 5 && z < 20 ? -5 : z >= 20 ? -.4 : 0, floorAt: (x, y, z) => z > 5 && z < 20 ? -5 : z >= 20 ? -.4 : 0 })), { me, run } = g
  me.cmd.mz = 1; run(150); assert.equal(me.act, 'swim'); const e = me.y + me.eye; assert.ok(e > -1 && e < -.6, `eyes ${e}`); me.cmd.fire = true; run(20); assert.equal(g.of('shot').length, 0); me.cmd.fire = false; run(500); assert.ok(me.z > 20 && me.ground)
})
test('freefall, parachute, landing; steering works and it opens by itself', () => {
  const g = game(field([], { size: 640 })), { me, run, of } = g; me.state = 'fall'; me.y = 240; me.ground = false; me.cmd.mz = 1; run(120); assert.ok(me.vy < -35 && me.vz > 18); run(400); assert.equal(me.state, 'chute'); assert.equal(of('chute').length, 1); run(1200); assert.equal(me.state, 'alive'); assert.equal(me.y, 0); assert.equal(me.hp, 100); assert.ok(of('land')[0].chute)
  const r = game(field([[0, 20, 0, 2, 20, 2]])); r.me.y = 40; r.me.cmd.mz = 1; r.run(50); r.me.cmd.chute = true; r.run(2); assert.equal(r.me.state, 'chute'); r.me.cmd.chute = false; r.run(900); assert.equal(r.me.hp, 100)
})

test('the first aimed shot lands exactly where the sight points, for every rifle', () => {
  for (const id of ['kestrel', 'drovna', 'tarn', 'bulwark']) { const g = game(); g.me.guns[0] = makeGun(id); g.me.yaw = .3; g.me.pitch = .02; g.me.cmd.aim = true; g.run(80); g.me.cmd.fire = true; g.run(1); const s = g.of('shot')[0]; assert.ok(s, id); assert.ok(Math.abs(s.dx - Math.sin(.3) * Math.cos(.02)) < 1e-9 && Math.abs(s.dy - Math.sin(.02)) < 1e-9, id) }
})
test('fire rate is exact, magazines empty, reloads fill them, ammunition is counted', () => {
  for (const id in GUNS) {
    const g = game(), st = gunStats(makeGun(id)), { me, run, of } = g; me.guns[0] = makeGun(id); run(70); const n = Math.min(6, st.mag); let i = 0; me.cmd.aim = true
    while (of('shot').length < n && i++ < 900) run(1, () => { me.cmd.fire = st.auto || i % 2 === 0 }); const s = of('shot'), due = st.gap + (st.burst ? st.rest * Math.floor((n - 1) / st.burst) / (n - 1) : 0), gap = n > 1 ? (s[n - 1].at - s[0].at) / (n - 1) / 60 : due; assert.ok(Math.abs(gap - due) < .009 + (st.auto ? 0 : .02), `${id}: ${gap} for ${st.gap}`)
    me.cmd.fire = false; me.cmd.aim = false; me.ammo.rocket = 9; me.guns[0].mag = st.mag > 1 ? 1 : 0; const was = me.guns[0].mag, had = me.ammo[st.ammo]; run(60); me.cmd.reload = true; run(2); me.cmd.reload = false; run(620); assert.equal(me.guns[0].mag, st.mag, id); assert.equal(me.ammo[st.ammo], had - st.mag + was, id)
  }
})
test('recoil climbs smoothly, follows the same pattern every time, partly comes back, and can be pulled', () => {
  const burst = (id, pull) => { const g = game(); g.me.guns[0] = makeGun(id); g.me.cmd.aim = true; g.run(80); const y = []; g.me.cmd.fire = true; g.run(90, i => { if (pull && i > 6) g.me.cmd.pitch -= pull }); return g }
  for (const id in GUNS) {
    const g = game(); g.me.guns[0] = makeGun(id); g.me.cmd.aim = true; g.run(80); let last = 0, step = 0, back = 0, jerk = 0, was = 0, top = 0
    for (let i = 0; i < 160; i++) { g.run(1, () => { g.me.cmd.fire = i < 90 && (GUNS[id].auto || i % 4 < 2) }); const d = (g.me.pitch - last) * deg; last = g.me.pitch; step = Math.max(step, d); back = Math.max(back, -d); jerk = Math.max(jerk, Math.abs(d - was)); was = d; top = Math.max(top, g.me.pitch * deg) }
    const up = GUNS[id].recoil.up; assert.ok(top > up * .7, `${id} climbs ${top}`); assert.ok(step <= up * .36 + .02, `${id}: a single picture moves ${step} degrees`); assert.ok(back < .2, `${id}: comes back ${back} a picture`); assert.ok(jerk <= up * .16 + .02, `${id}: jolt ${jerk}`); assert.ok(g.me.pitch * deg < top * .85, `${id} comes back from ${top} to ${g.me.pitch * deg}`)
  }
  const a = burst('drovna'), b = burst('drovna'); b.C.rng.next(); assert.equal(a.me.pitch, b.me.pitch); assert.equal(a.me.yaw, b.me.yaw)
  const c = burst('drovna', .00092); assert.ok(Math.abs(c.me.pitch) < a.me.pitch * .25, 'pulling down holds it'); const at = c.me.pitch; c.me.cmd.fire = false; c.run(60); assert.ok(Math.abs(c.me.pitch - at) * deg < .6, 'what you pulled does not come back twice')
})
test('being hit and explosions never move the view or the aim', () => {
  const g = game(field(), [0, 1, 0]), { me, foe, C, run } = g; me.armor = 150; me.yaw = .4; me.pitch = -.1; run(30); const y = me.yaw, p = me.pitch, e = me.eye, x = me.x
  foe.x = 0; foe.z = 12; for (let i = 0; i < 5; i++) { C.hurt(me, 20, foe, { gun: 'kestrel', part: 'chest', dz: -1 }); run(3); assert.equal(me.yaw, y); assert.equal(me.pitch, p); assert.equal(me.eye, e) }
  C.explode(me.x + 3, .2, me.z + 3, { radius: 7, dmg: 60, by: foe }); run(20); assert.equal(me.yaw, y); assert.equal(me.pitch, p); assert.equal(me.eye, e); assert.equal(me.x, x); assert.ok(me.hp < 100 || me.armor < 50)
})
test('spread: hip, moving, jumping, crouching, prone and long bursts all matter', () => {
  const { me, run } = game(); run(60); const hip = spreadOf(me); me.stance = 'crouch'; assert.ok(spreadOf(me) < hip); me.stance = 'prone'; const lie = spreadOf(me); assert.ok(lie < hip * .7); me.stance = 'stand'; me.vx = 4.5; assert.ok(spreadOf(me) > hip * 1.3); me.vx = 0; me.ground = false; assert.ok(spreadOf(me) > hip * 2); me.ground = true
  me.aimT = 1; assert.equal(spreadOf(me), 0); me.heat = .2; assert.equal(spreadOf(me), 0); me.heat = 1; assert.ok(spreadOf(me) > .003 && spreadOf(me) < .006)
})
test('aim comes up in its time, never sticks, and running to firing is short', () => {
  for (const id in GUNS) { const g = game(), st = gunStats(makeGun(id)), { me, run, of } = g; me.guns[0] = makeGun(id); run(70); me.cmd.aim = true; run(Math.ceil(st.adsTime * 60) + 1); assert.equal(me.aimT, 1, id); me.cmd.aim = false; run(Math.ceil(st.adsTime * 45) + 1); assert.equal(me.aimT, 0, id); me.cmd.mz = 1; me.cmd.sprint = true; run(40); me.cmd.fire = true; let n = 0; while (!of('shot').length && n < 60) { run(1); n++ } assert.ok(n / 60 < st.out + .06, `${id}: ${n / 60} s from running to the first shot`) }
  const g = game(), { me, run } = g; run(60); me.guns[0].mag = 3; me.cmd.reload = true; run(3); me.cmd.reload = false; me.cmd.aim = true; run(118); let n = 0; while (me.aimT < 1 && n < 60) { run(1); n++ } assert.ok(n < 20, 'aim comes up by itself after a reload')
})
test('distance and head count, plates take it first, legs take less', () => {
  const hit = (z, part, armor = 0) => { const g = game(field([], { size: 640 })), { me, foe, run, of } = g; foe.x = 0; foe.z = z; foe.armor = armor; me.cmd.aim = true; const q = partsOf(foe), y = part === 'head' ? q.head.y : part === 'legs' ? .5 : 1.2; me.pitch = Math.atan2(y - 1.65, z); run(60); me.cmd.fire = true; run(1); me.cmd.fire = false; return { e: of('hit')[0], foe } }
  assert.equal(hit(20, 'chest').e.amount, 27); assert.equal(hit(20, 'head').e.amount, 41); assert.equal(hit(20, 'legs').e.amount, 23); assert.ok(hit(120, 'chest').e.amount < 21); const p = hit(20, 'chest', 50); assert.equal(p.foe.armor, 23); assert.equal(p.foe.hp, 100); assert.equal(p.e.armor, true)
})
test('bullets stop at walls, pass friends, and slow bullets fall but meet the sight at 100 metres', () => {
  const w = field([[0, 1.5, 10, 4, 1.5, .1]]), g = game(w); g.foe.x = 0; g.foe.z = 15; g.me.cmd.aim = true; g.run(40); g.me.cmd.fire = true; g.run(30); assert.equal(g.of('hit').length, 0); assert.ok(g.of('shot').every(s => s.mat === 'concrete' && s.len < 10))
  const f = game(field(), [0, 1, 0]); f.A[2].x = 0; f.A[2].z = 5; f.foe.x = 0; f.foe.z = 15; f.me.cmd.aim = true; f.run(40); f.me.cmd.fire = true; f.run(4); assert.ok(f.of('hit').length && f.of('hit').every(h => h.id === 1))
  for (const id of ['harrier', 'fathom']) for (const z of [60, 100, 200]) { const s = game(field([[0, 5, z + .2, 20, 5, .2]], { size: 640 })); s.foe.x = 40; s.me.guns[0] = makeGun(id); s.me.pitch = .02; s.me.cmd.aim = true; s.run(80); s.me.cmd.fire = true; s.run(1); s.me.cmd.fire = false; s.run(60); const i = s.of('impact')[0], off = i.y - 1.65 - Math.tan(.02) * z; assert.ok(z === 100 ? Math.abs(off) < .06 : z < 100 ? off > 0 && off < .15 : off < -.1 && off > -1.6, `${id} at ${z}: ${off}`) }
})
test('one press is one burst, holding goes on, letting go or an empty magazine ends it', () => {
  const g = game(), st = gunStats(makeGun('heron')); g.me.guns[0] = makeGun('heron'); g.me.cmd.aim = true; g.run(80); g.run(60, i => { g.me.cmd.fire = i < 1 }); assert.equal(g.of('shot').length, 3)
  g.run(60, () => { g.me.cmd.fire = true }); const n = g.of('shot').length - 3; assert.ok(n >= 7 && n <= 10, 'bursts while held: ' + n); g.me.cmd.fire = false; g.run(30); g.me.guns[0].mag = 2; g.log.length = 0; g.run(40, i => { g.me.cmd.fire = i < 1 }); assert.equal(g.of('shot').length, 2); assert.equal(g.me.guns[0].mag, 0); assert.equal(st.burst, 3)
})
test('a rocket flies straight, takes its time, breaks a truck and hurts who stands close, also the one who fired it', () => {
  const g = game(field([[0, 5, 80, 20, 5, .2]], { size: 640 })); g.foe.x = 2; g.foe.z = 78; g.me.guns[0] = makeGun('maul'); g.me.cmd.aim = true; g.me.pitch = .01; g.run(120); g.me.cmd.fire = true; g.run(2); g.me.cmd.fire = false; assert.equal(g.of('boom').length, 0); g.run(90); const b = g.of('boom')[0]
  assert.ok(b && Math.abs(b.y - 1.65 - .01 * 80) < .05 && Math.abs(b.at - 122 - 60) < 8, JSON.stringify(b)); assert.ok(g.of('hit').some(h => h.id === 1)); assert.equal(g.me.guns[0].mag, 0)
  const c = game(field([], { vehicleSpots: [{ x: 0, y: 0, z: 30, ry: 0, kind: 'truck' }] })); c.foe.z = 200; c.C.vehicles[0].z = 30; c.me.guns[0] = makeGun('maul'); c.me.cmd.aim = true; c.me.pitch = -.02; c.run(120); c.me.cmd.fire = true; c.run(2); c.me.cmd.fire = false; c.run(60); assert.ok(c.C.vehicles[0].dead, 'the truck is a wreck'); assert.equal(c.me.hp, 100)
  const w = game(field([[0, 5, 3, 20, 5, .2]])); w.foe.x = 40; w.me.guns[0] = makeGun('maul'); w.me.cmd.aim = true; w.run(120); w.me.cmd.fire = true; w.run(20); assert.ok(w.me.hp + w.me.armor < 100 || w.me.hp < 100, 'too close is a bad idea')
})
test('plates go in one after the other, firing stops it, health comes back after a while', () => {
  const g = game(), { me, run, of } = g; run(60); me.plates = 4; me.cmd.plate = true; run(Math.ceil(PLATE.time * 180) + 6); assert.equal(me.armor, 150); assert.equal(me.plates, 1); assert.equal(of('plate').length, 3); me.armor = 0; run(20); me.cmd.plate = false; me.cmd.fire = true; run(2); assert.equal(me.hand, ''); me.cmd.fire = false
  me.hp = 40; me.sim.hurt = 0; run(300); assert.equal(me.hp, 40); run(200); assert.equal(me.hp, 100)
})
test('grenades bounce, go off, hurt in the open and not behind a wall; smoke hides', () => {
  const g = game(field([[0, 1.5, 14, 6, 1.5, .15]]), [0, 1, 2]), { me, A, run, of, C } = g; A[1].x = 1; A[1].z = 9; A[2].x = 1; A[2].z = 16; me.grenades = 1; me.items.smoke = 1; me.pitch = .1; run(40); me.cmd.grenade = true; run(24); me.cmd.grenade = false; run(300); const b = of('boom')[0]; assert.ok(b && b.z > 5 && b.z < 14, JSON.stringify(b)); assert.ok(A[1].hp < 100 || A[1].state !== 'alive'); assert.equal(A[2].hp, 100, 'behind the wall'); assert.equal(me.grenades, 0)
  assert.ok(C.clear(0, 1.6, 0, 0, 1.6, 12)); me.cmd.grenade = 'smoke'; run(24); me.cmd.grenade = false; run(170); assert.equal(C.smokes.length, 1); const s = C.smokes[0]; assert.equal(C.clear(s.x, 1.2, s.z - 8, s.x, 1.2, s.z + 4), false); run(1100); assert.equal(C.smokes.length, 0)
})
test('down first when a mate is up, dead when nobody is, kills are counted once, no harm to friends', () => {
  const g = game(field(), [0, 1, 1]), { me, C, A, of } = g; const seen = []; C.onDown = (a, b) => seen.push(['down', a.id, b.id]); C.onDead = (a, b) => seen.push(['dead', a.id, b.id])
  assert.equal(C.hurt(A[1], 50, A[2]), 0); C.hurt(A[1], 120, me, { gun: 'kestrel' }); assert.equal(A[1].state, 'down'); assert.equal(me.kills, 0); C.hurt(A[2], 120, me, { gun: 'kestrel' }); assert.equal(A[2].state, 'dead'); C.hurt(A[1], 120, null, { storm: true }); assert.equal(A[1].state, 'dead'); assert.equal(me.kills, 2, 'bleeding out counts for whoever did it'); assert.deepEqual(seen, [['down', 1, 0], ['dead', 2, 0], ['dead', 1, 0]])
  const d = game(field(), [0, 1, 1]); d.A[1].state = 'duel'; d.C.hurt(d.A[1], 300, d.me); assert.equal(d.A[1].state, 'dead', 'nobody goes down in a duel')
  const m = game(field(), [0, 1, 1]); m.A[1].state = 'down'; m.A[1].cmd.mz = 1; m.A[1].cmd.fire = true; const z = m.A[1].z; m.run(120); assert.ok(m.A[1].z - z > 1 && m.A[1].z - z < 2.2); assert.equal(m.of('shot').length, 0)
})
test('storm goes past the plates, fists and swapping work', () => {
  const g = game(), { me, foe, C, run, of } = g; foe.armor = 100; C.hurt(foe, 10, null, { storm: true }); assert.equal(foe.armor, 100); assert.equal(foe.hp, 90); foe.x = 0; foe.z = 1.4; me.guns[1] = makeGun('pip'); run(40); me.cmd.melee = true; run(20); assert.ok(of('hit').some(h => h.gun === 'fists')); me.cmd.melee = false; run(40); me.cmd.slot = 1; run(2); me.cmd.slot = -1; run(40); assert.equal(me.slot, 1); assert.equal(me.hand, '')
})
test('cars drive, steer, stop at walls, carry a squad, turn your view with them, and blow up', () => {
  for (const kind of ['truck', 'rover']) {
    const w = field([[0, 2, 120, 30, 2, 1]], { size: 640, vehicleSpots: [{ x: 0, y: 0, z: 4, ry: 0, kind }] }), g = game(w, [0, 1, 0]), { me, A, C, run, of } = g; me.x = -2; me.z = 4; A[2].x = 2; A[2].z = 4; run(5); const v = C.vehicleNear(me); assert.ok(v, kind); assert.ok(C.enter(me, v)); assert.ok(C.enter(A[2], v)); assert.equal(me.seat, 0); assert.equal(A[2].seat, 1)
    me.cmd.mz = 1; run(240); assert.ok(v.u > CARS[kind].top * .75, `${kind} ${v.u}`); assert.ok(Math.abs(A[2].z - v.z) < 2); run(400); assert.ok(v.z < 119, 'stopped by the wall'); assert.ok(v.hp < v.max); me.cmd.mz = -1; run(420); me.cmd.mz = .7; run(130); me.cmd.mx = 1; const yaw = me.yaw, was = v.yaw; run(60); assert.ok(v.yaw < was - .2, 'steering right turns right'); assert.ok(Math.abs((me.yaw - yaw) - (v.yaw - was)) < 1e-6)
    C.leave(me); assert.equal(me.vehicle, null); assert.equal(me.state, 'alive'); C.dent(v, 1e4, g.foe); assert.ok(v.dead); assert.notEqual(A[2].state, 'alive'); assert.ok(of('boom').length || g.ev.list.some(e => e.type === 'boom')) }
})
test('getting into a car turns your view to the front in a quarter of a second, softly, then leaves it to you', () => {
  const off = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b))
  for (const start of [0, 1.2, 3, -2.4]) for (const mine of [0, .01]) {
    const g = game(field([], { size: 640, vehicleSpots: [{ x: 0, y: 0, z: 4, ry: 2, kind: 'rover' }] })), { me, C } = g; me.x = -2; me.z = 4; g.run(3); const v = C.vehicles[0]; me.yaw = v.yaw + start; me.pitch = .5; assert.ok(C.enter(me, v))
    let last = me.yaw, most = 0, first = 0; g.run(16, i => { if (i) { const d = Math.abs(off(me.yaw, last)); most = Math.max(most, d); if (i === 1) first = d } last = me.yaw; me.cmd.yaw += mine }); most = Math.max(most, Math.abs(off(me.yaw, last)))
    assert.ok(Math.abs(off(me.yaw, v.yaw + mine * 16)) < 1e-6, `looks to the front, plus what you turned yourself: ${off(me.yaw, v.yaw)}`); assert.ok(Math.abs(me.pitch + .03) < 1e-6)
    assert.ok(most < Math.abs(start) * .13 + mine + 1e-6, 'no jump'); assert.ok(first <= most * .5 + mine, 'starts softly'); const yaw = me.yaw; g.run(30); assert.equal(me.yaw, yaw); g.run(10, () => { me.cmd.yaw += .02 }); assert.ok(Math.abs(off(me.yaw, yaw + .2)) < 1e-9, 'yours again')
  }
  const g = game(field([], { size: 640, vehicleSpots: [{ x: 60, y: 0, z: 60, ry: 1, kind: 'truck' }] })); g.foe.x = 58; g.foe.z = 60; g.run(2); g.foe.yaw = 0; g.C.enter(g.foe, g.C.vehicles[0]); g.run(20); assert.equal(g.foe.yaw, 0, 'computer players aim for themselves')
})
test('running somebody over hurts, friends are only pushed', () => {
  const w = field([], { size: 640, vehicleSpots: [{ x: 0, y: 0, z: 4, ry: 0, kind: 'rover' }] }), g = game(w, [0, 1, 0]); g.me.x = -2; g.me.z = 4; g.foe.x = 0; g.foe.z = 45; g.A[2].x = .3; g.A[2].z = 30; g.run(2); g.C.enter(g.me, g.C.vehicles[0]); g.me.cmd.mz = 1; g.run(260); assert.equal(g.A[2].hp, 100); assert.ok(g.foe.state !== 'alive' || g.foe.hp < 50)
})

// Somebody who presses everything, for the last tests.
export function mad(A, R) { for (const a of A) { const c = a.cmd; if (R.next() < .05) { c.mz = R.range(-1, 1); c.mx = R.range(-1, 1); c.sprint = R.next() < .5; c.crouch = R.next() < .3; c.prone = R.next() < .05; c.aim = R.next() < .5 } c.jump = R.next() < .02; c.fire = R.next() < .4; c.reload = R.next() < .01; c.plate = R.next() < .02; c.grenade = R.next() < .01; c.slot = R.next() < .01 ? R.int(0, 1) : -1; c.yaw = a.yaw + R.range(-.03, .03); c.pitch = a.pitch * .97 + R.range(-.01, .01) } }
function crowd(n, seed) {
  const w = makeWorld(); w.vehicleSpots = [{ x: 20, y: 0, z: 20, ry: 0, kind: 'truck' }, { x: -20, y: 0, z: -20, ry: 1, kind: 'rover' }]; const R = new Rng(seed), ids = Object.keys(GUNS), A = Array.from({ length: n }, (_, i) => { const a = makeActor(i, 'P' + i, i >> 2, i > 0); a.state = i % 9 ? 'alive' : 'fall'; a.x = R.range(-40, 40); a.z = R.range(-40, 40); a.y = i % 9 ? 0 : 120; a.yaw = R.range(-3, 3); a.guns = [makeGun(R.pick(ids), R.int(0, 4)), makeGun(R.pick(ids))]; for (const k in a.ammo) a.ammo[k] = 300; a.grenades = 3; a.plates = 5; a.armor = 100; return a })
  const ev = new Events(), C = new Combat(w, A, ev, new Rng(seed + 1)); return { w, A, C, ev, R }
}
test('the same seed gives the same match, and saving in the middle changes nothing', () => {
  const a = crowd(48, 5), b = crowd(48, 5); for (let i = 0; i < 700; i++) { mad(a.A, a.R); a.C.step(DT); a.ev.drain(); mad(b.A, b.R); b.C.step(DT); b.ev.drain() } assert.equal(JSON.stringify(a.A), JSON.stringify(b.A))
  b.C.enter(b.A.find(q => q.state === 'alive'), b.C.vehicles[0]); a.C.enter(a.A.find(q => q.state === 'alive'), a.C.vehicles[0]); a.ev.drain()
  const data = JSON.parse(JSON.stringify({ actors: b.A, combat: b.C.save(), r: b.R.save() })), w = b.w, ev = new Events(), C = new Combat(w, data.actors, ev, new Rng(1)); C.load(data.combat); const R = new Rng(1); R.load(data.r)
  let ea = 0, ec = 0; for (let i = 0; i < 900; i++) { mad(a.A, a.R); a.C.step(DT); ea += a.ev.drain().length; mad(data.actors, R); C.step(DT); ec += ev.drain().length } assert.equal(ec, ea); assert.equal(JSON.stringify(data.actors), JSON.stringify(a.A)); assert.equal(JSON.stringify(C.save()), JSON.stringify(a.C.save()))
})
test('nothing turns into nonsense in five wild minutes', () => {
  const g = crowd(48, 11); for (let i = 0; i < 6000; i++) { mad(g.A, g.R); g.C.step(DT); g.ev.drain(); if (i % 50 === 0) for (const a of g.A) { for (const k of ['x', 'y', 'z', 'vx', 'vy', 'vz', 'yaw', 'pitch', 'eye', 'hp', 'armor']) assert.ok(Number.isFinite(a[k]), `${k} ${a[k]}`); if (a.state === 'dead') { a.state = 'alive'; a.hp = 100 } } }
})
test('the press that leaves the plane does not open the parachute as well', () => {
  const { me: a, run } = game(field([], { size: 640 })); a.state = 'plane'; a.y = 240; a.ground = false; a.cmd.jump = true; run(5); a.state = 'fall'; run(30)
  assert.equal(a.state, 'fall'); a.cmd.jump = false; run(5); a.cmd.jump = true; run(2); assert.equal(a.state, 'chute')
})
test('ttk is what a full set of armour really holds against each gun: from raising it to the fall', () => {
  for (const id of Object.keys(GUNS)) for (const rarity of [0, 4]) {
    const g = game(field([], { size: 640 })), { me, foe, C } = g, st = statsOf(id, rarity), d = id === 'maul' ? 25 : 4; me.guns[0] = makeGun(id, rarity); me.sim.gun = id + rarity; for (const k in me.ammo) me.ammo[k] = 99; foe.x = 0; foe.z = d; foe.hp = 100; foe.armor = 150; let t = 0, shots = 0, press = false
    while (foe.state === 'alive' && t < 6) { me.yaw = me.cmd.yaw = 0; me.pitch = me.cmd.pitch = Math.atan2(1.2 - me.sim.eye, d); me.cmd.aim = true; press = st.auto ? true : !press; me.cmd.fire = me.aimT > .999 && press; foe.cmd.yaw = foe.yaw; C.step(DT); t += DT; for (const e of g.ev.drain()) if (e.type === 'shot') shots++ }
    assert.equal(shots, st.rounds, `${id} ${rarity}: ${shots} rounds, says ${st.rounds}`); assert.ok(Math.abs(t - st.ttk - (st.vel ? d / st.vel : 0)) < .09, `${id} ${rarity}: ${t.toFixed(2)} s, says ${st.ttk}`)
  }
})
test('twenty guns, each with its own name, place and picture', async () => {
  const { MODEL } = await import('../src/gfx/gun/models.js').catch(() => ({})); const ids = Object.keys(GUNS); assert.equal(ids.length, 20); assert.equal(new Set(ids.map(k => GUNS[k].name)).size, 20); assert.equal(new Set(ids.map(k => GUNS[k].job)).size, 20)
  if (MODEL) assert.equal(new Set(ids.map(k => MODEL[k].base)).size, 20, 'no gun borrows the shape of another')
  for (const k of ids) for (let r = 0; r < 5; r++) assert.ok(statsOf(k, r).ttk > .3 && statsOf(k, r).ttk < 2.4, k)
})
test('a burning car tells its start, its place and its end, also after loading', () => {
  const make = () => game(field([], { size: 640, vehicleSpots: [{ x: 60, y: 0, z: 60, ry: 1, kind: 'truck' }] })), g = make(), v = g.C.vehicles[0]; g.run(3); g.ev.drain(); g.C.dent(v, v.hp - v.max * .1, g.me); const L = g.ev.drain().filter(e => e.type === 'burning'); assert.equal(L.length, 1); assert.deepEqual([L[0].v, L[0].x, L[0].z, L[0].time], [v.id, v.x, v.z, 6])
  const watch = q => { const got = []; for (let i = 0; i < 500; i++) { q.C.step(DT); for (const e of q.ev.drain()) if (['burning', 'burnt', 'boom'].includes(e.type)) got.push([e.type, i]) } return got }
  for (let i = 0; i < 120; i++) g.C.step(DT); g.ev.drain(); const kept = JSON.parse(JSON.stringify(g.C.save())), h = make(); h.C.load(kept); h.ev.drain(); assert.ok(h.C.vehicles[0].fire > 3.9 && h.C.vehicles[0].fire < 4.1)
  for (const q of [g, h]) { const got = watch(q); assert.deepEqual(got.map(e => e[0]), ['burnt', 'boom']); assert.ok(Math.abs(got[0][1] - 240) <= 2, `ends after ${got[0][1]} steps`); assert.equal(q.C.vehicles[0].fire, 0) }
})
test('a rocket that hits somebody in full armour knocks them down, one that lands beside them does not', () => {
  for (const [side, falls] of [[0, true], [3.4, false]]) { const g = game(field([], { size: 640 })), { me, foe } = g; me.guns[0] = makeGun('maul', 0); foe.x = side; foe.z = 25; foe.hp = 100; foe.armor = 150; me.pitch = Math.atan2(1.2 - me.sim.eye, 25); me.cmd.aim = true; g.run(150); me.cmd.fire = true; g.run(2); me.cmd.fire = false; g.run(60); assert.equal(foe.state !== 'alive', falls, `${side} m beside: ${foe.state} ${foe.hp}`) }
})
