import { todayKey } from './date'
import { readJSON, removeItem, writeJSON } from './storage'

// auto: the weight came from last time and was not typed. autoReps: same for the reps.
// A row where nothing was typed yet counts as blank.
export type DraftRow = { kg: string; reps: string; auto?: boolean; autoReps?: boolean }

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

export function clearDrafts() {
  removeItem(KEY)
}
