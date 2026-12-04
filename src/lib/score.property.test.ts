/**
 * Property tests for the scoreboard:
 * - PR #6 / #28: sets waiting on the phone show on the board as if saved,
 *   with a skipped set leaving the others in their place.
 * - PR #14: podium steps and bars follow volume, not position.
 */
import fc from 'fast-check'
import { expect, test } from 'vitest'
import { podiumHeight, rank, setsOf, shareOfLeader, sumVolumes, withPending, type Day } from './score'

const people = ['eu', 'rafa', 'duda']
const exercises = ['supino', 'agacho', 'remada']
const set = fc.record({ kg: fc.integer({ min: 1, max: 400 }), reps: fc.integer({ min: 1, max: 30 }) })

const entries = fc.uniqueArray(
  fc.record({ userId: fc.constantFrom(...people), exerciseId: fc.constantFrom(...exercises), setIndex: fc.nat(3), kg: set.map((s) => s.kg), reps: set.map((s) => s.reps) }),
  { selector: (entry) => `${entry.userId}/${entry.exerciseId}/${entry.setIndex}`, maxLength: 20 },
)
// Pending sets can name exercises no longer in the workout ("removido").
const pending = fc.dictionary(fc.constantFrom(...exercises, 'removido'), fc.array(fc.option(set, { nil: null }), { maxLength: 4 }))

function day(rows: { userId: string; exerciseId: string; setIndex: number; kg: number; reps: number }[]): Day {
  return {
    members: people.map((name) => ({ userId: name, nickname: name, isMe: name === 'eu', isAdmin: false })),
    exercises: exercises.map((id) => ({ exerciseId: id, name: id, sets: 4 })),
    entries: rows,
  } as unknown as Day
}

test('sets waiting on the phone replace mine for that exercise, set by set, and touch nothing else', () => {
  fc.assert(
    fc.property(entries, pending, (rows, waiting) => {
      const before = day(rows)
      const merged = withPending(before, waiting)
      for (const exerciseId of exercises) {
        const queued = waiting[exerciseId]
        const expected =
          queued === undefined
            ? setsOf(before, exerciseId, 'eu')
            : queued.flatMap((item, setIndex) => (item === null ? [] : [{ setIndex, ...item }]))
        expect(setsOf(merged, exerciseId, 'eu')).toEqual(expected)
        for (const other of ['rafa', 'duda']) expect(setsOf(merged, exerciseId, other)).toEqual(setsOf(before, exerciseId, other))
      }
      expect(merged.entries.some((entry) => entry.exerciseId === 'removido')).toBe(false)
    }),
  )
})

test('the board never goes backwards for others while my sets wait on the phone', () => {
  fc.assert(
    fc.property(entries, pending, (rows, waiting) => {
      const before = sumVolumes(day(rows).entries)
      const after = sumVolumes(withPending(day(rows), waiting).entries)
      for (const other of ['rafa', 'duda']) expect(after.get(other)).toBe(before.get(other))
    }),
  )
})

const volumes = fc.array(fc.integer({ min: 0, max: 100_000 }), { minLength: 1, maxLength: 12 })

test('ranking: highest volume first, ties share a place, no volume no place', () => {
  fc.assert(
    fc.property(volumes, (list) => {
      const members = list.map((_, i) => ({ userId: `u${i}`, nickname: `n${String(i).padStart(2, '0')}`, isMe: i === 0 }))
      const standings = rank(members, new Map(list.map((volume, i) => [`u${i}`, volume])))
      expect(standings).toHaveLength(list.length)
      for (let i = 1; i < standings.length; i++) expect(standings[i - 1].volume).toBeGreaterThanOrEqual(standings[i].volume)
      for (const member of standings) {
        if (member.volume <= 0) expect(member.position).toBeNull()
        else expect(member.position).toBe(1 + standings.filter((other) => other.volume > member.volume).length)
      }
    }),
  )
})

test('podium: more volume is never a shorter step, the leader is full height, all fit the floor and ceiling', () => {
  fc.assert(
    fc.property(fc.integer({ min: 0, max: 100_000 }), fc.integer({ min: 0, max: 100_000 }), fc.integer({ min: 1, max: 100_000 }), (a, b, extra) => {
      const leader = Math.max(a, b) + extra - 1
      const [low, high] = a <= b ? [a, b] : [b, a]
      expect(podiumHeight(low, leader)).toBeLessThanOrEqual(podiumHeight(high, leader))
      expect(podiumHeight(leader, leader)).toBe(140)
      for (const volume of [a, b]) {
        expect(podiumHeight(volume, leader)).toBeGreaterThanOrEqual(56)
        expect(podiumHeight(volume, leader)).toBeLessThanOrEqual(140)
        expect(shareOfLeader(volume, leader)).toBeGreaterThanOrEqual(0)
        expect(shareOfLeader(volume, leader)).toBeLessThanOrEqual(1)
      }
    }),
  )
})

test('podium: a near tie looks like a near tie, whatever the places', () => {
  // The bug: steps had fixed heights per place, so 5000 vs 4990 looked like a blowout.
  fc.assert(
    fc.property(fc.integer({ min: 1000, max: 100_000 }), fc.integer({ min: 0, max: 100 }), (leader, gapPerMille) => {
      const second = leader - Math.floor((leader * gapPerMille) / 1000) // within 10% of the leader
      const gap = podiumHeight(leader, leader) - podiumHeight(second, leader)
      expect(gap).toBeLessThanOrEqual(Math.ceil(140 * (gapPerMille / 1000)) + 1)
    }),
  )
})
