import { useMutation } from 'convex/react'
import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { formatKg, shortDate } from '../lib/date'
import { clearDraft, loadDraft, saveDraft, savedKey, type DraftRow } from '../lib/drafts'
import { useAction } from '../lib/errors'
import { saveSets } from '../lib/outbox'
import { cleanInput } from '../lib/cleanInput'
import { canSaveRows, editRow, readRows, startRows, suggestedRow, untouched, type LastLoad } from '../lib/logging'
import { bestOf, celebrate, exerciseHref, newRecord, type Best } from '../lib/history'
import { heavier } from '../../convex/volume'
import { back } from '../lib/router'
import { selectOnFocus } from '../lib/selectOnFocus'
import { rank, setsOf, sumVolumes, type Day } from '../lib/score'
import { BackLink, CHECK, CHEVRON, ErrorNote, Header, Icon, PrimaryButton, ROW, ROW_NAME, ROW_RANK, ROW_VALUE, Screen, SECONDARY_TALL, SectionTitle } from '../lib/ui'
import { scrollAppToTop } from '../lib/viewport'

type Props = {
  day: Day
  exerciseId: string
  userId?: string
  past?: { backHref: `#/dia/${string}`; date: string }
  lastLoad?: LastLoad
  record?: Best
}

const SET_INPUT = 'h-14 w-full min-w-0 flex-1 rounded-md border-2 bg-surface text-center display-md text-chalk outline-none focus:border-lime'

