import { useMutation } from 'convex/react'
import { useState, type ChangeEvent } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { count } from '../lib/date'
import { messageFor } from '../lib/errors'
import { parseHevy, type HevyImport } from '../lib/hevy'
import { BackLink, ErrorNote, Header, Icon, PRIMARY, PrimaryButton, Screen, TextButton } from '../lib/ui'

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

  async function pick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file === undefined) return
    setError(null)
    try {
      const data = parseHevy(await file.text())
      if (data.days.length === 0) setError('Não achei nenhuma série com carga nesse arquivo.')
      else setStep({ name: 'preview', data })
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
      setStep({ name: 'done', imported, skipped })
    } catch (caught) {
      setError(`${messageFor(caught)} ${imported > 0 ? `${count(imported, 'dia entrou', 'dias entraram')}; mande o arquivo de novo pra continuar.` : ''}`)
      setStep({ name: 'preview', data })
    }
  }

  return (
    <Screen>
      <Header back={<BackLink href="#/perfil" label="Voltar para o perfil" />} title="Importar do Hevy" />
      <p className="m-0 mt-2 text-sm text-muted">Hevy › Perfil › Configurações › Export &amp; Import Data › Export Workouts</p>

      {step.name === 'pick' && (
        <label className="mt-6 flex h-32 cursor-pointer flex-col items-center justify-center gap-2 rounded-lg bg-surface text-base font-semibold text-chalk">
          <Icon d="M12 15V4M8 8l4-4 4 4M5 13v6h14v-6" size={24} />
          Escolher workout_data.csv
          <input type="file" accept=".csv,text/csv" onChange={(event) => void pick(event)} className="sr-only" />
        </label>
      )}

      {(step.name === 'preview' || step.name === 'importing') && <Preview data={step.data} />}

      {step.name === 'done' && (
        <div className="mt-6 flex flex-col">
          <span className="font-display text-2xl font-bold">{count(step.imported, 'dia', 'dias')}</span>
          <span className="text-sm text-muted">
            {step.imported > 0 ? 'importados.' : 'novos: já estavam aqui.'}
            {step.skipped > 0 && ` ${count(step.skipped, 'dia já tinha', 'dias já tinham')} treino e ${step.skipped === 1 ? 'ficou' : 'ficaram'} como estava.`}
          </span>
        </div>
      )}

      <div className="mt-auto flex flex-col gap-2 pt-8">
        {error !== null && <ErrorNote>{error}</ErrorNote>}
        {step.name === 'preview' && (
          <>
            <PrimaryButton type="button" onClick={() => void start(step.data)}>
              Importar {count(step.data.days.length, 'dia', 'dias')}
            </PrimaryButton>
            <TextButton type="button" onClick={() => setStep({ name: 'pick' })} tone="muted">
              Escolher outro arquivo
            </TextButton>
          </>
        )}
        {step.name === 'importing' && (
          <PrimaryButton type="button" disabled>
            Importando… {step.done} de {step.data.days.length}
          </PrimaryButton>
        )}
        {step.name === 'done' && (
          <a href="#/perfil" className={PRIMARY}>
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
  const left = data.skipped.warmup + data.skipped.noWeight + data.skipped.extra
  const notes = [
    left > 0 && `${count(left, 'série fica', 'séries ficam')} de fora (aquecimento, sem carga ou além de 10).`,
    merged > 0 && `${count(merged, 'dia teve', 'dias tiveram')} dois treinos: viram um só.`,
  ].filter((note): note is string => typeof note === 'string')

  return (
    <>
      <div className="mt-6 grid grid-cols-3 gap-4">
        <Stat value={`${data.days.length}`} label="dias" />
        <Stat value={`${data.sets}`} label="séries" />
        <Stat value={`${names.size}`} label="exercícios" />
      </div>
      <p className="mt-4 mb-0 text-sm text-muted">
        {fullDate(first)} a {fullDate(last)}
      </p>
      {notes.map((note) => (
        <p key={note} className="mt-2 mb-0 text-sm text-muted">
          {note}
        </p>
      ))}
    </>
  )
}

function fullDate(dateKey: string) {
  const [year, month, day] = dateKey.split('-').map(Number)
  return new Date(year, month - 1, day).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', year: 'numeric' })
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex flex-col">
      <span className="font-display text-xl font-bold">{value}</span>
      <span className="text-xs text-muted">{label}</span>
    </div>
  )
}
