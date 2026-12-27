// Who beats whom: every gun against every other one, at five distances, in average and good hands and in the hands of somebody who has learned the recoil. All shots go through the real Combat: recoil, spread, falloff, bullets that travel, reloads.
// node scripts/combat-duels.mjs [fights a gun, distance and hand, 300] [json: one line of data instead of tables]
// Both start with the gun in hand, not yet aimed, on open ground, stepping left and right while aiming (slower beyond 60 m), two plates in the vest. The hand: it sees where the target was a moment ago, trembles, pulls back to
// the target as fast as it can (that is also what holds the recoil), shoots when the sight is near enough, in shorter bursts further away. Nobody's hits disturb the other, so a duel is
// won by whoever needs less time: the win rate of a pair comes from all pairs of their times.
import { Combat, GUNS, makeGun, gunStats } from '../src/combat/index.js'
import { makeActor } from '../src/core/actor.js'
import { Events } from '../src/core/events.js'
import { Rng } from '../src/core/rng.js'
import { makeWorld } from '../src/stub/world.js'
const N = +(process.argv[2] || 300), JSONOUT = process.argv[3] === 'json', DT = 1 / 60, FAR = [10, 25, 50, 100, 200], LONG = 12
export const HANDS = { average: { lag: .13, tremble: .5, pull: 9, lead: .6, head: .1, high: 1.15 }, good: { lag: .06, tremble: .24, pull: 17, lead: .92, head: .45, high: 1.3 }, trained: { lag: .06, tremble: .2, pull: 17, lead: .92, head: .5, high: 1.3, learned: .9 } }
const w = makeWorld(); w.solids.length = 0; w.vehicleSpots = []; Object.assign(w, { size: 640, ray: (ox, oy, oz, dx, dy, dz, max) => dy < -1e-6 && -oy / dy < max ? (HIT.t = -oy / dy, HIT) : null, near: () => NONE, floorAt: () => 0 })
const HIT = { t: 0, nx: 0, ny: 1, nz: 0, mat: 'dirt', solid: null }, NONE = []
// what the climb will do in the next step: somebody who has learned the gun pulls just that much down
const coming = a => (a.sim.kp2 + a.sim.kp1 * .36) * .36
// One magazine without letting go, at somebody who stands still: the climb is pulled down, nothing else is corrected. How many rounds hit, and how far it would have climbed without the hand.
function magazine(id, d, seed) {
  const ev = new Events(), A = [0, 1].map(i => { const a = makeActor(i, 'P' + i, i, i > 0); a.state = 'alive'; a.ground = true; a.hp = 100; a.guns[0] = makeGun(i ? 'kestrel' : id, 0); return a }), [me, foe] = A; foe.z = d; foe.yaw = Math.PI; foe.cmd.yaw = Math.PI
  const C = new Combat(w, A, ev, new Rng(seed)), st = gunStats(me.guns[0]); me.sim.gun = id + '0'; let hits = 0, shots = 0, up = 0; const to = () => Math.atan2(1.2 - me.sim.eye, d); me.pitch = to()
  for (let i = 0; i < 900 && shots < st.mag; i++) { foe.hp = 100; foe.armor = 100; foe.state = 'alive'; me.cmd.aim = true; me.cmd.fire = me.aimT > .99 && (st.auto || !me.cmd.fire); const k = coming(me); up += k; me.cmd.yaw = me.yaw; me.cmd.pitch = me.pitch - k; me.reloadT = 0; C.step(DT); for (const e of ev.drain()) { if (e.type === 'shot' && e.id === 0) shots++; if (e.type === 'hit' && e.by === 0) hits++ } }
  for (let i = 0; i < 40; i++) { me.cmd.fire = false; up += coming(me); me.cmd.yaw = me.yaw; me.cmd.pitch = me.pitch; C.step(DT); for (const e of ev.drain()) if (e.type === 'hit' && e.by === 0) hits++ }
  return [hits, up * 180 / Math.PI]
}
function fight(id, d, H, seed) {
  const ev = new Events(), A = [0, 1].map(i => { const a = makeActor(i, 'P' + i, i, i > 0); a.state = 'alive'; a.ground = true; a.hp = 100; a.armor = 100; a.guns[0] = makeGun(i ? 'kestrel' : id, 1); a.ammo[gunStats(a.guns[0]).ammo] = 300; return a }), [me, foe] = A
  foe.z = d; const C = new Combat(w, A, ev, new Rng(seed)), R = new Rng(seed + 999), st = gunStats(me.guns[0]), exact = st.kind === 'sniper' || st.kind === 'marksman', hist = [], g = () => { let s = 0; for (let i = 0; i < 6; i++) s += R.next(); return (s - 3) / .707 }
  me.sim.gun = id + '1'; foe.sim.gun = 'kestrel1'; foe.cmd.aim = true; let nx = g(), ny = g(), side = R.next() < .5 ? 1 : -1, mine = -side, turnT = .3 + R.next() * .6, myT = .3 + R.next() * .6, shots = 0, rest = 0, wait = 0; const head = R.next() < H.head * (exact || d > 30 ? 1 : .5), tau = .22, k = Math.sqrt(2 * DT / tau), pace = [0, 0]
  for (let i = 0; i < LONG * 60; i++) {
    if ((turnT -= DT) < 0) { side = -side; turnT = .35 + R.next() * .8 } if ((myT -= DT) < 0) { mine = -mine; myT = .35 + R.next() * .8 }
    foe.cmd.mx = side * (d > 60 ? .7 : 1); foe.cmd.yaw = Math.PI; foe.cmd.pitch = 0; me.cmd.mx = exact && d > 40 ? 0 : mine
    hist.push(foe.x, foe.vx); const n = hist.length / 2, was = Math.max(0, n - 1 - Math.round(H.lag * 60)), T = st.vel ? d / st.vel : 0, sx = hist[was * 2] + hist[was * 2 + 1] * (H.lag * .55 + T * H.lead), rocket = st.kind === 'launcher'
    nx += -nx * DT / tau + g() * k; ny += -ny * DT / tau + g() * k; const rad = H.tremble * Math.PI / 180 / st.zoom ** .75 * (.5 + .5 / Math.max(1, d / 25) ** .6), dz = foe.z - me.z, y = rocket ? .1 : head ? 1.62 : H.high, over = st.vel && !rocket ? (9.81 * d * d / 2 / st.vel ** 2 - d * Math.tan(st.drop)) * H.lead : 0
    const yaw = Math.atan2(sx - me.x, dz) + nx * rad, pitch = Math.atan2(y + over - me.sim.eye, Math.hypot(sx - me.x, dz)) + ny * rad * .8, q = 1 - Math.exp(-H.pull * DT); me.cmd.yaw = me.yaw + (yaw - me.yaw) * q; me.cmd.pitch = me.pitch + (pitch - me.pitch) * q - (H.learned || 0) * coming(me)
    // near enough? What the eye sees now, where the bullet would go
    const ex = Math.abs(Math.atan2(foe.x + foe.vx * T * H.lead - me.x, dz) - me.yaw) * d, ey = Math.abs(Math.atan2(y + over - me.sim.eye, dz) - me.pitch) * d, slow = st.gap > .5 || st.pellets > 1, loose = 1 + wait * .8, near = (st.auto && !slow ? ex < .5 && ey < .6 : exact ? ex < .2 * loose && ey < (head ? .16 : .3) * loose : st.pellets > 1 ? ex < .14 * loose && ey < .3 * loose : ex < .32 * loose && ey < .45 * loose), up = me.aimT > .92 || d < 15 && !exact && !rocket && (['smg', 'pistol', 'shotgun'].includes(st.kind) || me.aimT > .5)
    me.cmd.aim = true; const most = H.learned ? (st.kind === 'lmg' ? [99, 99, 30, 14, 8] : [99, 30, 16, 8, 5]) : st.kind === 'lmg' ? [99, 24, 12, 7, 5] : [99, 18, 9, 5, 3], b = most[FAR.indexOf(d)]; wait = near ? 0 : Math.min(2, wait + DT); rest -= DT; const fire = i > 1 && near && up && rest <= 0; me.cmd.fire = st.auto ? fire : fire && !me.cmd.fire
    C.step(DT); for (const e of ev.drain()) if (e.type === 'shot' && e.id === 0) { if (st.auto && ++shots % b === 0) rest = .16 }
    if (foe.state !== 'alive') return (i + 1) * DT
  }
  return 99
}
const IDS = Object.keys(GUNS), out = {}
for (const [hand, H] of Object.entries(HANDS)) {
  const time = {}; for (const id of IDS) time[id] = FAR.map((d, k) => Float64Array.from({ length: N }, (_, i) => fight(id, d, H, 1 + i * 7 + k * 100003)).sort())
  const beats = (a, b) => { let s = 0, lo = 0, hi = 0; for (const t of a) { while (lo < N && b[lo] < t) lo++; while (hi < N && b[hi] <= t) hi++; s += t > 90 ? (N - lo) / 2 : N - hi + (hi - lo) / 2 } return s / N / N }
  const pair = {}, win = {}; for (const a of IDS) { win[a] = []; pair[a] = {}; for (const b of IDS) pair[a][b] = FAR.map((_, k) => a === b ? .5 : beats(time[a][k], time[b][k])); for (let k = 0; k < 5; k++) win[a][k] = IDS.reduce((s, b) => s + (a === b ? 0 : pair[a][b][k]), 0) / (IDS.length - 1) }
  out[hand] = { win, pair, mid: Object.fromEntries(IDS.map(a => [a, time[a].map(t => t[N >> 1])])) }
  if (JSONOUT) continue
  const best = FAR.map((_, k) => [...IDS].sort((a, b) => win[b][k] - win[a][k])[0]); console.log(`\n${hand} hands: share of duels won against the other ${IDS.length - 1} guns (and seconds of the middle fight)\n${'gun'.padEnd(10)}${FAR.map(d => `${d} m`.padStart(13)).join('')}`)
  for (const a of IDS) console.log(a.padEnd(10) + FAR.map((_, k) => (`${Math.round(win[a][k] * 100)}%${best[k] === a ? '*' : ' '}` + (out[hand].mid[a][k] > 90 ? '  -  ' : out[hand].mid[a][k].toFixed(2).padStart(5))).padStart(13)).join(''))
  console.log('best:', best.map((b, k) => `${FAR[k]} m ${b}`).join(', '), '| never above half:', IDS.filter(a => Math.max(...win[a]) < .5).join(' ') || 'none')
}
if (!JSONOUT) {
  console.log(`\na full magazine with the climb pulled down, at somebody who stands still: rounds that hit\n${'gun'.padEnd(10)}rounds${[25, 50, 100].map(d => `${d} m`.padStart(9)).join('')}   climb of the magazine without a hand`)
  for (const a of IDS) if (GUNS[a].auto) { const T = [25, 50, 100].map(d => Array.from({ length: 24 }, (_, i) => magazine(a, d, 50 + i))); console.log(a.padEnd(10) + String(GUNS[a].mag).padStart(6) + T.map(q => (q.reduce((s, x) => s + x[0], 0) / q.length).toFixed(1).padStart(9)).join('') + `${T[0][0][1].toFixed(1)} deg`.padStart(14)) }
}
if (JSONOUT) console.log(JSON.stringify(out))
