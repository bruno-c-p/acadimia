import type { Route } from '../lib/router'

// Every screen that is not on first paint lives in its own chunk. The loaders
// sit here, apart from the components, so links and buttons can start fetching
// a chunk the moment a finger or pointer lands on them, before the tap fires.
export const loadLog = () => import('./Log')
export const loadRanking = () => import('./Ranking')
export const loadProfile = () => import('./Profile')
export const loadRecords = () => import('./Records')
export const loadPastDay = () => import('./PastDay')
export const loadAdmin = () => import('./Admin')
export const loadInvite = () => import('./Invite')
export const loadImport = () => import('./Import')
export const loadExercise = () => import('./Exercise')
export const loadGroupGate = () => import('./GroupGate')
export const loadSkeletons = () => import('./Skeletons')
export const loadShareSheet = () => import('./ShareSheet')
export const loadRecapSheet = () => import('./RecapSheet')
export const loadSettingsSheet = () => import('./SettingsSheet')
export const loadNameSheet = () => import('./NameSheet')

const ROUTE_LOADERS: Record<Route['name'], (() => Promise<unknown>) | null> = {
  today: null,
  log: loadLog,
  fix: loadLog,
  ranking: loadRanking,
  profile: loadProfile,
  records: loadRecords,
  day: loadPastDay,
  admin: loadAdmin,
  invite: loadInvite,
  import: loadImport,
  exercise: loadExercise,
  groups: loadGroupGate,
}

export function loaderFor(route: Route): (() => Promise<unknown>) | null {
  return ROUTE_LOADERS[route.name]
}

const started = new Set<() => Promise<unknown>>()

export function prefetch(load: (() => Promise<unknown>) | null) {
  if (load === null || started.has(load)) return
  started.add(load)
  load().catch(() => started.delete(load))
}

export function intentHandlers(load: () => Promise<unknown>) {
  const start = () => prefetch(load)
  return { onPointerEnter: start, onTouchStart: start, onFocus: start }
}
