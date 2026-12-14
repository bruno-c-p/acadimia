import { Suspense } from 'react'
import { lazyScreen } from '../lib/lazy'
import { shortDate, todayKey } from '../lib/date'
import type { Route } from '../lib/router'
import { guessShape, type Shape } from '../lib/shape'
import { Bone, Loading, PULSE as BLOCK_PULSE, TextBone } from '../lib/skeleton'
import { Heading, Icon, Screen, SectionLabel, TabScreen } from '../lib/ui'
import { loadSkeletons } from './loaders'
import type { SkeletonHints } from './Skeletons'

const RouteSkeleton = lazyScreen(() => loadSkeletons().then((module) => ({ default: module.RouteSkeleton })))

/**
 * Esqueleto da tela da rota. Só o de hoje vai no primeiro carregamento (é ele que
 * o HTML já pinta); os outros vêm num pedaço à parte, buscado ao tocar num link ou
 * quando o app fica ocioso.
 */
export function ScreenSkeleton({ route, ...hints }: { route: Route } & SkeletonHints) {
  if (route.name === 'today') return <TodaySkeleton shape={guessShape()} />
  return (
    <Suspense fallback={<Screen>{null}</Screen>}>
      <RouteSkeleton route={route} {...hints} />
    </Suspense>
  )
}

function TodaySkeleton({ shape }: { shape: Shape }) {
  const names = ['Supino reto', 'Agachamento livre', 'Remada curvada', 'Desenvolvimento', 'Rosca direta', 'Leg press']
  return (
    <TabScreen current="today" isAdmin={shape.isAdmin} solo={shape.solo}>
      <Loading>
        <Heading eyebrow={shape.group !== null ? `${shortDate(todayKey())} · ${shape.group}` : <TextBone>qua · 2 dez · Grupo da academia</TextBone>} title="Treino do dia" fit>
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

        <div className="mt-[22px] mb-2.5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <SectionLabel>
            <TextBone>4 exercícios · 0 feitos</TextBone>
          </SectionLabel>
          <span className="text-xs whitespace-nowrap text-muted">volume = carga × reps</span>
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
