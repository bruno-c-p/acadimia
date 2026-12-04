import { useAuthActions } from '@convex-dev/auth/react'
import { useConvexAuth, useQuery } from 'convex/react'
import { useEffect } from 'react'
import { api } from '../convex/_generated/api'
import type { Id } from '../convex/_generated/dataModel'
import { todayKey } from './lib/date'
import { useSelectedGroup } from './lib/group'
import { clearDrafts } from './lib/drafts'
import { parkOutbox, pauseOutbox, setOutboxOwner } from './lib/outbox'
import { useRoute } from './lib/router'
import { clearSnapshot, loadSnapshot } from './lib/snapshot'
import GroupGate from './screens/GroupGate'
import SignIn from './screens/SignIn'
import Home from './screens/Home'
import Waiting from './screens/Waiting'
import { ScreenSkeleton } from './screens/Skeletons'

export default function App() {
  const { isLoading, isAuthenticated } = useConvexAuth()
  const { signOut } = useAuthActions()
  const groups = useQuery(api.groups.mine, isAuthenticated ? {} : 'skip')
  const waiting = useQuery(api.groups.waiting, isAuthenticated ? {} : 'skip')
  const selected = useSelectedGroup()
  const route = useRoute()

  // Sets still on the phone go out only once the server says who is signed in,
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
