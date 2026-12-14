import { Suspense, useState } from 'react'
import type { Id } from '../../convex/_generated/dataModel'
import { count, formatKg } from '../lib/date'
import { dayStandings, exerciseStandings, mySets, type Day } from '../lib/score'
import { CHECK, CHEVRON, Empty, Header, Hero, Icon, IconLink, PRIMARY, ROW, ROW_NAME, ROW_RANK, ROW_VALUE, STRONG, TEXT_ACTION, TabScreen } from '../lib/ui'
import { lazyScreen } from '../lib/lazy'
import { ShareButton } from './ShareButton'
import { loadShareSheet } from './loaders'

const ShareSheet = lazyScreen(loadShareSheet)

export default function Today({
  day,
  date,
  groupId,
  requestCount,
}: {
  day: Day
  date: string
  groupId: Id<'groups'>
  requestCount: number
}) {
  const standings = dayStandings(day)
  const me = standings.find((member) => member.isMe)
  const leader = standings[0]
  const second = standings[1]
  const done = day.exercises.filter((exercise) => mySets(day, exercise.exerciseId).length > 0).length
  const next = day.exercises.find((exercise) => mySets(day, exercise.exerciseId).length === 0)
  const [sharing, setSharing] = useState<Day | null>(null)
  const solo = day.group.solo === true
  const volume = `${formatKg(me?.volume ?? 0)} kg`
  // Sempre tem uma linha embaixo do volume, pra o bloco não mudar de altura quando alguém passa a liderar.
  const progress = `${done} de ${count(day.exercises.length, 'exercício', 'exercícios')}`

  return (
    <TabScreen current="today" isAdmin={day.isAdmin} solo={solo}>
      <Header title={day.group.name}>
        <ShareButton label={day.workout !== null ? 'Compartilhar treino' : 'Compartilhar ranking'} onClick={() => setSharing(day)} />
        <IconLink
          href="#/convidar"
          label={solo ? 'Seus grupos' : requestCount === 0 ? 'Convidar amigos' : `Convidar amigos · ${requestCount === 1 ? '1 pedido' : `${requestCount} pedidos`} pra entrar`}
          d="M16 19v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1M9.5 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6M19 8v6M22 11h-6"
        >
          {requestCount > 0 && (
            <span aria-hidden="true" className="absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-chalk px-1 text-sm font-semibold text-ink">
              {requestCount}
            </span>
          )}
        </IconLink>
      </Header>

      {sharing !== null && (
        <Suspense fallback={null}>
          <ShareSheet day={sharing} fileDate={date} groupId={groupId} hasWorkout={day.workout !== null} onClose={() => setSharing(null)} />
        </Suspense>
      )}

      {solo && day.exercises.length === 0 ? (
        <Empty
          action={
            <>
              <a href="#/montar" className={PRIMARY}>
                Montar treino
              </a>
              <a href="#/importar" className={TEXT_ACTION}>
                Importar do Hevy
              </a>
            </>
          }
        >
          Nenhum exercício hoje.
        </Empty>
      ) : day.workout === null ? (
        <Empty
          action={
            day.isAdmin && (
              <a href="#/montar" className={PRIMARY}>
                Montar treino
              </a>
            )
          }
        >
          O treino de hoje ainda não foi publicado.
        </Empty>
      ) : (
        <>
          {day.workout.status === 'draft' && (
            <a href="#/montar" className="press mt-4 flex h-11 items-center justify-between rounded-md bg-surface px-4 text-base font-semibold text-chalk">
              Rascunho
              <span className="flex items-center gap-1">
                Publicar
                <Icon d={CHEVRON} />
              </span>
            </a>
          )}

          {solo ? (
            <Hero className="mt-4" title={volume} caption={progress} />
          ) : (
            <Hero
              className="mt-4"
              lead={me?.position != null ? `${me.position}º` : '–'}
              title={volume}
              caption={
                leader.volume <= 0
                  ? progress
                  : !leader.isMe
                    ? `${leader.nickname} lidera com ${formatKg(leader.volume)} kg`
                    : second !== undefined && second.volume > 0
                      ? `${formatKg(leader.volume - second.volume)} kg à frente de ${second.nickname}`
                      : progress
              }
            />
          )}

          <ul className="mt-2">
            {day.exercises.map((exercise) => {
              const sets = mySets(day, exercise.exerciseId)
              const mine = exerciseStandings(day, exercise.exerciseId).find((member) => member.isMe)
              const started = sets.length > 0
              return (
                <li key={exercise.exerciseId}>
                  <a href={`#/registrar/${exercise.exerciseId}`} className={`press py-1 ${ROW}`}>
                    <span className={`${ROW_RANK} ${started ? '' : 'text-muted'}`}>
                      {!started ? '–' : solo ? <Icon d={CHECK} label="Feito" /> : `${mine?.position}º`}
                    </span>
                    <span className={`break-words ${ROW_NAME}`}>{exercise.name}</span>
                    {started && sets.length < exercise.sets && (
                      <span className="text-sm text-muted">
                        {sets.length}/{exercise.sets}
                      </span>
                    )}
                    {started ? (
                      <span className={ROW_VALUE}>{formatKg(mine?.volume ?? 0)} kg</span>
                    ) : exercise === next ? (
                      <span className={STRONG}>Registrar</span>
                    ) : (
                      <span className="text-sm whitespace-nowrap text-muted">{count(exercise.sets, 'série', 'séries')}</span>
                    )}
                  </a>
                </li>
              )
            })}
          </ul>
        </>
      )}
    </TabScreen>
  )
}
