import { Icon } from '../lib/ui'
import { intentHandlers, loadShareSheet } from './loaders'

export function ShareButton({ label, onClick, className = '' }: { label: string; onClick: () => void; className?: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      {...intentHandlers(loadShareSheet)}
      className={`flex h-11 w-11 items-center justify-center rounded-full border-2 border-line-strong bg-surface-2 text-chalk ${className}`}
    >
      <Icon d="M12 15V3M7 8l5-5 5 5M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
    </button>
  )
}
