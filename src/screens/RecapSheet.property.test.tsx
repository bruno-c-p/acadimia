// @vitest-environment happy-dom
import fc from 'fast-check'
import { render } from 'preact'
import { act } from 'preact/test-utils'
import { expect, test, vi } from 'vitest'

type Render = { resolve: (blob: Blob) => void; reject: (error: unknown) => void }
const renders: Render[] = []

const recap = { days: 3 }
vi.mock('convex/react', () => ({ useQuery: () => recap }))
vi.mock('../lib/recapCard', () => ({ drawRecapCard: () => {} }))
vi.mock('../lib/shareCard', async (original) => ({
  ...(await original<typeof import('../lib/shareCard')>()),
  canShareFiles: () => false,
  renderCard: () => new Promise<Blob>((resolve, reject) => renders.push({ resolve, reject })),
}))

const { default: RecapSheet } = await import('./RecapSheet')

type Step = { kind: 'period' | 'format'; pick: number } | { kind: 'finish'; render: number; ok: boolean }
const step: fc.Arbitrary<Step> = fc.oneof(
  fc.record({ kind: fc.constantFrom('period' as const, 'format' as const), pick: fc.nat(3) }),
  fc.record({ kind: fc.constant('finish' as const), render: fc.nat(4), ok: fc.boolean() }),
  fc.record({ kind: fc.constant('finish' as const), render: fc.constant(-1), ok: fc.boolean() }),
)

const flush = async () => {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
}

test('the image error shows only while the chosen period and format failed to draw (PR #45)', async () => {
  URL.createObjectURL = () => 'blob:card'
  URL.revokeObjectURL = () => {}
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.setAttribute('open', '')
  }
  await fc.assert(
    fc.asyncProperty(fc.array(step, { maxLength: 12 }), async (steps) => {
      renders.length = 0
      const root = document.createElement('div')
      document.body.append(root)
      await act(async () => render(<RecapSheet groupId={'g' as never} onClose={() => {}} />, root))

      const buttons = (group: string) => [...root.querySelectorAll<HTMLButtonElement>(`[aria-label="${group}"] button`)]
      const chosen = () =>
        `${buttons('Período').find((b) => b.getAttribute('aria-pressed') === 'true')?.textContent}-${buttons('Formato da imagem').find((b) => b.getAttribute('aria-pressed') === 'true')?.textContent}`

      const requests: { key: string; live: boolean; render: Render }[] = []
      let applied: { key: string; ok: boolean } | null = null
      const track = () => {
        while (requests.length < renders.length) {
          for (const request of requests) request.live = false
          requests.push({ key: chosen(), live: true, render: renders[requests.length] })
        }
      }
      track()

      for (const current of steps) {
        if (current.kind === 'finish') {
          const open = requests.filter((request) => request.render !== undefined)
          if (open.length === 0) continue
          const request = current.render === -1 ? open[open.length - 1] : open[current.render % open.length]
          const index = requests.indexOf(request)
          requests[index] = { ...request, render: undefined as never }
          if (current.ok) request.render.resolve(new Blob(['png']))
          else request.render.reject(new Error('canvas'))
          if (request.live) applied = { key: request.key, ok: current.ok }
        } else {
          const options = buttons(current.kind === 'period' ? 'Período' : 'Formato da imagem')
          await act(async () => options[current.pick % options.length].click())
        }
        await flush()
        track()

        const shown = applied !== null && applied.key === chosen() ? applied : null
        const error = [...root.querySelectorAll('[role="alert"]')].some((node) => node.textContent?.includes('Não deu pra gerar'))
        expect(error, `error for ${chosen()}`).toBe(shown !== null && !shown.ok)
        expect(root.querySelector('img') !== null, `image for ${chosen()}`).toBe(shown !== null && shown.ok)
      }
      await act(async () => render(null, root))
      root.remove()
    }),
    { numRuns: 150 },
  )
})
