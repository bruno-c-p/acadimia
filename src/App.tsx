import { useAuthActions } from '@convex-dev/auth/react'
import { useConvexAuth, useQuery } from 'convex/react'
import { api } from '../convex/_generated/api'
import { Screen } from './lib/ui'
import GroupGate from './screens/GroupGate'
import SignIn from './screens/SignIn'
import Home from './screens/Home'

export default function App() {
  const { isLoading, isAuthenticated } = useConvexAuth()
  const { signOut } = useAuthActions()
  const groups = useQuery(api.groups.mine, isAuthenticated ? {} : 'skip')

  if (isLoading) return <Loading />
  if (!isAuthenticated) return <SignIn />
  if (groups === undefined) return <Loading />

  const onSignOut = () => void signOut()
  // One group per person for now: the first one they joined.
  if (groups.length === 0) return <GroupGate onSignOut={onSignOut} />
  return <Home groupId={groups[0].groupId} onSignOut={onSignOut} />
}

function Loading() {
  return (
    <Screen>
      <p className="m-auto text-sm text-muted">Carregando…</p>
    </Screen>
  )
}
