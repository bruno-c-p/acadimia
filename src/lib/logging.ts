import { validKg, validReps, volumeOf } from '../../convex/volume'
import type { DraftRow } from './drafts'

export type LastLoad = { date: string; kg: (number | null)[]; reps?: (number | null)[] }

export type LastSet = { kg: number; reps: number | null }

export function suggestedSet(last: LastLoad | undefined, i: number): LastSet | null {
  if (last === undefined) return null
  const at = (index: number): LastSet | null => {
    const kg = last.kg[index]
    return kg == null ? null : { kg, reps: last.reps?.[index] ?? null }
  }
  for (let index = Math.min(i, last.kg.length - 1); index >= 0; index--) {
    const set = at(index)
    if (set !== null) return set
  }
  const first = last.kg.findIndex((kg) => kg != null)
  return first === -1 ? null : at(first)
}

export function suggestedKg(last: LastLoad | undefined, i: number): number | null {
  return suggestedSet(last, i)?.kg ?? null
}

export function hintsFor(count: number, last: LastLoad | undefined): (LastSet | null)[] {
  return Array.from({ length: count }, (_, i) => suggestedSet(last, i))
}

export function sameAsLast(hint: LastSet | null): DraftRow | null {
  return hint === null || hint.reps === null ? null : { kg: kgText(hint.kg), reps: String(hint.reps) }
}

export function kgText(kg: number): string {
  return String(kg).replace('.', ',')
}

export type ReadRows = {
  parsed: { kg: number | null; reps: number | null }[]
  sets: ({ kg: number; reps: number } | null)[]
  complete: number
  half: number
  skipped: number
  total: number
}

function toNumber(text: string): number | null {
  const value = Number.parseFloat(text.replace(',', '.'))
  return Number.isFinite(value) && value > 0 ? value : null
}

function typedKg(text: string): number | null {
  const kg = toNumber(text)
  return kg !== null && validKg(kg) ? kg : null
}

function typedReps(text: string): number | null {
  const reps = toNumber(text)
  return reps !== null && validReps(Math.round(reps)) ? reps : null
}

export function readRow(row: DraftRow, hint: LastSet | null = null): { kg: number | null; reps: number | null } {
  const kgEmpty = row.kg.trim() === ''
  const repsEmpty = row.reps.trim() === ''
  if (kgEmpty && repsEmpty) return { kg: null, reps: null }
  return {
    kg: kgEmpty ? (hint?.kg ?? null) : typedKg(row.kg),
    reps: repsEmpty ? (hint?.reps ?? null) : typedReps(row.reps),
  }
}

export function readRows(rows: DraftRow[], hints: readonly (LastSet | null)[] = []): ReadRows {
  const parsed = rows.map((row, i) => readRow(row, hints[i] ?? null))
  const sets = parsed.map((set) => (set.kg !== null && set.reps !== null ? { kg: set.kg, reps: Math.round(set.reps) } : null))
  const complete = sets.filter((set) => set !== null).length
  const half = parsed.filter((set) => (set.kg === null) !== (set.reps === null)).length
  return { parsed, sets, complete, half, skipped: parsed.length - complete - half, total: volumeOf(sets) }
}

export function canSaveRows(read: ReadRows, hadSaved: boolean): boolean {
  return read.half === 0 && (read.complete > 0 || hadSaved)
}

export function startRows(count: number, saved: { setIndex: number; kg: number; reps: number }[], draft: DraftRow[] | undefined): DraftRow[] {
  return Array.from({ length: count }, (_, i) => {
    const kept = draft?.[i]
    if (kept !== undefined) return kept
    const set = saved.find((item) => item.setIndex === i)
    return set === undefined ? { kg: '', reps: '' } : { kg: kgText(set.kg), reps: String(set.reps) }
  })
}
