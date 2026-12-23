import { useEffect, useRef, type PointerEvent, type ReactNode } from 'react'
import { SHARE_SIZES, type ShareFormat } from '../lib/shareCard'
import { ErrorNote, PrimaryButton, TextButton } from '../lib/ui'

export type CardImage = { status: 'ready'; blob: Blob; url: string } | { status: 'failed' }

// Folha que sobe de baixo, fecha arrastando pra baixo ou tocando fora.
export function BottomSheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    dialogRef.current?.showModal()
  }, [])

  // O teclado do celular cobre o pé da página sem encolher ela: sobe a folha pra cima dele.
  useEffect(() => {
    const viewport = window.visualViewport
    if (viewport == null) return
    const lift = () => {
      const covered = viewport.scale > 1.01 ? 0 : Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop)
      dialogRef.current?.style.setProperty('--keyboard', `${Math.round(covered)}px`)
    }
    lift()
    viewport.addEventListener('resize', lift)
    viewport.addEventListener('scroll', lift)
    return () => {
      viewport.removeEventListener('resize', lift)
      viewport.removeEventListener('scroll', lift)
    }
  }, [])

  // Selecionar o texto de um campo e soltar fora da folha também gera clique no fundo: só fecha se o toque começou lá.
  const pressedOutside = useRef(false)

  const drag = useRef<{ id: number; startY: number; startTime: number; dy: number; active: boolean } | null>(null)
  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    if (event.target instanceof Element && event.target.closest('input') !== null) return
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
      aria-labelledby="sheet-title"
      onClose={onClose}
      onPointerDown={(event) => {
        pressedOutside.current = event.target === dialogRef.current
      }}
      onClick={(event) => event.target === dialogRef.current && pressedOutside.current && dialogRef.current.close()}
      className="share-sheet m-0 mt-auto w-full max-w-none border-0 bg-transparent p-0 text-chalk"
    >
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        className="sheet-body mx-auto flex max-h-[calc(100dvh-var(--keyboard,0px))] w-full max-w-md touch-none flex-col gap-3.5 rounded-t-[28px] border-t border-line bg-surface px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <span aria-hidden="true" className="mx-auto h-1 w-10 rounded-full bg-line-strong" />
        <h2 id="sheet-title" className="m-0 font-display text-[28px] leading-none font-bold uppercase">
          {title}
        </h2>
        {children}
      </div>
    </dialog>
  )
}

export function Choices<T extends string>({ label, options, value, onChange, tone = 'chalk' }: { label: string; options: { value: T; label: string }[]; value: T; onChange: (value: T) => void; tone?: 'chalk' | 'surface' }) {
  return (
    <div role="group" aria-label={label} className={`grid gap-1 rounded-2xl bg-ink p-1 ${options.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={`h-11 rounded-xl text-sm font-semibold transition-colors duration-150 ${option.value === value ? (tone === 'chalk' ? 'bg-chalk text-ink' : 'bg-surface-2 text-chalk') : 'text-muted'}`}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

export function CardPreview({ format, image, alt, empty }: { format: ShareFormat; image: CardImage | undefined; alt: string; empty?: ReactNode }) {
  const { width, height } = SHARE_SIZES[format]
  return (
    <>
      <div className="sheet-preview relative min-h-0 shrink grow-0 basis-[46dvh]">
        <div className="absolute inset-0 flex items-center justify-center [container-type:size]">
          <div
            className="relative overflow-hidden rounded-2xl border border-line bg-ink"
            style={{ aspectRatio: `${width} / ${height}`, width: `min(100cqw, ${(width / height) * 100}cqh)` }}
          >
            {empty !== undefined ? (
              <span className="absolute inset-0 flex items-center justify-center p-5 text-center text-sm leading-snug text-muted">{empty}</span>
            ) : image === undefined ? (
              <span role="status" className="absolute inset-0 animate-pulse bg-surface-2 motion-reduce:animate-none">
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

export function SheetActions({ note, ready, sharable, onShare }: { note: string | null; ready: boolean; sharable: boolean; onShare: () => void }) {
  return (
    <>
      {note !== null && (
        <span role="status" className="text-center text-[13px] font-semibold text-lime">
          {note}
        </span>
      )}
      <PrimaryButton type="button" disabled={!ready} onClick={onShare}>
        {sharable ? 'Compartilhar' : 'Baixar imagem'}
      </PrimaryButton>
      <TextButton type="button" className="h-10" onClick={(event) => event.currentTarget.closest('dialog')?.close()}>
        Fechar
      </TextButton>
    </>
  )
}
