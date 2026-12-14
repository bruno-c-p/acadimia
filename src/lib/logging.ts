import { cleanVolume } from '../../convex/volume'
import { formatKg } from './date'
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

export function suggestedRow(last: LastLoad | undefined, i: number): DraftRow | null {
  const set = suggestedSet(last, i)
  if (set === null) return null
  return set.reps === null ? { kg: kgText(set.kg), reps: '', auto: true } : { kg: kgText(set.kg), reps: String(set.reps), auto: true, autoReps: true }
}

export function editRow(rows: DraftRow[], i: number, field: 'kg' | 'reps', text: string): DraftRow[] {
  return rows.map((row, at) => (at === i ? { ...row, [field]: text, auto: field === 'kg' ? false : row.auto, autoReps: field === 'reps' ? false : row.autoReps } : row))
}

export function untouched(row: DraftRow): boolean {
  return (row.auto === true || row.kg.trim() === '') && (row.autoReps === true || row.reps.trim() === '')
}

export function lastSetsText(last: LastLoad): string {
  return last.kg
    .flatMap((kg, i) => {
      if (kg == null) return []
      const reps = last.reps?.[i]
      return [reps == null ? `${formatKg(kg)} kg` : `${formatKg(kg)} kg × ${reps}`]
    })
    .join(' · ')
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

export function toNumber(text: string): number | null {
  const value = Number.parseFloat(text.replace(',', '.'))
  return Number.isFinite(value) && value > 0 ? value : null
}

export function readRows(rows: DraftRow[]): ReadRows {
  const parsed = rows.map((row) => (untouched(row) ? { kg: null, reps: null } : { kg: toNumber(row.kg), reps: toNumber(row.reps) }))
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
    return suggestedRow(lastLoad, i) ?? { kg: '', reps: '' }
  })
}
