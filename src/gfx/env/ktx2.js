// One reader of KTX2 pictures for the whole game. Every reader starts its own workers with their own copy of the transcoder, so all share this one:
//   const L = ktx2(renderer), t = await L.loadAsync(url) ... ktx2Done() when your pictures are in. The last one out closes it.
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js'
let one = null, users = 0
export function ktx2(renderer) { users++; return one ??= new KTX2Loader().setTranscoderPath(new URL('basis/', document.baseURI).href).setWorkerLimit(Math.max(2, Math.min(6, (navigator.hardwareConcurrency || 4) - 2))).detectSupport(renderer) }
export function ktx2Done() { if (users && --users === 0) { one.dispose(); one = null } }
