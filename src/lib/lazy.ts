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

export function preloadWhenIdle(...loads: (() => Promise<unknown>)[]) {
  const run = () => loads.forEach((load) => void load().catch(() => {}))
  if ('requestIdleCallback' in window) window.requestIdleCallback(run, { timeout: 4000 })
  else setTimeout(run, 2000)
}
