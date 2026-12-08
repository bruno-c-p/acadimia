import { ConvexAuthProvider } from '@convex-dev/auth/react'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import { api } from '../convex/_generated/api'
import App from './App.tsx'
import './index.css'
import { convex } from './lib/convex'
import PullToRefresh from './lib/PullToRefresh'
import UpdateBanner from './lib/UpdateBanner'
import { keepDocumentPinned } from './lib/viewport'

// Reload as soon as a new deploy's service worker takes over, and check for one
// every 30 minutes and whenever the app comes back to the foreground, so an
// installed PWA doesn't keep serving the old build.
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

// #root holds the skeleton written into index.html at build time, shown while
// this file downloaded. The app's first render replaces it.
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
      <PullToRefresh />
    </ConvexAuthProvider>
  </StrictMode>,
)
