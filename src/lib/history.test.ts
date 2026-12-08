import { expect, test } from 'vitest'
import { bestOf, chartPoints, newRecord } from './history'

test('the best set is the heaviest, with more reps breaking a tie', () => {
  expect(bestOf([null, { kg: 50, reps: 8 }, { kg: 50, reps: 10 }, { kg: 45, reps: 12 }])).toEqual({ kg: 50, reps: 10 })
  expect(bestOf([null, null])).toBeNull()
})

test('a new record needs an earlier one to beat', () => {
  const previous = { kg: 60, reps: 8, date: '2026-11-01' }
  expect(newRecord([{ kg: 60, reps: 9 }], previous)).toEqual({ kg: 60, reps: 9 })
  expect(newRecord([{ kg: 62.5, reps: 3 }, { kg: 60, reps: 10 }], previous)).toEqual({ kg: 62.5, reps: 3 })
  expect(newRecord([{ kg: 60, reps: 8 }], previous)).toBeNull()
  expect(newRecord([{ kg: 55, reps: 20 }], previous)).toBeNull()
  expect(newRecord([{ kg: 100, reps: 1 }], undefined)).toBeNull()
  expect(newRecord([null], previous)).toBeNull()
})

test('chart points span the box, higher loads sit higher', () => {
  const points = chartPoints([40, 50, 45], 100, 50, 0)
  expect(points.map((point) => point.x)).toEqual([0, 50, 100])
  expect(points[1].y).toBe(0)
  expect(points[0].y).toBe(50)
  expect(points[2].y).toBe(25)
  expect(chartPoints([60], 100, 50)).toEqual([{ x: 50, y: 25 }])
  expect(chartPoints([60, 60], 100, 50, 0).map((point) => point.y)).toEqual([25, 25])
  expect(chartPoints([], 100, 50)).toEqual([])
})
