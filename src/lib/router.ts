import { useSyncExternalStore } from 'react'

export type Route =
  | { name: 'today' }
  | { name: 'log'; exerciseId: string }
  | { name: 'ranking' }
  | { name: 'admin'; date?: string }
  | { name: 'invite' }
  | { name: 'groups' }
  | { name: 'profile' }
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

const TRAIL_LIMIT = 50

export function navStep(trail: readonly string[], current: string, next: string): { trail: string[]; kind: Nav | null } {
  const from = parse(current)
  const to = parse(next)
  const back = trail.length > 1 && trail[trail.length - 2] === next
  const moved = back ? trail.slice(0, -1) : [...trail, next].slice(-TRAIL_LIMIT)
  const kind = back && navKind(from, to) === 'push' && depth(from) === depth(to) ? 'pop' : navKind(from, to)
  return { trail: moved, kind }
}

let current = typeof window === 'undefined' ? '' : window.location.hash
const listeners = new Set<() => void>()
const scrolls = new Map<string, number>()
let trail: string[] = [current]
let running: ViewTransition | null = null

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

function onHashChange() {
  const next = window.location.hash
  if (next === current) return
  const step = navStep(trail, current, next)
  trail = step.trail
  const kind = step.kind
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

if (typeof window !== 'undefined') window.addEventListener('hashchange', onHashChange)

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

export function navigate(path: '#/' | '#/ranking' | '#/montar' | `#/montar/${string}` | '#/convidar' | '#/grupos' | '#/perfil' | '#/importar' | `#/registrar/${string}` | `#/dia/${string}`) {
  window.location.hash = path
}

export function dayHref(date: string, userId?: string): `#/dia/${string}` {
  return userId === undefined ? `#/dia/${date}` : `#/dia/${date}/de/${userId}`
}

export function fixHref(date: string, exerciseId: string, userId?: string): `#/dia/${string}` {
  return userId === undefined ? `#/dia/${date}/registrar/${exerciseId}` : `#/dia/${date}/registrar/${exerciseId}/${userId}`
}
