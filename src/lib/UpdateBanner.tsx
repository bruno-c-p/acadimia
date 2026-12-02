import { useState } from 'react'
import { updateNow, useUpdateAvailable } from './update'

/** Floats over every screen when a newer version is deployed. */
export default function UpdateBanner() {
  const available = useUpdateAvailable()
  const [updating, setUpdating] = useState(false)
  if (!available) return null

  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-50 flex justify-center px-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
      <div
        role="status"
        className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl border border-line-strong bg-surface-2 py-2.5 pr-2.5 pl-4 shadow-lg shadow-black/40"
      >
        <p className="m-0 flex-1 text-sm leading-snug text-chalk">
          <span className="font-semibold">Nova versão disponível.</span>{' '}
          <span className="text-muted">Atualize pra ver as novidades.</span>
        </p>
        <button
          type="button"
          disabled={updating}
          onClick={() => {
            setUpdating(true)
            void updateNow()
          }}
          className="h-10 shrink-0 rounded-xl bg-lime px-4 font-display text-[17px] font-bold tracking-[0.03em] text-ink uppercase disabled:opacity-60"
        >
          {updating ? 'Atualizando…' : 'Atualizar'}
        </button>
      </div>
    </div>
  )
}
