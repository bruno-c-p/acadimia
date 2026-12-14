import type { ReactNode } from 'react'
import type { Route } from '../lib/router'
import { Bone, Loading, PULSE, TextBone } from '../lib/skeleton'
import { BackLink, Header, ROW, ROW_LINE, ROW_RANK, Screen, SectionTitle, TabScreen } from '../lib/ui'

const EXERCISES = ['Supino reto', 'Agachamento livre', 'Remada curvada', 'Desenvolvimento']

export function ScreenSkeleton({ route }: { route: Route }) {
  if (route.name === 'exercise') {
    return (
      <Screen>
        <Header back={<BackLink href="#/perfil" label="Voltar" anywhere />} title={route.exercise} />
        <ExerciseSkeleton />
      </Screen>
    )
  }
  if (route.name === 'day') return <PastDayScreenSkeleton />
  if (route.name === 'log') return <LogSkeleton />
  if (route.name === 'fix') return <LogSkeleton href={`#/dia/${route.date}`} />
  if (route.name === 'invite') return <PageSkeleton href="#/" title={<TextBone>Grupo da academia</TextBone>} />
  if (route.name === 'import') return <PageSkeleton href="#/perfil" title="Importar do Hevy" />
  if (route.name === 'groups') return <PageSkeleton href="#/convidar" title="Entrar no grupo" />
  if (route.name === 'ranking') {
    return (
      <TabScreen current="ranking" isAdmin={false}>
        <Header title="Ranking">
          <IconBone />
        </Header>
        <PeriodTabs />
        <RankingListSkeleton rows={6} />
      </TabScreen>
    )
  }
  if (route.name === 'profile') {
    return (
      <TabScreen current="profile" isAdmin={false}>
        <Header title={<TextBone>Apelido</TextBone>}>
          <IconBone />
        </Header>
        <ProfileNumbersSkeleton />
      </TabScreen>
    )
  }
  if (route.name === 'admin') {
    return (
      <TabScreen current="admin" isAdmin>
        <Header title="Montar" />
        <div className="mt-4 grid grid-cols-5 gap-1">
          {[0, 1, 2, 3, 4].map((at) => (
            <Bone key={at} className="h-14 rounded-md" />
          ))}
        </div>
        <AdminListSkeleton />
      </TabScreen>
    )
  }
  return <TodaySkeleton />
}

// O lugar de um botão de ícone no topo.
function IconBone() {
  return (
    <span className="flex h-11 w-11 items-center justify-center">
      <Bone className="h-6 w-6 rounded-full" />
    </span>
  )
}

// O bloco de destaque sem cor, com o mesmo tamanho do de verdade.
function HeroBone({ lead, title, caption }: { lead?: string; title: string; caption?: string }) {
  return (
    <div aria-hidden="true" className={`mt-4 flex items-center gap-4 rounded-lg bg-surface p-4 ${PULSE}`}>
      {lead !== undefined && <span className="invisible display-xl">{lead}</span>}
      <div className="invisible flex min-w-0 flex-col">
        <span className="display-lg">{title}</span>
        {caption !== undefined && <span className="text-sm">{caption}</span>}
      </div>
    </div>
  )
}

function PageSkeleton({ href, title }: { href: string; title: ReactNode }) {
  return (
    <Screen>
      <Loading>
        <Header back={<BackLink href={href} label="Voltar" />} title={title} />
        <Bone className="mt-4 h-14 rounded-md" />
        <Bone className="mt-4 h-14 rounded-md" />
      </Loading>
    </Screen>
  )
}

export function LogSkeleton({ href = '#/' }: { href?: string }) {
  return (
    <Screen>
      <Loading>
        <Header back={<BackLink href={href} label="Voltar" />} title={<TextBone>Supino reto</TextBone>} />
        <p className="flex text-sm">
          <TextBone>Recorde 80 kg × 10</TextBone>
        </p>
        <div className="mt-4 flex flex-col gap-2">
          <div aria-hidden="true" className="flex items-center gap-2 text-sm text-muted">
            <span className="w-6 shrink-0" />
            <span className="flex-1 text-center">kg</span>
            <span className="w-4 shrink-0" />
            <span className="flex-1 text-center">reps</span>
            <span className="w-1/5 shrink-0 text-right">volume</span>
          </div>
          {[0, 1, 2, 3].map((at) => (
            <div key={at} className="flex items-center gap-2">
              <span className="w-6 shrink-0 display-sm text-muted">{at + 1}</span>
              <Bone className="h-14 flex-1 rounded-md" />
              <span className="w-4 shrink-0" />
              <Bone className="h-14 flex-1 rounded-md" />
              <span className="w-1/5 shrink-0" />
            </div>
          ))}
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
export function PastDayScreenSkeleton({ date, people = 0 }: { date?: string; people?: number }) {
  return (
    <Screen>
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
          {EXERCISES.map((name) => (
            <li key={name} className={`py-1 ${ROW}`}>
              <TextBone className="text-base font-semibold">{name}</TextBone>
              <span className="flex-1" />
              <TextBone className="display-sm">2.000 kg</TextBone>
            </li>
          ))}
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

function TodaySkeleton() {
  return (
    <TabScreen current="today" isAdmin={false}>
      <Loading>
        <Header title={<TextBone>Grupo da academia</TextBone>}>
          <IconBone />
          <IconBone />
        </Header>
        <HeroBone lead="1º" title="1.234 kg" caption="Fulano lidera com 2.345 kg" />
        <ul className="mt-2">
          {EXERCISES.map((name) => (
            <li key={name} className={`py-1 ${ROW}`}>
              <span className={`text-muted ${ROW_RANK}`}>–</span>
              <TextBone className="text-base font-semibold">{name}</TextBone>
              <span className="flex-1" />
              <TextBone className="text-sm">4 séries</TextBone>
            </li>
          ))}
        </ul>
      </Loading>
    </TabScreen>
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
            <span className="flex-1 text-base font-semibold">
              <TextBone>{['Fulano', 'Ciclana', 'Beltrano', 'Maria', 'João'][at % 5]}</TextBone>
            </span>
            <TextBone className="display-sm">1.234 kg</TextBone>
          </li>
        ))}
      </ol>
    </Loading>
  )
}

export function ProfileNumbersSkeleton() {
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
        {EXERCISES.slice(0, 3).map((name) => (
          <li key={name} className={ROW}>
            <TextBone className="text-base font-semibold">{name}</TextBone>
            <span className="flex-1" />
            <TextBone className="display-sm">80 kg × 10</TextBone>
          </li>
        ))}
      </ul>
    </Loading>
  )
}

export function AdminListSkeleton() {
  return (
    <Loading>
      <ul className="mt-2">
        {EXERCISES.slice(0, 3).map((name) => (
          <li key={name} className={`flex flex-col justify-center ${ROW_LINE}`}>
            <TextBone className="text-base font-semibold">{name}</TextBone>
            <TextBone className="text-sm">3 séries</TextBone>
          </li>
        ))}
      </ul>
    </Loading>
  )
}
