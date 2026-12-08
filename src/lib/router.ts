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

function parse(hash: string): Route {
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

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash)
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
