import { defineConfig } from 'vite'
export default defineConfig({ build: { target: 'esnext', cssMinify: false, chunkSizeWarningLimit: 2000 }, worker: { format: 'es' }, server: { hmr: false } })
