import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  base: '/games-collection/',
  server: {
    proxy: {
      '/github-auth': {
        target: 'https://github.com',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/github-auth/, ''),
      },
    },
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Retro Warsztat',
        short_name: 'Retro Warsztat',
        description: 'Kolekcja gier i serwis konsol w jednym miejscu',
        theme_color: '#f4efe6',
        background_color: '#f4efe6',
        display: 'standalone',
        lang: 'pl',
        scope: '/games-collection/',
        start_url: '/games-collection/',
        icons: [
          { src: '/games-collection/favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
          { src: '/games-collection/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/games-collection/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/games-collection/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
})
