import { useMutation } from 'convex/react'
import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { formatKg, longDate, shortDate } from '../lib/date'
import { clearDraft, loadDraft, saveDraft, type DraftRow } from '../lib/drafts'
import { messageFor } from '../lib/errors'
import { saveSets } from '../lib/outbox'
import { cleanInput } from '../lib/cleanInput'
import { canSaveRows, lastSetsText, readRows, startRows, suggestedRow, untouched, type LastLoad } from '../lib/logging'
import { celebrate, exerciseHref, newRecord, type Best } from '../lib/history'
import { navigate } from '../lib/router'
import { selectOnFocus } from '../lib/selectOnFocus'
import { rank, setsOf, sumVolumes, type Day } from '../lib/score'
import { BackLink, Eyebrow, ErrorNote, PrimaryButton, Screen, SectionLabel, TextButton } from '../lib/ui'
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
  const { parsed, half, skipped, total } = read
  const done = read.complete
  const hasAuto = rows.some(untouched)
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

  return (
    <Screen>
      <div className="-mt-2 flex items-center justify-between">
        <BackLink href={backHref} label={past === undefined ? 'Voltar para o treino do dia' : 'Voltar para o dia'} />
        <Eyebrow>
          {past !== undefined && `${shortDate(past.date)} · `}Exercício {index + 1} de {day.exercises.length}
        </Eyebrow>
        <span className="w-11" />
      </div>

      <div className="mt-1 flex flex-col gap-1">
        <h1 className="m-0 font-display text-[40px] leading-none font-bold uppercase">{exercise.name}</h1>
        <span className="text-sm text-muted">
          {mine ? `Volume = carga × reps, somando as ${exercise.sets} séries.` : `Corrigindo as séries de ${target.nickname}.`}
        </span>
        {lastLoad !== undefined && lastSetsText(lastLoad) !== '' && (
          <span className="text-sm text-lime">
            Última vez ({longDate(lastLoad.date)}): {lastSetsText(lastLoad)}.{' '}
            {/* Some sem sair do lugar: tirar a frase encurtava o parágrafo e a tela subia no meio da digitação. */}
            <span aria-hidden={!hasAuto} className={`transition-opacity duration-200 ${hasAuto ? '' : 'opacity-0'}`}>
              Digite as reps de hoje pra contar.
            </span>
          </span>
        )}
        {mine && (
          <a href={exerciseHref(exercise.name)} className="flex items-center gap-1 text-sm font-semibold text-chalk no-underline">
            {logging && record !== undefined ? `Recorde: ${formatKg(record.kg)} kg × ${record.reps}` : 'Seu histórico'}
            <span className="text-muted">· ver evolução ›</span>
          </a>
        )}
      </div>

      <div className="mt-3.5 flex flex-col gap-1.5 rounded-[20px] bg-surface px-[18px] py-3.5">
        <Eyebrow>{mine ? 'Seu volume até agora' : `Volume de ${target.nickname}`}</Eyebrow>
        <div className="flex items-baseline gap-2">
          <span className="font-display text-[64px] leading-[0.9] font-bold tabular-nums">{formatKg(total)}</span>
          <span className="font-display text-2xl font-semibold text-muted uppercase">kg</span>
        </div>
        <span className={`text-sm font-semibold ${above === undefined ? 'text-lime' : 'text-warn'}`}>
          {solo
            ? total > 0
              ? 'Somando as séries deste exercício'
              : 'Preencha as séries'
            : !mine
            ? above !== undefined
              ? `${formatKg(above.volume - total)} kg atrás de ${above.isMe ? 'você' : above.nickname}`
              : total > 0
                ? `Lidera em ${exercise.name.toLowerCase()}`
                : 'Sem séries neste exercício'
            : above !== undefined
              ? `Faltam ${formatKg(above.volume - total)} kg pra alcançar ${above.nickname}`
              : total > 0 && othersHaveVolume
                ? `Você lidera em ${exercise.name.toLowerCase()}`
                : total > 0
                  ? 'Você abre o placar deste exercício'
                  : 'Preencha as séries pra entrar no placar'}
        </span>
      </div>

      <div className="mt-4 flex flex-col gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold tracking-[0.08em] text-muted uppercase">
          <span className="w-[26px]">Nº</span>
          <span className="w-[104px]">Carga (kg)</span>
          <span className="w-3" />
          <span className="w-[84px]">Reps</span>
          <span className="flex-1 text-right">Volume</span>
        </div>
        {rows.map((row, i) => {
          const set = parsed[i]
          const done = set.kg !== null && set.reps !== null
          const blank = set.kg === null && set.reps === null
          return (
            <div key={i} className="flex items-center gap-2">
              <span className="w-[26px] font-display text-xl font-bold text-muted">{i + 1}ª</span>
              <input
                type="text"
                inputMode="decimal"
                aria-label={`Carga em kg da ${i + 1}ª série`}
                placeholder="kg"
                value={row.kg}
                onChange={(event) => update(i, 'kg', event)}
                {...selectOnFocus}
                className={`h-[52px] w-[104px] rounded-xl border-2 bg-surface px-3 text-center font-display text-[26px] font-bold outline-none focus:border-lime ${untouched(row) ? 'text-muted' : 'text-chalk'} ${set.kg === null && !blank ? 'border-warn' : 'border-line'}`}
              />
              <span aria-hidden="true" className="w-3 text-center text-muted">×</span>
              <input
                type="text"
                inputMode="numeric"
                aria-label={`Repetições da ${i + 1}ª série`}
                placeholder="reps"
                value={row.reps}
                onChange={(event) => update(i, 'reps', event)}
                {...selectOnFocus}
                className={`h-[52px] w-[84px] rounded-xl border-2 bg-surface px-3 text-center font-display text-[26px] font-bold outline-none focus:border-lime ${untouched(row) ? 'text-muted' : 'text-chalk'} ${set.reps === null && !blank ? 'border-warn' : 'border-line'}`}
              />
              <span className={`flex-1 text-right font-display text-[22px] font-bold tabular-nums ${done ? '' : blank ? 'text-muted' : 'text-warn'}`}>
                {done ? formatKg(set.kg! * set.reps!) : blank ? '–' : 'falta'}
              </span>
            </div>
          )
        })}
      </div>

      {!solo && (
      <>
      <div className="mt-[18px] mb-2">
        <SectionLabel>
          {past === undefined ? 'Placar ao vivo' : 'Placar do dia'} · {exercise.name}
        </SectionLabel>
      </div>
      <ol className="m-0 flex list-none flex-col gap-1 p-0">
        {board.map((member, at) => (
          <li key={member.userId} className={`flex h-[38px] items-center gap-3 rounded-[10px] px-3.5 ${member.userId === target.userId ? 'bg-lime text-ink' : 'bg-surface'}`}>
            <span className="w-7 font-display text-lg font-bold">{member.position ?? at + 1}º</span>
            <span className="flex-1 text-sm font-semibold">{member.isMe ? 'Você' : member.nickname}</span>
            <span className="font-display text-xl font-bold tabular-nums">{formatKg(member.volume)} kg</span>
          </li>
        ))}
      </ol>
      </>
      )}

      <div className="mt-auto flex flex-col gap-2 pt-2">
        {/* Espaço fixo de duas linhas pros avisos: aparecendo e sumindo a cada tecla, eles empurravam o botão de salvar. */}
        <div className="flex min-h-10 flex-col justify-end gap-1">
        {half > 0 ? (
          <span role="status" className="text-center text-[13px] font-semibold text-warn">
            {half === 1
              ? 'Uma série tem só carga ou só reps. Complete ou apague pra salvar.'
              : `${half} séries têm só carga ou só reps. Complete ou apague pra salvar.`}
          </span>
        ) : done > 0 && skipped > 0 ? (
          <span role="status" className="text-center text-[13px] font-semibold text-muted">
            {skipped === 1 ? 'A série em branco fica como não feita.' : `As ${skipped} séries em branco ficam como não feitas.`}
          </span>
        ) : null}
        {error !== null && <ErrorNote>{error}</ErrorNote>}
        {savedHere && (
          <span role="status" className="text-center text-[13px] font-semibold text-muted">
            Salvo.
          </span>
        )}
        </div>
        <PrimaryButton type="button" disabled={!canSave || sending} onClick={() => save(false)}>
          {sending ? 'Salvando…' : deleting ? 'Apagar séries' : 'Salvar e voltar pra lista'}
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
