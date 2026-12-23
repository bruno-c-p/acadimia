// The browser's side of the app. Every decision is made in Blood (`app/`, compiled to WebAssembly): this file hands it
// what the person does, puts its HTML on the page and carries out its effects.

const root = document.getElementById('root')
const html = document.documentElement
const PREFIX = 'blood.'
const me = Math.random().toString(36).slice(2)

// ---------------------------------------------------------------- the app

let wasm = null
let app = 0n
const waiting = []

async function load() {
  const { instance } = await WebAssembly.instantiateStreaming(fetch(WASM), {})
  wasm = instance.exports
  wasm.__wasm_call_ctors()
  app = withBytes(utf8(JSON.stringify(startInfo())), (at, n) => wasm.ac_start(at, n))
  if (app === 0n) throw new Error('The app did not start')
  const typed = [...root.querySelectorAll('input[data-field]')].filter((input) => input.value !== (input.getAttribute('value') ?? '')).map((input) => ({ field: input.dataset.field, value: input.value }))
  receive(wasm.ac_size(app))
  for (const { field, value } of typed) send({ Typed: { field, value } })
  delete html.dataset.wait
  for (const go of waiting.splice(0)) go()
}

const utf8 = (text) => new TextEncoder().encode(text)

function withBytes(bytes, work) {
  const at = wasm.blood_alloc(bytes.length, 16) >>> 0
  new Uint8Array(wasm.memory.buffer, at, bytes.length).set(bytes)
  try {
    return work(at, bytes.length)
  } finally {
    wasm.blood_free(at, bytes.length)
  }
}

/** Tells the app that something happened: an `app.Event`. */
function send(event) {
  if (wasm === null) return void waiting.push(() => send(event))
  receive(withBytes(utf8(JSON.stringify(event)), (at, n) => wasm.ac_event(app, at, n)))
}

/** Sends what a button holds. Taps made while the app still loads are kept for when it is ready. */
function tap(msg) {
  if (wasm === null) return void waiting.push(() => tap(msg))
  receive(withBytes(utf8(msg), (at, n) => wasm.ac_tap(app, at, n)))
}

function receive(size) {
  const at = wasm.blood_alloc(size, 16) >>> 0
  wasm.ac_read(app, at, size)
  const effects = wasm.ac_effects(app)
  const read = (from, to) => new TextDecoder().decode(new Uint8Array(wasm.memory.buffer, at + from, to - from))
  const todo = JSON.parse(read(0, effects))
  const markup = size > effects ? read(effects, size) : null
  wasm.blood_free(at, size)
  if (markup !== null) show(markup)
  for (const effect of todo) run(effect)
}

function startInfo() {
  const kept = []
  // Screens kept by another version of the app cannot be read. What was typed can.
  const same = read(PREFIX + 'formato') === FORMAT
  store(PREFIX + 'formato', FORMAT)
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (key.startsWith(PREFIX) && key !== PAGE) kept.push({ key, value: same || !key.startsWith(PREFIX + 'tela') ? localStorage.getItem(key) : '' })
    }
  } catch {}
  const url = new URL(location.href)
  const boot = document.getElementById('boot').textContent
  return {
    today,
    hash: location.hash,
    code: url.searchParams.get('codigo') ?? '',
    online: navigator.onLine,
    installed: matchMedia('(display-mode: standalone)').matches,
    can_share: typeof navigator.share === 'function',
    can_share_files: canShareFiles(),
    group,
    nickname: read(PREFIX + 'apelido') ?? '',
    kept,
    boot: boot === '' ? null : boot,
  }
}

// ---------------------------------------------------------------- storage and dates

function read(key) {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function store(key, value) {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  } catch {}
}

function cookie(name, value) {
  document.cookie = `${name}=${value}; path=/; max-age=31536000; samesite=lax${location.protocol === 'https:' ? '; secure' : ''}`
}

function dayKey() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

const PAGE = PREFIX + 'pagina'
let today = dayKey()
let group = Number(read(PREFIX + 'grupo') ?? 0)
// So the server knows which day it is here.
cookie('fuso', new Date().getTimezoneOffset())

