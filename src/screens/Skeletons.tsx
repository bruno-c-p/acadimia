import { useState } from 'react'
import { count } from '../lib/date'
import { dayHref, type Route } from '../lib/router'
import { guessShape, type Shape } from '../lib/shape'
import { Bone, HeroBone, IconBone, Loading, PULSE, TextBone } from '../lib/skeleton'
import { BackLink, CHEVRON, Header, Icon, PrimaryButton, ROW, ROW_LINE, ROW_NAME, ROW_RANK, SECONDARY_TALL, Screen, SectionTitle, TabScreen } from '../lib/ui'

const EXERCISES = ['Supino reto', 'Agachamento livre', 'Remada curvada', 'Desenvolvimento', 'Rosca direta', 'Leg press']
const PEOPLE = ['Fulano', 'Ciclana', 'Beltrano', 'Maria', 'João']

export type SkeletonHints = {
  date?: string
  people?: number
  rows?: number
  exercise?: { name: string; sets: number; index: number; total: number }
}

/** Esqueleto de toda tela que não é a de hoje: fica num pedaço à parte, fora do primeiro carregamento. */
export function RouteSkeleton({ route, date, people, rows, exercise }: { route: Exclude<Route, { name: 'today' }> } & SkeletonHints) {
  // O palpite fica o mesmo enquanto este esqueleto estiver na tela: o dia que chega no meio do
  // caminho é salvo e mudaria abas e linhas aqui, um pulo a mais antes da tela de verdade.
  const [shape] = useState(guessShape)
  if (route.name === 'exercise') {
    return (
      <Screen current="profile" isAdmin={shape.isAdmin} solo={shape.solo}>
        <Header back={<BackLink href="#/perfil" label="Voltar" anywhere />} title={route.exercise} />
        <ExerciseSkeleton />
      </Screen>
    )
  }
  if (route.name === 'day') return <PastDayScreenSkeleton shape={shape} date={date} people={people ?? (shape.isAdmin ? shape.people : 0)} rows={rows ?? shape.exercises} />
  if (route.name === 'log') return <LogSkeleton shape={shape} exercise={exercise} people={people ?? 0} />
  if (route.name === 'fix') return <LogSkeleton shape={shape} href={dayHref(route.date, route.userId)} past />
  if (route.name === 'invite') return <InviteSkeleton shape={shape} />
  if (route.name === 'import') return <ImportSkeleton shape={shape} />
  if (route.name === 'groups') return <JoinSkeleton />
  if (route.name === 'ranking') {
    return (
      <TabScreen current="ranking" isAdmin={shape.isAdmin}>
        <Header title="Ranking">
          <IconBone />
        </Header>
        <PeriodTabs />
        <RankingListSkeleton rows={shape.people} podium={shape.people >= 3} />
      </TabScreen>
    )
  }
  if (route.name === 'profile') {
    return (
      <TabScreen current="profile" isAdmin={shape.isAdmin} solo={shape.solo}>
        <Header title={<TextBone>Apelido</TextBone>}>
          <IconBone />
        </Header>
        <ProfileNumbersSkeleton solo={shape.solo} />
      </TabScreen>
    )
  }
  if (route.name === 'admin') {
    return (
      <TabScreen current="admin" isAdmin solo={shape.solo}>
        <Header title="Montar" />
        <div className="mt-4 grid grid-cols-5 gap-1">
          {[0, 1, 2, 3, 4].map((at) => (
            <Bone key={at} className="h-14 rounded-md" />
          ))}
        </div>
        <AdminListSkeleton rows={shape.exercises} />
      </TabScreen>
    )
  }
  return null
}

function InviteSkeleton({ shape }: { shape: Shape }) {
  const canShare = typeof navigator !== 'undefined' && 'share' in navigator
  const title = shape.solo ? 'Grupos' : (shape.group ?? <TextBone>Grupo da academia</TextBone>)
  return (
    <Screen current="today" isAdmin={shape.isAdmin} solo={shape.solo}>
      <Loading>
        <Header back={<BackLink href="#/" label="Voltar para o treino do dia" />} title={title} />
        {!shape.solo && (
          <>
            <div aria-hidden="true" className={`mt-4 flex flex-col items-center gap-3 rounded-lg bg-surface p-4 ${PULSE}`}>
              <span className="invisible display-xl">ABC123</span>
              <span className="h-11 w-full" />
            </div>
            {canShare && <Bone className="mt-2 h-11 rounded-md" />}
            <SectionTitle>{shape.group !== null ? count(shape.people, 'pessoa', 'pessoas') : <TextBone>6 pessoas</TextBone>}</SectionTitle>
            <ul>
              {Array.from({ length: shape.people }, (_, at) => (
                <li key={at} className={ROW}>
                  <TextBone className="text-base font-semibold">{PEOPLE[at % PEOPLE.length]}</TextBone>
                </li>
              ))}
            </ul>
          </>
        )}
        <SectionTitle>Seus grupos</SectionTitle>
        <ul>
          <li className={ROW}>
            <TextBone className="text-base font-semibold">Grupo da academia</TextBone>
          </li>
        </ul>
      </Loading>
    </Screen>
  )
}

