import { useMutation, useQuery } from 'convex/react'
import { useState, type FormEvent } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { longDate, upcomingDays, weekdayName } from '../lib/date'
import { messageFor } from '../lib/errors'
import { TextBone } from '../lib/skeleton'
import { AdminListSkeleton } from './Skeletons'
import { ErrorNote, Eyebrow, PrimaryButton, SectionLabel, TabScreen, Title } from '../lib/ui'

const SET_CHOICES = [2, 3, 4, 5]

/** Admin only: build the workout of a day, exercise by exercise, then publish it. */
export default function Admin({ groupId }: { groupId: Id<'groups'> }) {
  const days = upcomingDays(5)
  const [date, setDate] = useState(days[0].key)
  const day = useQuery(api.workouts.forDate, { groupId, date })
  const planned = useQuery(api.workouts.planned, { groupId, from: days[0].key, to: days[days.length - 1].key })
  const withWorkout = new Set(planned?.map((workout) => workout.date))
  const addExercise = useMutation(api.workouts.addExercise)
  const removeExercise = useMutation(api.workouts.removeExercise)
  const publish = useMutation(api.workouts.publish)
  const [name, setName] = useState('')
  const [sets, setSets] = useState(3)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function run(action: () => Promise<unknown>) {
    setError(null)
    setBusy(true)
    try {
      await action()
    } catch (caught) {
      setError(messageFor(caught))
    } finally {
      setBusy(false)
    }
  }

  function add(event: FormEvent) {
    event.preventDefault()
    void run(async () => {
      await addExercise({ groupId, date, name, sets })
      setName('')
    })
  }

  const exercises = day?.exercises ?? []
  const status = day?.workout?.status
  const hasEntries = (day?.entries.length ?? 0) > 0

  return (
    <TabScreen current="admin" isAdmin>
      <div className="flex flex-col gap-0.5">
        <Eyebrow>Só o admin vê esta aba</Eyebrow>
        <Title>Montar treino</Title>
      </div>

      <div role="group" aria-label="Dia do treino" className="mt-4 grid grid-cols-5 gap-1.5">
        {days.map((item) => (
          <button
            key={item.key}
            type="button"
            aria-pressed={date === item.key}
            onClick={() => { setDate(item.key); setError(null) }}
            className={`flex h-[60px] flex-col items-center justify-center gap-0.5 rounded-xl ${date === item.key ? 'bg-chalk text-ink' : withWorkout.has(item.key) ? 'bg-surface text-muted' : 'border border-dashed border-line-strong text-muted'}`}
          >
            <span className="text-[11px] font-semibold uppercase">{item.weekday}</span>
            <span className="font-display text-[22px] leading-none font-bold">{item.day}</span>
          </button>
        ))}
      </div>

      <div className="mt-5 mb-2.5">
        <SectionLabel>
          {day === undefined ? (
            <TextBone>{longDate(date)} · 4 exercícios</TextBone>
          ) : (
            <>
              {longDate(date)} · {exercises.length} {exercises.length === 1 ? 'exercício' : 'exercícios'}
              {status === 'published' ? ' · publicado' : status === 'draft' ? ' · rascunho' : ''}
            </>
          )}
        </SectionLabel>
      </div>

      {day === undefined ? (
        <AdminListSkeleton />
      ) : exercises.length === 0 ? (
        <p className="m-0 rounded-[14px] bg-surface px-4 py-3.5 text-sm text-muted">Nenhum exercício neste dia ainda. Adicione o primeiro abaixo.</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {exercises.map((exercise) => (
            <li key={exercise.exerciseId} className="flex h-[60px] items-center gap-3 rounded-[14px] bg-surface pr-1 pl-4">
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate text-base font-semibold">{exercise.name}</span>
                <span className="text-xs text-muted">{exercise.sets} séries · vale carga × reps</span>
              </div>
              <button
                type="button"
                aria-label={`Remover ${exercise.name}`}
                disabled={busy}
                onClick={() => {
                  if (hasEntries && !window.confirm(`Remover ${exercise.name}? As séries já registradas nele são apagadas.`)) return
                  void run(() => removeExercise({ exerciseId: exercise.exerciseId }))
                }}
                className="flex h-11 w-11 items-center justify-center text-muted"
              >
                <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={add} className="mt-3.5 flex flex-col gap-2.5 rounded-2xl border border-dashed border-line-strong p-3.5">
        <label htmlFor="novo-exercicio" className="text-xs font-semibold tracking-[0.08em] text-muted uppercase">
          Novo exercício
        </label>
        <input
          id="novo-exercicio"
          type="text"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Ex.: Supino reto"
          maxLength={40}
          autoComplete="off"
          className="h-12 rounded-xl border border-line-strong bg-surface px-3.5 text-base text-chalk outline-none focus:border-2 focus:border-lime"
        />
        <div role="group" aria-label="Número de séries" className="grid grid-cols-4 gap-1.5">
          {SET_CHOICES.map((count) => (
            <button
              key={count}
              type="button"
              aria-pressed={sets === count}
              onClick={() => setSets(count)}
              className={`h-11 rounded-[10px] text-[13px] font-semibold ${sets === count ? 'bg-lime text-ink' : 'border border-line-strong text-chalk'}`}
            >
              {count} séries
            </button>
          ))}
        </div>
        <button type="submit" disabled={busy || name.trim() === ''} className="h-11 rounded-[10px] bg-surface-2 text-sm font-semibold text-chalk disabled:text-muted">
          Adicionar ao treino
        </button>
      </form>

      <div className="mt-4 flex flex-col gap-2">
        {error !== null && <ErrorNote>{error}</ErrorNote>}
        {status === 'published' ? (
          <p className="m-0 text-center text-[13px] text-muted">Treino publicado. Exercícios novos aparecem pra todo mundo na hora.</p>
        ) : (
          <PrimaryButton type="button" disabled={busy || exercises.length === 0} onClick={() => void run(() => publish({ groupId, date }))}>
            Publicar treino de {date === days[0].key ? 'hoje' : weekdayName(date)}
          </PrimaryButton>
        )}
      </div>
    </TabScreen>
  )
}
