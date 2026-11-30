import { useQuery } from 'convex/react'
import { useEffect } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { todayKey } from '../lib/date'
import { messageFor } from '../lib/errors'
import { flushOutbox, usePendingSets, useRejectedSave } from '../lib/outbox'
import { useRoute } from '../lib/router'
import { withPending } from '../lib/score'
import { ErrorNote, Screen, TextButton } from '../lib/ui'
import Admin from './Admin'
import Invite from './Invite'
import Log from './Log'
import Ranking from './Ranking'
import Today from './Today'

/** Everything after joining a group. One live subscription to today's workout feeds every screen. */
export default function Home({ groupId, onSignOut }: { groupId: Id<'groups'>; onSignOut: () => void }) {
  const route = useRoute()
  const date = todayKey()
  const live = useQuery(api.workouts.forDate, { groupId, date })
  const pending = usePendingSets()
  const rejected = useRejectedSave()

  useEffect(() => {
    flushOutbox()
  }, [])

  if (live === undefined) {
    return (
      <Screen>
        <p className="m-auto text-sm text-muted">Carregando…</p>
      </Screen>
    )
  }
  if (live === null) {
    return (
      <Screen>
        <div className="m-auto flex flex-col gap-2">
          <ErrorNote>Você não está mais neste grupo.</ErrorNote>
          <TextButton type="button" onClick={onSignOut}>
            Sair desta conta
          </TextButton>
        </div>
      </Screen>
    )
  }

  const day = withPending(live, pending)
  const waitingCount = day.exercises.filter((exercise) => pending[exercise.exerciseId] !== undefined).length

  if (route.name === 'log') return <Log key={route.exerciseId} day={day} exerciseId={route.exerciseId} />
  if (route.name === 'ranking') return <Ranking day={day} groupId={groupId} />
  if (route.name === 'admin' && day.isAdmin) return <Admin groupId={groupId} />
  if (route.name === 'invite') return <Invite day={day} onSignOut={onSignOut} />
  return (
    <>
      {rejected !== null && (
        <div className="mx-auto w-full max-w-md px-5 pt-3">
          <ErrorNote>Uma série não foi aceita pelo servidor: {messageFor(rejected)}</ErrorNote>
        </div>
      )}
      <Today day={day} date={date} waitingCount={waitingCount} />
    </>
  )
}