function checkDay() {
  if (dayKey() === today) return
  today = dayKey()
  send({ NewDay: { today } })
}
setInterval(checkDay, 30_000)

/** Keeps today's screen, to show it before anything loads the next time. */
function keepPage() {
  if (location.hash.length > 2 || wasm === null || document.querySelector('dialog[open]')) return
  const now = new Date()
  store(PAGE, JSON.stringify({ on: now.getFullYear() * 10000 + now.getMonth() * 100 + now.getDate(), html: root.innerHTML }))
}

// ---------------------------------------------------------------- drawing

function show(markup) {
  const next = document.createElement('template')
  next.innerHTML = markup
  morph(root, next.content)
  for (const dialog of root.querySelectorAll('dialog[data-sheet]:not([open])')) openSheet(dialog)
}

/** Makes `now` look like `next`, keeping the elements that stay so focus, scroll and transitions survive. */
function morph(now, next) {
  let old = now.firstChild
  let fresh = next.firstChild
  while (fresh !== null) {
    const after = fresh.nextSibling
    if (old === null) {
      now.append(fresh)
      arrived(fresh)
    } else {
      const oldAfter = old.nextSibling
      if (old.nodeType !== fresh.nodeType || old.nodeName !== fresh.nodeName || old.id !== fresh.id) {
        old.replaceWith(fresh)
        arrived(fresh)
      } else if (fresh.nodeType !== 1) {
        if (old.data !== fresh.data) old.data = fresh.data
      } else if (!old.isEqualNode(fresh) || old.nodeName === 'INPUT') {
        attributes(old, fresh)
        morph(old, fresh)
      }
      old = oldAfter
    }
    fresh = after
  }
  while (old !== null) {
    const after = old.nextSibling
    old.remove()
    old = after
  }
}

function attributes(old, fresh) {
  const sheet = old.nodeName === 'DIALOG'
  for (const { name, value } of fresh.attributes) if (old.getAttribute(name) !== value) old.setAttribute(name, value)
  for (const { name } of [...old.attributes]) if (!fresh.hasAttribute(name) && !(sheet && (name === 'open' || name === 'style'))) old.removeAttribute(name)
  if (old.nodeName === 'INPUT' && old.type !== 'file') matchValue(old)
}

function matchValue(input) {
  const value = input.getAttribute('value') ?? ''
  if (input.value !== value) input.value = value
}

function arrived(node) {
  if (node.nodeType !== 1) return
  const field = node.matches('[autofocus]') ? node : node.querySelector('[autofocus]')
  field?.focus()
}

// ---------------------------------------------------------------- taps and typing

document.addEventListener('click', (event) => {
  const target = event.target.closest('[data-do], [data-close]')
  if (target === null || target.nodeName === 'FORM' || event.metaKey || event.ctrlKey || event.shiftKey) return
  if (target.dataset.close !== undefined) return target.closest('dialog').close()
  if (target.nodeName === 'A') event.preventDefault()
  tap(target.dataset.do)
})

document.addEventListener('submit', (event) => {
  event.preventDefault()
  // iOS keeps the keyboard's composition open until the field loses focus.
  if (event.target.dataset.do) tap(event.target.dataset.do)
})

document.addEventListener('input', (event) => {
  const input = event.target
  if (input.dataset.field === undefined || event.isComposing) return
  type(input)
})
document.addEventListener('compositionend', (event) => event.target.dataset?.field !== undefined && type(event.target))

function type(input) {
  // Read when the app is ready.
  if (wasm === null) return
  send({ Typed: { field: input.dataset.field, value: input.value.normalize('NFC') } })
  // What was typed may have been cleaned into what was already there, which draws nothing.
  matchValue(input)
}

document.addEventListener('change', async (event) => {
  const input = event.target
  if (input.dataset.csv === undefined || input.files.length === 0) return
  const text = await input.files[0].text()
  input.value = ''
  send({ CsvPicked: { text } })
})

