import { mySets, type Day } from './score'

/** Weights of each set the last time this exercise came up (null: set left undone). */
export type LastLoad = { date: string; kg: (number | null)[] }

/**
 * The weight to suggest for set `i`: that set's weight last time, else the
 * closest earlier set's, else the first set done. Today can have more sets
 * than last time, and those carry on with the last weight used.
 */
export function suggestedKg(last: LastLoad | undefined, i: number): number | null {
  if (last === undefined) return null
  for (let at = Math.min(i, last.kg.length - 1); at >= 0; at--) {
    const kg = last.kg[at]
    if (kg != null) return kg
  }
  return last.kg.find((kg) => kg != null) ?? null
}

export function kgText(kg: number): string {
  return String(kg).replace('.', ',')
}

/**
 * The next exercise to log after this one: the first one after it, going
 * round to the top, that has no sets of mine yet. None when all are done.
 */
export function nextExercise(day: Day, exerciseId: string) {
  const index = day.exercises.findIndex((item) => item.exerciseId === exerciseId)
  for (let step = 1; step < day.exercises.length; step++) {
    const candidate = day.exercises[(index + step) % day.exercises.length]
    if (mySets(day, candidate.exerciseId).length === 0) return candidate
  }
  return undefined
}
