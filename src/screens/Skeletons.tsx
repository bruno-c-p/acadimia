import type { ReactNode } from 'react'
import { count, shortDate, todayKey } from '../lib/date'
import type { Route } from '../lib/router'
import { lastDay } from '../lib/snapshot'
import { RankingFootnote } from './RankingFootnote'
import { Bone, Loading, TextBone } from '../lib/skeleton'
import { BackLink, Eyebrow, Heading, Icon, Screen, SectionLabel, TabScreen, Title } from '../lib/ui'

const BLOCK_PULSE = 'animate-pulse motion-reduce:animate-none'

/**
 * O formato provável da tela, tirado do último dia salvo (de qualquer data): sem isso o
 * skeleton chuta 3 abas, 6 pessoas e 4 exercícios, e tudo pula quando o servidor responde.
 */
type Shape = { isAdmin: boolean; solo: boolean; people: number; group: string | null; exercises: number }

function guessShape(): Shape {
  const day = lastDay()
  if (day === null) return { isAdmin: false, solo: false, people: 6, group: null, exercises: 4 }
  return {
    isAdmin: day.isAdmin,
    solo: day.group.solo === true,
    people: day.members.length,
    group: day.group.name,
    exercises: day.exercises.length > 0 ? day.exercises.length : 4,
  }
}

function GroupName({ shape, children = 'Grupo da academia' }: { shape: Shape; children?: ReactNode }) {
  return shape.group !== null ? <>{shape.group}</> : <TextBone>{children}</TextBone>
}

export function ScreenSkeleton({ route }: { route: Route }) {
  const shape = guessShape()
  if (route.name === 'exercise') {
    return (
      <Screen>
        <BackRow eyebrow="Evolução" href="#/perfil" />
        <h1 className="m-0 mt-1 font-display text-[40px] leading-none font-bold uppercase">{route.exercise}</h1>
        <ExerciseSkeleton />
      </Screen>
    )
  }
  if (route.name === 'day') return <PastDayScreenSkeleton group={shape.group ?? undefined} people={shape.isAdmin ? shape.people : 0} rows={shape.exercises} />
  if (route.name === 'log') return <LogSkeleton />
  if (route.name === 'fix') return <LogSkeleton href={`#/dia/${route.date}`} history={false} />
  if (route.name === 'invite') return <InviteSkeleton shape={shape} />
  if (route.name === 'import') return <ImportSkeleton />
  if (route.name === 'groups') return <JoinSkeleton />
  if (route.name === 'ranking') {
    return (
      <TabScreen current="ranking" isAdmin={shape.isAdmin}>
        <Heading eyebrow={shape.group !== null ? `${shape.group} · ${count(shape.people, 'pessoa', 'pessoas')}` : <TextBone>Grupo da academia · 6 pessoas</TextBone>} title="Ranking">
          <Bone className="h-11 w-11 shrink-0 rounded-full" />
        </Heading>
        <PeriodTabs />
        <RankingListSkeleton rows={shape.people} podium={shape.people >= 3} />
        <RankingFootnote period="today" />
      </TabScreen>
    )
  }
  if (route.name === 'profile') {
    return (
      <TabScreen current="profile" isAdmin={shape.isAdmin} solo={shape.solo}>
        <Heading eyebrow={<GroupName shape={shape} />} title="Perfil" />
        <div className="mt-[18px] flex items-center gap-3.5">
          <Bone className="h-16 w-16 shrink-0 rounded-full" />
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <TextBone className="font-display text-[30px] leading-none font-bold">Apelido</TextBone>
            <span className="flex items-center gap-2 text-[13px]">
              <TextBone>{shape.solo ? 'treino solo' : `${count(shape.people, 'pessoa', 'pessoas')} no grupo`}</TextBone>
            </span>
          </div>
          <span className="h-11 w-11 shrink-0 rounded-full border border-line-strong" />
        </div>
        <ProfileNumbersSkeleton />
      </TabScreen>
    )
  }
  if (route.name === 'admin') {
    return (
      <TabScreen current="admin" isAdmin solo={shape.solo}>
        <Heading eyebrow={shape.solo ? 'Treino solo' : 'Só o admin vê esta aba'} title="Montar treino" />
        <div className="mt-4 grid grid-cols-5 gap-1.5">
          {[0, 1, 2, 3, 4].map((at) => (
            <Bone key={at} className="h-[60px] rounded-xl" />
          ))}
        </div>
        <div className="mt-5 mb-2.5">
          <SectionLabel>
            <TextBone>qua, 2 de dez · {count(shape.exercises, 'exercício', 'exercícios')}</TextBone>
          </SectionLabel>
        </div>
        <AdminListSkeleton rows={shape.exercises} />
      </TabScreen>
    )
  }
  return <TodaySkeleton shape={shape} />
}

