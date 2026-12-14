import { useMutation } from 'convex/react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { Header, LIST, RowText, Screen, TextButton } from '../lib/ui'

export default function Waiting({ requests, onSignOut }: { requests: { groupId: Id<'groups'>; name: string }[]; onSignOut: () => void }) {
  const cancel = useMutation(api.groups.cancelRequest)

  return (
    <Screen>
      <Header title="Esperando o admin" />

      <ul className={`mt-8 ${LIST}`}>
        {requests.map((request) => (
          <li key={request.groupId} className="flex min-h-14 items-center gap-3 py-2 pr-2 pl-4">
            <RowText title={request.name} />
            <button type="button" onClick={() => void cancel({ groupId: request.groupId })} className="h-10 px-3 text-sm font-semibold text-muted">
              Cancelar
            </button>
          </li>
        ))}
      </ul>

      <div className="mt-auto flex flex-col gap-2 pt-8">
        <a href="#/grupos" className="flex h-12 items-center justify-center text-base font-semibold text-lime no-underline">
          Usar outro código
        </a>
        <TextButton type="button" onClick={onSignOut} tone="muted">
          Sair desta conta
        </TextButton>
      </div>
    </Screen>
  )
}
