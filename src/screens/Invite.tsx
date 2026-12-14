import { useMutation } from 'convex/react'
import { useState } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { useAction } from '../lib/errors'
import { forgetGroup, selectGroup } from '../lib/group'
import { navigate } from '../lib/router'
import { clearSnapshot } from '../lib/snapshot'
import type { Day } from '../lib/score'
import { BackLink, ErrorNote, Header, Icon, LIST, PRIMARY, ROW, RowText, Screen, Section, TextButton } from '../lib/ui'

const ON_SURFACE = 'press flex h-12 items-center justify-center gap-2 rounded-lg bg-ink text-base font-semibold text-chalk'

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
    <Screen>
      <Header back={justCreated ? undefined : <BackLink href="#/" label="Voltar para o treino do dia" />} title={solo ? 'Grupos' : day.group.name} />

      {!solo && (
        <>
          <div className="mt-6 flex flex-col items-center gap-4 rounded-lg bg-surface p-6">
            <span className="font-display text-2xl font-bold tracking-widest">{day.group.code}</span>
            <div className="grid w-full auto-cols-fr grid-flow-col gap-2">
              <button type="button" onClick={() => void copy()} className={ON_SURFACE}>
                <Icon size={18}>
                  <rect x="9" y="9" width="11" height="11" rx="2" />
                  <path d="M5 15V6a2 2 0 0 1 2-2h9" />
                </Icon>
                <span aria-live="polite">{copied ? 'Copiado' : 'Copiar código'}</span>
              </button>
              {canShare && (
                <button type="button" onClick={() => void share()} className={ON_SURFACE}>
                  <Icon d="M12 15V4M8 8l4-4 4 4M5 13v6h14v-6" size={18} />
                  Enviar link
                </button>
              )}
            </div>
          </div>

          {requests.length > 0 && (
            <Section title={`Pedidos · ${requests.length}`}>
              <ul className={LIST}>
                {requests.map((request) => (
                  <li key={request.requestId} className="flex min-h-14 items-center gap-2 pr-2 pl-4">
                    <span className="flex-1 truncate text-base font-semibold">{request.nickname}</span>
                    <button type="button" aria-label={`Recusar ${request.nickname}`} onClick={() => void answer({ requestId: request.requestId, accept: false })} className="h-10 px-3 text-sm font-semibold text-muted">
                      Recusar
                    </button>
                    <button type="button" aria-label={`Aceitar ${request.nickname}`} onClick={() => void answer({ requestId: request.requestId, accept: true })} className="h-10 rounded-lg bg-lime px-4 text-sm font-semibold text-ink">
                      Aceitar
                    </button>
                  </li>
                ))}
              </ul>
            </Section>
          )}

          <Section title={`No grupo · ${day.members.length}`}>
            <ul className={LIST}>
              {day.members.map((member) => {
                const manageable = day.isAdmin && !member.isMe
                const open = manageable && openMember === member.userId
                const text = <RowText title={member.isMe ? 'Você' : member.nickname} meta={member.isAdmin ? 'admin' : undefined} />
                if (!manageable) {
                  return (
                    <li key={member.userId} className={ROW}>
                      {text}
                    </li>
                  )
                }
                return (
                  <li key={member.userId} className="flex flex-col">
                    <button type="button" aria-expanded={open} aria-label={`Opções de ${member.nickname}`} onClick={() => toggleMember(member.userId)} className={ROW}>
                      {text}
                      <Icon d="M6 9l6 6 6-6" size={18} className={`shrink-0 text-muted transition-transform ${open ? 'rotate-180' : ''}`} />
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
          </Section>
        </>
      )}
      {error !== null && (
        <div className="mt-2">
          <ErrorNote>{error}</ErrorNote>
        </div>
      )}

      {groups !== undefined && (!justCreated || groups.length > 1) && (
        <Section title="Seus grupos">
          <ul className={LIST}>
            {groups.map((group) => (
              <li key={group.groupId}>
                <button
                  type="button"
                  aria-pressed={group.groupId === groupId}
                  onClick={() => {
                    selectGroup(group.groupId)
                    navigate('#/')
                  }}
                  className={ROW}
                >
                  <RowText title={group.name} />
                  {group.groupId === groupId && <Icon d="M5 12.5l4.5 4.5L19 7.5" size={18} strokeWidth={2.5} className="shrink-0 text-lime" label="Aberto" />}
                </button>
              </li>
            ))}
            {waiting.map((group) => (
              <li key={group.groupId} className="flex min-h-14 items-center gap-3 py-2 pr-2 pl-4">
                <RowText title={group.name} meta="esperando o admin" />
                <button type="button" onClick={() => void cancelRequest({ groupId: group.groupId })} className="h-10 px-3 text-sm font-semibold text-muted">
                  Cancelar
                </button>
              </li>
            ))}
          </ul>
          <a href="#/grupos" className="flex h-12 items-center justify-center text-base font-semibold text-lime no-underline">
            Entrar ou criar outro grupo
          </a>
        </Section>
      )}

      <div className="mt-auto flex flex-col gap-2 pt-8">
        {justCreated ? (
          <>
            <a href="#/montar" className={PRIMARY}>
              Montar o primeiro treino
            </a>
            <a href="#/" className="flex h-12 items-center justify-center text-base font-semibold text-muted no-underline">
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
            <TextButton type="button" onClick={onSignOut} tone="muted">
              Sair desta conta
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
      <div className="grid grid-cols-2 gap-2 px-2 pb-2">
        <button type="button" onClick={() => setAsking('admin')} className="h-12 rounded-lg bg-ink text-sm font-semibold text-chalk">
          Passar admin
        </button>
        <button type="button" onClick={() => setAsking('remove')} className="h-12 rounded-lg bg-ink text-sm font-semibold text-chalk">
          Remover
        </button>
      </div>
    )
  }

  const removing = asking === 'remove'
  return (
    <div className="flex flex-col gap-2 px-4 pb-2">
      <p className="m-0 text-sm text-muted">
        {removing ? `${nickname} sai do grupo e do ranking.` : `${nickname} vira admin e você perde a aba Montar.`}
      </p>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => setAsking(null)} className="h-12 rounded-lg text-sm font-semibold text-muted">
          Cancelar
        </button>
        <button type="button" disabled={busy} onClick={removing ? onRemove : onTransfer} className="h-12 rounded-lg bg-chalk text-sm font-semibold text-ink disabled:opacity-60">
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
      <TextButton type="button" onClick={() => setAsking(true)} tone="chalk">
        {solo ? 'Apagar treino solo' : 'Sair do grupo'}
      </TextButton>
    )
  }

  return (
    <div className="flex flex-col gap-2 rounded-lg bg-surface p-4">
      <p className="m-0 text-sm">
        {blocked
          ? 'Passe o admin pra alguém antes de sair.'
          : solo
            ? 'Apagar o treino solo e todas as séries? Não dá pra desfazer.'
            : alone
              ? `Você é a única pessoa em ${name}. Saindo, o grupo é apagado.`
              : `Sair de ${name}? Você some do ranking.`}
      </p>
      {blocked ? (
        <button type="button" onClick={() => setAsking(false)} className="h-12 rounded-lg bg-ink text-sm font-semibold text-chalk">
          Entendi
        </button>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => setAsking(false)} className="h-12 rounded-lg text-sm font-semibold text-muted">
            Ficar
          </button>
          <button type="button" disabled={busy} onClick={onLeave} className="h-12 rounded-lg bg-chalk text-sm font-semibold text-ink disabled:opacity-60">
            {alone ? 'Apagar e sair' : 'Sair'}
          </button>
        </div>
      )}
    </div>
  )
}
