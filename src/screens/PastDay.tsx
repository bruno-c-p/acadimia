import { useEffect } from 'react'
import { api } from '../../convex/_generated/api'
import { prefetch } from '../lib/convex'
import { formatKg, longDate, shiftDay } from '../lib/date'
import { dayHref, fixHref } from '../lib/router'
import { cleanVolume } from '../../convex/volume'
import { setsOf, sumVolumes, type Day } from '../lib/score'
import RepeatWorkout from './RepeatWorkout'
import type { Id } from '../../convex/_generated/dataModel'
import { BackLink, CHEVRON, Empty, Header, Icon, IconLink, ROW, ROW_NAME, ROW_VALUE, Screen } from '../lib/ui'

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
    <Screen current="profile" isAdmin={day.isAdmin} solo={day.group.solo === true}>
      <Header back={<BackLink href="#/perfil" label="Voltar para o perfil" />} title="Corrigir séries" />

      <div className="mt-2 flex items-center justify-between rounded-md bg-surface">
        <IconLink href={dayHref(shiftDay(date, -1), asParam)} label="Dia anterior" d="M15 5l-7 7 7 7" />
        <span className="text-base font-semibold">{date === today ? 'Hoje' : longDate(date)}</span>
        {date < today ? <IconLink href={dayHref(shiftDay(date, 1), asParam)} label="Próximo dia" d={CHEVRON} /> : <span className="w-11" />}
      </div>

      {day.isAdmin && people.length > 1 && (
        <div role="group" aria-label="Séries de quem" className="-mx-4 mt-2 flex gap-2 overflow-x-auto px-4">
          {people.map((member) => {
            const selected = member.userId === target?.userId
            return (
              <a
                key={member.userId}
                href={dayHref(date, member.isMe ? undefined : member.userId)}
                aria-current={selected ? 'true' : undefined}
                className={`press flex h-11 shrink-0 items-center rounded-full px-4 text-base font-semibold ${selected ? 'bg-chalk text-ink' : 'bg-surface text-chalk'}`}
              >
                {member.isMe ? 'Você' : member.nickname}
              </a>
            )
          })}
        </div>
      )}

      {target === undefined ? (
        <Empty>Essa pessoa não está mais no grupo.</Empty>
      ) : day.workout === null ? (
        <Empty>Sem treino publicado nesse dia.</Empty>
      ) : day.workout.status === 'draft' ? (
        <Empty>Esse treino ainda é rascunho.</Empty>
      ) : (
        <ul className="mt-2">
          {day.exercises.map((exercise) => {
            const sets = setsOf(day, exercise.exerciseId, target.userId)
            const volume = cleanVolume(sets.reduce((sum, set) => sum + set.kg * set.reps, 0))
            return (
              <li key={exercise.exerciseId}>
                <a href={editable ? fixHref(date, exercise.exerciseId, asParam) : undefined} className={`press py-1 ${ROW}`}>
                  <span className={`break-words ${ROW_NAME}`}>{exercise.name}</span>
                  {sets.length > 0 && sets.length < exercise.sets && (
                    <span className="text-sm text-muted">
                      {sets.length}/{exercise.sets}
                    </span>
                  )}
                  <span className={`${ROW_VALUE} ${sets.length === 0 ? 'text-muted' : ''}`}>{sets.length === 0 ? '–' : `${formatKg(volume)} kg`}</span>
                  {editable && <Icon d={CHEVRON} className="shrink-0 text-muted" />}
                </a>
              </li>
            )
          })}
          <li className={`${ROW} border-b-0`}>
            <span className={`text-muted ${ROW_NAME}`}>Total</span>
            <span className={ROW_VALUE}>{formatKg(total)} kg</span>
            {editable && <Icon d={CHEVRON} className="invisible shrink-0" />}
          </li>
        </ul>
      )}

      {day.isAdmin && day.exercises.length > 0 && <RepeatWorkout key={date} groupId={groupId} fromDate={date} />}
    </Screen>
  )
}
