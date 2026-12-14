import { useQuery } from 'convex/react'
import { useEffect, useRef, useState } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { recapPeriods } from '../lib/recap'
import { drawRecapCard } from '../lib/recapCard'
import { SHARE_FORMATS, canShareFiles, renderCard, shareImage, type ShareFormat } from '../lib/shareCard'
import { Segmented } from '../lib/ui'
import { BottomSheet, CardPreview, SheetActions, type CardImage } from './BottomSheet'


export default function RecapSheet({ groupId, onClose }: { groupId: Id<'groups'>; onClose: () => void }) {
  const [{ periods, initial }] = useState(() => recapPeriods())
  const [periodId, setPeriodId] = useState(initial)
  const period = periods.find((item) => item.id === periodId) ?? periods[0]
  const [format, setFormat] = useState<ShareFormat>('story')
  const recap = useQuery(api.recap.get, { groupId, from: period.from, to: period.to })
  const [image, setImage] = useState<{ key: string; image: CardImage } | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const [sharable] = useState(canShareFiles)
  const key = `${period.id}-${format}`

  const shown = useRef<string | null>(null)
  useEffect(() => {
    if (recap == null || recap.days === 0) return
    let cancelled = false
    renderCard(format, (ctx) => drawRecapCard(ctx, recap, period, format))
      .then((blob) => {
        if (cancelled) return
        if (shown.current !== null) URL.revokeObjectURL(shown.current)
        const url = URL.createObjectURL(blob)
        shown.current = url
        setImage({ key, image: { status: 'ready', blob, url } })
      })
      .catch(() => !cancelled && setImage({ key, image: { status: 'failed' } }))
    return () => {
      cancelled = true
    }
  }, [recap, period, format, key])
  useEffect(
    () => () => {
      if (shown.current !== null) URL.revokeObjectURL(shown.current)
    },
    [],
  )

  const shownImage = image !== null && image.key === key ? image.image : undefined
  const current = shownImage?.status === 'ready' ? shownImage : undefined
  const empty = recap === null ? 'Não deu pra carregar a retrospectiva.' : recap !== undefined && recap.days === 0 ? `Nenhum treino ${period.phrase} ainda.` : undefined

  async function share() {
    if (current === undefined) return
    setNote(null)
    const result = await shareImage(current.blob, `acadimia-retrospectiva-${period.id}-${format === 'story' ? 'stories' : 'quadrado'}.png`)
    if (result === 'downloaded') setNote('Imagem salva nos downloads.')
  }

  return (
    <BottomSheet title="Retrospectiva" onClose={onClose}>
      <Segmented label="Período" options={periods.map((item) => ({ value: item.id, label: item.label }))} value={period.id} onChange={setPeriodId} onInk={false} />
      <Segmented label="Formato da imagem" options={SHARE_FORMATS} value={format} onChange={setFormat} onInk={false} />
      <CardPreview
        format={format}
        image={shownImage}
        empty={empty}
        alt={`Prévia da retrospectiva de ${period.kind === 'year' ? period.label : period.label.toLowerCase()} ${format === 'story' ? 'para Stories' : 'em formato quadrado'}`}
      />
      {note !== null && (
        <span role="status" className="text-center text-sm font-semibold">
          {note}
        </span>
      )}
      <SheetActions ready={current !== undefined && empty === undefined} sharable={sharable} onShare={() => void share()} />
    </BottomSheet>
  )
}