export default function Log({ day, exerciseId, userId, past, lastLoad: load, record }: Props) {
  const index = day.exercises.findIndex((item) => item.exerciseId === exerciseId)
  const exercise = day.exercises[index]
  const me = day.members.find((member) => member.isMe)
  const targetId = userId ?? me?.userId
  const target = day.members.find((member) => member.userId === targetId)
  const mine = target !== undefined && target.isMe
  const logging = mine && past === undefined
  const lastLoad = logging ? load : undefined
  const backHref = past?.backHref ?? '#/'
  const saveOther = useMutation(api.sets.save)
  const { busy: sending, error, run } = useAction()
  const [savedHere, setSavedHere] = useState(false)
  const [base] = useState(() => savedKey(exercise === undefined ? [] : setsOf(day, exerciseId, targetId)))
  const [rows, setRows] = useState<DraftRow[]>(() => {
    const saved = exercise === undefined ? [] : setsOf(day, exerciseId, targetId)
    const draft = mine && targetId !== undefined ? loadDraft(targetId, exerciseId, base) : undefined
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

  const backLink = <BackLink href={backHref} label={past === undefined ? 'Voltar para o treino do dia' : 'Voltar para o dia'} />
  const solo = day.group.solo === true
  const rail = { current: past === undefined ? ('today' as const) : ('profile' as const), isAdmin: day.isAdmin, solo }

  if (exercise === undefined || target === undefined) {
    return (
      <Screen {...rail}>
        <Header back={backLink} />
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
  const board = rank(day.members, volumes).filter((member) => member.volume > 0 || member.userId === target.userId)

  function update(i: number, field: 'kg' | 'reps', event: ChangeEvent<HTMLInputElement>) {
    const clean = cleanInput(event, (value) => value.replace(field === 'kg' ? /[^0-9.,]/g : /[^0-9]/g, '').slice(0, 6))
    const next = rows.map((row, at) => (at === i ? editRow(row, field, clean) : row))
    setRows(next)
    setSavedHere(false)
    if (mine) saveDraft(target!.userId, exerciseId, next, base)
  }

  async function save(stay: boolean) {
    if (!canSave || sending || target === undefined) return
    const { sets } = read
    if (mine) {
      const earlier = bestOf(setsOf(day, exerciseId, target.userId))
      const previous = record !== undefined && earlier !== null && heavier(earlier, record) ? { ...earlier, date: record.date } : record
      const beaten = logging ? newRecord(sets, previous) : null
      if (beaten !== null && previous !== undefined && exercise !== undefined) celebrate({ name: exercise.name, ...beaten, previous })
      saveSets(exerciseId, sets)
      clearDraft(target.userId, exerciseId)
      if (stay) setSavedHere(true)
      else back(backHref)
      return
    }
    const saved = await run(() => saveOther({ exerciseId: exerciseId as Id<'exercises'>, userId: target.userId as Id<'users'>, sets }))
    if (!saved) return
    if (stay) setSavedHere(true)
    else back(backHref)
  }

  return (
    <Screen {...rail}>
      <Header back={backLink} title={exercise.name} />

      <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted">
        {past !== undefined && <span>{shortDate(past.date)}</span>}
        {!mine && <span>{target.nickname}</span>}
        {mine && (
          <a href={exerciseHref(exercise.name)} className="-my-3 flex items-center gap-1 py-3 font-semibold text-chalk">
            {logging && record !== undefined ? `Recorde ${formatKg(record.kg)} kg × ${record.reps}` : 'Histórico'}
            <Icon d={CHEVRON} size={16} className="text-muted" />
          </a>
        )}
      </p>

      <div className="mt-4 flex flex-col gap-2 pb-6">
        <div aria-hidden="true" className="flex items-center gap-2 text-sm text-muted">
          <span className="w-6 shrink-0" />
          <span className="flex-1 text-center">kg</span>
          <span className="w-4 shrink-0" />
          <span className="flex-1 text-center">reps</span>
          <span className="w-1/5 shrink-0 text-right">volume</span>
        </div>
        {rows.map((row, i) => {
          const set = parsed[i]
          const done = set.kg !== null && set.reps !== null
          const blank = set.kg === null && set.reps === null
          // Série ainda não digitada: a da última vez aparece como sugestão no campo, e só conta depois de digitar.
          const ghost = untouched(row)
          return (
            <div key={i} className="flex items-center gap-2">
              <span className="w-6 shrink-0 display-sm text-muted">{i + 1}</span>
              <input
                type="text"
                inputMode="decimal"
                aria-label={`Carga em kg da ${i + 1}ª série`}
                placeholder={ghost ? row.kg : undefined}
                value={ghost ? '' : row.kg}
                onChange={(event) => update(i, 'kg', event)}
                {...selectOnFocus}
                className={`${SET_INPUT} ${set.kg === null && !blank ? 'border-chalk' : 'border-surface'}`}
              />
              <span aria-hidden="true" className="w-4 shrink-0 text-center text-base text-muted">×</span>
              <input
                type="text"
                inputMode="numeric"
                aria-label={`Repetições da ${i + 1}ª série`}
                placeholder={ghost ? row.reps : undefined}
                value={ghost ? '' : row.reps}
                onChange={(event) => update(i, 'reps', event)}
                {...selectOnFocus}
                className={`${SET_INPUT} ${set.reps === null && !blank ? 'border-chalk' : 'border-surface'}`}
              />
              <span className={`w-1/5 shrink-0 text-right display-sm ${done ? '' : 'text-muted'}`}>{done ? formatKg(set.kg! * set.reps!) : blank ? '–' : 'falta'}</span>
            </div>
          )
        })}

        {solo ? (
          <div className={`mt-2 border-t ${ROW}`}>
            <span className={ROW_NAME}>Total</span>
            <span className={ROW_VALUE}>{formatKg(total)} kg</span>
          </div>
        ) : (
          <>
            <SectionTitle>Placar</SectionTitle>
            <ol>
              {board.map((member, at) => (
                <li key={member.userId} className={`${ROW} ${member.userId === target.userId ? 'text-lime' : ''}`}>
                  <span className={ROW_RANK}>{member.position ?? at + 1}º</span>
                  <span className={`truncate ${ROW_NAME}`}>{member.isMe ? 'Você' : member.nickname}</span>
                  <span className={ROW_VALUE}>{formatKg(member.volume)} kg</span>
                </li>
              ))}
            </ol>
          </>
        )}
      </div>

      {/* Fica preso no pé da tela: com o placar ao vivo, o botão sumia abaixo da dobra e cada exercício pedia uma rolagem. */}
      <div className="sticky bottom-0 z-10 -mx-4 mt-auto flex flex-col gap-2 border-t border-surface bg-ink px-4 pt-3 pb-safe">
        <span role="status" className="sr-only">
          {half > 0
            ? half === 1
              ? 'Uma série tem só carga ou só reps. Complete ou apague pra salvar.'
              : `${half} séries têm só carga ou só reps. Complete ou apague pra salvar.`
            : savedHere
              ? 'Salvo.'
              : ''}
        </span>
        {error !== null && <ErrorNote>{error}</ErrorNote>}
        <div className="flex gap-2">
          {!deleting && (
            <button type="button" disabled={!canSave || sending} onClick={() => save(true)} className={SECONDARY_TALL}>
              {savedHere && <Icon d={CHECK} />}
              {savedHere ? 'Salvo' : 'Salvar'}
            </button>
          )}
          <PrimaryButton type="button" grow disabled={!canSave || sending} onClick={() => save(false)}>
            {sending ? 'Salvando…' : deleting ? 'Apagar séries' : 'Salvar e voltar'}
          </PrimaryButton>
        </div>
      </div>
    </Screen>
  )
}
