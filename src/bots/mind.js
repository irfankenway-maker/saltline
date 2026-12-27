// Who somebody is. Drawn once, for good: skill, nerve and habits, and the bare memory everything else is written into. Plain JSON, so a save is just this.
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v, mix = (a, b, t) => a + (b - a) * t
export const wrap = a => { a %= 6.283185307179586; return a > Math.PI ? a - 6.283185307179586 : a < -Math.PI ? a + 6.283185307179586 : a }
// easy, normal, hard, veteran. skill: times their own. wait: how long they need to react. wide: how far off their first shots are.
export const LEVEL = [{ skill: .55, wait: 1.45, wide: 1.6 }, { skill: .88, wait: 1.08, wide: 1.1 }, { skill: 1, wait: .95, wide: 1 }, { skill: 1.18, wait: .8, wide: .82 }]
// How they like to play. n: how many of 100. kinds: how much each class of gun is worth to them (1 when not named).
export const HABITS = {
  rusher: { n: 19, nerve: .3, greed: -.05, patience: -.35, hot: 1, kinds: { smg: 1.35, shotgun: 1.3, ar: 1.05, lmg: .85, marksman: .6, sniper: .45 } },
  camper: { n: 13, nerve: -.2, greed: 0, patience: .4, hot: .1, kinds: { sniper: 1.15, marksman: 1.25, lmg: 1.2, smg: .8, shotgun: 1.05 } },
  looter: { n: 17, nerve: -.1, greed: .4, patience: .05, hot: .35, kinds: { ar: 1.1, smg: 1.05 } },
  sniper: { n: 11, nerve: -.05, greed: .05, patience: .3, hot: .25, kinds: { sniper: 1.6, marksman: 1.4, smg: 1.1, ar: .95, shotgun: .8, lmg: .7 } },
  driver: { n: 10, nerve: .1, greed: .1, patience: -.15, hot: .4, kinds: { smg: 1.15, ar: 1.05 } },
  joker: { n: 11, nerve: .15, greed: 0, patience: -.1, hot: .7, kinds: { shotgun: 1.45, pistol: 1.3, launcher: 1.6, sniper: 1.1 } },
  newcomer: { n: 19, nerve: -.15, greed: .15, patience: 0, hot: .4, kinds: { ar: 1.1 } },
}
export function makeMind(a, rng, heroSquad) {
  let n = rng.next() * 100, habit = 'newcomer'; for (const k in HABITS) { n -= HABITS[k].n; if (n < 0) { habit = k; break } }
  const H = HABITS[habit], bell = () => (rng.next() + rng.next() + rng.next()) / 3, t = (base, add) => clamp(base + add + (bell() - .5) * .9, .04, .98)
  let skill = clamp(.12 + bell() * .85, .1, .92); if (habit === 'newcomer') skill *= .55; else if (habit === 'sniper' || habit === 'rusher') skill = Math.min(.96, skill * 1.12)
  if (a.squad === heroSquad && a.id !== 1) skill = clamp(skill, .42, .7) // your own squad: a help, not the ones who win it for you
  return {
    id: a.id, habit, skill, nerve: t(.5, H.nerve), greed: t(.45, H.greed), patience: t(.5, H.patience), hot: clamp(H.hot + (rng.next() - .5) * .5, 0, 1), talk: clamp(bell() * 1.3 - .15 + (habit === 'joker' ? .3 : 0), .02, 1),
    wander: habit === 'newcomer' ? .5 : rng.next() * .35, crouchy: rng.next() < .3 ? rng.next() : 0, hoppy: habit === 'joker' ? .6 : rng.next() < .2 ? rng.next() * .6 : 0,
    st: '', why: 'waiting', mode: '', since: 0, fear: 0, calm: 99, // calm: seconds since anything dangerous
    goal: null, path: [], pi: 0, ask: 0, stuck: 0, px: 0, pz: 0, side: 1, sideT: 0, hop: 0, fails: 0, // walking
    mem: {}, noise: [], tgt: 0, react: 0, // other people
    wy: 0, wp: 0, ox: 0, oy: 0, gx: 0, gy: 0, sig: .02, oT: 0, trig: 0, rest: 0, on: 0, // the hand and the trigger
    look: null, lookT: 0, cov: null, out: 0, outT: 0, tac: '', tacT: 0, use: null, useT: 0, drop: null, plan: null, planT: 0, plateT: 0, nade: null, nadeT: 0, said: -60, bad: {}, spot: -1, spotT: 0, rideT: 0, geared: 0, hurtT: 0,
  }
}
