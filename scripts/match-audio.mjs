// Packs the game's sounds: node scripts/match-audio.mjs
// 1. Recordings from ../cold-entry-test/public/audio (read only), only the ones Saltline plays. 2. Sounds that were missing there, made by earshot from the lists in scripts/match-audio. 3. The music.
// Out: public/audio/sounds.bin + .json {name: [[offset, bytes, seconds of loop?], ...]} and music.bin + .json. Loops carry .1 s of their other end on both sides, so the seam is never heard.
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
const HERE = resolve(import.meta.dirname, '..'), FROM = resolve(HERE, '../cold-entry-test/public/audio'), OUT = join(HERE, 'public/audio'), TMP = process.env.TMP_AUDIO || join(process.env.TMPDIR || '/tmp', 'saltline-audio'), FF = process.env.FFMPEG || 'ffmpeg', LEAD = .1
const TAKE = `shot rifle pistol varga battle shotgun heavy bigshot hush9 hushp thump brass dry magout magin bolt slide pumpback pumpfwd shellin hull
 wood tile soft stone cloth gear sling fall flop drop inwall inwood inmetal insoft glass clink crack flesh meat skull hurt breath heart boom flashbang pin plate swish click tick thunder rumble open push latch bang lock kick`.split(/\s+/)
const LOOP = ['sea', 'wind', 'gale', 'rush', 'fire', 'plane'], KB = { gale: 56, sea: 56, fire: 128 }
mkdirSync(TMP, { recursive: true }); mkdirSync(OUT, { recursive: true }); const D = join(HERE, 'scripts/match-audio'), ear = join(TMP, 'out'), run = (...a) => execFileSync(a[0], a.slice(1), { stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1e8 })
if (!existsSync(join(ear, 'sea.wav'))) { mkdirSync(ear, { recursive: true }); run('earshot', 'make', '--spec', join(D, 'spec.json'), '-o', ear); for (const k of ['plane', 'chute']) run('earshot', 'make', '--recipe', join(D, k + '.json'), '-o', join(ear, k + '.wav')) }
const J = JSON.parse(readFileSync(join(FROM, 'sounds.json'))), B = readFileSync(join(FROM, 'sounds.bin')), parts = [], map = {}; let at = 0
const add = (k, buf, loop) => { (map[k] ||= []).push(loop ? [at, buf.length, loop] : [at, buf.length]); parts.push(buf); at += buf.length }
for (const k of TAKE) { if (!J[k]) throw Error('no recording ' + k); for (const [o, n] of J[k]) add(k, B.subarray(o, o + n)) }
const seconds = f => { const b = readFileSync(f); let p = 12, rate = 48000, block = 4; while (p < b.length) { const id = b.toString('ascii', p, p + 4), n = b.readUInt32LE(p + 4); if (id === 'fmt ') { rate = b.readUInt32LE(p + 12); block = b.readUInt16LE(p + 20) } if (id === 'data') return n / block / rate; p += 8 + n + (n & 1) } return 0 }
for (const f of readdirSync(ear).filter(f => f.endsWith('.wav')).sort()) {
  const k = f.replace(/(_\d+)?\.wav$/, ''), src = join(ear, f), o = join(TMP, f.replace('.wav', '.ogg')), loop = LOOP.includes(k)
  if (loop) { // the end laid over the beginning (1 s), then the leads
    const L = seconds(src), X = 1, N = L - X; run(FF, '-v', 'error', '-y', '-i', src, '-filter_complex', `[0]atrim=0:${X},asetpts=PTS-STARTPTS,afade=t=in:d=${X}:curve=qsin[a];[0]atrim=${N}:${L},asetpts=PTS-STARTPTS,afade=t=out:d=${X}:curve=qsin[b];[a][b]amix=2:normalize=0[h];[0]atrim=${X}:${N},asetpts=PTS-STARTPTS[m];[h][m]concat=n=2:v=0:a=1,asplit=3[p][q][r];[p]atrim=${N - LEAD}:${N},asetpts=PTS-STARTPTS[l];[r]atrim=0:${LEAD},asetpts=PTS-STARTPTS[t];[l][q][t]concat=n=3:v=0:a=1,volume=${k === 'plane' ? -2 : 6}dB`, '-ar', '48000', '-c:a', 'libopus', '-b:a', (KB[k] || 48) + 'k', o); add(k, readFileSync(o), +N.toFixed(4)) }
  else { run(FF, '-v', 'error', '-y', '-i', src, ...(k === 'sea' ? [] : ['-ac', '1']), '-c:a', 'libopus', '-b:a', '56k', o); add(k, readFileSync(o)) }
}
writeFileSync(join(OUT, 'sounds.bin'), Buffer.concat(parts)); writeFileSync(join(OUT, 'sounds.json'), JSON.stringify(map))
const M = JSON.parse(readFileSync(join(FROM, 'music.json'))), Q = readFileSync(join(FROM, 'music.bin')), mm = { lead: M.lead, bar: M.bar }, mp = []; let mo = 0; for (const k of ['menu', 'tense', 'fight', 'won', 'lost']) { const [o, n, s] = M[k]; mm[k] = [mo, n, s]; mp.push(Q.subarray(o, o + n)); mo += n }
writeFileSync(join(OUT, 'music.bin'), Buffer.concat(mp)); writeFileSync(join(OUT, 'music.json'), JSON.stringify(mm)); console.log(`${Object.keys(map).length} sounds, ${(at / 1e6).toFixed(2)} MB; music ${(mo / 1e6).toFixed(2)} MB`)
