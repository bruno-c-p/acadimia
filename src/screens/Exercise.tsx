import { useQuery } from 'convex/react'
import type { FunctionReturnType } from 'convex/server'
import { useEffect } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { count, formatKg, shortDate } from '../lib/date'
import { chartPoints } from '../lib/history'
import { dayHref } from '../lib/router'
import { ExerciseSkeleton } from './Skeletons'
import { BackButton, BackLink, ErrorNote, Header, LIST, Notice, ROW, RowText, Screen, Section } from '../lib/ui'
import { scrollAppToTop } from '../lib/viewport'

const WIDTH = 320
const HEIGHT = 140

export default function Exercise({ groupId, name, today }: { groupId: Id<'groups'>; name: string; today: string }) {
  const data = useQuery(api.history.exercise, { groupId, name, today })

  useEffect(() => {
    scrollAppToTop()
  }, [])

  return (
    <Screen>
      <Header
        back={window.history.length > 1 ? <BackButton onClick={() => window.history.back()} label="Voltar" /> : <BackLink href="#/perfil" label="Voltar para o perfil" />}
        title={data?.name ?? name}
      />

      {data === undefined ? (
        <ExerciseSkeleton />
      ) : data === null ? (
        <ErrorNote>Você não está mais neste grupo.</ErrorNote>
      ) : data.points.length === 0 ? (
        <Notice>Nenhuma série deste exercício ainda.</Notice>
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
  const kgs = points.map((point) => point.kg)
  const dots = chartPoints(kgs, WIDTH, HEIGHT)
  const line = dots.map((dot, i) => `${i === 0 ? 'M' : 'L'}${dot.x.toFixed(1)},${dot.y.toFixed(1)}`).join(' ')
  const recordAt = record === null ? -1 : points.findIndex((point) => point.date === record.date)
  const change = last.kg - first.kg

  return (
    <>
      <div className="mt-6 grid grid-cols-2 gap-4">
        <div className="flex flex-col">
          <span className="text-xs font-semibold tracking-label text-muted uppercase">Recorde</span>
          <span className="font-display text-xl font-bold text-lime">{record === null ? '–' : `${formatKg(record.kg)} kg × ${record.reps}`}</span>
          <span className="text-xs text-muted">{record === null ? '' : shortDate(record.date)}</span>
        </div>
        <div className="flex flex-col">
          <span className="text-xs font-semibold tracking-label text-muted uppercase">Última vez</span>
          <span className="font-display text-xl font-bold">
            {formatKg(last.kg)} kg × {last.reps}
          </span>
          <span className="text-xs text-muted">{shortDate(last.date)}</span>
        </div>
      </div>

      <Section title="Carga máxima" aside={points.length > 1 ? `${change > 0 ? '+' : ''}${formatKg(change)} kg em ${count(points.length, 'treino', 'treinos')}` : undefined}>
        <div className="rounded-lg bg-surface p-4">
          <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="block h-36 w-full overflow-visible" role="img" aria-label={`Carga máxima em ${points.length} treinos, de ${formatKg(first.kg)} a ${formatKg(last.kg)} kg`}>
            {dots.length > 1 && <path d={line} fill="none" className="stroke-lime" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />}
            {dots.map((dot, i) => (
              <circle
                key={points[i].date}
                cx={dot.x}
                cy={dot.y}
                r={i === recordAt ? 5 : points.length > 30 ? 0 : 3}
                className={i === recordAt ? 'fill-lime stroke-surface' : 'fill-chalk'}
                strokeWidth={i === recordAt ? 2 : 0}
              />
            ))}
          </svg>
          <div className="mt-2 flex justify-between text-xs text-muted">
            <span>{shortDate(first.date)}</span>
            <span>{formatKg(Math.max(...kgs))} kg máx.</span>
            {points.length > 1 && <span>{shortDate(last.date)}</span>}
          </div>
        </div>
      </Section>

      <Section title="Últimas vezes">
        <ol className={LIST}>
          {sessions.map((session) => (
            <li key={session.date}>
              <a href={dayHref(session.date)} className={ROW}>
                <RowText
                  title={
                    <>
                      {shortDate(session.date)}
                      {record !== null && session.date === record.date && <span className="ml-2 text-xs font-bold text-lime">PR</span>}
                    </>
                  }
                  meta={session.sets.map((set) => `${formatKg(set.kg)}×${set.reps}`).join(' · ')}
                />
                <span className="font-display text-lg font-bold">{formatKg(session.volume)} kg</span>
              </a>
            </li>
          ))}
        </ol>
      </Section>
    </>
  )
}
