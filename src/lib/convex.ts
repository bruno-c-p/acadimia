import { ConvexReactClient } from 'convex/react'
import type { FunctionArgs, FunctionReference } from 'convex/server'

declare global {
  interface Window {
    /** Opened by index.html before this code downloaded. */
    __acadimiaSocket?: WebSocket
  }
}

/**
 * Hands the Convex client the websocket index.html already opened, so the
 * connection is ready (or nearly) by the time the app runs: on a slow phone
 * network that is several round trips saved. Any later connection, or one
 * the page couldn't open, is a plain new WebSocket.
 */
function EarlyWebSocket(url: string | URL): WebSocket {
  const early = window.__acadimiaSocket
  window.__acadimiaSocket = undefined
  if (early !== undefined && early.url === String(url) && early.readyState <= WebSocket.OPEN) {
    if (early.readyState === WebSocket.OPEN) {
      // It opened before Convex set onopen, so replay the event. Wait until the
      // session is handed to the client (it then holds queries back until the
      // server has the token), as when a new socket opens a round trip later.
      // Without a session that never happens: go after a moment anyway.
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

/**
 * Subscribes to a query without rendering their results, so a screen that
 * asks for the same query and arguments later finds the answer already there.
 * Errors are ignored here: whoever reads the result handles them.
 * Returns the function that ends the subscription.
 */
export function prefetch<Q extends FunctionReference<'query'>>(query: Q, args: FunctionArgs<Q>): () => void {
  return convex.watchQuery(query, args).onUpdate(() => {})
}
