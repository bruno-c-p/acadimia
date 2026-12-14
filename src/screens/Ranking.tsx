import { useQuery } from 'convex/react'
import { Suspense, useEffect, useState } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { count, formatKg, todayKey, weekRange } from '../lib/date'
import { dayStandings, exercisesDone, initials, podiumHeight, rank, shareOfLeader, type Day, type Standing } from '../lib/score'
import { Heading, Icon, TabScreen } from '../lib/ui'
import { lazyScreen } from '../lib/lazy'
import { prefetch } from '../lib/convex'
import { ShareButton } from './ShareButton'
import { loadShareSheet } from './loaders'
import { RankingFootnote, type Period } from './RankingFootnote'
import { RankingListSkeleton } from './Skeletons'

const ShareSheet = lazyScreen(loadShareSheet)

const PERIODS: { id: Period; label: string }[] = [
  { id: 'today', label: 'Hoje' },
  { id: 'week', label: 'Semana' },
  { id: 'all', label: 'Geral' },
]

export default function Ranking({ day, groupId }: { day: Day; groupId: Id<'groups'> }) {
  const [period, setPeriod] = useState<Period>('today')
  const [sharing, setSharing] = useState<Day | null>(null)
  const range = period === 'week' ? weekRange() : {}
  const totals = useQuery(api.ranking.totals, period === 'today' ? 'skip' : { groupId, ...range })
  // Semana e Geral já carregam por trás: trocar de aba não passa mais pelo skeleton,
  // que tinha outro tamanho (pódio fixo) e fazia a lista pular duas vezes.
  const weekFrom = weekRange().from
  useEffect(() => {
    const stops = [prefetch(api.ranking.totals, { groupId, ...weekRange() }), prefetch(api.ranking.totals, { groupId })]
    return () => stops.forEach((stop) => stop())
  }, [groupId, weekFrom])

  let standings: Standing[] | undefined
  if (period === 'today') standings = dayStandings(day)
  else if (totals != null) standings = rank(totals, new Map(totals.map((row) => [row.userId, row.volume])))

  const scored = standings?.filter((member) => member.position !== null) ?? []
  const podium = scored.length >= 3 ? scored.slice(0, 3) : []
  const rest = standings?.filter((member) => !podium.includes(member)) ?? []
  const steps = podium.length === 3 ? [podium[1], podium[0], podium[2]] : []
  const leader = scored[0]?.volume ?? 0
  const sizes = ['text-4xl', 'text-5xl', 'text-3xl']
  const done = exercisesDone(day)

  return (
    <TabScreen current="ranking" isAdmin={day.isAdmin}>
      <Heading eyebrow={`${day.group.name} · ${count(day.members.length, 'pessoa', 'pessoas')}`} title="Ranking">
        <ShareButton label="Compartilhar ranking" onClick={() => setSharing(day)} className="shrink-0" />
      </Heading>

      {sharing !== null && (
        <Suspense fallback={null}>
        <ShareSheet
          day={sharing}
          fileDate={todayKey()}
          groupId={groupId}
          hasWorkout={day.workout !== null}
          initialKind={period}
          onClose={() => setSharing(null)}
        />
        </Suspense>
      )}

      <div role="group" aria-label="Período" className="mt-4 grid grid-cols-3 gap-1 rounded-[14px] bg-surface p-1">
        {PERIODS.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={period === item.id}
            onClick={() => setPeriod(item.id)}
            className={`h-11 rounded-[10px] text-sm font-semibold ${period === item.id ? 'bg-chalk text-ink' : 'text-muted'}`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {standings === undefined ? (
        <RankingListSkeleton rows={day.members.length} podium={day.members.length >= 3} />
      ) : (
        <>
          {steps.length === 3 && (
            <div className="mt-[22px] grid grid-cols-3 items-end gap-2.5 border-b border-line">
              {steps.map((member, at) => (
                <div key={member.userId} className="flex flex-col items-center gap-2">
                  {at === 1 && (
                    <Icon d="M4 18l-1-10 5 4 4-7 4 7 5-4-1 10z" size={24} className="text-lime" label={period === 'today' ? 'Líder do dia' : period === 'week' ? 'Líder da semana' : 'Líder geral'} />
                  )}
                  <div className={`flex items-center justify-center rounded-full bg-surface-2 font-display font-bold ${at === 1 ? 'h-14 w-14 text-xl' : 'h-12 w-12 text-lg'} ${member.isMe ? 'border-2 border-lime' : ''}`}>
                    {initials(member.nickname)}
                  </div>
                  <span className="max-w-full truncate text-sm font-semibold">{member.isMe ? 'Você' : member.nickname}</span>
                  <div
                    style={{ height: podiumHeight(member.volume, leader) }}
                    className={`flex w-full flex-col items-center justify-center gap-0.5 rounded-t-[14px] ${at === 1 ? 'bg-lime text-ink' : 'bg-surface-2'}`}
                  >
                    <span className={`font-display leading-none font-bold ${sizes[at]}`}>{member.position}º</span>
                    <span className={`text-[13px] tabular-nums ${at === 1 ? 'font-semibold' : 'text-muted'}`}>{formatKg(member.volume)} kg</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          <ol className="m-0 mt-3.5 flex list-none flex-col gap-1.5 p-0">
            {rest.map((member) => (
              <li key={member.userId} className={`relative flex h-[52px] items-center gap-3 overflow-hidden rounded-xl px-3.5 ${member.isMe && member.position !== null ? 'bg-lime text-ink' : 'bg-surface'}`}>
                {member.position !== null && leader > 0 && (
                  <span
                    aria-hidden="true"
                    style={{ width: `${shareOfLeader(member.volume, leader) * 100}%` }}
                    className={`absolute bottom-0 left-0 h-1 ${member.isMe ? 'bg-ink/25' : member.position === 1 ? 'bg-lime' : 'bg-line-strong'}`}
                  />
                )}
                <span className={`w-7 font-display text-xl font-bold ${member.position === null ? 'text-muted' : ''}`}>
                  {member.position !== null ? `${member.position}º` : '–'}
                </span>
                <span className="flex-1 truncate text-[15px] font-semibold">{member.isMe ? 'Você' : member.nickname}</span>
                {member.position !== null && period === 'today' && day.exercises.length > 0 && (
                  <span className={`text-xs ${member.isMe ? '' : 'text-muted'}`}>
                    {done.get(member.userId) ?? 0} de {day.exercises.length} feitos
                  </span>
                )}
                {member.position === null && <span className="text-xs text-warn">{period === 'today' ? 'ainda não treinou' : 'sem volume'}</span>}
                <span className={`min-w-[84px] shrink-0 text-right font-display text-[22px] font-bold whitespace-nowrap tabular-nums ${member.position === null ? 'text-muted' : ''}`}>
                  {formatKg(member.volume)} kg
                </span>
              </li>
            ))}
          </ol>
        </>
      )}

      <RankingFootnote period={period} />
    </TabScreen>
  )
}
