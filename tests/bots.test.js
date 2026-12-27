// The computer players on the real island: fair, never stuck for long, saved in the middle, better on harder levels, polite in the chat. node --test tests/bots.test.js (about a minute)
import test from 'node:test'; import assert from 'node:assert/strict'
import { Events } from '../src/core/events.js'; import { Match } from '../src/match/index.js'; import { makeWorld } from '../src/world/index.js'; import { GUNS, makeGun, gunStats } from '../src/combat/index.js'
const world = makeWorld({ seed: 1, size: 640 }), STEP = 1 / 60, wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
const start = (seed, level = 1) => { const events = new Events(), m = new Match({ seed, world, events, level }); m.actors[0].bot = true; return { m, events, B: m.bots, A: m.actors } }

test('a whole match: fair, moving, varied, inside its share of time', () => {
  const { m, events, B, A } = start(5), by = id => A[id - 1], known = {}, felt = {}, chat = [], used = {}, still = A.map(() => ({ x: 0, z: 0, n: 0 })); let shots = 0, blind = 0, looks = 0, through = 0, behind = 0, stuck = 0, ms = 0, n = 0
  const step = B.step.bind(B); B.step = dt => { const t = performance.now(); step(dt); ms += performance.now() - t; n++ }
  while (m.state !== 'over' && m.time < 900) {
    m.step(STEP); for (const a of A) { const b = B.mindOf(a); for (const id in b.mem) if (b.mem[id].v && m.time - b.mem[id].t < .11) (known[a.id] ??= {})[id] = m.time }
    for (const e of events.drain()) {
      if (e.type === 'hit' && e.by) (felt[e.id] ??= {})[e.by] = m.time
      if (e.type === 'chat') chat.push({ t: m.time, id: e.id, text: e.text })
      if (e.type === 'shot') { shots++; used[GUNS[e.gun].kind] = 1; const a = by(e.id), k = known[e.id] || {}, f = felt[e.id] || {}; let ok = false; for (const id in k) if (m.time - k[id] < 12) ok = true; for (const id in f) if (m.time - f[id] < 6) ok = true; if (!ok) blind++ }
    }
    if (m.tick % 2 === 0) for (const a of A) { const b = B.mindOf(a); if (a.state !== 'alive' && a.state !== 'duel') continue
      for (const id in b.mem) { const q = b.mem[id]; if (!q.v || m.time - q.t > .02) continue; const o = by(+id); looks++
        // the referee looks for himself: is any part of that body in plain view, and in front of the eyes?
        let open = false; for (const h of [o.eye || 1.6, 1.3, .9, .45, .2]) for (const w of [0, .28, -.28]) { const s = Math.atan2(o.x - a.x, o.z - a.z), x = o.x + Math.cos(s) * w, z = o.z - Math.sin(s) * w; if (!open && world.clear(a.x, a.y + a.eye, a.z, x, o.y + h, z)) open = true }
        if (!open) through++; if (Math.abs(wrap(Math.atan2(o.x - a.x, o.z - a.z) - a.yaw)) > 1.5 && Math.hypot(o.x - a.x, o.z - a.z) > 4) behind++ } }
    if (m.tick % 60 === 0) A.forEach((a, i) => { const b = B.minds[i], s = still[i]; if (a.state === 'alive' && a.vehicle === null && b.goal && !b.at && !b.still && !b.use && !b.cov && b.mode !== 'fight' && b.mode !== 'patch' && Math.hypot(a.x - s.x, a.z - s.z) < 1.2) { if (++s.n === 12) stuck++ } else { s.x = a.x; s.z = a.z; s.n = 0 } })
  }
  console.log(`  ${(m.time / 60).toFixed(1)} min, ${shots} shots, ${looks} looks checked, ${through} through something, ${behind} behind the back, stuck ${stuck}, gave up ${B.stuckN}, ${(ms / n).toFixed(3)} ms a step, ${chat.length} lines, classes ${Object.keys(used).join(' ')}`)
  assert.equal(m.state, 'over'); assert.ok(m.time > 420 && m.time < 780, 'length ' + m.time); assert.ok(shots > 500); assert.equal(blind, 0, 'shots with nobody seen or felt'); assert.ok(through / looks < .015, 'seen through walls'); assert.ok(behind / looks < .01, 'seen behind the back'); assert.ok(stuck <= 2); assert.ok(ms / n < .9); assert.ok(Object.keys(used).length >= 4)
  assert.ok(chat.length > 15 && chat.length / (m.time / 60) < 12, 'chat ' + chat.length); for (let i = 1; i < chat.length; i++) assert.ok(chat[i].text !== chat[i - 1].text, 'twice the same line'); for (const c of chat) { assert.ok(c.text.length < 70); assert.ok(!/undefined|NaN|\{|\bfuck|\bshit|\bdamn|\bbitch|\bass\b/i.test(c.text), c.text) }
})

// What a mind does next must not depend on having been saved. Combat keeps lists of walls near each person that are not in the save and may be up to 45 steps old, so both sides start with fresh lists here.
test('saved in the middle and loaded: the same match goes on', () => {
  for (const at of [12, 70, 190]) {
    const one = start(9); while (one.m.time < at) { one.m.step(STEP); one.events.drain() }
    const text = JSON.stringify(one.m.save()); assert.ok(!/null,null,null,null,null,null/.test(text)); const ev = new Events(), m2 = Match.load(makeWorld({ seed: 1, size: 640 }), JSON.parse(text), ev), two = { m: m2, events: ev, B: m2.bots, A: m2.actors }; for (const c of [one.m.combat, two.m.combat]) { const f = c.around.bind(c); c.around = a => { c.lists.get(a.id).at = -999; return f(a) } } for (let i = 0; i < 900; i++) { one.m.step(STEP); one.events.drain(); two.m.step(STEP); two.events.drain() }
    let off = 0; one.A.forEach((a, i) => { off = Math.max(off, Math.hypot(a.x - two.A[i].x, a.y - two.A[i].y, a.z - two.A[i].z)) }); console.log(`  saved at ${at} s: ${(text.length / 1024).toFixed(0)} kB, 15 s later the two differ by ${off.toFixed(3)} m at most`); assert.ok(off < .05, `differs by ${off} m after saving at ${at}`)
  }
})

test('harder levels hit more and react sooner', () => {
  const rate = []; for (const level of [0, 1, 3]) { let shots = 0, hits = 0, first = 0; for (let k = 0; k < 24; k++) { const { m, events, B, A } = start(200 + k, level), a = A[8 + k], v = A[0]; for (const o of A) if (o !== a && o !== v) o.state = 'dead'; v.bot = false; const g = makeGun('kestrel', 1), s = gunStats(g); g.mag = s.mag
    for (const [o, x, z] of [[a, -40, 72], [v, -40, 86]]) { o.state = 'alive'; o.x = x; o.z = z; o.y = world.floorAt(x, world.height(x, z) + 1, z); o.vx = o.vy = o.vz = 0; o.hp = 100; o.armor = 150; o.ground = true } a.guns = [g, null]; a.slot = 0; a.ammo[s.ammo] = 200; a.yaw = 0; let t = 0, f = 0; while (t < 5 && v.state === 'alive') { v.cmd.mx = Math.floor(t * 1.4 + k) % 3 - 1; if (!B.mindOf(a).mem[1]) a.yaw = 0; B.step(STEP); m.combat.step(STEP); m.time += STEP; t += STEP; for (const e of events.drain()) { if (e.type === 'shot' && e.id === a.id) shots++; if (e.type === 'hit' && e.by === a.id) { hits++; f ||= t } } } first += f || 5 } rate.push([hits / shots, first / 24]) }
  console.log('  hit rate, first hit after: ' + rate.map(r => `${(100 * r[0]).toFixed(0)}% ${r[1].toFixed(2)} s`).join(' | ')); assert.ok(rate[0][0] < rate[1][0] && rate[1][0] < rate[2][0]); assert.ok(rate[2][1] < rate[0][1]); assert.ok(rate[2][1] > .3, 'nobody is faster than a hand')
})

test('pitched roofs are avoided, and somebody lying on a container is helped from the ground', () => {
  const w = makeWorld({ seed: 1, size: 640 }), ev = new Events(), m = new Match({ seed: 7, world: w, events: ev, level: 1 }), B = m.bots, out = { x: 0, z: 0 }; let roofs = 0
  for (const h of w.buildings) for (const k of [-3, 3]) { const y = w.floorAt(h.x + k, 300, h.z + k); if (!(w.slick(h.x + k, y, h.z + k, out) > 0)) continue; roofs++; const p = B.flat(h.x + k, h.z + k); assert.equal(w.slick(p.x, w.floorAt(p.x, 300, p.z), p.z, out), 0, `a landing place on the roof of house ${h.id}`) }
  assert.ok(roofs > 10, 'the island has pitched roofs'); for (let i = 0; i < 60; i++) { m.step(1 / 60); ev.drain() }
  const [you, mate] = m.actors, free = []; for (let x = -280; x < 280 && free.length < 6; x += 1.5) for (let z = -280; z < 280 && free.length < 6; z += 1.5) { const g = w.height(x, z), y = w.floorAt(x, g + 3, z); if (g < w.water + .5 || y - g < 1.7 || y - g > 2.75 || w.slick(x, y, z, out) > 0 || w.buildings.some(b => Math.hypot(b.x - x, b.z - z) < 14) || free.some(q => Math.hypot(q.x - x, q.z - z) < 20)) continue
    const foot = [0, 1, 2, 3, 4, 5, 6, 7].map(i => ({ x: x + Math.sin(i * .785) * 1.9, z: z + Math.cos(i * .785) * 1.9, state: 'alive', vehicle: null })).find(p => { p.y = w.floorAt(p.x, y - .9, p.z); const e = w.path({ x: x + 9, y: w.height(x + 9, z), z }, p).at(-1); return e && Math.hypot(e.x - p.x, e.z - p.z) < .4 && Math.abs(e.y - p.y) < .4 && m.combat.canHelp(p, { x, y, z }) }); if (foot && Math.abs(w.floorAt(x + 9, w.height(x + 9, z) + 2.5, z) - w.height(x + 9, z)) < .2) free.push({ x, y, z }) }
  assert.ok(free.length > 2, 'there are containers and walls to lie on'); let saved = 0
  for (const q of free) { for (const a of m.actors) a.state = 'dead'; m.zone.on = false; you.bot = false; Object.assign(you, { x: q.x, y: q.y + .02, z: q.z, vx: 0, vy: 0, vz: 0, ground: true, state: 'down', hp: 100, bleed: 100 }); Object.assign(mate, { x: q.x + 9, y: w.height(q.x + 9, q.z), z: q.z, vx: 0, vy: 0, vz: 0, ground: true, state: 'alive', hp: 100, vehicle: null }); B.mindOf(mate).noWay = null
    for (let i = 0; i < 60 * 40 && you.state === 'down'; i++) { m.step(1 / 60); if (ev.drain().some(e => e.type === 'revive')) { saved++; break } } }
  assert.ok(saved >= free.length - 1, `${saved} of ${free.length} helped`)
})