// Tapping a number selects it, so typing replaces it. iOS moves the caret a while after the tap, so it is redone.
const SETTLE_MS = 1000
let focused = { input: null, at: 0, value: '' }

function settling(input) {
  return focused.input === input && performance.now() - focused.at <= SETTLE_MS && input.value === focused.value
}

function selectAll(input) {
  if (document.activeElement === input) input.setSelectionRange(0, input.value.length)
}

document.addEventListener('focusin', (event) => {
  const input = event.target
  if (input.dataset?.select === undefined) return
  focused = { input, at: performance.now(), value: input.value }
  selectAll(input)
  requestAnimationFrame(() => selectAll(input))
  setTimeout(() => selectAll(input), 50)
})
for (const name of ['pointerup', 'mouseup', 'click', 'touchend']) {
  document.addEventListener(name, (event) => {
    if (event.target.dataset?.select === undefined || !settling(event.target)) return
    event.preventDefault()
    selectAll(event.target)
  }, { passive: false })
}
document.addEventListener('keydown', () => (focused.input = null))
document.addEventListener('selectionchange', () => {
  const input = document.activeElement
  if (settling(input) && input.value !== '' && input.selectionStart === input.selectionEnd) selectAll(input)
})

// The app scrolls inside #root. The keyboard can push the document itself, so it is put back.
function unscroll() {
  if (document.activeElement?.matches('input, textarea')) return
  if (scrollX !== 0 || scrollY !== 0) scrollTo(0, 0)
}
document.addEventListener('focusout', () => setTimeout(unscroll, 50))
visualViewport?.addEventListener('resize', unscroll)
addEventListener('scroll', unscroll, { passive: true })

// ---------------------------------------------------------------- moving between screens

const NAV = 'acadimia.nav'
const scrolls = new Map()
let current = location.hash
let stack = restoreStack()
let moving = null

function restoreStack() {
  const at = history.state?.nav
  if (!Number.isInteger(at) || at < 0) {
    history.replaceState({ nav: 0 }, '')
    return { at: 0, hashes: [current] }
  }
  let saved = []
  try {
    saved = JSON.parse(sessionStorage.getItem(NAV)) ?? []
  } catch {}
  const hashes = Array.from({ length: at + 1 }, (_, i) => saved[i] ?? null)
  hashes[at] = current
  return { at, hashes }
}

