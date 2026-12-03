import { useSyncExternalStore } from 'react'

/** Which of the person's groups this phone is showing. Unset means the first one they joined. */
const KEY = 'acadimia.group'
const listeners = new Set<() => void>()

function read(): string | null {
  try {
    return localStorage.getItem(KEY)
  } catch {
    return null
  }
}

let selected = read()

export function selectGroup(groupId: string) {
  selected = groupId
  try {
    localStorage.setItem(KEY, groupId)
  } catch {
    // storage blocked: the choice lasts while the app stays open
  }
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useSelectedGroup(): string | null {
  return useSyncExternalStore(subscribe, () => selected)
}

/** After leaving a group: stop pointing at it, so the app opens on another one. */
export function forgetGroup(groupId: string) {
  if (selected !== groupId) return
  selected = null
  try {
    localStorage.removeItem(KEY)
  } catch {
    // storage blocked
  }
  listeners.forEach((listener) => listener())
}
