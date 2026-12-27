// GPU=metal node scripts/bots-shot.mjs OUTDIR [name name ...]: pictures of people from bots.html. Without names: all of them.
import { launch } from './browser.mjs'; import { createRequire } from 'node:module'; import { createServer } from 'vite'; import fs from 'fs'
const { chromium } = createRequire(import.meta.url)('playwright'), [out, ...only] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true })
const { SETS } = await import('./bots-sets.mjs'), s = await createServer({ server: { port: 5183, strictPort: true }, logLevel: 'error' }); await s.listen(); const b = await chromium.launch(launch)
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } }); p.on('console', m => { if (['error', 'warning'].includes(m.type())) console.log(m.type(), m.text().slice(0, 1500)) }); p.on('pageerror', e => console.log('page', String(e.stack || e).slice(0, 900)))
  await p.goto('http://localhost:5183/bots.html'); await p.waitForFunction(() => window.G && (G.ready || G.error), null, { timeout: 60000 }); const e = await p.evaluate(() => G.error); if (e) throw new Error(e)
  for (const [n, f, arg] of SETS) { if (only.length && !only.some(o => n.startsWith(o))) continue; const t = Date.now(), d = await p.evaluate(`(${f})(${JSON.stringify(arg ?? null)})`); if (typeof d === 'string' && d.startsWith('data:')) { fs.writeFileSync(`${out}/${n}.jpg`, Buffer.from(d.split(',')[1], 'base64')); console.log(n, Date.now() - t, 'ms', JSON.stringify(await p.evaluate(() => G.people.stats))) } else console.log(n, JSON.stringify(d)) }
} finally { await b.close(); await s.close() } process.exit(0)
