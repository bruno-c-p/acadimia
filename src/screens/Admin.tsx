import { useMutation, useQuery } from 'convex/react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { count, shortDate, upcomingDays, weekdayName } from '../lib/date'
import { suggestNames } from '../lib/exerciseNames'
import { prefetch } from '../lib/convex'
import { useAction } from '../lib/errors'
import { Bone } from '../lib/skeleton'
import { AdminListSkeleton, CopyListSkeleton, DAY_PENDING } from './Skeletons'
import { CHECK, DAY, Empty, ErrorNote, Field, Header, Icon, IconButton, PRIMARY, PrimaryButton, ROW_ACTION, ROW_LINE, STRONG, SecondaryButton, Segmented, TEXT_ACTION, TabScreen } from '../lib/ui'

const SET_CHOICES = [1, 2, 3, 4, 5, 6]
const UNDO_MS = 5000

export default function Admin({ groupId, initialDate, todayCount }: { groupId: Id<'groups'>; initialDate?: string; todayCount?: number }) {
  const days = upcomingDays(5)
  const [date, setDate] = useState(initialDate !== undefined && days.some((item) => item.key === initialDate) ? initialDate : days[0].key)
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
  const usedNames = useQuery(api.workouts.exerciseNames, { groupId }) ?? []
  // Os 5 dias já ficam assinados: trocar de dia mostra a lista na hora, sem passar pelo
  // skeleton de 3 linhas que depois crescia ou encolhia até o tamanho certo.
  const dayKeys = days.map((item) => item.key).join()
  useEffect(() => {
    const stops = dayKeys.split(',').map((key) => prefetch(api.workouts.forDate, { groupId, date: key }))
    return () => stops.forEach((stop) => stop())
  }, [groupId, dayKeys])
  // Idem pra lista de "copiar de outro dia", que abria com 3 linhas de skeleton e mudava de tamanho.
  useEffect(() => prefetch(api.workouts.recent, { groupId, before: date }), [groupId, date])
  const [name, setName] = useState('')
  const [sets, setSets] = useState(3)
  const { busy, error, setError, run } = useAction()

  // Remover espera alguns segundos antes de apagar de verdade, pra dar tempo de desfazer um toque errado no ✕.
  const [removing, setRemoving] = useState<{ exerciseId: Id<'exercises'>; name: string } | null>(null)
  const pending = useRef<{ exerciseId: Id<'exercises'>; timer: ReturnType<typeof setTimeout> } | null>(null)

  function commitRemoval() {
    const current = pending.current
    if (current === null) return
    clearTimeout(current.timer)
    pending.current = null
    setRemoving(null)
    void run(() => removeExercise({ exerciseId: current.exerciseId }))
  }

  function startRemoval(exerciseId: Id<'exercises'>, name: string) {
    commitRemoval()
    pending.current = { exerciseId, timer: setTimeout(commitRemoval, UNDO_MS) }
    setRemoving({ exerciseId, name })
  }

  function undoRemoval() {
    if (pending.current !== null) clearTimeout(pending.current.timer)
    pending.current = null
    setRemoving(null)
  }

  useEffect(
    () => () => {
      const current = pending.current
      if (current === null) return
      clearTimeout(current.timer)
      pending.current = null
      void removeExercise({ exerciseId: current.exerciseId }).catch(() => {})
    },
    [removeExercise],
  )

  function add(event: FormEvent) {
    event.preventDefault()
    commitRemoval()
    void run(async () => {
      await addExercise({ groupId, date, name, sets })
      setName('')
    })
  }

  const exercises = (day?.exercises ?? []).filter((exercise) => exercise.exerciseId !== removing?.exerciseId)
  const status = day?.workout?.status
  const hasEntries = (day?.entries.length ?? 0) > 0
  const solo = day?.group.solo === true

  return (
    <TabScreen current="admin" isAdmin solo={solo}>
      <Header title="Montar" />

      <div role="group" aria-label="Dia do treino" className="mt-4 grid grid-cols-5 gap-1">
        {days.map((item) => (
          <button
            key={item.key}
            type="button"
            aria-pressed={date === item.key}
            onClick={() => { commitRemoval(); setDate(item.key); setError(null); setEditing(null); setCopying(false) }}
            className={`${DAY} ${date === item.key ? 'bg-chalk text-ink' : planned === undefined ? DAY_PENDING : withWorkout.has(item.key) ? 'bg-surface text-chalk' : 'text-muted'}`}
          >
            <span className="text-sm">{item.weekday}</span>
            <span className="display-sm">{item.day}</span>
          </button>
        ))}
      </div>

      {day === undefined ? (
        <AdminListSkeleton rows={date === days[0].key && todayCount ? todayCount : 3} />
      ) : exercises.length === 0 ? (
        <Empty>Nenhum exercício neste dia.</Empty>
      ) : (
        <ul className="mt-2">
          {exercises.map((exercise, index) =>
            editing === exercise.exerciseId ? (
              <EditExercise
                key={exercise.exerciseId}
                name={exercise.name}
                sets={exercise.sets}
                usedNames={usedNames}
                busy={busy}
                onCancel={() => setEditing(null)}
                onSave={(newName, newSets) =>
                  void run(async () => {
                    commitRemoval()
                    await updateExercise({ exerciseId: exercise.exerciseId, name: newName, sets: newSets })
                    setEditing(null)
                  })
                }
              />
            ) : (
              <li key={exercise.exerciseId} className={`flex items-center ${ROW_LINE}`}>
                <button
                  type="button"
                  aria-label={`Editar ${exercise.name}`}
                  disabled={busy}
                  onClick={() => { setEditing(exercise.exerciseId); setError(null) }}
                  className="press flex min-w-0 flex-1 flex-col items-start justify-center self-stretch text-left"
                >
                  <span className="w-full truncate text-base font-semibold">{exercise.name}</span>
                  <span className="text-sm text-muted">{count(exercise.sets, 'série', 'séries')}</span>
                </button>
                <IconButton
                  quiet
                  label={`Subir ${exercise.name}`}
                  d="M6 15l6-6 6 6"
                  disabled={busy || index === 0}
                  onClick={() => { commitRemoval(); void run(() => moveExercise({ exerciseId: exercise.exerciseId, direction: 'up' })) }}
                />
                <IconButton
                  quiet
                  label={`Descer ${exercise.name}`}
                  d="M6 9l6 6 6-6"
                  disabled={busy || index === exercises.length - 1}
                  onClick={() => { commitRemoval(); void run(() => moveExercise({ exerciseId: exercise.exerciseId, direction: 'down' })) }}
                />
                <IconButton
                  quiet
                  label={`Remover ${exercise.name}`}
                  d="M6 6l12 12M18 6L6 18"
                  disabled={busy}
                  onClick={() => {
                    if (hasEntries && !window.confirm(`Remover ${exercise.name}? As séries já registradas nele são apagadas.`)) return
                    startRemoval(exercise.exerciseId, exercise.name)
                  }}
                />
              </li>
            ),
          )}
        </ul>
      )}

      <form onSubmit={add} className="mt-6 flex flex-col gap-2">
        <Field id="novo-exercicio" label="Novo exercício" type="text" value={name} onChange={(event) => setName(event.target.value)} maxLength={40} autoComplete="off" />
        <NameSuggestions typed={name} usedNames={usedNames} onPick={setName} />
        <SetChoices choices={SET_CHOICES} value={sets} onChange={setSets} />
        <button type="submit" disabled={busy || name.trim() === ''} className={STRONG}>
          Adicionar
        </button>
      </form>

      {copying ? (
        <div className="mt-6">
          <div className="flex items-center justify-between">
            <h2 className="display-sm text-muted uppercase">Copiar de</h2>
            <button type="button" onClick={() => setCopying(false)} className={`-mr-3 ${ROW_ACTION}`}>
              Fechar
            </button>
          </div>
          {recent === undefined ? (
            <CopyListSkeleton />
          ) : recent.length === 0 ? (
            <p className="text-base text-muted">Nenhum treino antes deste dia.</p>
          ) : (
            recent.map((item) => (
              <button
                key={item.date}
                type="button"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    commitRemoval()
                    await copyFrom({ groupId, date, fromDate: item.date })
                    setCopying(false)
                  })
                }
                className={`press flex w-full flex-col justify-center py-1 text-left ${ROW_LINE}`}
              >
                <span className="text-base font-semibold">{shortDate(item.date)}</span>
                <span className="line-clamp-1 text-sm text-muted">{item.exercises.map((e) => e.name).join(', ')}</span>
              </button>
            ))
          )}
        </div>
      ) : (
        <button type="button" disabled={busy} onClick={() => { setCopying(true); setEditing(null); setError(null) }} className={`mt-2 gap-2 ${TEXT_ACTION}`}>
          <Icon d="M9 9h11v11H9zM5 15H4V4h11v1" />
          Copiar de outro dia
        </button>
      )}

      <div className="mt-6 flex flex-col gap-2">
        {error !== null && <ErrorNote>{error}</ErrorNote>}
        {day === undefined ? (
          <Bone className="h-14 rounded-md" />
        ) : solo ? (
          exercises.length > 0 && (
            <a href="#/" className={PRIMARY}>
              {date === days[0].key ? 'Bora treinar' : 'Pronto'}
            </a>
          )
        ) : status === 'published' ? (
          <p className="flex h-14 items-center justify-center gap-2 text-base font-semibold text-muted">
            <Icon d={CHECK} />
            Publicado
          </p>
        ) : (
          <PrimaryButton type="button" disabled={busy || exercises.length === 0} onClick={() => { commitRemoval(); void run(() => publish({ groupId, date })) }}>
            Publicar treino de {date === days[0].key ? 'hoje' : weekdayName(date)}
          </PrimaryButton>
        )}
      </div>

      {removing !== null && (
        <div className="pointer-events-none fixed inset-x-0 bottom-above-nav z-40 flex justify-center px-4 lg:bottom-6">
          <div role="status" className="pointer-events-auto flex w-full max-w-column items-center gap-3 rounded-md bg-chalk p-1 pl-4 text-ink">
            <span className="min-w-0 flex-1 truncate text-base font-semibold">{removing.name} removido</span>
            <button type="button" onClick={undoRemoval} className="press h-11 shrink-0 rounded-sm bg-ink px-4 text-base font-semibold text-chalk">
              Desfazer
            </button>
          </div>
        </div>
      )}
    </TabScreen>
  )
}

