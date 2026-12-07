import { useSyncExternalStore } from 'react'

export type Route =
  | { name: 'today' }
  | { name: 'log'; exerciseId: string }
  | { name: 'ranking' }
  | { name: 'admin' }
  | { name: 'invite' }
  | { name: 'groups' }
  | { name: 'profile' }
  /** Bring past workouts from Hevy into the solo group. */
  | { name: 'import' }
  /** A past (or today's) workout, to fix sets. `userId` is set when the admin fixes someone else's. */
  | { name: 'day'; date: string; userId?: string }
  | { name: 'fix'; date: string; exerciseId: string; userId?: string }

const DATE = /^\d{4}-\d{2}-\d{2}$/

function parse(hash: string): Route {
  const [, first, second, third, fourth, fifth] = hash.replace(/^#/, '').split('/')
  // #/dia/2026-11-30[/de/USER] and #/dia/2026-11-30/registrar/EXERCISE[/USER]
  if (first === 'dia' && second && DATE.test(second)) {
    if (third === 'registrar' && fourth) return { name: 'fix', date: second, exerciseId: fourth, userId: fifth || undefined }
    return { name: 'day', date: second, userId: third === 'de' && fourth ? fourth : undefined }
  }
  if (first === 'registrar' && second) return { name: 'log', exerciseId: second }
  if (first === 'ranking') return { name: 'ranking' }
  if (first === 'montar') return { name: 'admin' }
  if (first === 'convidar') return { name: 'invite' }
  if (first === 'grupos') return { name: 'groups' }
  if (first === 'perfil') return { name: 'profile' }
  if (first === 'importar') return { name: 'import' }
  return { name: 'today' }
}

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

/** Hash routes, so the phone's back button works and no server config is needed. */
export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash)
  return parse(hash)
}

export function navigate(path: '#/' | '#/ranking' | '#/montar' | '#/convidar' | '#/grupos' | '#/perfil' | '#/importar' | `#/registrar/${string}` | `#/dia/${string}`) {
  window.location.hash = path
}

/** Link to a day's sets: your own, or (admin) someone else's. */
export function dayHref(date: string, userId?: string): `#/dia/${string}` {
  return userId === undefined ? `#/dia/${date}` : `#/dia/${date}/de/${userId}`
}

/** Link to fix one exercise of a day: your own sets, or (admin) someone else's. */
export function fixHref(date: string, exerciseId: string, userId?: string): `#/dia/${string}` {
  return userId === undefined ? `#/dia/${date}/registrar/${exerciseId}` : `#/dia/${date}/registrar/${exerciseId}/${userId}`
}
