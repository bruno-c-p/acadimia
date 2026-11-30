import { useMutation, useQuery } from 'convex/react'
import { useState, type FormEvent } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { longDate, upcomingDays } from '../lib/date'
import { messageFor } from '../lib/errors'
import { ErrorNote, Eyebrow, PrimaryButton, Reveal, Segmented, SectionLabel, TabScreen, Title } from '../lib/ui'

const SET_CHOICES = [2, 3, 4, 5]

/** Admin only: build the workout of a day, exercise by exercise, then publish it. */
export default function Admin({ groupId }: { groupId: Id<'groups'> }) {
  const days = upcomingDays(5)
  const [date, setDate] = useState(days[0].key)
  const day = useQuery(api.workouts.forDate, { groupId, date })
  const addExercise = useMutation(api.workouts.addExercise)
  const removeExercise = useMutation(api.workouts.removeExercise)
  const publish = useMutation(api.workouts.publish)
  const [name, setName] = useState('')
  const [sets, setSets] = useState(3)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Only rows the admin adds animate in, not the ones a day loads with.
  const [animateRows, setAnimateRows] = useState(false)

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
    setAnimateRows(true)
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

      <Segmented
        label="Dia do treino"
        options={days.map((item) => ({
          value: item.key,
          label: (
            <>
              <span className="text-[11px] font-semibold uppercase">{item.weekday}</span>
              <span className="font-display text-[22px] leading-none font-bold">{item.day}</span>
            </>
          ),
        }))}
        value={date}
        onChange={(key) => { setDate(key); setError(null); setAnimateRows(false) }}
        gap={6}
        className="mt-4"
        pillClassName="rounded-xl bg-chalk"
        optionClassName={(selected) => `flex h-[60px] flex-col items-center justify-center gap-0.5 rounded-xl border border-dashed ${selected ? 'border-transparent text-ink' : 'border-line-strong text-muted'}`}
      />

      <div className="mt-5 mb-2.5">
        <SectionLabel>
          {longDate(date)} · {exercises.length} {exercises.length === 1 ? 'exercício' : 'exercícios'}
          {status === 'published' ? ' · publicado' : status === 'draft' ? ' · rascunho' : ''}
        </SectionLabel>
      </div>

      {day === undefined ? (
        <p className="text-sm text-muted">Carregando…</p>
      ) : exercises.length === 0 ? (
        <p className="m-0 rounded-[14px] bg-surface px-4 py-3.5 text-sm text-muted">Nenhum exercício neste dia ainda. Adicione o primeiro abaixo.</p>
      ) : (
        <ul data-animate={animateRows} className="enter-rows m-0 flex list-none flex-col gap-2 p-0">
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
                className="pressable flex h-11 w-11 items-center justify-center text-muted"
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
        <Segmented
          label="Número de séries"
          options={SET_CHOICES.map((count) => ({ value: count, label: `${count} séries` }))}
          value={sets}
          onChange={setSets}
          gap={6}
          pillClassName="rounded-[10px] bg-lime"
          optionClassName={(selected) => `h-11 rounded-[10px] border text-[13px] font-semibold ${selected ? 'border-transparent text-ink' : 'border-line-strong text-chalk'}`}
        />
        <button type="submit" disabled={busy || name.trim() === ''} className="pressable h-11 rounded-[10px] bg-surface-2 text-sm font-semibold text-chalk disabled:text-muted">
          Adicionar ao treino
        </button>
      </form>

      <div className="mt-4 flex flex-col gap-2">
        <Reveal gap={8}>{error !== null && <ErrorNote>{error}</ErrorNote>}</Reveal>
        {status === 'published' ? (
          <p className="m-0 text-center text-[13px] text-muted">Treino publicado. Exercícios novos aparecem pra todo mundo na hora.</p>
        ) : (
          <PrimaryButton type="button" disabled={busy || exercises.length === 0} onClick={() => void run(() => publish({ groupId, date }))}>
            Publicar treino
          </PrimaryButton>
        )}
      </div>
    </TabScreen>
  )
}
