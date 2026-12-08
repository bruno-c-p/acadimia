import { useQuery } from 'convex/react'
import { Suspense, useEffect, useMemo } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { todayKey } from '../lib/date'
import { messageFor } from '../lib/errors'
import { flushOutbox, usePendingSets, useRejectedSave } from '../lib/outbox'
import { dayHref, useRoute, type Route } from '../lib/router'
import { withPending, type Day } from '../lib/score'
import { loadSnapshot, saveSnapshot, useOnline } from '../lib/snapshot'
import { BackLink, ErrorNote, Screen, TextButton } from '../lib/ui'
import { Loading } from '../lib/skeleton'
import { ScreenSkeleton } from './Skeletons'
import Today from './Today'
import { lazyScreen, preloadWhenIdle } from '../lib/lazy'

// Only Today comes with the app. Every other screen loads on demand, and ahead
// of time once the app is idle (Log first: it is the next tap), so opening the
// app downloads and runs less JavaScript but switching tabs stays instant.
const loadLog = () => import('./Log')
const loadRanking = () => import('./Ranking')
const loadProfile = () => import('./Profile')
const loadPastDay = () => import('./PastDay')
const loadAdmin = () => import('./Admin')
const loadInvite = () => import('./Invite')
const Log = lazyScreen(loadLog)
const Ranking = lazyScreen(loadRanking)
const Profile = lazyScreen(loadProfile)
const PastDay = lazyScreen(loadPastDay)
const Admin = lazyScreen(loadAdmin)
const Invite = lazyScreen(loadInvite)
const Import = lazyScreen(() => import('./Import'))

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
    preloadWhenIdle(loadLog, loadRanking, loadProfile, loadPastDay, loadAdmin, loadInvite)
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

  if (route.name === 'day' || route.name === 'fix') {
    // Today's sets come from the live subscription above; other days load on their own.
    return route.date === date ? <DayRoute route={route} day={day} today={date} /> : <OtherDay route={route} groupId={groupId} today={date} connected={connected} />
  }
  if (route.name === 'log') {
    return (
      <Suspense fallback={<ScreenSkeleton route={route} />}>
        <Log key={route.exerciseId} day={day} exerciseId={route.exerciseId} lastLoad={lastLoads?.find((load) => load.exerciseId === route.exerciseId)} />
      </Suspense>
    )
  }
  if (route.name === 'ranking') {
    return (
      <Suspense fallback={<ScreenSkeleton route={route} />}>
        <Ranking day={day} groupId={groupId} />
      </Suspense>
    )
  }
  if (route.name === 'profile') {
    return (
      <Suspense fallback={<ScreenSkeleton route={route} />}>
        <Profile day={day} groupId={groupId} groups={groups} onSignOut={onSignOut} />
      </Suspense>
    )
  }
  if (route.name === 'admin' && day.isAdmin) {
    return (
      <Suspense fallback={<ScreenSkeleton route={route} />}>
        <Admin groupId={groupId} />
      </Suspense>
    )
  }
  if (route.name === 'import' && day.group.solo === true) {
    return (
      <Suspense fallback={<ScreenSkeleton route={route} />}>
        <Import groupId={groupId} />
      </Suspense>
    )
  }
  if (route.name === 'invite') {
    return (
      <Suspense fallback={<ScreenSkeleton route={route} />}>
        <Invite day={day} groupId={groupId} groups={groups} waiting={waiting} requests={requests} onSignOut={onSignOut} />
      </Suspense>
    )
  }
  return (
    <>
      {fresh === undefined && (
        <p role="status" className="mx-auto mb-0 w-full max-w-md px-5 pt-3 text-center text-[13px] font-semibold text-warn">
          {online ? 'Conectando… este é o placar da última vez que o app conectou.' : 'Sem sinal: este é o placar da última vez que o app conectou.'}
        </p>
      )}
      {waitingCount > 0 && (
        <p role="status" className="mx-auto mb-0 w-full max-w-md px-5 pt-3 text-center text-[13px] font-semibold text-warn">
          {waitingCount === 1 ? '1 exercício seu ainda não subiu' : `${waitingCount} exercícios seus ainda não subiram`} pro servidor. Ficam salvos no celular e
          sobem sozinhos: só não apague o app nem saia da conta.
        </p>
      )}
      {rejected !== null && (
        <div className="mx-auto w-full max-w-md px-5 pt-3">
          <ErrorNote>Uma série não foi aceita pelo servidor: {messageFor(rejected)}</ErrorNote>
        </div>
      )}
      <Today day={day} date={date} groupId={groupId} requestCount={requests?.length ?? 0} />
    </>
  )
}

type DayRouteName = Extract<Route, { name: 'day' | 'fix' }>

function DayRoute(props: { route: DayRouteName; day: Day; today: string }) {
  return (
    <Suspense fallback={<ScreenSkeleton route={props.route} />}>
      <DayScreen {...props} />
    </Suspense>
  )
}

function DayScreen({ route, day, today }: { route: DayRouteName; day: Day; today: string }) {
  if (route.name === 'day') return <PastDay day={day} date={route.date} today={today} userId={route.userId} />
  // The admin is the only one who can open someone else's sets; Log checks the person is in the group.
  const userId = day.isAdmin ? route.userId : undefined
  return (
    <Log
      key={`${route.exerciseId}/${userId ?? ''}`}
      day={day}
      exerciseId={route.exerciseId}
      userId={userId}
      past={{ backHref: dayHref(route.date, route.userId), date: route.date }}
    />
  )
}

/** A day other than today, to fix sets in it. Needs signal: past days are not kept on the phone. */
function OtherDay({ route, groupId, today, connected }: { route: DayRouteName; groupId: Id<'groups'>; today: string; connected: boolean }) {
  const fresh = useQuery(api.workouts.forDate, connected ? { groupId, date: route.date } : 'skip')
  const pending = usePendingSets()
  if (fresh === undefined) {
    return (
      <Screen>
        <BackLink href="#/perfil" label="Voltar para o perfil" />
        <Loading className="m-auto text-sm text-muted">Carregando o dia…</Loading>
      </Screen>
    )
  }
  if (fresh === null) {
    return (
      <Screen>
        <BackLink href="#/perfil" label="Voltar para o perfil" />
        <ErrorNote>Você não está mais neste grupo.</ErrorNote>
      </Screen>
    )
  }
  return <DayRoute route={route} day={withPending(fresh, pending)} today={today} />
}
