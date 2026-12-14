import { useQuery } from 'convex/react'
import { Suspense, useState } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { formatKg, todayKey, weekRange } from '../lib/date'
import { dayStandings, exercisesDone, rank, type Day, type Standing } from '../lib/score'
import { Header, LIST, Segmented, TabScreen } from '../lib/ui'
import { lazyScreen } from '../lib/lazy'
import { ShareButton } from './ShareButton'
import { RankingListSkeleton } from './Skeletons'

const ShareSheet = lazyScreen(() => import('./ShareSheet'))

export type Period = 'today' | 'week' | 'all'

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

  let standings: Standing[] | undefined
  if (period === 'today') standings = dayStandings(day)
  else if (totals != null) standings = rank(totals, new Map(totals.map((row) => [row.userId, row.volume])))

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

      <div className="mt-6">
        <Segmented label="Período" options={PERIODS} value={period} onChange={setPeriod} />
      </div>

      {standings === undefined ? (
        <RankingListSkeleton rows={day.members.length} />
      ) : (
        <ol className={`mt-4 ${LIST}`}>
          {standings.map((member) => {
            const scored = member.position !== null
            return (
              <li key={member.userId} className="flex min-h-14 items-center gap-3 px-4">
                <span className={`w-8 font-display text-lg font-bold ${!scored ? 'text-muted' : member.position === 1 ? 'text-lime' : ''}`}>
                  {scored ? `${member.position}º` : '–'}
                </span>
                <span className={`min-w-0 flex-1 truncate text-base font-semibold ${member.isMe ? 'text-lime' : ''}`}>{member.isMe ? 'Você' : member.nickname}</span>
                {scored && period === 'today' && day.exercises.length > 0 && (
                  <span className="text-xs text-muted">
                    {done.get(member.userId) ?? 0}/{day.exercises.length}
                  </span>
                )}
                <span className={`w-24 text-right font-display text-lg font-bold ${scored ? '' : 'text-muted'}`}>{formatKg(member.volume)} kg</span>
              </li>
            )
          })}
        </ol>
      )}
    </TabScreen>
  )
}