const same = (a, b) => (a ?? '').replace(/^#\/?/, '') === (b ?? '').replace(/^#\/?/, '')

function depth(hash) {
  const name = hash.split('/')[1] ?? ''
  if (['', 'ranking', 'montar', 'perfil'].includes(name)) return 0
  return hash.includes('/registrar/') && name === 'dia' ? 2 : 1
}

/** Which way the screens slide: deeper goes in, shallower comes out, and tabs just swap. */
function slide(from, to, back) {
  const [a, b] = back ? [depth(to), depth(from)] : [depth(from), depth(to)]
  if (a === 0 && b === 0) return null
  const way = b < a ? 'pop' : 'push'
  return back ? (way === 'push' ? 'pop' : 'push') : way
}

addEventListener('hashchange', () => {
  const next = location.hash
  const stamped = history.state?.nav
  let back = false
  if (Number.isInteger(stamped)) {
    back = stamped < stack.at
    stack.at = stamped
    stack.hashes[stamped] = next
  } else {
    stack.at++
    stack.hashes = [...stack.hashes.slice(0, stack.at), next]
    history.replaceState({ nav: stack.at }, '')
  }
  open(next, back)
})

function goBack(hash, anywhere) {
  const before = stack.at > 0 ? stack.hashes[stack.at - 1] : null
  if (before !== null && (anywhere || same(before, hash))) return history.back()
  history.replaceState(history.state, '', hash)
  stack.hashes[stack.at] = hash
  open(hash, false)
}

function open(next, back) {
  try {
    sessionStorage.setItem(NAV, JSON.stringify(stack.hashes))
  } catch {}
  if (next === current) return
  const way = slide(current, next, back)
  scrolls.set(current, root.scrollTop)
  current = next
  if (wasm === null) return void borrow(next)
  const draw = () => {
    send({ Opened: { hash: next } })
    root.scrollTo(0, way === 'push' ? 0 : (scrolls.get(next) ?? 0))
  }
  moving?.skipTransition()
  if (way === null || !document.startViewTransition || document.visibilityState !== 'visible') return draw()
  html.dataset.nav = way
  const transition = document.startViewTransition(draw)
  moving = transition
  transition.ready.catch(() => {})
  transition.finished.catch(() => {}).finally(() => {
    if (moving !== transition) return
    moving = null
    delete html.dataset.nav
  })
}

/** While the app still loads, the server draws the screens. Opened from the phone's own copy, the app is ready sooner. */
async function borrow(hash) {
  if (document.getElementById('boot').textContent === '') return
  try {
    const answer = await fetch(`/api/tela?hash=${encodeURIComponent(hash)}`)
    const markup = await answer.text()
    if (!answer.ok || wasm !== null || current !== hash) return
    show(markup)
    root.scrollTo(0, scrolls.get(hash) ?? 0)
    delete html.dataset.wait
  } catch {}
}

// ---------------------------------------------------------------- effects

function run(effect) {
  if (typeof effect === 'string') return effects[effect]()
  const [name] = Object.keys(effect)
  effects[name](effect[name])
}

const effects = {
  Call: ({ id, body }) => call(id, body),
  Store: ({ key, value }) => store(key, value),
  Forget: ({ key }) => store(key, null),
  Group({ id }) {
    group = id
    store(PREFIX + 'grupo', String(id))
    cookie('grupo', id)
    listen()
  },
  Go: ({ hash }) => (location.hash = hash),
  Back: ({ hash, anywhere }) => goBack(hash, anywhere),
  Later: ({ ms, then }) => setTimeout(() => tap(then), ms),
  Confirm: ({ text, then }) => confirm(text) && tap(then),
  SignIn: ({ username }) => signIn(username),
  SignOut() {
    store(PAGE, null)
    fetch('/api/sair', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}', keepalive: true }).catch(() => {})
    source?.close()
    source = null
  },
  Copy: ({ text }) => navigator.clipboard.writeText(text).then(() => send('Copied'), () => {}),
  Share: ({ title, text, path }) => navigator.share({ title, text, url: location.origin + path }).catch(() => {}),
  Draw: ({ key, card }) => draw(key, card),
  ShareCard: ({ key, name }) => shareCard(key, name),
  DropCards() {
    for (const { url } of cards.values()) URL.revokeObjectURL(url)
    cards.clear()
  },
  Reload: update,
}

const post = (path, body) =>
  fetch(path, { method: 'POST', headers: { 'content-type': 'application/json', 'x-eu': me, 'x-formato': FORMAT }, body, signal: AbortSignal.timeout(20_000) })

async function call(id, body) {
  let reply
  try {
    const answer = await post('/api/chamar', body)
    if (answer.status === 401) return send('SignedOut')
    if (answer.status === 426) renew()
    if (!answer.ok) throw new Error(String(answer.status))
    reply = new Uint8Array(await answer.arrayBuffer())
  } catch {
    return send({ Failed: { call: id } })
  }
  receive(withBytes(reply, (at, n) => wasm.ac_answer(app, BigInt(id), at, n)))
  clearTimeout(keeping)
  keeping = setTimeout(keepPage, 500)
}
let keeping

// ---------------------------------------------------------------- live updates

let source = null

function listen() {
  source?.close()
  source = new EventSource(`/api/aovivo?grupo=${group}&eu=${me}`)
  source.onopen = () => send({ Live: { yes: true } })
  source.onmessage = ({ data }) => data !== me && send('Changed')
}

addEventListener('online', () => {
  send({ Online: { yes: true } })
  if (source?.readyState === 2) listen()
})
addEventListener('offline', () => send({ Online: { yes: false } }))
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return keepPage()
  checkDay()
  // Phones drop the connection of a page in the background without saying so.
  if (source !== null) listen()
})

