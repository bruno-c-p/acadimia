import { useState } from 'react'
import { formatKg } from '../lib/date'
import { clearDraft, loadDraft, saveDraft } from '../lib/drafts'
import { saveSets } from '../lib/outbox'
import { navigate } from '../lib/router'
import { exerciseStandings, mySets, rank, sumVolumes, type Day } from '../lib/score'
import { BackLink, Eyebrow, ErrorNote, PrimaryButton, Screen, SectionLabel } from '../lib/ui'

function toNumber(text: string): number | null {
  const value = Number.parseFloat(text.replace(',', '.'))
  return Number.isFinite(value) && value > 0 ? value : null
}

/** Log weight and reps for every set of one exercise. Saving needs both, on every set. */
export default function Log({ day, exerciseId }: { day: Day; exerciseId: string }) {
  const index = day.exercises.findIndex((item) => item.exerciseId === exerciseId)
  const exercise = day.exercises[index]
  const [rows, setRows] = useState(() => {
    const saved = exercise === undefined ? [] : mySets(day, exerciseId)
    // Unsaved typing wins over saved sets, so leaving and coming back keeps it.
    const draft = loadDraft(exerciseId)
    return Array.from({ length: exercise?.sets ?? 0 }, (_, i) => ({
      kg: draft?.[i]?.kg ?? (saved[i] === undefined ? '' : String(saved[i].kg).replace('.', ',')),
      reps: draft?.[i]?.reps ?? (saved[i] === undefined ? '' : String(saved[i].reps)),
    }))
  })

  if (exercise === undefined) {
    return (
      <Screen>
        <BackLink href="#/" label="Voltar para o treino do dia" />
        <ErrorNote>Esse exercício não está mais no treino de hoje.</ErrorNote>
      </Screen>
    )
  }

  const parsed = rows.map((row) => ({ kg: toNumber(row.kg), reps: toNumber(row.reps) }))
  const complete = parsed.filter((set) => set.kg !== null && set.reps !== null) as { kg: number; reps: number }[]
  const missing = parsed.length - complete.length
  const total = complete.reduce((sum, set) => sum + set.kg * set.reps, 0)

  // Live board for this exercise: everyone else's saved volume, mine as typed.
  const me = day.members.find((member) => member.isMe)
  const volumes = sumVolumes(day.entries.filter((entry) => entry.exerciseId === exerciseId && entry.userId !== me?.userId))
  if (me !== undefined) volumes.set(me.userId, total)
  const board = rank(day.members, volumes).filter((member) => member.volume > 0 || member.isMe)
  const myIndex = board.findIndex((member) => member.isMe)
  const above = myIndex > 0 ? board[myIndex - 1] : undefined
  const othersHaveVolume = exerciseStandings(day, exerciseId).some((member) => !member.isMe && member.volume > 0)

  function update(i: number, field: 'kg' | 'reps', value: string) {
    const clean = value.replace(field === 'kg' ? /[^0-9.,]/g : /[^0-9]/g, '').slice(0, 6)
    const next = rows.map((row, at) => (at === i ? { ...row, [field]: clean } : row))
    setRows(next)
    saveDraft(exerciseId, next)
  }

  function save() {
    saveSets(exerciseId, complete.map((set) => ({ kg: set.kg, reps: Math.round(set.reps) })))
    clearDraft(exerciseId)
    navigate('#/')
  }

  return (
    <Screen>
      <div className="-mt-2 flex items-center justify-between">
        <BackLink href="#/" label="Voltar para o treino do dia" />
        <Eyebrow>
          Exercício {index + 1} de {day.exercises.length}
        </Eyebrow>
        <span className="w-11" />
      </div>

      <div className="mt-1 flex flex-col gap-1">
        <h1 className="m-0 font-display text-[40px] leading-none font-bold uppercase">{exercise.name}</h1>
        <span className="text-sm text-muted">Volume = carga × reps, somando as {exercise.sets} séries.</span>
      </div>

      <div className="mt-3.5 flex flex-col gap-1.5 rounded-[20px] bg-surface px-[18px] py-3.5">
        <Eyebrow>Seu volume até agora</Eyebrow>
        <div className="flex items-baseline gap-2">
          <span className="font-display text-[64px] leading-[0.9] font-bold">{formatKg(total)}</span>
          <span className="font-display text-2xl font-semibold text-muted uppercase">kg</span>
        </div>
        <span className={`text-sm font-semibold ${above === undefined ? 'text-lime' : 'text-warn'}`}>
          {above !== undefined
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
          return (
            <div key={i} className="flex items-center gap-2">
              <span className="w-[26px] font-display text-xl font-bold text-muted">{i + 1}ª</span>
              <input
                type="text"
                inputMode="decimal"
                aria-label={`Carga em kg da ${i + 1}ª série`}
                placeholder="kg"
                value={row.kg}
                onChange={(event) => update(i, 'kg', event.target.value)}
                className={`h-[52px] w-[104px] rounded-xl border-2 bg-surface px-3 text-center font-display text-[26px] font-bold text-chalk outline-none focus:border-lime ${set.kg === null ? 'border-warn' : 'border-line'}`}
              />
              <span aria-hidden="true" className="w-3 text-center text-muted">×</span>
              <input
                type="text"
                inputMode="numeric"
                aria-label={`Repetições da ${i + 1}ª série`}
                placeholder="reps"
                value={row.reps}
                onChange={(event) => update(i, 'reps', event.target.value)}
                className={`h-[52px] w-[84px] rounded-xl border-2 bg-surface px-3 text-center font-display text-[26px] font-bold text-chalk outline-none focus:border-lime ${set.reps === null ? 'border-warn' : 'border-line'}`}
              />
              <span className={`flex-1 text-right font-display text-[22px] font-bold ${done ? '' : 'text-warn'}`}>
                {done ? formatKg(set.kg! * set.reps!) : 'falta'}
              </span>
            </div>
          )
        })}
      </div>

      <div className="mt-[18px] mb-2">
        <SectionLabel>Placar ao vivo · {exercise.name}</SectionLabel>
      </div>
      <ol className="m-0 flex list-none flex-col gap-1 p-0">
        {board.map((member, at) => (
          <li key={member.userId} className={`flex h-[38px] items-center gap-3 rounded-[10px] px-3.5 ${member.isMe ? 'bg-lime text-ink' : 'bg-surface'}`}>
            <span className="w-7 font-display text-lg font-bold">{member.position ?? at + 1}º</span>
            <span className="flex-1 text-sm font-semibold">{member.isMe ? 'Você' : member.nickname}</span>
            <span className="font-display text-xl font-bold">{formatKg(member.volume)} kg</span>
          </li>
        ))}
      </ol>

      <div className="mt-auto flex flex-col gap-2 pt-6">
        {missing > 0 && (
          <span role="status" className="text-center text-[13px] font-semibold text-warn">
            {missing === 1
              ? 'Preencha carga e reps da série que falta pra salvar.'
              : `Preencha carga e reps das ${missing} séries que faltam pra salvar.`}
          </span>
        )}
        <PrimaryButton type="button" disabled={missing > 0} onClick={save}>
          Salvar séries
        </PrimaryButton>
      </div>
    </Screen>
  )
}
