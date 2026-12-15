import fc from 'fast-check'
import { expect, test } from 'vitest'
import { hintsFor, readRows, sameAsLast, startRows, suggestedSet, type LastLoad } from './logging'

const kg = fc.integer({ min: 1, max: 4000 }).map((quarter) => quarter / 4)
const lastLoad: fc.Arbitrary<LastLoad> = fc
  .array(fc.option(fc.record({ kg, reps: fc.option(fc.integer({ min: 1, max: 30 })) })), { minLength: 1, maxLength: 10 })
  .map((sets) => ({ date: '2026-12-01', kg: sets.map((set) => set?.kg ?? null), reps: sets.map((set) => (set === null ? null : set.reps)) }))
const typed = fc.oneof(fc.constant(''), fc.integer({ min: 0, max: 300 }).map(String))
const edit = fc.oneof(
  fc.record({ i: fc.nat(9), field: fc.constant('kg' as const), text: fc.oneof(typed, fc.constantFrom('22,5', '7.5')) }),
  fc.record({ i: fc.nat(9), field: fc.constant('reps' as const), text: typed }),
)

test("a suggestion's weight and reps come from the same set of last time", () => {
  fc.assert(
    fc.property(lastLoad, fc.nat(10), (last, i) => {
      const set = suggestedSet(last, i)
      if (set === null) {
        expect(last.kg.every((value) => value === null)).toBe(true)
        return
      }
      expect(last.kg.some((value, j) => value === set.kg && (last.reps?.[j] ?? null) === set.reps)).toBe(true)
    }),
  )
})

test('only the sets typed on are saved, and a hint alone never is', () => {
  fc.assert(
    fc.property(fc.integer({ min: 1, max: 10 }), fc.option(lastLoad, { nil: undefined }), fc.array(edit, { maxLength: 12 }), (count, last, edits) => {
      const hints = hintsFor(count, last)
      let rows = startRows(count, [], undefined)
      expect(readRows(rows, hints)).toMatchObject({ complete: 0, half: 0 })
      for (const step of edits) {
        if (step.i >= count) continue
        rows = rows.map((row, at) => (at === step.i ? { ...row, [step.field]: step.text } : row))
      }
      const { sets } = readRows(rows, hints)
      rows.forEach((row, i) => {
        if (row.kg === '' && row.reps === '') {
          expect(sets[i]).toBeNull()
          return
        }
        const kgShown = row.kg === '' ? (hints[i]?.kg ?? NaN) : Number.parseFloat(row.kg.replace(',', '.'))
        const repsShown = row.reps === '' ? (hints[i]?.reps ?? NaN) : Number.parseFloat(row.reps)
        if (kgShown > 0 && repsShown > 0) expect(sets[i]).toEqual({ kg: kgShown, reps: Math.round(repsShown) })
        else expect(sets[i]).toBeNull()
      })
    }),
  )
})

test('Igual saves exactly the set from last time shown in grey', () => {
  fc.assert(
    fc.property(lastLoad, fc.nat(9), (last, i) => {
      const hint = hintsFor(i + 1, last)[i]
      const row = sameAsLast(hint)
      if (hint === null || hint.reps === null) {
        expect(row).toBeNull()
        return
      }
      expect(readRows([row!]).sets).toEqual([{ kg: hint.kg, reps: hint.reps }])
    }),
  )
})
