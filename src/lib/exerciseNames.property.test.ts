import fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import { suggestNames } from './exerciseNames'
import { exerciseKey as nameKey } from '../../convex/volume'

const word = fc.constantFrom('supino', 'reto', 'inclinado', 'rosca', 'direta', 'elevação', 'lateral', 'remada', 'curvada', 'agachamento', 'livre', 'halter', 'sup', 're')
const name = fc.array(word, { minLength: 1, maxLength: 3 }).map((words) => words.join(' '))
const restyled = (text: string) =>
  fc.tuple(fc.boolean(), fc.boolean(), fc.constantFrom(' ', '  ')).map(([upper, plain, gap]) => {
    const cased = upper ? text.toUpperCase() : text
    const accents = plain ? cased.normalize('NFD').replace(/[̀-ͯ]/g, '') : cased
    return `${gap}${accents.split(' ').join(gap)}${gap}`
  })
const names = fc.array(name, { maxLength: 12 })
const limit = fc.integer({ min: 1, max: 6 })

describe('suggesting exercise names (PR #42)', () => {
  test('a name equal to what was typed never hides the longer names that start with it', () => {
    fc.assert(
      fc.property(name, names, fc.nat(12), limit, (typed, used, at, max) => {
        const before = suggestNames(typed, used, max)
        const withExact = [...used.slice(0, at), typed, ...used.slice(at)]
        expect(suggestNames(typed, withExact, max)).toEqual(before)
      }),
    )
  })

  test('the typed name itself is never suggested back', () => {
    fc.assert(
      fc.property(name, names, limit, (typed, used, max) => {
        for (const suggestion of suggestNames(typed, used, max)) expect(nameKey(suggestion)).not.toBe(nameKey(typed))
      }),
    )
  })

  test('every suggestion has a word starting with each word typed, and names that start with it come first', () => {
    fc.assert(
      fc.property(fc.array(word, { minLength: 1, maxLength: 2 }).map((w) => w.join(' ')), names, limit, (typed, used, max) => {
        const query = nameKey(typed)
        const out = suggestNames(typed, used, max)
        expect(out.length).toBeLessThanOrEqual(max)
        for (const suggestion of out) {
          const words = nameKey(suggestion).split(' ')
          for (const token of query.split(' ')) expect(words.some((w) => w.startsWith(token))).toBe(true)
        }
        const starts = out.map((s) => nameKey(s).startsWith(query))
        expect(starts).toEqual([...starts].sort((a, b) => Number(b) - Number(a)))
        const longer = used.filter((n) => nameKey(n) !== query && nameKey(n).startsWith(query))
        expect(out.slice(0, longer.length)).toEqual(longer.slice(0, max))
      }),
    )
  })

  test('case, accents and extra spaces in what was typed change nothing', () => {
    fc.assert(
      fc.property(
        name.chain((typed) => fc.tuple(fc.constant(typed), restyled(typed))),
        names,
        limit,
        ([typed, variant], used, max) => {
          expect(suggestNames(variant, used, max)).toEqual(suggestNames(typed, used, max))
        },
      ),
    )
  })
})
