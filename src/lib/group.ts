import { useSyncExternalStore } from 'react'
import { snapshotGroupId } from './snapshot'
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

/** The group this phone will most likely open on, before the server says which groups the person is in. */
export function lastGroupId(): string | null {
  return selected ?? snapshotGroupId()
}

/** After leaving a group: stop pointing at it, so the app opens on another one. */
export function forgetGroup(groupId: string) {
  if (selected !== groupId) return
  selected = null
  removeItem(KEY)
  notify()
}
