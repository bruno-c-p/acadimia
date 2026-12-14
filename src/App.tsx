import { useAuthActions } from '@convex-dev/auth/react'
import { useConvexAuth, useQuery } from 'convex/react'
import { Suspense, useEffect } from 'react'
import { api } from '../convex/_generated/api'
import type { Id } from '../convex/_generated/dataModel'
import { todayKey } from './lib/date'
import { lastGroupId, useSelectedGroup } from './lib/group'
import { clearDrafts } from './lib/drafts'
import { parkOutbox, pauseOutbox, setOutboxOwner, useOutboxStalls } from './lib/outbox'
import { prefetch } from './lib/convex'
import { useRoute } from './lib/router'
import { clearSnapshot, loadSnapshot } from './lib/snapshot'
import { lazyScreen } from './lib/lazy'
import Home from './screens/Home'
import { ScreenSkeleton } from './screens/ScreenSkeleton'
import { loadGroupGate } from './screens/loaders'

const SignIn = lazyScreen(() => import('./screens/SignIn'))
const GroupGate = lazyScreen(loadGroupGate)
const Waiting = lazyScreen(() => import('./screens/Waiting'))

export default function App() {
  const route = useRoute()
  return (
    <Suspense fallback={<ScreenSkeleton route={route} />}>
      <Main />
    </Suspense>
  )
}

function Main() {
  const { isLoading, isAuthenticated } = useConvexAuth()
  const { signOut } = useAuthActions()
  const maybeSignedIn = isLoading || isAuthenticated
  const groups = useQuery(api.groups.mine, maybeSignedIn ? {} : 'skip')
  const waiting = useQuery(api.groups.waiting, maybeSignedIn ? {} : 'skip')
  const selected = useSelectedGroup()
  const route = useRoute()

  const guess = maybeSignedIn ? lastGroupId() : null
  useEffect(() => {
    if (guess === null) return
    const args = { groupId: guess as Id<'groups'>, date: todayKey() }
    const stops = [prefetch(api.workouts.forDate, args), prefetch(api.sets.lastLoads, args)]
    return () => stops.forEach((stop) => stop())
  }, [guess])

  const me = useQuery(api.users.me, isAuthenticated ? {} : 'skip')
  const stalls = useOutboxStalls()
  useEffect(() => {
    if (!isAuthenticated) {
      pauseOutbox()
      return
    }
    if (me == null) return
    if (stalls === 0) {
      setOutboxOwner(me)
      return
    }
    const timer = setTimeout(() => setOutboxOwner(me), Math.min(60_000, 5_000 * stalls))
    return () => clearTimeout(timer)
  }, [isAuthenticated, me, stalls])

  const signedOut = !isLoading && !isAuthenticated
  useEffect(() => {
    if (signedOut) clearSnapshot()
  }, [signedOut])

  const onSignOut = () => {
    clearSnapshot()
    clearDrafts()
    parkOutbox()
    void signOut()
  }

  if (signedOut) return <SignIn />
  if (isLoading || groups === undefined || waiting === undefined) {
    const saved = loadSnapshot(todayKey())
    if (saved === null) return <ScreenSkeleton route={route} />
    return <Home key={saved.groupId} groupId={saved.groupId as Id<'groups'>} onSignOut={onSignOut} connected={false} />
  }
  if (groups.length === 0 && waiting.length === 0) return <GroupGate onSignOut={onSignOut} />
  if (route.name === 'groups') return <GroupGate onSignOut={onSignOut} extra />
  if (groups.length === 0) return <Waiting requests={waiting} onSignOut={onSignOut} />
  const current = groups.find((group) => group.groupId === selected) ?? groups[0]
  return <Home key={current.groupId} groupId={current.groupId} groups={groups} waiting={waiting} onSignOut={onSignOut} connected />
}
