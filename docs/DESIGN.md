# Saltline: design and contract

A first-person battle royale in the browser. 48 people in 12 squads of four, one island, 10 to 12 minutes. You and 47 computer players who must feel like real people. Photorealistic, modern military, in the spirit of Call of Duty: Modern Warfare, but everything (names, maps, guns, logos, words) is original: never copy a real game's names, maps, text or art, or a real gun maker's names.

"Saltline" is a working title: the closing zone is a wall of white salt storm.

## What the owner said
- "I like to play only against computer players that feel like playing against real players. I can pause and resume. No online servers, no online players."
- "48 players, 10 to 12 minutes first, then we see where we can go from there."
- "Definitely first person, photorealistic, modern military look like Call of Duty, Modern Warfare."
- They never played Warzone and don't know its terms (second-chance duel, buy station, plates, contracts). Each is taught in one short sentence the first time it matters. Never assume they know.
- "Just do like how we usually do for the other games": a web game, later a Steam Deck version.
- For all games: everything real 3D and animated; beautiful AND smooth; menus nice and animated; easy to play, drop and resume at any moment; fun in a few minutes; sound muted in every test on this MacBook.
- From the earlier shooters: "Ai aimbots are too perfect... they see through walls too?" and then "now ai aim is way too bad". (Their older wish that firing never moves the aim was for Cold Entry; for this game see Gunplay.) Real gun sounds, no high ringing sounds. Text on dark plates without shadows. Patch notes in the game. Never write a controller button's name in words, draw it.
- 27 December 2026: "make sure everything is good. Feels really AAA quality. Gameplay is addicting. Gunplay is very feels really good and punchy, and but not camera shake. The recoil feels nice and realistic, but recoil doesn't feel like too much."
- Later on 27 December 2026: "Well, obviously there should be some recoil, like to keep the games balanced. So there's different accuracy. Could you give like quite a good variety of weapons for balance and variety sake?"

## Gunplay, what that means here (binding)
- No camera shake: firing, being hit and explosions never shake, roll or jolt the camera. No shake setting that is on by default either.
- Punch comes from everything else: the gun's own quick kick back and smooth settle, slide and bolt moving, flash with light, shells, smoke, a sound with a hard front and body, crisp hit marks and sounds, an armour break and a knock-down you feel, people who react to where they are hit, impacts that throw dust and chips.
- Recoil is real and part of the balance: firing makes the aim climb smoothly along a pattern of its own for each gun (mostly up, a little sideways, learnable), which the player pulls against. It is a smooth drift, never a jitter, and partly comes back by itself after a burst. Modest: tapping and short bursts are easy to hold for a beginner, a whole magazine at range needs skill, and the sight stays readable throughout. Bullets land where the sight shows.
- Accuracy differs by gun: spread from the hip, moving, jumping, crouching and prone, bloom in long bursts, first shot, range and damage drop, bullet speed. The first aimed shot of a rifle or better is exact.
- Weapons: about 20 in clear classes (assault rifles, SMGs, LMGs, marksman, snipers, shotguns, pistols, a launcher), each with a job, a strength and a weakness you can feel, no single best one. Rarity changes handling and attachments more than damage. Time to kill in the same range band stays close between classes. Balance is measured by simulated duels at 10, 25, 50, 100 and 200 m and by use and wins in whole matches.
- The same recoil and spread for everybody: computer players fight it with a hand like yours, better or worse by skill.
- Addicting comes from the match: something worth doing every 20 to 30 seconds, better finds, a close call, a second chance, a clear reason to press Play again on the last page. Never by nagging or tricks.

## Menus (binding)
27 December 2026, the owner: "Menus should be perfect navigation for the Steam Deck. No awkward skipping buttons, skipping icons. Menu should be really nice, modern, AAA level, so it's like dynamic. Motion blur when swapping between selectable items. Yes, and UI should be perfect."
- Navigation: one press moves to the nearest item that way, the one a person would expect, and never past one. Every item can be reached with the D-pad and with the stick, and going back the other way returns to where you came from. Lists and rows scroll to keep the choice in view. Every page remembers its choice. Something is always chosen, also after a page changes, an item disappears or a mouse was used. Holding a direction repeats at an even pace, a fast press during an animation is never lost or misread. L1 and R1 turn tabs, B always goes back one step.
- Proven, not guessed: a script visits every page, presses every direction from every item at 1280 x 800, and fails on an item that cannot be reached, a skipped neighbour, a way back that differs, a lost choice, or a choice outside the picture.
- Dynamic: a living 3D scene behind the menus (your soldier, your gun, the island, the storm on the horizon) that answers to what is chosen, pages that move into each other, items that react with weight. Words hold still while being read.
- Motion blur on the change: the frame round the chosen item sweeps to the next one with a short directional smear along its way (about 120 to 180 ms), and so do pictures of guns and soldiers when they swap. The words of the item you land on are sharp at once. Input never waits for an animation. A setting turns it off.
- Smooth: 60 on the Deck in every menu. Build the smear from cheap things (stretched, fading copies, transform and opacity, or the shader of the 3D scene), not from large CSS blurs.
- One system for spacing, type sizes, colours and icons. Nothing cut off, overlapping or off the grid at 1280 x 800 and 1920 x 1080. Buttons are drawn, never named.

