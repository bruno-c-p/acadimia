import { lazy, type ComponentType } from 'react'

const RELOADED = 'acadimia.chunk-reload'

/**
 * A screen loaded on first use instead of with the app, so opening the app
 * parses less JavaScript. The service worker precaches every chunk, so this
 * works offline too. If the chunk is gone because a newer deploy replaced it,
 * reload once to pick up the new build.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyScreen<T extends ComponentType<any>>(load: () => Promise<{ default: T }>) {
  return lazy(() =>
    load().then(
      (module) => {
        try {
          sessionStorage.removeItem(RELOADED)
        } catch {
          // storage blocked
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
          // storage blocked: fall through and show the error
        }
        throw error
      },
    ),
  )
}

/** Loads chunks ahead of time once the app is idle, so the first tap on them is instant. */
export function preloadWhenIdle(...loads: (() => Promise<unknown>)[]) {
  const run = () => loads.forEach((load) => void load().catch(() => {}))
  if ('requestIdleCallback' in window) window.requestIdleCallback(run, { timeout: 4000 })
  else setTimeout(run, 2000)
}
