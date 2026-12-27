// Same as the game's own settings, with a cache folder of its own, so this server and another agent's never write the same files.
import os from 'node:os'; import path from 'node:path'; import base from '../vite.config.js'
export default { ...base, root: new URL('../', import.meta.url).pathname, cacheDir: path.join(os.tmpdir(), 'saltline-combat-vite') }
