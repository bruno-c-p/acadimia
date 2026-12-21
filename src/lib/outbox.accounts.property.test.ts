import { setImmediate as settle } from 'node:timers/promises'
import fc from 'fast-check'
import { ConvexError } from 'convex/values'
import { expect, test, vi } from 'vitest'

type Sets = ({ kg: number; reps: number } | null)[]
type Call = { exerciseId: string; sets: Sets; as: string | null; resolve: (value: null) => void; reject: (error: unknown) => void }

const inflight: Call[] = []
let signedIn: string | null = null
vi.mock('./convex', () => ({
  convex: {
    mutation: (_ref: unknown, args: { exerciseId: string; sets: Sets }) =>
      new Promise((resolve, reject) => inflight.push({ ...args, as: signedIn, resolve, reject })),
  },
}))

const ACCOUNTS = ['ana', 'bia']
type Answer = 'ok' | 'offline' | 'signedOut' | 'refused'
type Step =
  | { kind: 'save'; exercise: number }
  | { kind: 'signOut' }
  | { kind: 'signIn'; account: number }
  | { kind: 'flush' }
  | { kind: 'answer'; call: number; answer: Answer }

const step: fc.Arbitrary<Step> = fc.oneof(
  { arbitrary: fc.record({ kind: fc.constant('save' as const), exercise: fc.nat(1) }), weight: 3 },
  { arbitrary: fc.constant({ kind: 'signOut' as const }), weight: 2 },
  { arbitrary: fc.record({ kind: fc.constant('signIn' as const), account: fc.nat(1) }), weight: 3 },
  { arbitrary: fc.constant({ kind: 'flush' as const }), weight: 1 },
  {
    arbitrary: fc.record({ kind: fc.constant('answer' as const), call: fc.nat(5), answer: fc.constantFrom<Answer>('ok', 'offline', 'signedOut', 'refused') }),
    weight: 5,
  },
)

const id = (sets: Sets) => JSON.stringify(sets)

test('signing out and in on a shared phone: sets go out once, only for their owner, and are never lost (PR #58)', async () => {
  await fc.assert(
    fc.asyncProperty(fc.array(step, { maxLength: 25 }), async (steps) => {
      const storage = new Map<string, string>()
      vi.stubGlobal('localStorage', {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => void storage.set(key, String(value)),
        removeItem: (key: string) => void storage.delete(key),
      })
      inflight.length = 0
      signedIn = null
      vi.resetModules()
      const outbox = await import('./outbox')
      const drafts = await import('./drafts')

      const savedBy = new Map<string, string>()
      const accepted = new Set<string>()
      const server = new Map<string, string>()
      const newest = new Map<string, { owner: string; exerciseId: string; sets: Sets }>()
      const resolved = new Set<string>()

      const parked = (owner: string): Record<string, Sets> => JSON.parse(storage.get(`acadimia.outbox.parked.${owner}`) ?? '{}')
      const kept = (owner: string, exerciseId: string, sets: Sets) =>
        (signedIn === owner && id(outbox.pendingSnapshot()[exerciseId] ?? null) === id(sets)) || id(parked(owner)[exerciseId] ?? null) === id(sets)

      const check = () => {
        for (const { owner, exerciseId, sets } of newest.values()) {
          if (resolved.has(id(sets)) || server.get(`${owner}:${exerciseId}`) === id(sets)) continue
          expect(kept(owner, exerciseId, sets), `${owner}'s newest sets for ${exerciseId} were lost`).toBe(true)
        }
      }

      for (const [at, current] of steps.entries()) {
        if (current.kind === 'save') {
          if (signedIn === null) continue
          const exerciseId = `ex${current.exercise}`
          const sets: Sets = [{ kg: at + 1, reps: 10 }]
          savedBy.set(id(sets), signedIn)
          newest.set(`${signedIn}:${exerciseId}`, { owner: signedIn, exerciseId, sets })
          drafts.clearDraft(signedIn, exerciseId)
          outbox.saveSets(exerciseId, sets)
        } else if (current.kind === 'signOut') {
          if (signedIn === null) continue
          signedIn = null
          outbox.parkOutbox()
          drafts.clearDrafts()
        } else if (current.kind === 'signIn') {
          if (signedIn !== null) {
            outbox.parkOutbox()
            drafts.clearDrafts()
          }
          signedIn = ACCOUNTS[current.account]
          outbox.setOutboxOwner(signedIn)
        } else if (current.kind === 'flush') outbox.flushOutbox()
        else if (inflight.length > 0) {
          const [call] = inflight.splice(current.call % inflight.length, 1)
          if (current.answer === 'ok') {
            accepted.add(id(call.sets))
            server.set(`${call.as}:${call.exerciseId}`, id(call.sets))
            call.resolve(null)
          } else if (current.answer === 'offline') call.reject(new Error('network'))
          else if (current.answer === 'signedOut') call.reject(new ConvexError('NOT_SIGNED_IN'))
          else {
            call.reject(new ConvexError('BAD_KG'))
            await settle()
            const owner = savedBy.get(id(call.sets))!
            const stillQueued = kept(owner, call.exerciseId, call.sets)
            const draft = signedIn === owner ? drafts.loadDraft(owner, call.exerciseId) : undefined
            const asDraft = draft !== undefined && draft[0]?.kg === String(call.sets[0]!.kg)
            const superseded = newest.get(`${owner}:${call.exerciseId}`)?.sets !== undefined && id(newest.get(`${owner}:${call.exerciseId}`)!.sets) !== id(call.sets)
            expect(stillQueued || asDraft || superseded, `refused sets of ${owner} vanished`).toBe(true)
            if (!stillQueued) resolved.add(id(call.sets))
          }
        }
        await settle()
        for (const call of inflight) {
          expect(call.as, 'sent while signed out').not.toBeNull()
          expect(savedBy.get(id(call.sets)), "sent under someone else's account").toBe(call.as)
          expect(accepted.has(id(call.sets)), 'sets the server already took were sent again').toBe(false)
        }
        check()
      }
    }),
    {
      numRuns: 3000,
      examples: [
        [[{ kind: 'signIn', account: 0 }, { kind: 'save', exercise: 0 }, { kind: 'signOut' }, { kind: 'answer', call: 0, answer: 'ok' }, { kind: 'signIn', account: 0 }]],
        [[{ kind: 'signIn', account: 0 }, { kind: 'save', exercise: 0 }, { kind: 'signIn', account: 0 }, { kind: 'answer', call: 0, answer: 'ok' }]],
      ],
    },
  )
})
