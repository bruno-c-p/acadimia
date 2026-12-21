import fc from 'fast-check'
import { expect, test } from 'vitest'
import { cleanVolume, volumeOf } from '../../convex/volume'

// The weight as the person typed it: the shortest decimal that reads back as the same double.
function asFraction(kg: number): [bigint, bigint] {
  const [amount, exponent = '0'] = String(kg).split('e')
  const [whole, fraction = ''] = amount.split('.')
  const shift = Number(exponent) - fraction.length
  const digits = BigInt(whole + fraction)
  return shift >= 0 ? [digits * 10n ** BigInt(shift), 1n] : [digits, 10n ** BigInt(-shift)]
}

// Exact sum of kg x reps in rationals, rounded half up to the hundredth.
function exactVolume(sets: { kg: number; reps: number }[]): number {
  let num = 0n
  let den = 1n
  for (const set of sets) {
    const [n, d] = asFraction(set.kg)
    num = num * d + n * BigInt(set.reps) * den
    den *= d
  }
  return Number((num * 200n + den) / (den * 2n)) / 100
}

const kg = fc.oneof(
  fc.integer({ min: 1, max: 4000 }).map((quarters) => quarters / 4),
  fc.integer({ min: 1, max: 100_000 }).map((cents) => cents / 100),
  fc.double({ min: 0.0001, max: 1000, noNaN: true }),
  fc.constantFrom(0.1, 0.2, 33.3, 99.9, 20.125, 1e-7, 1.5e-7, 1e21),
)
const sets = fc.array(fc.record({ kg, reps: fc.integer({ min: 0, max: 999 }) }), { maxLength: 40 })

test('a volume is the exact sum of the weights as typed times the reps, rounded once to the hundredth', () => {
  fc.assert(
    fc.property(sets, (list) => {
      expect(volumeOf(list)).toBe(exactVolume(list))
      expect(cleanVolume(volumeOf(list))).toBe(volumeOf(list))
    }),
    { numRuns: 5000 },
  )
})

test('the order of the sets never changes a volume', () => {
  fc.assert(
    fc.property(
      sets.chain((list) => fc.tuple(fc.constant(list), fc.shuffledSubarray(list, { minLength: list.length }))),
      ([list, shuffled]) => {
        expect(volumeOf(shuffled)).toBe(volumeOf(list))
      },
    ),
  )
})

// Day volumes are stored rounded to the hundredth, then added up as plain numbers for
// the week, the year and all time. Rounding that sum gives the exact total, in any
// order, while (rows) x (total kg) stays under about 4.5e13.
test('adding up day volumes and rounding gives the exact total in any order, at once or one day at a time', () => {
  fc.assert(
    fc.property(fc.array(fc.integer({ min: 1, max: 100_000_000 }), { maxLength: 3000 }), (cents) => {
      const days = cents.map((n) => n / 100)
      const exact = cents.reduce((a, b) => a + b, 0) / 100
      expect(cleanVolume(days.reduce((a, b) => a + b, 0))).toBe(exact)
      expect(cleanVolume([...days].reverse().reduce((a, b) => a + b, 0))).toBe(exact)
      let running = 0
      for (const day of days) running = cleanVolume(running + (day - 0))
      expect(running).toBe(exact)
    }),
    { numRuns: 300 },
  )
})