// ---------------------------------------------------------------- passkeys

const bytes = (text) => Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0))
const text = (buffer) => btoa(String.fromCharCode(...new Uint8Array(buffer))).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
const refused = (why) => send({ SignInFailed: { why } })

async function signIn(username) {
  if (!window.PublicKeyCredential) return refused('WebauthnUnsupported')
  try {
    const first = await post('/api/entrar', JSON.stringify({ username }))
    const ask = await first.json()
    if (!first.ok) return refused(ask.why)
    const credential = ask.create ? await newPasskey(ask) : await knownPasskey(ask)
    const last = await post('/api/entrar/fim', JSON.stringify({ client_data: text(credential.response.clientDataJSON), proof: proof(ask, credential) }))
    const answer = await last.json()
    if (!last.ok) return refused(answer.why)
    send({ SignedIn: { username, user: answer.user } })
  } catch (error) {
    refused(error instanceof DOMException && error.name !== 'TimeoutError' ? 'CeremonyAborted' : navigator.onLine ? 'Unexpected' : 'Offline')
  }
}

const newPasskey = (ask) =>
  navigator.credentials.create({
    publicKey: {
      rp: { id: ask.rp_id, name: 'Acadimia' },
      user: { id: bytes(ask.handle), name: ask.username, displayName: ask.username },
      challenge: bytes(ask.challenge),
      pubKeyCredParams: [-7, -257, -8].map((alg) => ({ type: 'public-key', alg })),
      authenticatorSelection: { residentKey: 'preferred', userVerification: 'required' },
      timeout: ask.timeout_ms,
    },
  })

const knownPasskey = (ask) =>
  navigator.credentials.get({
    publicKey: {
      rpId: ask.rp_id,
      challenge: bytes(ask.challenge),
      allowCredentials: ask.known.map(({ id, transports }) => ({ type: 'public-key', id: bytes(id), transports: transports ? transports.split(',') : undefined })),
      userVerification: 'required',
      timeout: ask.timeout_ms,
    },
  })

function proof(ask, { rawId, response }) {
  if (ask.create) return { Created: { attestation: text(response.attestationObject), transports: response.getTransports?.().join(',') ?? '' } }
  return { Signed: { credential_id: text(rawId), authenticator: text(response.authenticatorData), signature: text(response.signature) } }
}

// ---------------------------------------------------------------- pictures

const cards = new Map()
let drawing = Promise.resolve()

/** Paints one card after the other, so the one on show comes first. */
function draw(key, card) {
  drawing = drawing.then(async () => {
    try {
      const scratch = new OffscreenCanvasOr(1, 1)
      const used = new Map()
      paint(scratch.getContext('2d'), card, used)
      await Promise.all([...used].map(([font, all]) => document.fonts.load(font, all)))
      const canvas = new OffscreenCanvasOr(card.width, card.height)
      paint(canvas.getContext('2d'), card)
      const blob = await new Promise((done, fail) => canvas.toBlob((made) => (made ? done(made) : fail(new Error('Empty picture'))), 'image/png'))
      const url = URL.createObjectURL(blob)
      cards.set(key, { blob, url })
      send({ CardReady: { key, url } })
    } catch {
      send({ CardFailed: { key } })
    }
  })
}

function OffscreenCanvasOr(width, height) {
  return Object.assign(document.createElement('canvas'), { width, height })
}

const variant = (value) => (typeof value === 'string' ? [value, {}] : Object.entries(value)[0])

