// Every sentence of the game, in one place. {use} and friends become a drawn button or key. One short sentence each; nobody needs to know this kind of game.
export const TEACH = {
  jump: ['chute', 'Aim for houses, that is where the guns are.'], fall: ['chute', 'Look where you want to land. {jump} opens the parachute.'], loot: ['guns', '{use} picks up a gun. Walk over anything else to take it.'],
  crate: ['crate', '{use} opens a crate. Better guns are inside.'], plates: ['plates', 'Armour plates stop bullets. Hold {plate} to put them on.'], cash: ['cash', 'Cash buys help at a buy station, the small shops on your map.'],
  buy: ['station', 'A buy station: {use} to spend your cash on armour, a strike or a lost mate.'], contract: ['hunt', 'A contract is a small job that pays cash. {use} takes it.'], hunt: ['hunt', 'Hunt: find the squad in the red circle and take them out.'],
  crates: ['crates', 'Open the three marked crates before the time is up.'], scout: ['scout', 'Go to the marked place and stay there for 12 seconds.'], storm: ['storm', 'The salt storm is closing in. Stay inside the white circle.'],
  move: ['ring', 'You are outside the next circle. Go now, before the storm moves.'], inStorm: ['storm', 'The storm hurts and armour does not help. Run for the circle.'], chance: ['again', 'Second chance: win one fight against one opponent and you drop back in.'],
  down: ['revive', 'You are down. A mate can pick you up before the bar is empty.'], climb: ['guns', 'Pull down gently while firing. The gun climbs.'], revive: ['revive', 'A mate is down. Stand next to them and hold {use}.'], selfrevive: ['selfrevive', 'Self-revive: if you go down, hold {use} to get up alone.'],
  strike: ['strike', 'You have a strike. Look at a place, {strike} makes shells fall there.'], drop: ['drop', 'A supply drop is falling. It holds the best guns, and others want it too.'], map: ['map', '{map} opens the map.'], swap: ['guns', '{swap} changes between your two guns.'],
}
export const ADVICE = {
  mate: ['revive', 'Pick up {name}'], storm: ['storm', 'Get into the circle'], ring: ['ring', 'Next circle'], gun: ['guns', 'Find a gun'], plate: ['plates', 'Put on a plate {plate}'], buyMate: ['mate', 'Buy {name} back'], buyGear: ['gear', 'Buy strong guns'], buySelf: ['selfrevive', 'Buy a self-revive'], drop: ['drop', 'Supply drop'], job: ['hunt', 'Contract to take'], crate: ['crate', 'Closed crate'], contract: ['ring', ''],
}
export const CONTRACT = { hunt: ['hunt', 'Hunt', 'Take out the marked squad'], crates: ['crates', 'Open crates', 'Open the marked crates'], scout: ['scout', 'Scout', 'Hold the marked place'] }
export const SHOP = [
  ['plates', 'Armour plates', 'Three plates to carry. Each one stops 50 damage.'], ['selfrevive', 'Self-revive', 'If you go down, you get up again without help.'], ['strike', 'Strike', 'Eight shells fall where you look. One use.'],
  ['mate', 'Bring a mate back', 'A lost mate drops in again beside you.'], ['gear', 'Strong gear', 'Two epic guns, full ammunition and three plates.'],
]
export const WHY = { cash: 'Not enough cash', full: 'You carry as many as you can', nobody: 'Nobody of your squad is lost', have: 'You already have one', far: 'Too far away', state: 'Not now' }
export const PICK = { crate: 'Open crate', station: 'Buy station', contract: 'Take contract', revive: 'Hold to pick up', selfrevive: 'Hold to get up', door: 'Door', vehicle: 'Get in', leave: 'Get out' }
export const ITEM = { strike: 'Strike', selfrevive: 'Self-revive' }
export const KIND = { ar: 'Assault rifle', smg: 'Submachine gun', lmg: 'Machine gun', marksman: 'Marksman rifle', sniper: 'Sniper rifle', shotgun: 'Shotgun', pistol: 'Pistol', launcher: 'Launcher' }
export const JOB = { ar: 'Good at most distances.', smg: 'Quick and strong close by.', lmg: 'Fires for a long time, slow to move.', marksman: 'One careful shot at a time, far away.', sniper: 'One shot from very far.', shotgun: 'Deadly within a room.', pistol: 'Better than nothing, quick to draw.', launcher: 'Against cars and people behind walls.' }
// The first one is a time: how long until somebody in full armour is down, every round on the mark. A short bar is a slow gun
export const BARS = [['ttk', 'Knocks down'], ['range', 'Range'], ['accuracy', 'Accuracy'], ['recoil', 'Control'], ['handling', 'Handling']]
export const AMMO = { rifle: 'rifle rounds', smg: 'SMG rounds', sniper: 'sniper rounds', shotgun: 'shells', pistol: 'pistol rounds', rocket: 'rockets' }
export const LEVEL = ['They miss a lot and give you time.', 'A fair fight for somebody who has played shooters.', 'They work together and use cover well.', 'Quick, careful and patient. They still only see what you could see.']
export const clock = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') }
export const th = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th')
export const money = n => '$' + Math.round(n).toLocaleString('en-US')

