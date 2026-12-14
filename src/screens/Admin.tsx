import { useMutation, useQuery } from 'convex/react'
import { useState, type FormEvent } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { longDate, shortDate, upcomingDays, weekdayName } from '../lib/date'
import { suggestNames } from '../lib/exerciseNames'
import { useAction } from '../lib/errors'
import { Bone, TextBone } from '../lib/skeleton'
import { AdminListSkeleton, CopyListSkeleton } from './Skeletons'
import { DayPicker } from './DayPicker'
import { ErrorNote, Header, Icon, INPUT, LIST, Notice, PRIMARY, PrimaryButton, ROW, RowText, SecondaryButton, Section, Segmented, TabScreen } from '../lib/ui'

const SET_CHOICES = [2, 3, 4, 5]

export default function Admin({ groupId, initialDate }: { groupId: Id<'groups'>; initialDate?: string }) {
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
  const [name, setName] = useState('')
  const [sets, setSets] = useState(3)
  const { busy, error, setError, run } = useAction()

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
  const solo = day?.group.solo === true

  return (
    <TabScreen current="admin" isAdmin solo={solo}>
      <Header title="Montar" />

      <div className="mt-6">
        <DayPicker
          label="Dia do treino"
          days={days}
          selected={date}
          planned={planned === undefined ? undefined : withWorkout}
          onPick={(key) => { setDate(key); setError(null); setEditing(null); setCopying(false) }}
        />
      </div>

      <Section
        title={longDate(date)}
        aside={day === undefined ? <TextBone>publicado</TextBone> : solo ? undefined : status === 'published' ? 'publicado' : status === 'draft' ? 'rascunho' : undefined}
        className="mt-6"
      >
        {day === undefined ? (
          <AdminListSkeleton />
        ) : exercises.length === 0 ? (
          <Notice className="">Nenhum exercício ainda.</Notice>
        ) : (
          <ul className={LIST}>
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
                      await updateExercise({ exerciseId: exercise.exerciseId, name: newName, sets: newSets })
                      setEditing(null)
                    })
                  }
                />
              ) : (
                <li key={exercise.exerciseId} className="flex min-h-14 items-center pr-1">
                  <button
                    type="button"
                    aria-label={`Editar ${exercise.name}`}
                    disabled={busy}
                    onClick={() => { setEditing(exercise.exerciseId); setError(null) }}
                    className="flex min-h-14 min-w-0 flex-1 items-center py-2 pl-4 text-left text-chalk"
                  >
                    <RowText title={exercise.name} meta={`${exercise.sets} séries`} />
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
                      if (hasEntries && !window.confirm(`Remover ${exercise.name}? As séries já registradas nele são apagadas.`)) return
                      void run(() => removeExercise({ exerciseId: exercise.exerciseId }))
                    }}
                  />
                </li>
              ),
            )}
          </ul>
        )}
      </Section>

      <form onSubmit={add} className="mt-4 flex flex-col gap-2">
        <label htmlFor="novo-exercicio" className="sr-only">
          Novo exercício
        </label>
        <input
          id="novo-exercicio"
          type="text"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Novo exercício"
          maxLength={40}
          autoComplete="off"
          className={INPUT}
        />
        <NameSuggestions typed={name} usedNames={usedNames} onPick={setName} />
        {name.trim() !== '' && (
          <>
            <SetChoices choices={SET_CHOICES} value={sets} onChange={setSets} />
            <SecondaryButton type="submit" disabled={busy}>
              Adicionar
            </SecondaryButton>
          </>
        )}
      </form>

      {copying ? (
        <Section title="Copiar de outro dia" aside={<button type="button" onClick={() => setCopying(false)} className="text-sm font-semibold text-muted">Fechar</button>} className="mt-6">
          {recent === undefined ? (
            <CopyListSkeleton />
          ) : recent.length === 0 ? (
            <Notice className="">Nenhum treino antes deste dia.</Notice>
          ) : (
            <ul className={LIST}>
              {recent.map((item) => (
                <li key={item.date}>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void run(async () => {
                        await copyFrom({ groupId, date, fromDate: item.date })
                        setCopying(false)
                      })
                    }
                    className={ROW}
                  >
                    <RowText title={shortDate(item.date)} meta={item.exercises.map((e) => e.name).join(', ')} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Section>
      ) : (
        <SecondaryButton type="button" disabled={busy} onClick={() => { setCopying(true); setEditing(null); setError(null) }} className="mt-2">
          <Icon d="M9 9h11v11H9zM5 15H4V4h11v1" size={18} />
          Copiar de outro dia
        </SecondaryButton>
      )}

      <div className="mt-8 flex flex-col gap-2">
        {error !== null && <ErrorNote>{error}</ErrorNote>}
        {day === undefined ? (
          <Bone className="h-14 rounded-lg" />
        ) : solo ? (
          exercises.length > 0 && (
            <a href="#/" className={PRIMARY}>
              {date === days[0].key ? 'Bora treinar' : 'Pronto'}
            </a>
          )
        ) : status === 'published' ? null : (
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
      <Icon d={path} />
    </button>
  )
}

function NameSuggestions({ typed, usedNames, onPick }: { typed: string; usedNames: string[]; onPick: (name: string) => void }) {
  const suggestions = suggestNames(typed, usedNames)
  if (suggestions.length === 0) return null
  return (
    <div role="group" aria-label="Nomes que você já usou" className="flex flex-wrap gap-2">
      {suggestions.map((suggestion) => (
        <button key={suggestion} type="button" onClick={() => onPick(suggestion)} className="h-10 max-w-full truncate rounded-full bg-surface px-4 text-sm font-semibold text-chalk">
          {suggestion}
        </button>
      ))}
    </div>
  )
}

function SetChoices({ choices, value, onChange, on }: { choices: number[]; value: number; onChange: (sets: number) => void; on?: 'ink' | 'surface' }) {
  return (
    <Segmented
      on={on}
      label="Número de séries"
      options={choices.map((choice) => ({ value: String(choice), label: `${choice} séries` }))}
      value={String(value)}
      onChange={(choice) => onChange(Number(choice))}
    />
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
    <li className="m-0 list-none">
      <form
        onSubmit={(event) => {
          event.preventDefault()
          onSave(name, sets)
        }}
        className="flex flex-col gap-2 p-2"
      >
        <label htmlFor="editar-exercicio" className="sr-only">
          Nome do exercício
        </label>
        <input
          id="editar-exercicio"
          type="text"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={40}
          autoComplete="off"
          autoFocus
          className="h-14 w-full rounded-lg border-2 border-transparent bg-ink px-4 text-base text-chalk outline-none focus:border-lime"
        />
        <NameSuggestions typed={name === initialName ? '' : name} usedNames={usedNames} onPick={setName} />
        <SetChoices choices={choices} value={sets} onChange={setSets} on="surface" />
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={onCancel} className="h-12 rounded-lg text-sm font-semibold text-muted">
            Cancelar
          </button>
          <button
            type="submit"
            disabled={busy || name.trim() === '' || (name.trim() === initialName && sets === initialSets)}
            className="h-12 rounded-lg bg-lime text-sm font-semibold text-ink disabled:bg-ink disabled:text-muted"
          >
            Salvar
          </button>
        </div>
      </form>
    </li>
  )
}
