import { ConvexReactClient } from 'convex/react'
import type { FunctionArgs, FunctionReference } from 'convex/server'

declare global {
  interface Window {
    __acadimiaSocket?: WebSocket
  }
}

function EarlyWebSocket(url: string | URL): WebSocket {
  const early = window.__acadimiaSocket
  window.__acadimiaSocket = undefined
  if (early !== undefined && early.url === String(url) && early.readyState <= WebSocket.OPEN) {
    if (early.readyState === WebSocket.OPEN) {
      const open = () => early.onopen?.(new Event('open'))
      authReady.then(open, open)
    }
    return early
  }
  early?.close()
  return new WebSocket(url)
}

let markAuthReady = () => {}
const authReady = new Promise<void>((resolve) => {
  markAuthReady = resolve
  setTimeout(resolve, 1000)
})

class Client extends ConvexReactClient {
  setAuth(...args: Parameters<ConvexReactClient['setAuth']>) {
    super.setAuth(...args)
    markAuthReady()
  }
  clearAuth() {
    super.clearAuth()
    markAuthReady()
  }
}

export const convex = new Client(import.meta.env.VITE_CONVEX_URL as string, {
  webSocketConstructor: EarlyWebSocket as unknown as typeof WebSocket,
})

export function prefetch<Q extends FunctionReference<'query'>>(query: Q, args: FunctionArgs<Q>): () => void {
  return convex.watchQuery(query, args).onUpdate(() => {})
}