## Steam Deck first (binding)
27 December 2026, the owner: "Make sure it runs smooth 60 FPS on the Steam Deck and looks really nice with nice graphics."
- Target: steady 60 on a Steam Deck at 1280 x 800, through Electron like the owner's other games. Both halves count: a smooth but plain picture has failed too.
- We have no Deck here. Its processor and graphics chip are several times slower than this M3 Pro, so we work to stand-in limits measured on this Mac. They are estimates with room to spare, not proof; only the owner's Deck proves it.
- Limits on this M3 Pro at 1280 x 800, Deck preset, in the worst spots (town, storm, several squads fighting): simulation 2 ms in all (combat 0.7, bots 0.9, match 0.2, rest spare), all JavaScript per frame 4.5 ms including drawing calls, graphics chip 3 ms. Report the 99th percentile as well as the average: spikes are what people feel. No garbage per frame in hot paths, no shader compiled during play (warm everything while loading), no loading hitch above 4 ms.
- At most 300 draw calls and 900 thousand triangles with shadows, 700 MB of graphics memory, KTX2 textures.
- Shares of the 3 ms of drawing: world, sky, plants, shadows and post 1.85, people 0.6, gun and effects 0.4, things of the match 0.15 (at most 25 draw calls).
- Presets: Deck (the default there), High (this Mac, 1080p), Ultra. Same art, same light, same distance at which people can be seen; they differ in shadow size, plant density, post effects and resolution. Dynamic resolution may go down to 80 percent on Deck, with a good upscale and sharpening. The interface always draws at full resolution.
- Spend where the eye goes: light, materials, the gun in your hands, sky and haze. Bake what holds still (sky light, ambient occlusion). Save on what nobody sees.
- Readable and fully playable on the Deck: its screen, its sticks, triggers, trackpads and back buttons.

## Goals, non-goals, failure
- First playable: one island of 640 x 640 m (makeWorld takes a size, so it can grow) with one dense harbour town, one industrial yard, one hillside village, fields, woods and roads between them.
- Not now: online play, accounts, shops, real money, phones (keep it possible), more maps.
- It has failed if: shooting feels weak; people act like robots; it drops below 60 on a Steam Deck at 1280 x 800; a new player is confused; outside looks like plain boxes.

## Approaches weighed
1. Unity: best picture, turned down by the owner. 2. Extend Oath of Valor: low-poly look and small maps, does not fit. 3. **New three.js game that borrows Cold Entry's scanned surfaces, soldiers, motion capture, guns, hands and recordings (picked)**: photoreal pieces that are already ours or CC0, new open-world renderer.

