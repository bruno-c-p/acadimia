import { ConvexError } from 'convex/values'
import { beforeEach, expect, test, vi } from 'vitest'

type Call = { exerciseId: string; sets: unknown; resolve: () => void; reject: (error: unknown) => void }
const calls: Call[] = []
vi.mock('./convex', () => ({
  convex: {
    mutation: (_ref: unknown, args: { exerciseId: string; sets: unknown }) =>
      new Promise<void>((resolve, reject) => void calls.push({ exerciseId: args.exerciseId, sets: args.sets, resolve, reject })),
  },
}))

const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

beforeEach(() => {
  const data = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, String(value)),
    removeItem: (key: string) => void data.delete(key),
  })
  vi.resetModules()
  calls.length = 0
})

test('signing out while a save is on its way does not send that save again on the next sign-in', async () => {
  const outbox = await import('./outbox')
  outbox.setOutboxOwner('ana')
  outbox.saveSets('e1', [{ kg: 50, reps: 5 }])
  outbox.parkOutbox()
  calls.shift()!.resolve()
  await settle()

  outbox.setOutboxOwner('ana')
  await settle()
  expect(calls).toEqual([])
  expect(outbox.pendingSnapshot()).toEqual({})
})

test('a save that was still waiting when its owner signed out is sent when they come back', async () => {
  const outbox = await import('./outbox')
  outbox.setOutboxOwner('ana')
  outbox.saveSets('e1', [{ kg: 50, reps: 5 }])
  outbox.parkOutbox()
  calls.shift()!.reject(new Error('network'))
  await settle()

  outbox.setOutboxOwner('ana')
  await settle()
  expect(calls.map((call) => call.sets)).toEqual([[{ kg: 50, reps: 5 }]])
})

test('sets the server refuses come back as a draft instead of disappearing', async () => {
  const outbox = await import('./outbox')
  const drafts = await import('./drafts')
  outbox.setOutboxOwner('ana')
  outbox.saveSets('e1', [{ kg: 52.5, reps: 5 }, null, { kg: 50, reps: 6 }, { kg: 50, reps: 6 }])
  calls.shift()!.reject(new ConvexError('TOO_MANY_SETS'))
  await settle()

  expect(outbox.pendingSnapshot()).toEqual({})
  expect(drafts.loadDraft('ana', 'e1')).toEqual([
    { kg: '52,5', reps: '5' },
    { kg: '', reps: '' },
    { kg: '50', reps: '6' },
    { kg: '50', reps: '6' },
  ])
  expect(drafts.loadDraft('bia', 'e1')).toBeUndefined()
})

test('a refused save does not overwrite something typed since', async () => {
  const outbox = await import('./outbox')
  const drafts = await import('./drafts')
  outbox.setOutboxOwner('ana')
  outbox.saveSets('e1', [{ kg: 50, reps: 5 }])
  drafts.saveDraft('ana', 'e1', [{ kg: '70', reps: '' }])
  calls.shift()!.reject(new ConvexError('TOO_MANY_SETS'))
  await settle()
  expect(drafts.loadDraft('ana', 'e1')).toEqual([{ kg: '70', reps: '' }])
})

test('a lost session pauses the queue and tells the app, which can resume it', async () => {
  const outbox = await import('./outbox')
  outbox.setOutboxOwner('ana')
  outbox.saveSets('e1', [{ kg: 50, reps: 5 }])
  calls.shift()!.reject(new ConvexError('NOT_SIGNED_IN'))
  await settle()
  outbox.saveSets('e1', [{ kg: 55, reps: 5 }])
  await settle()
  expect(calls).toEqual([])

  outbox.setOutboxOwner('ana')
  await settle()
  expect(calls.map((call) => call.sets)).toEqual([[{ kg: 55, reps: 5 }]])
})

test('sets refused after their owner signed out stay parked and come back as a draft when they return', async () => {
  const outbox = await import('./outbox')
  const drafts = await import('./drafts')
  outbox.setOutboxOwner('ana')
  outbox.saveSets('e1', [{ kg: 50, reps: 5 }])
  outbox.parkOutbox()
  calls.shift()!.reject(new ConvexError('TOO_MANY_SETS'))
  await settle()

  outbox.setOutboxOwner('ana')
  await settle()
  calls.shift()!.reject(new ConvexError('TOO_MANY_SETS'))
  await settle()
  expect(drafts.loadDraft('ana', 'e1')).toEqual([{ kg: '50', reps: '5' }])
})
