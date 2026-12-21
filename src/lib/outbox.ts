import { ConvexError } from 'convex/values'
import { useSyncExternalStore } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { convex } from './convex'
import { hasDraft, saveDraft } from './drafts'
import { getItem, listeners, readJSON, removeItem, setItem, writeJSON } from './storage'

export type PendingSets = Record<string, ({ kg: number; reps: number } | null)[]>

const KEY = 'acadimia.outbox'
const OWNER_KEY = 'acadimia.outbox.owner'
const PARKED_KEY = (owner: string) => `acadimia.outbox.parked.${owner}`
const { subscribe, notify } = listeners()
const sending = new Set<string>()
let pending = readJSON<PendingSets>(KEY, {})
let rejected: string | null = null
let confirmed: string | null = null
let stalls = 0

const RETRY_LATER = new Set(['NOT_SIGNED_IN'])

function write(next: PendingSets) {
  pending = next
  writeJSON(KEY, next)
  notify()
}

function forgetParked(owner: string, exerciseId: string, sets: PendingSets[string]) {
  const parked = readJSON<PendingSets>(PARKED_KEY(owner), {})
  if (parked[exerciseId] === undefined || JSON.stringify(parked[exerciseId]) !== JSON.stringify(sets)) return
  const { [exerciseId]: _done, ...rest } = parked
  if (Object.keys(rest).length === 0) removeItem(PARKED_KEY(owner))
  else writeJSON(PARKED_KEY(owner), rest)
}

function keepAsDraft(owner: string, exerciseId: string, sets: PendingSets[string]) {
  if (hasDraft(owner, exerciseId)) return
  const rows = sets.map((set) => (set === null ? { kg: '', reps: '' } : { kg: String(set.kg).replace('.', ','), reps: String(set.reps) }))
  if (rows.some((row) => row.kg !== '')) saveDraft(owner, exerciseId, rows)
}

function same(a: PendingSets[string] | undefined, b: PendingSets[string]): boolean {
  return a === b || (a !== undefined && JSON.stringify(a) === JSON.stringify(b))
}

async function send(exerciseId: string) {
  const owner = confirmed
  if (owner === null || sending.has(exerciseId)) return
  const sets = pending[exerciseId]
  if (sets === undefined) return
  sending.add(exerciseId)
  try {
    await convex.mutation(api.sets.save, { exerciseId: exerciseId as Id<'exercises'>, sets })
    forgetParked(owner, exerciseId, sets)
    if (same(pending[exerciseId], sets)) {
      const { [exerciseId]: _sent, ...rest } = pending
      write(rest)
    }
  } catch (error) {
    if (error instanceof ConvexError) {
      const code = typeof error.data === 'string' ? error.data : 'UNKNOWN'
      if (RETRY_LATER.has(code)) {
        if (confirmed === owner) {
          confirmed = null
          stalls++
          notify()
        }
        return
      }
      if (confirmed !== owner) return
      rejected = code
      forgetParked(owner, exerciseId, sets)
      if (same(pending[exerciseId], sets)) {
        const { [exerciseId]: _dropped, ...rest } = pending
        write(rest)
        keepAsDraft(owner, exerciseId, sets)
      }
    }
  } finally {
    sending.delete(exerciseId)
    if (pending[exerciseId] !== undefined && !same(pending[exerciseId], sets)) void send(exerciseId)
  }
}

export function saveSets(exerciseId: string, sets: PendingSets[string]) {
  rejected = null
  write({ ...pending, [exerciseId]: sets })
  void send(exerciseId)
}

export function setOutboxOwner(userId: string) {
  const owner = getItem(OWNER_KEY)
  if (owner !== null && owner !== userId) {
    parkOutbox()
  }
  if (owner !== userId) {
    const parked = readJSON<PendingSets>(PARKED_KEY(userId), {})
    removeItem(PARKED_KEY(userId))
    write({ ...parked, ...pending })
    setItem(OWNER_KEY, userId)
  }
  confirmed = userId
  flushOutbox()
}

export function pauseOutbox() {
  confirmed = null
}

export function parkOutbox() {
  confirmed = null
  const owner = getItem(OWNER_KEY)
  if (owner !== null && Object.keys(pending).length > 0) {
    writeJSON(PARKED_KEY(owner), { ...readJSON<PendingSets>(PARKED_KEY(owner), {}), ...pending })
  }
  removeItem(OWNER_KEY)
  write({})
}

export function flushOutbox() {
  for (const exerciseId of Object.keys(pending)) void send(exerciseId)
}

export function pendingSnapshot(): PendingSets {
  return pending
}

export function usePendingSets(): PendingSets {
  return useSyncExternalStore(subscribe, pendingSnapshot)
}

// Goes up each time the server says the session is gone while sets are waiting, so the
// app can confirm who is signed in again instead of leaving the queue paused.
export function useOutboxStalls(): number {
  return useSyncExternalStore(subscribe, () => stalls)
}

export function useRejectedSave(): string | null {
  return useSyncExternalStore(subscribe, () => rejected)
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', flushOutbox)
}
