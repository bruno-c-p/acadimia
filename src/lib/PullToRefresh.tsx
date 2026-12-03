import { useEffect, useState } from 'react'
import { updateNow } from './update'

/** How far (px) the finger has to pull down from the top before letting go reloads. */
const TRIGGER = 80
/** The pull is damped so the indicator lags behind the finger, like the native one. */
const DAMPING = 0.5

/**
 * Pull down from the top of any screen to reload the app. The page itself no
 * longer scrolls (#root does, see viewport.ts), which also took away the
 * browser's own pull-to-refresh, and an installed iOS app never had one.
 *
 * With signal, the reload also drops the service worker and its caches (same
 * as the "Atualizar" banner), so it always comes back on the latest deploy.
 * Offline it only reloads: dropping the cache there would leave no app to open.
 */
export default function PullToRefresh() {
  const [pull, setPull] = useState(0)
  const [reloading, setReloading] = useState(false)

  useEffect(() => {
    const root = document.getElementById('root')
    if (root === null) return
    let startY: number | null = null
    let distance = 0

    function onStart(event: TouchEvent) {
      const target = event.target
      // Only from the very top, with one finger, and never inside an open sheet or while typing.
      const blocked =
        target instanceof Element && (target.closest('dialog[open]') !== null || target.closest('input, textarea, select') !== null)
      startY = root!.scrollTop <= 0 && event.touches.length === 1 && !blocked ? event.touches[0].clientY : null
      distance = 0
    }

    function onMove(event: TouchEvent) {
      if (startY === null) return
      if (root!.scrollTop > 0) {
        startY = null
        distance = 0
        setPull(0)
        return
      }
      distance = Math.max(0, (event.touches[0].clientY - startY) * DAMPING)
      setPull(distance)
    }

    function onEnd() {
      if (startY === null) return
      startY = null
      if (distance >= TRIGGER) {
        setReloading(true)
        if (navigator.onLine) void updateNow()
        else window.location.reload()
      } else {
        setPull(0)
      }
      distance = 0
    }

    root.addEventListener('touchstart', onStart, { passive: true })
    root.addEventListener('touchmove', onMove, { passive: true })
    root.addEventListener('touchend', onEnd)
    root.addEventListener('touchcancel', onEnd)
    return () => {
      root.removeEventListener('touchstart', onStart)
      root.removeEventListener('touchmove', onMove)
      root.removeEventListener('touchend', onEnd)
      root.removeEventListener('touchcancel', onEnd)
    }
  }, [])

  if (pull <= 0 && !reloading) return null
  const ready = reloading || pull >= TRIGGER
  const offset = reloading ? TRIGGER : Math.min(pull, TRIGGER * 1.4)

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-0 z-50 flex justify-center pt-[env(safe-area-inset-top)]"
      style={{ transform: `translateY(${offset - 48}px)` }}
    >
      <div className="flex items-center gap-2 rounded-full border border-line-strong bg-surface-2 px-4 py-2 text-sm font-semibold text-chalk shadow-lg shadow-black/40">
        <svg
          aria-hidden="true"
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={reloading ? 'animate-spin text-lime' : ready ? 'text-lime' : 'text-muted'}
          style={reloading ? undefined : { transform: `rotate(${Math.min(pull / TRIGGER, 1) * 180}deg)` }}
        >
          {reloading ? <path d="M21 12a9 9 0 1 1-3-6.7M21 4v5h-5" /> : <path d="M12 5v14M6 13l6 6 6-6" />}
        </svg>
        {reloading ? 'Atualizando…' : ready ? 'Solte pra atualizar' : 'Puxe pra atualizar'}
      </div>
    </div>
  )
}
