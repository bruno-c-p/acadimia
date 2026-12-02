import type { Route } from '../lib/router'
import { RankingFootnote } from './Ranking'
import { Bone, Loading, TextBone } from '../lib/skeleton'
import { Eyebrow, SectionLabel, TabScreen, Title } from '../lib/ui'

/**
 * Loading versions of the screens, drawn with the same boxes as the real ones
 * so nothing jumps when the server answers.
 */

const BLOCK_PULSE = 'animate-pulse motion-reduce:animate-none'

/** Whole screen while the day's workout hasn't arrived, matching the screen in the URL. */
export function ScreenSkeleton({ route }: { route: Route }) {
  if (route.name === 'ranking') {
    return (
      <TabScreen current="ranking" isAdmin={false}>
        <Header title="Ranking" eyebrow="Grupo da academia · 6 pessoas" button />
        <PeriodTabs />
        <RankingListSkeleton rows={6} />
        <RankingFootnote period="today" />
      </TabScreen>
    )
  }
  if (route.name === 'profile') {
    return (
      <TabScreen current="profile" isAdmin={false}>
        <Header title="Perfil" eyebrow="Grupo da academia" />
        <div className="mt-[18px] flex items-center gap-3.5">
          <Bone className="h-16 w-16 shrink-0 rounded-full" />
          <div className="flex min-w-0 flex-col gap-1">
            <TextBone className="font-display text-[30px] leading-none font-bold">Apelido</TextBone>
            <span className="flex items-center gap-2 text-[13px]">
              <TextBone>6 pessoas no grupo</TextBone>
            </span>
          </div>
        </div>
        <ProfileNumbersSkeleton />
      </TabScreen>
    )
  }
  if (route.name === 'admin') {
    return (
      <TabScreen current="admin" isAdmin>
        <div className="flex flex-col gap-0.5">
          <Eyebrow>Só o admin vê esta aba</Eyebrow>
          <Title>Montar treino</Title>
        </div>
        <div className="mt-4 grid grid-cols-5 gap-1.5">
          {[0, 1, 2, 3, 4].map((at) => (
            <Bone key={at} className="h-[60px] rounded-xl" />
          ))}
        </div>
        <div className="mt-5 mb-2.5">
          <SectionLabel>
            <TextBone>qua, 2 de dez · 4 exercícios</TextBone>
          </SectionLabel>
        </div>
        <AdminListSkeleton />
      </TabScreen>
    )
  }
  return <TodaySkeleton />
}

function Header({ title, eyebrow, button = false }: { title: string; eyebrow: string; button?: boolean }) {
  return (
    <div className="flex items-end justify-between gap-3">
      <div className="flex min-w-0 flex-col gap-0.5">
        <Eyebrow>
          <TextBone>{eyebrow}</TextBone>
        </Eyebrow>
        <Title>{title}</Title>
      </div>
      {button && <Bone className="h-11 w-11 shrink-0 rounded-full" />}
    </div>
  )
}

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

/** The "Hoje" tab, assuming a published workout (the usual case). */
function TodaySkeleton() {
  return (
    <TabScreen current="today" isAdmin={false}>
      <Loading>
        <div className="flex items-end justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-0.5">
            <Eyebrow>
              <TextBone>qua · 2 dez · Grupo da academia</TextBone>
            </Eyebrow>
            <Title>Treino do dia</Title>
          </div>
          <div className="flex shrink-0 gap-2">
            <Bone className="h-11 w-11 rounded-full" />
            <Bone className="h-11 w-11 rounded-full" />
          </div>
        </div>

        {/* Same box as the lime "where you stand" card, contents kept for size but hidden. */}
        <div aria-hidden="true" className={`mt-[18px] flex items-center gap-4 rounded-[18px] bg-surface-2 px-[18px] py-4 ${BLOCK_PULSE}`}>
          <div className="invisible font-display text-[64px] leading-[0.9] font-bold">1º</div>
          <div className="invisible flex flex-1 flex-col gap-1">
            <span className="font-display text-[26px] leading-none font-bold">1.234 kg de volume</span>
            <span className="text-[13px] leading-[1.35]">Fulano lidera com 2.345 kg. Faltam 3 exercícios pra você virar.</span>
          </div>
        </div>

        <div className="mt-[22px] mb-2.5 flex items-baseline justify-between">
          <SectionLabel>
            <TextBone>4 exercícios · 0 feitos</TextBone>
          </SectionLabel>
          <span className="text-xs text-muted">volume = carga × reps</span>
        </div>

        <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
          {['Supino reto', 'Agachamento livre', 'Remada curvada', 'Desenvolvimento'].map((name) => (
            <li key={name} className="flex items-center gap-3.5 rounded-2xl border border-dashed border-line-strong bg-surface px-4 py-3.5">
              <Bone className="h-10 w-10 shrink-0 rounded-xl" />
              <div className="flex min-w-0 flex-1 flex-col gap-[3px]">
                <TextBone className="text-base font-semibold">{name}</TextBone>
                <TextBone className="text-xs">3 séries · ninguém ainda</TextBone>
              </div>
              <span aria-hidden="true" className={`flex h-11 items-center rounded-xl bg-surface-2 px-4 text-sm font-semibold text-transparent ${BLOCK_PULSE}`}>
                Registrar
              </span>
            </li>
          ))}
        </ul>

        <p className="mt-4 mb-0 flex items-start gap-2.5 text-[13px] leading-[1.4] text-muted">
          <svg aria-hidden="true" className="mt-px shrink-0" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7v5l3 2" />
          </svg>
          <span>
            Fecha às 23:59. <TextBone>Faltam Fulano e Ciclano treinar.</TextBone>
          </span>
        </p>
      </Loading>
    </TabScreen>
  )
}

/**
 * Ranking rows (and the podium when it will likely show) while the week or
 * all-time totals load. `rows` is how many people the group has.
 */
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

/** Profile numbers while they load: volume card, three stats, the last-workouts chart and records. */
export function ProfileNumbersSkeleton() {
  const bars = [55, 70, 40, 85, 60, 100, 45, 75, 65, 90]
  return (
    <Loading>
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
        <span className="text-xs text-muted">maior carga por exercício</span>
      </div>
      <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
        {['Supino reto', 'Agachamento livre', 'Remada curvada'].map((name) => (
          <li key={name} className="flex h-14 items-center gap-3 rounded-xl bg-surface px-3.5">
            <span className="flex min-w-0 flex-1 flex-col">
              <TextBone className="text-[15px] font-semibold">{name}</TextBone>
              <TextBone className="text-xs">qua · 2 dez</TextBone>
            </span>
            <TextBone className="font-display text-[22px] font-bold">80 kg × 10</TextBone>
          </li>
        ))}
      </ul>
    </Loading>
  )
}

/** The admin's exercise list for a day while it loads. */
export function AdminListSkeleton() {
  return (
    <Loading>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {['Supino reto', 'Agachamento livre', 'Remada curvada'].map((name) => (
          <li key={name} className="flex h-[60px] items-center gap-3 rounded-[14px] bg-surface pr-1 pl-4">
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
