// Your marks: signal flags of our own, crosshairs and colours, and the words for keys. Everything drawn, nothing copied.
import { live } from './live.js'
import { glyph, cap, MOUSE } from './glyphs.js'
import { keyOf, padOf } from './settings.js'
const I = '#0f1a1e', S = '#eef2ea', B = '#e8bd55', T = '#3f9f9a', F = '#e4573a', N = '#2b4a63'
const box = (c, d = '') => `<rect width="48" height="48" fill="${c}"/>${d}`
const FLAGS = {
  salt: box(S, `<path d="M0 30h48v18H0z" fill="${I}"/><path d="M0 30h48" stroke="${B}" stroke-width="3"/>`), cross: box(N, `<path d="M24 0v48M0 24h48" stroke="${S}" stroke-width="10"/>`),
  gull: box(T, `<path d="M4 20q11-10 20 6q9-16 20-6q-12-2-20 16Q16 18 4 20z" fill="${S}"/>`), anchor: box(S, `<path d="M24 13v26M15 19h18M9 28q2 11 15 12q13-1 15-12" fill="none" stroke="${N}" stroke-width="4.5"/><circle cx="24" cy="9.500" r="4" fill="none" stroke="${N}" stroke-width="3.500"/>`),
  lamp: box(I, `<path d="M24 14L0 4v20zM24 14L48 4v20z" fill="${B}"/><path d="M19 20h10l4 28H15z" fill="${S}"/><path d="M17.600 30h12.800l1 7H16.600z" fill="${F}"/><rect x="19" y="9" width="10" height="9" fill="${S}"/>`), wave: box(S, `<path d="M0 34q8-20 24-20q14 0 14 11q0 7-7 7q-5 0-5-5q-8 3-8 11q0 5 5 10H0z" fill="${T}"/><path d="M23 48q-5-5-5-10q8 6 30 2v8z" fill="${N}"/>`),
  rope: box(F, `<path d="M10 24q0-10 9-10q7 0 10 10q3 10 10 10q0 0 0 0M38 24q0-10-9-10q-7 0-10 10q-3 10-10 10" fill="none" stroke="${S}" stroke-width="5"/>`), storm: box(I, `<path d="M0 0h48L0 48z" fill="${S}"/><path d="M28 8L16 26h8l-6 16 16-20h-8l6-14z" fill="${B}" stroke="${I}" stroke-width="2"/>`),
  crown: box(B, `<path d="M8 36V15l9 8 7-13 7 13 9-8v21z" fill="${I}"/><path d="M8 40.500h32" stroke="${I}" stroke-width="4"/>`),
}
export const flag = id => `<svg class="flag" viewBox="0 0 48 48" aria-hidden="true">${FLAGS[id] || FLAGS.salt}</svg>`
export const TONE = { brass: '#e8bd55', tide: '#6fcac3', ember: '#ff7350', moss: '#a5cf7a' }
export const swatch = id => `<i class="swatch" style="background:${TONE[id]}"></i>`
const P = { lines: 'M24 6v11M24 31v11M6 24h11M31 24h11', dot: '', open: 'M24 31v11M6 24h11M31 24h11', ring: '' }
export const cross = id => `<svg class="cross flag" viewBox="0 0 48 48" aria-hidden="true"><path d="${P[id]}" stroke="currentColor" stroke-width="3" fill="none"/>${id === 'dot' || id === 'ring' || id === 'open' ? '<circle cx="24" cy="24" r="2.500" fill="currentColor"/>' : ''}${id === 'ring' ? '<circle cx="24" cy="24" r="15" fill="none" stroke="currentColor" stroke-width="3"/>' : ''}</svg>`
const NAME = { Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'Shift', ControlLeft: 'Ctrl', ControlRight: 'Ctrl', AltLeft: 'Alt', AltRight: 'Alt', Escape: 'Esc', Enter: 'Enter', Tab: 'Tab', CapsLock: 'Caps', Backspace: 'Back', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Minus: '-', Equal: '=', Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: '\'', BracketLeft: '[', BracketRight: ']', Backquote: '`', Backslash: '\\' }
export const keyPic = c => c === 'Mouse0' ? MOUSE.l : c === 'Mouse2' ? MOUSE.r : c === 'Mouse1' ? MOUSE.w : cap(NAME[c] || (c || '').replace(/^(Key|Digit)/, '').replace('Numpad', 'Num '))
export const btn = a => live.device === 'pad' ? glyph(padOf(a)) : keyPic(keyOf(a))
// "Hold {use}" becomes a drawn button; {name} and the like come from more.
export const say = (t, more = {}) => t.replace(/\{(\w+)\}/g, (_, k) => k in more ? more[k] : btn(k))
