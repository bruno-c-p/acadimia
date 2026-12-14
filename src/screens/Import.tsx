import { useMutation } from 'convex/react'
import { useState, type ChangeEvent } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { count } from '../lib/date'
import { messageFor } from '../lib/errors'
import { parseHevy, type HevyImport } from '../lib/hevy'
import { BackLink, ErrorNote, Header, Hero, Icon, PRIMARY, PrimaryButton, SECONDARY_TALL, Screen, Stats, TextButton } from '../lib/ui'

const BATCH = 10

type Step =
  | { name: 'pick' }
  | { name: 'preview'; data: HevyImport }
  | { name: 'importing'; data: HevyImport; done: number }
  | { name: 'done'; imported: number; skipped: number }

export default function Import({ groupId, isAdmin }: { groupId: Id<'groups'>; isAdmin: boolean }) {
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
    <Screen current="profile" isAdmin={isAdmin} solo>
      <Header back={<BackLink href="#/perfil" label="Voltar para o perfil" />} title="Importar do Hevy" />
      {step.name === 'pick' && <p className="text-sm text-muted">No Hevy: Perfil › Configurações › Export &amp; Import Data › Export Workouts. O arquivo é o workout_data.csv.</p>}

      {(step.name === 'preview' || step.name === 'importing') && <Preview data={step.data} />}

      {step.name === 'done' && (
        <Hero
          className="mt-4"
          title={count(step.imported, 'dia importado', 'dias importados')}
          caption={step.skipped > 0 ? `${count(step.skipped, 'dia já tinha', 'dias já tinham')} treino e ficou como estava` : undefined}
        />
      )}

      <div className="mt-auto flex flex-col gap-2 pt-8">
        {error !== null && <ErrorNote>{error}</ErrorNote>}
        {step.name === 'pick' && (
          <label className={`cursor-pointer ${PRIMARY}`}>
            <Icon d="M12 15V4M8 8l4-4 4 4M5 13v6h14v-6" />
            Escolher arquivo
            <input type="file" accept=".csv,text/csv" onChange={(event) => void pick(event)} className="sr-only" />
          </label>
        )}
        {step.name === 'preview' && (
          <>
            <PrimaryButton type="button" onClick={() => void start(step.data)}>
              Importar {count(step.data.days.length, 'dia', 'dias')}
            </PrimaryButton>
            <TextButton type="button" quiet onClick={() => setStep({ name: 'pick' })}>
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
          <a href="#/perfil" className={SECONDARY_TALL}>
            Ver perfil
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
    data.skipped.warmup > 0 && `${count(data.skipped.warmup, 'série de aquecimento fica', 'séries de aquecimento ficam')} de fora.`,
    data.skipped.noWeight > 0 && `${count(data.skipped.noWeight, 'série sem carga fica', 'séries sem carga ficam')} de fora.`,
    data.skipped.extra > 0 && `${count(data.skipped.extra, 'série passa', 'séries passam')} de 10 no mesmo exercício e ${data.skipped.extra === 1 ? 'fica' : 'ficam'} de fora.`,
    merged > 0 && `${count(merged, 'dia teve', 'dias tiveram')} dois treinos: viram um só.`,
  ].filter((note): note is string => typeof note === 'string')

  return (
    <>
      <p className="text-sm text-muted">
        {fullDate(first)} a {fullDate(last)}
      </p>
      <Stats
        items={[
          { value: `${data.days.length}`, label: data.days.length === 1 ? 'dia' : 'dias' },
          { value: `${data.sets}`, label: data.sets === 1 ? 'série' : 'séries' },
          { value: `${names.size}`, label: names.size === 1 ? 'exercício' : 'exercícios' },
        ]}
      />
      {notes.length > 0 && (
        <ul className="mt-4 flex flex-col gap-1 text-sm text-muted">
          {notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      )}
    </>
  )
}

function fullDate(dateKey: string) {
  const [year, month, day] = dateKey.split('-').map(Number)
  return new Date(year, month - 1, day).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', year: 'numeric' })
}
