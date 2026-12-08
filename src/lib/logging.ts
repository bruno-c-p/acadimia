import { cleanVolume } from '../../convex/volume'
import type { DraftRow } from './drafts'
import { mySets, type Day } from './score'

export type LastLoad = { date: string; kg: (number | null)[] }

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

export function nextExercise(day: Day, exerciseId: string) {
  const index = day.exercises.findIndex((item) => item.exerciseId === exerciseId)
  for (let step = 1; step < day.exercises.length; step++) {
    const candidate = day.exercises[(index + step) % day.exercises.length]
    if (mySets(day, candidate.exerciseId).length === 0) return candidate
  }
  return undefined
}

export type ReadRows = {
  parsed: { kg: number | null; reps: number | null }[]
  sets: ({ kg: number; reps: number } | null)[]
  complete: number
  half: number
  skipped: number
  total: number
}

export function toNumber(text: string): number | null {
  const value = Number.parseFloat(text.replace(',', '.'))
  return Number.isFinite(value) && value > 0 ? value : null
}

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

export function canSaveRows(read: ReadRows, hadSaved: boolean): boolean {
  return read.half === 0 && (read.complete > 0 || hadSaved)
}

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
