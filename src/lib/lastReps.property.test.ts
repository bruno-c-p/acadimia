import fc from 'fast-check'
import { expect, test } from 'vitest'
import { editRow, readRows, startRows, suggestedSet, type LastLoad } from './logging'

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

test('only the sets typed on are saved, and an untouched suggestion never is', () => {
  fc.assert(
    fc.property(fc.integer({ min: 1, max: 10 }), fc.option(lastLoad, { nil: undefined }), fc.array(edit, { maxLength: 12 }), (count, last, edits) => {
      let rows = startRows(count, [], undefined, last)
      expect(readRows(rows)).toMatchObject({ complete: 0, half: 0 })
      const touched = new Set<number>()
      for (const step of edits) {
        if (step.i >= count) continue
        rows = rows.map((row, at) => (at === step.i ? editRow(row, step.field, step.text) : row))
        touched.add(step.i)
      }
      const { sets } = readRows(rows)
      rows.forEach((row, i) => {
        if (!touched.has(i)) {
          expect(sets[i]).toBeNull()
          return
        }
        const kgShown = Number.parseFloat(row.kg.replace(',', '.'))
        const repsShown = Number.parseFloat(row.reps)
        const both = kgShown > 0 && repsShown > 0
        const typedBlank = (row.auto !== true && row.kg === '') || (row.autoReps !== true && row.reps === '')
        if (both && !(row.auto === true && row.autoReps === true)) expect(sets[i]).toEqual({ kg: kgShown, reps: Math.round(repsShown) })
        else if (typedBlank || !both) expect(sets[i]).toBeNull()
      })
    }),
  )
})
