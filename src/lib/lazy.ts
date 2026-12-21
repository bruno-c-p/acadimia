import { lazy, type ComponentType } from 'react'

const RELOADED = 'acadimia.chunk-reload'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyScreen<T extends ComponentType<any>>(load: () => Promise<{ default: T }>) {
  return lazy(() =>
    load().then(
      (module) => {
        try {
          sessionStorage.removeItem(RELOADED)
        } catch {
        }
        return module
      },
      (error: unknown) => {
        try {
          if (sessionStorage.getItem(RELOADED) === null) {
            sessionStorage.setItem(RELOADED, '1')
            window.location.reload()
            return new Promise<never>(() => {})
          }
        } catch {
        }
        throw error
      },
    ),
  )
}

/** Runs after the page has loaded and the main thread is idle, so it never competes with first paint. */
export function whenIdle(run: () => void) {
  const idle = () => {
    if ('requestIdleCallback' in window) window.requestIdleCallback(run, { timeout: 4000 })
    else setTimeout(run, 2000)
  }
  if (document.readyState === 'complete') idle()
  else window.addEventListener('load', idle, { once: true })
}

export function preloadWhenIdle(...loads: (() => Promise<unknown>)[]) {
  whenIdle(() => loads.forEach((load) => void load().catch(() => {})))
}

// Loads a chunk and hands it to use. If the chunk doesn't arrive (usually no signal), tries again when the connection is back.
export function loadWhenOnline<T>(load: () => Promise<T>, use: (loaded: T) => void) {
  const attempt = () => {
    load().then(use, () => window.addEventListener('online', attempt, { once: true }))
  }
  attempt()
}
