import { useLayoutEffect, useRef } from 'react'

function reducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** Reads a curve from index.css, so CSS and WAAPI share one definition. */
function curve(name: '--ease-out' | '--ease-in-out'): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim()
}

/**
 * FLIP for a list whose children carry `data-key`: when their order changes,
 * each child slides from where it was shown to its new row.
 */
export function useFlip<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const previous = useRef({ order: '', tops: new Map<string, number>() })

  useLayoutEffect(() => {
    const list = ref.current
    if (list === null) return
    const rows = Array.from(list.children as HTMLCollectionOf<HTMLElement>)
    const order = rows.map((row) => row.dataset.key).join()
    if (order === previous.current.order) return

    const before = previous.current.tops
    const tops = new Map<string, number>()
    const listTop = list.getBoundingClientRect().top
    for (const row of rows) {
      const key = row.dataset.key ?? ''
      // A row still sliding from the last reorder starts from where it shows now.
      const shown = row.getBoundingClientRect().top
      for (const animation of row.getAnimations()) animation.cancel()
      const top = row.getBoundingClientRect().top
      tops.set(key, top - listTop)
      const from = before.get(key)
      if (from === undefined || reducedMotion()) continue
      const dy = from + listTop + (shown - top) - top
      if (dy === 0) continue
      row.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 260, easing: curve('--ease-in-out') })
    }
    previous.current = { order, tops }
  })

  return ref
}

/**
 * Rolls a changing value: the old text leaves while the new one arrives. A
 * larger `rank` rolls upward (old text exits up, new comes from below), a
 * smaller one downward. Nothing moves on first mount.
 */
export function useRoll<T extends HTMLElement>(text: string, rank: number) {
  const ref = useRef<T>(null)
  const previous = useRef({ text, rank })

  useLayoutEffect(() => {
    const element = ref.current
    const before = previous.current
    previous.current = { text, rank }
    if (element === null || before.text === text) return

    // The old text, laid over the new one and removed once it has left.
    const ghost = element.cloneNode() as HTMLElement
    ghost.textContent = before.text
    ghost.setAttribute('aria-hidden', 'true')
    Object.assign(ghost.style, { position: 'absolute', left: `${element.offsetLeft}px`, top: `${element.offsetTop}px`, pointerEvents: 'none' })
    element.after(ghost)

    const shift = rank > before.rank ? 60 : -60
    const still = reducedMotion()
    const away = (percent: number) => (still ? { opacity: 0 } : { opacity: 0, transform: `translateY(${percent}%)`, filter: 'blur(2px)' })
    const shown = still ? { opacity: 1 } : { opacity: 1, transform: 'none', filter: 'blur(0)' }
    const timing = { duration: 280, easing: curve('--ease-out') }
    ghost.animate([shown, away(-shift)], { ...timing, fill: 'forwards' }).onfinish = () => ghost.remove()
    element.animate([away(shift), shown], timing)
  }, [text, rank])

  return ref
}
