import { useMutation, useQuery } from 'convex/react'
import { useState } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { upcomingDays } from '../lib/date'
import { useAction } from '../lib/errors'
import { navigate } from '../lib/router'
import { ErrorNote, Icon, SecondaryButton, Section } from '../lib/ui'
import { DayPicker } from './DayPicker'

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
      <SecondaryButton type="button" onClick={() => setOpen(true)} className="mt-6">
        <Icon d="M4 12a8 8 0 0 1 14-5.3M20 4v5h-5M20 12a8 8 0 0 1-14 5.3M4 20v-5h5" size={18} />
        Repetir este treino
      </SecondaryButton>
    )
  }

  return (
    <Section title="Repetir em qual dia?" aside={<button type="button" onClick={() => setOpen(false)} className="text-sm font-semibold text-muted">Fechar</button>} className="mt-6">
      <DayPicker
        label="Dia pra repetir o treino"
        days={days}
        disabled={busy}
        planned={planned === undefined ? undefined : withWorkout}
        onPick={(key) =>
          void run(async () => {
            await copyFrom({ groupId, date: key, fromDate })
            navigate(`#/montar/${key}`)
          })
        }
      />
      {error !== null && (
        <div className="mt-2">
          <ErrorNote>{error}</ErrorNote>
        </div>
      )}
    </Section>
  )
}
