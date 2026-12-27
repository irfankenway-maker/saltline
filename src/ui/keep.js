// The match you can always come back to. Turning it into text takes well under a millisecond and happens between two pictures; writing it down is a worker's job, so nothing ever waits for the disk.
let w = null, n = 0; const wait = new Map()
export const cost = { text: [], bytes: 0 }
const ask = (m, back) => { if (!globalThis.Worker) return Promise.resolve(null); if (!w) { w = new Worker(new URL('./keep.worker.js', import.meta.url), { type: 'module' }); w.onmessage = e => { wait.get(e.data.n)?.(e.data.v); wait.delete(e.data.n) }; w.onerror = () => { for (const f of wait.values()) f(null); wait.clear() } } m.n = ++n; w.postMessage(m); return back ? new Promise(r => { wait.set(m.n, r); setTimeout(() => { if (wait.delete(m.n)) r(null) }, 4000) }) : null }
export const keep = {
  meta: null, // { time, alive, squads, level } of the kept match, or null
  async look() { return this.meta = await ask({ do: 'meta' }, true) },
  save(m) { if (m.state === 'over') return this.clear(); const t = performance.now(), text = JSON.stringify(m.save()); cost.text.push(performance.now() - t); if (cost.text.length > 400) cost.text.shift(); cost.bytes = text.length; this.meta = { time: m.time, alive: m.alive, squads: m.squadsLeft, level: m.level }; ask({ do: 'save', text, meta: this.meta }) },
  async load() { const t = await ask({ do: 'load' }, true); try { return t ? JSON.parse(t) : null } catch { return null } },
  clear() { if (!this.meta) return; this.meta = null; ask({ do: 'clear' }) },
}
