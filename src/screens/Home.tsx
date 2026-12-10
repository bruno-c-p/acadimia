import { useQuery } from 'convex/react'
import { Suspense, useEffect, useMemo } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { longDate, todayKey } from '../lib/date'
import { messageFor } from '../lib/errors'
import { flushOutbox, usePendingSets, useRejectedSave } from '../lib/outbox'
import { dayHref, useRoute, type Route } from '../lib/router'
import { withPending, type Day } from '../lib/score'
import { loadSnapshot, saveSnapshot, useOnline } from '../lib/snapshot'
import { BackLink, ErrorNote, Screen, TextButton } from '../lib/ui'
import { LogSkeleton, PastDayScreenSkeleton, ScreenSkeleton } from './Skeletons'
import Today from './Today'
import { lazyScreen, preloadWhenIdle } from '../lib/lazy'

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
const loadExercise = () => import('./Exercise')
const Exercise = lazyScreen(loadExercise)

type Props = {
  groupId: Id<'groups'>
  groups?: { groupId: Id<'groups'>; name: string }[]
  waiting?: { groupId: Id<'groups'>; name: string }[]
  onSignOut: () => void
  connected: boolean
}

export default function Home({ groupId, groups, waiting, onSignOut, connected }: Props) {
  const route = useRoute()
  const date = todayKey()
  const fresh = useQuery(api.workouts.forDate, connected ? { groupId, date } : 'skip')
  const online = useOnline()
  const saved = useMemo(() => {
    const snapshot = loadSnapshot(date)
    return snapshot !== null && snapshot.groupId === groupId ? snapshot.day : undefined
  }, [groupId, date])
  const live = fresh === undefined ? saved : fresh
  const requests = useQuery(api.groups.requests, connected && live?.isAdmin ? { groupId } : 'skip')
  const lastLoads = useQuery(api.sets.lastLoads, connected ? { groupId, date } : 'skip')
  const records = useQuery(api.history.records, connected ? { groupId, date } : 'skip')

  useEffect(() => {
    if (fresh != null) saveSnapshot({ groupId, date, day: fresh })
  }, [fresh, groupId, date])
  const pending = usePendingSets()
  const rejected = useRejectedSave()

  useEffect(() => {
    flushOutbox()
    preloadWhenIdle(loadLog, loadRanking, loadProfile, loadPastDay, loadAdmin, loadInvite, loadExercise)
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
    return route.date === date ? <DayRoute route={route} day={day} today={date} groupId={groupId} /> : <OtherDay route={route} groupId={groupId} today={date} connected={connected} current={day} />
  }
  if (route.name === 'log') {
    return (
      <Suspense fallback={<ScreenSkeleton route={route} />}>
        <Log key={route.exerciseId} day={day} exerciseId={route.exerciseId} lastLoad={lastLoads?.find((load) => load.exerciseId === route.exerciseId)}
          record={records?.find((record) => record.exerciseId === route.exerciseId)}
        />
      </Suspense>
    )
  }
  if (route.name === 'exercise') {
    return (
      <Suspense fallback={<ScreenSkeleton route={route} />}>
        <Exercise groupId={groupId} name={route.exercise} today={date} />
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
        <Admin key={route.date ?? ''} groupId={groupId} initialDate={route.date} />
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

function DayRoute(props: { route: DayRouteName; day: Day; today: string; groupId: Id<'groups'> }) {
  return (
    <Suspense fallback={<ScreenSkeleton route={props.route} />}>
      <DayScreen {...props} />
    </Suspense>
  )
}

function DayScreen({ route, day, today, groupId }: { route: DayRouteName; day: Day; today: string; groupId: Id<'groups'> }) {
  if (route.name === 'day') return <PastDay day={day} date={route.date} today={today} userId={route.userId} groupId={groupId} />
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

function OtherDay({ route, groupId, today, connected, current }: { route: DayRouteName; groupId: Id<'groups'>; today: string; connected: boolean; current: Day }) {
  const fresh = useQuery(api.workouts.forDate, connected ? { groupId, date: route.date } : 'skip')
  const pending = usePendingSets()
  if (fresh === undefined) {
    if (route.name === 'fix') return <LogSkeleton href={dayHref(route.date, route.userId)} />
    return <PastDayScreenSkeleton group={current.group.name} date={longDate(route.date)} people={current.isAdmin ? current.members.length : 0} />
  }
  if (fresh === null) {
    return (
      <Screen>
        <BackLink href="#/perfil" label="Voltar para o perfil" />
        <ErrorNote>Você não está mais neste grupo.</ErrorNote>
      </Screen>
    )
  }
  return <DayRoute route={route} day={withPending(fresh, pending)} today={today} groupId={groupId} />
}
