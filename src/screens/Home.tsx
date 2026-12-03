import { useQuery } from 'convex/react'
import { useEffect, useMemo } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { todayKey } from '../lib/date'
import { messageFor } from '../lib/errors'
import { flushOutbox, usePendingSets, useRejectedSave } from '../lib/outbox'
import { useRoute } from '../lib/router'
import { withPending } from '../lib/score'
import { loadSnapshot, saveSnapshot, useOnline } from '../lib/snapshot'
import { ErrorNote, Screen, TextButton } from '../lib/ui'
import Admin from './Admin'
import Invite from './Invite'
import Log from './Log'
import Profile from './Profile'
import Ranking from './Ranking'
import { ScreenSkeleton } from './Skeletons'
import Today from './Today'

/** Everything after joining a group. One live subscription to today's workout feeds every screen. */
type Props = {
  groupId: Id<'groups'>
  /** Every group the person is in; unknown while there is no answer from the server. */
  groups?: { groupId: Id<'groups'>; name: string }[]
  /** Groups the person asked to join and the admin has not answered yet. */
  waiting?: { groupId: Id<'groups'>; name: string }[]
  onSignOut: () => void
  connected: boolean
}

export default function Home({ groupId, groups, waiting, onSignOut, connected }: Props) {
  const route = useRoute()
  const date = todayKey()
  const fresh = useQuery(api.workouts.forDate, connected ? { groupId, date } : 'skip')
  const online = useOnline()
  // Until the server answers, show today's workout as this phone last saw it.
  const saved = useMemo(() => {
    const snapshot = loadSnapshot(date)
    return snapshot !== null && snapshot.groupId === groupId ? snapshot.day : undefined
  }, [groupId, date])
  const live = fresh === undefined ? saved : fresh
  // Admin only: people waiting to be let in.
  const requests = useQuery(api.groups.requests, connected && live?.isAdmin ? { groupId } : 'skip')
  // Weights from the last time each of today's exercises came up, to fill the log screen.
  // Loaded here so it is ready by the time someone opens an exercise.
  const lastLoads = useQuery(api.sets.lastLoads, connected ? { groupId, date } : 'skip')

  useEffect(() => {
    if (fresh != null) saveSnapshot({ groupId, date, day: fresh })
  }, [fresh, groupId, date])
  const pending = usePendingSets()
  const rejected = useRejectedSave()

  useEffect(() => {
    flushOutbox()
  }, [])

  if (live === undefined) return <ScreenSkeleton route={route} />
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

  if (route.name === 'log') return <Log key={route.exerciseId} day={day} exerciseId={route.exerciseId} lastLoad={lastLoads?.find((load) => load.exerciseId === route.exerciseId)} />
  if (route.name === 'ranking') return <Ranking day={day} groupId={groupId} />
  if (route.name === 'profile') return <Profile day={day} groupId={groupId} groups={groups} onSignOut={onSignOut} />
  if (route.name === 'admin' && day.isAdmin) return <Admin groupId={groupId} />
  if (route.name === 'invite') return <Invite day={day} groupId={groupId} groups={groups} waiting={waiting} requests={requests} onSignOut={onSignOut} />
  return (
    <>
      {fresh === undefined && !online && (
        <p role="status" className="mx-auto mb-0 w-full max-w-md px-5 pt-3 text-center text-[13px] font-semibold text-warn">
          Sem sinal: este é o placar da última vez que o app conectou.
        </p>
      )}
      {rejected !== null && (
        <div className="mx-auto w-full max-w-md px-5 pt-3">
          <ErrorNote>Uma série não foi aceita pelo servidor: {messageFor(rejected)}</ErrorNote>
        </div>
      )}
      <Today day={day} date={date} groupId={groupId} waitingCount={waitingCount} requestCount={requests?.length ?? 0} />
    </>
  )
}
