import { useQuery } from 'convex/react'
import type { FunctionReturnType } from 'convex/server'
import { useEffect } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { count, formatKg, shortDate } from '../lib/date'
import { chartPoints } from '../lib/history'
import { dayHref } from '../lib/router'
import { Loading } from '../lib/skeleton'
import { BackLink, Eyebrow, ErrorNote, Icon, Notice, Screen, SectionLabel } from '../lib/ui'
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
      <div className="-mt-2 flex items-center justify-between">
        {window.history.length > 1 ? (
          <button type="button" onClick={() => window.history.back()} aria-label="Voltar" className="-ml-2 flex h-11 w-11 items-center justify-center text-chalk">
            <Icon d="M15 5l-7 7 7 7" size={24} />
          </button>
        ) : (
          <BackLink href="#/perfil" label="Voltar para o perfil" />
        )}
        <Eyebrow>Evolução</Eyebrow>
        <span className="w-11" />
      </div>
      <h1 className="m-0 mt-1 font-display text-[40px] leading-none font-bold uppercase">{data?.name ?? name}</h1>

      {data === undefined ? (
        <Loading className="m-auto text-sm text-muted">Carregando o histórico…</Loading>
      ) : data === null ? (
        <ErrorNote>Você não está mais neste grupo.</ErrorNote>
      ) : data.points.length === 0 ? (
        <Notice>Você ainda não registrou séries deste exercício.</Notice>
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
  const area = dots.length > 1 ? `${line} L${dots[dots.length - 1].x.toFixed(1)},${HEIGHT} L${dots[0].x.toFixed(1)},${HEIGHT} Z` : ''
  const recordAt = record === null ? -1 : points.findIndex((point) => point.date === record.date)
  const change = last.kg - first.kg

  return (
    <>
      <div className="mt-4 grid grid-cols-2 gap-2.5">
        <div className="flex flex-col gap-1 rounded-2xl bg-lime px-3.5 py-3 text-ink">
          <span className="text-xs font-semibold tracking-[0.08em] uppercase">Recorde</span>
          <span className="font-display text-[30px] leading-none font-bold">
            {record === null ? '–' : `${formatKg(record.kg)} kg × ${record.reps}`}
          </span>
          <span className="text-xs">{record === null ? '' : shortDate(record.date)}</span>
        </div>
        <div className="flex flex-col gap-1 rounded-2xl bg-surface px-3.5 py-3">
          <span className="text-xs font-semibold tracking-[0.08em] text-muted uppercase">Última vez</span>
          <span className="font-display text-[30px] leading-none font-bold">
            {formatKg(last.kg)} kg × {last.reps}
          </span>
          <span className="text-xs text-muted">{shortDate(last.date)}</span>
        </div>
      </div>

      <div className="mt-[22px] mb-2.5 flex items-baseline justify-between">
        <SectionLabel>Carga máxima por treino</SectionLabel>
        <span className="text-xs text-muted">{count(points.length, 'treino', 'treinos')}</span>
      </div>
      <div className="rounded-2xl bg-surface px-3 pt-3 pb-2">
        <div className="flex justify-between text-[11px] text-muted">
          <span>{formatKg(Math.max(...kgs))} kg</span>
          {points.length > 1 && (
            <span className={change > 0 ? 'font-semibold text-lime' : change < 0 ? 'font-semibold text-warn' : ''}>
              {change > 0 ? '+' : ''}
              {formatKg(change)} kg desde o primeiro
            </span>
          )}
        </div>
        <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="mt-1 block h-[140px] w-full overflow-visible" role="img" aria-label={`Carga máxima em ${points.length} treinos, de ${formatKg(first.kg)} a ${formatKg(last.kg)} kg`}>
          {area !== '' && <path d={area} className="fill-lime/10" />}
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
        <div className="mt-1 flex justify-between text-[11px] text-muted">
          <span>{shortDate(first.date)}</span>
          {points.length > 1 && <span>{shortDate(last.date)}</span>}
        </div>
      </div>

      <div className="mt-[22px] mb-2.5 flex items-baseline justify-between">
        <SectionLabel>Últimas vezes</SectionLabel>
        <span className="text-xs text-muted">carga × reps</span>
      </div>
      <ol className="m-0 flex list-none flex-col gap-1.5 p-0">
        {sessions.map((session) => (
          <li key={session.date}>
            <a href={dayHref(session.date)} className="flex flex-col gap-1 rounded-xl bg-surface px-3.5 py-2.5 text-chalk no-underline">
              <span className="flex items-baseline justify-between gap-3">
                <span className="text-[15px] font-semibold">
                  {shortDate(session.date)}
                  {record !== null && session.date === record.date && <span className="ml-2 rounded-md bg-lime px-1.5 py-0.5 text-[11px] font-bold text-ink">PR</span>}
                </span>
                <span className="font-display text-lg font-bold">{formatKg(session.volume)} kg</span>
              </span>
              <span className="text-[13px] text-muted">
                {session.sets.map((set) => `${formatKg(set.kg)}×${set.reps}`).join('  ·  ')}
              </span>
            </a>
          </li>
        ))}
      </ol>
    </>
  )
}
