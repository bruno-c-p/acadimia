import { useQuery } from 'convex/react'
import { useState, type CSSProperties } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { formatKg, weekRange } from '../lib/date'
import { dayStandings, rank, type Day, type Standing } from '../lib/score'
import { Eyebrow, Segmented, TabScreen, Title } from '../lib/ui'

type Period = 'today' | 'week' | 'all'
const PERIODS: { value: Period; label: string }[] = [
  { value: 'today', label: 'Hoje' },
  { value: 'week', label: 'Semana' },
  { value: 'all', label: 'Geral' },
]

function initials(name: string): string {
  return name.slice(0, 2).toUpperCase()
}

/** Volume ranking for today (live), this week or all time. */
export default function Ranking({ day, groupId }: { day: Day; groupId: Id<'groups'> }) {
  const [period, setPeriod] = useState<Period>('today')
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
  const heights = ['h-[100px]', 'h-[140px]', 'h-[76px]']
  const delays = ['60ms', '120ms', '0ms'] // rise 3rd, then 2nd, then 1st

  return (
    <TabScreen current="ranking" isAdmin={day.isAdmin}>
      <div className="flex flex-col gap-0.5">
        <Eyebrow>
          {day.group.name} · {day.members.length} {day.members.length === 1 ? 'pessoa' : 'pessoas'}
        </Eyebrow>
        <Title>Ranking</Title>
      </div>

      <Segmented
        label="Período"
        options={PERIODS}
        value={period}
        onChange={setPeriod}
        gap={4}
        pad={4}
        className="mt-4 rounded-[14px] bg-surface"
        pillClassName="rounded-[10px] bg-chalk"
        optionClassName={(selected) => `h-11 rounded-[10px] text-sm font-semibold ${selected ? 'text-ink' : 'text-muted'}`}
      />

      {standings === undefined ? (
        <p className="mt-6 text-sm text-muted">Carregando…</p>
      ) : (
        <>
          {steps.length === 3 && (
            <div key={period} className="mt-[22px] grid grid-cols-3 items-end gap-2.5 border-b border-line">
              {steps.map((member, at) => (
                <div key={member.userId} className="podium-step flex flex-col items-center gap-2" style={{ '--delay': delays[at] } as CSSProperties}>
                  <div className={`flex h-12 w-12 items-center justify-center rounded-full bg-surface-2 font-display text-lg font-bold ${member.isMe ? 'border-2 border-lime' : ''}`}>
                    {initials(member.nickname)}
                  </div>
                  <span className="max-w-full truncate text-sm font-semibold">{member.isMe ? 'Você' : member.nickname}</span>
                  <div className={`podium-bar flex w-full flex-col items-center justify-center gap-0.5 rounded-t-[14px] ${heights[at]} ${at === 1 ? 'bg-lime text-ink' : 'bg-surface-2'}`}>
                    <span className={`font-display leading-none font-bold ${at === 1 ? 'text-5xl' : 'text-4xl'}`}>{member.position}º</span>
                    <span className={`text-[13px] ${at === 1 ? 'font-semibold' : 'text-muted'}`}>{formatKg(member.volume)} kg</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          <ol className="m-0 mt-3.5 flex list-none flex-col gap-1.5 p-0">
            {rest.map((member) => (
              <li key={member.userId} className={`flex h-[52px] items-center gap-3 rounded-xl px-3.5 ${member.isMe && member.position !== null ? 'bg-lime text-ink' : 'bg-surface'}`}>
                <span className={`w-7 font-display text-xl font-bold ${member.position === null ? 'text-muted' : ''}`}>
                  {member.position !== null ? `${member.position}º` : '–'}
                </span>
                <span className="flex-1 truncate text-[15px] font-semibold">{member.isMe ? 'Você' : member.nickname}</span>
                {member.position === null && <span className="text-xs text-warn">{period === 'today' ? 'ainda não treinou' : 'sem volume'}</span>}
                <span className={`w-[84px] text-right font-display text-[22px] font-bold ${member.position === null ? 'text-muted' : ''}`}>
                  {formatKg(member.volume)} kg
                </span>
              </li>
            ))}
          </ol>

          <p className="mt-3.5 mb-0 text-xs leading-[1.45] text-muted">
            Volume = carga × repetições, somando todas as séries de todos os exercícios
            {period === 'today' ? ' do dia.' : period === 'week' ? ' de segunda a domingo.' : ' desde o começo do grupo.'}
          </p>
        </>
      )}
    </TabScreen>
  )
}
