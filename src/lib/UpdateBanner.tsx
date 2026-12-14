import { useState } from 'react'
import { updateNow, useUpdateAvailable } from './update'

export default function UpdateBanner() {
  const available = useUpdateAvailable()
  const [updating, setUpdating] = useState(false)
  if (!available) return null

  return (
    <div id="update-banner" className="toast-top pointer-events-none fixed inset-x-0 top-0 z-50 flex justify-center px-2 pt-safe-toast">
      <div role="status" className="pointer-events-auto flex w-full max-w-column items-center gap-3 rounded-md bg-chalk p-1 pl-4 text-ink">
        <p className="flex-1 text-base font-semibold">Nova versão</p>
        <button
          type="button"
          disabled={updating}
          onClick={() => {
            setUpdating(true)
            void updateNow()
          }}
          className="press h-11 shrink-0 rounded-sm bg-ink px-4 text-base font-semibold text-chalk disabled:text-muted"
        >
          {updating ? 'Atualizando…' : 'Atualizar'}
        </button>
      </div>
    </div>
  )
}
