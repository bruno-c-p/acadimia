import { useState, type ButtonHTMLAttributes, type CSSProperties, type InputHTMLAttributes, type ReactNode } from 'react'

/** Full-height phone column every screen sits in. */
export function Screen({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto flex min-h-full w-full max-w-md flex-col px-5 pt-[max(3rem,env(safe-area-inset-top))] pb-[max(1.75rem,env(safe-area-inset-bottom))]">
      {children}
    </div>
  )
}

export function Eyebrow({ children }: { children: ReactNode }) {
  return <span className="text-xs font-semibold tracking-[0.08em] text-muted uppercase">{children}</span>
}

export function Title({ children }: { children: ReactNode }) {
  return <h1 className="m-0 font-display text-[44px] leading-none font-bold uppercase">{children}</h1>
}

export function PrimaryButton({ className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={`pressable fade-fill flex h-14 w-full items-center justify-center rounded-2xl bg-lime font-display text-[22px] font-bold tracking-[0.03em] text-ink uppercase disabled:cursor-not-allowed disabled:bg-surface-2 disabled:text-muted ${className}`}
    />
  )
}

export function TextButton({ className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={`pressable flex h-12 w-full items-center justify-center text-[15px] font-semibold text-lime disabled:text-muted ${className}`}
    />
  )
}

export function Field({
  label,
  hint,
  id,
  className = '',
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; id: string }) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-xs font-semibold tracking-[0.08em] text-muted uppercase">
        {label}
      </label>
      <input
        id={id}
        {...props}
        className={`h-14 rounded-2xl border border-line-strong bg-surface px-[18px] text-base text-chalk outline-none focus:border-2 focus:border-lime ${className}`}
      />
      {hint !== undefined && <span className="text-xs text-muted">{hint}</span>}
    </div>
  )
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="m-0 text-center text-[13px] font-semibold text-warn">
      {children}
    </p>
  )
}

/**
 * Opens a row for a message instead of popping it in, and keeps showing the
 * last message while the row closes. `gap` is the parent's flex gap in px,
 * cancelled while closed so the layout matches having no row at all.
 */
export function Reveal({ children, gap = 0 }: { children: ReactNode; gap?: number }) {
  const open = children !== null && children !== undefined && children !== false
  // `opens` keys the body, so each opening mounts it fresh and an alert inside is announced again.
  const [last, setLast] = useState({ open, children, opens: 0 })
  if (open !== last.open || (open && children !== last.children)) {
    setLast({ open, children: open ? children : last.children, opens: open && !last.open ? last.opens + 1 : last.opens })
  }
  return (
    <div className="reveal" data-open={open} inert={!open} style={{ '--reveal-gap': `${gap}px` } as CSSProperties}>
      <div>
        <div key={last.opens} className="reveal-body" data-enter={last.opens > 0}>
          {open ? children : last.children}
        </div>
      </div>
    </div>
  )
}

const TAB_ICONS = {
  today: 'M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12',
  ranking: 'M4 20V11h5v9M9 20V5h6v15M15 20v-6h5v6M3 20h18',
  admin: 'M5 5h14v15H5zM9 3v4M15 3v4M9 12h6M9 16h4',
}

/** Bottom navigation. The "Montar" tab only exists for the group's admin. */
export function TabBar({ current, isAdmin }: { current: 'today' | 'ranking' | 'admin'; isAdmin: boolean }) {
  const tabs = [
    { id: 'today' as const, href: '#/', label: 'Hoje' },
    { id: 'ranking' as const, href: '#/ranking', label: 'Ranking' },
    ...(isAdmin ? [{ id: 'admin' as const, href: '#/montar', label: 'Montar' }] : []),
  ]
  return (
    <nav
      aria-label="Principal"
      className="sticky bottom-0 -mx-5 mt-auto grid auto-cols-fr grid-flow-col gap-1 border-t border-line bg-surface px-3 pt-2 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
    >
      {tabs.map((tab) => (
        <a
          key={tab.id}
          href={tab.href}
          aria-current={tab.id === current ? 'page' : undefined}
          className={`pressable flex h-12 flex-col items-center justify-center gap-[3px] text-xs font-semibold no-underline ${tab.id === current ? 'text-lime' : 'text-muted'}`}
        >
          <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d={TAB_ICONS[tab.id]} />
          </svg>
          {tab.label}
        </a>
      ))}
    </nav>
  )
}

/** Screen with the tab bar pinned to the bottom. */
export function TabScreen({ current, isAdmin, children }: { current: 'today' | 'ranking' | 'admin'; isAdmin: boolean; children: ReactNode }) {
  return (
    <div className="mx-auto flex min-h-full w-full max-w-md flex-col px-5 pt-[max(3rem,env(safe-area-inset-top))]">
      <div className="pb-6">{children}</div>
      <TabBar current={current} isAdmin={isAdmin} />
    </div>
  )
}

export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <a href={href} aria-label={label} className="pressable -ml-2 flex h-11 w-11 items-center justify-center text-chalk no-underline">
      <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M15 5l-7 7 7 7" />
      </svg>
    </a>
  )
}

export function SectionLabel({ children }: { children: ReactNode }) {
  return <h2 className="m-0 text-xs font-semibold tracking-[0.08em] text-muted uppercase">{children}</h2>
}

/** A row of toggle buttons with one pill that slides to the selected option. */
export function Segmented<T extends string | number>({
  label,
  options,
  value,
  onChange,
  gap,
  pad = 0,
  className = '',
  pillClassName,
  optionClassName,
}: {
  label: string
  options: { value: T; label: ReactNode }[]
  value: T
  onChange: (value: T) => void
  gap: number
  pad?: number
  className?: string
  pillClassName: string
  optionClassName: (selected: boolean) => string
}) {
  const index = options.findIndex((option) => option.value === value)
  const style = { '--count': options.length, '--index': index, '--gap': `${gap}px`, '--pad': `${pad}px` } as CSSProperties
  return (
    <div role="group" aria-label={label} className={`segmented ${className}`} style={style}>
      <span aria-hidden="true" className={`segmented-pill ${pillClassName}`} />
      {options.map((option) => (
        <button key={option.value} type="button" aria-pressed={option.value === value} onClick={() => onChange(option.value)} className={optionClassName(option.value === value)}>
          {option.label}
        </button>
      ))}
    </div>
  )
}
