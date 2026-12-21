import fc from 'fast-check'
import { expect, test } from 'vitest'
import { volumeOf } from '../../convex/volume'
import { readRows } from './logging'
import { sumVolumes } from './score'

const thousandths = fc.integer({ min: 1, max: 500_000 })
const set = fc.record({ thousandths, reps: fc.integer({ min: 1, max: 50 }) })
const sets = fc.array(set, { minLength: 1, maxLength: 8 })
const kgOf = (n: number) => n / 1000

function exact(list: { thousandths: number; reps: number }[]): number {
  const total = list.reduce((sum, item) => sum + BigInt(item.thousandths) * BigInt(item.reps), 0n)
  return Number((total + 5n) / 10n) / 100
}

const shuffled = <T,>(list: T[]) =>
  fc.shuffledSubarray(list, { minLength: list.length, maxLength: list.length })

test('the same sets in any order give the same volume, rounded once from the exact sum (PR #68)', () => {
  fc.assert(
    fc.property(sets.chain((list) => fc.tuple(fc.constant(list), shuffled(list))), ([list, other]) => {
      const plain = list.map((item) => ({ kg: kgOf(item.thousandths), reps: item.reps }))
      const reordered = other.map((item) => ({ kg: kgOf(item.thousandths), reps: item.reps }))
      expect(volumeOf(plain)).toBe(exact(list))
      expect(volumeOf(reordered)).toBe(volumeOf(plain))
    }),
  )
})

test('two people who lift the same sets in different orders tie on the entry screen and on the day (PR #68)', () => {
  fc.assert(
    fc.property(sets.chain((list) => fc.tuple(fc.constant(list), shuffled(list))), ([list, other]) => {
      const typed = (items: typeof list) => readRows(items.map((item) => ({ kg: String(kgOf(item.thousandths)).replace('.', ','), reps: String(item.reps) }))).total
      expect(typed(list)).toBe(typed(other))
      const entries = [
        ...list.map((item, setIndex) => ({ userId: 'ana', exerciseId: 'e', setIndex, kg: kgOf(item.thousandths), reps: item.reps })),
        ...other.map((item, setIndex) => ({ userId: 'bia', exerciseId: 'e', setIndex, kg: kgOf(item.thousandths), reps: item.reps })),
      ]
      const day = sumVolumes(entries as Parameters<typeof sumVolumes>[0])
      expect(day.get('ana')).toBe(day.get('bia'))
      expect(day.get('ana')).toBe(typed(list))
    }),
  )
})
