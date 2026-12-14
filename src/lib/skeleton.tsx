import type { CSSProperties, ReactNode } from 'react'

export const PULSE = 'animate-pulse motion-reduce:animate-none'

export function TextBone({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <span aria-hidden="true" className={`inline-block max-w-full self-start truncate rounded-sm bg-surface align-top text-transparent select-none ${PULSE} ${className}`}>
      {children}
    </span>
  )
}

export function Bone({ className = '', style }: { className?: string; style?: CSSProperties }) {
  return <span aria-hidden="true" style={style} className={`block bg-surface ${PULSE} ${className}`} />
}

export function Loading({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div role="status" aria-busy="true" className={className}>
      <span className="sr-only">Carregando…</span>
      {children}
    </div>
  )
}

// O lugar de um botão de ícone no topo.
export function IconBone() {
  return (
    <span className="flex h-11 w-11 items-center justify-center">
      <Bone className="h-6 w-6 rounded-full" />
    </span>
  )
}

// O bloco de destaque sem cor, do mesmo tamanho do de verdade.
export function HeroBone({ lead, title, caption }: { lead?: string; title: string; caption?: string }) {
  return (
    <div aria-hidden="true" className={`mt-4 flex items-center gap-4 rounded-lg bg-surface p-4 ${PULSE}`}>
      {lead !== undefined && <span className="invisible display-xl">{lead}</span>}
      <div className="invisible flex min-w-0 flex-col">
        <span className="display-lg">{title}</span>
        {caption !== undefined && <span className="text-sm">{caption}</span>}
      </div>
    </div>
  )
}
