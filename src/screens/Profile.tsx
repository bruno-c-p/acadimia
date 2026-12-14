import { Suspense, useState, type FormEvent, type ReactNode } from 'react'
import { useMutation, useQuery } from 'convex/react'
import type { FunctionReturnType } from 'convex/server'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { formatKg, shiftDay, shortDate, todayKey } from '../lib/date'
import { useAction } from '../lib/errors'
import { rememberNickname } from '../lib/nickname'
import { exerciseHref } from '../lib/history'
import { lazyScreen } from '../lib/lazy'
import { profileStats } from '../lib/profile'
import { recapPeriods } from '../lib/recap'
import { shareOfLeader, type Day } from '../lib/score'
import { ProfileNumbersSkeleton } from './Skeletons'
import { intentHandlers, loadRecapSheet } from './loaders'
import { CHEVRON, Empty, ErrorNote, Field, Header, Hero, Icon, IconButton, ROW, ROW_NAME, ROW_RANK, ROW_VALUE, STRONG, SecondaryButton, SectionTitle, Stats, TabScreen, TextButton } from '../lib/ui'

const RecapSheet = lazyScreen(loadRecapSheet)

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
      <Header title={nickname}>
        {!editing && <IconButton label="Editar nome" d="M4 20h4L19 9l-4-4L4 16v4M13.5 6.5l4 4" disabled={nickname === ''} onClick={() => setEditing(true)} />}
      </Header>

      {editing && <EditName groupId={groupId} current={nickname} onDone={() => setEditing(false)} />}

      {recap && (
        <Suspense fallback={null}>
          <RecapSheet groupId={groupId} onClose={() => setRecap(false)} />
        </Suspense>
      )}

      {profile === undefined ? (
        <ProfileNumbersSkeleton solo={solo} />
      ) : profile === null ? null : (
        <Numbers
          days={profile.days}
          records={profile.records}
          today={today}
          solo={solo}
          recap={profile.days.some((item) => item.volume > 0) && <RecapButton onClick={() => setRecap(true)} />}
        />
      )}

      <nav aria-label="Conta" className="mt-8 border-t border-surface">
        <LinkRow href={`#/dia/${today}`}>Corrigir séries</LinkRow>
        {solo && <LinkRow href="#/importar">Importar do Hevy</LinkRow>}
        <LinkRow href="#/convidar" value={solo ? undefined : day.group.name}>
          {solo ? 'Grupos' : 'Grupo'}
        </LinkRow>
        <TextButton type="button" quiet onClick={onSignOut}>
          Sair da conta
        </TextButton>
      </nav>
    </TabScreen>
  )
}

function LinkRow({ href, value, children }: { href: string; value?: string; children: ReactNode }) {
  return (
    <a href={href} className={`press ${ROW}`}>
      <span className={ROW_NAME}>{children}</span>
      {value !== undefined && <span className="min-w-0 truncate text-base text-muted">{value}</span>}
      <Icon d={CHEVRON} className="shrink-0 text-muted" />
    </a>
  )
}

function RecapButton({ onClick }: { onClick: () => void }) {
  const [label] = useState(() => {
    const { periods, initial } = recapPeriods()
    const period = periods.find((item) => item.id === initial) ?? periods[0]
    return period.kind === 'year' ? period.label : `de ${period.label.toLowerCase()}`
  })
  return (
    <SecondaryButton onClick={onClick} {...intentHandlers(loadRecapSheet)} className="mt-4 w-full">
      Retrospectiva {label}
    </SecondaryButton>
  )
}

