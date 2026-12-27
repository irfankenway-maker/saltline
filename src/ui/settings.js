// What the player chose. One live object everybody may read; `on` hears changes. No page needed, so it also loads in node.
const KEY = 'saltline.settings', store = globalThis.localStorage
export const DECK = !!globalThis.window?.deck || (/Linux/.test(globalThis.navigator?.platform || '') && Math.max(globalThis.screen?.width || 0, globalThis.screen?.height || 0) === 1280)
export const LIMITS = [30, 45, 60, 90, 120], PRESETS = ['deck', 'high', 'ultra'], LEVELS = ['Easy', 'Normal', 'Hard', 'Veteran']
// Actions, what they are called, the key and the controller button they start with. Buttons are numbers, they are always drawn.
export const ACTIONS = {
  forward: ['Walk forward', 'KeyW', null], back: ['Walk back', 'KeyS', null], left: ['Step left', 'KeyA', null], right: ['Step right', 'KeyD', null],
  sprint: ['Sprint', 'ShiftLeft', 10], jump: ['Jump, climb, open parachute', 'Space', 0], crouch: ['Crouch, slide', 'KeyC', 1], prone: ['Lie down', 'KeyZ', 13],
  fire: ['Fire', 'Mouse0', 7], aim: ['Aim', 'Mouse2', 6], reload: ['Reload', 'KeyR', 2], use: ['Use, pick up, revive', 'KeyF', 2], swap: ['Change gun', 'KeyQ', 3],
  plate: ['Put on armour', 'Digit4', 5], grenade: ['Grenade', 'KeyG', 4], melee: ['Hit', 'KeyV', 11], strike: ['Call a strike', 'KeyT', 15], ping: ['Mark a place', 'Mouse1', 12],
  map: ['Map', 'KeyM', 8], pause: ['Pause', 'Escape', 9],
}
const DEF = () => ({ level: 1, sens: 1, aimSens: .8, padSens: 1, invert: false, assist: true, holdAim: true, rumble: true, fov: 90, preset: DECK ? 'deck' : 'high', limit: 60, fps: false, text: 1, blur: true, hints: true, chat: true, master: .8, fx: .9, music: .6, menu: .8, keys: {}, pads: {} })
const read = () => { try { return JSON.parse(store?.getItem(KEY) || '{}') } catch { return {} } }
export const settings = { ...DEF(), ...read() }, ears = new Set()
export const on = f => { ears.add(f); return () => ears.delete(f) }
export function set(k, v) { if (settings[k] === v) return; settings[k] = v; try { store?.setItem(KEY, JSON.stringify(settings)) } catch { /* private window: keep it for now */ } for (const f of ears) f(k, v) }
export function reset() { const d = DEF(); for (const k in d) set(k, d[k]) }
export const keyOf = a => settings.keys[a] ?? ACTIONS[a][1], padOf = a => settings.pads[a] ?? ACTIONS[a][2]
// Taking a key that something else has gives that one your old key, so nothing is ever left without one. Reload and use may share a button.
export function rebind(kind, action, v) {
  const all = { ...settings[kind] }, of = kind === 'keys' ? keyOf : padOf, was = of(action), pair = a => kind === 'pads' && ['use', 'reload'].includes(a) && ['use', 'reload'].includes(action)
  for (const a in ACTIONS) if (a !== action && of(a) === v && !pair(a)) all[a] = was; all[action] = v; set(kind, all)
}
