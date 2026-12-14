import type { ReactNode } from 'react'
import type { Route } from '../lib/router'
import { Bone, Loading, TextBone } from '../lib/skeleton'
import { BackLink, Header, LIST, ROW, Screen, Section, TabScreen } from '../lib/ui'

const NAMES = ['Supino reto', 'Agachamento livre', 'Remada curvada', 'Desenvolvimento']

export function ScreenSkeleton({ route }: { route: Route }) {
  if (route.name === 'exercise') {
    return (
      <Screen>
        <Header back={<BackLink href="#/perfil" label="Voltar" />} title={route.exercise} />
        <ExerciseSkeleton />
      </Screen>
    )
  }
  if (route.name === 'day') return <PastDayScreenSkeleton />
  if (route.name === 'log') return <LogSkeleton />
  if (route.name === 'fix') return <LogSkeleton href={`#/dia/${route.date}`} />
  if (route.name === 'invite') return <PageSkeleton href="#/" title={<TextBone>Grupo</TextBone>} />
  if (route.name === 'import') return <PageSkeleton href="#/perfil" title="Importar do Hevy" />
  if (route.name === 'groups') return <PageSkeleton href="#/convidar" title="Entrar no grupo" />
  if (route.name === 'ranking') {
    return (
      <TabScreen current="ranking" isAdmin={false}>
        <Header title="Ranking">
          <Bone className="h-11 w-11 rounded-full" />
        </Header>
        <div className="mt-6 grid grid-cols-3 gap-1 rounded-lg bg-surface p-1">
          {['Hoje', 'Semana', 'Geral'].map((label, at) => (
            <span key={label} className={`flex h-10 items-center justify-center rounded-lg text-sm font-semibold ${at === 0 ? 'bg-chalk text-ink' : 'text-muted'}`}>
              {label}
            </span>
          ))}
        </div>
        <RankingListSkeleton rows={6} />
      </TabScreen>
    )
  }
  if (route.name === 'profile') {
    return (
      <TabScreen current="profile" isAdmin={false}>
        <Header title={<TextBone>Apelido</TextBone>}>
          <Bone className="h-11 w-11 rounded-full" />
        </Header>
        <ProfileNumbersSkeleton />
      </TabScreen>
    )
  }
  if (route.name === 'admin') {
    return (
      <TabScreen current="admin" isAdmin>
        <Header title="Montar" />
        <div className="mt-6 grid grid-cols-5 gap-2">
          {[0, 1, 2, 3, 4].map((at) => (
            <Bone key={at} className="h-14 rounded-lg" />
          ))}
        </div>
        <Section title={<TextBone>quarta, 2 dez</TextBone>} className="mt-6">
          <AdminListSkeleton />
        </Section>
      </TabScreen>
    )
  }
  return <TodaySkeleton />
}

function PageSkeleton({ href, title }: { href: string; title: ReactNode }) {
  return (
    <Screen>
      <Loading>
        <Header back={<BackLink href={href} label="Voltar" />} title={title} />
        <Bone className="mt-6 h-36 rounded-lg" />
      </Loading>
    </Screen>
  )
}

function ListSkeleton({ names, value, meta = '4 séries' }: { names: string[]; value?: string; meta?: string }) {
  return (
    <ul className={LIST}>
      {names.map((name) => (
        <li key={name} className={ROW}>
          <span className="flex min-w-0 flex-1 flex-col">
            <TextBone className="text-base font-semibold">{name}</TextBone>
            <TextBone className="text-xs">{meta}</TextBone>
          </span>
          {value !== undefined && <TextBone className="font-display text-lg font-bold">{value}</TextBone>}
        </li>
      ))}
    </ul>
  )
}

