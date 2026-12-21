// @vitest-environment happy-dom
import fc from 'fast-check'
import { expect, test } from 'vitest'
import { loadWhenOnline } from './lazy'

type Step = { kind: 'arrive' | 'fail' } | { kind: 'online' }
const step: fc.Arbitrary<Step> = fc.oneof(
  fc.constant({ kind: 'arrive' as const }),
  { arbitrary: fc.constant({ kind: 'fail' as const }), weight: 2 },
  { arbitrary: fc.constant({ kind: 'online' as const }), weight: 2 },
)
const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

test('the service worker registers exactly once, retrying each time the connection comes back (PR #64)', async () => {
  await fc.assert(
    fc.asyncProperty(fc.array(step, { maxLength: 20 }), async (steps) => {
      const loads: { resolve: (value: string) => void; reject: (error: unknown) => void }[] = []
      const used: string[] = []
      const listeners: EventListener[] = []
      const target = new EventTarget()
      const original = window.addEventListener
      window.addEventListener = ((type: string, listener: EventListener, options?: AddEventListenerOptions) => {
        if (type === 'online') {
          listeners.push(listener)
          target.addEventListener(type, listener, options)
        } else original.call(window, type, listener, options)
      }) as typeof window.addEventListener
      try {
        loadWhenOnline(() => new Promise<string>((resolve, reject) => loads.push({ resolve, reject })), (loaded) => used.push(loaded))
        let waiting = true
        let failedSinceOnline = false
        let registered = false
        for (const current of steps) {
          const before = loads.length
          if (current.kind === 'online') {
            target.dispatchEvent(new Event('online'))
            await settle()
            if (failedSinceOnline && !registered) {
              expect(loads.length, 'the connection came back but nothing was retried').toBe(before + 1)
              waiting = true
              failedSinceOnline = false
            } else expect(loads.length).toBe(before)
          } else if (waiting) {
            waiting = false
            if (current.kind === 'arrive') {
              loads[loads.length - 1].resolve(`chunk ${loads.length}`)
              registered = true
            } else {
              loads[loads.length - 1].reject(new Error('offline'))
              failedSinceOnline = true
            }
            await settle()
          }
          expect(used).toEqual(registered ? [`chunk ${loads.length}`] : [])
        }
      } finally {
        window.addEventListener = original
        for (const listener of listeners) target.removeEventListener('online', listener)
      }
    }),
  )
})
