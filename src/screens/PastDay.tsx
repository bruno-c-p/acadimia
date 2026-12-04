import { formatKg, longDate, shiftDay } from '../lib/date'
import { dayHref, fixHref } from '../lib/router'
import { cleanVolume } from '../../convex/volume'
import { setsOf, sumVolumes, type Day } from '../lib/score'
import { BackLink, Eyebrow, Screen, SectionLabel, Title } from '../lib/ui'

/**
 * One day's workout, to fix sets typed wrong: your own on any past day, and,
 * for the admin, anyone's in the group. Arrows step day by day up to today.
 */
export default function PastDay({ day, date, today, userId }: { day: Day; date: string; today: string; userId?: string }) {
  const me = day.members.find((member) => member.isMe)
  // Only the admin can look at someone else's sets here.
  const targetId = day.isAdmin && userId !== undefined ? userId : me?.userId
  const target = day.members.find((member) => member.userId === targetId)
  const asParam = target === undefined || target.isMe ? undefined : target.userId
  const total = target === undefined ? 0 : (sumVolumes(day.entries).get(target.userId) ?? 0)
  const editable = day.workout?.status === 'published' && target !== undefined
  const people = [...day.members].sort((a, b) => Number(b.isMe) - Number(a.isMe) || a.nickname.localeCompare(b.nickname))

  return (
    <Screen>
      <div className="-mt-2 flex items-center justify-between">
        <BackLink href="#/perfil" label="Voltar para o perfil" />
        <Eyebrow>{day.group.name}</Eyebrow>
        <span className="w-11" />
      </div>
      <Title>Corrigir séries</Title>

      <div className="mt-4 flex items-center justify-between gap-2 rounded-2xl bg-surface px-1.5 py-1.5">
        <a
          href={dayHref(shiftDay(date, -1), asParam)}
          aria-label="Dia anterior"
          className="flex h-11 w-11 items-center justify-center rounded-xl text-chalk no-underline"
        >
          <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </a>
        <span className="text-base font-semibold">{date === today ? 'Hoje' : longDate(date)}</span>
        {date < today ? (
          <a
            href={dayHref(shiftDay(date, 1), asParam)}
            aria-label="Próximo dia"
            className="flex h-11 w-11 items-center justify-center rounded-xl text-chalk no-underline"
          >
            <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 5l7 7-7 7" />
            </svg>
          </a>
        ) : (
          <span className="w-11" />
        )}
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
        <p className="mt-5 rounded-2xl border border-dashed border-line-strong p-4 text-sm leading-[1.45] text-muted">Essa pessoa não está mais no grupo.</p>
      ) : day.workout === null ? (
        <p className="mt-5 rounded-2xl border border-dashed border-line-strong p-4 text-sm leading-[1.45] text-muted">Não teve treino publicado nesse dia.</p>
      ) : day.workout.status === 'draft' ? (
        <p className="mt-5 rounded-2xl border border-dashed border-line-strong p-4 text-sm leading-[1.45] text-muted">
          Esse treino ainda é rascunho. Publique na aba Montar pra lançar séries.
        </p>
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
              const same = sets.length > 0 && sets.every((set) => set.kg === sets[0].kg && set.reps === sets[0].reps)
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
                          ? `${exercise.sets} séries · nada lançado`
                          : `${sets.length < exercise.sets ? `${sets.length} de ${exercise.sets}` : sets.length} séries${same ? ` · ${formatKg(sets[0].kg)} kg × ${sets[0].reps}` : ''}`}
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
    </Screen>
  )
}
