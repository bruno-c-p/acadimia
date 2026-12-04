import type { FunctionReturnType } from 'convex/server'
import type { api } from '../../convex/_generated/api'
import { cleanVolume } from '../../convex/volume'
import type { PendingSets } from './outbox'

/** The day's workout as the backend returns it (never null here). */
export type Day = NonNullable<FunctionReturnType<typeof api.workouts.forDate>>
type Entry = Day['entries'][number]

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
      if (set === null) return // a set left undone is not stored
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

/**
 * How tall a podium step is, in px: the leader gets the full height and
 * everyone else gets the same share of it as their share of the leader's
 * volume (half the kg, half the height). Never shorter than `min`, so the
 * position and kg still fit inside.
 */
export function podiumHeight(volume: number, leader: number, min = 56, max = 140): number {
  return Math.max(min, Math.round(max * shareOfLeader(volume, leader)))
}

/** Share of the leader's volume, 0 to 1, for bars drawn against the leader. */
export function shareOfLeader(volume: number, leader: number): number {
  if (leader <= 0) return 0
  return Math.min(Math.max(volume / leader, 0), 1)
}

export function sumVolumes(entries: Entry[]): Map<string, number> {
  const volumes = new Map<string, number>()
  for (const entry of entries) {
    volumes.set(entry.userId, (volumes.get(entry.userId) ?? 0) + entry.kg * entry.reps)
  }
  for (const [userId, volume] of volumes) volumes.set(userId, cleanVolume(volume))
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

/** The signed-in member's logged sets for one exercise, in order. Sets left undone are absent. */
export function mySets(day: Day, exerciseId: string): { setIndex: number; kg: number; reps: number }[] {
  return setsOf(day, exerciseId, day.members.find((member) => member.isMe)?.userId)
}

/** One member's logged sets for one exercise, in order. Sets left undone are absent. */
export function setsOf(day: Day, exerciseId: string, userId: string | undefined): { setIndex: number; kg: number; reps: number }[] {
  return day.entries
    .filter((entry) => entry.exerciseId === exerciseId && entry.userId === userId)
    .sort((a, b) => a.setIndex - b.setIndex)
    .map(({ setIndex, kg, reps }) => ({ setIndex, kg, reps }))
}

/** How many of the day's exercises each member has logged. */
export function exercisesDone(day: Day): Map<string, number> {
  const seen = new Set<string>()
  const done = new Map<string, number>()
  for (const entry of day.entries) {
    const key = `${entry.userId}/${entry.exerciseId}`
    if (seen.has(key)) continue
    seen.add(key)
    done.set(entry.userId, (done.get(entry.userId) ?? 0) + 1)
  }
  return done
}

/** "Caio", "Caio e Tito", "Caio, Tito e mais 2". */
/** The one weight and reps every set shares, or undefined when they differ or there are none. */
export function sameSet<T extends { kg: number; reps: number }>(sets: T[]): T | undefined {
  const [first] = sets
  return first !== undefined && sets.every((set) => set.kg === first.kg && set.reps === first.reps) ? first : undefined
}

/** First two letters of a name, for the round badges. */
export function initials(name: string): string {
  return name.slice(0, 2).toUpperCase()
}

export function nameList(names: string[]): string {
  if (names.length <= 1) return names.join('')
  if (names.length <= 3) return `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`
  return `${names.slice(0, 2).join(', ')} e mais ${names.length - 2}`
}