function NameSuggestions({ typed, usedNames, onPick }: { typed: string; usedNames: string[]; onPick: (name: string) => void }) {
  const suggestions = suggestNames(typed, usedNames)
  if (suggestions.length === 0) return null
  return (
    <div role="group" aria-label="Nomes que você já usou" className="flex flex-wrap gap-2">
      {suggestions.map((suggestion) => (
        <button key={suggestion} type="button" onClick={() => onPick(suggestion)} className="press h-11 max-w-full truncate rounded-full bg-surface px-4 text-base font-semibold text-chalk">
          {suggestion}
        </button>
      ))}
    </div>
  )
}

function SetChoices({ choices, value, onChange }: { choices: number[]; value: number; onChange: (sets: number) => void }) {
  return (
    <div className="flex items-center gap-3">
      <span aria-hidden="true" className="text-sm text-muted">
        Séries
      </span>
      <div className="min-w-0 flex-1">
        <Segmented
          label="Número de séries"
          options={choices.map((choice) => ({ value: choice, label: `${choice}`, name: choice === 1 ? '1 série' : `${choice} séries` }))}
          value={value}
          onChange={onChange}
        />
      </div>
    </div>
  )
}

function EditExercise({
  name: initialName,
  sets: initialSets,
  usedNames,
  busy,
  onCancel,
  onSave,
}: {
  name: string
  sets: number
  usedNames: string[]
  busy: boolean
  onCancel: () => void
  onSave: (name: string, sets: number) => void
}) {
  const [name, setName] = useState(initialName)
  const [sets, setSets] = useState(initialSets)
  const choices = SET_CHOICES.includes(initialSets) ? SET_CHOICES : [...SET_CHOICES, initialSets].sort((a, b) => a - b)
  return (
    <li>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          onSave(name, sets)
        }}
        className="flex flex-col gap-2 border-b border-surface py-3"
      >
        <Field id="editar-exercicio" label="Editar exercício" type="text" value={name} onChange={(event) => setName(event.target.value)} maxLength={40} autoComplete="off" autoFocus />
        <NameSuggestions typed={name === initialName ? '' : name} usedNames={usedNames} onPick={setName} />
        <SetChoices choices={choices} value={sets} onChange={setSets} />
        <div className="grid grid-cols-2 gap-2">
          <SecondaryButton onClick={onCancel}>Cancelar</SecondaryButton>
          <button type="submit" disabled={busy || name.trim() === '' || (name.trim() === initialName && sets === initialSets)} className={STRONG}>
            Salvar
          </button>
        </div>
      </form>
    </li>
  )
}
