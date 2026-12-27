// Pictures and numbers of the world. GPU=metal node scripts/world-shot.mjs OUT_DIR [place...]   PRESET=deck|high|ultra SIZE=1280x800 TIME=1 (numbers) SEED=1
import fs from 'node:fs'; import { spawn } from 'node:child_process'; import { chromium } from 'playwright'; import { launch } from './browser.mjs'
const [, , out = 'shots', ...want] = process.argv, root = new URL('../', import.meta.url).pathname; fs.mkdirSync(out, { recursive: true })
const wait = ms => new Promise(r => setTimeout(r, ms)), [w, h] = (process.env.SIZE || '1920x1080').split('x').map(Number), preset = process.env.PRESET || 'high'
// x, z, yaw, pitch, height over the ground, highest floor to stand on, storm [x, z, r]
export const PLACES = JSON.parse(fs.readFileSync(new URL('./world-places.json', import.meta.url)))
const srv = spawn(root + 'node_modules/.bin/vite', ['--config', 'scripts/world-vite.config.mjs', '--port', '5181', '--strictPort', '--logLevel', 'warn'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] }); srv.stderr.on('data', d => console.log('vite', String(d).slice(0, 400)))
let b; const stop = async () => { await b?.close().catch(() => {}); srv.kill() }; process.on('SIGINT', () => stop().then(() => process.exit(1)))
try {
  b = await chromium.launch(launch); const p = await b.newPage({ viewport: { width: w, height: h } }), seen = new Set(); p.on('pageerror', e => console.log('error', e.stack?.slice(0, 900))); p.on('console', m => { const t = m.text(); if ((m.type() === 'error' || m.type() === 'warning') && !seen.has(t)) { seen.add(t); if (seen.size < 9) console.log(m.type(), t.slice(0, 1800)) } })
  for (let i = 0; i < 40; i++) { try { await p.goto(`http://localhost:5181/world.html?shot&preset=${preset}&seed=${process.env.SEED || 1}`); break } catch { await wait(150) } }
  await p.waitForFunction('window.W?.ready', null, { timeout: 90000 }); console.log('loaded in', Math.round(await p.evaluate('W.loaded')), 'ms')
  if (process.env.EVAL) console.log(JSON.stringify(await p.evaluate(process.env.EVAL)))
  for (const k of want.length ? want : Object.keys(PLACES)) {
    const c = PLACES[k] || k.split(',').map(Number); if (!c.length) continue
    if (process.env.COST) { // what each part costs: the whole picture against the picture without it, taken in turns
      const r = await p.evaluate(async ([c, n, only]) => {
        const E = W.env, V = { all: {}, solid: { solid: 1 }, furn: { furn: 1 }, ground: { ground: 1 }, grass: { grass: 1 }, trees: { trees: 1 }, sky: { sky: 1 }, sea: { sea: 1 }, world: { solid: 1, furn: 1, ground: 1, grass: 1, trees: 1, sky: 1, sea: 1 }, msaa2: { samples: 2 }, msaa0: { samples: 0 }, ...window.VARIANTS }, res = {}; E.fixed = E.post.scale = 1; W.storm(...(c[6] || [0, 0, 0])); W.at(c[0], c[1], c[2], c[3] || 0, c[4] ?? 1.68, c[5] ?? 60)
        const gl = W.renderer.getContext(), px = new Uint8Array(4), timer = E.timer; E.timer = null; const done = () => { W.renderer.setRenderTarget(E.post.eye[0]); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, new Float32Array(4)) }
        for (const k in V) res[k] = []; for (let i = 0; i < n; i++) for (const k in V) { if (only && k !== 'all' && !only.includes(k)) continue; const v = V[k]; E.hide = v; const s = v.samples ?? E.set.samples; if (E.post.samples !== s) E.post.resize(E.post.w, E.post.h, s); v.on?.(); for (let j = 0; j < 4; j++) W.frame(1 / 60); done(); const t = performance.now(); for (let j = 0; j < 24; j++) W.frame(1 / 60); done(); res[k].push((performance.now() - t) / 24); v.off?.(); await new Promise(r => setTimeout(r)) } E.timer = timer
        E.hide = null; const med = a => a.sort((x, y) => x - y)[Math.floor(a.length * .2)]; const all = med(res.all), o = { all: +all?.toFixed(2) }; for (const k in res) if (k !== 'all' && res[k].length) o[k] = +(all - med(res[k])).toFixed(2); return o
      }, [c, +process.env.COST, process.env.ONLY?.split(',')]); console.log(k.padEnd(10), JSON.stringify(r)); continue
    }
    const r = await p.evaluate(async ([c, time, n]) => {
      W.env.time = 20; if (time) W.env.fixed = W.env.post.scale = 1; W.storm(...(c[6] || [0, 0, 0])); W.at(c[0], c[1], c[2], c[3] || 0, c[4] ?? 1.68, c[5] ?? 60); const js = [], gpu = []; for (let i = 0; i < n; i++) { if (time && i % 3 === 0) W.pos.x += .02; js.push(W.frame(1 / 60)); if (time) gpu.push(W.env.stats.gpu); if (i % (time ? 1 : 8) === 0) await new Promise(r => requestAnimationFrame(r)) }
      const q = (a, k) => a.slice().sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * k))], m = a => a.reduce((x, y) => x + y, 0) / a.length, J = js.slice(20), P = gpu.slice(20), S = W.env.stats; return { js: [m(J), q(J, .99)].map(v => +v.toFixed(2)), gpu: time ? [m(P), q(P, .5), q(P, .99)].map(v => +v.toFixed(2)) : +S.gpu.toFixed(2), calls: S.calls, ktris: Math.round(S.tris / 1000), y: +W.pos.y.toFixed(1) }
    }, [c, !!process.env.TIME, process.env.TIME ? 260 : 60]); console.log(k.padEnd(10), JSON.stringify(r)); await p.screenshot({ path: `${out}/${k.replace(/,/g, '_')}.png` })
  }
} finally { await stop() }
