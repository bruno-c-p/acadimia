import { useSyncExternalStore } from 'react'

export type Route =
  | { name: 'today' }
  | { name: 'log'; exerciseId: string }
  | { name: 'ranking' }
  | { name: 'admin' }
  | { name: 'invite' }
  | { name: 'groups' }
  | { name: 'profile' }

function parse(hash: string): Route {
  const [, first, second] = hash.replace(/^#/, '').split('/')
  if (first === 'registrar' && second) return { name: 'log', exerciseId: second }
  if (first === 'ranking') return { name: 'ranking' }
  if (first === 'montar') return { name: 'admin' }
  if (first === 'convidar') return { name: 'invite' }
  if (first === 'grupos') return { name: 'groups' }
  if (first === 'perfil') return { name: 'profile' }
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

export function navigate(path: '#/' | '#/ranking' | '#/montar' | '#/convidar' | '#/grupos' | '#/perfil' | `#/registrar/${string}`) {
  window.location.hash = path
}
