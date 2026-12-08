import { formatKg } from './date'
import { dismissCelebration, useCelebration } from './history'

export default function RecordToast() {
  const celebration = useCelebration()
  if (celebration === null) return null

  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-50 flex justify-center px-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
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
