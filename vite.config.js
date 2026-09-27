import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { VitePWA } from 'vite-plugin-pwa'
import { fileURLToPath, URL } from 'node:url'

// VITE_BASE: caminho do site na hospedagem ("/" na raiz do domínio;
// ex.: "/mergulho/" se o sistema ficar numa subpasta do public_html)
const base = process.env.VITE_BASE || '/'

export default defineConfig({
  base,
  plugins: [
    vue(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.png', 'apple-touch-icon.png', 'logo.png'],
      manifest: {
        name: 'Curso de Mergulho Autônomo – 14º GB',
        short_name: 'Mergulho 14º GB',
        description: 'Gestão da evolução dos alunos do Curso de Mergulho Autônomo',
        lang: 'pt-BR',
        theme_color: '#0E2A38',
        background_color: '#EEF3F5',
        display: 'standalone',
        start_url: base,
        icons: [
          { src: 'icone-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icone-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icone-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      workbox: {
        navigateFallback: `${base}index.html`,
        // A API em PHP nunca passa pelo service worker
        navigateFallbackDenylist: [/\/api\//],
        globPatterns: ['**/*.{js,css,html,svg,png,woff,woff2}']
      }
    })
  ],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) }
  },
  // Desenvolvimento: a API roda no Apache do Docker (npm run ambiente)
  server: {
    proxy: { '/api': { target: 'http://127.0.0.1:8010', changeOrigin: true } }
  },
  build: {
    chunkSizeWarningLimit: 1200
  }
})
