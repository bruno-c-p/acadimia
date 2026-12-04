/**
 * PR #5: weight and reps typed on the log screen were lost when leaving it.
 * Drafts now live on the phone. Model check: after any mix of typing, saving
 * (which clears the draft), and the day turning over, each exercise's draft
 * is exactly the last thing typed for it today, and nothing from yesterday.
 */
import fc from 'fast-check'
import { afterAll, beforeAll, expect, test, vi } from 'vitest'
import { clearDraft, loadDraft, saveDraft, type DraftRow } from './drafts'

const store = new Map<string, string>()
beforeAll(() => {
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
  })
  vi.useFakeTimers()
})
afterAll(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const rows = fc.array(fc.record({ kg: fc.string({ maxLength: 6 }), reps: fc.string({ maxLength: 6 }) }), { maxLength: 6 })
type Step = { kind: 'type'; exercise: number; rows: DraftRow[] } | { kind: 'save'; exercise: number } | { kind: 'nextDay' } | { kind: 'sameDayLater' }
const step: fc.Arbitrary<Step> = fc.oneof(
  { arbitrary: fc.record({ kind: fc.constant('type' as const), exercise: fc.nat(3), rows }), weight: 4 },
  { arbitrary: fc.record({ kind: fc.constant('save' as const), exercise: fc.nat(3) }), weight: 2 },
  { arbitrary: fc.constant({ kind: 'nextDay' as const }), weight: 1 },
  { arbitrary: fc.constant({ kind: 'sameDayLater' as const }), weight: 1 },
)

test("a draft is the last thing typed for that exercise today, until it's saved", () => {
  fc.assert(
    fc.property(fc.array(step, { maxLength: 25 }), (steps) => {
      store.clear()
      let now = new Date(2026, 11, 4, 6, 0)
      vi.setSystemTime(now)
      const model = new Map<string, DraftRow[]>()
      for (const current of steps) {
        if (current.kind === 'type') {
          saveDraft(`ex${current.exercise}`, current.rows)
          model.set(`ex${current.exercise}`, current.rows)
        } else if (current.kind === 'save') {
          clearDraft(`ex${current.exercise}`)
          model.delete(`ex${current.exercise}`)
        } else if (current.kind === 'nextDay') {
          now = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 6, 0)
          model.clear()
        } else {
          now = new Date(now.getFullYear(), now.getMonth(), now.getDate(), Math.min(now.getHours() + 5, 23), 0)
        }
        vi.setSystemTime(now)
        for (let exercise = 0; exercise < 4; exercise++) expect(loadDraft(`ex${exercise}`)).toEqual(model.get(`ex${exercise}`))
      }
    }),
  )
})
