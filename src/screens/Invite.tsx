import { useMutation } from 'convex/react'
import { useState } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { count } from '../lib/date'
import { useAction } from '../lib/errors'
import { forgetGroup, selectGroup } from '../lib/group'
import { navigate } from '../lib/router'
import { clearSnapshot } from '../lib/snapshot'
import type { Day } from '../lib/score'
import { BackLink, CHECK, CHEVRON, ErrorNote, Header, Icon, ROW, ROW_ACTION, ROW_LINE, ROW_NAME, STRONG, Screen, SecondaryButton, SectionTitle, TEXT_ACTION, TextButton } from '../lib/ui'

type Props = {
  day: Day
  groupId: Id<'groups'>
  groups?: { groupId: Id<'groups'>; name: string }[]
  waiting?: { groupId: Id<'groups'>; name: string }[]
  requests?: { requestId: Id<'joinRequests'>; nickname: string }[]
  onSignOut: () => void
}

export default function Invite({ day, groupId, groups, waiting = [], requests = [], onSignOut }: Props) {
  const answer = useMutation(api.groups.answer)
  const cancelRequest = useMutation(api.groups.cancelRequest)
  const removeMember = useMutation(api.groups.removeMember)
  const transferAdmin = useMutation(api.groups.transferAdmin)
  const leave = useMutation(api.groups.leave)
  const [openMember, setOpenMember] = useState<string | null>(null)
  const { busy, error, setError, run } = useAction()
  const [copied, setCopied] = useState(false)
  const link = `${window.location.origin}/?codigo=${day.group.code}`
  const canShare = typeof navigator.share === 'function'
  const solo = day.group.solo === true
  const justCreated = !solo && day.isAdmin && day.members.length === 1 && day.workout === null

  function toggleMember(userId: string) {
    setError(null)
    setOpenMember((current) => (current === userId ? null : userId))
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(day.group.code)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
    }
  }

  async function share() {
    try {
      await navigator.share({ title: 'Acadimia', text: `Entra no ${day.group.name} no Acadimia. Código: ${day.group.code}`, url: link })
    } catch {
    }
  }

  return (
    <Screen current="today" isAdmin={day.isAdmin} solo={solo}>
      <Header back={justCreated ? undefined : <BackLink href="#/" label="Voltar para o treino do dia" />} title={solo ? 'Grupos' : day.group.name} />

      {!solo && (
        <>
          {requests.length > 0 && (
            <>
              <SectionTitle>{count(requests.length, 'pedido', 'pedidos')}</SectionTitle>
              <ul>
                {requests.map((request) => (
                  <li key={request.requestId} className={ROW}>
                    <span className={`truncate ${ROW_NAME}`}>{request.nickname}</span>
                    <button type="button" aria-label={`Recusar ${request.nickname}`} onClick={() => void answer({ requestId: request.requestId, accept: false })} className={ROW_ACTION}>
                      Recusar
                    </button>
                    <button type="button" aria-label={`Aceitar ${request.nickname}`} onClick={() => void answer({ requestId: request.requestId, accept: true })} className={STRONG}>
                      Aceitar
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}

          <div className="mt-4 flex flex-col items-center gap-3 rounded-lg bg-lime p-4 text-ink">
            <span aria-label={`Código do grupo: ${day.group.code}`} className="display-xl">
              {day.group.code}
            </span>
            <button type="button" onClick={() => void copy()} className="press flex h-11 w-full items-center justify-center gap-2 rounded-md bg-ink text-base font-semibold text-chalk">
              <Icon>
                <rect x="9" y="9" width="11" height="11" rx="2" />
                <path d="M5 15V6a2 2 0 0 1 2-2h9" />
              </Icon>
              <span aria-live="polite">{copied ? 'Código copiado' : 'Copiar código'}</span>
            </button>
          </div>

          {canShare && (
            <SecondaryButton onClick={() => void share()} className="mt-2 w-full">
              <Icon d="M12 15V4M8 8l4-4 4 4M5 13v6h14v-6" />
              Compartilhar convite
            </SecondaryButton>
          )}

          <SectionTitle>{count(day.members.length, 'pessoa', 'pessoas')}</SectionTitle>
          <ul>
            {day.members.map((member) => {
              const manageable = day.isAdmin && !member.isMe
              const open = manageable && openMember === member.userId
              const badge = (
                <>
                  <span className={`truncate ${ROW_NAME} ${member.isMe ? 'text-lime' : ''}`}>{member.isMe ? 'Você' : member.nickname}</span>
                  {member.isAdmin && <span className="text-sm text-muted">admin</span>}
                </>
              )
              if (!manageable) {
                return (
                  <li key={member.userId} className={ROW}>
                    {badge}
                  </li>
                )
              }
              return (
                <li key={member.userId} className="border-b border-surface">
                  {/* -mb-px: o botão cobre o fio do li, e a linha fechada mede 56 como as outras. */}
                  <button
                    type="button"
                    aria-expanded={open}
                    aria-label={`Opções de ${member.nickname}`}
                    onClick={() => toggleMember(member.userId)}
                    className="press -mb-px flex min-h-14 w-full items-center gap-3 text-left"
                  >
                    {badge}
                    <Icon d="M6 9l6 6 6-6" className={`shrink-0 text-muted transition-transform ${open ? 'rotate-180' : ''}`} />
                  </button>
                  {open && (
                    <MemberActions
                      nickname={member.nickname}
                      busy={busy}
                      onTransfer={() => run(async () => {
                        await transferAdmin({ groupId, userId: member.userId })
                        setOpenMember(null)
                      })}
                      onRemove={() => run(async () => {
                        await removeMember({ groupId, userId: member.userId })
                        setOpenMember(null)
                      })}
                    />
                  )}
                </li>
              )
            })}
          </ul>
        </>
      )}
      {error !== null && (
        <div className="mt-4">
          <ErrorNote>{error}</ErrorNote>
        </div>
      )}

      {groups !== undefined && (!justCreated || groups.length > 1) && (
        <>
          <SectionTitle>Seus grupos</SectionTitle>
          <ul>
            {groups.map((group) => (
              <li key={group.groupId}>
                <button
                  type="button"
                  aria-pressed={group.groupId === groupId}
                  onClick={() => {
                    selectGroup(group.groupId)
                    navigate('#/')
                  }}
                  className={`press w-full text-left ${ROW}`}
                >
                  <span className={`truncate ${ROW_NAME}`}>{group.name}</span>
                  {group.groupId === groupId && <Icon d={CHECK} label="Aberto" className="shrink-0" />}
                </button>
              </li>
            ))}
            {waiting.map((group) => (
              <li key={group.groupId} className={`${ROW} text-muted`}>
                <span className={`truncate ${ROW_NAME}`}>{group.name}</span>
                <button type="button" onClick={() => void cancelRequest({ groupId: group.groupId })} className={`-mr-3 ${ROW_ACTION}`}>
                  Cancelar pedido
                </button>
              </li>
            ))}
            <li>
              <a href="#/grupos" className={`press ${ROW}`}>
                <span className={ROW_NAME}>Entrar ou criar outro grupo</span>
                <Icon d={CHEVRON} className="shrink-0 text-muted" />
              </a>
            </li>
          </ul>
        </>
      )}

      <div className="mt-auto flex flex-col gap-2 pt-8">
        {justCreated ? (
          <>
            <a href="#/montar" className={STRONG}>
              Montar o primeiro treino
            </a>
            <a href="#/" className={TEXT_ACTION}>
              Depois
            </a>
          </>
        ) : (
          <>
            <LeaveGroup
              solo={solo}
              name={day.group.name}
              blocked={day.isAdmin && day.members.length > 1}
              alone={day.members.length === 1}
              busy={busy}
              onLeave={() => run(async () => {
                await leave({ groupId })
                forgetGroup(groupId)
                clearSnapshot()
                navigate('#/')
              })}
            />
            <TextButton type="button" quiet onClick={onSignOut}>
              Sair da conta
            </TextButton>
          </>
        )}
      </div>
    </Screen>
  )
}

function MemberActions({ nickname, busy, onTransfer, onRemove }: { nickname: string; busy: boolean; onTransfer: () => void; onRemove: () => void }) {
  const [asking, setAsking] = useState<'admin' | 'remove' | null>(null)

  if (asking === null) {
    return (
      <div className="grid grid-cols-2 gap-2 pb-3">
        <SecondaryButton onClick={() => setAsking('admin')}>Passar admin</SecondaryButton>
        <SecondaryButton onClick={() => setAsking('remove')}>Remover do grupo</SecondaryButton>
      </div>
    )
  }

  const removing = asking === 'remove'
  return (
    <div className="flex flex-col gap-2 pb-3">
      <p className="text-base">{removing ? `${nickname} sai do grupo e do ranking.` : `${nickname} passa a montar os treinos no seu lugar.`}</p>
      <div className="grid grid-cols-2 gap-2">
        <SecondaryButton onClick={() => setAsking(null)}>Cancelar</SecondaryButton>
        <button type="button" disabled={busy} onClick={removing ? onRemove : onTransfer} className={STRONG}>
          {removing ? `Remover ${nickname}` : 'Passar admin'}
        </button>
      </div>
    </div>
  )
}

function LeaveGroup({ solo, name, blocked, alone, busy, onLeave }: { solo: boolean; name: string; blocked: boolean; alone: boolean; busy: boolean; onLeave: () => void }) {
  const [asking, setAsking] = useState(false)

  if (!asking) {
    return (
      <TextButton type="button" onClick={() => setAsking(true)}>
        {solo ? 'Apagar treino solo' : 'Sair do grupo'}
      </TextButton>
    )
  }

  return (
    <div className={`flex flex-col gap-2 py-3 ${ROW_LINE} border-t`}>
      <p className="text-base">
        {blocked
          ? 'Você é o admin. Passe o admin pra alguém antes de sair.'
          : solo
            ? 'Apagar o treino solo com todos os treinos e séries? Não dá pra desfazer.'
            : alone
              ? `Você é a única pessoa em ${name}. Saindo, o grupo é apagado com todos os treinos.`
              : `Sair de ${name}? Você some do ranking.`}
      </p>
      {blocked ? (
        <SecondaryButton onClick={() => setAsking(false)}>Entendi</SecondaryButton>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <SecondaryButton onClick={() => setAsking(false)}>Ficar</SecondaryButton>
          <button type="button" disabled={busy} onClick={onLeave} className={STRONG}>
            {alone ? 'Apagar e sair' : 'Sair do grupo'}
          </button>
        </div>
      )}
    </div>
  )
}