## Rules of the code
- `src/core`, `src/world` (without drawing), `src/combat`, `src/bots`, `src/match` are the simulation: no DOM, no three.js, no Math.random, no Date. All of it runs in node. Fixed step 1/60 s.
- Everything in the match must survive `JSON.parse(JSON.stringify(match.save()))` followed by `load()`: that is pause and resume, also after closing the tab.
- Metres, y up. yaw 0 looks at +z; forward (sin yaw, 0, cos yaw), right (-cos yaw, 0, sin yaw). pitch > 0 looks up. Actor x, y, z is at the feet.
- Everybody acts only through `actor.cmd` (src/core/actor.js). Bots get no other power: same speed, recoil, reload, damage.
- Simulation talks to drawing and sound only through `Events`.
- Stay inside your own files. Need a change elsewhere? Say so in your report, or work round it in your own files. Never edit src/core.
- `../cold-entry-test` is READ ONLY. Copy what you need into this folder (assets go to public/tex, public/data, public/audio; only what is used). Its AGENTS.md explains how things work. Don't download anything from the internet and don't install packages. Tell in docs/CREDITS.md (append) where copied things come from (Cold Entry's README lists sources).
- Do not run git. The lead commits.
- Test in node first. For pictures use Playwright through `scripts/browser.mjs` with `GPU=metal` (headless, always `--mute-audio`), one browser at a time, closed when done. Use your own port (below), stop only processes you started. This machine is shared: 18 GB.
- Budget: see "Steam Deck first". It replaces every looser number, also in your brief.

## Interfaces
### World, `src/world/index.js`: `makeWorld({ seed, size })`
As in `src/stub/world.js`: `size, seed, water, height(x,z), solids[{x,y,z,hx,hy,hz,ry,mat}], ray(ox,oy,oz,dx,dy,dz,max) -> {t,nx,ny,nz,mat,solid}|null, near(x,z,r), floorAt(x,y,z), path(a,b) -> [{x,y,z}] (over ground, through doors, up stairs), cover(x,z,r) -> [{x,y,z,nx,nz,h}], doors[{id,x,y,z,ry,open}], toggleDoor(id), buildings, pois[{name,x,z,r}], lootSpots[{x,y,z,tier}], buySpots, vehicleSpots, duelArena{x,y,z,spawns}, save(), load()`. `ray` must answer in under 0.01 ms on average (grid). `mat`: grass dirt asphalt concrete brick wood metal glass sand water.
### Combat, `src/combat/index.js`
`GUNS` (id -> {name, kind, ammo, mag, rpm, dmg, headMul, falloff, spread, recoil, reload, adsTime, zoom, auto, tier}), `makeGun(id, rarity)`, `class Combat { constructor(world, actors, events, rng); step(dt); save(); load(); vehicles; projectiles; hurt(target, amount, from, info) }`. It moves everybody (walk, sprint, slide, crouch, prone, jump, mantle, swim, ladders and stairs, freefall, parachute, driving), fires, reloads, plates, grenades, downs and kills. `combat.onDown(actor, by)` and `combat.onDead(actor, by)` are hooks the match sets. If a squad mate is still up a person goes `down`, else dies.
### Bots, `src/bots/index.js`
`class Bots { constructor(world, actors, combat, match, rng); step(dt); save(); load(); intent(actor) -> short words; say -> emits 'chat' events {id, text} }`. Fills `actor.cmd` for every `actor.bot`. Work is spread over frames: the cost of a step stays under 2 ms.
### Match, `src/match/index.js`
`class Match { constructor({seed, world, events}); actors; combat; bots; zone{x,z,r,nx,nz,nr,phase,t,dmg}; loot[{id,kind,item,n,x,y,z,taken}]; plane{x,y,z,dx,dz,t}; stations; contracts; duel; time; state('plane'|'play'|'over'); alive; squadsLeft; step(dt); use(actor); buy(actor, item); nearby(actor) -> what `use` would do; result(id); save(); static load(world, data, events) }`. The match owns the order: bots.step, combat.step, then its own rules.
### Drawing
- `src/gfx/env/index.js`: `class Env { constructor(renderer, scene, camera, world); async load(onProgress); update(dt, camera, match); resize(w,h); render() }` owns terrain, buildings, plants, sky, sun and cascaded shadows, the salt storm wall, water, post effects, dynamic resolution.
- `src/gfx/gun/index.js`: `class GunView { constructor(renderer, scene, camera, world); async load(onProgress); update(dt, me, match, events); }` first-person hands and guns, muzzle flash, tracers, impacts, blood, shells, smoke, explosions, vehicles, camera feel. Also exports `async loadGunModel(id)` for others.
- `src/gfx/people/index.js`: `class People { constructor(renderer, scene, camera, world); async load(onProgress); update(dt, me, match, events) }` everybody else's bodies, parachutes, names over squad mates, with three levels of detail.
- `src/ui/things.js`: `class Things { constructor(renderer, scene, camera, world); async load(onProgress); update(dt, me, match, events) }` draws what belongs to the match: loot on the ground, crates, buy stations, contract markers, supply drops, the plane. World keeps the ground at buySpots free and draws none of these; vehicles stay with GunView.
- `src/ui/index.js`: `class Ui { constructor(root); hud(me, match, dt, events); loading(k 0..1); show(page); on(name, fn) }` and `src/ui/input.js`: `class Input { constructor(canvas); fill(cmd, me, dt); device }`; `src/ui/sound.js`: `class Sound { load; update(me, match, events, dt) }`. `src/main.js` shows how all of it is called; `ui.on` names: play, resume (with saved data or nothing), pause. Pages: title, hud, pause, over, settings.
### Events (add your own and list them in your report)
shot{id,gun,x,y,z,dx,dy,dz,len,mat} hit{id,by,amount,head,armor,x,y,z} break{id} down{id,by,gun} kill{id,by,gun,head} revive{id,by} step{id,mat,run} reload{id,gun} plate{id} boom{x,y,z,kind} chute{id} land{id} pickup{id,kind,item} buy{id,item} zone{phase} duel{a,b} duelEnd{winner} contract{squad,kind,done} chat{id,text} door{id,open} teach{key} over{place}

## Who does what
| Agent | Owns | Port |
|---|---|---|
| World | src/world, src/gfx/env, public/tex, tests/world*, scripts/world* | 5181 |
| Combat | src/combat, src/gfx/gun, public/data/guns, tests/combat*, scripts/combat* | 5182 |
| Computer players | src/bots, src/gfx/people, public/data/people, tests/bots*, scripts/bots* | 5183 |
| Match and menus | src/match, src/ui, public/audio, tests/match*, scripts/match* | 5184 |
| Picky critic | nothing: plays, measures, reports | 5185 |
| Lead | src/core, src/stub, src/main.js, index.html, docs, git | 5180 |
World's surfaces are for everybody: public/tex/env-*. Put others in public/tex/gun-* and public/tex/people-*.
