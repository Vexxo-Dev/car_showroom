import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// In development the Vite dev server proxies API and media requests to Django,
// so the browser sees a single origin (session cookie + CSRF work without CORS).
const backend = process.env.VITE_BACKEND_URL || 'http://127.0.0.1:8000'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': backend,
      '/media': backend,
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.js',
    include: ['src/**/*.test.{js,jsx}'],
    // Run unit tests in a fixed zone that differs from the showroom's, so
    // time-zone handling is actually exercised.
    env: { TZ: 'America/New_York' },
  },
})
