import { useAuthActions } from '@convex-dev/auth/react'
import { useConvexAuth, useQuery } from 'convex/react'
import { api } from '../convex/_generated/api'
import type { Id } from '../convex/_generated/dataModel'
import { todayKey } from './lib/date'
import { useSelectedGroup } from './lib/group'
import { useRoute } from './lib/router'
import { clearSnapshot, loadSnapshot } from './lib/snapshot'
import { Screen } from './lib/ui'
import GroupGate from './screens/GroupGate'
import SignIn from './screens/SignIn'
import Home from './screens/Home'
import Waiting from './screens/Waiting'

export default function App() {
  const { isLoading, isAuthenticated } = useConvexAuth()
  const { signOut } = useAuthActions()
  const groups = useQuery(api.groups.mine, isAuthenticated ? {} : 'skip')
  const waiting = useQuery(api.groups.waiting, isAuthenticated ? {} : 'skip')
  const selected = useSelectedGroup()
  const route = useRoute()

  const onSignOut = () => {
    clearSnapshot()
    void signOut()
  }

  if (!isLoading && !isAuthenticated) return <SignIn />
  if (isLoading || groups === undefined || waiting === undefined) {
    // No answer from the server yet. With no signal it never comes, so open
    // on today's workout as this phone last saw it.
    const saved = loadSnapshot(todayKey())
    if (saved === null) return <Loading />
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

function Loading() {
  return (
    <Screen>
      <p className="m-auto text-sm text-muted">Carregando…</p>
    </Screen>
  )
}
