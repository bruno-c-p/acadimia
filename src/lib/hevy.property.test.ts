import fc from 'fast-check'
import { expect, test } from 'vitest'
import { checkDay } from '../../convex/imports'
import { parseHevy } from './hevy'

const HEADER = 'title,start_time,end_time,exercise_title,set_index,set_type,weight_kg,reps'
const quote = (value: string) => `"${value.replaceAll('"', '""')}"`

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'fev', 'set', 'dez']
const dateArb = fc.oneof(
  fc.constantFrom('4 Dec 2026, 07:30', '4 Dec 2026, 18:10'),
  fc.record({ day: fc.integer({ min: 1, max: 31 }), month: fc.constantFrom(...MONTHS), year: fc.constantFrom(2024, 2025, 2026) }).map(({ day, month, year }) => `${day} ${month} ${year}, 07:30`),
  fc.record({ month: fc.integer({ min: 0, max: 13 }), day: fc.integer({ min: 0, max: 32 }) }).map(({ month, day }) => `2026-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')} 07:30:00`),
)
const nameArb = fc.oneof(fc.constantFrom('Bench Press (Barbell)', 'Triceps Pushdown', 'Triceps Pressdown', 'Chest Dip', 'Triceps Dip', 'Leg Press (Machine)', 'Squat (Barbell)', 'constructor', '__proto__', 'toString'), fc.string({ maxLength: 60 }), fc.integer({ min: 0, max: 60 }).map((n) => `Custom ${n}`))
const rowArb = fc.record({
  start: dateArb,
  name: nameArb,
  type: fc.constantFrom('normal', 'warmup', 'failure', 'dropset'),
  kg: fc.oneof({ weight: 4, arbitrary: fc.integer({ min: 1, max: 300 }).map(String) }, fc.double({ min: -10, max: 1200, noNaN: true }).map(String), fc.constantFrom('', '0', '0.004', '1000.004', 'abc')),
  reps: fc.oneof({ weight: 4, arbitrary: fc.integer({ min: 1, max: 20 }).map(String) }, fc.integer({ min: -2, max: 1200 }).map(String), fc.constantFrom('', '0.4', '7.5')),
})

test('every day read from a Hevy file is one the server accepts', () => {
  fc.assert(
    fc.property(fc.array(rowArb, { maxLength: 400, size: 'max' }), (rows) => {
      const csv = [HEADER, ...rows.map((row, i) => [quote('W'), quote(row.start), quote(row.start), quote(row.name), i, row.type, row.kg, row.reps].join(','))].join('\n')
      const result = parseHevy(csv)
      for (const day of result.days) expect(() => checkDay(day)).not.toThrow()
      const dates = result.days.map((day) => day.date)
      expect(dates).toEqual([...new Set(dates)].sort())
      expect(result.sets).toBe(result.days.reduce((sum, day) => sum + day.exercises.reduce((n, exercise) => n + exercise.sets.length, 0), 0))
    }),
    { numRuns: 300 },
  )
})
