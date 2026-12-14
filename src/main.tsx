import { ConvexAuthProvider } from '@convex-dev/auth/react'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { api } from '../convex/_generated/api'
import App from './App.tsx'
import './index.css'
import { convex } from './lib/convex'
import Later from './lib/Later'
import { whenIdle } from './lib/lazy'
import { prefetchLinksOnIntent } from './lib/linkPrefetch'
import { keepDocumentPinned } from './lib/viewport'

// The service worker precaches every chunk (~430 KB). Registering it only after
// load keeps that download from competing with the first visit's own requests.
function registerWorker() {
  import('virtual:pwa-register').then(
    ({ registerSW }) => {
      registerSW({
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
    },
    // The chunk didn't arrive (usually no signal): try again when the connection is back.
    () => window.addEventListener('online', registerWorker, { once: true }),
  )
}
whenIdle(registerWorker)

keepDocumentPinned()
prefetchLinksOnIntent()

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
      <Later />
    </ConvexAuthProvider>
  </StrictMode>,
)
