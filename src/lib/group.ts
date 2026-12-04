import { useSyncExternalStore } from 'react'
import { getItem, listeners, removeItem, setItem } from './storage'

/** Which of the person's groups this phone is showing. Unset means the first one they joined. */
const KEY = 'acadimia.group'
const { subscribe, notify } = listeners()
let selected = getItem(KEY)

export function selectGroup(groupId: string) {
  selected = groupId
  setItem(KEY, groupId)
  notify()
}

export function useSelectedGroup(): string | null {
  return useSyncExternalStore(subscribe, () => selected)
}

/** After leaving a group: stop pointing at it, so the app opens on another one. */
export function forgetGroup(groupId: string) {
  if (selected !== groupId) return
  selected = null
  removeItem(KEY)
  notify()
}
