import { useEffect, useRef, type PointerEvent, type ReactNode } from 'react'
import { SHARE_SIZES, type ShareFormat } from '../lib/shareCard'
import { PrimaryButton, TextButton } from '../lib/ui'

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
      className="share-sheet m-0 mt-auto w-full max-w-none border-0 bg-transparent p-0 text-chalk"
    >
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        className="mx-auto flex max-h-dvh w-full max-w-md touch-none flex-col gap-4 rounded-t-lg bg-surface px-4 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <span aria-hidden="true" className="mx-auto h-1 w-10 rounded-full bg-muted/40" />
        <h2 id="share-title" className="m-0 font-display text-xl font-bold uppercase">
          {title}
        </h2>
        {children}
      </div>
    </dialog>
  )
}

export function CardPreview({ format, url, alt, failed, empty }: { format: ShareFormat; url: string | undefined; alt: string; failed: boolean; empty?: ReactNode }) {
  const { width, height } = SHARE_SIZES[format]
  return (
    <div className="relative min-h-0 shrink grow-0 basis-[46dvh]">
      <div className="absolute inset-0 flex items-center justify-center [container-type:size]">
        <div
          className="relative overflow-hidden rounded-lg bg-ink"
          style={{ aspectRatio: `${width} / ${height}`, width: `min(100cqw, ${(width / height) * 100}cqh)` }}
        >
          {empty !== undefined ? (
            <span className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-muted">{empty}</span>
          ) : url !== undefined ? (
            <img src={url} alt={alt} draggable={false} className="block h-full w-full select-none" />
          ) : (
            !failed && (
              <span role="status" className="absolute inset-0 animate-pulse bg-ink motion-reduce:animate-none">
                <span className="sr-only">Gerando imagem…</span>
              </span>
            )
          )}
        </div>
      </div>
    </div>
  )
}

export function SheetActions({ ready, sharable, onShare }: { ready: boolean; sharable: boolean; onShare: () => void }) {
  return (
    <>
      <PrimaryButton type="button" disabled={!ready} onClick={onShare}>
        {sharable ? 'Compartilhar' : 'Baixar imagem'}
      </PrimaryButton>
      <TextButton type="button" tone="muted" onClick={(event) => event.currentTarget.closest('dialog')?.close()}>
        Fechar
      </TextButton>
    </>
  )
}
