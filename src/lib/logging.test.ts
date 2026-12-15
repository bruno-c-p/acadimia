import { describe, expect, test } from 'vitest'
import { hintsFor, readRows, sameAsLast, startRows, suggestedKg, suggestedSet } from './logging'

describe('suggestedKg', () => {
  const last = { date: '2026-11-25', kg: [40, null, 45] }
  test('uses the same set from last time', () => {
    expect(suggestedKg(last, 0)).toBe(40)
    expect(suggestedKg(last, 2)).toBe(45)
  })
  test('a set left undone last time takes the set before it', () => {
    expect(suggestedKg(last, 1)).toBe(40)
  })
  test('extra sets today carry on with the last weight', () => {
    expect(suggestedKg(last, 5)).toBe(45)
  })
  test('if the first sets were undone, falls back to the first one done', () => {
    expect(suggestedKg({ date: '2026-11-25', kg: [null, 50] }, 0)).toBe(50)
  })
  test('nothing from last time, nothing suggested', () => {
    expect(suggestedKg(undefined, 0)).toBeNull()
  })
})

describe('reps from last time', () => {
  const last = { date: '2026-11-25', kg: [40, null, 42.5], reps: [10, null, 8] }
  test('come with the weight of the same set', () => {
    expect(suggestedSet(last, 0)).toEqual({ kg: 40, reps: 10 })
    expect(suggestedSet(last, 1)).toEqual({ kg: 40, reps: 10 })
    expect(suggestedSet(last, 4)).toEqual({ kg: 42.5, reps: 8 })
  })
  test('an older server without reps still suggests the weight', () => {
    expect(suggestedSet({ date: '2026-11-25', kg: [40] }, 0)).toEqual({ kg: 40, reps: null })
  })
})

describe('last time as grey hints (PR #46, #48, #49 and f98af6f, redone)', () => {
  const last = { date: '2026-11-25', kg: [40, 45], reps: [10, 8] }
  const hints = hintsFor(2, last)
  test('the fields start empty: last time is only a hint', () => {
    expect(startRows(2, [], undefined)).toEqual([
      { kg: '', reps: '' },
      { kg: '', reps: '' },
    ])
  })
  test('a row nobody typed in does not count', () => {
    expect(readRows(startRows(2, [], undefined), hints).sets).toEqual([null, null])
  })
  test('typing either field makes the row count with the other one from last time', () => {
    expect(readRows([{ kg: '', reps: '12' }, { kg: '50', reps: '' }], hints).sets).toEqual([
      { kg: 40, reps: 12 },
      { kg: 50, reps: 8 },
    ])
  })
  test('clearing what was typed leaves the row blank, never half', () => {
    const read = readRows([{ kg: '', reps: '' }], hints)
    expect(read.sets).toEqual([null])
    expect(read.half).toBe(0)
  })
  test('Igual copies last time into the row, as if typed', () => {
    expect(sameAsLast(hints[1])).toEqual({ kg: '45', reps: '8' })
    expect(sameAsLast({ kg: 42.5, reps: 8 })).toEqual({ kg: '42,5', reps: '8' })
  })
  test('without reps from the server there is nothing to repeat, and typing reps uses the weight', () => {
    const only = hintsFor(1, { date: '2026-11-25', kg: [40] })
    expect(sameAsLast(only[0])).toBeNull()
    expect(readRows([{ kg: '', reps: '9' }], only).sets).toEqual([{ kg: 40, reps: 9 }])
    expect(readRows([{ kg: '50', reps: '' }], only).half).toBe(1)
  })
})
