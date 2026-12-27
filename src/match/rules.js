// Every number of the match in one place. Seconds, metres, dollars.
export const SQUADS = 12, SIZE = 4

// The plane crosses the island on a random line. The door opens once it is over land.
export const PLANE = { speed: 42, height: 235, lead: 90 }
// Without a hand on anything: how far you still fly on after the jump, how far the parachute carries you where you look, and how far you look forward out of the door
export const GLIDE = { on: 17, chute: 40, turn: .75, pitch: -.42 }

// The salt storm: wait, then move in `move` seconds to a circle of radius r (part of the island's size). dmg is hit points a second out in the storm.
export const STORM = [
  { wait: 105, move: 60, r: 0.372, dmg: 2 },
  { wait: 152, move: 55, r: 0.28, dmg: 3 },
  { wait: 124, move: 50, r: 0.17, dmg: 5 },
  { wait: 70, move: 52, r: 0.085, dmg: 7 },
  { wait: 68, move: 40, r: 0.045, dmg: 10 },
  { wait: 28, move: 32, r: 0.02, dmg: 14 },
  { wait: 12, move: 28, r: 0, dmg: 20 },
]

// How many people a match usually has left when the wait for circle k begins
export const EXPECT = [48, 37, 25, 16, 11, 8, 5]
// When the wait for circle k should begin, in seconds. A match behind this gets shorter waits, so that nobody hides past minute 12
export const START = [0, 170, 362, 508, 625, 702, 726]

export const RARITY = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary']
// How likely each rarity is on a spot of tier 1, 2, 3 and in a supply drop (4).
export const ODDS = { 1: [58, 30, 10, 2, 0], 2: [34, 38, 20, 7, 1], 3: [12, 34, 32, 18, 4], 4: [0, 0, 25, 50, 25] }
// How often each class of gun lies on a spot of tier 1, 2, 3 and in a supply drop. Any class not named here counts as 1.
export const CLASS = { ar: [5, 5, 5, 5], smg: [5, 4.5, 3.5, 2], shotgun: [2.4, 2, 1.6, .6], pistol: [3, 1, .4, 0], lmg: [.6, 1.6, 2, 2.5], marksman: [1.2, 2.2, 2.4, 2], sniper: [.5, 1.3, 2, 2.6], launcher: [0, .2, .5, 1.2] }
export const CAP = { rifle: 210, smg: 240, sniper: 40, shotgun: 48, pistol: 120, rocket: 4, plates: 5, grenades: 3 }
export const HEAP = { rifle: 45, smg: 50, sniper: 8, shotgun: 12, pistol: 30, rocket: 1 }

// What a buy station sells. `mate` brings back somebody of your squad who is out.
export const PRICES = { plates: 400, selfrevive: 1500, strike: 1800, mate: 2000, gear: 3200 }
export const PAY = { hunt: 1100, crates: 800, scout: 700, lost: 300 }
export const HUNT = 150, CRATES = 150, SCOUT = 120, STAY = 12

export const REVIVE = 4, SELF = 6, BLEED = 45, REACH = 2.1, SHOP = 3.5
// Second chance: your first death before this moment gives you a one-against-one.
export const CHANCE = 390, READY = 3, FIGHT = 32
// A match in which people fall too fast would be over in eight minutes. So after CHANCE, until second `to`, it opens again whenever fewer are left than `n` (at CHANCE) falling to `m` (at `to`);
// then everybody can have one more, you too, and whoever finds no opponent waiting simply drops back in.
export const RESCUE = { to: 600, n: 18, m: 11 }
export const DROPS = [95, 200, 310, 410] // supply drops, seconds after the plane door opens
// Later on one lands in the next circle whenever nobody has gone out for `still` seconds, so that there is something to fight for: from second `from`, `gap` seconds apart, `most` of them
export const QUIET = { from: 440, still: 22, gap: 50, most: 4 }
// The last few squads can walk past each other for minutes. When that happens each of them gets the nearest other squad marked, like in a hunt, for `last` seconds
export const LAST = { squads: 5, still: 15, last: 90 }
