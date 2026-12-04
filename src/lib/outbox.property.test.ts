/**
 * Model-based property test for the offline queue (PR #28: sets were dropped
 * when the server answered NOT_SIGNED_IN after the phone's session ran out).
 *
 * fast-check plays random sequences of saves, flushes and server answers (ok,
 * no signal, session ran out, refused for good) and checks after every step
 * that the newest sets of each exercise are never lost: they are still on the
 * phone, or the server has them, or the server refused exactly them for good.
 * Once the server answers normally again, everything goes out.
 */
import fc from 'fast-check'
import { ConvexError } from 'convex/values'
import { expect, test, vi } from 'vitest'

type Sets = ({ kg: number; reps: number } | null)[]
type Call = { exerciseId: string; sets: Sets; resolve: (value: null) => void; reject: (error: unknown) => void }

const inflight: Call[] = []
vi.mock('./convex', () => ({
  convex: {
    mutation: (_ref: unknown, args: { exerciseId: string; sets: Sets }) =>
      new Promise((resolve, reject) => inflight.push({ ...args, resolve, reject })),
  },
}))

const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

type Answer = 'ok' | 'offline' | 'signedOut' | 'refused'
type Step = { kind: 'save'; exercise: number; undone: boolean } | { kind: 'flush' } | { kind: 'answer'; call: number; answer: Answer }

const step: fc.Arbitrary<Step> = fc.oneof(
  { arbitrary: fc.record({ kind: fc.constant('save' as const), exercise: fc.nat(2), undone: fc.boolean() }), weight: 3 },
  { arbitrary: fc.constant({ kind: 'flush' as const }), weight: 1 },
  {
    arbitrary: fc.record({
      kind: fc.constant('answer' as const),
      call: fc.nat(5),
      answer: fc.constantFrom<Answer>('ok', 'offline', 'signedOut', 'refused'),
    }),
    weight: 4,
  },
)

function answer(call: Call, how: Answer, server: Map<string, Sets>, refused: Map<string, Sets[]>) {
  if (how === 'ok') {
    server.set(call.exerciseId, call.sets)
    call.resolve(null)
  } else if (how === 'offline') call.reject(new Error('network'))
  else if (how === 'signedOut') call.reject(new ConvexError('NOT_SIGNED_IN'))
  else {
    refused.set(call.exerciseId, [...(refused.get(call.exerciseId) ?? []), call.sets])
    call.reject(new ConvexError('BAD_KG'))
  }
}

test('the newest sets of an exercise are never lost, and all go out once the server answers', async () => {
  await fc.assert(
    fc.asyncProperty(fc.array(step, { maxLength: 30 }), async (steps) => {
      inflight.length = 0
      vi.resetModules()
      const outbox = await import('./outbox')
      outbox.setOutboxOwner('u') // the server said who is signed in
      const latest = new Map<string, Sets>()
      const server = new Map<string, Sets>()
      const refused = new Map<string, Sets[]>()

      const check = () => {
        for (const [exerciseId, sets] of latest) {
          const kept = outbox.pendingSnapshot()[exerciseId]
          const safe =
            (kept !== undefined && JSON.stringify(kept) === JSON.stringify(sets)) ||
            JSON.stringify(server.get(exerciseId)) === JSON.stringify(sets) ||
            (refused.get(exerciseId) ?? []).some((item) => JSON.stringify(item) === JSON.stringify(sets))
          expect(safe, `newest sets of ${exerciseId} lost`).toBe(true)
        }
      }

      for (const [at, current] of steps.entries()) {
        if (current.kind === 'save') {
          const exerciseId = `ex${current.exercise}`
          // Every save is different, so we can tell which one the server got.
          const sets: Sets = current.undone ? [null, { kg: at + 1, reps: 8 }] : [{ kg: at + 1, reps: 10 }]
          latest.set(exerciseId, sets)
          outbox.saveSets(exerciseId, sets)
        } else if (current.kind === 'flush') outbox.flushOutbox()
        else if (inflight.length > 0) {
          const [call] = inflight.splice(current.call % inflight.length, 1)
          answer(call, current.answer, server, refused)
        }
        await settle()
        check()
      }

      // The server is reachable again and the person is signed in: everything goes out.
      for (let round = 0; round < 50 && (inflight.length > 0 || Object.keys(outbox.pendingSnapshot()).length > 0); round++) {
        while (inflight.length > 0) answer(inflight.shift()!, 'ok', server, refused)
        await settle()
        // Signed in again as the same account (a NOT_SIGNED_IN answer holds the queue until then).
        outbox.setOutboxOwner('u')
        await settle()
      }
      expect(outbox.pendingSnapshot()).toEqual({})
      check()
    }),
    { numRuns: 300 },
  )
})
