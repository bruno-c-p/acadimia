import { Suspense, useState, type FormEvent } from 'react'
import { useMutation, useQuery } from 'convex/react'
import type { FunctionReturnType } from 'convex/server'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { count, formatKg, shiftDay, shortDate, todayKey } from '../lib/date'
import { messageFor } from '../lib/errors'
import { rememberNickname } from '../lib/nickname'
import { exerciseHref } from '../lib/history'
import { lazyScreen } from '../lib/lazy'
import { profileStats } from '../lib/profile'
import { useFocusLater, useFocusOnMount } from '../lib/focus'
import { recapPeriods } from '../lib/recap'
import { initials, type Day } from '../lib/score'
import { ProfileNumbersSkeleton } from './Skeletons'
import { ErrorNote, Field, Heading, Icon, Notice, PrimaryButton, SectionLabel, TabScreen, TextButton } from '../lib/ui'

const RecapSheet = lazyScreen(() => import('./RecapSheet'))

type Props = {
  day: Day
  groupId: Id<'groups'>
  groups?: { groupId: Id<'groups'>; name: string }[]
  onSignOut: () => void
}

export default function Profile({ day, groupId, groups, onSignOut }: Props) {
  const today = todayKey()
  const profile = useQuery(api.profile.mine, { groupId, today })
  const me = day.members.find((member) => member.isMe)
  const nickname = profile?.nickname ?? me?.nickname ?? ''
  const [editing, setEditing] = useState(false)
  const focus = useFocusLater()
  const solo = day.group.solo === true
  const [recap, setRecap] = useState(false)

  return (
    <TabScreen current="profile" isAdmin={day.isAdmin} solo={solo}>
      <Heading eyebrow={day.group.name} title="Perfil" />

      {editing ? (
        <EditName
          groupId={groupId}
          current={nickname}
          onDone={() => {
            focus.later('edit')
            setEditing(false)
          }}
        />
      ) : (
        <div className="mt-[18px] flex items-center gap-3.5">
          <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border-2 border-lime bg-surface-2 font-display text-2xl font-bold">
            {initials(nickname)}
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="truncate font-display text-[30px] leading-none font-bold">{nickname}</span>
            <span className="flex items-center gap-2 text-[13px] text-muted">
              {day.isAdmin && !solo && <span className="rounded-md bg-surface-2 px-2 py-0.5 text-xs font-semibold text-lime">Admin</span>}
              {solo ? 'treino solo' : groups !== undefined && groups.length > 1 ? `em ${groups.length} grupos` : `${count(day.members.length, 'pessoa', 'pessoas')} no grupo`}
            </span>
          </div>
          <button
            ref={focus.target('edit')}
            type="button"
            onClick={() => setEditing(true)}
            disabled={nickname === ''}
            aria-label="Editar nome"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-line-strong text-chalk disabled:text-muted"
          >
            <Icon d="M4 20h4L19 9l-4-4L4 16v4M13.5 6.5l4 4" size={18} />
          </button>
        </div>
      )}

      {profile != null && profile.days.some((item) => item.volume > 0) && <RecapButton onClick={() => setRecap(true)} />}
      {recap && (
        <Suspense fallback={null}>
          <RecapSheet groupId={groupId} onClose={() => setRecap(false)} />
        </Suspense>
      )}

      {profile === undefined ? (
        <ProfileNumbersSkeleton />
      ) : profile === null ? null : (
        <Numbers days={profile.days} records={profile.records} today={today} solo={solo} />
      )}

      <div className="mt-6 flex flex-col gap-1">
        <a
          href={`#/dia/${today}`}
          className="flex h-[52px] items-center justify-center rounded-[14px] border border-line-strong text-[15px] font-semibold text-chalk no-underline"
        >
          {day.isAdmin && !solo ? 'Corrigir séries (suas ou do grupo)' : 'Corrigir séries de outro dia'}
        </a>
        {solo && (
          <a href="#/importar" className="flex h-[52px] items-center justify-center rounded-[14px] border border-line-strong text-[15px] font-semibold text-chalk no-underline">
            Importar treinos do Hevy
          </a>
        )}
        <a href="#/convidar" className="flex h-[52px] items-center justify-center rounded-[14px] border border-line-strong text-[15px] font-semibold text-chalk no-underline">
          {solo ? 'Grupos' : 'Grupos e convites'}
        </a>
        <TextButton type="button" onClick={onSignOut} className="text-muted">
          Sair desta conta
        </TextButton>
      </div>
    </TabScreen>
  )
}

