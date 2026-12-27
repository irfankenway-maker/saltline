// A flat field with a few boxes, same interface as src/world/index.js, so every part can be built and tested alone.
export function makeWorld() {
  const box = (x, z, hx, hy, hz, mat = 'concrete') => ({ x, y: hy, z, hx, hy, hz, ry: 0, mat })
  const solids = [box(10, 10, 3, 1.5, .2), box(-12, 6, .2, 1.5, 4), box(0, 25, 5, 3, 5), box(18, -8, 1, .6, 1, 'wood')]
  const height = () => 0
  const ray = (ox, oy, oz, dx, dy, dz, max = 1e3) => {
    let best = null
    if (dy < 0 && -oy / dy <= max) best = { t: -oy / dy, nx: 0, ny: 1, nz: 0, mat: 'grass', solid: null }
    for (const s of solids) {
      let a = 0, b = best ? best.t : max, n = null
      for (const [o, d, c, h, ax] of [[ox, dx, s.x, s.hx, 0], [oy, dy, s.y, s.hy, 1], [oz, dz, s.z, s.hz, 2]]) {
        if (Math.abs(d) < 1e-9) { if (Math.abs(o - c) > h) { a = 1; b = 0 } continue }
        let p = (c - h - o) / d, q = (c + h - o) / d; const sg = p < q ? -1 : 1; if (p > q) [p, q] = [q, p]
        if (p > a) { a = p; n = [ax, sg] } if (q < b) b = q
      }
      if (a <= b && n) best = { t: a, nx: n[0] === 0 ? n[1] : 0, ny: n[0] === 1 ? n[1] : 0, nz: n[0] === 2 ? n[1] : 0, mat: s.mat, solid: s }
    }
    return best
  }
  return {
    size: 200, seed: 1, height, solids, ray, water: -5,
    near: (x, z, r) => solids.filter(s => Math.abs(s.x - x) < r + s.hx && Math.abs(s.z - z) < r + s.hz),
    floorAt: (x, y, z) => { let f = 0; for (const s of solids) { const t = s.y + s.hy; if (t <= y + .5 && Math.abs(x - s.x) < s.hx && Math.abs(z - s.z) < s.hz) f = Math.max(f, t) } return f },
    path: (a, b) => [{ x: b.x, y: 0, z: b.z }],
    cover: () => [{ x: 10, y: 0, z: 8, nx: 0, nz: 1, h: 1.5 }],
    doors: [], toggleDoor() {}, buildings: [], pois: [{ name: 'Test field', x: 0, z: 0, r: 60 }],
    lootSpots: [{ x: 4, y: 0, z: 4, tier: 1 }], buySpots: [{ x: -4, y: 0, z: 4, ry: 0 }], vehicleSpots: [{ x: 20, y: 0, z: 20, ry: 0, kind: 'truck' }],
    duelArena: { x: 0, y: 0, z: 0, spawns: [{ x: -8, y: 0, z: 0, yaw: Math.PI / 2 }, { x: 8, y: 0, z: 0, yaw: -Math.PI / 2 }] },
    save: () => ({}), load() {},
  }
}
