import tailwindcss from '@tailwindcss/vite'
import preact from '@preact/preset-vite'
import { execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createServer, defineConfig, type Plugin } from 'vite'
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

/**
 * Fills in %ACADIMIA_SYNC_URL% in index.html: the websocket address the Convex
 * client would open (same formula as convex/browser), so the page can open it
 * before the app's JavaScript arrives (see src/lib/convex.ts). Also preconnects
 * to the backend.
 */
function syncUrl(): Plugin {
  let address = ''
  let url = ''
  return {
    name: 'acadimia-sync-url',
    configResolved(config) {
      address = String(config.env.VITE_CONVEX_URL ?? '')
      const { version } = JSON.parse(readFileSync(new URL('./node_modules/convex/package.json', import.meta.url), 'utf8')) as { version: string }
      const match = /^(https?):\/\/(.+)$/.exec(address)
      if (match) url = `${match[1] === 'https' ? 'wss' : 'ws'}://${match[2]}/api/${version}/sync`
    },
    transformIndexHtml(html) {
      // The session refresh goes to the backend over HTTP: connect while the JavaScript downloads.
      const preconnect = address === '' ? [] : [{ tag: 'link', attrs: { rel: 'preconnect', href: address, crossorigin: true }, injectTo: 'head' as const }]
      return { html: html.replace('%ACADIMIA_SYNC_URL%', url), tags: preconnect }
    },
  }
}

/**
 * For a slow connection, index.html paints the app on its own, before any
 * other file arrives:
 * - the stylesheet goes inline (one request fewer before the first paint);
 * - #root gets the "Hoje" skeleton as plain HTML (src/shell.tsx), which the
 *   app replaces on its first render.
 * The landing page gets its stylesheet inline too.
 */
function paintFromHtml(): Plugin {
  let shell: string | undefined
  return {
    name: 'acadimia-paint-from-html',
    apply: 'build',
    async buildStart() {
      const server = await createServer({
        configFile: false,
        root: fileURLToPath(new URL('.', import.meta.url)),
        logLevel: 'silent',
        appType: 'custom',
        server: { middlewareMode: true, hmr: false, ws: false },
        plugins: [preact()],
      })
      try {
        const module = (await server.ssrLoadModule('/src/shell.tsx')) as { renderShell: () => string }
        shell = module.renderShell()
      } finally {
        await server.close()
      }
    },
    transformIndexHtml: {
      order: 'post',
      handler(html, { bundle, path }) {
        if (bundle === undefined) return html
        html = html.replace(/<link rel="stylesheet"(?: crossorigin)? href="\/(assets\/[^"]+\.css)">/g, (tag, fileName: string) => {
          const asset = bundle[fileName]
          if (asset?.type !== 'asset') return tag
          // No page loads it as a file any more.
          delete bundle[fileName]
          return `<style>${String(asset.source)}</style>`
        })
        if (path === '/index.html' && shell !== undefined) html = html.replace('<div id="root" data-shell></div>', `<div id="root" data-shell>${shell}</div>`)
        return html
      },
    },
  }
}

export default defineConfig({
  build: {
    rolldownOptions: {
      // The app at /, and the public landing page at /sobre/.
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        sobre: fileURLToPath(new URL('./sobre/index.html', import.meta.url)),
      },
      output: {
        // Libraries in their own file: it changes only when they are updated, so
        // after a deploy the phone downloads the app's code again but not them.
        codeSplitting: {
          groups: [{ name: 'vendor', test: /node_modules[\\/](preact[\\/]|convex[\\/]|@convex-dev[\\/]auth[\\/]dist[\\/](react|browser)[\\/])/ }],
        },
      },
    },
  },
  define: {
    __BUILD_ID__: JSON.stringify(BUILD_ID),
  },
  plugins: [
    versionFile(),
    paintFromHtml(),
    syncUrl(),
    // Preact runs the app's React code (react and react-dom point to preact/compat):
    // the same components, at a fraction of react-dom's size.
    preact(),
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
