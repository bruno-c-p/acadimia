import fc from 'fast-check'
import { expect, test } from 'vitest'
import type { Day } from './score'
import { summarize } from './shareCard'

const people = ['eu', 'rafa', 'duda']
const exercise = fc.record({ name: fc.constantFrom('Supino', 'Agacho', 'Remada', 'Rosca'), sets: fc.integer({ min: 1, max: 6 }) })
const day = fc.array(exercise, { minLength: 1, maxLength: 4 }).chain((exercises) => {
  const ids = exercises.map((_, i) => `ex${i}`)
  const entry = fc.record({
    userId: fc.constantFrom(...people),
    exerciseId: fc.constantFrom(...ids),
    setIndex: fc.nat(5),
    kg: fc.integer({ min: 1, max: 200 }),
    reps: fc.integer({ min: 1, max: 20 }),
  })
  return fc.uniqueArray(entry, { selector: (e) => `${e.userId}/${e.exerciseId}/${e.setIndex}`, maxLength: 20 }).map(
    (entries) =>
      ({
        group: { name: 'Grupo', solo: false },
        members: people.map((name) => ({ userId: name, nickname: name, isMe: name === 'eu', isAdmin: false })),
        exercises: exercises.map((item, i) => ({ exerciseId: ids[i], name: item.name, sets: item.sets })),
        entries: entries.filter((e) => e.setIndex < exercises[ids.indexOf(e.exerciseId)].sets),
      }) as unknown as Day,
  )
})

const COUNTED = /(\d+) (séries|série|exercícios|exercício)(?![\p{L}])/gu
const PLURAL = new Set(['séries', 'exercícios'])

test('the share card never says "1 séries" or "2 série" (PR #60)', () => {
  fc.assert(
    fc.property(day, (shared) => {
      const summary = summarize(shared, '2026-12-02')
      const texts = [
        summary.headline,
        summary.ranking.note,
        ...summary.exercises.map((line) => line.detail),
        ...summary.ranking.rows.map((row) => row.detail),
      ]
      for (const text of texts) {
        for (const [, n, word] of text.matchAll(COUNTED)) expect(PLURAL.has(word), text).toBe(Number(n) !== 1)
      }
    }),
  )
})
