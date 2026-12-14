import { useMutation, useQuery } from 'convex/react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { count, longDate, shortDate, upcomingDays, weekdayName } from '../lib/date'
import { suggestNames } from '../lib/exerciseNames'
import { prefetch } from '../lib/convex'
import { useAction } from '../lib/errors'
import { Bone, TextBone } from '../lib/skeleton'
import { AdminListSkeleton, CopyListSkeleton, DAY_PENDING } from './Skeletons'
import { ErrorNote, Heading, Icon, PrimaryButton, SectionLabel, TabScreen } from '../lib/ui'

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
      <Heading eyebrow={day === undefined ? <TextBone>Só o admin vê esta aba</TextBone> : solo ? 'Treino solo' : 'Só o admin vê esta aba'} title="Montar treino" />

      <div role="group" aria-label="Dia do treino" className="mt-4 grid grid-cols-5 gap-1.5">
        {days.map((item) => (
          <button
            key={item.key}
            type="button"
            aria-pressed={date === item.key}
            onClick={() => { commitRemoval(); setDate(item.key); setError(null); setEditing(null); setCopying(false) }}
            className={`flex h-[60px] flex-col items-center justify-center gap-0.5 rounded-xl ${date === item.key ? 'bg-chalk text-ink' : planned === undefined ? DAY_PENDING : withWorkout.has(item.key) ? 'bg-surface text-muted' : 'border border-dashed border-line-strong text-muted'}`}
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
              {longDate(date)} · {count(exercises.length, 'exercício', 'exercícios')}
              {solo ? '' : status === 'published' ? ' · publicado' : status === 'draft' ? ' · rascunho' : ''}
            </>
          )}
        </SectionLabel>
      </div>

      {day === undefined ? (
        <AdminListSkeleton rows={date === days[0].key && todayCount ? todayCount : 3} />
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
              <li key={exercise.exerciseId} className="flex h-[60px] items-center rounded-[14px] bg-surface pr-1">
                <button
                  type="button"
                  aria-label={`Editar ${exercise.name}`}
                  disabled={busy}
                  onClick={() => { setEditing(exercise.exerciseId); setError(null) }}
                  className="flex h-full min-w-0 flex-1 flex-col items-start justify-center gap-0.5 pl-4 text-left"
                >
                  <span className="w-full truncate text-base font-semibold">{exercise.name}</span>
                  <span className="text-xs text-muted">{count(exercise.sets, 'série', 'séries')} · toque pra editar</span>
                </button>
                <IconButton
                  label={`Subir ${exercise.name}`}
                  path="M6 15l6-6 6 6"
                  disabled={busy || index === 0}
                  onClick={() => { commitRemoval(); void run(() => moveExercise({ exerciseId: exercise.exerciseId, direction: 'up' })) }}
                />
                <IconButton
                  label={`Descer ${exercise.name}`}
                  path="M6 9l6 6 6-6"
                  disabled={busy || index === exercises.length - 1}
                  onClick={() => { commitRemoval(); void run(() => moveExercise({ exerciseId: exercise.exerciseId, direction: 'down' })) }}
                />
                <IconButton
                  label={`Remover ${exercise.name}`}
                  path="M6 6l12 12M18 6L6 18"
                  disabled={busy}
                  onClick={() => {
                    if (hasEntries && !window.confirm(`Remover ${exercise.name}? As séries já registradas nele são apagadas. Pra corrigir nome ou séries, toque no exercício.`)) return
                    startRemoval(exercise.exerciseId, exercise.name)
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
            <CopyListSkeleton />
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
                    commitRemoval()
                    await copyFrom({ groupId, date, fromDate: item.date })
                    setCopying(false)
                  })
                }
                className="flex flex-col items-start gap-0.5 rounded-xl bg-surface px-3.5 py-2.5 text-left"
              >
                <span className="text-sm font-semibold">{shortDate(item.date)} · {count(item.exercises.length, 'exercício', 'exercícios')}</span>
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
          <Icon d="M9 9h11v11H9zM5 15H4V4h11v1" size={18} />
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
        <NameSuggestions typed={name} usedNames={usedNames} onPick={setName} />
        <SetChoices choices={SET_CHOICES} value={sets} onChange={setSets} />
        <button type="submit" disabled={busy || name.trim() === ''} className="h-11 rounded-[10px] bg-surface-2 text-sm font-semibold text-chalk disabled:text-muted">
          Adicionar ao treino
        </button>
      </form>

      <div className="mt-4 flex flex-col gap-2">
        {error !== null && <ErrorNote>{error}</ErrorNote>}
        {day === undefined ? (
          <Bone className="h-14 rounded-2xl" />
        ) : solo ? (
          exercises.length > 0 && (
            <a href="#/" className="flex h-14 items-center justify-center rounded-2xl bg-lime font-display text-[22px] font-bold tracking-[0.03em] text-ink uppercase no-underline">
              {date === days[0].key ? 'Bora treinar' : 'Pronto'}
            </a>
          )
        ) : status === 'published' ? (
          <p className="m-0 text-center text-[13px] text-muted">Treino publicado. Exercícios novos aparecem pra todo mundo na hora.</p>
        ) : (
          <PrimaryButton type="button" disabled={busy || exercises.length === 0} onClick={() => { commitRemoval(); void run(() => publish({ groupId, date })) }}>
            Publicar treino de {date === days[0].key ? 'hoje' : weekdayName(date)}
          </PrimaryButton>
        )}
      </div>

      {removing !== null && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-40 flex justify-center px-3">
          <div role="status" className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl bg-chalk py-1.5 pr-1.5 pl-4 text-ink shadow-lg shadow-black/40">
            <span className="min-w-0 flex-1 truncate text-sm font-semibold">{removing.name} removido.</span>
            <button type="button" onClick={undoRemoval} className="press h-11 shrink-0 rounded-xl bg-ink px-4 text-sm font-semibold text-lime">
              Desfazer
            </button>
          </div>
        </div>
      )}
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
    <div role="group" aria-label="Nomes que você já usou" className="flex flex-col gap-1.5">
      <span className="text-xs text-muted">Já usou um destes? Escolha pra juntar o histórico.</span>
      <div className="flex flex-wrap gap-1.5">
        {suggestions.map((suggestion) => (
          <button
            key={suggestion}
            type="button"
            onClick={() => onPick(suggestion)}
            className="h-10 max-w-full truncate rounded-full border border-line-strong bg-surface-2 px-3.5 text-sm font-semibold text-chalk"
          >
            {suggestion}
          </button>
        ))}
      </div>
    </div>
  )
}

function SetChoices({ choices, value, onChange }: { choices: number[]; value: number; onChange: (sets: number) => void }) {
  return (
    <div role="group" aria-label="Número de séries" className="flex flex-col gap-1.5">
      <span aria-hidden="true" className="text-xs text-muted">Séries</span>
      <div className="grid auto-cols-fr grid-flow-col gap-1.5">
      {choices.map((choice) => (
        <button
          key={choice}
          type="button"
          aria-pressed={value === choice}
          aria-label={choice === 1 ? '1 série' : `${choice} séries`}
          onClick={() => onChange(choice)}
          className={`h-11 rounded-[10px] font-display text-xl font-bold ${value === choice ? 'bg-lime text-ink' : 'border border-line-strong text-chalk'}`}
        >
          {choice}
        </button>
      ))}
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
        <NameSuggestions typed={name === initialName ? '' : name} usedNames={usedNames} onPick={setName} />
        <SetChoices choices={choices} value={sets} onChange={setSets} />
        <span className="text-xs text-muted">As séries já lançadas continuam valendo.</span>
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