export function LogSkeleton({ href = '#/' }: { href?: string }) {
  return (
    <Screen>
      <Loading>
        <Header back={<BackLink href={href} label="Voltar" />} title={<TextBone>Supino reto</TextBone>} />
        <TextBone className="mt-2 text-sm">Recorde 80 kg × 10</TextBone>
        <div className="mt-6">
          <TextBone className="font-display text-2xl font-bold">0 kg</TextBone>
        </div>
        <div className="mt-6 flex flex-col gap-2">
          {[0, 1, 2, 3].map((at) => (
            <div key={at} className="flex items-center gap-2">
              <Bone className="h-14 w-24 rounded-lg" />
              <span className="w-4" />
              <Bone className="h-14 w-20 rounded-lg" />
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
      <div className="mt-6 grid grid-cols-2 gap-4">
        {['Recorde', 'Última vez'].map((label) => (
          <div key={label} className="flex flex-col">
            <span className="text-xs font-semibold tracking-label text-muted uppercase">{label}</span>
            <TextBone className="font-display text-xl font-bold">80 kg × 10</TextBone>
            <TextBone className="text-xs">qua · 2 dez</TextBone>
          </div>
        ))}
      </div>
      <Section title="Carga máxima" aside={<TextBone>+10 kg em 12 treinos</TextBone>}>
        <div className="rounded-lg bg-surface p-4">
          <Bone className="h-36 rounded-lg" />
          <div className="mt-2 flex justify-between text-xs">
            <TextBone>qua · 2 dez</TextBone>
            <TextBone>qua · 9 dez</TextBone>
          </div>
        </div>
      </Section>
      <Section title="Últimas vezes">
        <ListSkeleton names={['qua · 2 dez', 'seg · 30 nov', 'sex · 27 nov', 'qua · 25 nov']} meta="80×10 · 80×10 · 80×10" value="3.200 kg" />
      </Section>
    </Loading>
  )
}

/** Tela de corrigir séries de outro dia enquanto o dia carrega. */
export function PastDayScreenSkeleton({ date, people = 0 }: { date?: string; people?: number }) {
  return (
    <Screen>
      <Loading>
        <Header back={<BackLink href="#/perfil" label="Voltar" />} title={date ?? <TextBone>seg · 7 dez</TextBone>}>
          <Bone className="h-11 w-11 rounded-full" />
          <Bone className="h-11 w-11 rounded-full" />
        </Header>
        {people > 1 && (
          <div className="-mx-4 mt-4 flex gap-2 overflow-hidden px-4">
            {Array.from({ length: Math.min(people, 6) }, (_, at) => (
              <Bone key={at} className="h-10 w-16 shrink-0 rounded-full" />
            ))}
          </div>
        )}
        <Section title="Suas séries" aside={<TextBone>11.897 kg</TextBone>} className="mt-6">
          <ListSkeleton names={NAMES} value="2.000 kg" />
        </Section>
      </Loading>
    </Screen>
  )
}

/** Lista de treinos passados pra copiar, enquanto carrega. */
export function CopyListSkeleton() {
  return (
    <Loading>
      <ListSkeleton names={['qua · 2 dez', 'seg · 30 nov', 'sex · 27 nov']} meta="Supino reto, Agachamento livre, Remada curvada" />
    </Loading>
  )
}

function TodaySkeleton() {
  return (
    <TabScreen current="today" isAdmin={false}>
      <Loading>
        <Header title={<TextBone>qua · 2 dez</TextBone>}>
          <Bone className="h-11 w-11 rounded-full" />
          <Bone className="h-11 w-11 rounded-full" />
        </Header>
        <div className="mt-6 flex items-end gap-4">
          <TextBone className="font-display text-2xl font-bold">1º</TextBone>
          <span className="flex flex-col">
            <TextBone className="font-display text-xl font-bold">1.234 kg</TextBone>
            <TextBone className="text-sm">Fulano lidera com 2.345 kg</TextBone>
          </span>
        </div>
        <div className="mt-6">
          <ListSkeleton names={NAMES} />
        </div>
      </Loading>
    </TabScreen>
  )
}

export function RankingListSkeleton({ rows }: { rows: number }) {
  return (
    <Loading>
      <ol className={`mt-4 ${LIST}`}>
        {Array.from({ length: rows }, (_, at) => (
          <li key={at} className="flex min-h-14 items-center gap-3 px-4">
            <span className="w-8 font-display text-lg font-bold">
              <TextBone>{at + 1}º</TextBone>
            </span>
            <span className="flex-1 text-base font-semibold">
              <TextBone>{['Fulano', 'Ciclana', 'Beltrano', 'Maria', 'João'][at % 5]}</TextBone>
            </span>
            <span className="w-24 text-right font-display text-lg font-bold">
              <TextBone>1.234 kg</TextBone>
            </span>
          </li>
        ))}
      </ol>
    </Loading>
  )
}

export function ProfileNumbersSkeleton() {
  const bars = [55, 70, 40, 85, 60, 100, 45, 75, 65, 90]
  return (
    <Loading>
      <div className="mt-6 flex flex-col">
        <TextBone className="font-display text-2xl font-bold">12.345 kg</TextBone>
        <TextBone className="text-sm">Melhor dia 1.234 kg · qua · 2 dez</TextBone>
      </div>
      <div className="mt-6 grid grid-cols-3 gap-4">
        {[0, 1, 2].map((at) => (
          <div key={at} className="flex flex-col">
            <TextBone className="font-display text-xl font-bold">12</TextBone>
            <TextBone className="text-xs">de 20 treinos</TextBone>
          </div>
        ))}
      </div>
      <Section title="Últimos treinos">
        <div className="flex h-24 items-end gap-1">
          {bars.map((height, at) => (
            <div key={at} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
              <Bone className="w-full" style={{ height: `${height}%` }} />
              <span className="text-xs text-transparent">00</span>
            </div>
          ))}
        </div>
      </Section>
      <Section title="Recordes">
        <ListSkeleton names={NAMES.slice(0, 3)} meta="qua · 2 dez" value="80 kg × 10" />
      </Section>
    </Loading>
  )
}

export function AdminListSkeleton() {
  return (
    <Loading>
      <ListSkeleton names={NAMES.slice(0, 3)} meta="3 séries" />
    </Loading>
  )
}