function BackRow({ eyebrow, href = '#/' }: { eyebrow: ReactNode; href?: string }) {
  return (
    <div className="-mt-2 flex items-center justify-between">
      <BackLink href={href} label="Voltar" />
      <Eyebrow>{eyebrow}</Eyebrow>
      <span className="w-11" />
    </div>
  )
}

/** Cabeçalho das telas com voltar em cima e sobretítulo + título embaixo (convidar, importar). */
function StackedHeader({ href, eyebrow, title, text }: { href: string; eyebrow: ReactNode; title: ReactNode; text: ReactNode }) {
  return (
    <>
      <div className="-mt-2">
        <BackLink href={href} label="Voltar" />
      </div>
      <div className="mt-1 flex flex-col gap-1.5">
        <Eyebrow>{eyebrow}</Eyebrow>
        <Title>{title}</Title>
        <p className="m-0 text-[15px] leading-[1.45] text-muted">{text}</p>
      </div>
    </>
  )
}

function InviteSkeleton({ shape }: { shape: Shape }) {
  const canShare = typeof navigator !== 'undefined' && 'share' in navigator
  if (shape.solo) {
    return (
      <Screen>
        <Loading>
          <StackedHeader href="#/" eyebrow={<GroupName shape={shape} />} title="Seus grupos" text="Este é o seu treino solo: só você vê. Pra disputar com amigos, entre num grupo ou crie um." />
        </Loading>
      </Screen>
    )
  }
  return (
    <Screen>
      <Loading>
        <StackedHeader href="#/" eyebrow={<GroupName shape={shape} />} title="Chame a galera" text="Mande o código ou o link. Quem usar pede pra entrar, e o admin aceita." />
        <div aria-hidden="true" className={`mt-6 flex flex-col items-center gap-1 rounded-[20px] bg-surface-2 px-4 pt-5 pb-4 ${BLOCK_PULSE}`}>
          <span className="text-xs font-semibold tracking-[0.08em] text-transparent uppercase">Código do grupo</span>
          <span className="font-display text-7xl leading-none font-bold text-transparent">ABC123</span>
          <span className="mt-2.5 h-12 w-full" />
        </div>
        {canShare && <span className="mt-2.5 h-[52px] rounded-[14px] border border-line-strong" />}
        <div className="mt-[26px] mb-2.5">
          <SectionLabel>{shape.group !== null ? `No grupo · ${count(shape.people, 'pessoa', 'pessoas')}` : <TextBone>No grupo · 6 pessoas</TextBone>}</SectionLabel>
        </div>
        <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
          {Array.from({ length: shape.people }, (_, at) => (
            <li key={at} className="flex h-14 items-center gap-3 rounded-xl bg-surface px-3.5">
              <Bone className="h-9 w-9 shrink-0 rounded-full" />
              <TextBone className="text-[15px] font-semibold">{['Fulano', 'Ciclana', 'Beltrano', 'Maria', 'João'][at % 5]}</TextBone>
            </li>
          ))}
        </ul>
      </Loading>
    </Screen>
  )
}

