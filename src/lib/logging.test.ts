import { describe, expect, test } from 'vitest'
import { nextExercise, suggestedKg } from './logging'
import type { Day } from './score'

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

describe('nextExercise', () => {
  const me = 'u1'
  const day = {
    members: [{ userId: me, nickname: 'Eu', isMe: true, isAdmin: false }],
    exercises: ['a', 'b', 'c', 'd'].map((id) => ({ exerciseId: id, name: id.toUpperCase(), sets: 3 })),
    entries: [
      { exerciseId: 'a', userId: me, setIndex: 0, kg: 10, reps: 10 },
      { exerciseId: 'd', userId: me, setIndex: 0, kg: 10, reps: 10 },
    ],
  } as unknown as Day
  test('skips exercises already logged', () => {
    expect(nextExercise(day, 'a')?.exerciseId).toBe('b')
    expect(nextExercise(day, 'c')?.exerciseId).toBe('b')
  })
  test('goes round to the top', () => {
    expect(nextExercise(day, 'd')?.exerciseId).toBe('b')
  })
  test('none left when everything else is logged', () => {
    const done = { ...day, exercises: day.exercises.filter((item) => item.exerciseId !== 'b' && item.exerciseId !== 'c') }
    expect(nextExercise(done, 'a')).toBeUndefined()
  })
})