// Who got you, with what, from how far and from which side: {title, how}. gun(id) gives a gun's name or nothing.
const WITH = { frag: 'Grenade', strike: 'Strike', rocket: 'Rocket', car: 'Run over', crash: 'Car crash', fists: 'Bare hands', fall: 'A fall', storm: 'The storm' }, SIDE = { front: 'from the front', behind: 'from behind', left: 'from your left', right: 'from your right' }
export function gotYou(g, who, gun, down) {
  if (!g) return { title: down ? 'You are down' : 'You are out', how: '' }; const tool = gun(g.gun) || WITH[g.gun] || ''
  if (!g.by || g.by === 1) return { title: g.gun === 'fall' ? 'You fell too far' : g.gun === 'storm' || !tool ? 'The storm got you' : 'That was your own ' + tool.toLowerCase(), how: g.gun === 'storm' ? 'Armour does not help against it' : '' }
  return { title: `${down ? 'Knocked down' : 'Taken out'} by ${who(g.by)}`, how: [tool, g.d ? g.d + ' m' : '', g.d > 2 ? SIDE[g.side] || '' : ''].filter(Boolean).join(', ') }
}
// The story of your match, one line a moment. who(id) gives a name, gun(id) a gun's name.
export function story(log, who, gun) {
  const L = [], me = id => id === 1, far = e => { const h = e.gun !== undefined && e.by > 1 ? gotYou(e, who, gun).how : ''; return h ? ': ' + h : '' }
  for (const e of log) {
    const s = { land: () => ['chute', e.at ? `Landed at ${e.at}` : 'Landed in the open'], gun: () => ['guns', `Found ${['', '', 'a rare', 'an epic', 'a legendary'][e.rarity] || 'a'} ${gun(e.gun)}`], kill: () => ['hunt', e.d > 60 ? `Took out ${who(e.id)} from ${e.d} m` : `Took out ${who(e.id)}`], downed: () => ['revive', gotYou(e, who, gun, true).title + far(e)], revive: () => ['revive', me(e.id) ? (me(e.by) ? 'Got up again alone' : `${who(e.by)} picked you up`) : me(e.by) ? `Picked up ${who(e.id)}` : ''], contract: () => ['check', `Finished a contract for ${money(e.pay)}`], supply: () => ['drop', me(e.by) ? 'Opened a supply drop' : `${who(e.by)} opened a supply drop`], buy: () => ['station', me(e.id) ? { plates: '', selfrevive: 'Bought a self-revive', strike: 'Bought a strike', mate: 'Bought a mate back', gear: 'Bought strong gear' }[e.item] : e.item === 'mate' ? `${who(e.id)} bought a mate back` : ''], strike: () => ['strike', 'Called a strike'], chance: () => ['again', e.by ? `Out by ${who(e.by)}, one fight to come back` : 'Out, one fight to come back'], duelWon: () => ['check', `Beat ${who(e.id)} one against one`], duelLost: () => ['skull', `Lost the one-against-one to ${who(e.id)}`], back: () => ['chute', me(e.id) ? 'Dropped back in' : `${who(e.id)} dropped back in`], out: () => ['skull', gotYou(e, who, gun).title + far(e)], win: () => ['flag', 'Last squad standing'] }[e.k]?.()
    if (s && s[1]) L.push({ t: e.t, pic: s[0], text: s[1], big: ['kill', 'duelWon', 'win', 'out', 'contract', 'duelLost'].includes(e.k) })
  }
  // Too long to read at a glance: small things go first, the beginning and the end stay.
  while (L.length > 9) { let i = L.findIndex((s, i) => i > 0 && i < L.length - 1 && !s.big); if (i < 0) i = 1 + Math.floor((L.length - 2) / 2); L.splice(i, 1) } return L
}
// What went well (two at most) and one thing to try. Only from what really happened.
export function verdict(r) {
  const good = [], acc = r.shots ? r.hits / r.shots : 0, say = (ok, t) => { if (ok) good.push(t) }
  say(r.won, 'Your squad was the last one standing.'); say(r.kills >= 3, `You took out ${r.kills} opponents.`); say(r.far >= 80, `A shot over ${r.far} m found its target.`); say(r.revives, r.revives === 1 ? 'You picked up a mate in the middle of it all.' : `You picked up mates ${r.revives} times.`); say(r.shots > 25 && acc > .3, `${Math.round(acc * 100)} of 100 shots hit, that is a steady hand.`); say(r.contracts, r.contracts === 1 ? 'You finished a contract.' : `You finished ${r.contracts} contracts.`); say(r.log.some(e => e.k === 'duelWon'), 'You won your second chance.'); say(r.heads >= 3, `${r.heads} of your hits were to the head.`); say(r.place <= 4 && !r.won, `You outlasted ${r.squads - r.place} squads.`); say(r.kills === 1 || r.kills === 2, r.kills === 1 ? 'You took out an opponent.' : 'You took out two opponents.'); say(r.damage > 200, `You dealt ${r.damage} damage.`); say(r.crates >= 3, `You opened ${r.crates} crates.`); say(!good.length, 'You know the island a little better now.')
  const left = r.left || {}; let next = 'Take a contract early. The cash buys armour and a way back for a lost mate.'
  if (r.won) next = 'Try it one level harder.'; else if (r.how === 'storm' || r.storm > 60) next = 'Leave for the next circle as soon as it shows. The storm took a lot of your health.'; else if (left.plates >= 2) next = `You still carried ${left.plates} plates. Put them on after every fight, before you look for loot.`; else if (left.cash >= 1500) next = `You still had ${money(left.cash)}. A self-revive costs ${money(1500)} at a buy station.`; else if (r.shots > 40 && acc < .12) next = 'Aim down the sight and fire short bursts. The gun climbs less and more shots hit.'; else if (!r.crates) next = 'Open crates first. Their guns are better than those on the ground.'; else if (r.lived < 150) next = 'Land a little away from the others and find a gun and two plates first.'; else if (left.nades >= 2) next = 'You had grenades left. One through the door is safer than going in first.'
  return { good: good.slice(0, 2), next }
}
export const NEWS = [
  { v: '0.3', date: 'December 2026', title: 'Guns with punch', lines: [['play', 'New gun sounds', 'A sharp crack, a deep punch, and an echo that rolls over the land, down the street or round the room.'], ['hunt', 'A harder kick', 'The gun jumps in your hands and the flash lights the walls. Your view never shakes and your aim is as before.'], ['ring', 'Hits you feel', 'A thud when your bullet lands, deeper when you take somebody out.'], ['squad', 'Vibration', 'The controller answers to every shot, heavier for bigger guns.']] },
  { v: '0.2', date: 'December 2026', title: 'New look', lines: [['play', 'New menus and match screen', 'Bright words on the world instead of grey boxes.'], ['hunt', 'A marker you can trust', '“Find a gun” leads you by the real way, and says if it is upstairs or downstairs.'], ['ring', 'Longer matches', 'About 11 minutes. The second chance can open again when few are left.'], ['squad', 'On the Steam Deck', 'It updates itself, and gyro and trackpads can aim.']] },
  { v: '0.1', date: 'December 2026', title: 'First landfall', lines: [['ring', 'An island of its own', 'A harbour town, an industrial yard and a hillside village, closed in by a salt storm.'], ['squad', '47 computer players', 'Twelve squads of four. They see and hear only what you could.'], ['again', 'A second chance', 'Your first early loss is a fight against one opponent. Win it and you drop back in.'], ['play', 'Stop at any moment', 'Every match is kept. Continue it from the title page, even after closing the game.']] },
]
