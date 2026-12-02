import type { CSSProperties, ReactNode } from 'react'

/**
 * Skeletons take the exact size of what they stand in for: a text placeholder
 * renders sample text in the same font, made transparent, so its box is the
 * real line height and a typical width. Nothing moves when the data arrives.
 */

const PULSE = 'animate-pulse motion-reduce:animate-none'

/** Placeholder for a run of text; give it the same font classes as the real text (or put it inside them). */
export function TextBone({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <span aria-hidden="true" className={`inline-block max-w-full self-start truncate rounded-md bg-surface-2 align-top text-transparent select-none ${PULSE} ${className}`}>
      {children}
    </span>
  )
}

/** Placeholder block; size and round it with classes. */
export function Bone({ className = '', style }: { className?: string; style?: CSSProperties }) {
  return <span aria-hidden="true" style={style} className={`block bg-surface-2 ${PULSE} ${className}`} />
}

/** Wraps a skeleton so screen readers hear "Carregando…" once instead of nothing. */
export function Loading({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div role="status" aria-busy="true" className={className}>
      <span className="sr-only">Carregando…</span>
      {children}
    </div>
  )
}