/** `used` collects the letters of each font: a canvas only draws with font files that are already loaded. */
function paint(ctx, card, used) {
  let marked = 0
  const box = ({ x, y, w, h, r }) => {
    ctx.beginPath()
    ctx.roundRect(x, y, w, h, r)
  }
  const width = (what) => ctx.measureText(what).width
  for (const step of card.steps) {
    const [kind, it] = variant(step)
    if (kind === 'Fill') {
      box(it.at)
      ctx.fillStyle = it.color
      ctx.fill()
    } else if (kind === 'Outline') {
      box(it.at)
      ctx.setLineDash(it.dashed ? [10, 8] : [])
      ctx.lineWidth = 2
      ctx.strokeStyle = it.color
      ctx.stroke()
    } else if (kind === 'Underline') {
      ctx.save()
      box(it.at)
      ctx.clip()
      ctx.fillStyle = it.color
      ctx.fillRect(it.at.x, it.at.y + it.at.h - it.height, it.width, it.height)
      ctx.restore()
    } else {
      const t = it.text
      const font = (size) => (ctx.font = `${t.weight} ${size}px ${t.display ? "'Barlow Condensed', 'Inter', sans-serif" : "'Inter', system-ui, sans-serif"}`)
      font(t.size)
      used?.set(ctx.font, `${used.get(ctx.font) ?? ''}${t.text}…`)
      ctx.letterSpacing = `${t.spacing}px`
      const [room, given] = variant(t.room)
      const taken = room === 'Free' ? 0 : room === 'After' ? Math.max(marked, given.least) : marked
      const max = t.max === 0 ? Infinity : t.max - taken
      if (t.least > 0 && width(t.text) > max) font(Math.max(t.least, Math.floor((t.size * max) / width(t.text))))
      let shown = t.text
      if (width(shown) > max) {
        while (shown.length > 1 && width(`${shown}…`) > max) shown = shown.slice(0, -1)
        shown = `${shown.trimEnd()}…`
      }
      ctx.fillStyle = t.color
      ctx.textAlign = t.align.toLowerCase()
      ctx.fillText(shown, t.x + (room === 'After' ? taken : 0), t.y)
      if (t.mark) marked = width(shown)
    }
  }
}

function canShareFiles() {
  try {
    return navigator.canShare({ files: [new File([''], 'treino.png', { type: 'image/png' })] })
  } catch {
    return false
  }
}

async function shareCard(key, name) {
  const { blob, url } = cards.get(key)
  if (canShareFiles()) {
    try {
      return await navigator.share({ files: [new File([blob], name, { type: 'image/png' })], title: 'Meu treino no Acadimia' })
    } catch (error) {
      if (error.name === 'AbortError') return
    }
  }
  Object.assign(document.createElement('a'), { href: url, download: name }).click()
  send('CardSaved')
}

// ---------------------------------------------------------------- the sheet

const calm = matchMedia('(prefers-reduced-motion: reduce)')

/** Opens the sheet, which closes with a tap outside or a drag down. */
function openSheet(dialog) {
  let drag = null
  dialog.showModal()
  dialog.addEventListener('close', () => send('CloseSheet'))
  dialog.addEventListener('click', (event) => event.target === dialog && dialog.close())
  dialog.addEventListener('pointerdown', (event) => {
    if (event.target === dialog || (event.pointerType === 'mouse' && event.button !== 0)) return
    drag = { id: event.pointerId, from: event.clientY, at: event.timeStamp, by: 0, on: false }
  })
  dialog.addEventListener('pointermove', (event) => {
    if (drag === null || drag.id !== event.pointerId) return
    drag.by = Math.max(0, event.clientY - drag.from)
    if (!drag.on) {
      if (event.clientY - drag.from < -8) drag = null
      if (drag === null || drag.by <= 8) return
      drag.on = true
      dialog.firstElementChild.setPointerCapture(event.pointerId)
      dialog.style.transition = 'none'
    }
    dialog.style.transform = `translateY(${drag.by}px)`
  })
  const drop = (event) => {
    if (drag === null || drag.id !== event.pointerId) return
    const { by, at, on } = drag
    drag = null
    if (!on) return
    dialog.style.transition = ''
    const fast = by / Math.max(1, event.timeStamp - at) > 0.5 && by > 24
    if (event.type !== 'pointerup' || (by <= dialog.offsetHeight / 4 && !fast)) return void (dialog.style.transform = '')
    if (calm.matches) return dialog.close()
    dialog.style.transform = 'translateY(100%)'
    setTimeout(() => dialog.close(), 260)
  }
  dialog.addEventListener('pointerup', drop)
  dialog.addEventListener('pointercancel', drop)
}

