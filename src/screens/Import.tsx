import { useMutation } from 'convex/react'
import { useState, type ChangeEvent } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { count } from '../lib/date'
import { messageFor } from '../lib/errors'
import { useFocusLater } from '../lib/focus'
import { parseHevy, type HevyImport } from '../lib/hevy'
import { BackLink, ErrorNote, Eyebrow, Icon, PrimaryButton, Screen, Title } from '../lib/ui'

const BATCH = 10

type Step =
  | { name: 'pick' }
  | { name: 'preview'; data: HevyImport }
  | { name: 'importing'; data: HevyImport; done: number }
  | { name: 'done'; imported: number; skipped: number }

export default function Import({ groupId }: { groupId: Id<'groups'> }) {
  const importWorkouts = useMutation(api.imports.workouts)
  const [step, setStep] = useState<Step>({ name: 'pick' })
  const [error, setError] = useState<string | null>(null)
  const focus = useFocusLater()

  async function pick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file === undefined) return
    setError(null)
    try {
      const data = parseHevy(await file.text())
      if (data.days.length === 0) setError('Não achei nenhuma série com carga nesse arquivo.')
      else {
        focus.later('import')
        setStep({ name: 'preview', data })
      }
    } catch {
      setError('Esse arquivo não parece o export de treinos do Hevy (workout_data.csv).')
    }
  }

  async function start(data: HevyImport) {
    setError(null)
    let imported = 0
    let skipped = 0
    try {
      for (let at = 0; at < data.days.length; at += BATCH) {
        setStep({ name: 'importing', data, done: at })
        const result = await importWorkouts({ groupId, days: data.days.slice(at, at + BATCH) })
        imported += result.imported
        skipped += result.skipped
      }
      focus.later('done')
      setStep({ name: 'done', imported, skipped })
    } catch (caught) {
      setError(`${messageFor(caught)} ${imported > 0 ? `${count(imported, 'dia entrou', 'dias entraram')}; mande o arquivo de novo pra continuar.` : ''}`)
      focus.later('import')
      setStep({ name: 'preview', data })
    }
  }

  return (
    <Screen>
      <div className="-mt-2">
        <BackLink href="#/perfil" label="Voltar para o perfil" />
      </div>
      <div className="mt-1 flex flex-col gap-1.5">
        <Eyebrow>Treino solo</Eyebrow>
        <Title>Importar do Hevy</Title>
        <p className="m-0 text-[15px] leading-[1.45] text-muted">
          No Hevy: Perfil, engrenagem, <b className="text-chalk">Export &amp; Import Data</b>, <b className="text-chalk">Export Workouts</b>. Depois escolha aqui o
          arquivo workout_data.csv.
        </p>
      </div>

      {step.name === 'pick' && (
        <label className="mt-6 flex h-[120px] cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-line-strong text-[15px] font-semibold text-chalk has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-lime">
          <Icon d="M12 15V4M8 8l4-4 4 4M5 13v6h14v-6" size={26} />
          Escolher o arquivo .csv
          <input ref={focus.target('file')} type="file" accept=".csv,text/csv" onChange={(event) => void pick(event)} className="sr-only" />
        </label>
      )}

      {(step.name === 'preview' || step.name === 'importing') && <Preview data={step.data} />}

      {step.name === 'done' && (
        <div className="mt-6 flex flex-col gap-1 rounded-[18px] bg-lime px-[18px] py-4 text-ink">
          <span className="font-display text-[44px] leading-[0.95] font-bold">{count(step.imported, 'dia', 'dias')}</span>
          <span className="text-[13px] leading-[1.35]">
            {step.imported > 0 ? 'de treino importados. Seus recordes e o histórico já estão no perfil.' : 'novos: esses treinos já estavam aqui.'}
            {step.skipped > 0 && ` ${count(step.skipped, 'dia já tinha', 'dias já tinham')} treino aqui e ficou como estava.`}
          </span>
        </div>
      )}

      <div className="mt-auto flex flex-col gap-2 pt-6">
        {error !== null && <ErrorNote>{error}</ErrorNote>}
        {step.name === 'preview' && (
          <>
            <PrimaryButton buttonRef={focus.target('import')} type="button" onClick={() => void start(step.data)}>
              Importar {count(step.data.days.length, 'dia', 'dias')}
            </PrimaryButton>
            <button
              type="button"
              onClick={() => {
                focus.later('file')
                setStep({ name: 'pick' })
              }}
              className="h-12 text-[15px] font-semibold text-muted">
              Escolher outro arquivo
            </button>
          </>
        )}
        {step.name === 'importing' && (
          <PrimaryButton type="button" disabled>
            Importando… {step.done} de {step.data.days.length}
          </PrimaryButton>
        )}
        {step.name === 'done' && (
          <a ref={focus.target('done')} href="#/perfil" className="flex h-14 items-center justify-center rounded-2xl bg-chalk font-display text-[22px] font-bold tracking-[0.03em] text-ink uppercase no-underline">
            Ver meu perfil
          </a>
        )}
      </div>
    </Screen>
  )
}

function Preview({ data }: { data: HevyImport }) {
  const first = data.days[0].date
  const last = data.days[data.days.length - 1].date
  const names = new Set(data.days.flatMap((day) => day.exercises.map((exercise) => exercise.name)))
  const merged = data.workouts - data.days.length
  const notes = [
    data.skipped.warmup > 0 && `${count(data.skipped.warmup, 'série de aquecimento fica', 'séries de aquecimento ficam')} de fora do volume.`,
    data.skipped.noWeight > 0 && `${count(data.skipped.noWeight, 'série sem carga', 'séries sem carga')} (peso do corpo, cardio ou tempo) ${data.skipped.noWeight === 1 ? 'fica' : 'ficam'} de fora.`,
    data.skipped.extra > 0 && `${count(data.skipped.extra, 'série passa', 'séries passam')} de 10 no mesmo exercício e ${data.skipped.extra === 1 ? 'fica' : 'ficam'} de fora.`,
    merged > 0 && `${count(merged, 'dia teve', 'dias tiveram')} dois treinos: viram um só.`,
    'Dias que já têm treino aqui ficam como estão.',
  ].filter((note): note is string => typeof note === 'string')

  return (
    <>
      <div className="mt-6 grid grid-cols-3 gap-2.5">
        <Stat value={`${data.days.length}`} label="dias de treino" />
        <Stat value={`${data.sets}`} label="séries" />
        <Stat value={`${names.size}`} label="exercícios" />
      </div>
      <p className="mt-3 mb-0 text-sm text-muted">
        De {fullDate(first)} a {fullDate(last)}. Nomes em português quando o app conhece o exercício.
      </p>
      <ul className="mt-3 mb-0 flex list-none flex-col gap-1.5 p-0">
        {notes.map((note) => (
          <li key={note} className="flex items-start gap-2 text-[13px] leading-[1.4] text-muted">
            <Icon d="M5 12.5l4.5 4.5L19 7.5" size={16} strokeWidth={2.5} className="mt-0.5 shrink-0 text-lime" />
            {note}
          </li>
        ))}
      </ul>
    </>
  )
}

function fullDate(dateKey: string) {
  const [year, month, day] = dateKey.split('-').map(Number)
  return new Date(year, month - 1, day).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', year: 'numeric' })
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-2xl bg-surface px-3.5 py-3">
      <span className="font-display text-[34px] leading-none font-bold">{value}</span>
      <span className="text-xs leading-tight text-muted">{label}</span>
    </div>
  )
}
