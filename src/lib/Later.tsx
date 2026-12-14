import { lazy, Suspense, useEffect, useState, type ComponentType } from 'react'
import { whenIdle } from './lazy'

const Overlays = lazy<ComponentType>(() => import('./Overlays').catch(() => ({ default: () => null })))

/** Mounts the overlays (update banner, record toast, pull to refresh) once the first screen is up and the page is idle. */
export default function Later() {
  const [ready, setReady] = useState(false)
  useEffect(() => whenIdle(() => setReady(true)), [])
  if (!ready) return null
  return (
    <Suspense fallback={null}>
      <Overlays />
    </Suspense>
  )
}
