import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react'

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
      className={`flex h-14 w-full items-center justify-center rounded-2xl bg-lime font-display text-[22px] font-bold tracking-[0.03em] text-ink uppercase disabled:cursor-not-allowed disabled:bg-surface-2 disabled:text-muted ${className}`}
    />
  )
}

export function TextButton({ className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={`flex h-12 w-full items-center justify-center text-[15px] font-semibold text-lime disabled:text-muted ${className}`}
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
