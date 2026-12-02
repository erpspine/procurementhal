import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ command }) => ({
  plugins: [react()],
  // relative asset paths so the build works from /procurement/dist/ (or any folder)
  base: command === 'build' ? './' : '/',
  server: {
    proxy: {
      // forward API calls to Apache (XAMPP). Override with API_TARGET=http://host:port
      '/procurement/api': {
        target: process.env.API_TARGET || 'http://localhost',
        changeOrigin: true,
      },
    },
  },
}))
