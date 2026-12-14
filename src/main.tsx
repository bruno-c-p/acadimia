import { ConvexAuthProvider } from '@convex-dev/auth/react'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import { api } from '../convex/_generated/api'
import App from './App.tsx'
import './index.css'
import { convex } from './lib/convex'
import PullToRefresh from './lib/PullToRefresh'
import RecordToast from './lib/RecordToast'
import UpdateBanner from './lib/UpdateBanner'
import { keepDocumentPinned } from './lib/viewport'
import { keepFocus } from './lib/focus'

const updateSW = registerSW({
  immediate: true,
  onRegisteredSW(_url, registration) {
    if (!registration) return
    const check = () => void registration.update()
    setInterval(check, 30 * 60 * 1000)
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') check()
    })
  },
})
void updateSW

keepDocumentPinned()
keepFocus()

const root = document.getElementById('root')!
root.textContent = ''
root.removeAttribute('data-shell')
createRoot(root).render(
  <StrictMode>
    <ConvexAuthProvider
      client={convex}
      api={{
        refreshSession: api.auth.refreshSession,
        signOut: api.auth.signOut,
        isAuthenticated: api.auth.isAuthenticated,
      }}
    >
      <App />
      <UpdateBanner />
      <RecordToast />
      <PullToRefresh />
    </ConvexAuthProvider>
  </StrictMode>,
)
