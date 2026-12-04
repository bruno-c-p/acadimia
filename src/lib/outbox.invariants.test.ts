import { ConvexError } from 'convex/values'
import fc from 'fast-check'
import { expect, test, vi } from 'vitest'

/**
 * The offline queue against a fake server, under random interleavings of
 * saves, answers (ok, session ran out, refused for good, no answer), sign-outs
 * and sign-ins as another account. Two promises are checked:
 * - never lost: once everyone signs in again with signal, each account's last
 *   saved sets per exercise are on the server, unless the server refused those very sets;
 * - never someone else's: sets are only ever sent under the account that typed them.
 */

type Call = { user: string | null; exerciseId: string; value: number; settle: (outcome: Outcome) => void }
type Outcome = 'ok' | 'retry' | 'reject' | 'network'

const calls: Call[] = []
let authUser: string | null = null
vi.mock('./convex', () => ({
  convex: {
    mutation: (_ref: unknown, args: { exerciseId: string; sets: { kg: number }[] }) =>
      new Promise((resolve, reject) => {
        const call: Call = {
          user: authUser,
          exerciseId: args.exerciseId,
          value: args.sets[0].kg,
          settle: (outcome) => {
            calls.splice(calls.indexOf(call), 1)
            if (call.user === null || outcome === 'retry') reject(new ConvexError('NOT_SIGNED_IN'))
            else if (outcome === 'reject') reject(new ConvexError('EXERCISE_NOT_FOUND'))
            else if (outcome === 'network') reject(new Error('network'))
            else {
              server.set(`${call.user}/${call.exerciseId}`, call.value)
              resolve(null)
            }
          },
        }
        calls.push(call)
        if (call.user !== null && owners.get(call.value) !== call.user) misattributed.push(call.value)
      }),
  },
}))

const server = new Map<string, number>()
const owners = new Map<number, string>()
const misattributed: number[] = []

function memoryStorage() {
  const data = new Map<string, string>()
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, String(value)),
    removeItem: (key: string) => void data.delete(key),
  }
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0))
const USERS = ['ana', 'bia']
const EXERCISES = ['e1', 'e2']

const actionArb = fc.oneof(
  { weight: 4, arbitrary: fc.record({ kind: fc.constant('save' as const), exercise: fc.nat(1) }) },
  { weight: 4, arbitrary: fc.record({ kind: fc.constant('answer' as const), which: fc.nat(3), outcome: fc.constantFrom<Outcome>('ok', 'ok', 'retry', 'reject', 'network') }) },
  { weight: 1, arbitrary: fc.record({ kind: fc.constant('flush' as const) }) },
  { weight: 1, arbitrary: fc.record({ kind: fc.constant('signOut' as const), user: fc.nat(1) }) },
  { weight: 1, arbitrary: fc.record({ kind: fc.constant('expire' as const), user: fc.nat(1) }) },
)

test('the offline queue never loses sets and never sends them as someone else', { timeout: 60_000 }, async () => {
  await fc.assert(
    fc.asyncProperty(fc.array(actionArb, { maxLength: 30 }), async (actions) => {
      vi.stubGlobal('localStorage', memoryStorage())
      vi.resetModules()
      calls.length = 0
      server.clear()
      owners.clear()
      misattributed.length = 0
      const outbox = await import('./outbox')
      const latest = new Map<string, number>()
      const refused = new Set<number>()
      let next = 1

      const signIn = (user: string) => {
        authUser = user
        outbox.setOutboxOwner(user)
      }
      signIn(USERS[0])

      for (const action of actions) {
        if (action.kind === 'save' && authUser !== null) {
          const value = next++
          owners.set(value, authUser)
          latest.set(`${authUser}/${EXERCISES[action.exercise]}`, value)
          outbox.saveSets(EXERCISES[action.exercise], [{ kg: value, reps: 1 }])
        } else if (action.kind === 'answer' && calls.length > 0) {
          const call = calls[action.which % calls.length]
          if (action.outcome === 'reject' && call.user !== null) refused.add(call.value)
          call.settle(action.outcome)
        } else if (action.kind === 'flush') {
          outbox.flushOutbox()
        } else if (action.kind === 'signOut') {
          // "Sair desta conta", then someone signs in.
          outbox.parkOutbox()
          authUser = null
          outbox.pauseOutbox()
          signIn(USERS[action.user])
        } else if (action.kind === 'expire') {
          // The session ran out on its own; whoever signs in next may be someone else.
          authUser = null
          outbox.pauseOutbox()
          signIn(USERS[action.user])
        }
        await settle()
      }

      // Signal comes back and every account on the phone signs in once more.
      for (const user of USERS) {
        outbox.parkOutbox()
        authUser = null
        outbox.pauseOutbox()
        signIn(user)
        for (let round = 0; round < 50 && calls.length > 0; round++) {
          calls[0].settle('ok')
          await settle()
          outbox.flushOutbox()
          await settle()
        }
      }

      expect(misattributed).toEqual([])
      for (const [key, value] of latest) {
        if (refused.has(value)) continue
        expect({ key, onServer: server.get(key) }).toEqual({ key, onServer: value })
      }
    }),
    { numRuns: 500 },
  )
  vi.unstubAllGlobals()
})
