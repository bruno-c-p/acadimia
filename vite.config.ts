import tailwindcss from '@tailwindcss/vite'
import preact from '@preact/preset-vite'
import { execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createServer, defineConfig, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

function buildId(): string {
  if (process.env.VERCEL_GIT_COMMIT_SHA) return process.env.VERCEL_GIT_COMMIT_SHA
  try {
    return execSync('git rev-parse HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()
  } catch {
    return String(Date.now())
  }
}

const BUILD_ID = buildId()

function versionFile(): Plugin {
  return {
    name: 'acadimia-version-file',
    apply: 'build',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version: BUILD_ID }) })
    },
  }
}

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
      const preconnect = address === '' ? [] : [{ tag: 'link', attrs: { rel: 'preconnect', href: address, crossorigin: true }, injectTo: 'head' as const }]
      return { html: html.replace('%ACADIMIA_SYNC_URL%', url), tags: preconnect }
    },
  }
}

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
          delete bundle[fileName]
          return `<style>${String(asset.source)}</style>`
        })
        if (path === '/index.html' && shell !== undefined) html = html.replace('<div id="root" data-shell></div>', `<div id="root" data-shell>${shell}</div>`)
        return html
      },
    },
  }
}

function preloadFirstScreen(): Plugin {
  const placeholders = { '%ACADIMIA_SIGNIN_CHUNK%': '/src/screens/SignIn.tsx', '%ACADIMIA_SKELETONS_CHUNK%': '/src/screens/Skeletons.tsx' }
  return {
    name: 'acadimia-preload-first-screen',
    transformIndexHtml: {
      order: 'post',
      handler(html, { bundle }) {
        for (const [placeholder, source] of Object.entries(placeholders)) {
          const chunk = bundle && Object.values(bundle).find((item) => item.type === 'chunk' && item.moduleIds.some((id) => id.endsWith(source)))
          html = html.replace(placeholder, chunk ? `/${chunk.fileName}` : '')
        }
        return html
      },
    },
  }
}

export default defineConfig({
  build: {
    rolldownOptions: {
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        sobre: fileURLToPath(new URL('./sobre/index.html', import.meta.url)),
      },
      output: {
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
    preloadFirstScreen(),
    syncUrl(),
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
        skipWaiting: true,
        clientsClaim: true,
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        globIgnores: ['sobre/**', 'assets/sobre-*', 'assets/barlow-condensed-latin-800-*'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/version\.json/, /^\/sobre/],
      },
    }),
  ],
})
