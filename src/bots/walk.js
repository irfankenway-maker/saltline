// Getting somewhere: ask for a way (they wait in a queue, one search a step for everybody), follow it, open doors, notice when stuck. And driving along the roads.
import { clamp, wrap } from './mind.js'
import { say } from './talk.js'
const hyp = Math.hypot
// kind: what for. r: near enough. run: 2 sprint, 1 run, 0 walk
const CALM = { spot: 1, item: 1, zone: 1, follow: 1, shop: 1, contract: 1, job: 1, post: 1, roam: 1, car: 1 }
const DOWN = { x: 0, z: 0 }
export function go(B, b, a, kind, x, y, z, r = 1, run = 1) {
  if (B.world.slick(x, y, z, DOWN) > 0) { const p = B.flat(x, z); x = p.x; z = p.z; y = B.world.floorAt(x, y + 1, z) } // a pitched roof is no place to go to
  const g = b.goal; if (g && g.k === kind && hyp(g.x - x, g.z - z) < Math.max(1.2, r * .7) && Math.abs(g.y - y) < 1.5) { g.run = run; return }
  // Back to the plan he only just dropped, twice in a row: he cannot make up his mind. People then simply do one of the two.
  if (g && !b.at && CALM[g.k] && CALM[kind]) { const w = b.was; if (w && w.k === kind && B.now - w.t < 4 && hyp(w.x - x, w.z - z) < 14) { b.flip = (b.flip || 0) + 1; if (b.flip > 1) { b.flip = 0; b.holdT = B.now + 3 + b.patience * 3 } } b.was = { k: g.k, x: g.x, z: g.z, t: B.now } }
  b.goal = { k: kind, x, y, z, r, run, t: B.now }; b.path.length = 0; b.pi = 0; b.stuck = 0; b.at = false; b.rem = 1e9; b.tries = 0; b.wrong = 0
  if (hyp(x - a.x, z - a.z) < 7 && Math.abs(y - a.y) < .7 && B.world.clear(a.x, a.y + .45, a.z, x, y + .45, z)) { b.path.push(x, y, z, -1); return }
  B.ask(b)
}
export function halt(b) { b.goal = null; b.path.length = 0; b.pi = 0; b.at = false }
// A search is done for this one: called by the queue.
export function route(B, b, a) {
  const g = b.goal; b.ask = 0; if (!g) return; const p = B.world.path({ x: a.x, y: a.y, z: a.z }, { x: g.x, y: g.y, z: g.z }); b.path.length = 0; b.pi = 0; b.rem = 1e9
  if (!p.length) { b.fails++; b.bad[g.k + Math.round(g.x / 3) + ',' + Math.round(g.z / 3)] = B.now; b.goal = null; return }
  // Help for somebody on a roof without stairs: the way ends somewhere below. Say so and stay useful instead of standing there.
  if (b.saves && g.k.startsWith('revive')) { const e = p[p.length - 1]; if (Math.abs(e.y - g.y) > 1.6 || g.k === 'revive' && hyp(e.x - g.x, e.z - g.z) > 2.6) { const o = B.by[b.saves], low = Math.abs(e.y - g.y) < 2.9; b.noWay = { id: o.id, x: o.x, y: o.y, z: o.z, t: B.now, n: 0, low }; if (low) { b.goal = null; b.due = 0; return } b.saves = 0; b.goal = null; b.due = 0; say(B, b, a, 'noway', {}, .9); return } }
  for (let i = 0; i < p.length; i++) b.path.push(Math.round(p[i].x * 100) / 100, Math.round(p[i].y * 100) / 100, Math.round(p[i].z * 100) / 100, p[i].door ?? -1)
}
export const isBad = (B, b, kind, x, z) => { const t = b.bad[kind + Math.round(x / 3) + ',' + Math.round(z / 3)]; return t !== undefined && B.now - t < 40 }
// The direction to walk in now, into out {x, z, len, turn}. True when there.
export function follow(B, b, a, dt, out) {
  out.x = out.z = out.len = out.turn = 0; out.last = false; const g = b.goal; if (!g) return false
  const gd = hyp(g.x - a.x, g.z - a.z); if (gd < g.r && Math.abs(g.y - a.y) < 1.7) { b.at = true; b.stuck = 0; return true } b.at = false
  const P = b.path, n = P.length / 4; if (!n) { if (!b.ask) B.ask(b); return false }
  let i = b.pi; const wide = a.act === 'sprint' ? .75 : .42
  for (; i < n - 1; i++) {
    const X = P[i * 4], Z = P[i * 4 + 2], x = X - a.x, z = Z - a.z, d = hyp(x, z); if (Math.abs(P[i * 4 + 1] - a.y) > .95 || shut(B, P[i * 4 + 3])) break; if (d < wide) continue
    // gone by it: only counts when close to the line, or people cut the corner of a landing and end up on the next flight
    const nx = P[i * 4 + 4] - X, nz = P[i * 4 + 6] - Z, l = hyp(nx, nz) || 1, on = -(x * nx + z * nz) / l, off = Math.abs(x * nz - z * nx) / l; if (!(on > 0 && on < l + .5 && off < .38 && Math.abs(P[i * 4 + 1] + (P[i * 4 + 5] - P[i * 4 + 1]) * Math.min(1, on / l) - a.y) < .9)) break
  }
  if (i > b.pi) b.pi = i; const X = P[i * 4], Y = P[i * 4 + 1], Z = P[i * 4 + 2], last = i === n - 1; let x = X - a.x, z = Z - a.z, d = hyp(x, z); if (last && d < .45 && Math.abs(Y - a.y) < 1.5) { b.at = true; b.stuck = 0; return true }
  // keep to the line between the last point and the next: that is where the floor and the stairs are
  let want = Y; if (i > 0) { const px = P[i * 4 - 4], pz = P[i * 4 - 2], py = P[i * 4 - 3], lx = X - px, lz = Z - pz, l = hyp(lx, lz); if (l > .5) { const t = clamp(((a.x - px) * lx + (a.z - pz) * lz) / (l * l), 0, 1), q = Math.min(1, t + (Math.abs(Y - py) > .5 ? .7 : 1.8) / l); x = px + lx * q - a.x; z = pz + lz * q - a.z; want = py + (Y - py) * t } }
  const l = hyp(x, z) || 1; out.x = x / l; out.z = z / l; out.len = d; out.turn = 0; if (!last) { const x2 = P[i * 4 + 4] - X, z2 = P[i * 4 + 6] - Z, q = hyp(x2, z2) || 1; out.turn = 1 - (out.x * x2 + out.z * z2) / q }
  if (Math.abs(want - a.y) > 1.35 && a.ground !== false && i > 0) { b.wrong = (b.wrong || 0) + dt; if (b.wrong > .25) { b.wrong = 0; b.tries = (b.tries || 0) + 1; if (b.tries < 6) B.ask(b); else return drop(B, b, a, g, out) } } else b.wrong = 0 // another floor than the way: ask again
  out.last = last; const door = P[i * 4 + 3]; if (d < 1.9 && shut(B, door)) { const D = B.world.doors[door]; b.use = { k: 'door', id: door, x: D.x, y: D.y + 1.1, z: D.z, t: B.now }; if (d < .9) { out.x *= -.3; out.z *= -.3 } }
  // not getting on (measured by what is left of the way, not by wobbling about): jump, step aside, look for another way, give up
  b.stuckT = (b.stuckT || 0) + dt; if (b.stuckT > .5) { b.stuckT = 0; let rem = d; for (let k = i; k < n - 1; k++) rem += hyp(P[k * 4 + 4] - P[k * 4], P[k * 4 + 6] - P[k * 4 + 2]); if (rem < (b.rem ?? 1e9) - .5) { b.rem = rem; b.stuck = 0 } else if (!b.use && a.reviveT === 0 && !b.still && !(b.pauseT > B.now)) { b.stuck++; if (b.stuck === 2 || b.stuck === 6) b.hop = 1; if (b.stuck === 3 || b.stuck === 7) { b.side = B.rng.next() < .5 ? -1 : 1; b.dodge = B.now + .45 } if (b.stuck === 5) { b.tries = (b.tries || 0) + 1; if (b.tries < 6) B.ask(b) } if (b.stuck > 9 || b.tries > 5) return drop(B, b, a, g, out) } }
  if (b.dodge > B.now) { const q = out.x; out.x = out.x * .3 - out.z * b.side; out.z = out.z * .3 + q * b.side }
  return false
}
// This way does not work: remember that for a while and think of something else.
function drop(B, b, a, g, out) { const k = g.k + Math.round(g.x / 3) + ',' + Math.round(g.z / 3); b.bad[k] = B.now; B.stuckN++; if (B.lost) B.lost.push([g.k, Math.round(a.x), Math.round(a.y), Math.round(a.z), Math.round(g.x), Math.round(g.y), Math.round(g.z)]); halt(b); b.fails++; b.stuck = 0; b.tries = 0; out.x = out.z = 0; out.len = 0; b.due = 0; return false }
const shut = (B, id) => id >= 0 && B.world.doors[id] && !B.world.doors[id].open
// A direction in the world becomes stick or keys, seen from where he looks.
export function steer(a, x, z, k = 1) { const s = Math.sin(a.yaw), c = Math.cos(a.yaw); a.cmd.mz = clamp((x * s + z * c) * k, -1, 1); a.cmd.mx = clamp((-x * c + z * s) * k, -1, 1) }

