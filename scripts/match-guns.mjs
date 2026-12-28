// Every gun as its owner hears it, one shot and then a burst, written to files without a speaker: GPU=metal node scripts/match-guns.mjs OUTDIR [open|street|room] [gun,...]
import { mkdirSync, writeFileSync } from 'node:fs'; import { join } from 'node:path'
const { chromium } = await import('playwright'), { launch } = await import('./browser.mjs'), [out, space = 'open', only = ''] = process.argv.slice(2); mkdirSync(out, { recursive: true })
const b = await chromium.launch(launch), p = await b.newPage(); p.on('pageerror', e => console.log('ERROR', e.stack)); p.on('console', m => console.log(m.text().slice(0, 300)))
try {
  await p.goto((process.env.AT || 'http://localhost:5184') + '/package.json')
  const ids = await p.evaluate(async only => { const { Sound } = await import('/src/ui/sound.js'), { GUNS } = await import('/src/combat/guns.js'); window.S0 = Sound; window.GN = GUNS; window.SND = new Sound(); const t = performance.now(); await SND.load(); console.log('load', performance.now() - t); return only ? only.split(',') : Object.keys(GUNS) }, only)
  for (const id of ids) { const z = await p.evaluate(async ([id, space]) => {
    const hush = id.endsWith('-'), g = id.replace('-', ''), gap = 60 / GN[g].rpm, c = new OfflineAudioContext(2, 5 * 48000, 48000), s = Object.assign(Object.create(S0.prototype), SND, { ctx: null, live: 0, count: {}, last: {}, bed: {}, wall: new Map(), space: { room: 0, street: 0, open: 0, [space]: 1 }, t: 0, test: true, tunes: {}, scene: null, want: null }); s.start(c)
    const at = [.3]; for (let i = 0; i < 10 && 2.5 + i * gap < 3.6; i++) at.push(2.5 + i * gap)
    for (const t of at) c.suspend(Math.round(t * 375) * 128 / 48000).then(() => { s.t = t; s.shot(g, 0, 0, 0, true, hush, 1); c.resume() })
    const q = await c.startRendering(), o = new Float32Array(q.length * 2); for (let k = 0; k < 2; k++) { const d = q.getChannelData(k); for (let i = 0; i < d.length; i++) o[i * 2 + k] = d[i] } let z = ''; const u = new Uint8Array(o.buffer); for (let i = 0; i < u.length; i += 32768) z += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(z)
  }, [id, space]); const d = Buffer.from(z, 'base64'), h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + d.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(3, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(48000, 24); h.writeUInt32LE(384000, 28); h.writeUInt16LE(8, 32); h.writeUInt16LE(32, 34); h.write('data', 36); h.writeUInt32LE(d.length, 40); writeFileSync(join(out, id + '.wav'), Buffer.concat([h, d])) }
} finally { await b.close() }
