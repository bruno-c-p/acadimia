import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react'
import { back } from './router'

type Tab = 'today' | 'ranking' | 'admin' | 'profile'

// Tela empilhada (tem voltar no topo). Com `current`, no notebook a coluna de abas continua à esquerda, com essa aba marcada.
export function Screen({ current, isAdmin = false, solo = false, children }: { current?: Tab; isAdmin?: boolean; solo?: boolean; children: ReactNode }) {
  return (
    <div className="mx-auto flex min-h-full w-full max-w-column flex-col px-4 pt-safe pb-safe">
      {children}
      {current !== undefined && <TabBar current={current} isAdmin={isAdmin} solo={solo} railOnly />}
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
export const CHECK = 'M5 12.5l4.5 4.5L19 7.5'

// Topo de toda tela: voltar (quando tem), o título e as ações, numa linha só.
export function Header({ title, back: backLink, children }: { title?: ReactNode; back?: ReactNode; children?: ReactNode }) {
  return (
    <header className="flex min-h-11 items-center gap-1">
      {backLink}
      {title !== undefined && <h1 className="min-w-0 flex-1 display-md break-words uppercase">{title}</h1>}
      {children !== undefined && <div className="-mr-3 flex shrink-0">{children}</div>}
    </header>
  )
}

const BACK = 'press -ml-3 flex h-11 w-11 shrink-0 items-center justify-center text-chalk'
const BACK_ICON = 'M15 5l-7 7 7 7'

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
      className={BACK}
    >
      <Icon d={BACK_ICON} size={24} />
    </a>
  )
}

// Voltar que não troca de endereço (um passo dentro da mesma tela).
export function BackButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className={BACK}>
      <Icon d={BACK_ICON} size={24} />
    </button>
  )
}

const ICON_BUTTON = 'press relative flex h-11 w-11 shrink-0 items-center justify-center'

// quiet: ação de apoio dentro de uma linha (subir, descer, remover), que não disputa com o conteúdo.
export function IconButton({ label, d, quiet = false, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; d: string; quiet?: boolean }) {
  return (
    <button type="button" {...props} aria-label={label} className={`${ICON_BUTTON} ${quiet ? 'text-muted disabled:text-surface' : 'text-chalk disabled:text-muted'}`}>
      <Icon d={d} />
    </button>
  )
}

export function IconLink({ label, d, href, children }: { label: string; d: string; href: string; children?: ReactNode }) {
  return (
    <a href={href} aria-label={label} className={`${ICON_BUTTON} text-chalk`}>
      <Icon d={d} />
      {children}
    </a>
  )
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <h2 className="mt-8 mb-1 display-sm text-muted uppercase">{children}</h2>
}

// Linha de lista: 56 de altura, fio embaixo. O que vai dentro é [posição ou estado] [nome] … [valor].
export const ROW_LINE = 'min-h-14 border-b border-surface'
export const ROW = `flex items-center gap-3 ${ROW_LINE}`
// Dentro da linha: a coluna da posição, o nome e o valor.
export const ROW_RANK = 'w-6 shrink-0 display-sm'
export const ROW_NAME = 'min-w-0 flex-1 text-base font-semibold'
export const ROW_VALUE = 'display-sm whitespace-nowrap tabular-nums'

// O bloco de lima: o ponto focal da tela. Só um por tela.
export function Hero({ lead, title, caption, quiet = false, className = '' }: { lead?: ReactNode; title: ReactNode; caption?: ReactNode; quiet?: boolean; className?: string }) {
  return (
    <div className={`flex items-center gap-4 rounded-lg p-4 ${quiet ? 'bg-surface text-chalk' : 'bg-lime text-ink'} ${className}`}>
      {lead !== undefined && <span className="display-xl">{lead}</span>}
      <div className="flex min-w-0 flex-col">
        <span className="display-lg tabular-nums">{title}</span>
        {caption !== undefined && <span className="text-sm">{caption}</span>}
      </div>
    </div>
  )
}

// Botão que ainda não dá pra apertar fica vazado (só o contorno), pra não parecer um campo.
const DISABLED = 'disabled:cursor-not-allowed disabled:border-surface disabled:bg-transparent disabled:text-muted'
const PRIMARY_BASE = `press flex h-14 items-center justify-center gap-2 rounded-md border-2 border-lime bg-lime px-4 display-sm text-ink uppercase ${DISABLED}`
export const PRIMARY = `${PRIMARY_BASE} w-full`

// Números lado a lado (treinos, seguidos, em 1º): o número em cima, o nome dele embaixo.
export function Stats({ items }: { items: { value: string; label: string }[] }) {
  return (
    <dl className="mt-4 grid auto-cols-fr grid-flow-col gap-2">
      {items.map((item) => (
        <div key={item.label} className="flex flex-col-reverse">
          <dt className="text-sm text-muted">{item.label}</dt>
          <dd className="display-md">{item.value}</dd>
        </div>
      ))}
    </dl>
  )
}

