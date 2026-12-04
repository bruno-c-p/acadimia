import { expect, test } from 'vitest'
import { count, longDate, shiftDay, shortDate, todayKey, upcomingDays, weekdayName, weekRange } from './date'

test('the day key is the local date', () => {
  expect(todayKey(new Date(2026, 10, 30, 23, 59))).toBe('2026-11-30')
  expect(todayKey(new Date(2026, 0, 5, 0, 0))).toBe('2026-01-05')
})

test('the week runs monday to sunday', () => {
  expect(weekRange(new Date(2026, 10, 30))).toEqual({ from: '2026-11-30', to: '2026-12-06' }) // a monday
  expect(weekRange(new Date(2026, 11, 6))).toEqual({ from: '2026-11-30', to: '2026-12-06' }) // the sunday
  expect(weekRange(new Date(2026, 11, 7))).toEqual({ from: '2026-12-07', to: '2026-12-13' })
})

test('upcoming days cross the month', () => {
  expect(upcomingDays(3, new Date(2026, 10, 30)).map((item) => item.key)).toEqual(['2026-11-30', '2026-12-01', '2026-12-02'])
})

test('stepping days crosses months and years', () => {
  expect(shiftDay('2026-12-01', -1)).toBe('2026-11-30')
  expect(shiftDay('2026-12-31', 1)).toBe('2027-01-01')
})

test('dates read in Portuguese', () => {
  expect(shortDate('2026-11-30')).toBe('seg · 30 nov')
  expect(longDate('2026-12-02')).toBe('quarta, 2 dez')
  expect(longDate('2026-12-05')).toBe('sábado, 5 dez')
  expect(weekdayName('2026-12-01')).toBe('terça')
})

test('counts pick singular or plural', () => {
  expect(count(1, 'pessoa', 'pessoas')).toBe('1 pessoa')
  expect(count(0, 'pessoa', 'pessoas')).toBe('0 pessoas')
  expect(count(3, 'pessoa', 'pessoas')).toBe('3 pessoas')
})
