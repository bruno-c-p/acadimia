import { Suspense, useState } from 'react'
import type { Id } from '../../convex/_generated/dataModel'
import { formatKg, shortDate } from '../lib/date'
import { dayStandings, exerciseStandings, mySets, sameSet, type Day } from '../lib/score'
import { Header, Icon, LIST, Notice, ROUND, ROW, RowText, TabScreen } from '../lib/ui'
import { lazyScreen } from '../lib/lazy'
import { ShareButton } from './ShareButton'

const ShareSheet = lazyScreen(() => import('./ShareSheet'))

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
  const [sharing, setSharing] = useState<Day | null>(null)
  const solo = day.group.solo === true

  return (
    <TabScreen current="today" isAdmin={day.isAdmin} solo={solo}>
      <Header title={shortDate(date)}>
        <ShareButton label={day.workout !== null ? 'Compartilhar treino' : 'Compartilhar ranking'} onClick={() => setSharing(day)} />
        <a
          href="#/convidar"
          aria-label={solo ? 'Seus grupos' : requestCount === 0 ? 'Convidar amigos' : `Convidar amigos · ${requestCount === 1 ? '1 pedido' : `${requestCount} pedidos`} pra entrar`}
          className={`relative ${ROUND}`}
        >
          <Icon d="M16 19v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1M9.5 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6M19 8v6M22 11h-6" />
          {requestCount > 0 && (
            <span aria-hidden="true" className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-lime px-1 text-xs font-bold text-ink">
              {requestCount}
            </span>
          )}
        </a>
      </Header>

      {sharing !== null && (
        <Suspense fallback={null}>
          <ShareSheet day={sharing} fileDate={date} groupId={groupId} hasWorkout={day.workout !== null} onClose={() => setSharing(null)} />
        </Suspense>
      )}

      {solo && day.exercises.length === 0 ? (
        <Notice>
          Nenhum exercício hoje. <a href="#/montar" className="font-semibold text-lime">Montar treino</a> ou{' '}
          <a href="#/importar" className="font-semibold text-lime">importar do Hevy</a>.
        </Notice>
      ) : day.workout === null ? (
        <Notice>
          {day.isAdmin ? (
            <>
              Treino de hoje ainda não publicado. <a href="#/montar" className="font-semibold text-lime">Montar agora</a>
            </>
          ) : (
            'O admin ainda não publicou o treino de hoje.'
          )}
        </Notice>
      ) : (
        <>
          {day.workout.status === 'draft' && <Notice>Rascunho: só você vê até publicar.</Notice>}

          <div className="mt-6 flex items-end gap-4">
            {!solo && me?.position != null && <span className={`font-display text-2xl font-bold ${me.position === 1 ? 'text-lime' : ''}`}>{me.position}º</span>}
            <span className="flex min-w-0 flex-col">
              <span className="font-display text-xl font-bold">{formatKg(me?.volume ?? 0)} kg</span>
              {!solo && leader.volume > 0 && !leader.isMe && (
                <span className="truncate text-sm text-muted">
                  {leader.nickname} lidera com {formatKg(leader.volume)} kg
                </span>
              )}
            </span>
          </div>

          <ul className={`mt-6 ${LIST}`}>
            {day.exercises.map((exercise) => {
              const sets = mySets(day, exercise.exerciseId)
              const mine = exerciseStandings(day, exercise.exerciseId).find((member) => member.isMe)
              const same = sameSet(sets)
              const done = sets.length >= exercise.sets
              const meta =
                sets.length === 0
                  ? `${exercise.sets} séries`
                  : [
                      !solo && mine?.position != null ? `${mine.position}º` : null,
                      `${done ? sets.length : `${sets.length} de ${exercise.sets}`} séries`,
                      same ? `${formatKg(same.kg)} kg × ${same.reps}` : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')
              return (
                <li key={exercise.exerciseId}>
                  <a href={`#/registrar/${exercise.exerciseId}`} className={ROW}>
                    <RowText title={exercise.name} meta={meta} />
                    {sets.length === 0 ? (
                      <span className="text-sm font-semibold text-lime">Registrar</span>
                    ) : (
                      <span className="font-display text-lg font-bold">{formatKg(mine?.volume ?? 0)} kg</span>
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
