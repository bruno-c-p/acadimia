import { useQuery } from 'convex/react'
import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { weekRange } from '../lib/date'
import { rank } from '../lib/score'
import { renderShareImage, shareImage, SHARE_SIZES, rankingCard, type RankingCard, type ShareFormat, type ShareKind, type ShareSummary } from '../lib/shareCard'
import { ErrorNote, Icon, PrimaryButton, TextButton } from '../lib/ui'

type Rendered = { blob: Blob; url: string }
type Key = `${ShareKind}-${ShareFormat}`

const KINDS: { value: ShareKind; label: string }[] = [
  { value: 'workout', label: 'Meu treino' },
  { value: 'today', label: 'Ranking do dia' },
  { value: 'week', label: 'Ranking da semana' },
  { value: 'all', label: 'Ranking geral' },
]
const FILE_NAMES: Record<ShareKind, string> = { workout: 'treino', today: 'ranking-dia', week: 'ranking-semana', all: 'ranking-geral' }

const FORMATS: { value: ShareFormat; label: string }[] = [
  { value: 'square', label: 'Quadrado 1:1' },
  { value: 'story', label: 'Stories 9:16' },
]

/** The round button in a screen's header that opens the sheet. */
export function ShareButton({ label, onClick, className = '' }: { label: string; onClick: () => void; className?: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={`flex h-11 w-11 items-center justify-center rounded-full border-2 border-line-strong bg-surface-2 text-chalk ${className}`}
    >
      <Icon d="M12 15V3M7 8l5-5 5 5M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
    </button>
  )
}

/** True when this browser can hand an image file to the phone's share sheet. */
function canShareFiles(): boolean {
  if (typeof navigator.canShare !== 'function') return false
  try {
    return navigator.canShare({ files: [new File([''], 'treino.png', { type: 'image/png' })] })
  } catch {
    return false
  }
}

/**
 * Bottom sheet that turns the group into an image: my workout or the ranking
 * of the day (when there is a workout today), or the ranking of the week or
 * of all time (always), square or Stories. Shows the preview, then shares (or downloads
 * where sharing files isn't supported). Every image is drawn up front so the
 * tap goes straight to the share sheet.
 */
