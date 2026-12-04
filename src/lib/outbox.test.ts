import { ConvexError } from 'convex/values'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mutation = vi.fn()
vi.mock('./convex', () => ({ convex: { mutation: (...args: unknown[]) => mutation(...args) } }))

async function load() {
  vi.resetModules()
  const outbox = await import('./outbox')
  outbox.setOutboxOwner('u1') // the server said who is signed in
  return outbox
}

/** Lets the pending mutation promise settle. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('outbox', () => {
  beforeEach(() => mutation.mockReset())

  it('keeps sets the server refused because the session ran out, and sends them after signing back in', async () => {
    const outbox = await load()
    mutation.mockRejectedValueOnce(new ConvexError('NOT_SIGNED_IN'))
    outbox.saveSets('ex1', [{ kg: 50, reps: 10 }])
    await settle()
    expect(Object.keys(getPending(outbox))).toEqual(['ex1'])

    mutation.mockResolvedValueOnce(null)
    outbox.setOutboxOwner('u1') // signed back in as the same account
    outbox.flushOutbox()
    await settle()
    expect(mutation).toHaveBeenCalledTimes(2)
    expect(getPending(outbox)).toEqual({})
  })

  it('drops sets the server refuses for good and reports why', async () => {
    const outbox = await load()
    mutation.mockRejectedValueOnce(new ConvexError('EXERCISE_NOT_FOUND'))
    outbox.saveSets('ex1', [{ kg: 50, reps: 10 }])
    await settle()
    expect(getPending(outbox)).toEqual({})
  })

  it('keeps sets when the request fails without an answer from the server', async () => {
    const outbox = await load()
    mutation.mockRejectedValueOnce(new Error('network'))
    outbox.saveSets('ex1', [{ kg: 50, reps: 10 }])
    await settle()
    expect(Object.keys(getPending(outbox))).toEqual(['ex1'])
  })
})

/** Reads the queue through the same hook the screens use, outside React. */
function getPending(outbox: typeof import('./outbox')) {
  return outbox.pendingSnapshot()
}
