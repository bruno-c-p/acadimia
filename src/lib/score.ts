import type { FunctionReturnType } from 'convex/server'
import type { api } from '../../convex/_generated/api'
import type { PendingSets } from './outbox'

/** The day's workout as the backend returns it (never null here). */
export type Day = NonNullable<FunctionReturnType<typeof api.workouts.forDate>>
export type Entry = Day['entries'][number]

export type Standing = { userId: string; nickname: string; isMe: boolean; volume: number; position: number | null }

/**
 * Shows sets that are saved on this phone but not yet on the server as if
 * they were already there, so the scoreboard never goes backwards offline.
 */
export function withPending(day: Day, pending: PendingSets): Day {
  const me = day.members.find((member) => member.isMe)
  if (me === undefined) return day
  const exerciseIds = new Set(day.exercises.map((exercise) => exercise.exerciseId as string))
  const waiting = Object.entries(pending).filter(([exerciseId]) => exerciseIds.has(exerciseId))
  if (waiting.length === 0) return day

  const waitingIds = new Set(waiting.map(([exerciseId]) => exerciseId))
  const entries = day.entries.filter((entry) => !(entry.userId === me.userId && waitingIds.has(entry.exerciseId)))
  for (const [exerciseId, sets] of waiting) {
    sets.forEach((set, setIndex) => {
      entries.push({ exerciseId: exerciseId as Entry['exerciseId'], userId: me.userId, setIndex, kg: set.kg, reps: set.reps })
    })
  }
  return { ...day, entries }
}

/** Ranks members by volume, highest first. Members with no volume get no position. */
export function rank(members: { userId: string; nickname: string; isMe: boolean }[], volumes: Map<string, number>): Standing[] {
  const sorted = members
    .map((member) => ({ ...member, volume: volumes.get(member.userId) ?? 0 }))
    .sort((a, b) => b.volume - a.volume || a.nickname.localeCompare(b.nickname))
  let position = 0
  let previous: number | null = null
  return sorted.map((member, index) => {
    if (member.volume <= 0) return { ...member, position: null }
    if (member.volume !== previous) position = index + 1 // ties share a position
    previous = member.volume
    return { ...member, position }
  })
}

export function sumVolumes(entries: Entry[]): Map<string, number> {
  const volumes = new Map<string, number>()
  for (const entry of entries) {
    volumes.set(entry.userId, (volumes.get(entry.userId) ?? 0) + entry.kg * entry.reps)
  }
  return volumes
}

/** Ranking of the whole day: every exercise, every set. */
export function dayStandings(day: Day): Standing[] {
  return rank(day.members, sumVolumes(day.entries))
}

/** Ranking of a single exercise. */
export function exerciseStandings(day: Day, exerciseId: string): Standing[] {
  return rank(day.members, sumVolumes(day.entries.filter((entry) => entry.exerciseId === exerciseId)))
}

/** The signed-in member's sets for one exercise, in order. */
export function mySets(day: Day, exerciseId: string): { kg: number; reps: number }[] {
  const me = day.members.find((member) => member.isMe)
  return day.entries
    .filter((entry) => entry.exerciseId === exerciseId && entry.userId === me?.userId)
    .sort((a, b) => a.setIndex - b.setIndex)
    .map(({ kg, reps }) => ({ kg, reps }))
}
