// The real game, from the title on: GPU=metal node scripts/match-game.mjs '<code using G, wait(ms), pic(name), to(seconds), auto(), press(key code)>' [size]
// auto() lets a bot's mind play for you. Muted, headless, one browser, closed when done. Pictures go to SHOTS or the scratch folder.
import { chromium } from 'playwright'; import { launch } from './browser.mjs'; import { mkdirSync } from 'node:fs'; import { join } from 'node:path'
const [code = '', size = '1280x800'] = process.argv.slice(2), [w, h] = size.split('x').map(Number), out = process.env.SHOTS || join(process.env.TMPDIR || '/tmp', 'saltline-shots'); mkdirSync(out, { recursive: true })
const b = await chromium.launch(launch), p = await b.newPage({ viewport: { width: w, height: h } }), seen = {}; const say = t => { t = t.slice(0, 600); if (!(seen[t] = (seen[t] || 0) + 1) || seen[t] === 1) console.log(t) }
p.on('pageerror', e => say('ERROR ' + e.stack)); p.on('console', m => ['error', 'warning'].includes(m.type()) && say(m.type().toUpperCase() + ' ' + m.text()))
await p.exposeFunction('shoot', async n => { await p.screenshot({ path: join(out, `${n}-${w}.png`) }) })
try {
  await p.goto(process.env.URL || 'http://localhost:5184/' + (process.env.Q || '')); await p.waitForFunction(() => window.G?.ready, null, { timeout: 180000 })
  console.log(JSON.stringify(await p.evaluate(async code => {
    const G = window.G, wait = ms => new Promise(r => setTimeout(r, ms)), pic = async n => { await wait(60); await window.shoot(n) }
    // Runs the match quickly without drawing, until so many seconds of it have passed
    const to = async s => { const m = G.match, was = G.paused; G.paused = true; for (let i = 0; m.time < s && m.state !== 'over'; i++) { m.step(1 / 60); if (i % 240 === 0) { G.events.drain(); await wait(0) } } G.events.drain(); G.paused = was; await wait(100) }
    const auto = (on = true) => { G.match.byId[1].bot = on; G.auto = on }, press = async (c, n = 90) => { dispatchEvent(new KeyboardEvent('keydown', { code: c, bubbles: true })); await wait(60); dispatchEvent(new KeyboardEvent('keyup', { code: c, bubbles: true })); await wait(n) }
    return await new Function('G', 'wait', 'pic', 'to', 'auto', 'press', `return (async()=>{${code}})()`)(G, wait, pic, to, auto, press)
  }, code) ?? null).slice(0, 3000))
} catch (e) { console.log('FAILED', e.message.slice(0, 900)) } finally { await b.close() }