function RecapButton({ onClick }: { onClick: () => void }) {
  const [label] = useState(() => {
    const { periods, initial } = recapPeriods()
    const period = periods.find((item) => item.id === initial) ?? periods[0]
    return period.kind === 'year' ? period.label : period.label.toLowerCase()
  })
  return (
    <button type="button" onClick={onClick} className="mt-5 flex w-full items-center gap-3 rounded-[18px] border border-line-strong bg-surface px-[18px] py-3.5 text-left text-chalk">
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-xs font-semibold tracking-[0.08em] text-lime uppercase">Retrospectiva</span>
        <span className="font-display text-[26px] leading-none font-bold">Seu {label} num card</span>
        <span className="text-[13px] leading-[1.35] text-muted">Volume, exercício favorito, maior carga e recordes, pronto pros Stories.</span>
      </span>
      <Icon d="M9 5l7 7-7 7" size={18} className="shrink-0 text-muted" />
    </button>
  )
}

function EditName({ groupId, current, onDone }: { groupId: Id<'groups'>; current: string; onDone: () => void }) {
  const rename = useMutation(api.groups.rename)
  const [value, setValue] = useState(current)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const trimmed = value.trim().replace(/\s+/g, ' ')
  const input = useFocusOnMount<HTMLInputElement>()

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (trimmed === current) return onDone()
    setSaving(true)
    setError(null)
    try {
      const result = await rename({ groupId, nickname: trimmed })
      rememberNickname(result.nickname)
      onDone()
    } catch (caught) {
      setError(messageFor(caught))
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} onKeyDown={(event) => event.key === 'Escape' && !saving && onDone()} className="mt-[18px] flex flex-col gap-3">
      <Field
        id="profile-nickname"
        label="Seu nome no grupo"
        hint="É assim que você aparece no ranking e nos cards deste grupo."
        value={value}
        onChange={(event) => setValue(event.target.value)}
        inputRef={input}
        maxLength={16}
        autoComplete="nickname"
        enterKeyHint="done"
      />
      {error !== null && <ErrorNote>{error}</ErrorNote>}
      <PrimaryButton type="submit" disabled={saving || trimmed === ''}>
        {saving ? 'Salvando…' : 'Salvar'}
      </PrimaryButton>
      <TextButton type="button" onClick={onDone} disabled={saving} className="text-muted">
        Cancelar
      </TextButton>
    </form>
  )
}

type Data = NonNullable<FunctionReturnType<typeof api.profile.mine>>

