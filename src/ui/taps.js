// Sounds made here and not recorded: the knocks of the menus and the small marks of a fight. Felt, wood and card: short, dry, rather deep. Nothing rings and nothing is high.
// The way of making a knock comes from Cold Entry (taps.js); the marks are new. Pure numbers, so tests can measure them.
// A knock is a low tone that dies at once and slides down a little, with a breath of dull noise at the start. [when, pitch, how long, how loud, noise, how bright the noise is in Hz]
const KNOCKS = {
  move: [[0, 270, .013, .5, .34]], tick: [[0, 320, .01, .42, .2]], press: [[0, 215, .024, .7, .42], [.048, 322, .032, .5, .14]], back: [[0, 280, .024, .55, .3], [.052, 187, .042, .6, .12]], turn: [[.016, 245, .024, .5, .22]], no: [[0, 118, .034, .85, .26], [.086, 111, .038, .75, .2]], ping: [[0, 330, .03, .6, .2], [.075, 440, .04, .5, .08]],
  // A hit is a dry snap, a head shot a harder one with weight below, a broken plate cracks twice, a man down is a heavy double beat
  hit: [[0, 540, .0075, .55, 1.15, 2900]], head: [[0, 690, .009, .6, 1.3, 3400], [.028, 250, .028, .75, .3, 1500]], crack: [[0, 380, .012, .6, 1.2, 3000], [.032, 300, .016, .55, .95, 2300], [.05, 150, .05, .5, .2]], down: [[0, 210, .03, .9, .6, 1800], [.07, 105, .07, 1, .25, 700]], kill: [[0, 210, .028, .9, .6, 1800], [.065, 140, .05, 1, .3, 900], [.15, 280, .05, .55, .14, 900]],
  step: [[0, 247, .03, .6, .2], [.09, 330, .05, .6, .1]], done: [[0, 247, .035, .65, .2], [.09, 330, .04, .6, .1], [.18, 415, .075, .62, .08]], warn: [[0, 165, .06, .9, .2], [.17, 165, .06, .8, .2]], teach: [[0, 294, .03, .45, .1]], count: [[0, 196, .035, .8, .2]],
}
const HISS = { turn: [.11, .3], press: [.05, .05] }
export const KINDS = Object.keys(KNOCKS)
export function tapOf(kind, rate, seed = 1) {
  const L = KNOCKS[kind], air = HISS[kind], long = Math.max(air ? air[0] : 0, ...L.map(([t, , d]) => t + d * 7)) + .01, n = Math.ceil(long * rate), out = new Float32Array(n); let r = seed * 7919; const rnd = () => ((r = (r * 48271) % 2147483647) / 2147483647) * 2 - 1, vary = 1 + ((seed % 3) - 1) * .03
  for (const [t, hz, d, g, hush, bright = 850] of L) { let ph = 0, a = 0, b = 0; const from = Math.round(t * rate), k = 1 - Math.exp(-2 * Math.PI * bright / rate), lift = 5 * Math.sqrt(850 / bright); for (let i = from; i < n; i++) { const s = (i - from) / rate, up = Math.min(1, s / (bright > 1000 ? .0007 : .0022)), env = up * up * (3 - 2 * up) * Math.exp(-s / d); ph += 2 * Math.PI * hz * vary * (1 + .35 * Math.exp(-s / .008)) / rate; a += (rnd() - a) * k; b += (a - b) * k; out[i] += g * env * (Math.sin(ph) + .22 * Math.sin(ph * 1.98) * Math.exp(-s / (d * .5))) + hush * lift * b * up * Math.exp(-s / (bright > 1000 ? .0045 : .006)) } }
  if (air) { let a = 0, b = 0, c = 0; const k = 1 - Math.exp(-2 * Math.PI * 720 / rate), low = 1 - Math.exp(-2 * Math.PI * 220 / rate); for (let i = 0; i < n; i++) { const s = i / rate / air[0]; a += (rnd() - a) * k; b += (a - b) * k; c += (b - c) * low; if (s < 1) out[i] += air[1] * 3 * (b - c) * Math.sin(Math.PI * Math.sqrt(s)) ** 2 } }
  const end = Math.round(.008 * rate); for (let i = 0; i < end; i++) out[n - 1 - i] *= i / end; let top = 0; for (const v of out) top = Math.max(top, Math.abs(v)); for (let i = 0; i < n; i++) out[i] *= .7 / top; return out
}
// An engine: every cylinder is one small explosion through a pipe. rpm sets the speed it is made at; played faster or slower it follows the car.
export function engine(rate, { cyl = 6, rpm = 1500, turns = 16, pipe = [88, 176, 310], rough = .22, seed = 3 } = {}) {
  let r = seed * 7919; const rnd = () => (r = (r * 48271) % 2147483647) / 2147483647, fire = 120 / rpm / cyl, N = Math.round(fire * cyl * turns * rate), out = new Float32Array(N); const own = Array.from({ length: cyl }, () => [1 + (rnd() - .5) * rough * 1.6, (rnd() - .5) * fire * .12])
  for (let k = 0; k < cyl * turns; k++) { const [g, late] = own[k % cyl], from = (k * fire + late + (rnd() - .5) * fire * .05) * rate, G = g * (1 + (rnd() - .5) * rough); let a = 0; for (let i = 0; i < rate * .075; i++) { const s = i / rate; a += ((rnd() * 2 - 1) - a) * .16; const v = G * Math.min(1, s / .0012) * (Math.exp(-s / .02) * (Math.sin(6.283 * pipe[0] * s) + .55 * Math.sin(6.283 * pipe[1] * s + .6) + .28 * Math.sin(6.283 * pipe[2] * s + 1.1)) + a * .9 * Math.exp(-s / .009)); out[((Math.round(from) + i) % N + N) % N] += v } }
  let m = 0, top = 0; for (const v of out) m += v / N; for (let i = 0; i < N; i++) { out[i] = Math.tanh((out[i] - m) * .9); top = Math.max(top, Math.abs(out[i])) } for (let i = 0; i < N; i++) out[i] *= .6 / top; return out
}
