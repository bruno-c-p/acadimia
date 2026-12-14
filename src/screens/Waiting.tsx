import { useMutation } from 'convex/react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { Header, ROW, ROW_ACTION, ROW_NAME, Screen, TEXT_ACTION, TextButton } from '../lib/ui'

export default function Waiting({ requests, onSignOut }: { requests: { groupId: Id<'groups'>; name: string }[]; onSignOut: () => void }) {
  const cancel = useMutation(api.groups.cancelRequest)

  return (
    <Screen>
      <Header title="Falta o admin aceitar" />

      <ul className="mt-2">
        {requests.map((request) => (
          <li key={request.groupId} className={ROW}>
            <span className={`truncate ${ROW_NAME}`}>{request.name}</span>
            <button type="button" onClick={() => void cancel({ groupId: request.groupId })} className={`-mr-3 ${ROW_ACTION}`}>
              Cancelar pedido
            </button>
          </li>
        ))}
      </ul>

      <div className="mt-auto flex flex-col gap-2 pt-8">
        <a href="#/grupos" className={TEXT_ACTION}>
          Usar outro código
        </a>
        <TextButton type="button" quiet onClick={onSignOut}>
          Sair da conta
        </TextButton>
      </div>
    </Screen>
  )
}
