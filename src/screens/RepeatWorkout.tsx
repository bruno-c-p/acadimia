import { useMutation, useQuery } from 'convex/react'
import { useState } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { upcomingDays } from '../lib/date'
import { useAction } from '../lib/errors'
import { navigate } from '../lib/router'
import { DAY, ErrorNote, Icon, ROW_ACTION, SecondaryButton } from '../lib/ui'
import { DAY_PENDING } from './Skeletons'

/**
 * Admin (or someone training alone): copies the exercises of a past day into
 * today or one of the next days, then opens the builder on that day.
 */
export default function RepeatWorkout({ groupId, fromDate }: { groupId: Id<'groups'>; fromDate: string }) {
  const [open, setOpen] = useState(false)
  const days = upcomingDays(5).filter((item) => item.key !== fromDate)
  const planned = useQuery(api.workouts.planned, open ? { groupId, from: days[0].key, to: days[days.length - 1].key } : 'skip')
  const withWorkout = new Set(planned?.map((workout) => workout.date))
  const copyFrom = useMutation(api.workouts.copyFrom)
  const { busy, error, run } = useAction()

  if (!open) {
    return (
      <SecondaryButton onClick={() => setOpen(true)} className="mt-6 w-full">
        <Icon d="M4 12a8 8 0 0 1 14-5.3M20 4v5h-5M20 12a8 8 0 0 1-14 5.3M4 20v-5h5" />
        Repetir este treino
      </SecondaryButton>
    )
  }

  return (
    <div className="mt-6 flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <h2 className="display-sm text-muted uppercase">Repetir em</h2>
        <button type="button" onClick={() => setOpen(false)} className={`-mr-3 ${ROW_ACTION}`}>
          Fechar
        </button>
      </div>
      <div role="group" aria-label="Dia pra repetir o treino" className="grid auto-cols-fr grid-flow-col gap-1">
        {days.map((item) => (
          <button
            key={item.key}
            type="button"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                await copyFrom({ groupId, date: item.key, fromDate })
                navigate(`#/montar/${item.key}`)
              })
            }
            className={`${DAY} ${planned === undefined ? DAY_PENDING : withWorkout.has(item.key) ? 'bg-surface text-chalk' : 'text-muted'}`}
          >
            <span className="text-sm">{item.weekday}</span>
            <span className="display-sm">{item.day}</span>
          </button>
        ))}
      </div>
      {error !== null && <ErrorNote>{error}</ErrorNote>}
    </div>
  )
}
