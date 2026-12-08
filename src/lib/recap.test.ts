import { expect, test } from 'vitest'
import { recapBars, recapPeriods, shortKg } from './recap'

test('in December the year comes first, and the months end on their last day', () => {
  const { periods, initial } = recapPeriods(new Date(2026, 11, 8))
  expect(periods.map((period) => [period.label, period.from, period.to])).toEqual([
    ['Dezembro', '2026-12-01', '2026-12-31'],
    ['Novembro', '2026-11-01', '2026-11-30'],
    ['2026', '2026-01-01', '2026-12-31'],
  ])
  expect(initial).toBe('2026')
})

test('in January the year that just ended is there and chosen', () => {
  const { periods, initial } = recapPeriods(new Date(2027, 0, 3))
  expect(periods.map((period) => period.id)).toEqual(['2027-01', '2026-12', '2027', '2026'])
  expect(initial).toBe('2026')
  expect(recapPeriods(new Date(2028, 1, 10)).periods[0].to).toBe('2028-02-29')
  expect(recapPeriods(new Date(2027, 5, 10)).initial).toBe('2027-06')
})

test('the bars add the volume of each month, or of each day', () => {
  const { periods } = recapPeriods(new Date(2026, 11, 8))
  const timeline = [
    { date: '2026-11-03', volume: 100 },
    { date: '2026-12-01', volume: 50 },
    { date: '2026-12-31', volume: 25 },
  ]
  const year = recapBars(periods[2], timeline)
  expect(year).toHaveLength(12)
  expect(year[10].volume).toBe(100)
  expect(year[11].volume).toBe(75)
  const december = recapBars(periods[0], timeline.slice(1))
  expect(december).toHaveLength(31)
  expect([december[0].volume, december[30].volume]).toEqual([50, 25])
  expect(recapBars(periods[1], [])).toHaveLength(30)
})

test('big totals switch to tonnes', () => {
  expect(shortKg(12_345)).toBe('12.345 kg')
  expect(shortKg(1_234_567)).toBe('1.234,6 t')
})
