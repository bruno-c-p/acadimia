import { useEffect, useRef, useState } from 'react'
import { renderShareImage, shareImage, SHARE_SIZES, type ShareFormat, type ShareKind, type ShareSummary } from '../lib/shareCard'
import { ErrorNote, PrimaryButton, TextButton } from '../lib/ui'

type Rendered = { blob: Blob; url: string }
type Key = `${ShareKind}-${ShareFormat}`

const KINDS: { value: ShareKind; label: string }[] = [
  { value: 'workout', label: 'Meu treino' },
  { value: 'ranking', label: 'Ranking do dia' },
]

const FORMATS: { value: ShareFormat; label: string }[] = [
  { value: 'square', label: 'Quadrado 1:1' },
  { value: 'story', label: 'Stories 9:16' },
]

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
 * Bottom sheet that turns the day into an image: my workout or the day's
 * ranking, square or Stories. Shows the preview, then shares (or downloads
 * where sharing files isn't supported). Every image is drawn up front so the
 * tap goes straight to the share sheet.
 */
export default function ShareSheet({
  summary,
  fileDate,
  initialKind = 'workout',
  onClose,
}: {
  summary: ShareSummary
  fileDate: string
  initialKind?: ShareKind
  onClose: () => void
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [kind, setKind] = useState<ShareKind>(initialKind)
  const [format, setFormat] = useState<ShareFormat>('square')
  const [images, setImages] = useState<Partial<Record<Key, Rendered>>>({})
  const [failed, setFailed] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const [sharable] = useState(canShareFiles)

  useEffect(() => {
    dialogRef.current?.showModal()
  }, [])

  useEffect(() => {
    let alive = true
    const made: Rendered[] = []
    for (const { value: k } of KINDS) {
      for (const { value: f } of FORMATS) {
        renderShareImage(summary, f, k)
          .then((blob) => {
            const rendered = { blob, url: URL.createObjectURL(blob) }
            made.push(rendered)
            if (alive) setImages((current) => ({ ...current, [`${k}-${f}`]: rendered }))
            else URL.revokeObjectURL(rendered.url)
          })
          .catch(() => alive && setFailed(true))
      }
    }
    return () => {
      alive = false
      for (const rendered of made) URL.revokeObjectURL(rendered.url)
    }
  }, [summary])

  const current = images[`${kind}-${format}`]
  const { width, height } = SHARE_SIZES[format]

  async function share() {
    if (current === undefined) return
    setNote(null)
    const result = await shareImage(current.blob, `acadimia-${kind === 'ranking' ? 'ranking' : 'treino'}-${fileDate}-${format === 'story' ? 'stories' : 'quadrado'}.png`)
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
      <div className="mx-auto flex max-h-[100dvh] w-full max-w-md flex-col gap-3.5 rounded-t-[28px] border-t border-line bg-surface px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <span aria-hidden="true" className="mx-auto h-1 w-10 rounded-full bg-line-strong" />
        <h2 id="share-title" className="m-0 font-display text-[28px] leading-none font-bold uppercase">
          Compartilhar
        </h2>

        <div role="group" aria-label="O que compartilhar" className="grid grid-cols-2 gap-1 rounded-2xl bg-ink p-1">
          {KINDS.map((option) => (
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

        <div className="flex min-h-0 flex-1 items-center justify-center">
          <div
            className="relative max-h-[46dvh] max-w-full overflow-hidden rounded-2xl border border-line bg-ink"
            style={{ aspectRatio: `${width} / ${height}`, height: format === 'story' ? '46dvh' : undefined, width: format === 'square' ? 'min(100%, 46dvh)' : undefined }}
          >
            {current !== undefined ? (
              <img src={current.url} alt={`Prévia da imagem ${format === 'story' ? 'para Stories' : 'quadrada'} com ${kind === 'ranking' ? 'o ranking do dia' : 'o seu treino de hoje'}`} className="block h-full w-full" />
            ) : (
              <span className="absolute inset-0 flex items-center justify-center text-sm text-muted">{failed ? '' : 'Gerando imagem…'}</span>
            )}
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