/** Importar não espera dado nenhum: o esqueleto é a própria tela sem o botão, enquanto o pedaço dela chega. */
function ImportSkeleton({ shape }: { shape: Shape }) {
  return (
    <Screen current="profile" isAdmin={shape.isAdmin} solo={shape.solo}>
      <Loading className="flex flex-1 flex-col">
        <Header back={<BackLink href="#/perfil" label="Voltar para o perfil" />} title="Importar do Hevy" />
        <p className="text-sm text-muted">No Hevy: Perfil › Configurações › Export &amp; Import Data › Export Workouts. O arquivo é o workout_data.csv.</p>
        <div className="mt-auto pt-8">
          <Bone className="h-14 rounded-md" />
        </div>
      </Loading>
    </Screen>
  )
}

/** Entrar em mais um grupo: a tela é quase toda fixa, então o esqueleto é ela mesma sem os campos. */
function JoinSkeleton() {
  return (
    <Screen>
      <Loading className="flex flex-1 flex-col">
        <Header back={<BackLink href="#/convidar" label="Voltar para o grupo" />} title="Entrar no grupo" />
        <div className="mt-4 flex flex-1 flex-col gap-4">
          {['Código do grupo', 'Seu apelido'].map((label, at) => (
            <div key={label} className="flex flex-col gap-1">
              <span className="text-sm text-muted">{label}</span>
              <Bone className="h-14 rounded-md" />
              {at === 0 && <span className="text-sm">&nbsp;</span>}
            </div>
          ))}
          <div className="mt-auto flex flex-col gap-2 pt-8">
            <PrimaryButton type="button" disabled>
              Pedir pra entrar
            </PrimaryButton>
            <span className="h-11" />
            <span className="h-11" />
          </div>
        </div>
      </Loading>
    </Screen>
  )
}

/**
 * Tela de registrar séries enquanto carrega. Com o exercício já conhecido (vindo do treino do dia),
 * mostra o nome e o número de séries de verdade, e só o que depende do servidor pulsa.
 */
export function LogSkeleton({
  shape,
  href = '#/',
  exercise,
  people = 0,
  past = false,
}: {
  shape: Shape
  href?: string
  exercise?: { name: string; sets: number; index: number; total: number }
  people?: number
  past?: boolean
}) {
  const sets = exercise?.sets ?? 4
  return (
    <Screen current={past ? 'profile' : 'today'} isAdmin={shape.isAdmin} solo={shape.solo}>
      <Loading className="flex flex-1 flex-col">
        <Header back={<BackLink href={href} label="Voltar" />} title={exercise?.name ?? <TextBone>Supino reto</TextBone>} />
        <p className="flex text-sm">
          <TextBone className="font-semibold">Recorde 80 kg × 10</TextBone>
        </p>
        <div className="mt-4 flex flex-col gap-2 pb-6">
          <div aria-hidden="true" className="flex items-center gap-2 text-sm text-muted">
            <span className="w-6 shrink-0" />
            <span className="flex-1 text-center">kg</span>
            <span className="w-4 shrink-0" />
            <span className="flex-1 text-center">reps</span>
            <span className="w-1/5 shrink-0 text-right">volume</span>
          </div>
          {Array.from({ length: sets }, (_, at) => (
            <div key={at} className="flex items-center gap-2">
              <span className="w-6 shrink-0 display-sm text-muted">{at + 1}</span>
              <Bone className="h-14 flex-1 rounded-md" />
              <span aria-hidden="true" className="w-4 shrink-0 text-center text-base text-muted">×</span>
              <Bone className="h-14 flex-1 rounded-md" />
              <span className="w-1/5 shrink-0 text-right display-sm text-muted">–</span>
            </div>
          ))}
          {shape.solo ? (
            <div className={`mt-2 border-t ${ROW}`}>
              <span className={ROW_NAME}>Total</span>
              <TextBone className="display-sm">1.234 kg</TextBone>
            </div>
          ) : (
            <>
              <SectionTitle>Placar</SectionTitle>
              <ol>
                {Array.from({ length: Math.max(1, Math.min(people, 2)) }, (_, at) => (
                  <li key={at} className={ROW}>
                    <span className={ROW_RANK}>
                      <TextBone>{at + 1}º</TextBone>
                    </span>
                    <span className={ROW_NAME}>
                      <TextBone>{PEOPLE[at]}</TextBone>
                    </span>
                    <TextBone className="display-sm">1.234 kg</TextBone>
                  </li>
                ))}
              </ol>
            </>
          )}
        </div>
        {/* A barra de salvar já no lugar, como abre de verdade: os dois botões ainda sem poder apertar. */}
        <div className="sticky bottom-0 z-10 -mx-4 mt-auto flex gap-2 border-t border-surface bg-ink px-4 pt-3 pb-safe">
          <button type="button" disabled className={SECONDARY_TALL}>
            Salvar
          </button>
          <PrimaryButton type="button" grow disabled>
            Salvar e voltar
          </PrimaryButton>
        </div>
      </Loading>
    </Screen>
  )
}

