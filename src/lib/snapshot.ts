import { useSyncExternalStore } from 'react'
import type { Day } from './score'
import { readJSON, removeItem, writeJSON } from './storage'

type Snapshot = { groupId: string; date: string; day: Day }

const KEY = 'acadimia.snapshot'

export function saveSnapshot(snapshot: Snapshot) {
  writeJSON(KEY, snapshot)
}

export function loadSnapshot(date: string): Snapshot | null {
  const snapshot = readJSON<Snapshot | null>(KEY, null)
  return snapshot?.date === date ? snapshot : null
}

/**
 * O último dia salvo, de qualquer data. Os skeletons usam pra acertar o formato da tela
 * (abas de admin, quantas pessoas, quantos exercícios) antes do servidor responder.
 */
export function lastDay(): Day | null {
  return readJSON<Snapshot | null>(KEY, null)?.day ?? null
}

export function snapshotGroupId(): string | null {
  return readJSON<Snapshot | null>(KEY, null)?.groupId ?? null
}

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