// grow: divide a linha com outro botão em vez de ocupar a largura toda.
export function PrimaryButton({ grow = false, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { grow?: boolean }) {
  return <button {...props} className={grow ? `${PRIMARY_BASE} min-w-0 flex-1` : PRIMARY} />
}

const SECONDARY_BASE = `press flex items-center justify-center gap-2 rounded-md border-2 border-surface bg-surface px-4 text-base font-semibold text-chalk ${DISABLED}`
const SECONDARY = `${SECONDARY_BASE} h-11`
export const SECONDARY_TALL = `${SECONDARY_BASE} h-14`

export function SecondaryButton({ className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" {...props} className={`${SECONDARY} ${className}`} />
}

// Ação forte que não é a principal da tela: giz preenchido.
export const STRONG = `press flex h-11 items-center justify-center rounded-md border-2 border-chalk bg-chalk px-4 text-base font-semibold text-ink ${DISABLED}`

const TEXT_BASE = 'press flex h-11 w-full items-center justify-center text-base font-semibold'
export const TEXT_ACTION = `${TEXT_BASE} text-chalk disabled:text-muted`

// quiet: a saída da tela (sair da conta, cancelar), que não deve chamar atenção.
export function TextButton({ quiet = false, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { quiet?: boolean }) {
  return <button {...props} className={quiet ? `${TEXT_BASE} text-muted` : TEXT_ACTION} />
}

// Um dia do seletor de dias: dia da semana em cima, número embaixo.
export const DAY = 'press flex h-14 flex-col items-center justify-center rounded-md'

// Ação pequena no fim de uma linha (recusar, cancelar pedido, fechar).
export const ROW_ACTION = 'press flex h-11 shrink-0 items-center px-3 text-base font-semibold text-muted'

const INPUT = 'h-14 w-full min-w-0 rounded-md border-2 border-surface bg-surface px-4 text-chalk outline-none focus:border-lime'

// code: campo de código (6 letras), grande e centralizado.
export function Field({
  label,
  note,
  id,
  code = false,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; note?: ReactNode; id: string; code?: boolean }) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm text-muted">
        {label}
      </label>
      <input id={id} {...props} className={`${INPUT} ${code ? 'text-center display-md uppercase' : 'text-base'}`} />
      {note !== undefined && <span className="text-sm text-muted">{note}</span>}
    </div>
  )
}

// Escolher um entre poucos: período do ranking, formato do card, número de séries.
export function Segmented<T extends string | number>({
  label,
  options,
  value,
  onChange,
  onInk = true,
}: {
  label: string
  options: { value: T; label: string; name?: string }[]
  value: T
  onChange: (value: T) => void
  onInk?: boolean
}) {
  return (
    <div role="group" aria-label={label} className={`grid auto-cols-fr grid-flow-col gap-1 rounded-md p-1 ${onInk ? 'bg-surface' : 'bg-ink'}`}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          aria-label={option.name}
          onClick={() => onChange(option.value)}
          className={`h-11 min-w-0 truncate rounded-sm text-base font-semibold ${option.value === value ? 'bg-chalk text-ink' : 'text-muted'}`}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="flex items-start justify-center gap-2 text-sm font-semibold text-chalk">
      <Icon size={20} className="shrink-0">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 8v5M12 16v.5" />
      </Icon>
      <span>{children}</span>
    </p>
  )
}

// Tela sem nada pra listar: uma frase e, quando dá pra resolver dali, a ação.
export function Empty({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col gap-4 py-8">
      <p className="text-base text-muted">{children}</p>
      {action}
    </div>
  )
}

const TAB_ICONS = {
  today: 'M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12',
  ranking: 'M4 20V11h5v9M9 20V5h6v15M15 20v-6h5v6M3 20h18',
  admin: 'M5 5h14v15H5zM9 3v4M15 3v4M9 12h6M9 16h4',
  profile: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1',
}

// No celular é a barra de baixo. Do notebook pra cima vira a coluna da esquerda.
const BAR = 'sticky bottom-0 -mx-4 mt-auto grid auto-cols-fr grid-flow-col border-t border-surface bg-ink px-2 pt-1 pb-safe-nav lg:mx-0 lg:border-t-0'
const RAIL = 'tab-rail lg:fixed lg:inset-y-0 lg:left-0 lg:flex lg:w-rail lg:flex-col lg:gap-1 lg:border-r lg:border-surface lg:bg-ink lg:px-4 lg:pt-6'

// railOnly: tela empilhada, que no celular não tem barra de abas e no notebook mantém a coluna.
function TabBar({ current, isAdmin, solo, railOnly = false }: { current: Tab; isAdmin: boolean; solo: boolean; railOnly?: boolean }) {
  const tabs = [
    { id: 'today' as const, href: '#/', label: 'Hoje' },
    ...(solo ? [] : [{ id: 'ranking' as const, href: '#/ranking', label: 'Ranking' }]),
    ...(isAdmin ? [{ id: 'admin' as const, href: '#/montar', label: 'Montar' }] : []),
    { id: 'profile' as const, href: '#/perfil', label: 'Perfil' },
  ]
  return (
    <nav aria-label="Principal" className={railOnly ? `hidden ${RAIL}` : `${BAR} ${RAIL}`}>
      <span aria-hidden="true" className="hidden px-3 pb-6 display-md uppercase lg:block">
        Acadimia
      </span>
      {tabs.map((tab) => (
        <a
          key={tab.id}
          href={tab.href}
          aria-current={tab.id !== current ? undefined : railOnly ? 'true' : 'page'}
          className={`press flex h-14 flex-col items-center justify-center text-sm font-semibold lg:h-11 lg:flex-row lg:justify-start lg:gap-3 lg:rounded-md lg:px-3 lg:text-base ${tab.id === current ? 'text-chalk lg:bg-surface' : 'text-muted'}`}
        >
          <Icon d={TAB_ICONS[tab.id]} size={24} />
          {tab.label}
        </a>
      ))}
    </nav>
  )
}

export function TabScreen({ current, isAdmin, solo = false, children }: { current: Tab; isAdmin: boolean; solo?: boolean; children: ReactNode }) {
  return (
    <div className="mx-auto flex min-h-full w-full max-w-column flex-col px-4 pt-safe">
      <div className="pb-8">{children}</div>
      <TabBar current={current} isAdmin={isAdmin} solo={solo} />
    </div>
  )
}
