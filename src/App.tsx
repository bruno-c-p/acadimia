import { useAuthActions } from '@convex-dev/auth/react'
import { useConvexAuth, useQuery } from 'convex/react'
import { Suspense, useEffect } from 'react'
import { api } from '../convex/_generated/api'
import type { Id } from '../convex/_generated/dataModel'
import { todayKey } from './lib/date'
import { lastGroupId, useSelectedGroup } from './lib/group'
import { clearDrafts } from './lib/drafts'
import { parkOutbox, pauseOutbox, setOutboxOwner } from './lib/outbox'
import { prefetch } from './lib/convex'
import { useRoute } from './lib/router'
import { clearSnapshot, loadSnapshot } from './lib/snapshot'
import { lazyScreen } from './lib/lazy'
import Home from './screens/Home'
import { ScreenSkeleton } from './screens/Skeletons'

// Screens for signing in and joining a group: someone already in a group never
// sees them, so they load on demand (passkey code included).
const SignIn = lazyScreen(() => import('./screens/SignIn'))
const GroupGate = lazyScreen(() => import('./screens/GroupGate'))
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
  // Subscribed while the saved session is still being confirmed too: the
  // client sends them right behind the token, so they come back with the
  // confirmation instead of one round trip after it. They are only used once
  // isAuthenticated is true, and Convex re-runs them under the confirmed session.
  const maybeSignedIn = isLoading || isAuthenticated
  const groups = useQuery(api.groups.mine, maybeSignedIn ? {} : 'skip')
  const waiting = useQuery(api.groups.waiting, maybeSignedIn ? {} : 'skip')
  const selected = useSelectedGroup()
  const route = useRoute()

  // Ask for today's workout in the group this phone showed last time right
  // away, together with the group list, instead of one round trip after it.
  // Home subscribes to the same query and gets the answer already there.
  // A guess that turns out wrong (left the group, other account) only costs a
  // query whose answer nobody reads.
  const guess = maybeSignedIn ? lastGroupId() : null
  useEffect(() => {
    if (guess === null) return
    const args = { groupId: guess as Id<'groups'>, date: todayKey() }
    const stops = [prefetch(api.workouts.forDate, args), prefetch(api.sets.lastLoads, args)]
    return () => stops.forEach((stop) => stop())
  }, [guess])

  // Sets still on the phone go out only once the server confirms who is signed in,
  // and only if it is the account that saved them (someone else may have signed in).
  const me = useQuery(api.users.me, isAuthenticated ? {} : 'skip')
  useEffect(() => {
    if (!isAuthenticated) pauseOutbox()
    else if (me != null) setOutboxOwner(me)
  }, [isAuthenticated, me])

  const onSignOut = () => {
    clearSnapshot()
    clearDrafts()
    parkOutbox()
    void signOut()
  }

  if (!isLoading && !isAuthenticated) return <SignIn />
  if (isLoading || groups === undefined || waiting === undefined) {
    // No answer from the server yet. With no signal it never comes, so open
    // on today's workout as this phone last saw it.
    const saved = loadSnapshot(todayKey())
    if (saved === null) return <ScreenSkeleton route={route} />
    return <Home key={saved.groupId} groupId={saved.groupId as Id<'groups'>} onSignOut={onSignOut} connected={false} />
  }
  if (groups.length === 0 && waiting.length === 0) return <GroupGate onSignOut={onSignOut} />
  // Already in a group, or waiting to get into one, and adding another.
  if (route.name === 'groups') return <GroupGate onSignOut={onSignOut} extra />
  if (groups.length === 0) return <Waiting requests={waiting} onSignOut={onSignOut} />
  // The group picked on this phone, or the first one they joined.
  const current = groups.find((group) => group.groupId === selected) ?? groups[0]
  return <Home key={current.groupId} groupId={current.groupId} groups={groups} waiting={waiting} onSignOut={onSignOut} connected />
}
