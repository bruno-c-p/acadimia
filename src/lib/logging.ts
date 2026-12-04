import { cleanVolume } from '../../convex/volume'
import type { DraftRow } from './drafts'
import { mySets, type Day } from './score'

/** Weights of each set the last time this exercise came up (null: set left undone). */
export type LastLoad = { date: string; kg: (number | null)[] }

/**
 * The weight to suggest for set `i`: that set's weight last time, else the
 * closest earlier set's, else the first set done. Today can have more sets
 * than last time, and those carry on with the last weight used.
 */
export function suggestedKg(last: LastLoad | undefined, i: number): number | null {
  if (last === undefined) return null
  for (let at = Math.min(i, last.kg.length - 1); at >= 0; at--) {
    const kg = last.kg[at]
    if (kg != null) return kg
  }
  return last.kg.find((kg) => kg != null) ?? null
}

export function kgText(kg: number): string {
  return String(kg).replace('.', ',')
}

/**
 * The next exercise to log after this one: the first one after it, going
 * round to the top, that has no sets of mine yet. None when all are done.
 */
export function nextExercise(day: Day, exerciseId: string) {
  const index = day.exercises.findIndex((item) => item.exerciseId === exerciseId)
  for (let step = 1; step < day.exercises.length; step++) {
    const candidate = day.exercises[(index + step) % day.exercises.length]
    if (mySets(day, candidate.exerciseId).length === 0) return candidate
  }
  return undefined
}

/** What the log screen's rows say, ready to show and to save. */
export type ReadRows = {
  /** One per row, as the person typed it (an untouched weight from last time with no reps is blank). */
  parsed: { kg: number | null; reps: number | null }[]
  /** What `sets.save` gets: `sets[i]` is row i, or null for a set left undone. Never shifted. */
  sets: ({ kg: number; reps: number } | null)[]
  /** Rows with both weight and reps. */
  complete: number
  /** Rows with only one of the two: a typo in progress, which blocks saving. */
  half: number
  /** Rows left blank: saved as not done. */
  skipped: number
  /** Volume of the complete rows. */
  total: number
}

/** A positive number typed with a comma or a dot, or null. */
export function toNumber(text: string): number | null {
  const value = Number.parseFloat(text.replace(',', '.'))
  return Number.isFinite(value) && value > 0 ? value : null
}

/**
 * Reads the rows typed on the log screen. A weight filled in from last time
 * with no reps is a set not done yet, not half a set; a row with only weight
 * or only reps is half a set and blocks saving, so a typo is never dropped.
 */
export function readRows(rows: DraftRow[]): ReadRows {
  const parsed = rows.map((row) => {
    const reps = toNumber(row.reps)
    return { kg: row.auto && reps === null ? null : toNumber(row.kg), reps }
  })
  const sets = parsed.map((set) => (set.kg !== null && set.reps !== null ? { kg: set.kg, reps: Math.round(set.reps) } : null))
  const complete = sets.filter((set) => set !== null).length
  const half = parsed.filter((set) => (set.kg === null) !== (set.reps === null)).length
  const total = cleanVolume(parsed.reduce((sum, set) => (set.kg !== null && set.reps !== null ? sum + set.kg * set.reps : sum), 0))
  return { parsed, sets, complete, half, skipped: parsed.length - complete - half, total }
}

/** Saving is allowed with no half sets, and something to save or to clear. */
export function canSaveRows(read: ReadRows, hadSaved: boolean): boolean {
  return read.half === 0 && (read.complete > 0 || hadSaved)
}

/**
 * The rows the log screen opens with, one per set: unsaved typing first (so
 * leaving and coming back keeps it), then what was saved, then last time's
 * weight as a suggestion (`auto`), else blank.
 */
export function startRows(
  count: number,
  saved: { setIndex: number; kg: number; reps: number }[],
  draft: DraftRow[] | undefined,
  lastLoad: LastLoad | undefined,
): DraftRow[] {
  return Array.from({ length: count }, (_, i) => {
    const kept = draft?.[i]
    if (kept !== undefined) return kept
    const set = saved.find((item) => item.setIndex === i)
    if (set !== undefined) return { kg: kgText(set.kg), reps: String(set.reps) }
    const suggestion = suggestedKg(lastLoad, i)
    return suggestion === null ? { kg: '', reps: '' } : { kg: kgText(suggestion), reps: '', auto: true }
  })
}
