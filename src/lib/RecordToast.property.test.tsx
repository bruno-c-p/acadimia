// @vitest-environment happy-dom
import fc from 'fast-check'
import { render } from 'preact'
import { act } from 'preact/test-utils'
import { afterEach, expect, test, vi } from 'vitest'
import RecordToast from './RecordToast'
import { celebrate, dismissCelebration } from './history'

const FADE_MS = 400
type Step = { kind: 'celebrate' } | { kind: 'dismiss' } | { kind: 'wait'; ms: number }
const step: fc.Arbitrary<Step> = fc.oneof(
  fc.constant({ kind: 'celebrate' as const }),
  fc.constant({ kind: 'dismiss' as const }),
  fc.record({ kind: fc.constant('wait' as const), ms: fc.integer({ min: 0, max: 2500 }) }),
)

afterEach(() => {
  vi.useRealTimers()
})

test('a record toast that is leaving stays for its fade, with or without reduced motion, then goes away (PR #50)', () => {
  fc.assert(
    fc.property(fc.boolean(), fc.array(step, { maxLength: 15 }), (reduce, steps) => {
      vi.useFakeTimers()
      window.matchMedia = ((query: string) => ({ matches: reduce && query.includes('reduce'), media: query })) as unknown as typeof window.matchMedia
      const root = document.createElement('div')
      document.body.append(root)
      act(() => dismissCelebration())
      act(() => render(<RecordToast />, root))

      let now = 0
      let live = false
      let leftAt = -Infinity
      let endsAt = Infinity
      const set = { kg: 100, reps: 5, previous: { kg: 90, reps: 5 } }
      const check = (label: string) => {
        const toast = root.querySelector('#record-toast')
        const leaving = !live && now - leftAt < FADE_MS
        expect(toast !== null, `${label} at ${now}ms`).toBe(live || leaving)
        if (toast !== null) expect(toast.hasAttribute('data-leaving'), `${label} at ${now}ms`).toBe(!live)
      }

      for (const current of steps) {
        if (current.kind === 'celebrate') {
          act(() => celebrate({ name: 'Supino', ...set }, 5000))
          live = true
          endsAt = now + 5000
        } else if (current.kind === 'dismiss') {
          act(() => dismissCelebration())
          if (live) leftAt = now
          live = false
        } else {
          let left = current.ms
          while (left > 0) {
            const chunk = Math.min(left, 50)
            act(() => {
              vi.advanceTimersByTime(chunk)
            })
            now += chunk
            left -= chunk
            if (live && now >= endsAt) {
              live = false
              leftAt = endsAt
            }
          }
        }
        check(current.kind)
      }
      act(() => render(null, root))
      root.remove()
      vi.useRealTimers()
    }),
  )
})
