import { useEffect } from 'react'
import { api } from '../../convex/_generated/api'
import { prefetch } from '../lib/convex'
import { count, formatKg, longDate, shiftDay } from '../lib/date'
import { dayHref, fixHref } from '../lib/router'
import { cleanVolume } from '../../convex/volume'
import { sameSet, setsOf, sumVolumes, type Day } from '../lib/score'
import RepeatWorkout from './RepeatWorkout'
import type { Id } from '../../convex/_generated/dataModel'
import { BackLink, Eyebrow, Icon, Notice, Screen, SectionLabel, Title } from '../lib/ui'

export default function PastDay({ day, date, today, userId, groupId }: { day: Day; date: string; today: string; userId?: string; groupId: Id<'groups'> }) {
  const me = day.members.find((member) => member.isMe)
  const targetId = day.isAdmin && userId !== undefined ? userId : me?.userId
  const target = day.members.find((member) => member.userId === targetId)
  const asParam = target === undefined || target.isMe ? undefined : target.userId
  const total = target === undefined ? 0 : (sumVolumes(day.entries).get(target.userId) ?? 0)
  const editable = day.workout?.status === 'published' && target !== undefined
  const people = [...day.members].sort((a, b) => Number(b.isMe) - Number(a.isMe) || a.nickname.localeCompare(b.nickname))
  // Dia anterior e próximo já assinados: as setas trocam de dia sem passar pelo skeleton.
  useEffect(() => {
    const around = [shiftDay(date, -1), shiftDay(date, 1)].filter((key) => key <= today)
    const stops = around.map((key) => prefetch(api.workouts.forDate, { groupId, date: key }))
    return () => stops.forEach((stop) => stop())
  }, [groupId, date, today])

  return (
    <Screen>
      <div className="-mt-2 flex items-center justify-between">
        <BackLink href="#/perfil" label="Voltar para o perfil" />
        <Eyebrow>{day.group.name}</Eyebrow>
        <span className="w-11" />
      </div>
      <Title>Corrigir séries</Title>

      <div className="mt-4 flex items-center justify-between gap-2 rounded-2xl bg-surface px-1.5 py-1.5">
        <DayArrow href={dayHref(shiftDay(date, -1), asParam)} label="Dia anterior" d="M15 5l-7 7 7 7" />
        <span className="text-base font-semibold">{date === today ? 'Hoje' : longDate(date)}</span>
        {date < today ? <DayArrow href={dayHref(shiftDay(date, 1), asParam)} label="Próximo dia" d="M9 5l7 7-7 7" /> : <span className="w-11" />}
      </div>

      {day.isAdmin && people.length > 1 && (
        <>
          <div className="mt-4 mb-2">
            <SectionLabel>Séries de quem</SectionLabel>
          </div>
          <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1">
            {people.map((member) => {
              const selected = member.userId === target?.userId
              return (
                <a
                  key={member.userId}
                  href={dayHref(date, member.isMe ? undefined : member.userId)}
                  aria-current={selected ? 'true' : undefined}
                  className={`flex h-10 shrink-0 items-center rounded-full px-4 text-sm font-semibold no-underline ${selected ? 'bg-lime text-ink' : 'border border-line-strong text-chalk'}`}
                >
                  {member.isMe ? 'Você' : member.nickname}
                </a>
              )
            })}
          </div>
        </>
      )}

      {target === undefined ? (
        <Notice>Essa pessoa não está mais no grupo.</Notice>
      ) : day.workout === null ? (
        <Notice>Não teve treino publicado nesse dia.</Notice>
      ) : day.workout.status === 'draft' ? (
        <Notice>Esse treino ainda é rascunho. Publique na aba Montar pra lançar séries.</Notice>
      ) : (
        <>
          <div className="mt-[18px] mb-2.5 flex items-baseline justify-between">
            <SectionLabel>{target.isMe ? 'Suas séries' : `Séries de ${target.nickname}`}</SectionLabel>
            <span className="text-xs text-muted">{formatKg(total)} kg no dia</span>
          </div>
          <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
            {day.exercises.map((exercise) => {
              const sets = setsOf(day, exercise.exerciseId, target.userId)
              const volume = cleanVolume(sets.reduce((sum, set) => sum + set.kg * set.reps, 0))
              const same = sameSet(sets)
              return (
                <li key={exercise.exerciseId}>
                  <a
                    href={editable ? fixHref(date, exercise.exerciseId, asParam) : undefined}
                    className={`flex items-center gap-3.5 rounded-2xl px-4 py-3.5 text-chalk no-underline ${sets.length === 0 ? 'border border-dashed border-line-strong bg-surface' : 'bg-surface'}`}
                  >
                    <div className="flex min-w-0 flex-1 flex-col gap-[3px]">
                      <span className="text-base font-semibold">{exercise.name}</span>
                      <span className="text-xs text-muted">
                        {sets.length === 0
                          ? `${count(exercise.sets, 'série', 'séries')} · nada lançado`
                          : `${sets.length < exercise.sets ? `${sets.length} de ${exercise.sets} séries` : count(sets.length, 'série', 'séries')}${same ? ` · ${formatKg(same.kg)} kg × ${same.reps}` : ''}`}
                      </span>
                    </div>
                    <span className="font-display text-[24px] leading-none font-bold">{sets.length === 0 ? '–' : `${formatKg(volume)} kg`}</span>
                    <span className="text-sm font-semibold text-lime">{sets.length === 0 ? 'lançar' : 'editar'}</span>
                  </a>
                </li>
              )
            })}
          </ul>
          <p className="mt-4 mb-0 text-[13px] leading-[1.4] text-muted">
            {target.isMe
              ? 'Corrigir aqui muda seu volume desse dia e o ranking da semana e geral.'
              : `Você é o admin: a correção muda o volume de ${target.nickname} nesse dia e no ranking.`}
          </p>
        </>
      )}

      {day.isAdmin && day.exercises.length > 0 && <RepeatWorkout key={date} groupId={groupId} fromDate={date} />}
    </Screen>
  )
}

function DayArrow({ href, label, d }: { href: string; label: string; d: string }) {
  return (
    <a href={href} aria-label={label} className="flex h-11 w-11 items-center justify-center rounded-xl text-chalk no-underline">
      <Icon d={d} size={22} />
    </a>
  )
}
