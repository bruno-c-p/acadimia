import { todayKey } from './date'
import { readJSON, removeItem, writeJSON } from './storage'

/**
 * Weight and reps typed on the log screen but not saved yet, keyed by
 * exercise. Leaving the screen unmounts it, so without this every typed set
 * was lost on the way back in. Kept on the phone (it survives closing the
 * app) and only for today: yesterday's half-typed sets are dropped.
 */
/** `auto` marks a weight filled in from last time that the person has not touched. */
export type DraftRow = { kg: string; reps: string; auto?: boolean }

type Drafts = { date: string; rows: Record<string, DraftRow[]> }

const KEY = 'acadimia.drafts'

function read(): Drafts {
  const today = todayKey()
  const stored = readJSON<Drafts | null>(KEY, null)
  return stored?.date === today && typeof stored.rows === 'object' ? stored : { date: today, rows: {} }
}

export function loadDraft(exerciseId: string): DraftRow[] | undefined {
  return read().rows[exerciseId]
}

export function saveDraft(exerciseId: string, rows: DraftRow[]) {
  const drafts = read()
  writeJSON(KEY, { ...drafts, rows: { ...drafts.rows, [exerciseId]: rows } })
}

export function clearDraft(exerciseId: string) {
  const drafts = read()
  const { [exerciseId]: _cleared, ...rest } = drafts.rows
  writeJSON(KEY, { ...drafts, rows: rest })
}

/** Called on sign-out: half-typed sets belong to the account that typed them. */
export function clearDrafts() {
  removeItem(KEY)
}
