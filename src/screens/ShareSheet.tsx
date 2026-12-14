import { useQuery } from 'convex/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { weekRange } from '../lib/date'
import { rank } from '../lib/score'
import type { Day } from '../lib/score'
import { canShareFiles, renderShareImage, shareImage, rankingCard, SHARE_FORMATS as FORMATS, summarize, type RankingCard, type ShareFormat, type ShareKind } from '../lib/shareCard'
import { ErrorNote, Segmented } from '../lib/ui'
import { BottomSheet, CardPreview, SheetActions } from './BottomSheet'

type Rendered = { blob: Blob; url: string }
type Key = `${ShareKind}-${ShareFormat}`

const KINDS: { value: ShareKind; label: string }[] = [
  { value: 'workout', label: 'Meu treino' },
  { value: 'today', label: 'Ranking do dia' },
  { value: 'week', label: 'Ranking da semana' },
  { value: 'all', label: 'Ranking geral' },
]
const FILE_NAMES: Record<ShareKind, string> = { workout: 'treino', today: 'ranking-dia', week: 'ranking-semana', all: 'ranking-geral' }

export default function ShareSheet({
  day,
  fileDate,
  groupId,
  hasWorkout,
  initialKind,
  onClose,
}: {
  day: Day
  fileDate: string
  groupId: Id<'groups'>
  hasWorkout: boolean
  initialKind?: ShareKind
  onClose: () => void
}) {
  const [summary] = useState(() => summarize(day, fileDate))
  const kinds = KINDS.filter((option) => hasWorkout || (option.value !== 'workout' && option.value !== 'today'))
  const [kind, setKind] = useState<ShareKind>(kinds.some((option) => option.value === initialKind) ? initialKind! : kinds[0].value)
  const [week] = useState(weekRange)
  const weekTotals = useQuery(api.ranking.totals, { groupId, ...week })
  const allTotals = useQuery(api.ranking.totals, { groupId })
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

  async function share() {
    if (current === undefined) return
    setNote(null)
    const result = await shareImage(current.blob, `acadimia-${FILE_NAMES[kind]}-${fileDate}-${format === 'story' ? 'stories' : 'quadrado'}.png`)
    if (result === 'downloaded') setNote('Imagem salva nos downloads.')
  }

  return (
    <BottomSheet title="Compartilhar" onClose={onClose}>
      <Segmented on="surface" label="O que compartilhar" options={kinds} value={kind} onChange={setKind} />
      <Segmented on="surface" label="Formato da imagem" options={FORMATS} value={format} onChange={setFormat} />
      <CardPreview
        format={format}
        url={current?.url}
        failed={failed}
        alt={`Prévia da imagem ${format === 'story' ? 'para Stories' : 'quadrada'} com ${kind === 'workout' ? 'o seu treino de hoje' : KINDS.find((option) => option.value === kind)?.label.toLowerCase()}`}
      />
      {failed && <ErrorNote>Não deu pra gerar a imagem neste navegador.</ErrorNote>}
      {note !== null && (
        <span role="status" className="text-center text-sm font-semibold text-muted">
          {note}
        </span>
      )}
      <SheetActions ready={current !== undefined} sharable={sharable} onShare={() => void share()} />
    </BottomSheet>
  )
}
