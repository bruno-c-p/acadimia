import { useEffect, useState } from 'react'
import { formatKg } from './date'
import { dismissCelebration, useCelebration, type Celebration } from './history'

export default function RecordToast() {
  const live = useCelebration()
  const [shown, setShown] = useState<Celebration | null>(live)
  if (live !== null && live !== shown) setShown(live)
  const leaving = live === null && shown !== null
  useEffect(() => {
    if (!leaving) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const timer = setTimeout(() => setShown(null), reduce ? 0 : 400)
    return () => clearTimeout(timer)
  }, [leaving])
  const celebration = live ?? shown
  if (celebration === null) return null

  return (
    <div
      id="record-toast"
      data-leaving={leaving ? '' : undefined}
      className="toast-top pointer-events-none fixed inset-x-0 top-0 z-50 flex justify-center px-3 pt-[max(0.75rem,env(safe-area-inset-top))]"
    >
      <button
        type="button"
        role="status"
        onClick={dismissCelebration}
        className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl bg-lime py-3 pr-4 pl-4 text-left text-ink shadow-lg shadow-black/40"
      >
        <span aria-hidden="true" className="font-display text-[34px] leading-none font-bold">PR</span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-[15px] font-semibold">Recorde novo em {celebration.name.toLowerCase()}!</span>
          <span className="text-[13px]">
            {formatKg(celebration.kg)} kg × {celebration.reps}. Antes: {formatKg(celebration.previous.kg)} kg × {celebration.previous.reps}.
          </span>
        </span>
      </button>
    </div>
  )
}