function ImportSkeleton() {
  return (
    <Screen>
      <Loading>
        <StackedHeader
          href="#/perfil"
          eyebrow="Treino solo"
          title="Importar do Hevy"
          text={
            <>
              No Hevy: Perfil, engrenagem, <b className="text-chalk">Export &amp; Import Data</b>, <b className="text-chalk">Export Workouts</b>. Depois escolha aqui o
              arquivo workout_data.csv.
            </>
          }
        />
        <Bone className="mt-6 h-[120px] rounded-2xl" />
      </Loading>
    </Screen>
  )
}

/** Entrar em mais um grupo: a tela é quase toda fixa, então o skeleton é ela mesma sem os campos. */
function JoinSkeleton() {
  return (
    <Screen>
      <Loading className="flex flex-1 flex-col">
        <div className="-mt-2">
          <BackLink href="#/convidar" label="Voltar" />
        </div>
        <div className="flex flex-col gap-1.5 pt-2">
          <Eyebrow>Mais um grupo</Eyebrow>
          <Title>Entrar no grupo</Title>
          <p className="m-0 text-[15px] leading-[1.45] text-muted">Peça o código de 6 letras pra quem criou o grupo. O admin aceita seu pedido.</p>
        </div>
        <div className="mt-7 flex flex-1 flex-col gap-[18px]">
          {[['Código do grupo', 'h-16'], ['Seu apelido no placar', 'h-14']].map(([label, height]) => (
            <div key={label} className="flex flex-col gap-2">
              <span className="text-xs font-semibold tracking-[0.08em] text-muted uppercase">{label}</span>
              <span className={`${height} rounded-2xl border border-line-strong bg-surface`} />
              {label === 'Código do grupo' && <span className="text-xs">&nbsp;</span>}
            </div>
          ))}
        </div>
      </Loading>
    </Screen>
  )
}

/**
 * Tela de registrar séries enquanto carrega. Com o exercício já conhecido (vindo do treino do dia),
 * mostra nome, número de séries e posição de verdade, e só o que depende do servidor pulsa.
 */
export function LogSkeleton({ href = '#/', exercise, people = 0, history = true }: { href?: string; exercise?: { name: string; sets: number; index: number; total: number }; people?: number; history?: boolean }) {
  const sets = exercise?.sets ?? 4
  return (
    <Screen>
      <Loading className="flex flex-1 flex-col">
        <BackRow eyebrow={exercise !== undefined ? `Exercício ${exercise.index + 1} de ${exercise.total}` : <TextBone>Exercício 1 de 6</TextBone>} href={href} />
        <div className="mt-1 flex flex-col gap-1">
          {exercise !== undefined ? (
            <h1 className="m-0 font-display text-[40px] leading-none font-bold uppercase">{exercise.name}</h1>
          ) : (
            <TextBone className="font-display text-[40px] leading-none font-bold uppercase">Supino reto</TextBone>
          )}
          <span className="text-sm text-muted">Volume = carga × reps, somando as {sets} séries.</span>
          {/* Quase sempre tem "Última vez": duas linhas reservadas pra ela não empurrar a tela ao chegar. */}
          {history && (
            <>
              <TextBone className="text-sm">Última vez (sexta, 11 dez): 35 kg × 9 · 73 kg × 9</TextBone>
              <TextBone className="text-sm">68 kg × 9 · 62 kg × 10. Digite as reps de hoje.</TextBone>
              <TextBone className="text-sm font-semibold">Recorde: 78 kg × 11 · ver evolução ›</TextBone>
            </>
          )}
        </div>
        <div className="mt-3.5 flex flex-col gap-1.5 rounded-[20px] bg-surface px-[18px] py-3.5">
          <Eyebrow>Seu volume até agora</Eyebrow>
          <div className="flex items-baseline gap-2">
            <span className="font-display text-[64px] leading-[0.9] font-bold text-muted">0</span>
            <span className="font-display text-2xl font-semibold text-muted uppercase">kg</span>
          </div>
          <TextBone className="text-sm font-semibold">Preencha as séries pra entrar no placar</TextBone>
        </div>
        <div className="mt-4 flex flex-col gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold tracking-[0.08em] text-muted uppercase">
            <span className="w-[26px]">Nº</span>
            <span className="w-[104px]">Carga (kg)</span>
            <span className="w-3" />
            <span className="w-[84px]">Reps</span>
            <span className="flex-1 text-right">Volume</span>
          </div>
          {Array.from({ length: sets }, (_, at) => (
            <div key={at} className="flex items-center gap-2">
              <span className="w-[26px] font-display text-xl font-bold text-muted">{at + 1}ª</span>
              <Bone className="h-[52px] w-[104px] rounded-xl" />
              <span className="w-3" />
              <Bone className="h-[52px] w-[84px] rounded-xl" />
            </div>
          ))}
        </div>
        {people > 0 && (
          <>
            <div className="mt-[18px] mb-2">
              <SectionLabel>
                <TextBone>Placar ao vivo · {exercise?.name ?? 'Supino reto'}</TextBone>
              </SectionLabel>
            </div>
            <div className="flex flex-col gap-1">
              {Array.from({ length: Math.min(people, 2) }, (_, at) => (
                <Bone key={at} className="h-[38px] rounded-[10px]" />
              ))}
            </div>
          </>
        )}
      </Loading>
    </Screen>
  )
}

