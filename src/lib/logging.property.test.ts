import fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import type { DraftRow } from './drafts'
import { canSaveRows, hintsFor, readRows, startRows, suggestedKg, type LastLoad } from './logging'

const kg = fc.integer({ min: 1, max: 4000 }).map((quarter) => quarter / 4)
const reps = fc.integer({ min: 1, max: 999 })
const kgText = fc.tuple(kg, fc.constantFrom(',', '.')).map(([value, mark]) => String(value).replace('.', mark))

const row: fc.Arbitrary<DraftRow> = fc.oneof(
  fc.record({ kg: kgText, reps: reps.map(String) }),
  fc.constant({ kg: '', reps: '' }),
  fc.record({ kg: kgText, reps: fc.constant('') }),
  fc.record({ kg: fc.constant(''), reps: reps.map(String) }),
)
const rows = fc.array(row, { minLength: 1, maxLength: 10 })

const blank = (r: DraftRow) => r.reps === '' && r.kg === ''
const done = (r: DraftRow) => r.kg !== '' && r.reps !== ''
const half = (r: DraftRow) => !blank(r) && !done(r)

describe('reading the typed rows (PR #6, PR #21)', () => {
  test('set i is row i: a skipped set never shifts the ones after it', () => {
    fc.assert(
      fc.property(rows, (typed) => {
        const { sets } = readRows(typed)
        expect(sets).toHaveLength(typed.length)
        typed.forEach((r, i) => {
          if (done(r)) expect(sets[i]).toEqual({ kg: Number(r.kg.replace(',', '.')), reps: Number(r.reps) })
          else expect(sets[i]).toBeNull()
        })
      }),
    )
  })

  test('any mix of done and blank sets can be saved, as long as one is done', () => {
    fc.assert(
      fc.property(rows, fc.boolean(), (typed, hadSaved) => {
        const read = readRows(typed)
        const halves = typed.filter(half).length
        expect(read.half).toBe(halves)
        expect(read.complete + read.half + read.skipped).toBe(typed.length)
        expect(canSaveRows(read, hadSaved)).toBe(halves === 0 && (typed.some(done) || hadSaved))
      }),
    )
  })

  test('the volume shown is the volume saved', () => {
    fc.assert(
      fc.property(rows, (typed) => {
        const read = readRows(typed)
        const saved = read.sets.reduce((sum, set) => sum + (set === null ? 0 : set.kg * set.reps), 0)
        expect(read.total).toBeCloseTo(saved, 6)
      }),
    )
  })
})

describe('opening the log screen (PR #5)', () => {
  const saved = fc.uniqueArray(fc.record({ setIndex: fc.nat(9), kg, reps }), { selector: (set) => set.setIndex, maxLength: 10 })
  const lastLoad: fc.Arbitrary<LastLoad | undefined> = fc.option(
    fc.record({ date: fc.constant('2026-11-25'), kg: fc.array(fc.option(kg, { nil: null }), { maxLength: 10 }) }),
    { nil: undefined },
  )

  test('whatever was typed and not saved comes back exactly as typed', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 10 }), saved, fc.array(row, { maxLength: 10 }), (count, sets, draft) => {
        const start = startRows(count, sets, draft)
        expect(start).toHaveLength(count)
        for (let i = 0; i < Math.min(count, draft.length); i++) expect(start[i]).toBe(draft[i])
      }),
    )
  })

  test('with nothing typed, saved sets come back in their own row', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 10 }), saved, lastLoad, (count, sets, last) => {
        const start = startRows(count, sets, undefined)
        for (const set of sets.filter((item) => item.setIndex < count)) {
          expect(readRows([start[set.setIndex]], [hintsFor(count, last)[set.setIndex]]).sets[0]).toEqual({ kg: set.kg, reps: set.reps })
        }
      }),
    )
  })

  test('a screen opened and saved untouched changes nothing', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 10 }), saved, lastLoad, (count, sets, last) => {
        const { sets: out } = readRows(startRows(count, sets, undefined), hintsFor(count, last))
        const expected = Array.from({ length: count }, (_, i) => {
          const set = sets.find((item) => item.setIndex === i)
          return set === undefined ? null : { kg: set.kg, reps: set.reps }
        })
        expect(out).toEqual(expected)
      }),
    )
  })
})

describe("last time's weights (PR #21)", () => {
  const last = fc.record({ date: fc.constant('2026-11-25'), kg: fc.array(fc.option(kg, { nil: null }), { maxLength: 8 }) })

  test('the suggestion is a weight lifted last time, or nothing if none was', () => {
    fc.assert(
      fc.property(last, fc.nat(12), (load, i) => {
        const suggestion = suggestedKg(load, i)
        if (load.kg.every((value) => value === null)) expect(suggestion).toBeNull()
        else expect(load.kg).toContain(suggestion)
        if (i < load.kg.length && load.kg[i] !== null) expect(suggestion).toBe(load.kg[i])
      }),
    )
  })
})

describe("last time's hints (PR #46, PR #48, f98af6f)", () => {
  const lastWithReps: fc.Arbitrary<LastLoad> = fc
    .array(fc.option(fc.tuple(kg, fc.option(reps, { nil: null })), { nil: null }), { minLength: 1, maxLength: 8 })
    .map((sets) => ({ date: '2026-11-25', kg: sets.map((set) => set?.[0] ?? null), reps: sets.map((set) => set?.[1] ?? null) }))
  const edit = fc.oneof(
    fc.record({ field: fc.constant('kg' as const), value: fc.oneof(fc.constant(''), kgText) }),
    fc.record({ field: fc.constant('reps' as const), value: fc.oneof(fc.constant(''), reps.map(String)) }),
  )

  test('a row is blank while empty, and half only when a side is missing from both the typing and the hint', () => {
    fc.assert(
      fc.property(lastWithReps, fc.nat(9), fc.array(edit, { maxLength: 6 }), (last, i, edits) => {
        const hint = hintsFor(i + 1, last)[i]
        const row = edits.reduce<DraftRow>((r, e) => ({ ...r, [e.field]: e.value }), { kg: '', reps: '' })
        const read = readRows([row], [hint])
        const hasKg = row.kg !== '' || (row.reps !== '' && hint !== null)
        const hasReps = row.reps !== '' || (row.kg !== '' && hint?.reps != null)
        if (row.kg === '' && row.reps === '') expect(read.skipped).toBe(1)
        else if (hasKg && hasReps) expect(read.complete).toBe(1)
        else expect(read.half).toBe(1)
      }),
    )
  })

  test('erasing everything typed in a row never blocks saving', () => {
    fc.assert(
      fc.property(lastWithReps, fc.nat(9), fc.array(edit, { maxLength: 6 }), fc.boolean(), (last, i, edits, hadSaved) => {
        const hint = hintsFor(i + 1, last)[i]
        const row = edits.reduce<DraftRow>((r, e) => ({ ...r, [e.field]: e.value }), { kg: '', reps: '' })
        const read = readRows([{ ...row, kg: '', reps: '' }], [hint])
        expect(read.half).toBe(0)
        expect(canSaveRows(read, hadSaved)).toBe(hadSaved)
      }),
    )
  })

  test('a screen opened with hints and saved untouched saves nothing', () => {
    fc.assert(
      fc.property(lastWithReps, fc.integer({ min: 1, max: 10 }), (last, count) => {
        const { sets } = readRows(startRows(count, [], undefined), hintsFor(count, last))
        expect(sets.every((set) => set === null)).toBe(true)
      }),
    )
  })
})
