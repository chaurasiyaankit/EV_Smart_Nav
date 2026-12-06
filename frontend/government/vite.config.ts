import fs from 'node:fs'
import path from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const localEnvExists = fs.existsSync(path.resolve(__dirname, '.env'))
const envDir = localEnvExists ? __dirname : path.resolve(__dirname, '../..')

// https://vite.dev/config/
export default defineConfig({
  base: '/admin/',
  envDir,
  plugins: [react()],
  server: {
    port: 5174,
    host: true,
    proxy: {
      '/api': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
      '/auth/me': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
      '/auth/gov-registration': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
      '/health': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
      '/stations': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
      '/ai': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
      '/geocode': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
      '/reverse-geocode': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
      '/route': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
      '/bookings': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
      '/forecast': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
      '/overpass': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
      '/placement': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
    },
  }
})
