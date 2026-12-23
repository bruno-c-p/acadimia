import fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import { arrive, backTarget, navKind, parse, transitionFor, type Nav, type Stack } from './router'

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
  '#/recordes',
  '#/dia/2026-12-01/registrar/a',
  '#/dia/2026-12-02/registrar/b/u1',
]
const hash = fc.constantFrom(...tabs, ...screens)
const action = fc.oneof(hash.map((to) => ({ go: to })), fc.constant({ back: true as const }), fc.constant({ forward: true as const }))
const mirror = (kind: Nav | null): Nav | null => (kind === 'push' ? 'pop' : kind === 'pop' ? 'push' : null)

describe('page transitions (PR #50)', () => {
  test("the browser's back button always plays the opposite of the way in, even back to the same screen", () => {
    fc.assert(
      fc.property(hash, fc.array(action, { maxLength: 40 }), (start, actions) => {
        const browser = { entries: [start], index: 0 }
        let stack: Stack = { position: 0, hashes: [start] }
        const ways: (Nav | null)[] = [null]
        for (const act of actions) {
          const current = browser.entries[browser.index]
          if ('go' in act) {
            if (act.go === current) continue
            browser.entries = [...browser.entries.slice(0, browser.index + 1), act.go]
            browser.index++
            const arrived = arrive(stack, act.go, null)
            expect(arrived.direction).toBe('new')
            const kind = transitionFor(parse(current), parse(act.go), arrived.direction)
            expect(kind).toBe(navKind(parse(current), parse(act.go)))
            ways.splice(browser.index, ways.length, kind)
            stack = arrived.stack
          } else if ('back' in act) {
            if (browser.index === 0) continue
            browser.index--
            const next = browser.entries[browser.index]
            const arrived = arrive(stack, next, browser.index)
            expect(arrived.direction).toBe('back')
            expect(transitionFor(parse(current), parse(next), arrived.direction)).toBe(mirror(ways[browser.index + 1]))
            stack = arrived.stack
          } else {
            if (browser.index === browser.entries.length - 1) continue
            browser.index++
            const next = browser.entries[browser.index]
            const arrived = arrive(stack, next, browser.index)
            expect(arrived.direction).toBe('forward')
            expect(transitionFor(parse(current), parse(next), arrived.direction)).toBe(ways[browser.index])
            stack = arrived.stack
          }
          expect(stack.position).toBe(browser.index)
          expect(stack.hashes.slice(0, browser.index + 1)).toEqual(browser.entries.slice(0, browser.index + 1))
        }
      }),
    )
  })

  test('the back button uses history only when the previous entry is where it leads', () => {
    fc.assert(
      fc.property(fc.array(hash, { minLength: 1, maxLength: 20 }), hash, (visits, fallback) => {
        let stack: Stack = { position: 0, hashes: [visits[0]] }
        for (const next of visits.slice(1)) stack = arrive(stack, next, null).stack
        const previous = stack.position > 0 ? stack.hashes[stack.position - 1] : null
        const expected = previous !== null && JSON.stringify(parse(previous)) === JSON.stringify(parse(fallback)) ? 'history' : 'replace'
        expect(backTarget(stack, fallback, false)).toBe(expected)
        expect(backTarget(stack, fallback, true)).toBe(stack.position > 0 ? 'history' : 'replace')
      }),
    )
  })
})
