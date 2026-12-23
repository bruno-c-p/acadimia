import { useSyncExternalStore } from 'react'

export type Route =
  | { name: 'today' }
  | { name: 'log'; exerciseId: string }
  | { name: 'ranking' }
  | { name: 'admin'; date?: string }
  | { name: 'invite' }
  | { name: 'groups' }
  | { name: 'profile' }
  | { name: 'records' }
  | { name: 'import' }
  | { name: 'exercise'; exercise: string }
  | { name: 'day'; date: string; userId?: string }
  | { name: 'fix'; date: string; exerciseId: string; userId?: string }

const DATE = /^\d{4}-\d{2}-\d{2}$/

export function parse(hash: string): Route {
  const [, first, second, third, fourth, fifth] = hash.replace(/^#/, '').split('/')
  if (first === 'dia' && second && DATE.test(second)) {
    if (third === 'registrar' && fourth) return { name: 'fix', date: second, exerciseId: fourth, userId: fifth || undefined }
    return { name: 'day', date: second, userId: third === 'de' && fourth ? fourth : undefined }
  }
  if (first === 'registrar' && second) return { name: 'log', exerciseId: second }
  if (first === 'ranking') return { name: 'ranking' }
  if (first === 'montar') return { name: 'admin', date: second && DATE.test(second) ? second : undefined }
  if (first === 'convidar') return { name: 'invite' }
  if (first === 'grupos') return { name: 'groups' }
  if (first === 'perfil') return { name: 'profile' }
  if (first === 'recordes') return { name: 'records' }
  if (first === 'importar') return { name: 'import' }
  if (first === 'exercicio' && second) {
    try {
      const exercise = decodeURIComponent(second).trim()
      if (exercise !== '') return { name: 'exercise', exercise }
    } catch {
      return { name: 'profile' }
    }
  }
  return { name: 'today' }
}

export type Nav = 'push' | 'pop'

function depth(route: Route): number {
  switch (route.name) {
    case 'today':
    case 'ranking':
    case 'admin':
    case 'profile':
      return 0
    case 'fix':
      return 2
    default:
      return 1
  }
}

export function navKind(from: Route, to: Route): Nav | null {
  const a = depth(from)
  const b = depth(to)
  if (b > a) return 'push'
  if (b < a) return 'pop'
  if (a === 0 || JSON.stringify(from) === JSON.stringify(to)) return null
  return 'push'
}

export type Direction = 'new' | 'back' | 'forward' | 'replace'

export type Stack = { position: number; hashes: (string | null)[] }

export function arrive(stack: Stack, hash: string, stamped: number | null, replacing = false): { stack: Stack; direction: Direction } {
  if (replacing) {
    const hashes = stack.hashes.slice(0, stack.position + 1)
    hashes[stack.position] = hash
    return { stack: { position: stack.position, hashes }, direction: 'replace' }
  }
  if (stamped !== null) {
    const hashes = [...stack.hashes]
    hashes[stamped] = hash
    return { stack: { position: stamped, hashes }, direction: stamped < stack.position ? 'back' : 'forward' }
  }
  const position = stack.position + 1
  return { stack: { position, hashes: [...stack.hashes.slice(0, position), hash] }, direction: 'new' }
}

export function transitionFor(from: Route, to: Route, direction: Direction): Nav | null {
  if (direction !== 'back') return navKind(from, to)
  const way = navKind(to, from)
  return way === 'push' ? 'pop' : way === 'pop' ? 'push' : null
}

export function backTarget(stack: Stack, fallback: string, anywhere: boolean): 'history' | 'replace' {
  if (stack.position === 0) return 'replace'
  const previous = stack.hashes[stack.position - 1]
  if (previous == null) return 'replace'
  return anywhere || parseKey(previous) === parseKey(fallback) ? 'history' : 'replace'
}

function parseKey(hash: string): string {
  return JSON.stringify(parse(hash))
}

const STACK_KEY = 'acadimia.nav'

let current = typeof window === 'undefined' ? '' : window.location.hash
const listeners = new Set<() => void>()
const scrolls = new Map<string, number>()
let stack: Stack = { position: 0, hashes: [current] }
let running: ViewTransition | null = null

function stampOf(state: unknown): number | null {
  const nav = (state as { nav?: unknown } | null)?.nav
  return typeof nav === 'number' && Number.isInteger(nav) && nav >= 0 ? nav : null
}

function stamp(position: number) {
  const state: unknown = window.history.state
  window.history.replaceState({ ...(typeof state === 'object' && state !== null ? state : {}), nav: position }, '')
}

function remember() {
  try {
    sessionStorage.setItem(STACK_KEY, JSON.stringify(stack))
  } catch {
    return
  }
}

function restore() {
  const position = stampOf(window.history.state)
  if (position === null) {
    stamp(0)
    return
  }
  try {
    const parsed = JSON.parse(sessionStorage.getItem(STACK_KEY) ?? 'null') as Stack | null
    const saved = parsed?.position === position && Array.isArray(parsed.hashes) ? parsed.hashes : []
    const hashes = Array.from({ length: position + 1 }, (_, i) => (typeof saved[i] === 'string' ? saved[i] : null))
    hashes[position] = current
    stack = { position, hashes }
  } catch {
    stack = { position, hashes: [...Array<null>(position).fill(null), current] }
  }
}

function scroller() {
  return document.getElementById('root')
}

function commit(hash: string) {
  current = hash
  listeners.forEach((listener) => listener())
}

function placeScroll(hash: string, kind: Nav | null) {
  scroller()?.scrollTo(0, kind === 'push' ? 0 : (scrolls.get(hash) ?? 0))
}

function go(next: string, replacing: boolean) {
  if (next === current && !replacing) return
  const arrived = arrive(stack, next, replacing ? null : stampOf(window.history.state), replacing)
  stack = arrived.stack
  if (arrived.direction === 'new') stamp(stack.position)
  remember()
  if (next === current) return
  const kind = transitionFor(parse(current), parse(next), arrived.direction)
  const root = scroller()
  if (root !== null) scrolls.set(current, root.scrollTop)
  if (kind === null || typeof document.startViewTransition !== 'function' || document.visibilityState !== 'visible') {
    running?.skipTransition()
    commit(next)
    requestAnimationFrame(() => placeScroll(next, kind))
    return
  }
  running?.skipTransition()
  const html = document.documentElement
  html.dataset.nav = kind
  const transition = document.startViewTransition(async () => {
    commit(next)
    await new Promise((resolve) => setTimeout(resolve, 0))
    placeScroll(next, kind)
  })
  running = transition
  transition.ready.catch(() => {})
  transition.finished
    .catch(() => {})
    .finally(() => {
      if (running !== transition) return
      running = null
      delete html.dataset.nav
    })
}

if (typeof window !== 'undefined') {
  restore()
  window.addEventListener('hashchange', () => go(window.location.hash, false))
}

function subscribe(onChange: () => void) {
  listeners.add(onChange)
  return () => {
    listeners.delete(onChange)
  }
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => current)
  return parse(hash)
}

export function back(fallback: string, anywhere = false) {
  if (backTarget(stack, fallback, anywhere) === 'history') {
    window.history.back()
    return
  }
  const state: unknown = window.history.state
  window.history.replaceState(state, '', fallback)
  go(fallback, true)
}

export function navigate(path: '#/' | '#/ranking' | '#/montar' | `#/montar/${string}` | '#/convidar' | '#/grupos' | '#/perfil' | '#/importar' | `#/registrar/${string}` | `#/dia/${string}`) {
  window.location.hash = path
}

export function dayHref(date: string, userId?: string): `#/dia/${string}` {
  return userId === undefined ? `#/dia/${date}` : `#/dia/${date}/de/${userId}`
}

export function fixHref(date: string, exerciseId: string, userId?: string): `#/dia/${string}` {
  return userId === undefined ? `#/dia/${date}/registrar/${exerciseId}` : `#/dia/${date}/registrar/${exerciseId}/${userId}`
}
