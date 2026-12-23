// @vitest-environment happy-dom
import fc from 'fast-check'
import { render } from 'preact'
import { act } from 'preact/test-utils'
import { expect, test, vi } from 'vitest'
import type { Day } from '../lib/score'

type Sets = ({ kg: number; reps: number } | null)[]
let server: Sets = []
vi.mock('convex/react', () => ({ useMutation: () => async () => null }))
vi.mock('../lib/outbox', () => ({
  saveSets: (_exerciseId: string, sets: Sets) => {
    server = sets
  },
}))
vi.mock('../lib/router', () => ({ back: () => {} }))
vi.mock('../lib/viewport', () => ({ scrollAppToTop: () => {} }))

const { default: Log } = await import('./Log')

function dayWith(sets: Sets): Day {
  return {
    group: { name: 'Grupo', solo: true },
    members: [{ userId: 'eu', nickname: 'Eu', isMe: true, isAdmin: true }],
    exercises: [{ exerciseId: 'supino', name: 'Supino', sets: 3 }],
    entries: sets.flatMap((set, setIndex) => (set === null ? [] : [{ userId: 'eu', exerciseId: 'supino', setIndex, ...set }])),
  } as unknown as Day
}

type Step = { kind: 'type'; row: number; field: 'kg' | 'reps'; value: string } | { kind: 'save' } | { kind: 'reopen' }
const step: fc.Arbitrary<Step> = fc.oneof(
  {
    arbitrary: fc.oneof(
      fc.record({ kind: fc.constant('type' as const), row: fc.nat(1), field: fc.constant('kg' as const), value: fc.constantFrom('', '50', '62,5') }),
      fc.record({ kind: fc.constant('type' as const), row: fc.nat(1), field: fc.constant('reps' as const), value: fc.constantFrom('', '8', '10') }),
    ),
    weight: 4,
  },
  { arbitrary: fc.constant({ kind: 'save' as const }), weight: 2 },
  { arbitrary: fc.constant({ kind: 'reopen' as const }), weight: 2 },
)

test('leaving the log screen and coming back shows exactly what was on it, even after saving and staying (PR #68)', async () => {
  await fc.assert(
    fc.asyncProperty(fc.array(step, { maxLength: 14 }), async (steps) => {
      localStorage.clear()
      server = []
      const root = document.createElement('div')
      document.body.append(root)
      const open = () => act(() => render(<Log day={dayWith(server)} exerciseId="supino" />, root))
      const shown = () => [...root.querySelectorAll('input')].map((input) => input.value)
      open()

      for (const current of steps) {
        if (current.kind === 'type') {
          const label = `${current.field === 'kg' ? 'Carga em kg' : 'Repetições'} da ${current.row + 1}ª série`
          const input = root.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`)!
          act(() => {
            input.value = current.value
            input.dispatchEvent(new Event('input', { bubbles: true }))
          })
        } else if (current.kind === 'save') {
          const button = [...root.querySelectorAll('button')].find((b) => b.textContent === 'Salvar')
          if (button === undefined || button.disabled) continue
          await act(async () => button.click())
          open()
        } else {
          const before = shown()
          act(() => render(null, root))
          open()
          expect(shown(), 'reopened screen').toEqual(before)
        }
      }
      act(() => render(null, root))
      root.remove()
    }),
    {
      numRuns: 500,
      examples: [
        [[
          { kind: 'type', row: 0, field: 'kg', value: '50' },
          { kind: 'type', row: 0, field: 'reps', value: '8' },
          { kind: 'save' },
          { kind: 'type', row: 1, field: 'reps', value: '8' },
          { kind: 'reopen' },
        ]],
      ],
    },
  )
}, 30_000)
