import { Suspense, useState } from 'react'
import type { Id } from '../../convex/_generated/dataModel'
import { count, formatKg, shortDate } from '../lib/date'
import { dayStandings, exerciseStandings, mySets, nameList, sameSet, type Day } from '../lib/score'
import { Heading, Icon, Notice, Parts, SectionLabel, TabScreen } from '../lib/ui'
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
  const done = day.exercises.filter((exercise) => mySets(day, exercise.exerciseId).length > 0).length
  const left = day.exercises.length - done
  const idle = standings.filter((member) => member.volume <= 0 && !member.isMe).map((member) => member.nickname)
  const [sharing, setSharing] = useState<Day | null>(null)
  const solo = day.group.solo === true

  return (
    <TabScreen current="today" isAdmin={day.isAdmin} solo={solo}>
      <Heading eyebrow={<Parts items={[shortDate(date), day.group.name]} />} title="Treino do dia" fit>
        <div className="flex shrink-0 gap-2">
          <ShareButton label={day.workout !== null ? 'Compartilhar treino' : 'Compartilhar ranking'} onClick={() => setSharing(day)} />
          <a
            href="#/convidar"
            aria-label={solo ? 'Seus grupos' : requestCount === 0 ? 'Convidar amigos' : `Convidar amigos · ${requestCount === 1 ? '1 pedido' : `${requestCount} pedidos`} pra entrar`}
            className="relative flex h-11 w-11 items-center justify-center rounded-full border-2 border-lime bg-surface-2 text-chalk no-underline"
          >
            <Icon d="M16 19v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1M9.5 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6M19 8v6M22 11h-6" />
            {requestCount > 0 && (
              <span aria-hidden="true" className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-warn px-1 text-[11px] font-bold text-ink">
                {requestCount}
              </span>
            )}
          </a>
        </div>
      </Heading>

      {sharing !== null && (
        <Suspense fallback={null}>
          <ShareSheet day={sharing} fileDate={date} groupId={groupId} hasWorkout={day.workout !== null} onClose={() => setSharing(null)} />
        </Suspense>
      )}

      {solo && day.exercises.length === 0 ? (
        <Notice>
          Nenhum exercício no treino de hoje ainda. <a href="#/montar" className="font-semibold text-lime">Montar agora</a>: adicione os exercícios ou copie de outro
          dia. Vindo do Hevy? <a href="#/importar" className="font-semibold text-lime">Importe seu histórico</a>.
        </Notice>
      ) : day.workout === null ? (
        <Notice>
          {day.isAdmin ? (
            <>
              Você ainda não publicou o treino de hoje. <a href="#/montar" className="font-semibold text-lime">Montar agora</a>
            </>
          ) : (
            'O admin ainda não publicou o treino de hoje.'
          )}
        </Notice>
      ) : (
        <>
          {day.workout.status === 'draft' && (
            <p className="mt-4 mb-0 rounded-xl bg-surface px-4 py-3 text-[13px] text-warn">
              Rascunho: só você vê este treino até publicar na aba Montar.
            </p>
          )}

          {solo ? (
            <div className="mt-[18px] flex flex-col gap-1 rounded-[18px] bg-lime px-[18px] py-4 text-ink">
              <span className="font-display text-[44px] leading-[0.95] font-bold tabular-nums">{formatKg(me?.volume ?? 0)} kg</span>
              <span className="text-[13px] leading-[1.35]">
                {left === 0 ? 'Você fechou o treino.' : left === 1 ? 'Falta 1 exercício.' : `Faltam ${left} exercícios.`}
              </span>
            </div>
          ) : (
          <div className="mt-[18px] flex items-center gap-4 rounded-[18px] bg-lime px-[18px] py-4 text-ink">
            <div className="font-display text-[64px] leading-[0.9] font-bold">{me?.position != null ? `${me.position}º` : '–'}</div>
            <div className="flex flex-1 flex-col gap-1">
              <span className="font-display text-[26px] leading-none font-bold">
                {me?.position != null ? `${formatKg(me.volume)} kg de volume` : 'Nada registrado ainda'}
              </span>
              <span className="text-[13px] leading-[1.35]">
                {leader.volume <= 0
                  ? 'Ninguém registrou ainda. Abra o placar.'
                  : leader.isMe
                    ? 'Você lidera o dia.'
                    : `${leader.nickname} lidera com ${formatKg(leader.volume)} kg.`}{' '}
                {left > 0
                  ? `${left === 1 ? 'Falta 1 exercício' : `Faltam ${left} exercícios`} pra você${leader.volume > 0 && !leader.isMe ? ' virar' : ''}.`
                  : 'Você fechou o treino.'}
              </span>
            </div>
          </div>
          )}

          <div className="mt-[22px] mb-2.5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <SectionLabel>
              <Parts items={[count(day.exercises.length, 'exercício', 'exercícios'), count(done, 'feito', 'feitos')]} />
            </SectionLabel>
            <span className="text-xs whitespace-nowrap text-muted">volume = carga × reps</span>
          </div>

          <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
            {day.exercises.map((exercise) => {
              const sets = mySets(day, exercise.exerciseId)
              const ranking = exerciseStandings(day, exercise.exerciseId)
              const mine = ranking.find((member) => member.isMe)
              const top = ranking[0]
              const rival = top.isMe ? ranking[1] : top
              const rivalText = rival !== undefined && rival.volume > 0 ? `${rival.nickname} ${formatKg(rival.volume)} kg` : 'ninguém ainda'
              const same = sameSet(sets)

              if (sets.length === 0) {
                return (
                  <li key={exercise.exerciseId} className="flex items-center gap-3.5 rounded-2xl border border-dashed border-line-strong bg-surface px-4 py-3.5">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line-strong font-display text-[22px] font-bold text-muted">–</div>
                    <div className="flex min-w-0 flex-1 flex-col gap-[3px]">
                      <span className="text-base font-semibold">{exercise.name}</span>
                      <span className="text-xs text-muted">
                        <Parts items={solo ? [count(exercise.sets, 'série', 'séries')] : [count(exercise.sets, 'série', 'séries'), rivalText]} />
                      </span>
                    </div>
                    <a href={`#/registrar/${exercise.exerciseId}`} className="flex h-11 items-center rounded-xl bg-chalk px-4 text-sm font-semibold text-ink no-underline">
                      Registrar
                    </a>
                  </li>
                )
              }
              return (
                <li key={exercise.exerciseId}>
                  <a href={`#/registrar/${exercise.exerciseId}`} className="flex items-center gap-3.5 rounded-2xl bg-surface px-4 py-3.5 text-chalk no-underline">
                    {solo ? (
                      <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${sets.length >= exercise.sets ? 'bg-lime text-ink' : 'bg-surface-2'}`}>
                        <Icon d="M5 12.5l4.5 4.5L19 7.5" size={20} strokeWidth={2.5} />
                      </div>
                    ) : (
                      <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl font-display text-[22px] font-bold ${mine?.position === 1 ? 'bg-lime text-ink' : 'bg-surface-2'}`}>
                        {mine?.position}º
                      </div>
                    )}
                    <div className="flex min-w-0 flex-1 flex-col gap-[3px]">
                      <span className="text-base font-semibold">{exercise.name}</span>
                      <span className="text-xs text-muted">
                        <Parts
                          items={[
                            sets.length < exercise.sets ? `${sets.length} de ${exercise.sets} séries` : count(sets.length, 'série', 'séries'),
                            ...(same ? [`${formatKg(same.kg)} kg × ${same.reps}`] : []),
                            'editar',
                          ]}
                        />
                      </span>
                    </div>
                    <div className="flex flex-col items-end gap-0.5">
                      <span className="font-display text-[28px] leading-none font-bold tabular-nums">{formatKg(mine?.volume ?? 0)} kg</span>
                      {!solo && <span className={`text-xs ${mine?.position === 1 ? 'text-muted' : 'text-warn'}`}>{rivalText}</span>}
                    </div>
                  </a>
                </li>
              )
            })}
          </ul>

          {!solo && (
          <p className="mt-4 mb-0 flex items-start gap-2.5 text-[13px] leading-[1.4] text-muted">
            <Icon size={18} className="mt-px shrink-0">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 7v5l3 2" />
            </Icon>
            <span>
              Fecha às 23:59.{' '}
              {idle.length === 0
                ? standings.length > 1 && 'Todo mundo do grupo já treinou.'
                : `${idle.length === 1 ? 'Falta' : 'Faltam'} ${nameList(idle)} treinar.`}
            </span>
          </p>
          )}
        </>
      )}
    </TabScreen>
  )
}
