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
/** Which account the queue belongs to. Missing for a queue saved before accounts were tracked. */
const OWNER_KEY = 'acadimia.outbox.owner'
/** Where an account's unsent sets wait while another account is signed in on the phone. */
const PARKED_KEY = (owner: string) => `acadimia.outbox.parked.${owner}`
const listeners = new Set<() => void>()
const sending = new Set<string>()
let pending: PendingSets = read(KEY)
let rejected: string | null = null
/**
 * The account the server says is signed in, once it matches the queue's
 * owner. Nothing is sent before that: a queue typed by one account must never
 * be saved as another's after a sign-out and a different sign-in.
 */
let confirmed: string | null = null

/**
 * Refusals that mean "not now" rather than "never": the phone's session ran
 * out (a token refresh failed on bad gym signal, or the app sat in the
 * background too long). Those sets stay on the phone and go out again once
 * the person is signed in again. Dropping them here is how sets got lost.
 */
const RETRY_LATER = new Set(['NOT_SIGNED_IN'])

function read(key: string): PendingSets {
  try {
    return JSON.parse(localStorage.getItem(key) ?? '{}') as PendingSets
  } catch {
    return {}
  }
}

function storedOwner(): string | null {
  try {
    return localStorage.getItem(OWNER_KEY)
  } catch {
    return null
  }
}

function setStoredOwner(owner: string | null) {
  try {
    if (owner === null) localStorage.removeItem(OWNER_KEY)
    else localStorage.setItem(OWNER_KEY, owner)
  } catch {
    // storage blocked: the queue only lives in memory anyway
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
  if (confirmed === null || sending.has(exerciseId)) return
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
      // Signed out for a moment: keep the sets, and send nothing more until the
      // server says who signed back in (`setOutboxOwner`), which may be someone else.
      if (RETRY_LATER.has(code)) {
        confirmed = null
        return
      }
      // The server refused these sets for good (exercise removed, bad values): stop retrying.
      rejected = code
      // Only drop what was refused: sets saved again while this was in flight still go out.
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

/**
 * Tells the queue who the server says is signed in. If the queue belongs to
 * someone else, theirs is parked (sent when they sign in again) and this
 * account's own parked sets come back. Then everything waiting goes out.
 */
export function setOutboxOwner(userId: string) {
  const owner = storedOwner()
  if (owner !== null && owner !== userId) {
    parkOutbox()
  }
  if (owner !== userId) {
    // A queue saved before owners were tracked (owner null) is taken as this account's.
    const parked = read(PARKED_KEY(userId))
    try {
      localStorage.removeItem(PARKED_KEY(userId))
    } catch {
      // nothing parked
    }
    write({ ...parked, ...pending })
    setStoredOwner(userId)
  }
  confirmed = userId
  flushOutbox()
}

/** The session ended or is still loading: hold everything until `setOutboxOwner` says who is in. */
export function pauseOutbox() {
  confirmed = null
}

/**
 * On sign-out: keeps the account's unsent sets aside on the phone, out of the
 * way of whoever signs in next, until the same account signs in again.
 */
export function parkOutbox() {
  confirmed = null
  const owner = storedOwner()
  if (owner !== null && Object.keys(pending).length > 0) {
    try {
      localStorage.setItem(PARKED_KEY(owner), JSON.stringify({ ...read(PARKED_KEY(owner)), ...pending }))
    } catch {
      // storage blocked: nothing was kept across app restarts anyway
    }
  }
  setStoredOwner(null)
  write({})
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