function EditName({ groupId, current, onDone }: { groupId: Id<'groups'>; current: string; onDone: () => void }) {
  const rename = useMutation(api.groups.rename)
  const [value, setValue] = useState(current)
  const { busy: saving, error, run } = useAction()
  const trimmed = value.trim().replace(/\s+/g, ' ')

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (trimmed === current) return onDone()
    const saved = await run(async () => rememberNickname((await rename({ groupId, nickname: trimmed })).nickname))
    if (saved) onDone()
  }

  return (
    <form onSubmit={submit} className="mt-4 flex flex-col gap-2">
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
      <div className="grid grid-cols-2 gap-2">
        <SecondaryButton onClick={onDone} disabled={saving}>
          Cancelar
        </SecondaryButton>
        <button type="submit" disabled={saving || trimmed === ''} className={STRONG}>
          {saving ? 'Salvando…' : 'Salvar'}
        </button>
      </div>
    </form>
  )
}

type Data = NonNullable<FunctionReturnType<typeof api.profile.mine>>

function Numbers({ days, records, today, solo, recap }: { days: Data['days']; records: Data['records']; today: string; solo: boolean; recap: ReactNode }) {
  const stats = profileStats(days, today)
  const weekAgo = shiftDay(today, -6)
  const week = days.filter((item) => item.volume > 0 && item.date >= weekAgo && item.date <= today).length
  const history = [...days].reverse().filter((item) => item.volume > 0).slice(0, 10)
  const tallest = Math.max(0, ...history.map((item) => item.volume))

  if (days.length === 0) {
    return <Empty>Nenhum treino ainda.</Empty>
  }

  return (
    <>
      <Hero className="mt-4" title={`${formatKg(stats.total)} kg`} caption="Volume total" />

      <Stats
        items={
          solo
            ? [
                { value: `${stats.trained}`, label: stats.trained === 1 ? 'treino' : 'treinos' },
                { value: `${week}`, label: 'em 7 dias' },
                { value: `${records.length}`, label: records.length === 1 ? 'exercício' : 'exercícios' },
              ]
            : [
                { value: `${stats.trained}/${stats.workouts}`, label: stats.workouts === 1 ? 'treino' : 'treinos' },
                { value: `${stats.streak}`, label: stats.streak === 1 ? 'seguido' : 'seguidos' },
                { value: `${stats.wins}`, label: 'em 1º' },
              ]
        }
      />

      {recap}

      {(stats.best !== null || records.length > 0) && (
        <>
          <SectionTitle>Recordes</SectionTitle>
          <ul>
            {stats.best !== null && (
              <li>
                <a href={`#/dia/${stats.best.date}`} className={`press ${ROW}`}>
                  <span className={`truncate ${ROW_NAME}`}>Melhor dia</span>
                  <span className={ROW_VALUE}>{formatKg(stats.best.volume)} kg</span>
                  <Icon d={CHEVRON} className="shrink-0 text-muted" />
                </a>
              </li>
            )}
            {records.map((record) => (
              <li key={record.name}>
                <a href={exerciseHref(record.name)} className={`press ${ROW}`}>
                  <span className={`truncate ${ROW_NAME}`}>{record.name}</span>
                  <span className={ROW_VALUE}>
                    {formatKg(record.kg)} kg × {record.reps}
                  </span>
                  <Icon d={CHEVRON} className="shrink-0 text-muted" />
                </a>
              </li>
            ))}
          </ul>
        </>
      )}

      {history.length > 0 && (
        <>
          <SectionTitle>Treinos</SectionTitle>
          <ol>
            {history.map((item) => (
              <li key={item.date}>
                <a href={`#/dia/${item.date}`} className={`press relative ${ROW}`}>
                  {/* O fio da linha é também a barra: o volume do dia perto do melhor dia da lista. */}
                  <span aria-hidden="true" style={{ width: `${shareOfLeader(item.volume, tallest) * 100}%` }} className="absolute -bottom-px left-0 border-b-2 border-muted" />
                  {!solo && <span className={ROW_RANK}>{item.position}º</span>}
                  <span className={ROW_NAME}>{item.date === today ? 'Hoje' : shortDate(item.date)}</span>
                  <span className={ROW_VALUE}>{formatKg(item.volume)} kg</span>
                  <Icon d={CHEVRON} className="shrink-0 text-muted" />
                </a>
              </li>
            ))}
          </ol>
        </>
      )}
    </>
  )
}
