import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import demo from './demo/plugin.js'
import claude from './local/claude.js'
import { live } from './local/live.js'

const MODES = {
  // A copy of the rounds in memory
  demo: { plugins: [vue(), claude(), demo()], server: { port: 5300, strictPort: true }, cacheDir: 'node_modules/.vite-demo' },
  // The real rounds, through the deployed site
  lokal: { plugins: [vue(), claude()], server: { port: 5400, strictPort: true, proxy: live }, cacheDir: 'node_modules/.vite-lokal' },
}

// Otherwise the server functions run on this machine with `npm run dev:api`
export default defineConfig(({ mode }) => MODES[mode] || { plugins: [vue()], server: { proxy: { '/api': 'http://localhost:8788' } } })
