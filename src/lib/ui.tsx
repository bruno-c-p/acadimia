import { Fragment, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react'
import { back } from './router'

export function Screen({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto flex min-h-full w-full max-w-md flex-col px-5 pt-[max(3rem,env(safe-area-inset-top))] pb-[max(1.75rem,env(safe-area-inset-bottom))]">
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

export function Eyebrow({ children }: { children: ReactNode }) {
  return <span className="text-xs font-semibold tracking-[0.08em] text-muted uppercase">{children}</span>
}

export function Title({ className = 'text-[44px]', children }: { className?: string; children: ReactNode }) {
  return <h1 className={`m-0 font-display leading-none font-bold uppercase ${className}`}>{children}</h1>
}

// Trechos separados por " · " que só quebram linha entre um trecho e outro, nunca no meio ("2.328 kg" não vira "2.328 / kg").
export function Parts({ items }: { items: ReactNode[] }) {
  return (
    <>
      {items.map((item, i) => (
        <Fragment key={i}>
          {i > 0 && ' · '}
          <span className="whitespace-nowrap">{item}</span>
        </Fragment>
      ))}
    </>
  )
}

// fit: o título encolhe até caber numa linha ao lado dos botões em celulares estreitos (360px ou menos).
export function Heading({ eyebrow, title, fit = false, children }: { eyebrow: ReactNode; title: ReactNode; fit?: boolean; children?: ReactNode }) {
  const heading = (
    <div className="flex min-w-0 flex-col gap-0.5">
      <Eyebrow>{eyebrow}</Eyebrow>
      <Title className={fit ? 'text-[min(44px,calc((100vw-150px)*0.194))]' : undefined}>{title}</Title>
    </div>
  )
  if (children === undefined) return heading
  return (
    <div className="flex items-end justify-between gap-3">
      {heading}
      {children}
    </div>
  )
}

export function Notice({ className = 'mt-5', children }: { className?: string; children: ReactNode }) {
  return <p className={`rounded-2xl border border-dashed border-line-strong p-4 text-sm leading-[1.45] text-muted ${className}`}>{children}</p>
}

export function PrimaryButton({ className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={`press flex h-14 w-full items-center justify-center rounded-2xl bg-lime font-display text-[22px] font-bold tracking-[0.03em] text-ink uppercase disabled:cursor-not-allowed disabled:bg-surface-2 disabled:text-muted ${className}`}
    />
  )
}

export function TextButton({ className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={`press flex h-12 w-full items-center justify-center text-[15px] font-semibold text-lime disabled:text-muted ${className}`}
    />
  )
}

export function Field({
  label,
  hint,
  id,
  className = '',
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: ReactNode; id: string }) {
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
    <nav
      aria-label="Principal"
      className="sticky bottom-0 -mx-5 mt-auto grid auto-cols-fr grid-flow-col gap-1 border-t border-line bg-surface px-3 pt-2 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
    >
      {tabs.map((tab) => (
        <a
          key={tab.id}
          href={tab.href}
          aria-current={tab.id === current ? 'page' : undefined}
          className={`press flex h-12 flex-col items-center justify-center gap-[3px] text-xs font-semibold no-underline ${tab.id === current ? 'text-lime' : 'text-muted'}`}
        >
          <Icon d={TAB_ICONS[tab.id]} size={22} />
          {tab.label}
        </a>
      ))}
    </nav>
  )
}

export function TabScreen({ current, isAdmin, solo = false, children }: { current: Tab; isAdmin: boolean; solo?: boolean; children: ReactNode }) {
  return (
    <div className="mx-auto flex min-h-full w-full max-w-md flex-col px-5 pt-[max(3rem,env(safe-area-inset-top))]">
      <div className="pb-6">{children}</div>
      <TabBar current={current} isAdmin={isAdmin} solo={solo} />
    </div>
  )
}

export function BackLink({ href, label, anywhere = false }: { href: string; label: string; anywhere?: boolean }) {
  return (
    <a
      href={href}
      aria-label={label}
      onClick={(event) => {
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
        event.preventDefault()
        back(href, anywhere)
      }}
      className="press -ml-2 flex h-11 w-11 items-center justify-center text-chalk no-underline">
      <Icon d="M15 5l-7 7 7 7" size={24} />
    </a>
  )
}

export function SectionLabel({ children }: { children: ReactNode }) {
  return <h2 className="m-0 text-xs font-semibold tracking-[0.08em] text-muted uppercase">{children}</h2>
}
