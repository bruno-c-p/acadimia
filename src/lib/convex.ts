import { ConvexReactClient } from 'convex/react'
import type { FunctionArgs, FunctionReference } from 'convex/server'

export const convex = new ConvexReactClient(import.meta.env.VITE_CONVEX_URL as string)

/**
 * Subscribes to a query without rendering their results, so a screen that
 * asks for the same query and arguments later finds the answer already there.
 * Errors are ignored here: whoever reads the result handles them.
 * Returns the function that ends the subscription.
 */
export function prefetch<Q extends FunctionReference<'query'>>(query: Q, args: FunctionArgs<Q>): () => void {
  return convex.watchQuery(query, args).onUpdate(() => {})
}