// ---------------------------------------------------------------- pull to refresh and new versions

const PULL = 80
const pull = document.getElementById('pull')
let pulled = null

function drawPull(by, busy) {
  pull.hidden = by <= 0
  if (pull.hidden) return
  const ready = busy || by >= PULL
  const arrow = busy ? 'M21 12a9 9 0 1 1-3-6.7M21 4v5h-5' : 'M12 5v14M6 13l6 6 6-6'
  pull.innerHTML = `<div aria-live="polite" class="pointer-events-none fixed inset-x-0 top-0 z-50 flex justify-center pt-[env(safe-area-inset-top)]" style="transform:translateY(${Math.min(by, PULL * 1.4) - 48}px)"><div class="flex items-center gap-2 rounded-full border border-line-strong bg-surface-2 px-4 py-2 text-sm font-semibold text-chalk shadow-lg shadow-black/40"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" class="${busy ? 'animate-spin text-lime' : ready ? 'text-lime' : 'text-muted'}" style="${busy ? '' : `transform:rotate(${Math.min(by / PULL, 1) * 180}deg)`}"><path d="${arrow}"/></svg>${busy ? 'Atualizando…' : ready ? 'Solte pra atualizar' : 'Puxe pra atualizar'}</div></div>`
}

root.addEventListener('touchstart', (event) => {
  const free = root.scrollTop <= 0 && event.touches.length === 1 && !event.target.closest('dialog, input')
  pulled = free ? { from: event.touches[0].clientY, by: 0 } : null
}, { passive: true })
root.addEventListener('touchmove', (event) => {
  if (pulled === null) return
  pulled.by = root.scrollTop > 0 ? 0 : Math.max(0, (event.touches[0].clientY - pulled.from) * 0.5)
  drawPull(pulled.by, false)
}, { passive: true })
for (const name of ['touchend', 'touchcancel']) {
  root.addEventListener(name, () => {
    if (pulled === null) return
    const far = pulled.by >= PULL
    pulled = null
    drawPull(far ? PULL : 0, far)
    if (far) update()
  })
}

let worker = null

/** The server is newer than this page. Tries once a minute at most, in case the new version is not out yet. */
function renew() {
  const last = Number(sessionStorage.getItem('acadimia.renovou') ?? 0)
  if (Date.now() - last < 60_000) return
  sessionStorage.setItem('acadimia.renovou', String(Date.now()))
  update()
}

/** Reloads, with the new version if there is one. */
async function update() {
  try {
    await Promise.race([worker?.update(), new Promise((done) => setTimeout(done, 3000))])
  } catch {}
  const next = worker?.waiting ?? worker?.installing
  if (!next) return location.reload()
  navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true })
  if (next.state === 'installed') next.postMessage('now')
  else next.addEventListener('statechange', () => next.state === 'installed' && next.postMessage('now'))
}

async function register() {
  worker = await navigator.serviceWorker.register('/sw.js')
  const found = () => navigator.serviceWorker.controller && send('UpdateFound')
  if (worker.waiting) found()
  worker.addEventListener('updatefound', () => {
    const next = worker.installing
    next?.addEventListener('statechange', () => next.state === 'installed' && found())
  })
  const check = () => document.visibilityState === 'visible' && worker.update().catch(() => {})
  setInterval(check, 5 * 60_000)
  document.addEventListener('visibilitychange', check)
}

// ---------------------------------------------------------------- start

// Someone was faster than this script, or came by a link.
if (current.length > 2) borrow(current)
await load()
if (read(PREFIX + 'eu') !== null) listen()
// The copy for offline use waits for the first screen to be done.
if ('serviceWorker' in navigator) (window.requestIdleCallback ?? setTimeout)(() => register().catch(() => {}))
keeping = setTimeout(keepPage, 500)
