import { useMutation } from 'convex/react'
import { useState } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { messageFor } from '../lib/errors'
import { forgetGroup, selectGroup } from '../lib/group'
import { navigate } from '../lib/router'
import { clearSnapshot } from '../lib/snapshot'
import type { Day } from '../lib/score'
import { BackLink, ErrorNote, Eyebrow, Screen, SectionLabel, TextButton, Title } from '../lib/ui'

/** The group's invite code, with copy and share, and who is already in. */
type Props = {
  day: Day
  groupId: Id<'groups'>
  groups?: { groupId: Id<'groups'>; name: string }[]
  waiting?: { groupId: Id<'groups'>; name: string }[]
  /** Admin only: people asking to get in. */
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
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const link = `${window.location.origin}/?codigo=${day.group.code}`
  const canShare = typeof navigator.share === 'function'
  // Right after creating the group, this screen is the second step of the setup.
  const justCreated = day.isAdmin && day.members.length === 1 && day.workout === null

  function toggleMember(userId: string) {
    setError(null)
    setOpenMember((current) => (current === userId ? null : userId))
  }

  async function run(action: () => Promise<unknown>) {
    setError(null)
    setBusy(true)
    try {
      await action()
      setOpenMember(null)
    } catch (caught) {
      setError(messageFor(caught))
    } finally {
      setBusy(false)
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(day.group.code)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      // clipboard blocked: the code is on screen to type by hand
    }
  }

  async function share() {
    try {
      await navigator.share({ title: 'Acadimia', text: `Entra no ${day.group.name} no Acadimia. Código: ${day.group.code}`, url: link })
    } catch {
      // share sheet dismissed
    }
  }

  return (
    <Screen>
      {!justCreated && (
        <div className="-mt-2">
          <BackLink href="#/" label="Voltar para o treino do dia" />
        </div>
      )}
      <div className="mt-1 flex flex-col gap-1.5">
        <Eyebrow>{justCreated ? `Passo 2 de 2 · ${day.group.name} criado` : day.group.name}</Eyebrow>
        <Title>Chame a galera</Title>
        <p className="m-0 text-[15px] leading-[1.45] text-muted">Mande o código ou o link. Quem usar pede pra entrar, e o admin aceita.</p>
      </div>

      <div className="mt-6 flex flex-col items-center gap-1 rounded-[20px] bg-lime px-4 pt-5 pb-4 text-ink">
        <span className="text-xs font-semibold tracking-[0.08em] uppercase">Código do grupo</span>
        <span className="mr-[-0.16em] font-display text-7xl leading-none font-bold tracking-[0.16em]">{day.group.code}</span>
        <button type="button" onClick={() => void copy()} className="mt-2.5 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-ink text-[15px] font-semibold text-chalk">
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="9" y="9" width="11" height="11" rx="2" />
            <path d="M5 15V6a2 2 0 0 1 2-2h9" />
          </svg>
          <span aria-live="polite">{copied ? 'Código copiado' : 'Copiar código'}</span>
        </button>
      </div>

      {canShare && (
        <button type="button" onClick={() => void share()} className="mt-2.5 flex h-[52px] items-center justify-center gap-2 rounded-[14px] border border-line-strong text-[15px] font-semibold text-chalk">
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 15V4M8 8l4-4 4 4M5 13v6h14v-6" />
          </svg>
          Compartilhar link de convite
        </button>
      )}

      {requests.length > 0 && (
        <>
          <div className="mt-[26px] mb-2.5">
            <SectionLabel>
              Pedindo pra entrar · {requests.length} {requests.length === 1 ? 'pessoa' : 'pessoas'}
            </SectionLabel>
          </div>
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
            {requests.map((request) => (
              <li key={request.requestId} className="flex h-14 items-center gap-2 rounded-xl border border-warn pr-1.5 pl-3.5">
                <span className="flex-1 truncate text-[15px] font-semibold">{request.nickname}</span>
                <button type="button" aria-label={`Recusar ${request.nickname}`} onClick={() => void answer({ requestId: request.requestId, accept: false })} className="h-11 px-3 text-[13px] font-semibold text-muted">
                  Recusar
                </button>
                <button type="button" aria-label={`Aceitar ${request.nickname}`} onClick={() => void answer({ requestId: request.requestId, accept: true })} className="h-11 rounded-[10px] bg-lime px-4 text-sm font-semibold text-ink">
                  Aceitar
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      <div className="mt-[26px] mb-2.5">
        <SectionLabel>
          No grupo · {day.members.length} {day.members.length === 1 ? 'pessoa' : 'pessoas'}
        </SectionLabel>
      </div>
      <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
        {day.members.map((member) => {
          // The admin can open anyone else's row to remove them or pass the admin.
          const manageable = day.isAdmin && !member.isMe
          const open = manageable && openMember === member.userId
          const badge = (
            <>
              <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-2 font-display text-[15px] font-bold ${member.isMe ? 'border-2 border-lime' : ''}`}>
                {member.nickname.slice(0, 2).toUpperCase()}
              </span>
              <span className="flex-1 truncate text-[15px] font-semibold">{member.isMe ? 'Você' : member.nickname}</span>
              {member.isAdmin && <span className="rounded-md bg-surface-2 px-2 py-1 text-xs font-semibold text-lime">Admin</span>}
            </>
          )
          if (!manageable) {
            return (
              <li key={member.userId} className="flex h-14 items-center gap-3 rounded-xl bg-surface px-3.5">
                {badge}
              </li>
            )
          }
          return (
            <li key={member.userId} className="flex flex-col rounded-xl bg-surface">
              <button
                type="button"
                aria-expanded={open}
                aria-label={`Opções de ${member.nickname}`}
                onClick={() => toggleMember(member.userId)}
                className="flex h-14 items-center gap-3 px-3.5 text-left text-chalk"
              >
                {badge}
                <svg aria-hidden="true" className={`shrink-0 text-muted transition-transform ${open ? 'rotate-180' : ''}`} width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M6 9l6 6 6-6" />
                </svg>
              </button>
              {open && (
                <MemberActions
                  nickname={member.nickname}
                  busy={busy}
                  onTransfer={() => run(() => transferAdmin({ groupId, userId: member.userId }))}
                  onRemove={() => run(() => removeMember({ groupId, userId: member.userId }))}
                />
              )}
            </li>
          )
        })}
        {day.members.length === 1 && (
          <li className="flex h-14 items-center rounded-xl border border-dashed border-line-strong px-3.5 text-sm text-muted">Esperando o primeiro amigo entrar…</li>
        )}
      </ul>
      {error !== null && (
        <div className="mt-2.5">
          <ErrorNote>{error}</ErrorNote>
        </div>
      )}

      {groups !== undefined && (!justCreated || groups.length > 1) && (
        <>
          <div className="mt-[26px] mb-2.5">
            <SectionLabel>Seus grupos</SectionLabel>
          </div>
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
            {groups.map((group) => (
              <li key={group.groupId}>
                <button
                  type="button"
                  aria-pressed={group.groupId === groupId}
                  onClick={() => {
                    selectGroup(group.groupId)
                    navigate('#/')
                  }}
                  className={`flex h-14 w-full items-center gap-3 rounded-xl px-3.5 text-left text-[15px] font-semibold ${group.groupId === groupId ? 'bg-surface text-chalk' : 'border border-line-strong text-chalk'}`}
                >
                  <span className="flex-1 truncate">{group.name}</span>
                  {group.groupId === groupId && <span className="rounded-md bg-surface-2 px-2 py-1 text-xs font-semibold text-lime">Aberto</span>}
                </button>
              </li>
            ))}
            {waiting.map((group) => (
              <li key={group.groupId} className="flex h-14 items-center gap-3 rounded-xl border border-dashed border-line-strong pr-1 pl-3.5">
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-[15px] font-semibold">{group.name}</span>
                  <span className="text-xs text-warn">falta o admin aceitar</span>
                </span>
                <button type="button" onClick={() => void cancelRequest({ groupId: group.groupId })} className="h-11 px-3 text-[13px] font-semibold text-muted">
                  Cancelar
                </button>
              </li>
            ))}
          </ul>
          <a href="#/grupos" className="flex h-12 items-center justify-center text-[15px] font-semibold text-lime no-underline">
            Entrar em outro grupo ou criar um
          </a>
        </>
      )}

      <div className="mt-auto flex flex-col gap-1 pt-6">
        {day.isAdmin && (
          <a href="#/montar" className={`flex h-14 items-center justify-center rounded-2xl font-display text-[22px] font-bold tracking-[0.03em] text-ink uppercase no-underline ${justCreated ? 'bg-lime' : 'bg-chalk'}`}>
            {justCreated ? 'Montar o primeiro treino' : 'Montar treino'}
          </a>
        )}
        {justCreated ? (
          <a href="#/" className="flex h-12 items-center justify-center text-[15px] font-semibold text-lime no-underline">
            Fazer isso depois
          </a>
        ) : (
          <>
            <LeaveGroup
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
            <TextButton type="button" onClick={onSignOut} className="text-muted">
              Sair desta conta
            </TextButton>
          </>
        )}
      </div>
    </Screen>
  )
}

/** Under an opened member row: pass the admin or remove, each asking once before it happens. */
function MemberActions({ nickname, busy, onTransfer, onRemove }: { nickname: string; busy: boolean; onTransfer: () => void; onRemove: () => void }) {
  const [asking, setAsking] = useState<'admin' | 'remove' | null>(null)

  if (asking === null) {
    return (
      <div className="grid grid-cols-2 gap-1.5 px-2 pb-2">
        <button type="button" onClick={() => setAsking('admin')} className="h-11 rounded-[10px] border border-line-strong text-[13px] font-semibold text-chalk">
          Passar admin
        </button>
        <button type="button" onClick={() => setAsking('remove')} className="h-11 rounded-[10px] border border-warn text-[13px] font-semibold text-warn">
          Remover do grupo
        </button>
      </div>
    )
  }

  const removing = asking === 'remove'
  return (
    <div className="flex flex-col gap-2.5 px-3.5 pb-2.5">
      <p className="m-0 text-[13px] leading-[1.45] text-muted">
        {removing
          ? `${nickname} sai do grupo e do ranking. Dá pra pedir pra entrar de novo com o código.`
          : `${nickname} vira admin e passa a montar os treinos. Você continua no grupo, sem a aba Montar.`}
      </p>
      <div className="grid grid-cols-2 gap-1.5">
        <button type="button" onClick={() => setAsking(null)} className="h-11 rounded-[10px] text-[13px] font-semibold text-muted">
          Cancelar
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={removing ? onRemove : onTransfer}
          className={`h-11 rounded-[10px] text-[13px] font-semibold text-ink disabled:opacity-60 ${removing ? 'bg-warn' : 'bg-lime'}`}
        >
          {removing ? `Remover ${nickname}` : 'Passar admin'}
        </button>
      </div>
    </div>
  )
}

/** "Sair do grupo", with a confirmation. The admin of a group with other people is told to pass the admin first. */
function LeaveGroup({ name, blocked, alone, busy, onLeave }: { name: string; blocked: boolean; alone: boolean; busy: boolean; onLeave: () => void }) {
  const [asking, setAsking] = useState(false)

  if (!asking) {
    return (
      <TextButton type="button" onClick={() => setAsking(true)} className="text-warn">
        Sair do grupo
      </TextButton>
    )
  }

  return (
    <div className="mb-1 flex flex-col gap-2.5 rounded-2xl border border-line-strong p-3.5">
      <p className="m-0 text-sm leading-[1.45]">
        {blocked
          ? 'Você é o admin. Antes de sair, passe o admin pra alguém: toque no nome da pessoa na lista acima.'
          : alone
            ? `Você é a única pessoa em ${name}. Saindo, o grupo é apagado com todos os treinos.`
            : `Sair de ${name}? Você some do ranking. Pra voltar, é só pedir de novo com o código.`}
      </p>
      {blocked ? (
        <button type="button" onClick={() => setAsking(false)} className="h-11 rounded-[10px] bg-surface-2 text-[13px] font-semibold text-chalk">
          Entendi
        </button>
      ) : (
        <div className="grid grid-cols-2 gap-1.5">
          <button type="button" onClick={() => setAsking(false)} className="h-11 rounded-[10px] text-[13px] font-semibold text-muted">
            Ficar
          </button>
          <button type="button" disabled={busy} onClick={onLeave} className="h-11 rounded-[10px] bg-warn text-[13px] font-semibold text-ink disabled:opacity-60">
            {alone ? 'Apagar e sair' : 'Sair do grupo'}
          </button>
        </div>
      )}
    </div>
  )
}
