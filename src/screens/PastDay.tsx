import { formatKg, shiftDay, shortDate } from '../lib/date'
import { dayHref, fixHref } from '../lib/router'
import { cleanVolume } from '../../convex/volume'
import { sameSet, setsOf, sumVolumes, type Day } from '../lib/score'
import RepeatWorkout from './RepeatWorkout'
import type { Id } from '../../convex/_generated/dataModel'
import { BACK, BackLink, CHEVRON, Header, Icon, LIST, Notice, ROUND, ROW, RowText, Screen, Section } from '../lib/ui'

export default function PastDay({ day, date, today, userId, groupId }: { day: Day; date: string; today: string; userId?: string; groupId: Id<'groups'> }) {
  const me = day.members.find((member) => member.isMe)
  const targetId = day.isAdmin && userId !== undefined ? userId : me?.userId
  const target = day.members.find((member) => member.userId === targetId)
  const asParam = target === undefined || target.isMe ? undefined : target.userId
  const total = target === undefined ? 0 : (sumVolumes(day.entries).get(target.userId) ?? 0)
  const editable = day.workout?.status === 'published' && target !== undefined
  const people = [...day.members].sort((a, b) => Number(b.isMe) - Number(a.isMe) || a.nickname.localeCompare(b.nickname))

  return (
    <Screen>
      <Header back={<BackLink href="#/perfil" label="Voltar para o perfil" />} title={date === today ? 'Hoje' : shortDate(date)}>
        <DayArrow href={dayHref(shiftDay(date, -1), asParam)} label="Dia anterior" d={BACK} />
        {date < today && <DayArrow href={dayHref(shiftDay(date, 1), asParam)} label="Próximo dia" d={CHEVRON} />}
      </Header>

      {day.isAdmin && people.length > 1 && (
        <div className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4">
          {people.map((member) => {
            const selected = member.userId === target?.userId
            return (
              <a
                key={member.userId}
                href={dayHref(date, member.isMe ? undefined : member.userId)}
                aria-current={selected ? 'true' : undefined}
                className={`flex h-10 shrink-0 items-center rounded-full px-4 text-sm font-semibold no-underline ${selected ? 'bg-chalk text-ink' : 'bg-surface text-chalk'}`}
              >
                {member.isMe ? 'Você' : member.nickname}
              </a>
            )
          })}
        </div>
      )}

      {target === undefined ? (
        <Notice>Essa pessoa não está mais no grupo.</Notice>
      ) : day.workout === null ? (
        <Notice>Sem treino nesse dia.</Notice>
      ) : day.workout.status === 'draft' ? (
        <Notice>Rascunho. Publique na aba Montar pra lançar séries.</Notice>
      ) : (
        <Section title={target.isMe ? 'Suas séries' : target.nickname} aside={`${formatKg(total)} kg`} className="mt-6">
          <ul className={LIST}>
            {day.exercises.map((exercise) => {
              const sets = setsOf(day, exercise.exerciseId, target.userId)
              const volume = cleanVolume(sets.reduce((sum, set) => sum + set.kg * set.reps, 0))
              const same = sameSet(sets)
              return (
                <li key={exercise.exerciseId}>
                  <a href={editable ? fixHref(date, exercise.exerciseId, asParam) : undefined} className={ROW}>
                    <RowText
                      title={exercise.name}
                      meta={`${sets.length === 0 || sets.length >= exercise.sets ? exercise.sets : `${sets.length} de ${exercise.sets}`} séries${same ? ` · ${formatKg(same.kg)} kg × ${same.reps}` : ''}`}
                    />
                    {sets.length === 0 ? (
                      <span className="text-sm font-semibold text-lime">Lançar</span>
                    ) : (
                      <span className="font-display text-lg font-bold">{formatKg(volume)} kg</span>
                    )}
                  </a>
                </li>
              )
            })}
          </ul>
        </Section>
      )}

      {day.isAdmin && day.exercises.length > 0 && <RepeatWorkout key={date} groupId={groupId} fromDate={date} />}
    </Screen>
  )
}

function DayArrow({ href, label, d }: { href: string; label: string; d: string }) {
  return (
    <a href={href} aria-label={label} className={ROUND}>
      <Icon d={d} size={20} />
    </a>
  )
}
