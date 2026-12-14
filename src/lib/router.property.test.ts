import fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import { navKind, navStep, parse, type Nav } from './router'

const tabs = ['#/', '#/ranking', '#/perfil', '#/montar', '#/montar/2026-12-01']
const screens = [
  '#/registrar/a',
  '#/registrar/b',
  '#/exercicio/Supino',
  '#/exercicio/Remada',
  '#/dia/2026-12-01',
  '#/dia/2026-12-02/de/u1',
  '#/grupos',
  '#/convidar',
  '#/importar',
  '#/dia/2026-12-01/registrar/a',
  '#/dia/2026-12-02/registrar/b/u1',
]
const hash = fc.constantFrom(...tabs, ...screens)
const action = fc.oneof(hash.map((to) => ({ go: to })), fc.constant({ back: true as const }))
const mirror = (kind: Nav | null): Nav | null => (kind === 'push' ? 'pop' : kind === 'pop' ? 'push' : null)

describe('page transitions (PR #50)', () => {
  test("the browser's back button always plays the opposite of the way in", () => {
    fc.assert(
      fc.property(hash, fc.array(action, { maxLength: 40 }), (start, actions) => {
        let trail = [start]
        let current = start
        const ways: (Nav | null)[] = []
        for (const act of actions) {
          let next: string
          if ('back' in act) {
            if (trail.length < 2) continue
            next = trail[trail.length - 2]
          } else {
            next = act.go
            if (next === current || (trail.length > 1 && next === trail[trail.length - 2])) continue
          }
          const step = navStep(trail, current, next)
          if ('back' in act) expect(step.kind).toBe(mirror(ways.pop()!))
          else {
            expect(step.kind).toBe(navKind(parse(current), parse(next)))
            ways.push(step.kind)
          }
          trail = step.trail
          current = next
          expect(trail[trail.length - 1]).toBe(current)
        }
      }),
    )
  })

  test('the trail never grows past 50, however long the visit', () => {
    fc.assert(
      fc.property(fc.array(hash, { minLength: 1, maxLength: 200 }), (visits) => {
        let trail = ['#/']
        let current = '#/'
        for (const next of visits) {
          if (next === current) continue
          trail = navStep(trail, current, next).trail
          current = next
          expect(trail.length).toBeLessThanOrEqual(50)
          expect(trail[trail.length - 1]).toBe(current)
        }
      }),
    )
  })
})
