import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    cssTarget: ['chrome120', 'edge120', 'firefox120', 'safari16'],
  },
  server: {
    proxy: {
      '/api': 'http://localhost:3001',
      '/uploads': 'http://localhost:3001',
      '/socket.io': {
        target: 'http://localhost:3001',
        ws: true,
      },
      '/neko': {
        target: 'http://localhost:3001',
        ws: true,
      },
      '/whip': {
        target: 'http://localhost:3001',
      }
    }
  }
})
