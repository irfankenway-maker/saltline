# Where things come from

## Guns, hands, effects and cars
- All 20 guns are our own designs with our own names. The shapes come from our earlier game Cold Entry and from `scripts/combat-models.py` (Bulwark, Fathom, Curlew with its walnut stock, Maul); no real maker's name, logo or model is used.
- Hands and arms: body from [MakeHuman](http://www.makehumancommunity.org) (CC0), gloves and sleeves are ours. Cloth and leather surfaces: [Poly Haven](https://polyhaven.com) (CC0), by way of Cold Entry.
- Flashes, smoke, fire, dust, blood and bullet marks: painted by our own code (`scripts/combat-fxart.mjs`) and marks from Cold Entry.
- The two cars: built by our own code (`src/gfx/gun/carmesh.js`).

## People
- Bodies, faces and clothes: [MakeHuman](http://www.makehumancommunity.org) (CC0), by way of our earlier game Cold Entry, packed again by `scripts/bots-pack.mjs`. Camouflage patterns are woven by our own code.
- Movement: the [CMU motion capture database](http://mocap.cs.cmu.edu), created with funding from NSF EIA-0196217, by way of Cold Entry (ten short clips). Sprinting, strafing, crawling, jumping, sliding, falling, the parachute, sitting, reviving and swimming are made by our own code on top of them. Falls after a hit are worked out live.
- Names, personalities and chat lines of the computer players: written for this game.

## Sound and music
- Gunshots, bolts, magazines and other gun handling: [Free Firearm Sound Library](https://github.com/buddingmonkey/FreeFirearmsSFXLibrary) by Ben Jaszczak, Brian Nelson, Kevin Heras and Matthew Nanney (CC0), by way of Cold Entry. Every gun here mixes its own shot from them (`SAY` in `src/ui/sound.js`).
- Sea, wind, gale, plane, parachute, fire, thunder, splashes, explosions, steps on grass, gravel, metal and in water, cloth, plates, tyres and crashes: made with the tool earshot, as new takes of recordings in the public domain or from recipes of such takes (`scripts/match-audio/*.json`, packed by `scripts/match-audio.mjs`).
- Other steps, impacts and the music (menu, tense, fight, won, lost): made for Cold Entry by its own tools, copied from there.
- The small sounds of the menus and marks (`src/ui/taps.js`) and the echo of rooms, streets and open land (`src/ui/echo.js`): computed by our own code while loading, after the method of Cold Entry.

## Screen and menus
- Typeface: [Archivo](https://github.com/Omnibus-Type/Archivo) by Omnibus-Type (SIL Open Font License 1.1), from the package @fontsource-variable/archivo.
- `src/ui/pace.js` (even pictures), `src/ui/pad.js` (controllers) and `src/ui/glyphs.js` (drawn buttons): copied from Cold Entry, our own code.
- Flags, symbols, crates, loot, buy stations, the supply drop and the plane: drawn and built by our own code (`src/ui/look.js`, `src/ui/shapes.js`).

## The island
- Land, streets, houses, wrecks, boats, containers, the sea fort, signs, plants, sky, sea and the salt storm: built and drawn by our own code (`src/world`, `src/gfx/env`). All place and shop names are made up.
- Scanned surfaces, wallpapers, wall and floor tiles and cloth among them (`public/tex/env-col.ktx2`, `env-nor.ktx2`, packed by `scripts/world-tex.mjs`): [Poly Haven](https://polyhaven.com) (CC0), by way of Cold Entry.
- Some of the furniture and two framed paintings, also used in our own smaller frames (`public/data/env-furniture.*`, made lighter by `tools/world_furniture.py`): Poly Haven (CC0), by way of Cold Entry. The rest is modelled by our own code.