/** Corpo da tela de evolução de um exercício enquanto o histórico carrega. */
export function ExerciseSkeleton() {
  return (
    <Loading>
      <HeroBone title="80 kg × 10" caption="Recorde · qua · 2 dez" />
      <h2 className="mt-8 mb-1 display-sm text-muted uppercase">Carga máxima</h2>
      <svg aria-hidden="true" viewBox="0 0 320 140" className={`block h-auto w-full rounded-md bg-surface ${PULSE}`} />
      <p className="mt-1 flex text-sm">
        <TextBone>qua · 2 dez</TextBone>
      </p>
      <SectionTitle>
        <TextBone>4 treinos</TextBone>
      </SectionTitle>
      <ol>
        {[0, 1, 2, 3].map((at) => (
          <li key={at} className={`py-1 ${ROW}`}>
            <span className="flex min-w-0 flex-1 flex-col">
              <TextBone className="text-base font-semibold">qua · 2 dez</TextBone>
              <TextBone className="text-sm">80×10 · 80×10 · 80×10 · 80×10</TextBone>
            </span>
            <TextBone className="display-sm">3.200 kg</TextBone>
          </li>
        ))}
      </ol>
    </Loading>
  )
}

/** Tela de corrigir séries de outro dia enquanto o dia carrega. */
export function PastDayScreenSkeleton({ shape, date, people = 0, rows = 4 }: { shape: Shape; date?: string; people?: number; rows?: number }) {
  return (
    <Screen current="profile" isAdmin={shape.isAdmin} solo={shape.solo}>
      <Loading>
        <Header back={<BackLink href="#/perfil" label="Voltar para o perfil" />} title="Corrigir séries" />
        <div className="mt-2 flex h-11 items-center justify-center rounded-md bg-surface">
          {date === undefined ? <TextBone className="text-base font-semibold">segunda, 7 dez</TextBone> : <span className="text-base font-semibold">{date}</span>}
        </div>
        {people > 1 && (
          <div className="-mx-4 mt-2 flex gap-2 overflow-hidden px-4">
            {Array.from({ length: Math.min(people, 6) }, (_, at) => (
              <Bone key={at} className="h-11 w-1/5 shrink-0 rounded-full" />
            ))}
          </div>
        )}
        <ul className="mt-2">
          {Array.from({ length: rows }, (_, at) => EXERCISES[at % EXERCISES.length]).map((name, at) => (
            <li key={at} className={`py-1 ${ROW}`}>
              <TextBone className="text-base font-semibold">{name}</TextBone>
              <span className="flex-1" />
              <TextBone className="display-sm">2.000 kg</TextBone>
            </li>
          ))}
          <li className={`${ROW} border-b-0`}>
            <span className={`text-muted ${ROW_NAME}`}>Total</span>
            <TextBone className="display-sm">11.897 kg</TextBone>
          </li>
        </ul>
      </Loading>
    </Screen>
  )
}

/** Lista de treinos passados pra copiar, enquanto carrega. */
export function CopyListSkeleton() {
  return (
    <Loading>
      {[0, 1, 2].map((at) => (
        <div key={at} className={`flex flex-col justify-center py-1 ${ROW_LINE}`}>
          <TextBone className="text-base font-semibold">qua · 2 dez</TextBone>
          <TextBone className="text-sm">Supino reto, Agachamento livre, Remada curvada</TextBone>
        </div>
      ))}
    </Loading>
  )
}

