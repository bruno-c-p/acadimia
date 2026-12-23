import fc from 'fast-check'
import { expect, test } from 'vitest'
import { dayKind, firstTrained, monthGrid, monthOf, monthTotals, pickIn, shiftMonth } from './calendar'
import { monthTitle } from './date'
import type { ProfileDay } from './profile'

const day = (date: string, volume: number, position: number | null = volume > 0 ? 2 : null): ProfileDay => ({ date, volume, position, people: 3 })
const TODAY = '2026-12-23'

test('the month starts on the right weekday, with the week starting on Monday', () => {
  expect(monthGrid('2026-12')).toMatchObject({ blanks: 1, rows: 5 })
  expect(monthGrid('2026-11')).toMatchObject({ blanks: 6, rows: 6 })
  expect(monthGrid('2027-02')).toMatchObject({ blanks: 0, rows: 4 })
  expect(monthGrid('2028-02').dates.at(-1)).toBe('2028-02-29')
})

test('every date of the month sits under its own weekday', () => {
  fc.assert(
    fc.property(fc.integer({ min: 2020, max: 2040 }), fc.integer({ min: 1, max: 12 }), (year, at) => {
      const month = `${year}-${String(at).padStart(2, '0')}`
      const { blanks, dates, rows } = monthGrid(month)
      dates.forEach((date, i) => {
        expect(monthOf(date)).toBe(month)
        expect((new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7).toBe((blanks + i) % 7)
      })
      expect(rows * 7).toBeGreaterThanOrEqual(blanks + dates.length)
      expect((rows - 1) * 7).toBeLessThan(blanks + dates.length)
    }),
  )
})

test('going forward and back lands on the same month, across years too', () => {
  expect(shiftMonth('2026-12', 1)).toBe('2027-01')
  expect(shiftMonth('2026-01', -1)).toBe('2025-12')
  fc.assert(
    fc.property(fc.integer({ min: 1, max: 12 }), fc.integer({ min: -40, max: 40 }), (at, offset) => {
      const month = `2026-${String(at).padStart(2, '0')}`
      expect(shiftMonth(shiftMonth(month, offset), -offset)).toBe(month)
    }),
  )
})

test('only a workout the person skipped after starting counts as missed', () => {
  const days = [day('2026-12-01', 0), day('2026-12-02', 900, 1), day('2026-12-03', 0), day('2026-12-04', 800, 2), day(TODAY, 0)]
  const since = firstTrained(days)
  expect(days.map((item) => dayKind(item, TODAY, since))).toEqual(['before', 'first', 'missed', 'trained', 'open'])
  expect(dayKind(undefined, TODAY, since)).toBe('rest')
  expect(dayKind(day('2026-12-01', 0), TODAY, null)).toBe('before')
})

test('the month opens on the last day trained, or on the last workout when there is none', () => {
  const days = [day('2026-11-28', 0), day('2026-11-30', 0), day('2026-12-21', 900), day('2026-12-22', 0), day(TODAY, 0)]
  expect(pickIn(days, '2026-12')).toBe('2026-12-21')
  expect(pickIn(days, '2026-11')).toBe('2026-11-30')
  expect(pickIn(days, '2026-10')).toBeNull()
})

test("the month's totals leave out workouts from before the person joined in", () => {
  const days = [day('2026-12-01', 0), day('2026-12-02', 900.1, 1), day('2026-12-03', 0), day('2026-12-04', 800.2)]
  expect(monthTotals(days, '2026-12')).toEqual({ trained: 2, workouts: 3, volume: 1700.3 })
  expect(monthTotals(days, '2026-11')).toEqual({ trained: 0, workouts: 0, volume: 0 })
  expect(monthTotals([day('2026-12-01', 0)], '2026-12')).toEqual({ trained: 0, workouts: 0, volume: 0 })
})

test('the year only shows up in the month title when it is not the current one', () => {
  expect(monthTitle('2026-11', TODAY)).toBe('Novembro')
  expect(monthTitle('2025-12', TODAY)).toBe('Dezembro 2025')
})
