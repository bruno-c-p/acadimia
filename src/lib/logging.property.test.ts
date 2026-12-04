/**
 * Property tests for the log screen's rules, each tied to a bug that shipped:
 * - PR #5: typed weight and reps were lost when leaving the screen.
 * - PR #6: an exercise could not be saved with only some sets done, and
 *   skipping a set must not shift the next one.
 * - PR #21: a weight filled in from last time, with no reps, must count as a
 *   set not done instead of blocking the save.
 */
import fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import type { DraftRow } from './drafts'
import { canSaveRows, nextExercise, readRows, startRows, suggestedKg, type LastLoad } from './logging'
import type { Day } from './score'

const kg = fc.integer({ min: 1, max: 4000 }).map((quarter) => quarter / 4) // 0.25 to 1000 kg
const reps = fc.integer({ min: 1, max: 999 })
const kgText = fc.tuple(kg, fc.constantFrom(',', '.')).map(([value, mark]) => String(value).replace('.', mark))

/** A row as the person can leave it: done, blank, half typed, or last time's weight untouched. */
const row: fc.Arbitrary<DraftRow> = fc.oneof(
  fc.record({ kg: kgText, reps: reps.map(String) }),
  fc.constant({ kg: '', reps: '' }),
  fc.record({ kg: kgText, reps: fc.constant('') }),
  fc.record({ kg: fc.constant(''), reps: reps.map(String) }),
  fc.record({ kg: kgText, reps: fc.constant(''), auto: fc.constant(true) }),
  fc.record({ kg: kgText, reps: reps.map(String), auto: fc.constant(true) }),
)
const rows = fc.array(row, { minLength: 1, maxLength: 10 })

const blank = (r: DraftRow) => r.reps === '' && (r.kg === '' || r.auto === true)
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

  test("last time's weight left untouched never blocks saving", () => {
    const autoOnly = fc.record({ kg: kgText, reps: fc.constant(''), auto: fc.constant(true as const) })
    fc.assert(
      fc.property(fc.array(fc.oneof(autoOnly, fc.record({ kg: kgText, reps: reps.map(String) })), { minLength: 1 }), (typed) => {
        const read = readRows(typed)
        expect(read.half).toBe(0)
        expect(read.sets.filter((set) => set !== null)).toHaveLength(typed.filter((r) => r.reps !== '').length)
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
      fc.property(fc.integer({ min: 1, max: 10 }), saved, fc.array(row, { maxLength: 10 }), lastLoad, (count, sets, draft, last) => {
        const start = startRows(count, sets, draft, last)
        expect(start).toHaveLength(count)
        for (let i = 0; i < Math.min(count, draft.length); i++) expect(start[i]).toBe(draft[i])
      }),
    )
  })

  test('with nothing typed, saved sets come back in their own row', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 10 }), saved, lastLoad, (count, sets, last) => {
        const start = startRows(count, sets, undefined, last)
        for (const set of sets.filter((item) => item.setIndex < count)) {
          expect(readRows([start[set.setIndex]]).sets[0]).toEqual({ kg: set.kg, reps: set.reps })
        }
      }),
    )
  })

  test('a screen opened and saved untouched changes nothing', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 10 }), saved, lastLoad, (count, sets, last) => {
        const { sets: out } = readRows(startRows(count, sets, undefined, last))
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

describe('the next exercise after saving (PR #21)', () => {
  const me = 'eu'
  const dayArb = fc.integer({ min: 1, max: 8 }).chain((count) =>
    fc.tuple(fc.constant(count), fc.subarray(Array.from({ length: count }, (_, i) => i)), fc.nat(count - 1)),
  )

  test('is never the current one nor one already logged, and is missing only when all are done', () => {
    fc.assert(
      fc.property(dayArb, ([count, logged, current]) => {
        const day = {
          members: [{ userId: me, nickname: 'Eu', isMe: true, isAdmin: false }],
          exercises: Array.from({ length: count }, (_, i) => ({ exerciseId: `e${i}`, name: `E${i}`, sets: 3 })),
          entries: logged.map((i) => ({ exerciseId: `e${i}`, userId: me, setIndex: 0, kg: 10, reps: 10 })),
        } as unknown as Day
        const next = nextExercise(day, `e${current}`)
        const others = Array.from({ length: count }, (_, i) => i).filter((i) => i !== current && !logged.includes(i))
        if (others.length === 0) expect(next).toBeUndefined()
        else {
          const at = Number(next!.exerciseId.slice(1))
          expect(others).toContain(at)
          // The first such one going down and round to the top.
          const order = others.map((i) => (i - current + count) % count)
          expect((at - current + count) % count).toBe(Math.min(...order))
        }
      }),
    )
  })
})
