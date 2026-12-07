import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { execSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

/** Which build this is: the deployed commit on Vercel, else the local commit, else the build time. */
function buildId(): string {
  if (process.env.VERCEL_GIT_COMMIT_SHA) return process.env.VERCEL_GIT_COMMIT_SHA
  try {
    return execSync('git rev-parse HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()
  } catch {
    return String(Date.now())
  }
}

const BUILD_ID = buildId()

/** Writes /version.json next to the app so open tabs can tell a newer deploy is live. */
function versionFile(): Plugin {
  return {
    name: 'acadimia-version-file',
    apply: 'build',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version: BUILD_ID }) })
    },
  }
}

export default defineConfig({
  build: {
    rollupOptions: {
      // The app at /, and the public landing page at /sobre/.
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        sobre: fileURLToPath(new URL('./sobre/index.html', import.meta.url)),
      },
    },
  },
  define: {
    __BUILD_ID__: JSON.stringify(BUILD_ID),
  },
  plugins: [
    versionFile(),
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false,
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Acadimia',
        short_name: 'Acadimia',
        description: 'Disputa de treino entre amigos: quem move mais peso sobe no ranking.',
        lang: 'pt-BR',
        start_url: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#0F100D',
        theme_color: '#0F100D',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // injectRegister: false turns these off in vite-plugin-pwa, which left each new
        // deploy's service worker waiting forever behind the old one. Keep them on.
        skipWaiting: true,
        clientsClaim: true,
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // The landing page is for visitors, not part of the installed app.
        globIgnores: ['sobre/**', 'assets/sobre-*'],
        navigateFallback: '/index.html',
        // Never answer the version check from the service worker.
        navigateFallbackDenylist: [/^\/version\.json/, /^\/sobre/],
      },
    }),
  ],
})
