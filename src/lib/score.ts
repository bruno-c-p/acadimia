import type { FunctionReturnType } from 'convex/server'
import type { api } from '../../convex/_generated/api'
import { volumeOf } from '../../convex/volume'
import type { PendingSets } from './outbox'

export type Day = NonNullable<FunctionReturnType<typeof api.workouts.forDate>>
type Entry = Day['entries'][number]

export type Standing = { userId: string; nickname: string; isMe: boolean; volume: number; position: number | null }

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
      if (set === null) return
      entries.push({ exerciseId: exerciseId as Entry['exerciseId'], userId: me.userId, setIndex, kg: set.kg, reps: set.reps })
    })
  }
  return { ...day, entries }
}

export function rank(members: { userId: string; nickname: string; isMe: boolean }[], volumes: Map<string, number>): Standing[] {
  const sorted = members
    .map((member) => ({ ...member, volume: volumes.get(member.userId) ?? 0 }))
    .sort((a, b) => b.volume - a.volume || a.nickname.localeCompare(b.nickname))
  let position = 0
  let previous: number | null = null
  return sorted.map((member, index) => {
    if (member.volume <= 0) return { ...member, position: null }
    if (member.volume !== previous) position = index + 1
    previous = member.volume
    return { ...member, position }
  })
}

export function podiumHeight(volume: number, leader: number, min = 56, max = 140): number {
  return Math.max(min, Math.round(max * shareOfLeader(volume, leader)))
}

export function shareOfLeader(volume: number, leader: number): number {
  if (leader <= 0) return 0
  return Math.min(Math.max(volume / leader, 0), 1)
}

export function sumVolumes(entries: Entry[]): Map<string, number> {
  const sets = new Map<string, Entry[]>()
  for (const entry of entries) {
    const existing = sets.get(entry.userId)
    if (existing) existing.push(entry)
    else sets.set(entry.userId, [entry])
  }
  return new Map([...sets].map(([userId, rows]) => [userId, volumeOf(rows)]))
}

export function dayStandings(day: Day): Standing[] {
  return rank(day.members, sumVolumes(day.entries))
}

export function exerciseStandings(day: Day, exerciseId: string): Standing[] {
  return rank(day.members, sumVolumes(day.entries.filter((entry) => entry.exerciseId === exerciseId)))
}

export function mySets(day: Day, exerciseId: string): { setIndex: number; kg: number; reps: number }[] {
  return setsOf(day, exerciseId, day.members.find((member) => member.isMe)?.userId)
}

export function setsOf(day: Day, exerciseId: string, userId: string | undefined): { setIndex: number; kg: number; reps: number }[] {
  return day.entries
    .filter((entry) => entry.exerciseId === exerciseId && entry.userId === userId)
    .sort((a, b) => a.setIndex - b.setIndex)
    .map(({ setIndex, kg, reps }) => ({ setIndex, kg, reps }))
}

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

export function sameSet<T extends { kg: number; reps: number }>(sets: T[]): T | undefined {
  const [first] = sets
  return first !== undefined && sets.every((set) => set.kg === first.kg && set.reps === first.reps) ? first : undefined
}

export function initials(name: string): string {
  return name.slice(0, 2).toUpperCase()
}

export function nameList(names: string[]): string {
  if (names.length <= 1) return names.join('')
  if (names.length <= 3) return `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`
  return `${names.slice(0, 2).join(', ')} e mais ${names.length - 2}`
}
