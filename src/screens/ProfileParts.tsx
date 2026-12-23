import type { ReactNode } from 'react'
import { monthGrid } from '../lib/calendar'
import { TextBone } from '../lib/skeleton'
import { Eyebrow, Icon } from '../lib/ui'

const WEEKDAYS = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom']

/** O nome da pessoa no lugar do título da tela. Nome comprido encolhe até caber ao lado do botão. */
export function NameHeading({ group, name, children }: { group: ReactNode; name: string | null; children: ReactNode }) {
  const letters = Math.max((name ?? 'Apelido').length, 1)
  return (
    <div className="flex items-end justify-between gap-3">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <Eyebrow>{group}</Eyebrow>
        <div className="flex h-11 items-center">
          <h1
            style={{ fontSize: `min(44px, calc((min(100vw, 28rem) - 96px) / ${(letters * 0.52).toFixed(2)}))` }}
            className="m-0 -my-1 truncate py-1 font-display leading-[1.1] font-bold uppercase"
          >
            {name ?? <TextBone>Apelido</TextBone>}
          </h1>
        </div>
      </div>
      {children}
    </div>
  )
}

// 478px é o resto da tela fora o calendário. Em tela baixa ele encolhe, pro dia tocado aparecer sem rolar.
const GRID_HEIGHT = 'clamp(232px, calc(100svh - 478px - max(3rem, env(safe-area-inset-top)) - max(1.25rem, env(safe-area-inset-bottom))), 296px)'

/** Cabe sempre na mesma altura, com 5 ou 6 semanas: trocar de mês não empurra o resto da tela. */
export function MonthGrid({ month, label, children }: { month: string; label?: string; children: (date: string, number: number) => ReactNode }) {
  const { blanks, dates, rows } = monthGrid(month)
  return (
    <>
      <div aria-hidden="true" className="mt-2.5 grid grid-cols-7 gap-1 text-center text-[11px] text-muted">
        {WEEKDAYS.map((name) => (
          <span key={name}>{name}</span>
        ))}
      </div>
      <div
        role={label === undefined ? undefined : 'group'}
        aria-label={label}
        style={{ height: GRID_HEIGHT, gridTemplateRows: `repeat(${Math.max(rows, 5)}, minmax(0, 1fr))` }}
        className="mt-1.5 grid grid-cols-7 gap-1"
      >
        {Array.from({ length: blanks }, (_, i) => (
          <span key={`blank-${i}`} />
        ))}
        {dates.map((date, i) => children(date, i + 1))}
      </div>
    </>
  )
}

export function RestDay({ number }: { number: number }) {
  return <span className="flex items-center justify-center text-[15px] font-semibold text-muted/75">{number}</span>
}

export function CalendarLegend({ solo }: { solo: boolean }) {
  return (
    <div className="mt-2.5 flex gap-4 text-xs text-muted">
      {solo ? (
        <LegendKey className="bg-lime">treinou</LegendKey>
      ) : (
        <>
          <LegendKey className="bg-lime">1º lugar</LegendKey>
          <LegendKey className="bg-line-strong">treinou</LegendKey>
        </>
      )}
      <LegendKey className="border border-dashed border-muted">faltou</LegendKey>
    </div>
  )
}

function LegendKey({ className, children }: { className: string; children: ReactNode }) {
  return (
    <span className="flex items-center gap-1.5">
      <span aria-hidden="true" className={`h-3 w-3 rounded-[4px] ${className}`} />
      {children}
    </span>
  )
}

export const PROFILE_ROW = 'flex h-12 w-full items-center gap-3 border-b border-line text-left text-chalk no-underline last:border-b-0'

export function ProfileRowContent({ title, detail }: { title: string; detail: ReactNode }) {
  return (
    <>
      <span className="text-[15px] font-semibold">{title}</span>
      <span className="min-w-0 flex-1 truncate text-right text-[13px] text-muted">{detail}</span>
      <Icon d="M9 5l7 7-7 7" size={16} className="shrink-0 text-muted" />
    </>
  )
}
