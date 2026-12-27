// The yard of the second-chance duel: an old sea fort of granite and brick that soldiers have moved into. Sizes match the solids in src/world/plan.js.
// Long sides: six arched casemates each. Short sides: a low wall with a wire fence, the sea and the island behind it. 0 is the floor of the yard.
const T = (r, g, b) => [r * 255 | 0, g * 255 | 0, b * 255 | 0], rnd = (h, i) => { const v = Math.sin(h * 12.9898 + i * 78.233) * 43758.5453; return v - Math.floor(v) }
const ST = T(.8, .78, .73), ST2 = T(.72, .7, .65), CAP = T(.88, .86, .8), WET = T(.4, .42, .36), CON = T(.8, .79, .75), GREEN = T(.42, .47, .38), RUST = T(.62, .42, .3), GAL = T(.62, .64, .65), DARK = T(.24, .25, .26), BRK = T(.86, .78, .72), YEL = T(.86, .7, .22), OLIVE = T(.46, .47, .34)
const Z = 9.55, TOP = 4.2, R = 1.95, SPRING = 1.4
export function drawFort(G, M, near) {
  const ash = G.S('pavement', 1), con = G.S('plaster', 1), brick = G.S('brick_b', 1), pal = M.paint, lamp = G.S('smooth', .12), rubber = M.tyre
  const box = (x0, y0, z0, x1, y1, z1, m, t, o) => G.box(Math.min(x0, x1), y0, Math.min(z0, z1), Math.max(x0, x1), y1, Math.max(z0, z1), m, t, o)
  // the rock it stands on, and its outer walls down into the sea
  box(-17.9, -7, -15.4, 17.9, -2.7, 15.4, ash, WET, { skip: 'y' }); box(-17.6, -2.7, -15.1, 17.6, -.1, 15.1, ash, ST2, { skip: 'yY' }); box(-17.72, -.32, -15.22, 17.72, -.04, 15.22, con, CAP)
  for (const e of [-1, 1]) { for (let i = 0; i < 7; i++) { const x = -16.2 + i * 5.4; box(x - .6, -7, e * 15, x + .6, 2.8, e * 16.1, ash, i % 2 ? ST : ST2, { lo: .8 }); box(x - .66, 2.8, e * 15, x + .66, 3.02, e * 16.2, con, CAP) } for (let i = 0; i < 4; i++) { const z = -7.5 + i * 5; box(e * 17.5, -7, z - .6, e * 18.3, -.4, z + .6, ash, ST) } }
  // the floor: worn slabs with open joints, a drain along both sides
  G.quad([[-15, .004, -10], [15, .004, -10], [15, .004, 10], [-15, .004, 10]], [0, 1, 0], [[0, 0], [12, 0], [12, 8], [0, 8]], M.dirt, T(.56, .54, .5), null)
  if (near) for (let i = 0; i < 12; i++) for (let j = 0; j < 8; j++) { const x = -15 + i * 2.5, z = -10 + j * 2.5, k = rnd(i + 2, j + 7), u = rnd(i, j) * 2, v = rnd(j, i) * 2, w = .74 + .14 * k, t = k < .07 ? T(.5, .49, .47) : T(w, w * .985, w * .94), g = .011, s = 2.5 / con.size; G.quad([[x + g, .016, z + g], [x + 2.5 - g, .016, z + g], [x + 2.5 - g, .016, z + 2.5 - g], [x + g, .016, z + 2.5 - g]], [0, 1, 0], [[u, v], [u + s, v], [u + s, v + s], [u, v + s]], k < .07 ? M.stucco : con, t, null) }
  else G.quad([[-15, .016, -10], [15, .016, -10], [15, .016, 10], [-15, .016, 10]], [0, 1, 0], [[0, 0], [12.5, 0], [12.5, 8.3], [0, 8.3]], con, T(.8, .79, .75), null)
  if (near) {
    for (const e of [-1, 1]) for (let i = 0; i < 20; i++) box(-14.95 + i * 1.5, .012, e * 8.98, -13.5 + i * 1.5, .024, e * 9.24, M.plate, T(.5, .5, .5), { skip: 'y' })
    // yellow corners round the box in the middle, and a worn walkway line to each gate
    const c = Math.cos(.4636), s = Math.sin(.4636), line = (x0, z0, x1, z1, w, t) => { const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz), a = -dz / l * w / 2, b = dx / l * w / 2; G.quad([[x0 - a, .021, z0 - b], [x1 - a, .021, z1 - b], [x1 + a, .021, z1 + b], [x0 + a, .021, z0 + b]], [0, 1, 0], [[0, 0], [l, 0], [l, .1], [0, .1]], M.stucco, t, null) }, P = (x, z) => [x * c + z * s, -x * s + z * c]
    for (const a of [-1, 1]) for (const b of [-1, 1]) { const o = P(a * 1.6, b * 3.4), q = P(a * .7, b * 3.4), r = P(a * 1.6, b * 2.3); line(...o, ...q, .11, YEL); line(...o, ...r, .11, YEL) }
    for (const e of [-1, 1]) for (const z of [-1.75, 1.75]) for (let i = 0; i < 5; i++) if (rnd(i, e + z) > .12) line(e * (13.9 - i * 1.7), z, e * (12.7 - i * 1.7), z, .1, T(.86, .85, .8))
  }
  for (const e of [-1, 1]) side(e)
  for (const e of [-1, 1]) end(e)
  tower(); gun(); for (const x of [-1, 1]) for (const z of [-1, 1]) mast(x * 14.1, z * 11.3)

  function side(e) {
    const z = v => e * v, n = [0, 0, -e]
    box(-17.5, -.05, z(10), 17.5, TOP, z(15), ash, ST, { skip: near ? (e > 0 ? 'zyY' : 'ZyY') : 'yY' }); box(-17.3, TOP - .02, z(10.1), 17.3, TOP + .03, z(14.4), M.grass, T(.62, .68, .42), { skip: 'y' }); box(-17.6, TOP, z(14.3), 17.6, TOP + .95, z(15.05), ash, ST2, { lo: .85 }); box(-17.7, TOP + .95, z(14.2), 17.7, TOP + 1.1, z(15.15), con, CAP)
    box(-17.5, TOP - .24, z(9.42), 17.5, TOP + .06, z(10.3), con, CAP); if (!near) { for (let i = 0; i < 6; i++) box(-14.4 + i * 5, 0, z(9.97), -10.6 + i * 5, 2.9, z(10.02), i % 2 ? brick : pal, i % 2 ? BRK : GREEN); return }
    for (let i = 0; i < 7; i++) { const x = -15 + i * 5; box(Math.max(-15, x - .55), 0, z(Z), Math.min(15, x + .55), SPRING, z(10), ash, i % 2 ? ST : T(.84, .81, .75), { lo: .75 }); box(Math.max(-15, x - .6), 0, z(Z - .05), Math.min(15, x + .6), .42, z(10), con, ST2, { lo: .7 }); box(Math.max(-15, x - .6), SPRING - .1, z(Z - .04), Math.min(15, x + .6), SPRING + .08, z(10), con, CAP) }
    for (let i = 0; i < 6; i++) {
      const X = -12.5 + i * 5, N = 14, u = 1 / ash.size, p = k => { const a = Math.PI * (1 - k / N); return [X + Math.cos(a) * R, SPRING + Math.sin(a) * R] }, f = (a, b, c, d, zz, m, t, ao) => G.quad([[...a, z(zz)], [...b, z(zz)], [...c, z(zz)], [...d, z(zz)]], n, [a, b, c, d].map(q => [q[0] / m.size, q[1] / m.size]), m, t, ao)
      const hi = TOP - .24; f([X - 2.5, SPRING], [X - R, SPRING], [X - R, hi], [X - 2.5, hi], Z, ash, ST); f([X + R, SPRING], [X + 2.5, SPRING], [X + 2.5, hi], [X + R, hi], Z, ash, ST)
      for (let k = 0; k < N; k++) { const a = p(k), b = p(k + 1), g = 1.16, A = [X + (a[0] - X) * g, SPRING + (a[1] - SPRING) * g], B = [X + (b[0] - X) * g, SPRING + (b[1] - SPRING) * g], w = Math.PI * R / N; f(a, b, [b[0], hi], [a[0], hi], Z, ash, ST)
        // the ring of bricks standing on their heads, and the underside of the arch
        G.quad([[...a, z(Z - .035)], [...b, z(Z - .035)], [...B, z(Z - .035)], [...A, z(Z - .035)]], n, [[0, k * w / 2], [0, (k + 1) * w / 2], [.16, (k + 1) * w / 2], [.16, k * w / 2]], brick, k === N / 2 || k === N / 2 - 1 ? T(.95, .9, .82) : BRK, null)
        G.quad([[...a, z(Z - .035)], [...b, z(Z - .035)], [...b, z(10)], [...a, z(10)]], [X - (a[0] + b[0]) / 2, SPRING - (a[1] + b[1]) / 2, 0], [[k * w / 2, 0], [(k + 1) * w / 2, 0], [(k + 1) * w / 2, .25], [k * w / 2, .25]], brick, T(.7, .63, .58), [.75, .75, .5, .5]) }
      const kind = 'dbswbd'[e > 0 ? i : 5 - i], sh = [.55, .55, .85, .85], wall = (m, t) => G.quad([[X - 2, 0, z(9.995)], [X + 2, 0, z(9.995)], [X + 2, 3.45, z(9.995)], [X - 2, 3.45, z(9.995)]], n, [[X / m.size, 0], [(X + 4) / m.size, 0], [(X + 4) / m.size, 3.45 / m.size], [X / m.size, 3.45 / m.size]], m, t, sh)
      if (kind === 'd') { // steel double doors
        wall(brick, BRK); const w = 1.2, h = 2.42, t = i % 2 ? GREEN : T(.4, .45, .47); box(X - w - .12, 0, z(9.84), X + w + .12, h + .14, z(10), M.metal, DARK)
        for (const s of [-1, 1]) { box(X + s * .015, .05, z(9.79), X + s * w, h, z(9.86), pal, t); for (const y of [.35, 1.2, 2.05]) { box(X + s * .1, y - .04, z(9.75), X + s * (w - .06), y + .04, z(9.8), pal, t); box(X + s * (w - .02), y - .09, z(9.74), X + s * (w + .06), y + .09, z(9.82), M.metal, GAL) } G.rod([X + s * .16, .55, z(9.73)], [X + s * .16, 2.3, z(9.73)], .018, M.metal, GAL, 6); box(X + s * .1, 1.02, z(9.715), X + s * .3, 1.07, z(9.745), M.metal, GAL); box(X + s * .5, 1.45, z(9.784), X + s * .95, 1.75, z(9.79), M.smooth, s > 0 ? YEL : T(.85, .84, .8)); box(X + s * w, .02, z(9.788), X + s * .05, .22, z(9.79), M.rust, T(.9, .8, .7)) }
      } else if (kind === 'b') { wall(brick, T(.92, .84, .78)); for (const s of [-1, 1]) { box(X + s * .55 - .2, 2.1, z(9.93), X + s * .55 + .2, 2.45, z(10), M.metal, DARK); for (let q = 0; q < 5; q++) box(X + s * .55 - .18, 2.13 + q * .065, z(9.9), X + s * .55 + .18, 2.155 + q * .065, z(9.96), M.metal, GAL) } box(X - 1.2, .3, z(9.88), X - .5, 1.25, z(10), pal, T(.62, .64, .62)); box(X - .62, .7, z(9.865), X - .56, .82, z(9.89), M.metal, DARK); G.rod([X - .85, 1.25, z(9.94)], [X - .85, 3.1, z(9.94)], .025, M.metal, GAL, 6)
      } else if (kind === 's') { // roller shutter, half rusty
        wall(con, CON); box(X - 1.55, 0, z(9.86), X - 1.4, 2.7, z(10), M.metal, DARK); box(X + 1.4, 0, z(9.86), X + 1.55, 2.7, z(10), M.metal, DARK); box(X - 1.6, 2.55, z(9.72), X + 1.6, 2.95, z(10), pal, GAL); for (let q = 0; q < 24; q++) box(X - 1.4, .12 + q * .102, z(9.93 - .018 * (q % 2)), X + 1.4, .218 + q * .102, z(9.98), q < 3 ? M.rust : M.zinc, q < 3 ? T(.85, .72, .6) : T(.72, .74, .74)); for (let q = 0; q < 8; q++) box(X - 1.4 + q * .35, 0, z(9.9), X - 1.05 + q * .35, .13, z(9.98), M.smooth, q % 2 ? DARK : YEL)
      } else { wall(con, CON); box(X - 1.1, 1.25, z(9.9), X + 1.1, 2.15, z(10), con, CAP); box(X - .95, 1.4, z(9.885), X + .95, 2, z(9.91), M.smooth, T(.1, .11, .12)); for (let q = 0; q < 9; q++) G.rod([X - .8 + q * .2, 1.4, z(9.875)], [X - .8 + q * .2, 2, z(9.875)], .013, M.metal, RUST, 5); box(X + 1.3, .9, z(9.9), X + 1.62, 1.35, z(10), pal, T(.6, .2, .16)); box(X - 1.75, 0, z(9.8), X + 1.75, .1, z(10), con, ST2) }
      // a lamp over the arch
      box(X - .16, 3.62, z(Z - .1), X + .16, 3.72, z(Z), M.metal, DARK); box(X - .13, 3.5, z(Z - .2), X + .13, 3.63, z(Z - .02), lamp, T(.92, .9, .82))
    }
    // pipes and cables along the wall, a handrail on top
    G.rod([-14.9, 3.86, z(Z - .05)], [14.9, 3.86, z(Z - .05)], .03, M.metal, GAL, 6); for (let i = 0; i < 6; i++) { let q = [-15 + i * 5, 3.78, z(Z - .06)]; for (let k = 1; k <= 6; k++) { const a = k / 6, w = [-15 + i * 5 + a * 5, 3.78 - .1 * Math.sin(a * Math.PI), z(Z - .06)]; G.rod(q, w, .012, rubber, DARK, 4); q = w } }
    for (const x of [-15 + 5.75, 9.25]) G.rod([x * e, .02, z(Z - .07)], [x * e, TOP, z(Z - .07)], .055, pal, T(.5, .52, .5), 8)
    for (let i = 0; i <= 14; i++) { const x = -17.3 + i * 2.47; G.rod([x, TOP, z(9.7)], [x, TOP + 1.02, z(9.7)], .022, M.metal, GAL, 6) } for (const y of [.52, 1.02]) G.rod([-17.3, TOP + y, z(9.7)], [17.3, TOP + y, z(9.7)], .02, M.metal, GAL, 6)
    for (const x of [-9.4, 6.1]) { const X = x * e; G.lathe([[.2, 0], [.2, .7], [.42, .82], [.42, .95], [0, 1.08]], X, TOP, z(12.2), pal, T(.6, .62, .58), 12) }
    for (let i = 0; i < 9; i++) { const x = (-3.9 + i * .56) * e, r = i % 2 * .16; box(x - .27, TOP + .02 + r, z(9.98), x + .27, TOP + .2 + r, z(10.3), M.linen, T(.76 + .06 * rnd(i, 3), .7, .55), { lo: .7 }) }
  }
  function end(e) {
    const x = v => e * v; box(x(15), -.05, -10, x(15.6), 1.02, 10, con, CON, { lo: .75 }); box(x(14.95), 1.02, -10, x(15.65), 1.1, 10, con, CAP); box(x(15.6), -.05, -10, x(17.6), .0, 10, ash, ST2)
    for (const s of [-1, 1]) { box(x(14.85), 0, s * 1.7, x(15.75), 3.2, s * 2.6, ash, ST, { lo: .75 }); box(x(14.77), 3.2, s * 1.62, x(15.83), 3.36, s * 2.68, con, CAP); if (near) { box(x(14.8), 2.5, s * 2.02, x(14.86), 2.72, s * 2.3, lamp, T(.92, .9, .82)); box(x(14.835), 1.35, s * 2, x(14.86), 1.75, s * 2.3, M.smooth, s > 0 ? T(.72, .2, .15) : YEL) } }
    box(x(15.24), .05, -1.7, x(15.34), 2.7, 1.7, pal, OLIVE); if (!near) return
    for (const s of [-1, 1]) { for (const y of [.12, 1.3, 2.62]) box(x(15.18), y, s * .02, x(15.24), y + .09, s * 1.68, pal, OLIVE); for (const z of [.03, .84, 1.6]) box(x(15.18), .12, s * z, x(15.24), 2.7, s * (z + .08), pal, OLIVE); box(x(15.17), 1.05, s * .1, x(15.2), 1.3, s * .16, M.metal, GAL); box(x(15.225), .14, s * .12, x(15.236), .5, s * 1.6, M.rust, T(.9, .8, .7)) }
    // wire: posts with bent arms, strands, a rusty coil on top
    for (const s of [-1, 1]) {
      const a = 2.7, b = 9.9, n = 3; for (let i = 0; i <= n; i++) { const z = s * (a + (b - a) * i / n); G.rod([x(15.3), 1.1, z], [x(15.3), 3.15, z], .034, M.metal, GAL, 7); G.rod([x(15.3), 3.13, z], [x(15.62), 3.5, z], .026, M.metal, GAL, 6); if (i && i < n) G.rod([x(15.3), 2.6, z], [x(16.1), 1.1, z], .02, M.metal, GAL, 5) }
      for (let k = 0; k < 9; k++) G.rod([x(15.3), 1.3 + k * .22, s * a], [x(15.3), 1.3 + k * .22, s * b], .006 + .004 * (k % 4 === 0), M.metal, GAL, 3); for (let k = 0; k < 3; k++) G.rod([x(15.38 + k * .1), 3.22 + k * .12, s * a], [x(15.38 + k * .1), 3.22 + k * .12, s * b], .006, M.metal, GAL, 3)
      for (let k = 0; k <= 44; k++) { const z = s * (a + (b - a) * k / 44); G.rod([x(15.3), 1.1, z], [x(15.3), 3.08, z], .0045, M.metal, GAL, 3) }
      let q = null; const L = 26 * 9; for (let k = 0; k <= L; k++) { const v = k / 9 * 6.2832, w = [x(15.36 + Math.cos(v) * .21), 3.52 + Math.sin(v) * .21, s * (a + (b - a) * k / L)]; if (q) G.rod(q, w, .009, M.metal, T(.6, .5, .42), 3); q = w }
      box(x(15.26), 1.75, s * 5.2, x(15.285), 2.15, s * 5.8, M.smooth, YEL); box(x(15.252), 1.82, s * 5.27, x(15.262), 1.9, s * 5.73, M.smooth, DARK); box(x(15.252), 1.96, s * 5.27, x(15.262), 2.01, s * 5.73, M.smooth, DARK)
    }
  }
  // Fire control tower on the north rampart: the mark you see from the whole island.
  function tower() {
    const z = 12.6; box(-1.9, TOP, z - 1.7, 1.9, 7.3, z + 1.7, con, CON, { lo: .8, skip: 'y' }); box(-2.15, 7.3, z - 1.95, 2.15, 7.55, z + 1.95, con, CAP); box(-1.95, 7.55, z - 1.75, 1.95, 8.15, z + 1.75, con, CON); box(-1.8, 8.15, z - 1.6, 1.8, 8.75, z + 1.6, lamp, T(.12, .15, .17)); box(-2.4, 8.75, z - 2.2, 2.4, 9.02, z + 2.2, con, CAP, { lo: .6 })
    for (const X of [-1, 1]) for (const Y of [-1, 1]) box(X * 1.95, 8.15, z + Y * 1.75, X * 1.7, 8.75, z + Y * 1.5, con, CON); G.rod([1.2, 9, z + .8], [1.2, 15, z + .8], .045, M.metal, T(.75, .74, .72), 6); if (!near) return
    for (const X of [-.65, .65]) box(X - .03, 8.15, z - 1.64, X + .03, 8.75, z - 1.58, M.metal, DARK); box(-1.2, 5.2, z - 1.74, -.2, 5.9, z - 1.69, lamp, T(.12, .15, .17)); box(-1.3, 5.1, z - 1.78, -.1, 5.2, z - 1.68, con, CAP); box(.55, TOP, z - 1.75, 1.45, 6.25, z - 1.69, pal, GREEN); box(1.38, 5.2, z - 1.8, 1.42, 5.35, z - 1.74, M.metal, GAL)
    for (const X of [-1.75, -1.35]) G.rod([X, TOP, z - 1.82], [X, 8.9, z - 1.82], .02, M.metal, GAL, 5); for (let i = 0; i < 15; i++) G.rod([-1.75, TOP + .25 + i * .3, z - 1.82], [-1.35, TOP + .25 + i * .3, z - 1.82], .014, M.metal, GAL, 4)
    for (const [y, l] of [[11.4, .9], [12.6, .7], [13.8, .5]]) for (const [a, b] of [[1, 0], [0, 1]]) G.rod([1.2 - a * l, y, z + .8 - b * l], [1.2 + a * l, y, z + .8 + b * l], .014, M.metal, GAL, 4)
    for (const [X, Y] of [[-2.2, -2], [2.2, -2], [-2.2, 2], [2.2, 2]]) for (let q = 0; q < 1; q++) G.rod([X, 9, z + Y], [X, 9.9, z + Y], .02, M.metal, GAL, 5); for (const y of [9.45, 9.9]) { for (const Y of [-2, 2]) G.rod([-2.2, y, z + Y], [2.2, y, z + Y], .016, M.metal, GAL, 5); for (const X of [-2.2, 2.2]) G.rod([X, y, z - 2], [X, y, z + 2], .016, M.metal, GAL, 5) }
    G.lathe([[.05, 0], [.05, .6], [.5, .72], [.62, .95], [.6, .97], [0, .8]], -1, 9.02, z + .3, pal, T(.8, .8, .78), 16); G.rod([-1, 9.8, z + .3], [-1, 10.25, z + .3], .02, M.metal, GAL, 5)
  }
  // The old gun on the south rampart still points out to sea.
  function gun() {
    const z = -12.4, y = TOP; G.lathe([[1.7, 0], [1.7, .28], [1.45, .34], [0, .34]], 0, y, z, con, CAP, near ? 24 : 10); G.lathe([[.85, .3], [.85, .55], [.6, .7], [.6, 1], [0, 1]], 0, y, z, pal, OLIVE, near ? 18 : 8); for (const s of [-1, 1]) box(s * .38, y + .9, z - .5, s * .56, y + 1.85, z + .6, pal, OLIVE)
    G.rod([0, y + 1.55, z + 1.1], [0, y + 1.62, z - .7], .27, pal, OLIVE, near ? 14 : 7, { caps: 1, r1: .24 }); G.rod([0, y + 1.62, z - .7], [0, y + 1.9, z - 4.6], .16, pal, OLIVE, near ? 12 : 6, { caps: 1, r1: .11 }); box(-1.25, y + .8, z - .72, 1.25, y + 2.35, z - .62, pal, OLIVE); if (!near) return
    G.rod([.7, y + 1.3, z + .3], [.7, y + 1.3, z + .36], .24, M.metal, GAL, 14); G.rod([-.62, y + 1.55, z], [.62, y + 1.55, z], .1, M.metal, DARK, 10); for (let i = 0; i < 5; i++) G.rod([3 + i * .26, y + .16, z - .4], [3 + i * .26, y + .16, z + .5], .115, pal, i % 2 ? OLIVE : T(.6, .5, .25), 10, { caps: 1 })
    G.rod([-7.5, y, z], [-7.5, y + 6.2, z], .05, pal, T(.85, .85, .83), 8); const N = 10; for (let i = 0; i < N; i++) { const p = k => [-7.5 - k / N * 1.7, Math.sin(k * .9) * .11 * k / N], a = p(i), b = p(i + 1); for (const f of [1, -1]) G.quad([[a[0], y + 5, z + a[1]], [b[0], y + 5 - .012 * i, z + b[1]], [b[0], y + 6 - .012 * i, z + b[1]], [a[0], y + 6, z + a[1]]], [f * .3 * (b[1] - a[1]) * 10, 0, f], [[0, 0], [.4, 0], [.4, 2], [0, 2]], M.linen, i < 5 ? T(.82, .36, .16) : T(.86, .85, .8), null) }
  }
  function mast(x, z) {
    const s = z > 0 ? -1 : 1, y = TOP; box(x - .4, y, z - .4, x + .4, y + .3, z + .4, con, CAP); G.rod([x, y + .3, z], [x, y + 5.4, z], .1, M.metal, GAL, near ? 10 : 5, { r1: .06 }); G.rod([x - 1.15, y + 5.3, z], [x + 1.15, y + 5.3, z], .045, M.metal, GAL, 6)
    for (let i = 0; i < 4; i++) { const X = x - .96 + i * .64, a = .55, c = Math.cos(a), q = Math.sin(a), P = (u, v, w) => [X + u, y + 5.32 + v * c - w * q, z + s * (w * c + v * q)], f = [[-.24, -.02, .16], [.24, -.02, .16], [.24, .36, .16], [-.24, .36, .16]].map(k => P(...k)), b = [[-.17, .03, -.02], [.17, .03, -.02], [.17, .31, -.02], [-.17, .31, -.02]].map(k => P(...k)); G.quad(f, [0, -q, s * c], [[0, 0], [1, 0], [1, 1], [0, 1]], lamp, T(.9, .92, .93), null); if (!near) continue; G.quad(b, [0, q, -s * c], [[0, 0], [1, 0], [1, 1], [0, 1]], M.metal, DARK, null); for (let k = 0; k < 4; k++) { const m = (k + 1) % 4, A = f[k], B = f[m], C = b[m], D = b[k], u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], v = [D[0] - A[0], D[1] - A[1], D[2] - A[2]], o = [A[0] + C[0] - 2 * X, A[1] + C[1] - 2 * P(0, .17, .07)[1], A[2] + C[2] - 2 * P(0, .17, .07)[2]]; let N = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = Math.hypot(...N) * (N[0] * o[0] + N[1] * o[1] + N[2] * o[2] < 0 ? -1 : 1); N = N.map(g => g / l); G.quad([A, B, C, D], N, [[0, 0], [.5, 0], [.5, .2], [0, .2]], M.metal, DARK, null) } }
    if (near) for (const e of [-1, 1]) G.rod([x, y + 3.4, z], [x + e * 1.6, y + .05, z + s * -.9], .008, M.metal, GAL, 3)
  }
}
