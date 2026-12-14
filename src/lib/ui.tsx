import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react'

// Every screen is built from the pieces below and the tokens in index.css.

export function Screen({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto flex min-h-full w-full max-w-md flex-col px-4 pt-[max(2rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      {children}
    </div>
  )
}

export function Icon({ d, size = 20, label, strokeWidth = 2, className, children }: { d?: string; size?: number; label?: string; strokeWidth?: number; className?: string; children?: ReactNode }) {
  return (
    <svg
      {...(label === undefined ? { 'aria-hidden': true } : { role: 'img', 'aria-label': label })}
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {d !== undefined && <path d={d} />}
      {children}
    </svg>
  )
}

export const CHEVRON = 'M9 5l7 7-7 7'
export const BACK = 'M15 5l-7 7 7 7'

/** The one line at the top of a screen: optional back button, the title, optional actions. */
export function Header({ title, back, children }: { title: ReactNode; back?: ReactNode; children?: ReactNode }) {
  return (
    <header className="flex min-h-12 items-center gap-2">
      {back}
      <h1 className="m-0 min-w-0 flex-1 font-display text-xl font-bold break-words uppercase">{title}</h1>
      {children !== undefined && <div className="flex shrink-0 items-center gap-2">{children}</div>}
    </header>
  )
}

export function Section({ title, aside, className = 'mt-8', children }: { title: ReactNode; aside?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section className={className}>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <SectionLabel>{title}</SectionLabel>
        {aside !== undefined && <span className="text-xs text-muted">{aside}</span>}
      </div>
      {children}
    </section>
  )
}

export function SectionLabel({ children }: { children: ReactNode }) {
  return <h2 className="m-0 text-xs font-semibold tracking-label text-muted uppercase">{children}</h2>
}

/** Rows share one surface, split by hairlines of the background. */
export const LIST = 'm-0 flex list-none flex-col divide-y divide-ink overflow-hidden rounded-lg bg-surface p-0'
export const ROW = 'flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left text-chalk no-underline'

export function RowText({ title, meta }: { title: ReactNode; meta?: ReactNode }) {
  return (
    <span className="flex min-w-0 flex-1 flex-col">
      <span className="truncate text-base font-semibold">{title}</span>
      {meta !== undefined && <span className="truncate text-xs text-muted">{meta}</span>}
    </span>
  )
}

export function Notice({ className = 'mt-6', children }: { className?: string; children: ReactNode }) {
  return <p className={`m-0 rounded-lg bg-surface p-4 text-sm text-muted ${className}`}>{children}</p>
}

export const PRIMARY = 'press flex h-14 w-full items-center justify-center rounded-lg bg-lime font-display text-lg font-bold tracking-wide text-ink uppercase no-underline disabled:cursor-not-allowed disabled:bg-surface disabled:text-muted'
export const SECONDARY = 'press flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-surface text-base font-semibold text-chalk no-underline disabled:text-muted'
export const ROUND = 'press flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface text-chalk no-underline'

export function PrimaryButton({ className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button {...props} className={`${PRIMARY} ${className}`} />
}

export function SecondaryButton({ className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button {...props} className={`${SECONDARY} ${className}`} />
}

const TONES = { lime: 'text-lime', muted: 'text-muted', chalk: 'text-chalk' }

export function TextButton({ className = '', tone = 'lime', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: keyof typeof TONES }) {
  return <button {...props} className={`press flex h-12 w-full items-center justify-center text-base font-semibold disabled:text-muted ${TONES[tone]} ${className}`} />
}

export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  on = 'ink',
}: {
  label: string
  options: { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
  on?: 'ink' | 'surface'
}) {
  return (
    <div role="group" aria-label={label} className={`grid gap-1 rounded-lg p-1 ${options.length > 3 ? 'grid-cols-2' : 'auto-cols-fr grid-flow-col'} ${on === 'ink' ? 'bg-surface' : 'bg-ink'}`}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={`h-10 truncate rounded-lg px-2 text-sm font-semibold transition-colors duration-150 ${option.value === value ? 'bg-chalk text-ink' : 'text-muted'}`}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

export const INPUT = 'h-14 w-full rounded-lg border-2 border-transparent bg-surface px-4 text-base text-chalk outline-none focus:border-lime'

export function Field({
  label,
  hint,
  id,
  className = '',
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: ReactNode; id: string }) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-xs font-semibold tracking-label text-muted uppercase">
        {label}
      </label>
      <input id={id} {...props} className={`${INPUT} ${className}`} />
      {hint !== undefined && <span className="text-sm text-muted">{hint}</span>}
    </div>
  )
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="m-0 text-center text-sm font-semibold text-chalk">
      {children}
    </p>
  )
}

const TAB_ICONS = {
  today: 'M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12',
  ranking: 'M4 20V11h5v9M9 20V5h6v15M15 20v-6h5v6M3 20h18',
  admin: 'M5 5h14v15H5zM9 3v4M15 3v4M9 12h6M9 16h4',
  profile: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1',
}

type Tab = 'today' | 'ranking' | 'admin' | 'profile'

function TabBar({ current, isAdmin, solo }: { current: Tab; isAdmin: boolean; solo: boolean }) {
  const tabs = [
    { id: 'today' as const, href: '#/', label: 'Hoje' },
    ...(solo ? [] : [{ id: 'ranking' as const, href: '#/ranking', label: 'Ranking' }]),
    ...(isAdmin ? [{ id: 'admin' as const, href: '#/montar', label: 'Montar' }] : []),
    { id: 'profile' as const, href: '#/perfil', label: 'Perfil' },
  ]
  return (
    <nav aria-label="Principal" className="sticky bottom-0 w-full border-t border-surface bg-ink">
      <div className="mx-auto grid max-w-md auto-cols-fr grid-flow-col gap-1 px-2 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {tabs.map((tab) => (
          <a
            key={tab.id}
            href={tab.href}
            aria-current={tab.id === current ? 'page' : undefined}
            className={`press flex h-12 flex-col items-center justify-center gap-1 text-xs font-semibold no-underline ${tab.id === current ? 'text-lime' : 'text-muted'}`}
          >
            <Icon d={TAB_ICONS[tab.id]} size={22} />
            {tab.label}
          </a>
        ))}
      </div>
    </nav>
  )
}

export function TabScreen({ current, isAdmin, solo = false, children }: { current: Tab; isAdmin: boolean; solo?: boolean; children: ReactNode }) {
  return (
    <div className="flex min-h-full flex-col">
      <div className="mx-auto w-full max-w-md flex-1 px-4 pt-[max(2rem,env(safe-area-inset-top))] pb-8">{children}</div>
      <TabBar current={current} isAdmin={isAdmin} solo={solo} />
    </div>
  )
}

export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <a href={href} aria-label={label} className="press -ml-3 flex h-11 w-11 shrink-0 items-center justify-center text-chalk no-underline">
      <Icon d={BACK} size={24} />
    </a>
  )
}

export function BackButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} className="press -ml-3 flex h-11 w-11 shrink-0 items-center justify-center text-chalk">
      <Icon d={BACK} size={24} />
    </button>
  )
}
