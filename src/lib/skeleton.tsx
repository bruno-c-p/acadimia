import type { CSSProperties, ReactNode } from 'react'

export const PULSE = 'animate-pulse motion-reduce:animate-none'

export function TextBone({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <span aria-hidden="true" className={`inline-block max-w-full self-start truncate rounded-md bg-surface-2 align-top text-transparent select-none ${PULSE} ${className}`}>
      {children}
    </span>
  )
}

export function Bone({ className = '', style }: { className?: string; style?: CSSProperties }) {
  return <span aria-hidden="true" style={style} className={`block bg-surface-2 ${PULSE} ${className}`} />
}

export function Loading({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div role="status" aria-busy="true" className={className}>
      <span className="sr-only">Carregando…</span>
      {children}
    </div>
  )
}
