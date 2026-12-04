import { ConvexError } from 'convex/values'
import { useSyncExternalStore } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { convex } from './convex'

/**
 * Sets saved on this phone that the server has not confirmed yet, keyed by
 * exercise. Gyms have bad signal: a save goes here first (it survives closing
 * the app), then to the server. `sets.save` replaces the previous values, so
 * sending the same sets twice is harmless.
 */
/** One entry per set of the exercise, in order; null is a set left undone. */
export type PendingSets = Record<string, ({ kg: number; reps: number } | null)[]>

const KEY = 'acadimia.outbox'
const listeners = new Set<() => void>()
const sending = new Set<string>()
let pending: PendingSets = read()
let rejected: string | null = null

/**
 * Refusals that mean "not now" rather than "never": the phone's session ran
 * out (a token refresh failed on bad gym signal, or the app sat in the
 * background too long). Those sets stay on the phone and go out again once
 * the person is signed in again. Dropping them here is how sets got lost.
 */
const RETRY_LATER = new Set(['NOT_SIGNED_IN'])

function read(): PendingSets {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as PendingSets
  } catch {
    return {}
  }
}

function write(next: PendingSets) {
  pending = next
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    // storage blocked: the sets still go out while the app stays open
  }
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

async function send(exerciseId: string) {
  if (sending.has(exerciseId)) return
  const sets = pending[exerciseId]
  if (sets === undefined) return
  sending.add(exerciseId)
  try {
    // While offline this promise simply waits and settles after reconnecting.
    await convex.mutation(api.sets.save, { exerciseId: exerciseId as Id<'exercises'>, sets })
    if (pending[exerciseId] === sets) {
      const { [exerciseId]: _sent, ...rest } = pending
      write(rest)
    }
  } catch (error) {
    if (error instanceof ConvexError) {
      const code = typeof error.data === 'string' ? error.data : 'UNKNOWN'
      // Signed out for a moment: keep the sets, `flushOutbox` sends them after signing back in.
      if (RETRY_LATER.has(code)) return
      // The server refused these sets for good (exercise removed, bad values): stop retrying them.
      // Sets saved again while these were on the way are newer and still go out (see `finally`).
      rejected = code
      if (pending[exerciseId] === sets) {
        const { [exerciseId]: _dropped, ...rest } = pending
        write(rest)
      }
    }
  } finally {
    sending.delete(exerciseId)
    if (pending[exerciseId] !== undefined && pending[exerciseId] !== sets) void send(exerciseId)
  }
}

/** Saves the sets on the phone right away and sends them when there is signal. */
export function saveSets(exerciseId: string, sets: PendingSets[string]) {
  rejected = null
  write({ ...pending, [exerciseId]: sets })
  void send(exerciseId)
}

/** Sends everything still waiting. Called when the app opens, when signal returns and after signing in. */
export function flushOutbox() {
  for (const exerciseId of Object.keys(pending)) void send(exerciseId)
}

/** What is still waiting to go out, right now. */
export function pendingSnapshot(): PendingSets {
  return pending
}

export function usePendingSets(): PendingSets {
  return useSyncExternalStore(subscribe, pendingSnapshot)
}

/** Error code of the last save the server refused, or null. */
export function useRejectedSave(): string | null {
  return useSyncExternalStore(subscribe, () => rejected)
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', flushOutbox)
}
