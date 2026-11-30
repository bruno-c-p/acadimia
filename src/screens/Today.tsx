import { useQuery } from 'convex/react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { formatKg, todayKey } from '../lib/date'
import { Eyebrow, Screen, TextButton, Title } from '../lib/ui'

type Group = { groupId: Id<'groups'>; name: string; code: string; nickname: string; isAdmin: boolean }

/**
 * The day's workout with the live volume ranking (kg x reps, all sets, all
 * exercises). Read-only for now: logging sets, the full ranking and the
 * admin's workout builder are the next screens to build.
 */
export default function Today({ group, onSignOut }: { group: Group; onSignOut: () => void }) {
  const day = useQuery(api.workouts.forDate, { groupId: group.groupId, date: todayKey() })

  const totals = new Map<string, number>()
  for (const entry of day?.entries ?? []) {
    totals.set(entry.userId, (totals.get(entry.userId) ?? 0) + entry.kg * entry.reps)
  }
  const ranking = (day?.members ?? [])
    .map((member) => ({ ...member, volume: totals.get(member.userId) ?? 0 }))
    .sort((a, b) => b.volume - a.volume)

  return (
    <Screen>
      <div className="flex flex-col gap-0.5">
        <Eyebrow>
          {group.name} · código {group.code}
        </Eyebrow>
        <Title>Treino do dia</Title>
      </div>

      {day === undefined || day === null ? (
        <p className="mt-6 text-sm text-muted">Carregando…</p>
      ) : day.workout === null ? (
        <p className="mt-6 rounded-2xl border border-dashed border-line-strong p-4 text-sm leading-[1.45] text-muted">
          {group.isAdmin
            ? 'Você ainda não publicou o treino de hoje.'
            : 'O admin ainda não publicou o treino de hoje.'}
        </p>
      ) : (
        <ul className="mt-6 flex list-none flex-col gap-2.5 p-0">
          {day.exercises.map((exercise) => (
            <li key={exercise.exerciseId} className="flex items-center justify-between rounded-2xl bg-surface px-4 py-3.5">
              <span className="text-base font-semibold">{exercise.name}</span>
              <span className="text-xs text-muted">{exercise.sets} séries</span>
            </li>
          ))}
        </ul>
      )}

      <h2 className="mt-7 mb-2 text-xs font-semibold tracking-[0.08em] text-muted uppercase">Placar de hoje</h2>
      <ol className="m-0 flex list-none flex-col gap-1.5 p-0">
        {ranking.map((member, index) => (
          <li
            key={member.userId}
            className={`flex h-12 items-center gap-3 rounded-xl px-3.5 ${member.isMe ? 'bg-lime text-ink' : 'bg-surface'}`}
          >
            <span className="w-7 font-display text-xl font-bold">{index + 1}º</span>
            <span className="flex-1 text-[15px] font-semibold">{member.nickname}</span>
            <span className="font-display text-[22px] font-bold">{formatKg(member.volume)} kg</span>
          </li>
        ))}
      </ol>

      <div className="mt-auto pt-6">
        <TextButton type="button" onClick={onSignOut} className="text-muted">
          Sair desta conta
        </TextButton>
      </div>
    </Screen>
  )
}
