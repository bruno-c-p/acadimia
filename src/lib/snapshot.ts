import { useSyncExternalStore } from 'react'
import type { Day } from './score'
import { readJSON, removeItem, writeJSON } from './storage'

/**
 * The last day's workout the server sent, kept on the phone so the app opens
 * with no signal: the service worker serves the app itself, this serves the
 * data. Only today's snapshot is ever shown; an older one is ignored.
 */
type Snapshot = { groupId: string; date: string; day: Day }

const KEY = 'acadimia.snapshot'

export function saveSnapshot(snapshot: Snapshot) {
  writeJSON(KEY, snapshot)
}

export function loadSnapshot(date: string): Snapshot | null {
  const snapshot = readJSON<Snapshot | null>(KEY, null)
  return snapshot?.date === date ? snapshot : null
}

/** The group of the last snapshot, whatever its day: the group this phone opened last. */
export function snapshotGroupId(): string | null {
  return readJSON<Snapshot | null>(KEY, null)?.groupId ?? null
}

/** Called on sign-out, so the next account on this phone never sees it. */
export function clearSnapshot() {
  removeItem(KEY)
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