/** Corpo da tela de evolução de um exercício enquanto o histórico carrega. */
export function ExerciseSkeleton() {
  return (
    <Loading>
      <div className="mt-4 grid grid-cols-2 gap-2.5">
        <div aria-hidden="true" className={`flex flex-col gap-1 rounded-2xl bg-surface-2 px-3.5 py-3 ${BLOCK_PULSE}`}>
          <span className="invisible text-xs">Recorde</span>
          <span className="invisible font-display text-[30px] leading-none font-bold">80 kg × 10</span>
          <span className="invisible text-xs">qua · 2 dez</span>
        </div>
        <div className="flex flex-col gap-1 rounded-2xl bg-surface px-3.5 py-3">
          <span className="text-xs font-semibold tracking-[0.08em] text-muted uppercase">Última vez</span>
          <TextBone className="font-display text-[30px] leading-none font-bold">80 kg × 10</TextBone>
          <TextBone className="text-xs">qua · 2 dez</TextBone>
        </div>
      </div>

      <div className="mt-[22px] mb-2.5 flex items-baseline justify-between">
        <SectionLabel>Carga máxima por treino</SectionLabel>
        <TextBone className="text-xs">12 treinos</TextBone>
      </div>
      <div className="rounded-2xl bg-surface px-3 pt-3 pb-2">
        <div className="flex justify-between text-[11px]">
          <TextBone>80 kg</TextBone>
          <TextBone>+10 kg desde o primeiro</TextBone>
        </div>
        <Bone className="mt-1 h-[140px] rounded-xl" />
        <div className="mt-1 flex justify-between text-[11px]">
          <TextBone>qua · 2 dez</TextBone>
          <TextBone>qua · 9 dez</TextBone>
        </div>
      </div>

      <div className="mt-[22px] mb-2.5 flex items-baseline justify-between">
        <SectionLabel>Últimas vezes</SectionLabel>
        <span className="text-xs text-muted">carga × reps</span>
      </div>
      <ol className="m-0 flex list-none flex-col gap-1.5 p-0">
        {[0, 1, 2, 3].map((at) => (
          <li key={at} className="flex flex-col gap-1 rounded-xl bg-surface px-3.5 py-2.5">
            <span className="flex items-baseline justify-between gap-3">
              <TextBone className="text-[15px] font-semibold">qua · 2 dez</TextBone>
              <TextBone className="font-display text-lg font-bold">3.200 kg</TextBone>
            </span>
            <TextBone className="text-[13px]">80×10 · 80×10 · 80×10 · 80×10</TextBone>
          </li>
        ))}
      </ol>
    </Loading>
  )
}

