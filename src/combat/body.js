// Where a person is: eyes, and the three shapes a bullet can hit. The people view and the bots use the same shapes, so what you see is what you hit.
export const EYE = { stand: 1.65, crouch: 1.1, slide: .84, prone: .36, down: .42, seat: 1.12 }
export const solidState = st => st === 'alive' || st === 'duel' || st === 'down' || st === 'fall' || st === 'chute'
const E = { x: 0, y: 0, z: 0 }
export function eyeOf(a, out = E) { out.x = a.x; out.y = a.y + a.eye; out.z = a.z; return out }
// head {x,y,z,r}; chest and legs from (x0,y0,z0) to (x1,y1,z1) with radius r.
export const blankParts = () => ({ head: { x: 0, y: 0, z: 0, r: .135 }, chest: { x0: 0, y0: 0, z0: 0, x1: 0, y1: 0, z1: 0, r: .23 }, legs: { x0: 0, y0: 0, z0: 0, x1: 0, y1: 0, z1: 0, r: .17 } })
const P = blankParts()
export function partsOf(a, out = P) {
  const h = a.sim ? a.sim.eye : a.eye, s = Math.sin(a.yaw), c = Math.cos(a.yaw), H = out.head, C = out.chest, L = out.legs
  if (h < .6) { // lying down: the head is where the eyes are, the body behind it
    H.x = a.x + s * .04; H.z = a.z + c * .04; H.y = a.y + .3
    C.x0 = a.x - s * .24; C.z0 = a.z - c * .24; C.x1 = a.x - s * .72; C.z1 = a.z - c * .72; C.y0 = C.y1 = a.y + .2; C.r = .22
    L.x0 = a.x - s * .85; L.z0 = a.z - c * .85; L.x1 = a.x - s * 1.6; L.z1 = a.z - c * 1.6; L.y0 = L.y1 = a.y + .12; L.r = .15
    return out
  }
  const low = Math.max(0, Math.min(1, (1.65 - h) / .55)), lean = .05 + low * .1
  H.x = a.x + s * lean * .6; H.z = a.z + c * lean * .6; H.y = a.y + h + .03
  C.x0 = C.x1 = a.x; C.z0 = C.z1 = a.z; C.y0 = a.y + h - .3; C.y1 = a.y + h * .6; C.r = .23
  L.x0 = L.x1 = a.x + s * low * .1; L.z0 = L.z1 = a.z + c * low * .1; L.y0 = a.y + h * .5; L.y1 = a.y + .12; L.r = .16 + low * .1
  return out
}
// Distance along the ray to a ball, or Infinity.
function ball(ox, oy, oz, dx, dy, dz, x, y, z, r) {
  const px = x - ox, py = y - oy, pz = z - oz, t = px * dx + py * dy + pz * dz, d = px * px + py * py + pz * pz - t * t
  return t > 0 && d < r * r ? t - Math.sqrt(r * r - d) : Infinity
}
// The same for a capsule: the closest points of the ray and the middle line.
function pill(ox, oy, oz, dx, dy, dz, q) {
  const ux = q.x1 - q.x0, uy = q.y1 - q.y0, uz = q.z1 - q.z0, wx = ox - q.x0, wy = oy - q.y0, wz = oz - q.z0
  const b = dx * ux + dy * uy + dz * uz, c = ux * ux + uy * uy + uz * uz, d = dx * wx + dy * wy + dz * wz, e = ux * wx + uy * wy + uz * wz, D = c - b * b
  let v = D > 1e-7 ? (e - b * d) / D : 0; v = v < 0 ? 0 : v > 1 ? 1 : v
  return ball(ox, oy, oz, dx, dy, dz, q.x0 + ux * v, q.y0 + uy * v, q.z0 + uz * v, q.r)
}
// What a ray hits of one person: fills hit.t, hit.part ('head', 'chest', 'legs') and hit.who when it is nearer than hit.t.
export function strike(a, ox, oy, oz, dx, dy, dz, hit) {
  const px = a.x - ox, py = a.y + .9 - oy, pz = a.z - oz, along = px * dx + py * dy + pz * dz
  if (along < -2 || along > hit.t + 2 || px * px + py * py + pz * pz - along * along > 4.4) return false
  const q = partsOf(a)
  let t = ball(ox, oy, oz, dx, dy, dz, q.head.x, q.head.y, q.head.z, q.head.r), part = 'head'
  const c = pill(ox, oy, oz, dx, dy, dz, q.chest); if (c < t) { t = c; part = 'chest' }
  if (a.vehicle === null) { const l = pill(ox, oy, oz, dx, dy, dz, q.legs); if (l < t) { t = l; part = 'legs' } }
  if (t >= hit.t) return false
  hit.t = t; hit.part = part; hit.who = a; return true
}
