import { useEffect, useRef } from 'react'

// Keyboard focus that would otherwise fall to <body> when the control holding it goes away.
//
// - A screen change unmounts the link or button that was pressed. Focus moves to the same
//   control on the new screen when there is exactly one (the tab bar, "Dia anterior"),
//   otherwise to the screen's <h1>, so the next Tab starts from the top of the new screen.
// - A button disabled while a save runs gets focus back when it is enabled again.
//
// Components that know a better place (a form that closes, a row that is removed) move
// focus themselves with useFocusLater; this only catches what nobody handled.

const FOCUSABLE = 'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), summary'

type Mark = { element: HTMLElement; tag: string; name: string }

function accessibleName(element: Element): string {
  return (element.getAttribute('aria-label') ?? element.textContent ?? '').trim().replace(/\s+/g, ' ')
}

function lost(): boolean {
  const active = document.activeElement
  return active === null || active === document.body || active === document.documentElement
}

export function pageHeading(): HTMLElement | null {
  return document.querySelector<HTMLElement>('#root h1[tabindex="-1"]')
}

function replacement(mark: Mark): HTMLElement | null {
  const root = document.getElementById('root')
  if (root === null) return null
  const same = [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    (element) => element.tagName === mark.tag && accessibleName(element) === mark.name,
  )
  return same.length === 1 ? same[0] : null
}

export function keepFocus() {
  let last: Mark | null = null
  let waiting = false

  document.addEventListener('focusin', (event) => {
    const element = event.target
    if (!(element instanceof HTMLElement) || element.tagName === 'H1') return
    last = { element, tag: element.tagName, name: accessibleName(element) }
    waiting = false
  })

  const check = () => {
    if (last === null || !lost()) return
    const { element } = last
    if (element.isConnected) {
      if (element.matches(':disabled')) waiting = true
      else if (waiting) {
        waiting = false
        element.focus()
      }
      return
    }
    waiting = false
    const next = replacement(last) ?? pageHeading()
    if (next === null) return
    next.focus()
    if (next.tagName !== 'H1') last = { element: next, tag: next.tagName, name: accessibleName(next) }
  }

  new MutationObserver(check).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['disabled'] })
}

/**
 * For a control that unmounts or turns into something else: call `later(key)` before the
 * change, and give the element that should take focus afterwards `ref={target(key)}`.
 * It is focused as soon as it is rendered and enabled.
 */
export function useFocusLater() {
  const pending = useRef<string | null>(null)
  return {
    later(key: string) {
      pending.current = key
    },
    target(key: string) {
      return (element: HTMLElement | null) => {
        if (element === null || pending.current !== key) return
        element.focus()
        if (document.activeElement !== element) return
        pending.current = null
        // Already focused before the change (the field you just submitted), so focus() did not scroll.
        element.scrollIntoView({ block: 'nearest' })
      }
    },
  }
}

/** Focuses the element once, when it mounts. Preact does not do this for autoFocus. */
export function useFocusOnMount<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  useEffect(() => {
    ref.current?.focus()
  }, [])
  return ref
}
