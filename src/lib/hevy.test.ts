import { describe, expect, test } from 'vitest'
import { exerciseName, hevyDate, parseCsv, parseHevy } from './hevy'

const HEADER = '"title","start_time","end_time","description","exercise_title","superset_id","exercise_notes","set_index","set_type","weight_kg","reps","distance_km","duration_seconds","rpe"'
const row = (title: string, start: string, exercise: string, index: number, type: string, kg: number | string, reps: number | string) =>
  `"${title}","${start}","${start}","","${exercise}",,"",${index},"${type}",${kg},${reps},,,`

describe('parseHevy', () => {
  test('one day per date, oldest first, names translated, warm-ups and bodyweight left out', () => {
    const csv = [
      HEADER,
      row('PERNA', '4 Dec 2026, 07:47', 'Leg Press (Machine)', 0, 'warmup', 60, 12),
      row('PERNA', '4 Dec 2026, 07:47', 'Leg Press (Machine)', 1, 'normal', 120, 10),
      row('PERNA', '4 Dec 2026, 07:47', 'Leg Press (Machine)', 2, 'failure', 120, 12),
      row('BRACO', '2 Dec 2026, 07:30', 'Seated Dip Machine', 0, 'failure', 0, 20),
      row('BRACO', '2 Dec 2026, 07:30', 'Some New Exercise', 0, 'normal', 22.5, 10),
    ].join('\n')
    const result = parseHevy(csv)
    expect(result.days).toEqual([
      { date: '2026-12-02', exercises: [{ name: 'Some New Exercise', sets: [{ kg: 22.5, reps: 10 }] }] },
      { date: '2026-12-04', exercises: [{ name: 'Leg press', sets: [{ kg: 120, reps: 10 }, { kg: 120, reps: 12 }] }] },
    ])
    expect(result).toMatchObject({ workouts: 2, sets: 3, skipped: { warmup: 1, noWeight: 1, extra: 0 } })
  })

  test('two workouts on one day become one, in the order they happened', () => {
    const csv = [
      HEADER,
      row('Costas', '8 Apr 2025, 06:28', 'T Bar Row', 0, 'normal', 40, 10),
      row('Peito', '8 Apr 2025, 06:24', 'Chest Fly (Machine)', 0, 'normal', 50, 12),
    ].join('\r\n')
    const { days, workouts } = parseHevy(csv)
    expect(workouts).toBe(2)
    expect(days).toHaveLength(1)
    expect(days[0].exercises.map((e) => e.name)).toEqual(['Crucifixo (máquina)', 'Remada cavalinho'])
  })

  test('pounds become kg, and sets past 10 are counted out', () => {
    const header = HEADER.replace('weight_kg', 'weight_lbs')
    const rows = Array.from({ length: 12 }, (_, i) => row('A', '1 Jan 2026, 10:00', 'Squat (Barbell)', i, 'normal', 100, 5))
    const result = parseHevy([header, ...rows].join('\n'))
    expect(result.days[0].exercises[0].sets).toHaveLength(10)
    expect(result.days[0].exercises[0].sets[0]).toEqual({ kg: 45.36, reps: 5 })
    expect(result.skipped.extra).toBe(2)
  })

  test('a file that is not the workout export is refused', () => {
    expect(() => parseHevy('"date","weight_kg"\n"19 Nov 2026, 00:00",100')).toThrow('NOT_HEVY')
  })
})

test('dates in English, Portuguese or ISO', () => {
  expect(hevyDate('4 Dec 2026, 07:47')).toBe('2026-12-04')
  expect(hevyDate('15 fev 2026, 18:00')).toBe('2026-02-15')
  expect(hevyDate('2026-03-09T10:00:00Z')).toBe('2026-03-09')
  expect(hevyDate('ontem')).toBeNull()
})

test('csv fields with commas, quotes and line breaks', () => {
  expect(parseCsv('a,"b, c","d ""e""","f\ng"\n1,2,3,4\n')).toEqual([['a', 'b, c', 'd "e"', 'f\ng'], ['1', '2', '3', '4']])
})

test('names are translated or kept, never longer than 40', () => {
  expect(exerciseName('Triceps Rope Pushdown')).toBe('Tríceps corda')
  expect(exerciseName('  Face   Pull ')).toBe('Face pull')
  expect(exerciseName('x'.repeat(60))).toHaveLength(40)
})
