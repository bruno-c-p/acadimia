import { useQuery } from 'convex/react'
import type { FunctionReturnType } from 'convex/server'
import { useEffect } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { count, formatKg, shortDate } from '../lib/date'
import { chartPoints } from '../lib/history'
import { dayHref } from '../lib/router'
import { ExerciseSkeleton } from './Skeletons'
import { BackLink, Empty, ErrorNote, Header, Hero, ROW, ROW_VALUE, Screen, SectionTitle } from '../lib/ui'
import { scrollAppToTop } from '../lib/viewport'

const WIDTH = 320
const HEIGHT = 140

export default function Exercise({ groupId, name, today, isAdmin, solo }: { groupId: Id<'groups'>; name: string; today: string; isAdmin: boolean; solo: boolean }) {
  const data = useQuery(api.history.exercise, { groupId, name, today })

  useEffect(() => {
    scrollAppToTop()
  }, [])

  return (
    <Screen current="profile" isAdmin={isAdmin} solo={solo}>
      <Header back={<BackLink href="#/perfil" label="Voltar" anywhere />} title={data?.name ?? name} />

      {data === undefined ? (
        <ExerciseSkeleton />
      ) : data === null ? (
        <ErrorNote>Você não está mais neste grupo.</ErrorNote>
      ) : data.points.length === 0 ? (
        <Empty>Nenhuma série registrada neste exercício.</Empty>
      ) : (
        <Body data={data} />
      )}
    </Screen>
  )
}

type Data = NonNullable<FunctionReturnType<typeof api.history.exercise>>

function Body({ data }: { data: Data }) {
  const { points, record, sessions } = data
  const last = points[points.length - 1]
  const first = points[0]
  const dots = chartPoints(points.map((point) => point.kg), WIDTH, HEIGHT)
  const line = dots.map((dot, i) => `${i === 0 ? 'M' : 'L'}${dot.x.toFixed(1)},${dot.y.toFixed(1)}`).join(' ')
  const recordAt = record === null ? -1 : points.findIndex((point) => point.date === record.date)
  const change = last.kg - first.kg

  return (
    <>
      <Hero className="mt-4" title={record === null ? '–' : `${formatKg(record.kg)} kg × ${record.reps}`} caption={record === null ? undefined : `Recorde · ${shortDate(record.date)}`} />

      {/* h-6: a linha tem a altura do título. Alinhados pela base, os dois textos passavam 1px dela. */}
      <div className="mt-8 mb-1 flex h-6 items-baseline justify-between gap-3">
        <h2 className="display-sm text-muted uppercase">Carga máxima</h2>
        {points.length > 1 && (
          <span className="text-sm font-semibold">
            {change > 0 ? '+' : ''}
            {formatKg(change)} kg
          </span>
        )}
      </div>
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="block h-auto w-full overflow-visible" role="img" aria-label={`Carga máxima em ${count(points.length, 'treino', 'treinos')}, de ${formatKg(first.kg)} a ${formatKg(last.kg)} kg`}>
        {dots.length > 1 && <path d={line} fill="none" className="stroke-lime" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />}
        {dots.map((dot, i) => (
          <circle
            key={points[i].date}
            cx={dot.x}
            cy={dot.y}
            r={i === recordAt ? 5 : points.length > 30 ? 0 : 3}
            className={i === recordAt ? 'fill-lime stroke-ink' : 'fill-chalk'}
            strokeWidth={i === recordAt ? 2 : 0}
          />
        ))}
      </svg>
      <div className="mt-1 flex justify-between text-sm text-muted">
        <span>{shortDate(first.date)}</span>
        {points.length > 1 && <span>{shortDate(last.date)}</span>}
      </div>

      <SectionTitle>{count(sessions.length, 'treino', 'treinos')}</SectionTitle>
      <ol>
        {sessions.map((session) => (
          <li key={session.date}>
            <a href={dayHref(session.date)} className={`press py-1 ${ROW}`}>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-base font-semibold">{shortDate(session.date)}</span>
                <span className="text-sm text-muted">{session.sets.map((set) => `${formatKg(set.kg)}×${set.reps}`).join(' · ')}</span>
              </span>
              <span className={ROW_VALUE}>{formatKg(session.volume)} kg</span>
            </a>
          </li>
        ))}
      </ol>
    </>
  )
}