// ---- Cars. The roads as a net: points every dozen metres, joined where roads meet.
export function roadNet(world) {
  const N = [], E = []; const add = (x, z, y) => { for (let i = 0; i < N.length; i++) if (hyp(N[i].x - x, N[i].z - z) < 7) return i; N.push({ x, z, y }); E.push([]); return N.length - 1 }, join = (a, b) => { if (a !== b && !E[a].includes(b)) { E[a].push(b); E[b].push(a) } }
  for (const r of world.roads || []) { if (r.w < 3) continue; let last = -1, px = 1e9, pz = 0; for (let i = 0; i < r.pts.length; i++) { const p = r.pts[i]; if (hyp(p.x - px, p.z - pz) < 11 && i < r.pts.length - 1) continue; const k = add(p.x, p.z, p.y); if (last >= 0) join(last, k); last = k; px = p.x; pz = p.z } }
  const part = new Array(N.length).fill(-1); for (let i = 0; i < N.length; i++) if (part[i] < 0) { const q = [i]; part[i] = i; while (q.length) for (const v of E[q.pop()]) if (part[v] < 0) { part[v] = i; q.push(v) } }
  return { N, E, part }
}
const reach = (net, p, far, part = -1) => { let b = -1, d = far; for (let i = 0; i < net.N.length; i++) { if (part >= 0 && net.part[i] !== part) continue; const e = hyp(net.N[i].x - p.x, net.N[i].z - p.z); if (e < d) { d = e; b = i } } return b }
export const nearRoad = (net, x, z) => { let b = -1, d = 1e9; for (let i = 0; i < net.N.length; i++) { const e = hyp(net.N[i].x - x, net.N[i].z - z); if (e < d) { d = e; b = i } } return [b, d] }
export function drivePath(net, from, to) {
  // The car may stand in a yard and the goal off the road: the nearest road points that belong together, and the drive must bring us much closer.
  const s = reach(net, from, 75), t = s < 0 ? -1 : reach(net, to, 150, net.part[s]); if (s < 0 || t < 0 || s === t || hyp(net.N[t].x - to.x, net.N[t].z - to.z) > hyp(from.x - to.x, from.z - to.z) - 45) return null
  const n = net.N.length, D = new Float64Array(n).fill(1e9), P = new Int32Array(n).fill(-1), done = new Uint8Array(n); D[s] = 0
  for (; ;) { let u = -1, m = 1e9; for (let i = 0; i < n; i++) if (!done[i] && D[i] < m) { m = D[i]; u = i } if (u < 0) return null; if (u === t) break; done[u] = 1; for (const v of net.E[u]) { const d = m + hyp(net.N[u].x - net.N[v].x, net.N[u].z - net.N[v].z); if (d < D[v]) { D[v] = d; P[v] = u } } }
  const out = []; for (let i = t; i >= 0; i = P[i]) out.unshift(Math.round(net.N[i].z * 10) / 10), out.unshift(Math.round(net.N[i].x * 10) / 10); return out
}
// At the wheel. False: get out.
export function wheel(B, b, a, car, dt) {
  const w = b.car, P = w.p, c = a.cmd; let i = w.i; while (i < P.length - 2 && hyp(P[i] - car.x, P[i + 1] - car.z) < 9 + Math.abs(car.u) * .35) i += 2; w.i = i
  const dx = P[i] - car.x, dz = P[i + 1] - car.z, d = hyp(dx, dz); if (i >= P.length - 2 && d < 13) return false
  const off = wrap(Math.atan2(dx, dz) - car.yaw), v = Math.abs(car.u), top = Math.abs(off) > .7 ? 6 : Math.abs(off) > .3 ? 11 : 15 + b.nerve * 7; w.t = (w.t || 0) + dt
  if (w.back > 0) { w.back -= dt; c.mz = -1; c.mx = off > 0 ? 1 : -1; return true }
  if (w.t > 1.2) { w.t = 0; if (hyp(car.x - (w.x ?? 1e9), car.z - (w.z ?? 1e9)) < 1.4) { w.bad = (w.bad || 0) + 1; w.back = .9 + B.rng.next() * .7; if (w.bad > 5) return false } w.x = car.x; w.z = car.z }
  c.mx = clamp(-off * 2.4, -1, 1); c.mz = v < top ? 1 : v > top + 4 ? -.6 : 0; c.jump = false; return true
}
