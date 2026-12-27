// What people type into the lobby chat. Only about things that really happened to them, not too often, no swearing.
// {me} {who} are names, {gun} a gun, {place} a place, {n} a number, {dir} a direction.
const L = {
  start: ['gl all', 'gl hf', 'harbour anyone?', 'first one today, be nice', 'ok this time for real', 'my hands are cold', 'who else is dropping {place}', 'one more then bed', 'loaded in with a sandwich, brb', 'solo queue heroes, hello'],
  land: ['landed on an ammo box. just ammo.', 'four of us, one pistol', 'so many people at {place}', 'someone took my roof', '{place} is empty, lovely', 'I can hear everybody and see nobody'],
  kill: ['sorry {who}', 'gg {who}', 'that was close {who}', 'nice try {who}', 'didnt expect that to work', '{gun} is so good', 'had 10 hp left btw', 'hi {who}', 'did you see that??', 'ok that one was luck'],
  kill2: ['two for two', 'they keep running at me', 'whole squad was in one room', 'ok im warm now'],
  far: ['{n} metres!!', 'from {n} m, thank you thank you', 'sorry {who}, couldnt resist', '{n} m with the {gun}'],
  headshot: ['clean', 'wear a helmet {who}', 'one tap'],
  died: ['where was he', 'how', 'gg', 'good shot {who}', 'I was reloading', 'I was putting plates on :(', '{who} what is that gun', 'ok fair', 'never saw you {who}', 'third party every time', 'well played {who}', 'lag. (it was not lag)', 'I panicked'],
  storm: ['the salt got me', 'I had time. I did not have time.', 'ran the wrong way'],
  fell: ['gravity 1, me 0', 'thought there were stairs'],
  duelWin: ['second life baby', 'back in, miss me?', 'see you up there', 'that was tense'],
  duelLose: ['gg wp {who}', 'my heart is still going', 'nerves', 'had him one shot'],
  zone: ['zone is evil', 'why always the far side', 'running. again.', 'inside already, no rush'],
  few: ['{n} squads left, hands sweating', 'top {n}!', 'nobody breathe', 'my heart rate is not ok', 'who is on the roof'],
  car: ['taxi for {place}', 'I have a car and no plan', 'beep beep'],
  camp: ['this room is mine now', 'found a nice window', 'patience is a skill'],
  break: ['cracked him and he just left', 'one plate off and nobody pushed :('],
  strike: ['look up', 'delivery', 'hope nobody is in that yard'],
  bye: ['gg all', 'good round', 'that was fun, again?', 'watching now, someone win for me'],
  // to your own squad
  see: ['one {dir}, about {n}', '{dir}, {n} metres', 'contact {dir}', 'got eyes on one {dir}, {n} m', 'movement {dir}'],
  sees: ['whole team {dir}, {n} m', 'more than one {dir}, careful'],
  help: ['down, by the way', 'im down, {dir} side', 'little help?', 'he got me, one {dir}'],
  coming: ['coming', 'on my way {who}', 'hold on, coming', 'stay there, coming'],
  noway: ['cant get up to you', 'no way up there, crawl to me if you can', 'i cant reach you from here'],
  got: ['youre up, plate up', 'there you go', 'you owe me one'],
  thanks: ['ty', 'thanks {who}', 'legend'],
  cracked: ['cracked one {dir}, go go', 'plates off {dir}', 'he is one shot'],
  loot: ['good gun here', 'spare ammo over here', 'found a proper gun, finally'],
  rot: ['zone in {n}, lets move', 'we should move', 'moving with you'],
  clear: ['clear here', 'think thats all of them', 'quiet now'],
}
const DIR = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west']
export const dirOf = (dx, dz) => DIR[Math.round(Math.atan2(dx, dz) / (Math.PI / 4) + 8) % 8]
const OWN = { see: 1, sees: 1, help: 1, coming: 1, noway: 1, got: 1, thanks: 1, cracked: 1, loot: 1, rot: 1, clear: 1 }
// how likely somebody talkative says it, and the least time between two lines for everybody
export function say(B, b, a, topic, v = {}, p = .5) {
  const T = B.talk, now = B.now, own = OWN[topic], list = L[topic]; if (!list || B.mute) return
  if (own) { if (a.squad !== B.hero || now - T.own < (topic === 'help' || topic === 'coming' ? 1.2 : 5) || now - (T.own2[topic] ?? -99) < (topic === 'see' || topic === 'sees' ? 9 : topic === 'help' ? 6 : 25)) return; if (B.rng.next() > p + b.talk * .3) return }
  else if (now - T.all < 5.5 || now - b.said < 25 || B.rng.next() > p * (.15 + b.talk)) return
  let i = Math.floor(B.rng.next() * list.length); if (T.last.includes(topic + i)) i = (i + 1) % list.length; if (T.last.includes(topic + i)) return
  T.last.push(topic + i); if (T.last.length > 40) T.last.shift(); if (own) { T.own = now; T.own2[topic] = now } else { T.all = now; b.said = now }
  const text = list[i].replace(/\{(\w+)\}/g, (_, k) => v[k] ?? ''); if (/\{|undefined/.test(text)) return
  T.wait.push({ at: now + (own ? .5 : 1.4) + B.rng.next() * (own ? .7 : 2.6), id: a.id, text }) // typing takes a moment
}
export function speak(B) { const W = B.talk.wait; for (let i = W.length - 1; i >= 0; i--) if (W[i].at <= B.now) { B.events.emit('chat', { id: W[i].id, text: W[i].text }); W.splice(i, 1) } }
