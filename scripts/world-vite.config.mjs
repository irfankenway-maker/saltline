// The world's own server settings for its pictures: an own cache folder, so that several agents can run servers at once.
import { defineConfig } from 'vite'
export default defineConfig({ cacheDir: 'node_modules/.vite-world', build: { target: 'esnext' }, worker: { format: 'es' }, server: { hmr: false, watch: null }, optimizeDeps: { entries: ['world.html'] } })
