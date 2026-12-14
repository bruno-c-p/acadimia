import { useEffect, useRef, type PointerEvent, type ReactNode } from 'react'
import { SHARE_SIZES, type ShareFormat } from '../lib/shareCard'
import { PULSE } from '../lib/skeleton'
import { ErrorNote, PrimaryButton, TextButton } from '../lib/ui'

export type CardImage = { status: 'ready'; blob: Blob; url: string } | { status: 'failed' }

// Folha que sobe de baixo, fecha arrastando pra baixo ou tocando fora.
export function BottomSheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    dialogRef.current?.showModal()
  }, [])

  const drag = useRef<{ id: number; startY: number; startTime: number; dy: number; active: boolean } | null>(null)
  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    drag.current = { id: event.pointerId, startY: event.clientY, startTime: event.timeStamp, dy: 0, active: false }
  }
  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const state = drag.current
    const dialog = dialogRef.current
    if (state === null || dialog === null || event.pointerId !== state.id) return
    state.dy = Math.max(0, event.clientY - state.startY)
    if (!state.active) {
      if (event.clientY - state.startY < -8) drag.current = null
      if (state.dy <= 8) return
      state.active = true
      event.currentTarget.setPointerCapture(event.pointerId)
      dialog.style.transition = 'none'
    }
    dialog.style.transform = `translateY(${state.dy}px)`
  }
  function onPointerEnd(event: PointerEvent<HTMLDivElement>) {
    const state = drag.current
    const dialog = dialogRef.current
    if (state === null || dialog === null || event.pointerId !== state.id) return
    drag.current = null
    if (!state.active) return
    const speed = state.dy / Math.max(1, event.timeStamp - state.startTime)
    const dismiss = event.type === 'pointerup' && (state.dy > event.currentTarget.offsetHeight / 4 || (speed > 0.5 && state.dy > 24))
    dialog.style.transition = ''
    if (!dismiss) {
      dialog.style.transform = ''
      return
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      dialog.close()
      return
    }
    dialog.style.transform = 'translateY(100%)'
    dialog.addEventListener('transitionend', () => dialog.close(), { once: true })
    setTimeout(() => dialog.open && dialog.close(), 400)
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="share-title"
      onClose={onClose}
      onClick={(event) => event.target === dialogRef.current && dialogRef.current.close()}
      className="share-sheet w-full max-w-none bg-transparent text-chalk"
    >
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        className="sheet-body mx-auto flex max-h-dvh w-full max-w-column touch-none flex-col gap-3 rounded-t-lg bg-surface px-4 pt-3 pb-safe lg:rounded-lg"
      >
        <span aria-hidden="true" className="mx-auto h-1 w-8 rounded-full bg-muted lg:hidden" />
        <h2 id="share-title" className="display-md uppercase">
          {title}
        </h2>
        {children}
      </div>
    </dialog>
  )
}

export function CardPreview({ format, image, alt, empty }: { format: ShareFormat; image: CardImage | undefined; alt: string; empty?: ReactNode }) {
  const { width, height } = SHARE_SIZES[format]
  return (
    <>
      <div className="sheet-preview relative">
        <div className="sheet-preview-box absolute inset-0 flex items-center justify-center">
          <div
            className="relative overflow-hidden rounded-md bg-ink"
            style={{ aspectRatio: `${width} / ${height}`, width: `min(100cqw, ${(width / height) * 100}cqh)` }}
          >
            {empty !== undefined ? (
              <span className="absolute inset-0 flex items-center justify-center p-4 text-center text-base text-muted">{empty}</span>
            ) : image === undefined ? (
              <span role="status" className={`absolute inset-0 bg-surface ${PULSE}`}>
                <span className="sr-only">Gerando imagem…</span>
              </span>
            ) : (
              image.status === 'ready' && <img src={image.url} alt={alt} draggable={false} className="block h-full w-full select-none" />
            )}
          </div>
        </div>
      </div>
      {empty === undefined && image?.status === 'failed' && <ErrorNote>Não deu pra gerar a imagem neste navegador.</ErrorNote>}
    </>
  )
}

export function SheetActions({ ready, sharable, onShare }: { ready: boolean; sharable: boolean; onShare: () => void }) {
  return (
    <>
      <PrimaryButton type="button" disabled={!ready} onClick={onShare}>
        {sharable ? 'Compartilhar' : 'Baixar imagem'}
      </PrimaryButton>
      <TextButton type="button" quiet onClick={(event) => event.currentTarget.closest('dialog')?.close()}>
        Fechar
      </TextButton>
    </>
  )
}
