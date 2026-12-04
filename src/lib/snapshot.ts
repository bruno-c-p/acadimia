import { useSyncExternalStore } from 'react'
import type { Day } from './score'

/**
 * The last day's workout the server sent, kept on the phone so the app opens
 * with no signal: the service worker serves the app itself, this serves the
 * data. Only today's snapshot is ever shown; an older one is ignored.
 */
type Snapshot = { groupId: string; date: string; day: Day }

const KEY = 'acadimia.snapshot'

export function saveSnapshot(snapshot: Snapshot) {
  try {
    localStorage.setItem(KEY, JSON.stringify(snapshot))
  } catch {
    // storage blocked or full: opening offline just shows "Carregando"
  }
}

export function loadSnapshot(date: string): Snapshot | null {
  try {
    const snapshot = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Snapshot | null
    return snapshot !== null && snapshot.date === date ? snapshot : null
  } catch {
    return null
  }
}

/** The group of the last snapshot, whatever its day: the group this phone opened last. */
export function snapshotGroupId(): string | null {
  try {
    return (JSON.parse(localStorage.getItem(KEY) ?? 'null') as Snapshot | null)?.groupId ?? null
  } catch {
    return null
  }
}

/** Called on sign-out, so the next account on this phone never sees it. */
export function clearSnapshot() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // nothing stored
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener('online', onChange)
  window.addEventListener('offline', onChange)
  return () => {
    window.removeEventListener('online', onChange)
    window.removeEventListener('offline', onChange)
  }
}

export function useOnline(): boolean {
  return useSyncExternalStore(subscribe, () => navigator.onLine)
}