/** Dias que ainda não se sabe se têm treino: pulsam em vez de piscar vazio → cheio. */
export const DAY_PENDING = `bg-surface text-muted ${PULSE}`

function PeriodTabs() {
  return (
    <div className="mt-4 grid grid-cols-3 gap-1 rounded-md bg-surface p-1">
      {['Hoje', 'Semana', 'Geral'].map((label, at) => (
        <span key={label} className={`flex h-11 items-center justify-center rounded-sm text-base font-semibold ${at === 0 ? 'bg-chalk text-ink' : 'text-muted'}`}>
          {label}
        </span>
      ))}
    </div>
  )
}

export function RankingListSkeleton({ rows, podium = false }: { rows: number; podium?: boolean }) {
  // Alturas em px de um pódio típico (2º, 1º e 3º), na faixa de 56 a 140 que o pódio de verdade usa.
  const heights = [96, 140, 72]
  const listRows = Math.max(0, podium ? rows - 3 : rows)
  return (
    <Loading>
      {podium && (
        <div className="mt-6 grid grid-cols-3 items-end gap-2 border-b border-surface">
          {[0, 1, 2].map((at) => (
            <div key={at} className="flex flex-col items-center gap-1">
              <TextBone className="text-base font-semibold">Fulano</TextBone>
              <Bone className="w-full rounded-t-md" style={{ height: heights[at] }} />
            </div>
          ))}
        </div>
      )}
      <ol className="mt-2">
        {Array.from({ length: listRows }, (_, at) => (
          <li key={at} className={ROW}>
            <span className={ROW_RANK}>
              <TextBone>{at + 1}º</TextBone>
            </span>
            <span className={ROW_NAME}>
              <TextBone>{PEOPLE[at % PEOPLE.length]}</TextBone>
            </span>
            <TextBone className="display-sm">1.234 kg</TextBone>
          </li>
        ))}
      </ol>
    </Loading>
  )
}

/**
 * Números do perfil enquanto carregam. Vai até o fim de um perfil com histórico (recordes e os 10
 * últimos treinos): os links da conta, que vêm depois, já começam fora da tela em vez de aparecer
 * e descer quando os números chegam.
 */
export function ProfileNumbersSkeleton({ solo = false }: { solo?: boolean }) {
  return (
    <Loading>
      <HeroBone title="12.345 kg" caption="Volume total" />
      <div className="mt-4 grid grid-cols-3 gap-2">
        {[0, 1, 2].map((at) => (
          <div key={at} className="flex flex-col">
            <TextBone className="display-md">12</TextBone>
            <TextBone className="text-sm">treinos</TextBone>
          </div>
        ))}
      </div>
      <Bone className="mt-4 h-11 rounded-md" />
      <SectionTitle>Recordes</SectionTitle>
      <ul>
        {Array.from({ length: 9 }, (_, at) => (
          <li key={at} className={ROW}>
            <span className={ROW_NAME}>
              <TextBone>{at === 0 ? 'Melhor dia' : EXERCISES[(at - 1) % EXERCISES.length]}</TextBone>
            </span>
            <TextBone className="display-sm">80 kg × 10</TextBone>
            <Icon d={CHEVRON} className="shrink-0 text-muted" />
          </li>
        ))}
      </ul>
      <SectionTitle>Treinos</SectionTitle>
      <ol>
        {Array.from({ length: 10 }, (_, at) => (
          <li key={at} className={ROW}>
            {!solo && (
              <span className={ROW_RANK}>
                <TextBone>1º</TextBone>
              </span>
            )}
            <span className={ROW_NAME}>
              <TextBone>qua · 2 dez</TextBone>
            </span>
            <TextBone className="display-sm">12.345 kg</TextBone>
            <Icon d={CHEVRON} className="shrink-0 text-muted" />
          </li>
        ))}
      </ol>
    </Loading>
  )
}

export function AdminListSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <Loading>
      <ul className="mt-2">
        {Array.from({ length: rows }, (_, at) => EXERCISES[at % EXERCISES.length]).map((name, at) => (
          <li key={at} className={`flex flex-col justify-center ${ROW_LINE}`}>
            <TextBone className="text-base font-semibold">{name}</TextBone>
            <TextBone className="text-sm">3 séries</TextBone>
          </li>
        ))}
      </ul>
    </Loading>
  )
}
