import fc from 'fast-check'
import { expect, test } from 'vitest'
import { checkSet } from '../../convex/lib'
import { canSaveRows, readRows, type LastSet } from './logging'

// What the inputs let through: kg keeps digits, comma and dot; reps keeps digits; both at most 6 characters.
const kgText = fc.stringMatching(/^[0-9.,]{0,6}$/)
const repsText = fc.stringMatching(/^[0-9]{0,6}$/)
const hint: fc.Arbitrary<LastSet | null> = fc.option(fc.record({ kg: fc.integer({ min: 1, max: 4000 }).map((q) => q / 4), reps: fc.option(fc.integer({ min: 1, max: 999 })) }))

test('whatever the log screen lets you save, the server accepts', () => {
  fc.assert(
    fc.property(fc.array(fc.tuple(fc.record({ kg: kgText, reps: repsText }), hint), { minLength: 1, maxLength: 10 }), fc.boolean(), (rows, hadSaved) => {
      const read = readRows(rows.map(([row]) => row), rows.map(([, h]) => h))
      if (!canSaveRows(read, hadSaved)) return
      for (const set of read.sets) if (set !== null) expect(() => checkSet(set)).not.toThrow()
    }),
    { numRuns: 2000 },
  )
})
