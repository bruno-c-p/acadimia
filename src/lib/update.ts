import { useEffect, useState } from 'react'

const CHECK_EVERY_MS = 5 * 60 * 1000

/** Asks the server which build is live. Bypasses every cache on the way. */
async function liveBuildId(): Promise<string | null> {
  try {
    const res = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' })
    if (!res.ok) return null
    const body = (await res.json()) as { version?: unknown }
    return typeof body.version === 'string' ? body.version : null
  } catch {
    return null
  }
}

/** True once a newer deploy than the one running in this tab is live. */
export function useUpdateAvailable(): boolean {
  const [available, setAvailable] = useState(false)

  useEffect(() => {
    if (import.meta.env.DEV) return
    let stopped = false
    const check = async () => {
      if (stopped || document.visibilityState !== 'visible') return
      const live = await liveBuildId()
      if (!stopped && live !== null && live !== __BUILD_ID__) setAvailable(true)
    }
    void check()
    const timer = window.setInterval(check, CHECK_EVERY_MS)
    const onVisible = () => void check()
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', onVisible)
    return () => {
      stopped = true
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', onVisible)
    }
  }, [])

  return available
}

/**
 * Drops everything this phone kept of the old version (service worker and its
 * caches) and reloads, so the next load comes straight from the server. The
 * service worker registers itself again on that load.
 */
export async function updateNow(): Promise<void> {
  try {
    if ('serviceWorker' in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations()
      await Promise.all(registrations.map((registration) => registration.unregister()))
    }
    if ('caches' in window) {
      const keys = await caches.keys()
      await Promise.all(keys.map((key) => caches.delete(key)))
    }
  } finally {
    window.location.reload()
  }
}
