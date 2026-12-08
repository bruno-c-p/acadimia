import { useSyncExternalStore } from 'react'
import { snapshotGroupId } from './snapshot'
import { getItem, listeners, removeItem, setItem } from './storage'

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

export function lastGroupId(): string | null {
  return selected ?? snapshotGroupId()
}

export function forgetGroup(groupId: string) {
  if (selected !== groupId) return
  selected = null
  removeItem(KEY)
  notify()
}
