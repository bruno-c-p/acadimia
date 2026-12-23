import { useEffect, type ReactNode } from 'react'
import { Icon, TextButton } from '../lib/ui'
import { BottomSheet } from './BottomSheet'
import { loadNameSheet, prefetch } from './loaders'

type Props = {
  nickname: string
  groups: string
  solo: boolean
  fixHref?: string
  onEditName: () => void
  onSignOut: () => void
  onClose: () => void
}

const ROW = 'press flex h-[52px] w-full items-center gap-3 rounded-xl bg-surface-2 px-3.5 text-left text-chalk no-underline'

export default function SettingsSheet({ nickname, groups, solo, fixHref, onEditName, onSignOut, onClose }: Props) {
  useEffect(() => prefetch(loadNameSheet), [])

  return (
    <BottomSheet title="Ajustes" onClose={onClose}>
      <div className="flex flex-col gap-1.5">
        <button
          type="button"
          disabled={nickname === ''}
          onClick={(event) => {
            // Fecha pelo dialog antes de abrir a outra folha, pro foco voltar pro botão de ajustes quando ela fechar.
            event.currentTarget.closest('dialog')?.close()
            onEditName()
          }}
          className={ROW}
        >
          <RowContent detail={nickname}>Editar nome</RowContent>
        </button>
        <a href="#/convidar" className={ROW}>
          <RowContent detail={groups}>{solo ? 'Grupos' : 'Grupos e convites'}</RowContent>
        </a>
        {fixHref !== undefined && (
          <a href={fixHref} className={ROW}>
            <RowContent detail="admin">Corrigir séries do grupo</RowContent>
          </a>
        )}
        {solo && (
          <a href="#/importar" className={ROW}>
            <RowContent>Importar treinos do Hevy</RowContent>
          </a>
        )}
      </div>
      <TextButton type="button" onClick={onSignOut} className="text-muted">
        Sair desta conta
      </TextButton>
    </BottomSheet>
  )
}

function RowContent({ detail, children }: { detail?: string; children: ReactNode }) {
  return (
    <>
      <span className="text-[15px] font-semibold">{children}</span>
      <span className="min-w-0 flex-1 truncate text-right text-[13px] text-muted">{detail}</span>
      <Icon d="M9 5l7 7-7 7" size={16} className="shrink-0 text-muted" />
    </>
  )
}
