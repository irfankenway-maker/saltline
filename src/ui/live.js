// What the screen, the input and the sound share: the running match, whether a page has the controls, and what you hold in your hands.
export const live = { match: null, me: null, menu: true, device: globalThis.window?.deck ? 'pad' : 'keys', look: null, zoom: 1 }
