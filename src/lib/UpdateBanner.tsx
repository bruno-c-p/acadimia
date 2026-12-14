import { useState } from 'react'
import { updateNow, useUpdateAvailable } from './update'

export default function UpdateBanner() {
  const available = useUpdateAvailable()
  const [updating, setUpdating] = useState(false)
  if (!available) return null

  return (
    <div id="update-banner" className="toast-top pointer-events-none fixed inset-x-0 top-0 z-50 flex justify-center px-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
      <div
        role="status"
        className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-lg bg-surface py-2 pr-2 pl-4 shadow-lg"
      >
        <p className="m-0 flex-1 text-sm font-semibold text-chalk">Nova versão disponível.</p>
        <button
          type="button"
          disabled={updating}
          onClick={() => {
            setUpdating(true)
            void updateNow()
          }}
          className="h-10 shrink-0 rounded-lg bg-lime px-4 font-display text-lg font-bold tracking-wide text-ink uppercase disabled:opacity-60"
        >
          {updating ? 'Atualizando…' : 'Atualizar'}
        </button>
      </div>
    </div>
  )
}
