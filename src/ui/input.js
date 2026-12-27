// From hands to commands. Mouse and stick only ever ADD a turn to where you really point (me.yaw, me.pitch): the recoil lives there, so pulling against it works exactly and nothing here smooths or corrects it.
import { live } from './live.js'
import { settings, keyOf, padOf } from './settings.js'
import { pad, B, isDown, stick, rumble } from './pad.js'
import { each, sense } from './beat.js'
const ONCE = ['jump', 'crouch', 'prone', 'reload', 'use', 'swap', 'plate', 'melee', 'strike', 'ping', 'map', 'pause'], RAD = Math.PI / 180, TURN = { x: 215, y: 140 }
const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a }
export class Input {
  constructor(canvas) {
    this.can = canvas; this.keys = new Set(); this.dx = this.dy = 0; this.hits = {}; this.low = ''; this.aimOn = false; this.run = false; this.boost = 0; this.next = 0; this.t = 0; live.input = this; this.lock = false
    addEventListener('keydown', e => { if (live.menu || e.defaultPrevented) return /* a page has used it: the key that closes the pause does not open it again */; const c = e.code; if (['F5', 'F12'].includes(c) || e.metaKey) return; e.preventDefault(); if (e.repeat) return; live.ui?.device('keys'); this.keys.add(c); this.press('keys', c) })
    addEventListener('keyup', e => this.keys.delete(e.code)); addEventListener('blur', () => this.keys.clear())
    addEventListener('mousedown', e => { if (live.menu) return; if (!this.lock) { this.grab(); if (e.button === 0) return } live.ui?.device('keys'); this.keys.add('Mouse' + e.button); this.press('keys', 'Mouse' + e.button) }); addEventListener('mouseup', e => this.keys.delete('Mouse' + e.button))
    addEventListener('mousemove', e => { if (live.menu || !this.lock) return; if (Math.abs(e.movementX) + Math.abs(e.movementY) > 900) return; this.dx += e.movementX; this.dy += e.movementY; if (live.device !== 'keys' && !(window.deck && pad.on)) live.ui?.device('keys') })
    addEventListener('wheel', e => { if (!live.menu && Math.abs(e.deltaY) > 3 && performance.now() > this.next) { this.next = performance.now() + 220; this.hits.swap = 1 } }, { passive: true })
    document.addEventListener('pointerlockchange', () => { const was = this.lock; this.lock = document.pointerLockElement === canvas; if (was && !this.lock && !live.menu) live.ui?.fire('pause') })
    // Presses are collected on every picture of the screen, also on those the game leaves out to keep an even pace, so none is lost.
    each(() => { if (live.menu || !pad.on) return; if (pad.hit.some(Boolean)) live.ui?.device('pad'); for (let i = 0; i < 16; i++) if (pad.hit[i]) this.press('pads', i) })
  }
  get device() { return live.device }
  grab() { this.keys.clear(); this.hits = {}; this.dx = this.dy = 0; if (window.deck?.lock) { /* the Steam Deck's gyro and trackpads can aim too */ if (!this.lock) window.deck.lock(); return } if (live.device === 'keys' && !this.lock) try { this.can.requestPointerLock?.({ unadjustedMovement: true })?.catch?.(() => { try { this.can.requestPointerLock?.()?.catch?.(() => {}) } catch { /* only after a click */ } }) } catch { /* the first click does it */ } }
  press(kind, v) { const of = kind === 'keys' ? keyOf : padOf; const out = live.match && live.ui?.screen?.watching && !live.menu; for (const a of ONCE) if (of(a) === v) { if (out && a === 'jump') live.ui.next(); else if (out && a === 'swap') live.ui.other(); else if (a === 'pause') live.ui?.fire('pause'); else if (a === 'map') { if (live.match) live.ui?.open('map') } else this.hits[a] = kind } if (of('sprint') === v && kind === 'pads') this.run = true; if (of('aim') === v && !settings.holdAim) this.aimOn = !this.aimOn }
  down(a) { const p = padOf(a); return this.keys.has(keyOf(a)) || (pad.on && p !== null && isDown(p)) }
  fill(cmd, me, dt) {
    sense(); this.t += dt; const h = this.hits, D = a => this.down(a); this.hits = {}
    if (live.menu) { Object.assign(cmd, { mx: 0, mz: 0, fire: false, aim: false, jump: false, sprint: false, reload: false, use: false, plate: false, melee: false, grenade: false, slot: -1, chute: false, yaw: me.yaw, pitch: me.pitch }); this.dx = this.dy = 0; return }
    // Walking
    let x = (D('right') ? 1 : 0) - (D('left') ? 1 : 0), z = (D('forward') ? 1 : 0) - (D('back') ? 1 : 0); const l = Math.hypot(x, z); if (l > 1) { x /= l; z /= l } const [sx, sy] = pad.on ? stick(0) : [0, 0]; if (sx || sy) { x = sx; z = -sy } cmd.mx = x; cmd.mz = z
    if (z < .3) this.run = false; const run = this.keys.has(keyOf('sprint')) || this.run; cmd.sprint = run && z > .3
    // Low: a press goes down, another one up again; jumping and sprinting stand up
    const car = me.vehicle != null && me.vehicle !== false, air = me.state === 'fall' || me.state === 'chute'; if (h.crouch) { this.low = this.low === 'crouch' ? '' : 'crouch'; if (run && z > .3) this.slide = .25 } if (h.prone) this.low = this.low === 'prone' ? '' : 'prone'
    if (h.jump && this.low) { this.low = ''; if (!air && me.stance !== 'stand') h.jump = 0 } if (this.slide > 0) this.slide -= dt; else if (cmd.sprint && this.low && me.act !== 'slide') this.low = ''; if (car || me.state === 'plane') this.low = ''; cmd.crouch = this.low === 'crouch'; cmd.prone = this.low === 'prone'; if (air) { cmd.crouch = !!h.crouch; this.low = '' }
    cmd.jump = car ? D('jump') : !!h.jump; cmd.chute = false
    // Hands. Use and reload may share a button: something in reach wins.
    const both = padOf('use') === padOf('reload'), near = live.near; let use = D('use'), rel = !!h.reload; if (h.use === 'pads' && both) { this.mine = near ? 'use' : 'reload' } if (pad.on && both && isDown(padOf('use')) && !this.keys.has(keyOf('use'))) { use = this.mine === 'use'; rel = !!h.reload && this.mine !== 'use' && h.reload === 'pads' || h.reload === 'keys' }
    cmd.use = use || h.use === 'keys' || (h.use === 'pads' && (!both || this.mine === 'use')); cmd.reload = rel; cmd.plate = D('plate') || !!h.plate; cmd.melee = !!h.melee; cmd.fire = D('fire'); cmd.aim = settings.holdAim ? D('aim') : this.aimOn; cmd.grenade = D('grenade') ? (me.grenades > 0 ? true : 'smoke') : false; cmd.strike = !!h.strike
    cmd.slot = h.swap ? 1 - me.slot : -1; if (this.keys.has('Digit1')) cmd.slot = 0; else if (this.keys.has('Digit2')) cmd.slot = 1; if (h.ping) this.ping(cmd, me)
    // Looking
    const g = me.guns[me.slot], zoom = g && live.gunStats ? live.gunStats(g).zoom || 1 : 1, aim = me.aimT || 0, slow = 1 + (settings.aimSens / Math.max(1, zoom) - 1) * aim; let yaw = -this.dx * .0021 * settings.sens * slow, pitch = -this.dy * .0021 * settings.sens * slow; this.dx = this.dy = 0
    const [rx, ry] = pad.on ? stick(2, .1) : [0, 0]
    if (rx || ry) {
      const r = Math.min(1, Math.hypot(rx, ry)), k = r ** 1.75 / r; this.boost = r > .96 && aim < .3 ? Math.min(1, this.boost + dt * 3.2) : 0; const help = this.help(me, dt, rx, sx), v = TURN.x * RAD * settings.padSens * slow * (1 + this.boost * .55)
      // Aim help slows sideways turning only. Up and down stays exactly what the thumb does, because that is where the recoil is answered.
      yaw += -rx * k * v * dt * help.slow + help.turn; pitch += -ry * k * TURN.y * RAD * settings.padSens * slow * dt
    } else { this.boost = 0; if (sx && pad.on) yaw += this.help(me, dt, 0, sx).turn }
    if (settings.invert) pitch = -pitch; cmd.yaw = me.yaw + yaw; cmd.pitch = Math.max(-1.5, Math.min(1.5, me.pitch + pitch))
  }
  // Gentle, and only with a controller: near an opponent you can see, the sight turns a little slower and goes along with a third of their movement while a thumb is on a stick.
  help(me, dt, rx, sx) {
    const out = { slow: 1, turn: 0 }, m = live.match, G = me.guns[me.slot]; if (!settings.assist || !m || !G || (me.state !== 'alive' && me.state !== 'duel')) return out
    if ((this.scan = (this.scan || 0) - dt) <= 0) { this.scan = .1; let best = null, s = .16; const fx = Math.sin(me.yaw), fz = Math.cos(me.yaw); for (const b of m.actors) { if (b.squad === me.squad || (b.state !== 'alive' && b.state !== 'duel')) continue; const x = b.x - me.x, z = b.z - me.z, d = Math.hypot(x, z); if (d > 70 || d < 1.5 || (x * fx + z * fz) / d < .93) continue; const off = Math.abs(wrap(Math.atan2(x, z) - me.yaw)), up = Math.abs(Math.atan2(b.y + 1.1 - me.y - me.eye, d) - me.pitch); if (up > .2 || off > s) continue; if (m.world.clear ? !m.world.clear(me.x, me.y + me.eye, me.z, b.x, b.y + 1.2, b.z) : false) continue; s = off; best = b } this.who = best; this.wasA = null }
    const b = this.who; if (!b || (b.state !== 'alive' && b.state !== 'duel')) return out; const d = Math.hypot(b.x - me.x, b.z - me.z), at = Math.atan2(b.x - me.x, b.z - me.z), off = Math.abs(wrap(at - me.yaw)), size = Math.atan(.42 / d), near = Math.max(0, 1 - Math.max(0, off - size) / (size * 2.2 + .012)); out.slow = 1 - .42 * near
    if (this.wasA !== null && this.wasA !== undefined && (rx || sx)) out.turn = Math.max(-.02, Math.min(.02, wrap(at - this.wasA))) * .33 * near; this.wasA = at; return out
  }
  ping(cmd, me) { const w = live.match?.world, c = Math.cos(me.pitch), dx = Math.sin(me.yaw) * c, dy = Math.sin(me.pitch), dz = Math.cos(me.yaw) * c, h = w?.ray(me.x, me.y + (me.eye || 1.6), me.z, dx, dy, dz, 400); if (h) { cmd.ping = { x: me.x + dx * h.t, y: me.y + 1.6 + dy * h.t, z: me.z + dz * h.t, kind: 'go' }; live.sound?.menu?.('ping') } }
}
export { rumble, B }
