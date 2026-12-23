import { Suspense, useState, type ReactNode } from 'react'
import type { FunctionReturnType } from 'convex/server'
import type { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { dayKind, firstTrained, monthOf, monthTotals, pickIn, shiftMonth, type DayKind } from '../lib/calendar'
import { count, formatKg, monthTitle, shiftDay, shortDate, todayKey } from '../lib/date'
import { lazyScreen } from '../lib/lazy'
import { profileStats, type ProfileDay } from '../lib/profile'
import { recapPeriods } from '../lib/recap'
import { dayHref } from '../lib/router'
import type { Day } from '../lib/score'
import { useProfile } from '../lib/useProfile'
import { CalendarLegend, MonthGrid, NameHeading, PROFILE_ROW, ProfileRowContent, RestDay } from './ProfileParts'
import { ProfileCalendarSkeleton } from './Skeletons'
import { intentHandlers, loadNameSheet, loadRecapSheet, loadSettingsSheet } from './loaders'
import { Icon, Notice, TabScreen } from '../lib/ui'

const SettingsSheet = lazyScreen(loadSettingsSheet)
const NameSheet = lazyScreen(loadNameSheet)
const RecapSheet = lazyScreen(loadRecapSheet)

type Props = {
  day: Day
  groupId: Id<'groups'>
  groups?: { groupId: Id<'groups'>; name: string }[]
  onSignOut: () => void
}

type Sheet = 'settings' | 'name' | 'recap'

export default function Profile({ day, groupId, groups, onSignOut }: Props) {
  const today = todayKey()
  const profile = useProfile(groupId, today)
  const me = day.members.find((member) => member.isMe)
  const nickname = profile?.nickname ?? me?.nickname ?? ''
  const solo = day.group.solo === true
  const [sheet, setSheet] = useState<Sheet | null>(null)
  // Uma folha que fecha não derruba a que abriu no lugar dela (Ajustes → Editar nome).
  const closing = (which: Sheet) => () => setSheet((current) => (current === which ? null : current))

  return (
    <TabScreen current="profile" isAdmin={day.isAdmin} solo={solo}>
      <NameHeading group={day.group.name} name={nickname}>
        <button
          type="button"
          onClick={() => setSheet('settings')}
          {...intentHandlers(loadSettingsSheet)}
          aria-label="Ajustes"
          className="press flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-line-strong text-chalk"
        >
          <Icon d="M4 7h9M19 7h1M4 17h1M11 17h9">
            <circle cx="16" cy="7" r="3" />
            <circle cx="8" cy="17" r="3" />
          </Icon>
        </button>
      </NameHeading>

      {profile === undefined ? (
        <ProfileCalendarSkeleton solo={solo} />
      ) : profile === null ? null : profile.days.length === 0 ? (
        <Notice className="mt-6">
          {solo ? (
            <>
              Nenhum treino ainda. Monte o de hoje na aba Montar ou <a href="#/importar" className="font-semibold text-lime">importe seu histórico do Hevy</a>.
            </>
          ) : (
            'Ainda não teve treino publicado neste grupo. Seu calendário aparece aqui depois do primeiro.'
          )}
        </Notice>
      ) : (
        <Calendar key={`${groupId}/${today}`} groupId={groupId} days={profile.days} records={profile.records} today={today} solo={solo} onRecap={() => setSheet('recap')} />
      )}

      <Suspense fallback={null}>
        {sheet === 'settings' && (
          <SettingsSheet
            nickname={nickname}
            groups={groups !== undefined && groups.length > 1 ? `em ${groups.length} grupos` : solo ? 'treino solo' : count(day.members.length, 'pessoa', 'pessoas')}
            solo={solo}
            fixHref={day.isAdmin && !solo ? dayHref(today) : undefined}
            onEditName={() => setSheet('name')}
            onSignOut={onSignOut}
            onClose={closing('settings')}
          />
        )}
        {sheet === 'name' && <NameSheet groupId={groupId} current={nickname} onClose={closing('name')} />}
        {sheet === 'recap' && <RecapSheet groupId={groupId} onClose={closing('recap')} />}
      </Suspense>
    </TabScreen>
  )
}

type Data = NonNullable<FunctionReturnType<typeof api.profile.mine>>

// O mês e o dia abertos sobrevivem a sair da tela: corrigir um dia de novembro e voltar cai no mesmo lugar.
type Place = { month: string; date: string | null }
let left: (Place & { key: string }) | null = null

const DAY_STYLE: Record<Exclude<DayKind, 'rest'>, string> = {
  first: 'bg-lime text-ink',
  trained: 'bg-line-strong text-chalk',
  missed: 'border border-dashed border-muted text-muted',
  open: 'border-2 border-lime text-lime',
  before: 'bg-surface text-muted',
}

function Calendar({ groupId, days, records, today, solo, onRecap }: { groupId: string; days: Data['days']; records: Data['records']; today: string; solo: boolean; onRecap: () => void }) {
  const key = `${groupId}/${today}`
  const [place, setPlace] = useState<Place>(() => (left?.key === key ? left : { month: monthOf(today), date: pickIn(days, monthOf(today)) }))
  const go = (next: Place) => {
    left = { ...next, key }
    setPlace(next)
  }
  const { month } = place
  const byDate = new Map(days.map((item) => [item.date, item]))
  const since = firstTrained(days)
  const picked = place.date === null ? undefined : byDate.get(place.date)
  const totals = monthTotals(days, month)
  const move = (offset: number) => () => {
    const to = shiftMonth(month, offset)
    go({ month: to, date: pickIn(days, to) })
  }

  return (
    <>
      <p className="mt-2 mb-0 truncate text-[15px] leading-[1.4] text-muted">
        <Highlights days={days} today={today} solo={solo} />
      </p>

      <div className="mt-3.5 flex items-center justify-between">
        <div className="flex flex-col gap-[3px]" aria-live="polite">
          <h2 className="m-0 font-display text-[28px] leading-none font-bold">{monthTitle(month, today)}</h2>
          <span className="text-[13px] leading-[1.35] text-muted">
            {totals.trained === 0 ? 'nenhum treino seu' : `${totals.trained} de ${count(totals.workouts, 'treino', 'treinos')} · ${formatKg(totals.volume)} kg`}
          </span>
        </div>
        <div className="-mr-3 flex">
          <MonthArrow label="Mês anterior" d="M15 5l-7 7 7 7" disabled={month <= monthOf(days[0].date)} onClick={move(-1)} />
          <MonthArrow label="Próximo mês" d="M9 5l7 7-7 7" disabled={month >= monthOf(today)} onClick={move(1)} />
        </div>
      </div>

      <MonthGrid month={month} label={`Treinos de ${monthTitle(month, today).toLowerCase()}`}>
        {(date, number) => {
          const item = byDate.get(date)
          const kind = dayKind(item, today, since)
          if (item === undefined || kind === 'rest') return <RestDay key={date} number={number} />
          const selected = date === place.date
          return (
            <button
              key={date}
              type="button"
              aria-pressed={selected}
              aria-label={`${date === today ? 'Hoje' : shortDate(date)}, ${describe(item, kind, solo)}`}
              onClick={() => go({ month, date })}
              className={`press flex items-center justify-center rounded-xl text-[15px] font-semibold ${DAY_STYLE[kind]} ${selected ? 'ring-2 ring-chalk ring-offset-2 ring-offset-ink' : ''}`}
            >
              {number}
            </button>
          )
        }}
      </MonthGrid>
      <CalendarLegend solo={solo} />

      {picked === undefined ? (
        <p className="mt-3 mb-0 flex h-[60px] items-center rounded-[14px] border border-dashed border-line-strong px-3.5 text-sm text-muted">Nenhum treino neste mês.</p>
      ) : (
        <DayCard item={picked} kind={dayKind(picked, today, since)} today={today} solo={solo} />
      )}

      {since !== null && (
        <div className="mt-4 flex flex-col border-t border-line">
          {records.length > 0 && (
            <a href="#/recordes" className={PROFILE_ROW}>
              <ProfileRowContent title="Recordes" detail={latestRecord(records)} />
            </a>
          )}
          <button type="button" onClick={onRecap} {...intentHandlers(loadRecapSheet)} className={PROFILE_ROW}>
            <ProfileRowContent title="Retrospectiva" detail={<RecapLabel />} />
          </button>
        </div>
      )}
    </>
  )
}

function describe(item: ProfileDay, kind: DayKind, solo: boolean): string {
  if (item.volume > 0) return `${solo ? 'treinou' : `${item.position}º lugar`}, ${formatKg(item.volume)} kg`
  if (kind === 'open') return 'falta treinar'
  return kind === 'missed' ? 'faltou' : 'você não treinou'
}

function DayCard({ item, kind, today, solo }: { item: ProfileDay; kind: DayKind; today: string; solo: boolean }) {
  const trained = item.volume > 0
  const detail = trained ? (solo ? null : `de ${count(item.people, 'pessoa', 'pessoas')}`) : kind === 'open' ? 'você ainda não treinou' : kind === 'missed' ? 'você faltou' : 'você não treinou'
  return (
    <a href={dayHref(item.date)} className="press mt-3 flex h-[60px] items-center gap-3 rounded-[14px] bg-surface px-3.5 text-chalk no-underline">
      {trained && !solo && <span className={`w-[34px] font-display text-[26px] leading-none font-bold ${item.position === 1 ? 'text-lime' : ''}`}>{item.position}º</span>}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-[15px] font-semibold">{item.date === today ? 'Hoje' : shortDate(item.date)}</span>
        {detail !== null && <span className="text-xs text-muted">{detail}</span>}
      </span>
      {trained && <span className="font-display text-[22px] font-bold whitespace-nowrap">{formatKg(item.volume)} kg</span>}
      <span className="text-sm font-semibold text-lime">{trained ? 'editar' : 'lançar'}</span>
    </a>
  )
}

function Highlights({ days, today, solo }: { days: ProfileDay[]; today: string; solo: boolean }) {
  const stats = profileStats(days, today)
  const parts: { text: string; lime?: boolean }[] = []
  if (solo) {
    const week = days.filter((item) => item.volume > 0 && item.date >= shiftDay(today, -6)).length
    if (week > 0) parts.push({ text: `${count(week, 'treino', 'treinos')} nos últimos 7 dias`, lime: week >= 3 })
  } else {
    if (stats.streak > 1) parts.push({ text: `${stats.streak} treinos seguidos`, lime: true })
    if (stats.wins > 0) parts.push({ text: `${count(stats.wins, 'vez', 'vezes')} em 1º` })
  }
  if (parts.length < 2 && stats.trained > 0) parts.push({ text: `${count(stats.trained, 'treino', 'treinos')} no total` })
  if (parts.length === 0) return <>Nenhum treino seu ainda</>
  return (
    <>
      {parts.map((part, i) => (
        <span key={part.text}>
          {i > 0 && ' · '}
          <span className={part.lime === true ? 'font-semibold text-lime' : undefined}>{part.text}</span>
        </span>
      ))}
    </>
  )
}

function MonthArrow({ label, d, disabled, onClick }: { label: string; d: string; disabled: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} disabled={disabled} onClick={onClick} className="press flex h-11 w-11 items-center justify-center text-chalk disabled:text-line-strong">
      <Icon d={d} size={22} />
    </button>
  )
}

function latestRecord(records: Data['records']): ReactNode {
  const latest = records.reduce((last, record) => (record.date > last.date ? record : last))
  return `${latest.name}, ${formatKg(latest.kg)} kg × ${latest.reps}`
}

function RecapLabel() {
  const [label] = useState(() => {
    const { periods, initial } = recapPeriods()
    const period = periods.find((item) => item.id === initial) ?? periods[0]
    return period.kind === 'year' ? period.label : period.label.toLowerCase()
  })
  return <>Seu {label} num card</>
}
