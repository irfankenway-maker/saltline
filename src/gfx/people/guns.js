// The guns in other people's hands. Far away: small shapes of our own, a few hundred triangles, all in one draw. Close by: the real model of
// src/gfx/gun when it can give one. Our space: grip at the origin's height, z ahead, y up, x to the left.
import * as THREE from 'three'
import { Batch } from './crowd.js'
const STEEL = [.028, .029, .031], DARK = [.016, .016, .018], TAN = [.19, .145, .09], WOOD = [.11, .05, .022], GREEN = [.06, .068, .042]
// [x, y, z of the middle, width, height, length, colour, tilt over x]
const S = {
  ar: c => [[0, 0, .06, .042, .06, .26, c], [0, .012, .29, .04, .046, .24, c], [0, .012, .48, .016, .016, .2, DARK], [0, .012, .57, .026, .026, .05, DARK], [0, -.005, -.12, .026, .03, .16, STEEL], [0, -.02, -.2, .036, .11, .07, c], [0, -.075, 0, .032, .1, .045, DARK, .3], [0, -.1, .1, .026, .15, .06, DARK, -.22], [0, .07, .05, .03, .04, .08, DARK], [0, .04, .16, .02, .012, .42, STEEL]],
  smg: c => [[0, 0, .05, .04, .07, .24, c], [0, .01, .21, .038, .046, .12, c], [0, .01, .31, .02, .02, .12, DARK], [0, 0, -.1, .02, .026, .14, STEEL], [0, -.02, -.18, .03, .1, .03, c], [0, -.075, 0, .032, .1, .042, DARK, .25], [0, -.12, .11, .024, .19, .04, DARK, -.06], [0, .06, .04, .028, .035, .06, DARK]],
  lmg: c => [[0, 0, .06, .055, .085, .32, c], [0, .01, .32, .048, .055, .24, c], [0, .015, .54, .024, .024, .28, DARK], [0, -.02, -.18, .04, .11, .2, c], [0, -.08, 0, .034, .1, .046, DARK, .3], [.01, -.11, .12, .09, .13, .11, GREEN], [0, .08, .05, .034, .045, .09, DARK], [.03, -.03, .5, .012, .012, .22, STEEL, .4], [-.03, -.03, .5, .012, .012, .22, STEEL, .4]],
  marksman: c => [[0, 0, .08, .044, .065, .32, c], [0, .01, .36, .04, .046, .28, c], [0, .012, .6, .018, .018, .26, DARK], [0, -.02, -.17, .036, .1, .24, c], [0, -.08, 0, .032, .1, .045, DARK, .3], [0, -.08, .11, .028, .1, .07, DARK, -.1], [0, .085, .08, .042, .042, .24, DARK]],
  sniper: c => [[0, -.005, .1, .044, .06, .4, c], [0, .012, .42, .03, .034, .3, c], [0, .014, .72, .022, .022, .42, DARK], [0, .014, .95, .034, .034, .07, DARK], [0, -.02, -.18, .038, .11, .26, c], [0, -.075, 0, .034, .1, .05, c, .35], [0, -.07, .13, .03, .07, .08, DARK], [0, .09, .08, .05, .05, .3, DARK], [0, .09, .24, .062, .062, .06, DARK]],
  shotgun: c => [[0, 0, .07, .042, .065, .24, STEEL], [0, .014, .42, .024, .024, .5, DARK], [0, -.014, .4, .026, .026, .44, DARK], [0, -.014, .32, .046, .05, .15, c], [0, -.035, -.16, .036, .09, .28, c, .12], [0, -.07, -.01, .032, .08, .05, c, .5]],
  pistol: () => [[0, .012, .06, .028, .036, .18, STEEL], [0, -.014, .055, .025, .02, .15, DARK], [0, -.06, -.01, .027, .1, .045, DARK, .2]],
  launcher: c => [[0, .05, .05, .1, .1, .95, c], [0, .05, .52, .13, .13, .06, DARK], [0, .05, -.42, .13, .13, .06, DARK], [0, -.06, 0, .034, .11, .05, DARK, .2], [0, -.05, .22, .034, .1, .05, DARK, .1], [.09, .12, .1, .04, .06, .1, DARK]],
}
const FACES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]
const kindOf = k => S[k] ? k : 'ar'
export class Guns {
  constructor() {
    const P = [], N = [], C = [], I = []; this.piece = {}
    const box = ([x, y, z, w, h, l, c, t = 0]) => {
      const cs = Math.cos(t), sn = Math.sin(t), D = [w, h, l]
      for (const f of FACES) {
        const o = P.length / 3, a = f[0] ? [0, 1, 0] : [1, 0, 0], b = f[2] ? [0, 1, 0] : [0, 0, 1], cr = (a[1] * b[2] - a[2] * b[1]) * f[0] + (a[2] * b[0] - a[0] * b[2]) * f[1] + (a[0] * b[1] - a[1] * b[0]) * f[2]
        for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = [0, 1, 2].map(i => (f[i] + a[i] * u + b[i] * v) * D[i] / 2); P.push(x + p[0], y + p[1] * cs - p[2] * sn, z + p[1] * sn + p[2] * cs); N.push(f[0], f[1] * cs - f[2] * sn, f[1] * sn + f[2] * cs); C.push(...c) }
        cr > 0 ? I.push(o, o + 1, o + 2, o, o + 2, o + 3) : I.push(o, o + 2, o + 1, o, o + 3, o + 2)
      }
    }
    for (const k in S) for (const [name, c] of [['', DARK], ['tan', TAN], ['wood', WOOD], ['green', GREEN]]) { const at = I.length; S[k](c).forEach(box); this.piece[k + name] = [at, I.length - at] }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(I), 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5)
    this.mesh = new Batch(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .58, metalness: .08 }), new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }))
  }
  // Which small shape stands for this gun: its kind, and a colour of its own.
  shape(id, kind, rarity) { let h = 0; for (let i = 0; i < id.length; i++) h = h * 31 + id.charCodeAt(i) >>> 0; const k = kindOf(kind); return this.piece[k + (k === 'pistol' ? '' : ['', 'tan', 'green', 'wood', ''][(h + (rarity | 0)) % 5])] }
}
