import { useMutation, useQuery } from 'convex/react'
import { useState } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { upcomingDays } from '../lib/date'
import { useAction } from '../lib/errors'
import { useFocusLater } from '../lib/focus'
import { navigate } from '../lib/router'
import { ErrorNote, Icon } from '../lib/ui'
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
  const focus = useFocusLater()

  if (!open) {
    return (
      <button
        ref={focus.target('open')}
        type="button"
        onClick={() => {
          focus.later('close')
          setOpen(true)
        }}
        className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-[10px] border border-line-strong text-sm font-semibold text-chalk"
      >
        <Icon d="M4 12a8 8 0 0 1 14-5.3M20 4v5h-5M20 12a8 8 0 0 1-14 5.3M4 20v-5h5" size={18} />
        Repetir este treino
      </button>
    )
  }

  return (
    <div className="mt-4 flex flex-col gap-2.5 rounded-2xl border border-line-strong p-3.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold tracking-[0.08em] text-muted uppercase">Repetir em qual dia?</span>
        <button
          ref={focus.target('close')}
          type="button"
          onClick={() => {
            focus.later('open')
            setOpen(false)
          }}
          className="h-9 px-2 text-[13px] font-semibold text-muted">
          Fechar
        </button>
      </div>
      <div role="group" aria-label="Dia pra repetir o treino" className="grid grid-cols-5 gap-1.5">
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
            className={`flex h-[60px] flex-col items-center justify-center gap-0.5 rounded-xl ${planned === undefined ? DAY_PENDING : withWorkout.has(item.key) ? 'bg-surface text-chalk' : 'border border-dashed border-line-strong text-chalk'}`}
          >
            <span className="text-[11px] font-semibold uppercase">{item.weekday}</span>
            <span className="font-display text-[22px] leading-none font-bold">{item.day}</span>
          </button>
        ))}
      </div>
      <span className="text-xs text-muted">
        Só os exercícios e o número de séries são copiados. Se o dia já tiver treino, eles entram depois dos que já estão lá.
      </span>
      {error !== null && <ErrorNote>{error}</ErrorNote>}
    </div>
  )
}
