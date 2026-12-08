import { ConvexReactClient } from 'convex/react'
import type { FunctionArgs, FunctionReference } from 'convex/server'

export const convex = new ConvexReactClient(import.meta.env.VITE_CONVEX_URL as string)

export function prefetch<Q extends FunctionReference<'query'>>(query: Q, args: FunctionArgs<Q>): () => void {
  return convex.watchQuery(query, args).onUpdate(() => {})
}
