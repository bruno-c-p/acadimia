import { useQuery } from 'convex/react'
import { Suspense, useEffect, useState } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { formatKg, todayKey, weekRange } from '../lib/date'
import { dayStandings, exercisesDone, podiumHeight, rank, shareOfLeader, type Day, type Standing } from '../lib/score'
import { Header, ROW, ROW_NAME, ROW_RANK, ROW_VALUE, Segmented, TabScreen } from '../lib/ui'
import { lazyScreen } from '../lib/lazy'
import { prefetch } from '../lib/convex'
import { ShareButton } from './ShareButton'
import { loadShareSheet } from './loaders'
import { RankingListSkeleton } from './Skeletons'

const ShareSheet = lazyScreen(loadShareSheet)

type Period = 'today' | 'week' | 'all'

const PERIODS: { value: Period; label: string }[] = [
  { value: 'today', label: 'Hoje' },
  { value: 'week', label: 'Semana' },
  { value: 'all', label: 'Geral' },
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
  const done = exercisesDone(day)

  return (
    <TabScreen current="ranking" isAdmin={day.isAdmin}>
      <Header title="Ranking">
        <ShareButton label="Compartilhar ranking" onClick={() => setSharing(day)} />
      </Header>

      {sharing !== null && (
        <Suspense fallback={null}>
          <ShareSheet day={sharing} fileDate={todayKey()} groupId={groupId} hasWorkout={day.workout !== null} initialKind={period} onClose={() => setSharing(null)} />
        </Suspense>
      )}

      <div className="mt-4">
        <Segmented label="Período" options={PERIODS} value={period} onChange={setPeriod} />
      </div>

      {standings === undefined ? (
        <RankingListSkeleton rows={day.members.length} podium={day.members.length >= 3} />
      ) : (
        <>
          {steps.length === 3 && (
            <div className="mt-6 grid grid-cols-3 items-end gap-2 border-b border-surface">
              {steps.map((member, at) => (
                <div key={member.userId} className="flex min-w-0 flex-col items-center gap-1">
                  <span className={`max-w-full truncate text-base font-semibold ${member.isMe ? 'text-lime' : ''}`}>{member.isMe ? 'Você' : member.nickname}</span>
                  <div
                    style={{ height: podiumHeight(member.volume, leader) }}
                    className={`flex w-full flex-col items-center justify-center rounded-t-md ${at === 1 ? 'bg-lime text-ink' : 'bg-surface'}`}
                  >
                    <span className={at === 1 ? 'display-lg' : 'display-md'}>{member.position}º</span>
                    <span className="text-sm font-semibold">{formatKg(member.volume)} kg</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          <ol className="mt-2">
            {rest.map((member) => (
              <li key={member.userId} className={`relative ${ROW} ${member.isMe ? 'text-lime' : member.position === null ? 'text-muted' : ''}`}>
                {/* O fio da linha é também a barra: o quanto do volume do líder esta pessoa fez. */}
                {member.position !== null && leader > 0 && (
                  <span
                    aria-hidden="true"
                    style={{ width: `${shareOfLeader(member.volume, leader) * 100}%` }}
                    className={`absolute -bottom-px left-0 border-b-2 ${member.isMe ? 'border-lime' : 'border-muted'}`}
                  />
                )}
                <span className={ROW_RANK}>{member.position !== null ? `${member.position}º` : '–'}</span>
                <span className={`truncate ${ROW_NAME}`}>{member.isMe ? 'Você' : member.nickname}</span>
                {member.position !== null && period === 'today' && day.exercises.length > 0 && (
                  <span className="text-sm text-muted">
                    {done.get(member.userId) ?? 0}/{day.exercises.length}
                  </span>
                )}
                {member.position !== null && <span className={ROW_VALUE}>{formatKg(member.volume)} kg</span>}
              </li>
            ))}
          </ol>
        </>
      )}
    </TabScreen>
  )
}