/** Tela de corrigir séries de outro dia enquanto o dia carrega. */
export function PastDayScreenSkeleton({ group, date, people = 0, rows = 4 }: { group?: string; date?: string; people?: number; rows?: number }) {
  const names = ['Supino reto', 'Agachamento livre', 'Remada curvada', 'Desenvolvimento', 'Rosca direta', 'Leg press']
  return (
    <Screen>
      <Loading>
        <BackRow eyebrow={group ?? <TextBone>Grupo da academia</TextBone>} href="#/perfil" />
        <Title>Corrigir séries</Title>
        <div className="mt-4 flex items-center justify-between gap-2 rounded-2xl bg-surface px-1.5 py-1.5">
          <Icon d="M15 5l-7 7 7 7" size={22} className="mx-[11px] text-muted" />
          {date === undefined ? <TextBone className="text-base font-semibold">segunda, 7 dez</TextBone> : <span className="text-base font-semibold">{date}</span>}
          <span className="h-11 w-11" />
        </div>
        {people > 1 && (
          <>
            <div className="mt-4 mb-2">
              <SectionLabel>Séries de quem</SectionLabel>
            </div>
            <div className="-mx-5 flex gap-2 overflow-hidden px-5 pb-1">
              {Array.from({ length: Math.min(people, 6) }, (_, at) => (
                <Bone key={at} className="h-10 w-[72px] shrink-0 rounded-full" />
              ))}
            </div>
          </>
        )}
        <div className="mt-[18px] mb-2.5 flex items-baseline justify-between">
          <SectionLabel>Suas séries</SectionLabel>
          <TextBone className="text-xs">11.897 kg no dia</TextBone>
        </div>
        <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
          {Array.from({ length: rows }, (_, at) => names[at % names.length]).map((name, at) => (
            <li key={at} className="flex items-center gap-3.5 rounded-2xl bg-surface px-4 py-3.5">
              <div className="flex min-w-0 flex-1 flex-col gap-[3px]">
                <TextBone className="text-base font-semibold">{name}</TextBone>
                <TextBone className="text-xs">4 séries</TextBone>
              </div>
              <TextBone className="font-display text-[24px] leading-none font-bold">2.000 kg</TextBone>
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
    <Loading className="flex flex-col gap-2">
      {[0, 1, 2].map((at) => (
        <div key={at} className="flex flex-col items-start gap-0.5 rounded-xl bg-surface px-3.5 py-2.5">
          <TextBone className="text-sm font-semibold">qua · 2 dez · 6 exercícios</TextBone>
          <TextBone className="text-xs">Supino reto, Agachamento livre, Remada curvada</TextBone>
        </div>
      ))}
    </Loading>
  )
}

/** Dias que ainda não se sabe se têm treino: pulsam em vez de piscar tracejado → cheio. */
export const DAY_PENDING = `bg-surface-2 text-muted ${BLOCK_PULSE}`

function PeriodTabs() {
  return (
    <div className="mt-4 grid grid-cols-3 gap-1 rounded-[14px] bg-surface p-1">
      {['Hoje', 'Semana', 'Geral'].map((label, at) => (
        <span key={label} className={`flex h-11 items-center justify-center rounded-[10px] text-sm font-semibold ${at === 0 ? 'bg-chalk text-ink' : 'text-muted'}`}>
          {label}
        </span>
      ))}
    </div>
  )
}

function TodaySkeleton({ shape }: { shape: Shape }) {
  const names = ['Supino reto', 'Agachamento livre', 'Remada curvada', 'Desenvolvimento', 'Rosca direta', 'Leg press']
  return (
    <TabScreen current="today" isAdmin={shape.isAdmin} solo={shape.solo}>
      <Loading>
        <Heading eyebrow={shape.group !== null ? `${shortDate(todayKey())} · ${shape.group}` : <TextBone>qua · 2 dez · Grupo da academia</TextBone>} title="Treino do dia">
          <div className="flex shrink-0 gap-2">
            <Bone className="h-11 w-11 rounded-full" />
            <Bone className="h-11 w-11 rounded-full" />
          </div>
        </Heading>

        {shape.solo ? (
          <div aria-hidden="true" className={`mt-[18px] flex flex-col gap-1 rounded-[18px] bg-surface-2 px-[18px] py-4 ${BLOCK_PULSE}`}>
            <span className="invisible font-display text-[44px] leading-[0.95] font-bold">0 kg</span>
            <span className="invisible text-[13px] leading-[1.35]">Faltam 4 exercícios.</span>
          </div>
        ) : (
          <div aria-hidden="true" className={`mt-[18px] flex items-center gap-4 rounded-[18px] bg-surface-2 px-[18px] py-4 ${BLOCK_PULSE}`}>
            <div className="invisible font-display text-[64px] leading-[0.9] font-bold">1º</div>
            {/* Altura fixa de duas linhas no texto de baixo: com texto invisível a altura mudava quando a fonte chegava. */}
            <div className="invisible flex flex-1 flex-col gap-1">
              <span className="h-[26px] font-display text-[26px] leading-none font-bold">1.234 kg de volume</span>
              <span className="h-[35px] text-[13px] leading-[1.35]">Fulano lidera.</span>
            </div>
          </div>
        )}

        <div className="mt-[22px] mb-2.5 flex items-baseline justify-between">
          <SectionLabel>
            <TextBone>4 exercícios · 0 feitos</TextBone>
          </SectionLabel>
          <span className="text-xs text-muted">volume = carga × reps</span>
        </div>

        <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
          {Array.from({ length: shape.exercises }, (_, at) => names[at % names.length]).map((name, at) => (
            <li key={at} className="flex items-center gap-3.5 rounded-2xl border border-dashed border-line-strong bg-surface px-4 py-3.5">
              <Bone className="h-10 w-10 shrink-0 rounded-xl" />
              <div className="flex min-w-0 flex-1 flex-col gap-[3px]">
                <TextBone className="text-base font-semibold">{name}</TextBone>
                <TextBone className="text-xs">{shape.solo ? '3 séries' : '3 séries · ninguém ainda'}</TextBone>
              </div>
              <span aria-hidden="true" className={`flex h-11 items-center rounded-xl bg-surface-2 px-4 text-sm font-semibold text-transparent ${BLOCK_PULSE}`}>
                Registrar
              </span>
            </li>
          ))}
        </ul>

        {!shape.solo && (
          <p className="mt-4 mb-0 flex items-start gap-2.5 text-[13px] leading-[1.4] text-muted">
            <Icon size={18} className="mt-px shrink-0">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 7v5l3 2" />
            </Icon>
            <span>
              Fecha às 23:59. <TextBone>Faltam Fulano e Ciclano treinar.</TextBone>
            </span>
          </p>
        )}
      </Loading>
    </TabScreen>
  )
}

export function RankingListSkeleton({ rows, podium = false }: { rows: number; podium?: boolean }) {
  const heights = ['h-[100px]', 'h-[140px]', 'h-[76px]']
  const listRows = Math.max(0, podium ? rows - 3 : rows)
  return (
    <Loading>
      {podium && (
        <div className="mt-[22px] grid grid-cols-3 items-end gap-2.5 border-b border-line">
          {[0, 1, 2].map((at) => (
            <div key={at} className="flex flex-col items-center gap-2">
              {at === 1 && <span className="h-6 w-6" />}
              <Bone className={`rounded-full ${at === 1 ? 'h-14 w-14' : 'h-12 w-12'}`} />
              <TextBone className="text-sm font-semibold">Fulano</TextBone>
              <Bone className={`w-full rounded-t-[14px] rounded-b-none ${heights[at]}`} />
            </div>
          ))}
        </div>
      )}
      <ol className="m-0 mt-3.5 flex list-none flex-col gap-1.5 p-0">
        {Array.from({ length: listRows }, (_, at) => (
          <li key={at} className="flex h-[52px] items-center gap-3 rounded-xl bg-surface px-3.5">
            <span className="w-7 font-display text-xl font-bold">
              <TextBone>{at + 1}º</TextBone>
            </span>
            <span className="flex-1 text-[15px] font-semibold">
              <TextBone>{['Fulano', 'Ciclana', 'Beltrano', 'Maria', 'João'][at % 5]}</TextBone>
            </span>
            <span className="w-[84px] text-right font-display text-[22px] font-bold">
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
      <Bone className="mt-5 h-[115px] rounded-[18px]" />
      <div aria-hidden="true" className={`mt-5 flex flex-col gap-1 rounded-[18px] bg-surface-2 px-[18px] py-4 ${BLOCK_PULSE}`}>
        <span className="invisible text-xs font-semibold tracking-[0.08em] uppercase">Volume total no grupo</span>
        <span className="invisible font-display text-[56px] leading-[0.95] font-bold">12.345 kg</span>
        <span className="invisible text-[13px] leading-[1.35]">Melhor dia: 1.234 kg em qua · 2 dez.</span>
      </div>

      <div className="mt-2.5 grid grid-cols-3 gap-2.5">
        {[0, 1, 2].map((at) => (
          <div key={at} className="flex flex-col gap-1 rounded-2xl bg-surface px-3.5 py-3">
            <TextBone className="font-display text-[34px] leading-none font-bold">12</TextBone>
            <TextBone className="text-xs leading-tight">de 20 treinos</TextBone>
          </div>
        ))}
      </div>

      <div className="mt-[22px] mb-2.5 flex items-baseline justify-between">
        <SectionLabel>Últimos treinos</SectionLabel>
        <span className="text-xs text-muted">lima = 1º lugar</span>
      </div>
      <div className="flex h-[96px] items-end gap-1.5 rounded-2xl bg-surface px-3 pt-3 pb-2">
        {bars.map((height, at) => (
          <div key={at} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
            <Bone className="w-full rounded-t-md rounded-b-none" style={{ height: `${height}%` }} />
            <span className="text-[10px] leading-none text-transparent">00</span>
          </div>
        ))}
      </div>

      <div className="mt-[22px] mb-2.5 flex items-baseline justify-between">
        <SectionLabel>Recordes</SectionLabel>
        <span className="text-xs text-muted">toque pra ver a evolução</span>
      </div>
      <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
        {['Supino reto', 'Agachamento livre', 'Remada curvada'].map((name) => (
          <li key={name} className="flex h-14 items-center gap-3 rounded-xl bg-surface px-3.5">
            <span className="flex min-w-0 flex-1 flex-col">
              <TextBone className="text-[15px] font-semibold">{name}</TextBone>
              <TextBone className="text-xs">qua · 2 dez</TextBone>
            </span>
            <TextBone className="font-display text-[22px] font-bold">80 kg × 10</TextBone>
            <Icon d="M9 5l7 7-7 7" size={16} className="shrink-0 text-muted" />
          </li>
        ))}
      </ul>
    </Loading>
  )
}

export function AdminListSkeleton({ rows = 3 }: { rows?: number }) {
  const names = ['Supino reto', 'Agachamento livre', 'Remada curvada', 'Desenvolvimento', 'Rosca direta', 'Leg press']
  return (
    <Loading>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {Array.from({ length: rows }, (_, at) => names[at % names.length]).map((name, at) => (
          <li key={at} className="flex h-[60px] items-center gap-3 rounded-[14px] bg-surface pr-1 pl-4">
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <TextBone className="text-base font-semibold">{name}</TextBone>
              <TextBone className="text-xs">3 séries · vale carga × reps</TextBone>
            </div>
            <span className="h-11 w-11" />
          </li>
        ))}
      </ul>
    </Loading>
  )
}
