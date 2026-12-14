import { Suspense, useState, type FormEvent } from 'react'
import { useMutation, useQuery } from 'convex/react'
import type { FunctionReturnType } from 'convex/server'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { formatKg, shiftDay, shortDate, todayKey } from '../lib/date'
import { messageFor } from '../lib/errors'
import { rememberNickname } from '../lib/nickname'
import { exerciseHref } from '../lib/history'
import { lazyScreen } from '../lib/lazy'
import { profileStats } from '../lib/profile'
import { recapPeriods } from '../lib/recap'
import type { Day } from '../lib/score'
import { ProfileNumbersSkeleton } from './Skeletons'
import { CHEVRON, ErrorNote, Field, Header, Icon, LIST, Notice, PrimaryButton, ROUND, ROW, RowText, Section, TabScreen, TextButton } from '../lib/ui'

const RecapSheet = lazyScreen(() => import('./RecapSheet'))

type Props = {
  day: Day
  groupId: Id<'groups'>
  onSignOut: () => void
}

export default function Profile({ day, groupId, onSignOut }: Props) {
  const today = todayKey()
  const profile = useQuery(api.profile.mine, { groupId, today })
  const me = day.members.find((member) => member.isMe)
  const nickname = profile?.nickname ?? me?.nickname ?? ''
  const [editing, setEditing] = useState(false)
  const solo = day.group.solo === true
  const [recap, setRecap] = useState(false)

  return (
    <TabScreen current="profile" isAdmin={day.isAdmin} solo={solo}>
      {editing ? (
        <EditName groupId={groupId} current={nickname} onDone={() => setEditing(false)} />
      ) : (
        <Header title={nickname}>
          <button type="button" onClick={() => setEditing(true)} disabled={nickname === ''} aria-label="Editar nome" className={`${ROUND} disabled:text-muted`}>
            <Icon d="M4 20h4L19 9l-4-4L4 16v4M13.5 6.5l4 4" size={18} />
          </button>
        </Header>
      )}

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

      <ul className={`mt-8 ${LIST}`}>
        {profile != null && profile.days.some((item) => item.volume > 0) && (
          <li>
            <RecapButton onClick={() => setRecap(true)} />
          </li>
        )}
        <li>
          <a href={`#/dia/${today}`} className={ROW}>
            <RowText title="Corrigir séries" />
            <Icon d={CHEVRON} size={16} className="shrink-0 text-muted" />
          </a>
        </li>
        {solo && (
          <li>
            <a href="#/importar" className={ROW}>
              <RowText title="Importar do Hevy" />
              <Icon d={CHEVRON} size={16} className="shrink-0 text-muted" />
            </a>
          </li>
        )}
        <li>
          <a href="#/convidar" className={ROW}>
            <RowText title={solo ? 'Grupos' : 'Grupos e convites'} />
            <Icon d={CHEVRON} size={16} className="shrink-0 text-muted" />
          </a>
        </li>
      </ul>
      <TextButton type="button" onClick={onSignOut} tone="muted" className="mt-4">
        Sair desta conta
      </TextButton>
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
    <button type="button" onClick={onClick} className={ROW}>
      <RowText title={`Retrospectiva ${label}`} />
      <Icon d={CHEVRON} size={16} className="shrink-0 text-muted" />
    </button>
  )
}

function EditName({ groupId, current, onDone }: { groupId: Id<'groups'>; current: string; onDone: () => void }) {
  const rename = useMutation(api.groups.rename)
  const [value, setValue] = useState(current)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const trimmed = value.trim().replace(/\s+/g, ' ')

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
    <form onSubmit={submit} className="flex flex-col gap-3">
      <Field
        id="profile-nickname"
        label="Seu nome no grupo"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        maxLength={16}
        autoFocus
        autoComplete="nickname"
        enterKeyHint="done"
      />
      {error !== null && <ErrorNote>{error}</ErrorNote>}
      <PrimaryButton type="submit" disabled={saving || trimmed === ''}>
        {saving ? 'Salvando…' : 'Salvar'}
      </PrimaryButton>
      <TextButton type="button" onClick={onDone} disabled={saving} tone="muted">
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
      <Notice>
        {solo ? (
          <>
            Nenhum treino ainda. <a href="#/importar" className="font-semibold text-lime">Importar do Hevy</a>
          </>
        ) : (
          'Nenhum treino publicado ainda.'
        )}
      </Notice>
    )
  }

  return (
    <>
      <div className="mt-6 flex flex-col">
        <span className="font-display text-2xl font-bold">{formatKg(stats.total)} kg</span>
        {stats.best !== null && (
          <span className="text-sm text-muted">
            Melhor dia {formatKg(stats.best.volume)} kg · {shortDate(stats.best.date)}
          </span>
        )}
      </div>

      <div className="mt-6 grid grid-cols-3 gap-4">
        {solo ? (
          <>
            <Stat value={stats.trained} label={stats.trained === 1 ? 'treino' : 'treinos'} />
            <Stat value={week} label="em 7 dias" />
            <Stat value={records.length} label={records.length === 1 ? 'exercício' : 'exercícios'} />
          </>
        ) : (
          <>
            <Stat value={stats.trained} label={`de ${stats.workouts} treinos`} />
            <Stat value={stats.streak} label={stats.streak === 1 ? 'seguido' : 'seguidos'} />
            <Stat value={stats.wins} label={stats.wins === 1 ? 'vez em 1º' : 'vezes em 1º'} />
          </>
        )}
      </div>

      <Section title="Últimos treinos">
        <div className="flex h-24 items-end gap-1" role="img" aria-label="Volume nos últimos treinos">
          {recent.map((item) => (
            <div key={item.date} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
              <div
                className={`w-full ${item.volume > 0 && item.position === 1 && !solo ? 'bg-lime' : 'bg-muted/30'}`}
                style={{ height: item.volume <= 0 ? 2 : `${Math.max(6, (item.volume / tallest) * 100)}%` }}
              />
              <span className="text-xs text-muted">{Number(item.date.slice(8))}</span>
            </div>
          ))}
        </div>
      </Section>

      {records.length > 0 && (
        <Section title="Recordes">
          <ul className={LIST}>
            {records.map((record) => (
              <li key={record.name}>
                <a href={exerciseHref(record.name)} className={ROW}>
                  <RowText title={record.name} meta={shortDate(record.date)} />
                  <span className="font-display text-lg font-bold">
                    {formatKg(record.kg)} kg <span className="text-muted">× {record.reps}</span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {history.length > 0 && (
        <Section title="Histórico">
          <ol className={LIST}>
            {history.map((item) => (
              <li key={item.date}>
                <a href={`#/dia/${item.date}`} className={ROW}>
                  <RowText title={item.date === today ? 'Hoje' : shortDate(item.date)} meta={solo ? undefined : `${item.position}º de ${item.people}`} />
                  <span className="font-display text-lg font-bold">{formatKg(item.volume)} kg</span>
                </a>
              </li>
            ))}
          </ol>
        </Section>
      )}
    </>
  )
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div className="flex flex-col">
      <span className="font-display text-xl font-bold">{value}</span>
      <span className="text-xs text-muted">{label}</span>
    </div>
  )
}
