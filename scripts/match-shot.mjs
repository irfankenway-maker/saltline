// Pictures of the interface: node scripts/match-shot.mjs <list of pages or all> [1280x800] [out folder]. GPU=metal on this MacBook. Never makes a sound.
import { chromium } from 'playwright'; import { launch } from './browser.mjs'; import { mkdirSync } from 'node:fs'
import { SHOTS } from './match-scenes.mjs'
const [what = 'all', size = '1280x800', out = '/private/tmp/claude-501/s/373750690861/scratchpad/shots'] = process.argv.slice(2), [w, h] = size.split('x').map(Number); mkdirSync(out, { recursive: true })
const b = await chromium.launch(launch), p = await b.newPage({ viewport: { width: w, height: h } }), bad = []; p.on('pageerror', e => bad.push(e.stack || e.message)); p.on('console', m => m.type() === 'error' && bad.push(m.text()))
try {
  await p.goto(process.env.URL || 'http://localhost:5184/scripts/match-dev.html'); await p.waitForFunction(() => window.T?.ready, null, { timeout: 60000 })
  for (const n of what === 'all' ? Object.keys(SHOTS) : what.split(',')) { const r = await p.evaluate(SHOTS[n]); await p.waitForTimeout(450); await p.screenshot({ path: `${out}/${n}-${w}.png` }); console.log(n, r ?? '') }
} catch (e) { console.log('FAILED', e.message.slice(0, 600)) } finally { if (bad.length) console.log([...new Set(bad)].slice(0, 6).join('\n')); await b.close() }
