import { describe, expect, test } from 'vitest'
import { lastSetsText, readRows, startRows, suggestedKg, suggestedSet } from './logging'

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
  test('the summary lists each set done as kg × reps', () => {
    expect(lastSetsText(last)).toBe('40 kg × 10 · 42,5 kg × 8')
    expect(lastSetsText({ date: '2026-11-25', kg: [40] })).toBe('40 kg')
  })
})

describe('reps prefilled from last time', () => {
  const last = { date: '2026-11-25', kg: [40, 45], reps: [10, 8] }
  test('come in the field, like the weight', () => {
    expect(startRows(2, [], undefined, last)).toEqual([
      { kg: '40', reps: '10', auto: true, autoReps: true },
      { kg: '45', reps: '8', auto: true, autoReps: true },
    ])
  })
  test('a row nobody typed in does not count', () => {
    expect(readRows(startRows(2, [], undefined, last)).sets).toEqual([null, null])
  })
  test('typing either field makes the row count with the other one from last time', () => {
    const rows = startRows(2, [], undefined, last)
    expect(readRows([{ ...rows[0], reps: '12', autoReps: false }, { ...rows[1], kg: '50', auto: false }]).sets).toEqual([
      { kg: 40, reps: 12 },
      { kg: 50, reps: 8 },
    ])
  })
  test('clearing the weight to skip a set leaves the row blank', () => {
    const [row] = startRows(1, [], undefined, last)
    const read = readRows([{ ...row, kg: '', auto: false }])
    expect(read.sets).toEqual([null])
    expect(read.half).toBe(0)
  })
  test('without reps from the server, only the weight comes', () => {
    expect(startRows(1, [], undefined, { date: '2026-11-25', kg: [40] })).toEqual([{ kg: '40', reps: '', auto: true }])
  })
})
