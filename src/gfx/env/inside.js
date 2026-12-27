// How the rooms are decorated: walls, floor, ceiling and curtains for each room, chosen by what the room is for and by the
// house, so that no two rooms that touch look alike. Colours are written the way they look, not as light.
const rnd = (h, i) => { const v = Math.sin(h * 12.9898 + i * 78.233) * 43758.5453; return v - Math.floor(v) }
const C = { white: [.98, .97, .94], cream: [.97, .93, .83], sand: [.93, .86, .74], sage: [.79, .86, .76], mist: [.77, .85, .9], rose: [.94, .82, .76], ochre: [.94, .8, .55], clay: [.86, .63, .51], moss: [.54, .64, .55], night: [.48, .57, .67], stone: [.83, .82, .79], sea: [.7, .87, .86], pine: [.42, .53, .47], oak: [.8, .64, .46], plum: [.68, .52, .54] }
// a: surface and colour of the wall. low: another surface up to a height, with a rail on top. one: a surface for a single wall. g: which looks count as alike.
const L = (g, a, c, o) => ({ g, a, c: C[c] || c, ...o }), low = (a, c, h = .98, rail = 'white') => ({ low: { a, c: C[c] || c, h, rail: C[rail] } }), one = (a, c) => ({ one: { a, c: C[c] || c } })
const WALLS = {
  living: [L(1, 'paper_a', 'sand'), L(2, 'stucco', 'sage', low('panel', 'white')), L(3, 'stucco', 'cream', one('stucco', 'clay')), L(4, 'stucco', 'cream', one('brick_a', [1, .96, .92])), L(5, 'paper_b', 'mist', low('panel', 'white')), L(6, 'stucco', 'ochre'), L(7, 'paper_a', 'sage', low('panel', 'pine', .98, 'pine')), L(8, 'stucco', 'white', one('stucco', 'night'))],
  bedroom: [L(9, 'paper_b', 'rose'), L(5, 'stucco', 'mist'), L(7, 'paper_a', 'sage'), L(10, 'stucco', 'cream', low('panel', 'white', 1.1)), L(8, 'stucco', 'white', one('paper_a', 'night')), L(3, 'stucco', 'sand', one('stucco', 'plum')), L(2, 'stucco', 'sage'), L(6, 'paper_b', 'ochre')],
  kitchen: [L(11, 'stucco', 'cream', low('tile_w', 'white', 1.5)), L(2, 'stucco', 'sage', low('tile_w', 'white', 1.5)), L(12, 'stucco', 'white', low('tile_w', 'sea', 1.5)), L(6, 'stucco', 'ochre', low('panel', 'white')), L(5, 'stucco', 'mist', low('tile_w', 'cream', 1.5))],
  bath: [L(13, 'stucco', 'white', low('tile_w', 'white', 2.1)), L(12, 'stucco', 'white', low('tile_w', 'sea', 1.5)), L(14, 'stucco', 'cream', low('tile_w', 'sand', 2.1)), L(5, 'stucco', 'mist', low('panel', 'white', 1.2))],
  office: [L(8, 'stucco', 'white', one('stucco', 'night')), L(15, 'stucco', 'white', low('stucco', 'stone', 1.1, 'stone')), L(2, 'stucco', 'cream', low('stucco', 'moss', 1.1, 'pine')), L(3, 'stucco', 'white', one('stucco', 'clay')), L(5, 'stucco', 'mist')],
  store: [L(16, 'stucco', 'stone'), L(17, 'block', 'white'), L(10, 'stucco', 'cream')],
  shop: [L(18, 'stucco', 'white', low('panel', 'mist', 1.1)), L(4, 'stucco', 'cream', one('brick_c', [1, .97, .93])), L(2, 'stucco', 'cream', low('panel', 'moss', 1.1, 'pine')), L(3, 'stucco', 'sand', one('stucco', 'clay'))],
  cafe: [L(4, 'stucco', 'cream', { ...one('brick_b', [1, .97, .95]), ...low('panel', 'pine', 1.1, 'pine') }), L(3, 'stucco', 'cream', { ...one('stucco', 'clay'), ...low('tile_w', 'white', 1.2) }), L(7, 'paper_a', 'sand', low('panel', 'oak', 1.1, 'oak'))],
  hall: [L(19, 'stucco', 'cream', low('panel', 'stone', 1.1)), L(20, 'stucco', 'white', low('stucco', 'moss', 1.2, 'pine')), L(21, 'stucco', 'sand', low('panel', 'white', 1.1)), L(22, 'stucco', 'white', low('stucco', 'mist', 1.2, 'stone')), L(23, 'paper_b', 'cream')],
}
// Floors: surface, colour, and whether boards may lie the other way
const F = (a, c, turn) => ({ a, c, turn }), WOOD = [F('parquet', [1, .97, .92]), F('planks', [1, .96, .9], 1), F('laminate', [.98, .92, .84], 1), F('laminate', [.78, .66, .56], 1), F('parquet', [.82, .72, .64])]
const FLOORS = {
  living: WOOD, bedroom: [F('carpet', [.98, .9, .78]), F('planks', [1, .96, .9], 1), F('carpet', [.76, .84, .92]), F('laminate', [1, .95, .87], 1), F('carpet', [.8, .86, .76]), F('parquet', [1, .97, .92])],
  kitchen: [F('tile_c', [1, 1, 1]), F('tile_a', [1, .98, .95]), F('terrazzo', [1, 1, .98]), F('tile_b', [1, 1, 1])], bath: [F('tile_a', [.96, 1, 1]), F('tile_b', [1, 1, 1]), F('terrazzo', [.9, .96, .98]), F('tile_w', [.86, .92, .94])],
  office: [F('carpet', [.66, .72, .8]), F('laminate', [.98, .92, .84], 1), F('carpet', [.78, .76, .72])], store: [F('planks', [.86, .8, .74], 1), F('tile_a', [.8, .8, .8])], shop: [F('terrazzo', [1, 1, .98]), F('planks', [1, .95, .88], 1)], cafe: [F('tile_b', [1, 1, 1]), F('planks', [.84, .76, .68], 1), F('tile_c', [1, 1, 1])], hall: [F('terrazzo', [1, 1, .98]), F('tile_b', [1, 1, 1]), F('planks', [.92, .86, .78], 1), F('tile_a', [1, .98, .95])],
}
const CLOTH = [[.9, .86, .76], [.62, .7, .66], [.78, .54, .45], [.93, .92, .88], [.52, .6, .72], [.84, .72, .5], [.6, .46, .48]]
export function decorate(h, id) {
  const out = [], town = h.kind === 'town' || h.kind === 'office', wood = h.kind === 'cabin' || h.walls[0].mat === 'wood', tin = h.walls[0].mat === 'metal', hall = Math.floor(rnd(id, 90) * WALLS.hall.length), hf = Math.floor(rnd(id, 91) * FLOORS.hall.length)
  const touch = (a, b) => a.f === b.f && Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > -.4 && Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0) > -.4
  h.rooms.forEach((r, i) => {
    const list = WALLS[r.type] || WALLS.store, fl = FLOORS[r.type] || FLOORS.store; let w = list[0], k = 0
    if (r.type === 'hall') { w = list[hall]; out.push({ wall: w, floor: fl[hf], cloth: CLOTH[3], seed: 0 }); return }
    // the first look of this kind that no neighbour has, starting anywhere in the list
    const s = Math.floor(rnd(id, i + 100) * list.length), near = h.rooms.map((q, j) => j < i && touch(q, r) ? out[j] : null).filter(Boolean); for (k = 0; k < list.length; k++) { w = list[(s + k) % list.length]; if (!near.some(q => q.wall.g === w.g)) break }
    const f0 = Math.floor(rnd(id, i + 200) * fl.length); let floor = fl[f0]; for (let j = 0; j < fl.length; j++) { floor = fl[(f0 + j) % fl.length]; if (!near.some(q => q.floor === floor)) break }
    if (wood) { w = { g: 30 + i % 2, a: 'panel', c: i % 2 ? [.9, .8, .66] : [.82, .68, .52] }; floor = F('planks', [.94, .88, .8], 1) } else if (tin) { w = L(33, 'panel', 'white'); floor = F('laminate', [.8, .78, .74], 1) } else if (h.kind === 'light') w = L(34, 'stucco', i % 2 ? 'white' : 'mist')
    out.push({ wall: w, floor, cloth: CLOTH[Math.floor(rnd(id, i + 300) * CLOTH.length)], seed: rnd(id, i + 400) })
  })
  return { rooms: out, ceil: h.kind === 'office' || !town && tin ? { a: 'ceiling', c: [1, 1, .99] } : { a: 'stucco', c: [1, .995, .975] }, town }
}
