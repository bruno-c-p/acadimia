/**
 * PR #25: on iOS the tab bar floated mid-screen after the keyboard closed,
 * because the document stayed scrolled. The page itself must never stay
 * scrolled once nothing is being typed in, whatever happened before.
 *
 * Runs `keepDocumentPinned` against a tiny fake of the browser: iOS scrolls
 * the document when an input gets focus and may leave it there after blur.
 */
import fc from 'fast-check'
import { afterEach, expect, test, vi } from 'vitest'

class FakeElement {
  readonly tag: string
  constructor(tag: string) {
    this.tag = tag
  }
  isContentEditable = false
  matches(selector: string) {
    return selector.split(',').map((part) => part.trim()).includes(this.tag)
  }
}

function fakeBrowser() {
  const listeners = new Map<string, (() => void)[]>()
  const on = (target: string) => (type: string, listener: () => void) =>
    listeners.set(`${target}:${type}`, [...(listeners.get(`${target}:${type}`) ?? []), listener])
  const fire = (target: string, type: string) => (listeners.get(`${target}:${type}`) ?? []).forEach((listener) => listener())
  const body = new FakeElement('body')
  const fakeWindow = {
    scrollX: 0,
    scrollY: 0,
    scrollTo(x: number, y: number) {
      this.scrollX = x
      this.scrollY = y
      fire('window', 'scroll')
    },
    addEventListener: on('window'),
    visualViewport: { addEventListener: on('viewport') },
  }
  const fakeDocument = { activeElement: body as FakeElement, addEventListener: on('document'), getElementById: () => null }
  vi.stubGlobal('HTMLElement', FakeElement)
  vi.stubGlobal('window', fakeWindow)
  vi.stubGlobal('document', fakeDocument)
  return { window: fakeWindow, document: fakeDocument, body, fire }
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

type Step =
  | { kind: 'focus'; tag: 'input' | 'textarea' | 'select' | 'button' }
  | { kind: 'blur' }
  | { kind: 'iosScroll'; y: number } // iOS scrolls the page to show the field, or leaves it scrolled
  | { kind: 'keyboardResize' }
  | { kind: 'wait'; ms: number }

const step: fc.Arbitrary<Step> = fc.oneof(
  fc.record({ kind: fc.constant('focus' as const), tag: fc.constantFrom('input' as const, 'textarea' as const, 'select' as const, 'button' as const) }),
  fc.constant({ kind: 'blur' as const }),
  fc.record({ kind: fc.constant('iosScroll' as const), y: fc.integer({ min: 1, max: 800 }) }),
  fc.constant({ kind: 'keyboardResize' as const }),
  fc.record({ kind: fc.constant('wait' as const), ms: fc.integer({ min: 0, max: 200 }) }),
)

test('once nothing is being typed in, the page is back at the top; while typing it is left alone', async () => {
  await fc.assert(
    fc.asyncProperty(fc.array(step, { maxLength: 20 }), async (steps) => {
      vi.unstubAllGlobals()
      vi.useFakeTimers()
      const browser = fakeBrowser()
      vi.resetModules()
      const { keepDocumentPinned } = await import('./viewport')
      keepDocumentPinned()

      for (const current of steps) {
        if (current.kind === 'focus') browser.document.activeElement = new FakeElement(current.tag)
        else if (current.kind === 'blur') {
          browser.document.activeElement = browser.body
          browser.fire('document', 'focusout')
        } else if (current.kind === 'iosScroll') {
          // The browser moves the page by itself; the app hears about it through `scroll`.
          browser.window.scrollY = current.y
          browser.fire('window', 'scroll')
          // While a field is being typed in, iOS gets to keep it in view: the app does not fight it.
          if (browser.document.activeElement.tag !== 'body' && browser.document.activeElement.tag !== 'button') expect(browser.window.scrollY).toBe(current.y)
        } else if (current.kind === 'keyboardResize') browser.fire('viewport', 'resize')
        else vi.advanceTimersByTime(current.ms)
      }
      // The keyboard closes: focus leaves, the viewport resizes, and things settle.
      browser.document.activeElement = browser.body
      browser.fire('document', 'focusout')
      browser.fire('viewport', 'resize')
      vi.advanceTimersByTime(100)
      expect([browser.window.scrollX, browser.window.scrollY]).toEqual([0, 0])
    }),
  )
})
