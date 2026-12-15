import { todayKey } from './date'
import { readJSON, removeItem, writeJSON } from './storage'

export type DraftRow = { kg: string; reps: string }

type StoredRow = DraftRow & { auto?: boolean; autoReps?: boolean }

function typedOnly(row: StoredRow): DraftRow {
  return { kg: row.auto === true ? '' : row.kg, reps: row.autoReps === true ? '' : row.reps }
}

// base: the saved sets the draft started from. If they change before the draft is
// saved (another phone, the admin fixing them), the draft is stale and is dropped.
type Entry = { date: string; base?: string; rows: StoredRow[] }

type Drafts = { owner: string; entries: Record<string, Entry> }

const KEY = 'acadimia.drafts'
const KEEP_DAYS = 1

function oldestKept(): string {
  const now = new Date()
  return todayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - KEEP_DAYS))
}

function read(owner: string): Record<string, Entry> {
  const stored = readJSON<Partial<Drafts> | null>(KEY, null)
  if (stored?.owner !== owner || typeof stored.entries !== 'object' || stored.entries === null) return {}
  const oldest = oldestKept()
  return Object.fromEntries(Object.entries(stored.entries).filter(([, entry]) => typeof entry?.date === 'string' && entry.date >= oldest))
}

function write(owner: string, entries: Record<string, Entry>) {
  writeJSON(KEY, { owner, entries } satisfies Drafts)
}

export function loadDraft(owner: string, exerciseId: string, base?: string): DraftRow[] | undefined {
  const entry = read(owner)[exerciseId]
  if (entry === undefined) return undefined
  if (base !== undefined && entry.base !== undefined && entry.base !== base) {
    clearDraft(owner, exerciseId)
    return undefined
  }
  return entry.rows.map(typedOnly)
}

export function hasDraft(owner: string, exerciseId: string): boolean {
  return read(owner)[exerciseId] !== undefined
}

export function saveDraft(owner: string, exerciseId: string, rows: DraftRow[], base?: string) {
  const entries = read(owner)
  const kept = entries[exerciseId]?.base
  write(owner, { ...entries, [exerciseId]: { date: todayKey(), base: kept ?? base, rows } })
}

export function clearDraft(owner: string, exerciseId: string) {
  const { [exerciseId]: _cleared, ...rest } = read(owner)
  write(owner, rest)
}

export function clearDrafts() {
  removeItem(KEY)
}

export function savedKey(saved: { setIndex: number; kg: number; reps: number }[]): string {
  return JSON.stringify([...saved].sort((a, b) => a.setIndex - b.setIndex).map((set) => [set.setIndex, set.kg, set.reps]))
}
