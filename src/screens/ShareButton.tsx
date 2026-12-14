import { IconButton } from '../lib/ui'
import { intentHandlers, loadShareSheet } from './loaders'

export function ShareButton({ label, onClick }: { label: string; onClick: () => void }) {
  return <IconButton label={label} d="M12 15V3M7 8l5-5 5 5M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" onClick={onClick} {...intentHandlers(loadShareSheet)} />
}
