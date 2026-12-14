import { useMutation } from 'convex/react'
import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { formatKg, shortDate } from '../lib/date'
import { clearDraft, loadDraft, saveDraft, type DraftRow } from '../lib/drafts'
import { messageFor } from '../lib/errors'
import { saveSets } from '../lib/outbox'
import { cleanInput } from '../lib/cleanInput'
import { canSaveRows, readRows, startRows, suggestedRow, untouched, type LastLoad } from '../lib/logging'
import { celebrate, exerciseHref, newRecord, type Best } from '../lib/history'
import { navigate } from '../lib/router'
import { selectOnFocus } from '../lib/selectOnFocus'
import { rank, setsOf, sumVolumes, type Day } from '../lib/score'
import { BackLink, CHEVRON, ErrorNote, Header, Icon, PrimaryButton, Screen, TextButton } from '../lib/ui'
import { scrollAppToTop } from '../lib/viewport'

type Props = {
  day: Day
  exerciseId: string
  userId?: string
  past?: { backHref: `#/dia/${string}`; date: string }
  lastLoad?: LastLoad
  record?: Best
}

export default function Log({ day, exerciseId, userId, past, lastLoad: load, record }: Props) {
  const exercise = day.exercises.find((item) => item.exerciseId === exerciseId)
  const me = day.members.find((member) => member.isMe)
  const targetId = userId ?? me?.userId
  const target = day.members.find((member) => member.userId === targetId)
  const mine = target !== undefined && target.isMe
  const logging = mine && past === undefined
  const lastLoad = logging ? load : undefined
  const backHref = past?.backHref ?? '#/'
  const saveOther = useMutation(api.sets.save)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [savedHere, setSavedHere] = useState(false)
  const [rows, setRows] = useState<DraftRow[]>(() => {
    const saved = exercise === undefined ? [] : setsOf(day, exerciseId, targetId)
    const draft = mine ? loadDraft(exerciseId) : undefined
    return startRows(exercise?.sets ?? 0, saved, draft, lastLoad)
  })

  const filled = useRef(lastLoad !== undefined)
  useEffect(() => {
    if (lastLoad === undefined || filled.current) return
    filled.current = true
    setRows((current) =>
      current.map((row, i) => {
        const suggestion = suggestedRow(lastLoad, i)
        return row.kg === '' && row.reps === '' && suggestion !== null ? suggestion : row
      }),
    )
  }, [lastLoad])

  useEffect(() => {
    scrollAppToTop()
  }, [])

  if (exercise === undefined || target === undefined) {
    return (
      <Screen>
        <BackLink href={backHref} label="Voltar" />
        <ErrorNote>
          {exercise === undefined
            ? `Esse exercício não está mais no treino ${past === undefined ? 'de hoje' : 'desse dia'}.`
            : 'Essa pessoa não está mais no grupo.'}
        </ErrorNote>
      </Screen>
    )
  }

  const read = readRows(rows)
  const { parsed, half, total } = read
  const done = read.complete
  const hadSaved = setsOf(day, exerciseId, target.userId).length > 0
  const canSave = canSaveRows(read, hadSaved)
  const deleting = done === 0 && hadSaved

  const volumes = sumVolumes(day.entries.filter((entry) => entry.exerciseId === exerciseId && entry.userId !== target.userId))
  volumes.set(target.userId, total)
  const solo = day.group.solo === true
  const board = rank(day.members, volumes).filter((member) => member.volume > 0 || member.userId === target.userId)
  const targetIndex = board.findIndex((member) => member.userId === target.userId)
  const above = targetIndex > 0 ? board[targetIndex - 1] : undefined
  const othersHaveVolume = board.some((member) => member.userId !== target.userId && member.volume > 0)

  function update(i: number, field: 'kg' | 'reps', event: ChangeEvent<HTMLInputElement>) {
    const clean = cleanInput(event, (value) => value.replace(field === 'kg' ? /[^0-9.,]/g : /[^0-9]/g, '').slice(0, 6))
    const next = rows.map((row, at) => (at === i ? { ...row, [field]: clean, auto: field === 'kg' ? false : row.auto, autoReps: field === 'reps' ? false : row.autoReps } : row))
    setRows(next)
    setSavedHere(false)
    if (mine) saveDraft(exerciseId, next)
  }

  async function save(stay: boolean) {
    if (!canSave || sending || target === undefined) return
    const { sets } = read
    if (mine) {
      const beaten = logging ? newRecord(sets, record) : null
      if (beaten !== null && record !== undefined && exercise !== undefined) celebrate({ name: exercise.name, ...beaten, previous: record })
      saveSets(exerciseId, sets)
      clearDraft(exerciseId)
      if (stay) setSavedHere(true)
      else navigate(backHref)
      return
    }
    setSending(true)
    setError(null)
    try {
      await saveOther({ exerciseId: exerciseId as Id<'exercises'>, userId: target.userId as Id<'users'>, sets })
      if (stay) {
        setSavedHere(true)
        setSending(false)
      } else navigate(backHref)
    } catch (caught) {
      setError(messageFor(caught))
      setSending(false)
    }
  }

  const status = solo
    ? null
    : !mine
      ? above !== undefined
        ? `${formatKg(above.volume - total)} kg atrás de ${above.isMe ? 'você' : above.nickname}`
        : total > 0
          ? 'Lidera este exercício'
          : null
      : above !== undefined
        ? `Faltam ${formatKg(above.volume - total)} kg pra ${above.nickname}`
        : total > 0 && othersHaveVolume
          ? 'Você lidera'
          : null

  return (
    <Screen>
      <Header back={<BackLink href={backHref} label={past === undefined ? 'Voltar para o treino do dia' : 'Voltar para o dia'} />} title={exercise.name} />
      {(past !== undefined || !mine) && (
        <p className="m-0 text-sm text-muted">
          {!mine && `${target.nickname} · `}
          {past !== undefined && shortDate(past.date)}
        </p>
      )}
      {mine && (
        <a href={exerciseHref(exercise.name)} className="flex h-8 items-center gap-1 self-start text-sm font-semibold text-muted no-underline">
          {logging && record !== undefined ? `Recorde ${formatKg(record.kg)} kg × ${record.reps}` : 'Evolução'}
          <Icon d={CHEVRON} size={14} />
        </a>
      )}

      <div className="mt-6 flex items-baseline justify-between gap-4">
        <span className="font-display text-2xl font-bold">{formatKg(total)} kg</span>
        {status !== null && <span className={`text-right text-sm font-semibold ${above === undefined ? 'text-lime' : 'text-muted'}`}>{status}</span>}
      </div>

      <div className="mt-6 flex flex-col gap-2">
        {rows.map((row, i) => {
          const set = parsed[i]
          const done = set.kg !== null && set.reps !== null
          const blank = set.kg === null && set.reps === null
          // Last time's numbers show as placeholders: they count once you type in the row.
          const idle = untouched(row)
          const cell = 'h-14 rounded-lg border-2 bg-surface px-2 text-center font-display text-xl font-bold text-chalk outline-none focus:border-lime'
          return (
            <div key={i} className="flex items-center gap-2">
              <input
                type="text"
                inputMode="decimal"
                aria-label={`Carga em kg da ${i + 1}ª série`}
                placeholder={idle && row.kg !== '' ? row.kg : 'kg'}
                value={idle ? '' : row.kg}
                onChange={(event) => update(i, 'kg', event)}
                {...selectOnFocus}
                className={`w-24 ${cell} ${set.kg === null && !blank ? 'border-chalk' : 'border-transparent'}`}
              />
              <span aria-hidden="true" className="w-4 text-center text-muted">×</span>
              <input
                type="text"
                inputMode="numeric"
                aria-label={`Repetições da ${i + 1}ª série`}
                placeholder={idle && row.reps !== '' ? row.reps : 'reps'}
                value={idle ? '' : row.reps}
                onChange={(event) => update(i, 'reps', event)}
                {...selectOnFocus}
                className={`w-20 ${cell} ${set.reps === null && !blank ? 'border-chalk' : 'border-transparent'}`}
              />
              <span className={`flex-1 text-right font-display text-lg font-bold ${done ? '' : 'text-muted'}`}>
                {done ? formatKg(set.kg! * set.reps!) : blank ? '' : 'falta'}
              </span>
            </div>
          )
        })}
      </div>

      <div className="mt-auto flex flex-col gap-2 pt-8">
        {half > 0 && (
          <span role="status" className="text-center text-sm font-semibold text-chalk">
            {half === 1 ? 'Uma série está incompleta.' : `${half} séries estão incompletas.`}
          </span>
        )}
        {error !== null && <ErrorNote>{error}</ErrorNote>}
        {savedHere && (
          <span role="status" className="text-center text-sm font-semibold text-muted">
            Salvo.
          </span>
        )}
        <PrimaryButton type="button" disabled={!canSave || sending} onClick={() => save(false)}>
          {sending ? 'Salvando…' : deleting ? 'Apagar séries' : 'Salvar e voltar'}
        </PrimaryButton>
        {!deleting && (
          <TextButton type="button" disabled={!canSave || sending} onClick={() => save(true)}>
            Salvar
          </TextButton>
        )}
      </div>
    </Screen>
  )
}
