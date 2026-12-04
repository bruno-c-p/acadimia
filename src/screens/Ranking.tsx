import { useQuery } from 'convex/react'
import { Suspense, useState } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { formatKg, todayKey, weekRange } from '../lib/date'
import { dayStandings, exercisesDone, podiumHeight, rank, shareOfLeader, type Day, type Standing } from '../lib/score'
import { summarize, type ShareSummary } from '../lib/shareCard'
import { Eyebrow, TabScreen, Title } from '../lib/ui'
import { lazyScreen } from '../lib/lazy'

const ShareSheet = lazyScreen(() => import('./ShareSheet'))
import { RankingListSkeleton } from './Skeletons'

type Period = 'today' | 'week' | 'all'
const PERIODS: { id: Period; label: string }[] = [
  { id: 'today', label: 'Hoje' },
  { id: 'week', label: 'Semana' },
  { id: 'all', label: 'Geral' },
]

function initials(name: string): string {
  return name.slice(0, 2).toUpperCase()
}

/** Volume ranking for today (live), this week or all time. */
export default function Ranking({ day, groupId }: { day: Day; groupId: Id<'groups'> }) {
  const [period, setPeriod] = useState<Period>('today')
  const [sharing, setSharing] = useState<ShareSummary | null>(null)
  const range = period === 'week' ? weekRange() : {}
  const totals = useQuery(api.ranking.totals, period === 'today' ? 'skip' : { groupId, ...range })

  let standings: Standing[] | undefined
  if (period === 'today') standings = dayStandings(day)
  else if (totals != null) standings = rank(totals, new Map(totals.map((row) => [row.userId, row.volume])))

  const scored = standings?.filter((member) => member.position !== null) ?? []
  const podium = scored.length >= 3 ? scored.slice(0, 3) : []
  const rest = standings?.filter((member) => !podium.includes(member)) ?? []
  // Podium order on screen: 2nd, 1st, 3rd.
  const steps = podium.length === 3 ? [podium[1], podium[0], podium[2]] : []
  // Steps and bars are sized by volume against the leader, not by position.
  const leader = scored[0]?.volume ?? 0
  const sizes = ['text-4xl', 'text-5xl', 'text-3xl']
  const done = exercisesDone(day)

  return (
    <TabScreen current="ranking" isAdmin={day.isAdmin}>
      <div className="flex items-end justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <Eyebrow>
            {day.group.name} · {day.members.length} {day.members.length === 1 ? 'pessoa' : 'pessoas'}
          </Eyebrow>
          <Title>Ranking</Title>
        </div>
        <button
          type="button"
          aria-label="Compartilhar ranking"
          onClick={() => setSharing(summarize(day, todayKey()))}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-line-strong bg-surface-2 text-chalk"
        >
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 15V3M7 8l5-5 5 5M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
          </svg>
        </button>
      </div>

      {sharing !== null && (
        <Suspense fallback={null}>
          <ShareSheet
            summary={sharing}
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
        // One row per member, with the podium once there are enough people for one.
        <RankingListSkeleton rows={day.members.length} podium={day.members.length >= 3} />
      ) : (
        <>
          {steps.length === 3 && (
            <div className="mt-[22px] grid grid-cols-3 items-end gap-2.5 border-b border-line">
              {steps.map((member, at) => (
                <div key={member.userId} className="flex flex-col items-center gap-2">
                  {at === 1 && (
                    <svg role="img" aria-label={period === 'today' ? 'Líder do dia' : period === 'week' ? 'Líder da semana' : 'Líder geral'} width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-lime">
                      <path d="M4 18l-1-10 5 4 4-7 4 7 5-4-1 10z" />
                    </svg>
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
                    <span className={`text-[13px] ${at === 1 ? 'font-semibold' : 'text-muted'}`}>{formatKg(member.volume)} kg</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          <ol className="m-0 mt-3.5 flex list-none flex-col gap-1.5 p-0">
            {rest.map((member) => (
              <li key={member.userId} className={`relative flex h-[52px] items-center gap-3 overflow-hidden rounded-xl px-3.5 ${member.isMe && member.position !== null ? 'bg-lime text-ink' : 'bg-surface'}`}>
                {member.position !== null && leader > 0 && (
                  // Bar against the leader's volume, like on the share image.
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
                <span className={`w-[84px] text-right font-display text-[22px] font-bold ${member.position === null ? 'text-muted' : ''}`}>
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

export function RankingFootnote({ period }: { period: Period }) {
  return (
    <p className="mt-3.5 mb-0 text-xs leading-[1.45] text-muted">
      Volume = carga × repetições, somando todas as séries de todos os exercícios
      {period === 'today' ? ' do dia. O placar fecha às 23:59.' : period === 'week' ? ' de segunda a domingo.' : ' desde o começo do grupo.'}
    </p>
  )
}
