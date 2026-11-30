import { useMutation } from 'convex/react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { Eyebrow, Screen, SectionLabel, TextButton, Title } from '../lib/ui'

/** Asked to join and in no group yet. The screen gives way to the workout as soon as the admin accepts. */
export default function Waiting({ requests, onSignOut }: { requests: { groupId: Id<'groups'>; name: string }[]; onSignOut: () => void }) {
  const cancel = useMutation(api.groups.cancelRequest)

  return (
    <Screen>
      <div className="flex flex-col gap-1.5 pt-6">
        <Eyebrow>Pedido enviado</Eyebrow>
        <Title>Falta o admin aceitar</Title>
        <p className="m-0 text-[15px] leading-[1.45] text-muted">
          Avise o admin do grupo. Assim que ele aceitar, o treino do dia abre aqui sozinho.
        </p>
      </div>

      <div className="mt-7 mb-2.5">
        <SectionLabel>{requests.length === 1 ? 'Seu pedido' : 'Seus pedidos'}</SectionLabel>
      </div>
      <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
        {requests.map((request) => (
          <li key={request.groupId} className="flex h-14 items-center gap-3 rounded-xl bg-surface pr-1 pl-3.5">
            <span className="flex-1 truncate text-[15px] font-semibold">{request.name}</span>
            <button type="button" onClick={() => void cancel({ groupId: request.groupId })} className="h-11 px-3 text-[13px] font-semibold text-muted">
              Cancelar pedido
            </button>
          </li>
        ))}
      </ul>

      <div className="mt-auto flex flex-col gap-1 pt-6">
        <a href="#/grupos" className="flex h-12 items-center justify-center text-[15px] font-semibold text-lime no-underline">
          Usar outro código ou criar um grupo
        </a>
        <TextButton type="button" onClick={onSignOut} className="text-muted">
          Sair desta conta
        </TextButton>
      </div>
    </Screen>
  )
}