function Numbers({ days, records, today, solo }: { days: Data['days']; records: Data['records']; today: string; solo: boolean }) {
  const stats = profileStats(days, today)
  const recent = days.slice(-10)
  const tallest = Math.max(1, ...recent.map((item) => item.volume))
  const weekAgo = shiftDay(today, -6)
  const week = days.filter((item) => item.volume > 0 && item.date >= weekAgo && item.date <= today).length
  const history = [...days].reverse().filter((item) => item.volume > 0).slice(0, 8)

  if (days.length === 0) {
    return (
      <Notice className="mt-6">
        {solo ? (
          <>
            Nenhum treino ainda. Monte o de hoje na aba Montar ou <a href="#/importar" className="font-semibold text-lime">importe seu histórico do Hevy</a>.
          </>
        ) : (
          'Ainda não teve treino publicado neste grupo. Seus números aparecem aqui depois do primeiro.'
        )}
      </Notice>
    )
  }

  return (
    <>
      <div className="mt-5 flex flex-col gap-1 rounded-[18px] bg-lime px-[18px] py-4 text-ink">
        <span className="text-xs font-semibold tracking-[0.08em] uppercase">{solo ? 'Volume total' : 'Volume total no grupo'}</span>
        <span className="font-display text-[56px] leading-[0.95] font-bold">{formatKg(stats.total)} kg</span>
        <span className="text-[13px] leading-[1.35]">
          {stats.best === null ? 'Nada registrado ainda.' : `Melhor dia: ${formatKg(stats.best.volume)} kg em ${shortDate(stats.best.date)}.`}
        </span>
      </div>

      <div className="mt-2.5 grid grid-cols-3 gap-2.5">
        {solo ? (
          <>
            <Stat value={`${stats.trained}`} label={stats.trained === 1 ? 'treino' : 'treinos'} />
            <Stat value={`${week}`} label="nos últimos 7 dias" highlight={week >= 3} />
            <Stat value={`${records.length}`} label={records.length === 1 ? 'exercício' : 'exercícios'} />
          </>
        ) : (
          <>
        <Stat value={`${stats.trained}`} label={`de ${stats.workouts} treinos`} />
        <Stat value={`${stats.streak}`} label={stats.streak === 1 ? 'treino seguido' : 'seguidos'} highlight={stats.streak >= 3} />
          <Stat value={`${stats.wins}`} label={stats.wins === 1 ? 'vez em 1º' : 'vezes em 1º'} highlight={stats.wins > 0} />
          </>
        )}
      </div>

      <div className="mt-[22px] mb-2.5 flex items-baseline justify-between">
        <SectionLabel>Últimos treinos</SectionLabel>
        {!solo && <span className="text-xs text-muted">lima = 1º lugar</span>}
      </div>
      <div className="flex h-[96px] items-end gap-1.5 rounded-2xl bg-surface px-3 pt-3 pb-2" role="img" aria-label="Volume nos últimos treinos">
        {recent.map((item) => (
          <div key={item.date} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
            <div
              className={`w-full rounded-t-md ${item.volume <= 0 ? 'bg-line' : item.position === 1 ? 'bg-lime' : 'bg-line-strong'}`}
              style={{ height: item.volume <= 0 ? 3 : `${Math.max(6, (item.volume / tallest) * 100)}%` }}
            />
            <span className="text-[10px] leading-none text-muted">{Number(item.date.slice(8))}</span>
          </div>
        ))}
      </div>

      {records.length > 0 && (
        <>
          <div className="mt-[22px] mb-2.5 flex items-baseline justify-between">
            <SectionLabel>Recordes</SectionLabel>
            <span className="text-xs text-muted">toque pra ver a evolução</span>
          </div>
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
            {records.map((record) => (
              <li key={record.name}>
                <a href={exerciseHref(record.name)} className="flex h-14 items-center gap-3 rounded-xl bg-surface px-3.5 text-chalk no-underline">
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-[15px] font-semibold">{record.name}</span>
                  <span className="text-xs text-muted">{shortDate(record.date)}</span>
                </span>
                <span className="font-display text-[22px] font-bold">
                  {formatKg(record.kg)} kg <span className="text-muted">× {record.reps}</span>
                </span>
                <Icon d="M9 5l7 7-7 7" size={16} className="shrink-0 text-muted" />
                </a>
              </li>
            ))}
          </ul>
        </>
      )}

      {history.length > 0 && (
        <>
          <div className="mt-[22px] mb-2.5 flex items-baseline justify-between">
            <SectionLabel>Histórico</SectionLabel>
            <span className="text-xs text-muted">toque pra corrigir</span>
          </div>
          <ol className="m-0 flex list-none flex-col gap-1.5 p-0">
            {history.map((item) => (
              <li key={item.date}>
                <a href={`#/dia/${item.date}`} className="flex h-[52px] items-center gap-3 rounded-xl bg-surface px-3.5 text-chalk no-underline">
                  {!solo && <span className={`w-9 font-display text-xl font-bold ${item.position === 1 ? 'text-lime' : ''}`}>{item.position}º</span>}
                  <span className="flex flex-1 flex-col">
                    <span className="text-[15px] font-semibold">{item.date === today ? 'Hoje' : shortDate(item.date)}</span>
                    {!solo && (
                      <span className="text-xs text-muted">
                        de {count(item.people, 'pessoa', 'pessoas')}
                      </span>
                    )}
                  </span>
                  <span className="font-display text-[22px] font-bold">{formatKg(item.volume)} kg</span>
                </a>
              </li>
            ))}
          </ol>
        </>
      )}
    </>
  )
}

function Stat({ value, label, highlight = false }: { value: string; label: string; highlight?: boolean }) {
  return (
    <div className="flex flex-col gap-1 rounded-2xl bg-surface px-3.5 py-3">
      <span className={`font-display text-[34px] leading-none font-bold ${highlight ? 'text-lime' : ''}`}>{value}</span>
      <span className="text-xs leading-tight text-muted">{label}</span>
    </div>
  )
}
