import { useEffect, useRef, useState } from 'react'
import { renderShareImage, shareImage, SHARE_SIZES, type ShareFormat, type ShareSummary } from '../lib/shareCard'
import { ErrorNote, PrimaryButton, TextButton } from '../lib/ui'

type Rendered = { blob: Blob; url: string }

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
 * Bottom sheet that turns the day into an image: pick square or Stories, see
 * the preview, then share (or download where sharing files isn't supported).
 * Both images are drawn up front so the tap goes straight to the share sheet.
 */
export default function ShareSheet({ summary, fileDate, onClose }: { summary: ShareSummary; fileDate: string; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [format, setFormat] = useState<ShareFormat>('square')
  const [images, setImages] = useState<Partial<Record<ShareFormat, Rendered>>>({})
  const [failed, setFailed] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const [sharable] = useState(canShareFiles)

  useEffect(() => {
    dialogRef.current?.showModal()
  }, [])

  useEffect(() => {
    let alive = true
    const made: Rendered[] = []
    for (const option of FORMATS) {
      renderShareImage(summary, option.value)
        .then((blob) => {
          const rendered = { blob, url: URL.createObjectURL(blob) }
          made.push(rendered)
          if (alive) setImages((current) => ({ ...current, [option.value]: rendered }))
          else URL.revokeObjectURL(rendered.url)
        })
        .catch(() => alive && setFailed(true))
    }
    return () => {
      alive = false
      for (const rendered of made) URL.revokeObjectURL(rendered.url)
    }
  }, [summary])

  const current = images[format]
  const { width, height } = SHARE_SIZES[format]

  async function share() {
    if (current === undefined) return
    setNote(null)
    const result = await shareImage(current.blob, `acadimia-${fileDate}-${format === 'story' ? 'stories' : 'quadrado'}.png`)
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
          Compartilhar treino
        </h2>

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
            className="relative max-h-[52dvh] max-w-full overflow-hidden rounded-2xl border border-line bg-ink"
            style={{ aspectRatio: `${width} / ${height}`, height: format === 'story' ? '52dvh' : undefined, width: format === 'square' ? 'min(100%, 52dvh)' : undefined }}
          >
            {current !== undefined ? (
              <img src={current.url} alt={`Prévia da imagem ${format === 'story' ? 'para Stories' : 'quadrada'} com o seu treino de hoje`} className="block h-full w-full" />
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