export default function ShareSheet({
  summary,
  fileDate,
  groupId,
  hasWorkout,
  initialKind,
  onClose,
}: {
  summary: ShareSummary
  fileDate: string
  groupId: Id<'groups'>
  hasWorkout: boolean
  initialKind?: ShareKind
  onClose: () => void
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const kinds = KINDS.filter((option) => hasWorkout || (option.value !== 'workout' && option.value !== 'today'))
  const [kind, setKind] = useState<ShareKind>(kinds.some((option) => option.value === initialKind) ? initialKind! : kinds[0].value)
  const [week] = useState(weekRange)
  const weekTotals = useQuery(api.ranking.totals, { groupId, ...week })
  const allTotals = useQuery(api.ranking.totals, { groupId })
  // Freeze each ranking at its first answer, so the image doesn't redraw while the sheet is open.
  const [frozen, setFrozen] = useState<{ week?: typeof weekTotals; all?: typeof allTotals }>({})
  if (frozen.week === undefined && weekTotals !== undefined) setFrozen({ ...frozen, week: weekTotals })
  if (frozen.all === undefined && allTotals !== undefined) setFrozen({ ...frozen, all: allTotals })
  const cards = useMemo(() => {
    const fromTotals = (rows: typeof weekTotals) => (rows == null ? undefined : rank(rows, new Map(rows.map((row) => [row.userId, row.volume]))))
    const weekRows = fromTotals(frozen.week)
    const allRows = fromTotals(frozen.all)
    return {
      workout: null,
      today: summary.ranking,
      week: weekRows && rankingCard('week', weekRows, week),
      all: allRows && rankingCard('all', allRows, {}),
    } satisfies Record<ShareKind, RankingCard | null | undefined>
  }, [summary, frozen.week, frozen.all, week])
  const [format, setFormat] = useState<ShareFormat>('square')
  const [images, setImages] = useState<Partial<Record<Key, Rendered>>>({})
  const [failed, setFailed] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const [sharable] = useState(canShareFiles)

  useEffect(() => {
    dialogRef.current?.showModal()
  }, [])

  // Draw each image once, as soon as its data is in (the week and all-time rankings load from the server).
  const started = useRef(new Set<string>())
  const made = useRef<Rendered[]>([])
  const alive = useRef(true)
  useEffect(() => {
    for (const { value: k } of kinds) {
      const card = cards[k]
      if (card === undefined) continue
      for (const { value: f } of FORMATS) {
        const key = `${k}-${f}`
        if (started.current.has(key)) continue
        started.current.add(key)
        renderShareImage(summary, f, card ?? undefined)
          .then((blob) => {
            const rendered = { blob, url: URL.createObjectURL(blob) }
            made.current.push(rendered)
            if (alive.current) setImages((current) => ({ ...current, [key]: rendered }))
          })
          .catch(() => alive.current && setFailed(true))
      }
    }
  })
  useEffect(() => {
    alive.current = true
    const urls = made.current
    return () => {
      alive.current = false
      for (const rendered of urls) URL.revokeObjectURL(rendered.url)
    }
  }, [])

  const current = images[`${kind}-${format}`]
  const { width, height } = SHARE_SIZES[format]

  // Swipe down to close: drag the sheet from anywhere on it; let go past a quarter
  // of its height (or with a quick flick) and it slides away, otherwise it snaps back.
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

  async function share() {
    if (current === undefined) return
    setNote(null)
    const result = await shareImage(current.blob, `acadimia-${FILE_NAMES[kind]}-${fileDate}-${format === 'story' ? 'stories' : 'quadrado'}.png`)
    if (result === 'downloaded') setNote('Imagem salva nos downloads.')
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="share-title"
      onClose={onClose}
      onClick={(event) => event.target === dialogRef.current && dialogRef.current?.close()}
      className="share-sheet m-0 mt-auto w-full max-w-none border-0 bg-transparent p-0 text-chalk"
    >
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        className="mx-auto flex max-h-[100dvh] w-full max-w-md touch-none flex-col gap-3.5 rounded-t-[28px] border-t border-line bg-surface px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <span aria-hidden="true" className="mx-auto h-1 w-10 rounded-full bg-line-strong" />
        <h2 id="share-title" className="m-0 font-display text-[28px] leading-none font-bold uppercase">
          Compartilhar
        </h2>

        <div role="group" aria-label="O que compartilhar" className="grid grid-cols-2 gap-1 rounded-2xl bg-ink p-1">
          {kinds.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={option.value === kind}
              onClick={() => setKind(option.value)}
              className={`h-11 rounded-xl text-sm font-semibold transition-colors duration-150 ${option.value === kind ? 'bg-chalk text-ink' : 'text-muted'}`}
            >
              {option.label}
            </button>
          ))}
        </div>

        <div role="group" aria-label="Formato da imagem" className="grid grid-cols-2 gap-1 rounded-2xl bg-ink p-1">
          {FORMATS.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={option.value === format}
              onClick={() => setFormat(option.value)}
              className={`h-11 rounded-xl text-sm font-semibold transition-colors duration-150 ${option.value === format ? 'bg-surface-2 text-chalk' : 'text-muted'}`}
            >
              {option.label}
            </button>
          ))}
        </div>

        {/* The preview takes up to 46dvh and gives way on short screens, so the
            Stories image never spills over the buttons. It fits inside that box at its own ratio. */}
        <div className="relative min-h-0 shrink grow-0 basis-[46dvh]">
          <div className="absolute inset-0 flex items-center justify-center [container-type:size]">
            <div
              className="relative overflow-hidden rounded-2xl border border-line bg-ink"
              style={{ aspectRatio: `${width} / ${height}`, width: `min(100cqw, ${(width / height) * 100}cqh)` }}
            >
              {current !== undefined ? (
                <img src={current.url} alt={`Prévia da imagem ${format === 'story' ? 'para Stories' : 'quadrada'} com ${kind === 'workout' ? 'o seu treino de hoje' : KINDS.find((option) => option.value === kind)?.label.toLowerCase()}`} draggable={false} className="block h-full w-full select-none" />
              ) : (
                !failed && (
                  <span role="status" className="absolute inset-0 animate-pulse bg-surface-2 motion-reduce:animate-none">
                    <span className="sr-only">Gerando imagem…</span>
                  </span>
                )
              )}
            </div>
          </div>
        </div>

        {failed && <ErrorNote>Não deu pra gerar a imagem neste navegador.</ErrorNote>}
        {note !== null && (
          <span role="status" className="text-center text-[13px] font-semibold text-lime">
            {note}
          </span>
        )}

        <PrimaryButton type="button" disabled={current === undefined} onClick={() => void share()}>
          {sharable ? 'Compartilhar' : 'Baixar imagem'}
        </PrimaryButton>
        <TextButton type="button" className="h-10" onClick={() => dialogRef.current?.close()}>
          Fechar
        </TextButton>
      </div>
    </dialog>
  )
}
