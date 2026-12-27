// Vectors and turns that live for one picture only, taken from a fixed store, so nothing is thrown away while playing.
import * as THREE from 'three'
export const V3 = THREE.Vector3, Q4 = THREE.Quaternion, M4 = THREE.Matrix4
const store = (T, n) => { const L = Array.from({ length: n }, () => new T()); let i = 0; return { get: () => L[i++] || (L.push(new T()), L[i - 1]), reset: () => { i = 0 } } }
const VS = store(V3, 500), QS = store(Q4, 160), MS = store(M4, 80), E = new THREE.Euler()
export const reset = () => { VS.reset(); QS.reset(); MS.reset() }
export const v = (x = 0, y = 0, z = 0) => VS.get().set(x, y, z), vc = a => VS.get().copy(a), va = a => VS.get().set(a[0], a[1], a[2])
export const q = () => QS.get().identity(), m = () => MS.get().identity()
export const turn = (x, y, z) => QS.get().setFromEuler(E.set(x, y, z, 'XYZ')), at = (x, y, z) => MS.get().makeTranslation(x, y, z), rotX = a => MS.get().makeRotationX(a)
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, ease = x => { x = clamp(x); return x * x * (3 - 2 * x) }, ramp = (t, a, b) => ease((t - a) / (b - a)), lerp = (a, b, k) => a + (b - a) * k
const xa = new V3(), ya = new V3(), fa = new V3(), mb = new M4()
// The turn that takes x, y, z to: forward f and n (out of the palm).
export function basis(f, n, out = q()) { fa.copy(f).normalize(); xa.crossVectors(fa, n).normalize(); ya.crossVectors(xa, fa).normalize(); return out.setFromRotationMatrix(mb.makeBasis(fa, ya, xa)) }
export function between(a, b, out = q()) { return out.setFromUnitVectors(xa.copy(a).normalize(), ya.copy(b).normalize()) }
// Where an elbow goes so that the hand reaches its goal T (which is pulled in when it is too far).
export function elbow(S, T, la, lb, pole, out) {
  const d = v().subVectors(T, S); let D = d.length(); const M = (la + lb) * .998; if (D > M) { d.normalize(); D = M; T.copy(S).addScaledVector(d, M) } else d.divideScalar(D || 1)
  D = Math.max(D, Math.abs(la - lb) + .01); const x = (la * la - lb * lb + D * D) / (2 * D), h = Math.sqrt(Math.max(0, la * la - x * x)), p = vc(pole).addScaledVector(d, -pole.dot(d)).normalize(); return out.copy(S).addScaledVector(d, x).addScaledVector(p, h)
}
// A damped spring that is exact for any length of picture: pos and speed in, one step of dt. f in turns a second, z the damping.
export function spring(s, dt, f, z) { const w = 6.2832 * f, wd = w * Math.sqrt(Math.max(1e-4, 1 - z * z)), e = Math.exp(-z * w * dt), c = Math.cos(wd * dt), n = Math.sin(wd * dt), x = s.x, u = (s.v + z * w * x) / wd; s.x = e * (x * c + u * n); s.v = e * (wd * (u * c - x * n)) - z * w * s.x }
// The push that makes such a spring swing out exactly as far as `far`.
export const kickFor = (far, f, z) => { const w = 6.2832 * f, r = Math.sqrt(1 - z * z); return far * w / Math.exp(-z / r * Math.atan2(r, z)) }
