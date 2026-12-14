import { Suspense } from 'react'
import { lazyScreen } from '../lib/lazy'
import type { Route } from '../lib/router'
import { guessShape, type Shape } from '../lib/shape'
import { HeroBone, IconBone, Loading, TextBone } from '../lib/skeleton'
import { Header, ROW, ROW_RANK, Screen, TabScreen } from '../lib/ui'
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
        <Header title={shape.group ?? <TextBone>Grupo da academia</TextBone>}>
          <IconBone />
          <IconBone />
        </Header>
        {shape.solo ? <HeroBone title="1.234 kg" caption="0 de 4 exercícios" /> : <HeroBone lead="1º" title="1.234 kg" caption="Fulano lidera com 2.345 kg" />}
        {/* O HTML pré-renderizado acerta o número de linhas desta lista antes da primeira pintura (index.html). */}
        <ul className="mt-2">
          {Array.from({ length: shape.exercises }, (_, at) => names[at % names.length]).map((name, at) => (
            <li key={at} className={`py-1 ${ROW}`}>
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
