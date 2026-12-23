// Builds what the server sends to browsers into `dist/`: the app as WebAssembly, the script that drives it, the styles,
// the fonts, and the page they go in. Run it from `blood/` with `node page/build.mjs`.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { brotliCompressSync, constants, gzipSync } from 'node:zlib'
import { compile } from '@tailwindcss/node'
import { Scanner } from '@tailwindcss/oxide'
import { transform } from 'lightningcss'
import { minifySync } from 'rolldown/experimental'

const here = (path) => fileURLToPath(new URL(path, import.meta.url))
const DIST = here('../dist/')
const files = []

/** Writes a file and, when it is worth it, its compressed copies. */
function write(name, data) {
  const bytes = Buffer.from(data)
  writeFileSync(DIST + name, bytes)
  if (!/\.(woff2|png)$/.test(name)) {
    writeFileSync(`${DIST}${name}.br`, brotliCompressSync(bytes, { params: { [constants.BROTLI_PARAM_SIZE_HINT]: bytes.length } }))
    writeFileSync(`${DIST}${name}.gz`, gzipSync(bytes, { level: 9 }))
  }
  files.push(`/${name}`)
  return `/${name}`
}

/** A name that changes with the content, so browsers can keep the file forever. */
function hashed(name, data) {
  const dot = name.lastIndexOf('.')
  return write(`a/${name.slice(0, dot)}-${createHash('sha256').update(data).digest('hex').slice(0, 10)}${name.slice(dot)}`, data)
}

rmSync(DIST, { recursive: true, force: true })
mkdirSync(`${DIST}a`, { recursive: true })

const wasmPath = `${DIST}app.wasm`
execFileSync('blood', ['build', 'web', '--target', 'wasm32-unknown-unknown', '--emit', 'cdylib', '--opt', 'z', '-o', wasmPath], {
  cwd: here('..'),
  stdio: 'inherit',
  env: { BLOOD_CC: 'clang-20', BLOOD_WASM_LD: 'wasm-ld-20', ...process.env },
})
const wasm = hashed('app.wasm', readFileSync(wasmPath))
rmSync(wasmPath)

const styles = await compile(readFileSync(here('app.css'), 'utf8'), { base: here('.'), onDependency() {} })
const css = transform({ filename: 'app.css', code: Buffer.from(styles.build(new Scanner({ sources: styles.sources }).scan())), minify: true, targets: { safari: 16 << 16 | 4 << 8 } }).code.toString()
const fonts = {}
const page_css = css.replace(/url\(["']?[^"')]*?([\w-]+\.woff2)["']?\)/g, (_, name) => {
  fonts[name] ??= hashed(name, readFileSync(here(`../../src/fonts/${name}`)))
  return `url(${fonts[name]})`
})

// Both sides read bytes that say nothing about their types, so they check that they were built from the same ones.
const format = createHash('sha256')
for (const name of ['core/errors', 'core/kg', 'core/model', 'core/protocol', 'app/msg', 'app/state']) format.update(readFileSync(here(`../${name}.blood`)))
const FORMAT = format.digest('hex').slice(0, 10)
writeFileSync(`${DIST}formato`, FORMAT)

const script = minifySync('app.js', `const WASM = ${JSON.stringify(wasm)}\nconst FORMAT = ${JSON.stringify(FORMAT)}\n${readFileSync(here('app.js'), 'utf8')}`, { module: true }).code

for (const entry of readdirSync(here('../../public'), { withFileTypes: true })) {
  if (entry.isFile()) write(entry.name, readFileSync(here(`../../public/${entry.name}`)))
}
write('manifest.webmanifest', JSON.stringify({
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
}))

const FIRST_FONTS = ['inter-latin-400-core.woff2', 'inter-latin-600-core.woff2', 'barlow-condensed-latin-700-core.woff2']
const preload = [
  ...FIRST_FONTS.map((name) => `<link rel="preload" as="font" type="font/woff2" crossorigin href="${fonts[name]}">`),
  `<link rel="preload" as="fetch" crossorigin href="${wasm}">`,
].join('\n')
const page = readFileSync(here('index.html'), 'utf8')
  .replace('<!--preload-->', () => preload)
  .replace('<!--css-->', () => page_css)
  .replace('<!--script-->', () => `<script type="module">${script}</script>`)
// The server fills this one in. The phone keeps the other, empty.
writeFileSync(`${DIST}pagina.html`, page)
write('casca.html', page.replace('<!--view-->', '').replace('<!--boot-->', ''))

const version = createHash('sha256').update(files.join()).update(page).digest('hex').slice(0, 10)
const sw = readFileSync(here('sw.js'), 'utf8').replace('[] /*files*/', JSON.stringify(files)).replace("'' /*version*/", JSON.stringify(version))
write('sw.js', sw)
