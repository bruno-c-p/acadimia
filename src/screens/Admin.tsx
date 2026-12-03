import { useMutation, useQuery } from 'convex/react'
import { useState, type FormEvent } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { longDate, shortDate, upcomingDays, weekdayName } from '../lib/date'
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
  const updateExercise = useMutation(api.workouts.updateExercise)
  const moveExercise = useMutation(api.workouts.moveExercise)
  const copyFrom = useMutation(api.workouts.copyFrom)
  const [editing, setEditing] = useState<Id<'exercises'> | null>(null)
  const [copying, setCopying] = useState(false)
  const recent = useQuery(api.workouts.recent, copying ? { groupId, before: date } : 'skip')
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
            onClick={() => { setDate(item.key); setError(null); setEditing(null); setCopying(false) }}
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
          {exercises.map((exercise, index) =>
            editing === exercise.exerciseId ? (
              <EditExercise
                key={exercise.exerciseId}
                name={exercise.name}
                sets={exercise.sets}
                busy={busy}
                onCancel={() => setEditing(null)}
                onSave={(newName, newSets) =>
                  void run(async () => {
                    await updateExercise({ exerciseId: exercise.exerciseId, name: newName, sets: newSets })
                    setEditing(null)
                  })
                }
              />
            ) : (
              <li key={exercise.exerciseId} className="flex h-[60px] items-center rounded-[14px] bg-surface pr-1">
                <button
                  type="button"
                  aria-label={`Editar ${exercise.name}`}
                  disabled={busy}
                  onClick={() => { setEditing(exercise.exerciseId); setError(null) }}
                  className="flex h-full min-w-0 flex-1 flex-col items-start justify-center gap-0.5 pl-4 text-left"
                >
                  <span className="w-full truncate text-base font-semibold">{exercise.name}</span>
                  <span className="text-xs text-muted">{exercise.sets} séries · toque pra editar</span>
                </button>
                <IconButton
                  label={`Subir ${exercise.name}`}
                  path="M6 15l6-6 6 6"
                  disabled={busy || index === 0}
                  onClick={() => void run(() => moveExercise({ exerciseId: exercise.exerciseId, direction: 'up' }))}
                />
                <IconButton
                  label={`Descer ${exercise.name}`}
                  path="M6 9l6 6 6-6"
                  disabled={busy || index === exercises.length - 1}
                  onClick={() => void run(() => moveExercise({ exerciseId: exercise.exerciseId, direction: 'down' }))}
                />
                <IconButton
                  label={`Remover ${exercise.name}`}
                  path="M6 6l12 12M18 6L6 18"
                  disabled={busy}
                  onClick={() => {
                    if (hasEntries && !window.confirm(`Remover ${exercise.name}? As séries já registradas nele são apagadas. Pra corrigir nome ou séries, toque no exercício.`)) return
                    void run(() => removeExercise({ exerciseId: exercise.exerciseId }))
                  }}
                />
              </li>
            ),
          )}
        </ul>
      )}

      {copying ? (
        <div className="mt-3.5 flex flex-col gap-2 rounded-2xl border border-line-strong p-3.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold tracking-[0.08em] text-muted uppercase">Copiar de outro dia</span>
            <button type="button" onClick={() => setCopying(false)} className="h-9 px-2 text-[13px] font-semibold text-muted">
              Fechar
            </button>
          </div>
          {recent === undefined ? (
            <p className="m-0 text-sm text-muted">Carregando…</p>
          ) : recent.length === 0 ? (
            <p className="m-0 text-sm text-muted">Nenhum treino antes deste dia pra copiar.</p>
          ) : (
            recent.map((item) => (
              <button
                key={item.date}
                type="button"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    await copyFrom({ groupId, date, fromDate: item.date })
                    setCopying(false)
                  })
                }
                className="flex flex-col items-start gap-0.5 rounded-xl bg-surface px-3.5 py-2.5 text-left"
              >
                <span className="text-sm font-semibold">{shortDate(item.date)} · {item.exercises.length} {item.exercises.length === 1 ? 'exercício' : 'exercícios'}</span>
                <span className="line-clamp-2 text-xs text-muted">{item.exercises.map((e) => e.name).join(', ')}</span>
              </button>
            ))
          )}
          {exercises.length > 0 && (recent?.length ?? 0) > 0 && (
            <span className="text-xs text-muted">Os exercícios entram depois dos que já estão aqui.</span>
          )}
        </div>
      ) : (
        <button
          type="button"
          disabled={busy}
          onClick={() => { setCopying(true); setEditing(null); setError(null) }}
          className="mt-3.5 flex h-11 w-full items-center justify-center gap-2 rounded-[10px] border border-line-strong text-sm font-semibold text-chalk"
        >
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 9h11v11H9zM5 15H4V4h11v1" />
          </svg>
          Copiar de outro dia
        </button>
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

function IconButton({ label, path, disabled, onClick }: { label: string; path: string; disabled: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} disabled={disabled} onClick={onClick} className="flex h-11 w-10 shrink-0 items-center justify-center text-muted disabled:opacity-30">
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d={path} />
      </svg>
    </button>
  )
}

/** Inline editor for an exercise already in the workout. Logged sets are kept. */
function EditExercise({
  name: initialName,
  sets: initialSets,
  busy,
  onCancel,
  onSave,
}: {
  name: string
  sets: number
  busy: boolean
  onCancel: () => void
  onSave: (name: string, sets: number) => void
}) {
  const [name, setName] = useState(initialName)
  const [sets, setSets] = useState(initialSets)
  const choices = SET_CHOICES.includes(initialSets) ? SET_CHOICES : [...SET_CHOICES, initialSets].sort((a, b) => a - b)
  return (
    <li className="m-0 list-none">
      <form
        onSubmit={(event) => {
          event.preventDefault()
          onSave(name, sets)
        }}
        className="flex flex-col gap-2.5 rounded-[14px] border-2 border-lime bg-surface p-3"
      >
        <label htmlFor="editar-exercicio" className="text-xs font-semibold tracking-[0.08em] text-muted uppercase">
          Editar exercício
        </label>
        <input
          id="editar-exercicio"
          type="text"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={40}
          autoComplete="off"
          autoFocus
          className="h-12 rounded-xl border border-line-strong bg-ink px-3.5 text-base text-chalk outline-none focus:border-2 focus:border-lime"
        />
        <div role="group" aria-label="Número de séries" className="grid auto-cols-fr grid-flow-col gap-1.5">
          {choices.map((count) => (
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
        <span className="text-xs text-muted">As séries que o pessoal já lançou continuam valendo.</span>
        <div className="grid grid-cols-2 gap-1.5">
          <button type="button" onClick={onCancel} className="h-11 rounded-[10px] border border-line-strong text-sm font-semibold text-chalk">
            Cancelar
          </button>
          <button
            type="submit"
            disabled={busy || name.trim() === '' || (name.trim() === initialName && sets === initialSets)}
            className="h-11 rounded-[10px] bg-lime text-sm font-semibold text-ink disabled:bg-surface-2 disabled:text-muted"
          >
            Salvar
          </button>
        </div>
      </form>
    </li>
  )
}
