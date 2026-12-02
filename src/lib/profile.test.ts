import { expect, test } from 'vitest'
import { profileStats, streak, type ProfileDay } from './profile'

const day = (date: string, volume: number, position: number | null = volume > 0 ? 2 : null): ProfileDay => ({ date, volume, position, people: 3 })

test('streak counts back from the latest workout', () => {
  expect(streak([day('2026-11-28', 100), day('2026-11-29', 0), day('2026-11-30', 100), day('2026-12-01', 50)], '2026-12-02')).toBe(2)
  expect(streak([day('2026-12-01', 100), day('2026-12-02', 0)], '2026-12-02')).toBe(1) // today still open
  expect(streak([day('2026-12-01', 0), day('2026-12-02', 0)], '2026-12-02')).toBe(0)
  expect(streak([], '2026-12-02')).toBe(0)
})

test('stats sum only the days trained', () => {
  const stats = profileStats([day('2026-11-30', 1000, 1), day('2026-12-01', 0), day('2026-12-02', 1500, 3)], '2026-12-02')
  expect(stats).toMatchObject({ total: 2500, trained: 2, workouts: 3, streak: 1, wins: 1 })
  expect(stats.best?.date).toBe('2026-12-02')
})
