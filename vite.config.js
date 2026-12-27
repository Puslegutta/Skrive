import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// `npm run dev:api` runs the server functions
export default defineConfig({
  plugins: [vue()],
  server: { proxy: { '/api': 'http://localhost:8788' } },
})
