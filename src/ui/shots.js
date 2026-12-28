// The sound of your own gun, put together once while the game loads: a crack, the body of a real recording, a push you feel in the chest, burnt gas, the steel that moves,
// all pressed together until it is dense. What rolls away over the land, down the street or round the room afterwards is a sound of its own (tails), so a burst has one echo and not ten.
const SR = 48000, LONG = .62
const drive = k => { const n = 2049, c = new Float32Array(n), t = Math.tanh(k); for (let i = 0; i < n; i++) c[i] = Math.tanh((i / 1024 - 1) * k) / t; return c }
function desk(sec) {
  const c = new OfflineAudioContext(2, Math.round(sec * SR), SR), gain = (v, to) => { const n = c.createGain(); n.gain.value = v; n.connect(to); return n }, cut = (type, f, to, q = .6) => { const n = c.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.connect(to); return n }
  const play = (buf, rate, at, to) => { const s = c.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate; s.connect(to); s.start(at); return s }
  return { c, gain, cut, play }
}
// Loudest point to `top`, and a soft end.
function level(q, top, out = .08) { let m = 1e-6; for (let k = 0; k < 2; k++) for (const v of q.getChannelData(k)) m = Math.max(m, Math.abs(v)); const n = q.length, f = Math.round(out * SR); for (let k = 0; k < 2; k++) { const d = q.getChannelData(k); for (let i = 0; i < n; i++) d[i] *= top / m * Math.min(1, (n - i) / f) } return q }
// w: how heavy, 0 a small pistol, 1 a sniper rifle. S: a the recording, b the one under it, t the push (see SAY in sound.js).
async function shot(b, S, w, take, hush) {
  const { c, gain, cut, play } = desk(LONG), v = 1 + (take - 1) * .012, out = gain(1, c.destination), low = cut('highpass', 32, out), press = c.createWaveShaper(); press.curve = drive(hush ? 1.6 : 2.6 + w * .8); press.oversample = '4x'; press.connect(low); const bus = gain(hush ? .7 : .8, press), pick = k => b[k][take % b[k].length]
  const [ka, ra, ga] = S.a, [kb, rb, gb] = S.b, A = pick(ka), B = pick(kb)
  // The body: held up for a moment longer than the microphone heard it.
  const body = gain(ga, bus); body.gain.setValueAtTime(ga, 0); body.gain.setValueAtTime(ga, .012); body.gain.linearRampToValueAtTime(ga * 2.4, .05); body.gain.linearRampToValueAtTime(ga * 3, .16); play(A, ra * v, 0, body); play(B, rb * v, .003, cut('lowpass', 5200, gain(gb * 1.2, bus)))
  // The crack: only the first moment, only the top, past the press so that it stays sharp.
  const crack = gain(0, out); crack.gain.setValueAtTime(hush ? .1 : .5, 0); crack.gain.setValueAtTime(hush ? .1 : .5, .006); crack.gain.exponentialRampToValueAtTime(.001, .03); play(A, ra * v * 1.06, 0, cut('highpass', 2600, crack))
  // The push: a deep note that falls, as a big drum does.
  const o = c.createOscillator(), og = gain(0, bus), P = (hush ? .22 : .44) + w * .24, D = .075 + w * .1; o.frequency.setValueAtTime(175 - w * 50, 0); o.frequency.exponentialRampToValueAtTime(52 - w * 8, .05 + w * .03); og.gain.setValueAtTime(0, 0); og.gain.linearRampToValueAtTime(P, .003); og.gain.setValueAtTime(P, .012 + w * .02); og.gain.exponentialRampToValueAtTime(.001, .03 + D * 2); o.connect(og); o.start(0); o.stop(.45)
  play(pick('thump'), S.t[0] * v, 0, gain(S.t[1] * (hush ? .25 : .4), bus))
  // Burnt gas: the start of a real explosion, small and short.
  if (!hush) { const g = gain(0, bus), G = .34 + w * .34; g.gain.setValueAtTime(G, 0); g.gain.setValueAtTime(G, .03); g.gain.exponentialRampToValueAtTime(.001, .15 + w * .25); play(b.boom[take % b.boom.length], (1.75 - w * .6) * v, .002, cut('lowpass', 2600 + w * 800, g)) }
  // Steel: the slide runs back just after the bang.
  if (S.steel !== 0) play(b.slide[0], (1.18 - w * .3) * v, .026 + w * .012, cut('highpass', 900, gain(hush ? .34 : .2, out)))
  return level(await c.startRendering(), hush ? .5 : .97)
}
// What the place answers. ir: the echo of that place (echo.js).
async function tail(b, ir, w, place) {
  const sec = place === 'room' ? .9 : 1.5 + w * .7, { c, gain, cut, play } = desk(sec), T = sec * .92, env = gain(0, c.destination), far = place === 'open'
  env.gain.setValueAtTime(1, 0); env.gain.exponentialRampToValueAtTime(place === 'room' ? .16 : far ? .1 : .3, T * .42); env.gain.exponentialRampToValueAtTime(.002, T)
  const air = cut('lowpass', place === 'room' ? 5200 : 4200, cut('highpass', 75, env)); air.frequency.setValueAtTime(place === 'room' ? 5200 : 4200, 0); air.frequency.exponentialRampToValueAtTime(place === 'room' ? 1400 : 600, T * .8)
  const e = c.createConvolver(), q = c.createBuffer(2, ir[0].length, SR); ir.forEach((x, i) => q.copyToChannel(x, i)); e.normalize = false; e.buffer = q; e.connect(gain(place === 'room' ? 1 : .8, air)); const src = gain(1, e); play(b.battle[0], 1.05 - w * .3, 0, src); play(b.boom[0], 1.9 - w * .7, 0, cut('lowpass', 2400, gain(.35, src)))
  if (place !== 'room') play(b.blast[0], 1.45 - w * .4, 0, cut('lowpass', far ? 1500 : 2400, gain(1.3 + w * .5, air))) // the ground and the hills: a real bang out in the open
  return level(await c.startRendering(), 1, .15)
}
const HEAVY = { pistol: .1, smg: .15, ar: .45, lmg: .6, marksman: .65, shotgun: .8, sniper: 1, launcher: 1 }
export const heavy = kind => HEAVY[kind] ?? .45, SIZES = [.15, .5, 1], sizeOf = w => w < .3 ? 0 : w < .75 ? 1 : 2
// guns: [[id, recipe, kind]]. Answers { shot: { id: [3 takes] }, tail: { place: [small, middle, big] } }.
export async function forge(b, guns, irs) {
  const out = { shot: {}, tail: {} }, jobs = []
  for (const [id, S, kind] of guns) { const w = heavy(kind), hand = kind === 'shotgun' || kind === 'sniper' || kind === 'launcher'; out.shot[id] = []; for (let i = 0; i < 3; i++) jobs.push(async () => { out.shot[id][i] = await shot(b, hand ? { ...S, steel: 0 } : S, w, i, false) }) }
  for (const [id, k, r, w] of [['small-', 'hushp', 1, .15], ['big-', 'hush9', .84, .5]]) { out.shot[id] = []; for (let i = 0; i < 3; i++) jobs.push(async () => { out.shot[id][i] = await shot(b, { a: [k, r, 1], b: ['pistol', .7, .16], t: [1, .7] }, w, i, true) }) }
  for (const p in irs) { out.tail[p] = []; SIZES.forEach((w, i) => jobs.push(async () => { out.tail[p][i] = await tail(b, irs[p], w, p) })) }
  let n = 0; await Promise.all([0, 1, 2, 3].map(async () => { while (n < jobs.length) await jobs[n++]() })); return out
}
