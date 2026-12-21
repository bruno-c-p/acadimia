import fc from 'fast-check'
import { afterAll, beforeAll, expect, test, vi } from 'vitest'
import { clearDraft, loadDraft, saveDraft, type DraftRow } from './drafts'

const store = new Map<string, string>()
beforeAll(() => {
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
    removeItem: (key: string) => void store.delete(key),
  })
  vi.useFakeTimers()
})
afterAll(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const USERS = ['ana', 'bia']
const rows = fc.array(fc.record({ kg: fc.string({ maxLength: 6 }), reps: fc.string({ maxLength: 6 }) }), { maxLength: 6 })
type Step =
  | { kind: 'type'; user: number; exercise: number; rows: DraftRow[] }
  | { kind: 'save'; user: number; exercise: number }
  | { kind: 'nextDay' }
  | { kind: 'sameDayLater' }
  | { kind: 'midnight' }
const step: fc.Arbitrary<Step> = fc.oneof(
  { arbitrary: fc.record({ kind: fc.constant('type' as const), user: fc.nat(1), exercise: fc.nat(3), rows }), weight: 4 },
  { arbitrary: fc.record({ kind: fc.constant('save' as const), user: fc.nat(1), exercise: fc.nat(3) }), weight: 2 },
  { arbitrary: fc.constant({ kind: 'nextDay' as const }), weight: 1 },
  { arbitrary: fc.constant({ kind: 'sameDayLater' as const }), weight: 1 },
  { arbitrary: fc.constant({ kind: 'midnight' as const }), weight: 1 },
)

const dayNumber = (date: Date) => Math.round(new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime() / 86_400_000)

test("a draft is the last thing its owner typed for that exercise, until it's saved, another account types, or it's two days old", () => {
  fc.assert(
    fc.property(fc.array(step, { maxLength: 25 }), (steps) => {
      store.clear()
      let now = new Date(2026, 11, 4, 6, 0)
      vi.setSystemTime(now)
      let model = new Map<string, { rows: DraftRow[]; day: number }>()
      let owner: string | null = null
      for (const current of steps) {
        if (current.kind === 'type') {
          const user = USERS[current.user]
          if (owner !== user) model = new Map()
          owner = user
          saveDraft(user, `ex${current.exercise}`, current.rows)
          model.set(`ex${current.exercise}`, { rows: current.rows, day: dayNumber(now) })
        } else if (current.kind === 'save') {
          const user = USERS[current.user]
          clearDraft(user, `ex${current.exercise}`)
          if (owner !== user) model = new Map()
          owner = user
          model.delete(`ex${current.exercise}`)
        } else if (current.kind === 'nextDay') {
          now = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 6, 0)
        } else if (current.kind === 'midnight') {
          now = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 1)
        } else {
          now = new Date(now.getFullYear(), now.getMonth(), now.getDate(), Math.min(now.getHours() + 5, 23), 0)
        }
        vi.setSystemTime(now)
        for (const [key, entry] of model) if (dayNumber(now) - entry.day > 1) model.delete(key)
        for (const user of USERS) {
          for (let exercise = 0; exercise < 4; exercise++) {
            const expected = user === owner ? model.get(`ex${exercise}`)?.rows : undefined
            expect(loadDraft(user, `ex${exercise}`)).toEqual(expected)
          }
        }
      }
    }),
  )
})

test('a draft typed at 23:58 is still there at 00:01', () => {
  store.clear()
  vi.setSystemTime(new Date(2026, 11, 4, 23, 58))
  saveDraft('ana', 'ex1', [{ kg: '50', reps: '8' }])
  vi.setSystemTime(new Date(2026, 11, 5, 0, 1))
  saveDraft('ana', 'ex2', [{ kg: '20', reps: '' }])
  expect(loadDraft('ana', 'ex1')).toEqual([{ kg: '50', reps: '8' }])
})

test("someone else signing in on the same phone never sees the last person's draft", () => {
  store.clear()
  vi.setSystemTime(new Date(2026, 11, 4, 10, 0))
  saveDraft('ana', 'ex1', [{ kg: '50', reps: '8' }])
  expect(loadDraft('bia', 'ex1')).toBeUndefined()
})

test('a draft gives way when the saved sets it started from changed since', () => {
  store.clear()
  vi.setSystemTime(new Date(2026, 11, 4, 10, 0))
  saveDraft('ana', 'ex1', [{ kg: '50', reps: '8' }], 'saved-v1')
  saveDraft('ana', 'ex1', [{ kg: '55', reps: '8' }], 'saved-v1')
  expect(loadDraft('ana', 'ex1', 'saved-v1')).toEqual([{ kg: '55', reps: '8' }])
  expect(loadDraft('ana', 'ex1', 'saved-v2')).toBeUndefined()
  saveDraft('ana', 'ex1', [{ kg: '60', reps: '8' }], 'saved-v2')
  expect(loadDraft('ana', 'ex1', 'saved-v2')).toEqual([{ kg: '60', reps: '8' }])
})

test('opening the screen shows the draft only while the saved sets it started from are unchanged', () => {
  type BaseStep = { kind: 'open'; exercise: number; rows: DraftRow[] | null } | { kind: 'elsewhere'; exercise: number } | { kind: 'save'; exercise: number }
  const baseStep: fc.Arbitrary<BaseStep> = fc.oneof(
    { arbitrary: fc.record({ kind: fc.constant('open' as const), exercise: fc.nat(2), rows: fc.option(rows, { nil: null }) }), weight: 4 },
    { arbitrary: fc.record({ kind: fc.constant('elsewhere' as const), exercise: fc.nat(2) }), weight: 1 },
    { arbitrary: fc.record({ kind: fc.constant('save' as const), exercise: fc.nat(2) }), weight: 1 },
  )
  fc.assert(
    fc.property(fc.array(baseStep, { maxLength: 30 }), (steps) => {
      store.clear()
      vi.setSystemTime(new Date(2026, 11, 4, 10, 0))
      const saved = [0, 0, 0]
      const model = new Map<number, { rows: DraftRow[]; base: number }>()
      for (const current of steps) {
        const id = `ex${current.exercise}`
        const base = `v${saved[current.exercise]}`
        if (current.kind === 'open') {
          const entry = model.get(current.exercise)
          const expected = entry !== undefined && `v${entry.base}` === base ? entry.rows : undefined
          if (expected === undefined) model.delete(current.exercise)
          expect(loadDraft('ana', id, base)).toEqual(expected)
          if (current.rows !== null) {
            saveDraft('ana', id, current.rows, base)
            model.set(current.exercise, { rows: current.rows, base: model.get(current.exercise)?.base ?? saved[current.exercise] })
          }
        } else if (current.kind === 'elsewhere') {
          saved[current.exercise]++
        } else {
          clearDraft('ana', id)
          model.delete(current.exercise)
          saved[current.exercise]++
        }
      }
    }),
  )
})
