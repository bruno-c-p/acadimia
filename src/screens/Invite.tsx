import { useMutation } from 'convex/react'
import { useState } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { count } from '../lib/date'
import { useAction } from '../lib/errors'
import { useFocusLater } from '../lib/focus'
import { forgetGroup, selectGroup } from '../lib/group'
import { navigate } from '../lib/router'
import { clearSnapshot } from '../lib/snapshot'
import { initials, type Day } from '../lib/score'
import { BackLink, ErrorNote, Eyebrow, Icon, Screen, SectionLabel, TextButton, Title } from '../lib/ui'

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
  const focus = useFocusLater()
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
      {!justCreated && (
        <div className="-mt-2">
          <BackLink href="#/" label="Voltar para o treino do dia" />
        </div>
      )}
      <div className="mt-1 flex flex-col gap-1.5">
        <Eyebrow>{justCreated ? `Passo 2 de 2 · ${day.group.name} criado` : day.group.name}</Eyebrow>
        <Title>{solo ? 'Seus grupos' : 'Chame a galera'}</Title>
        <p className="m-0 text-[15px] leading-[1.45] text-muted">
          {solo ? 'Este é o seu treino solo: só você vê. Pra disputar com amigos, entre num grupo ou crie um.' : 'Mande o código ou o link. Quem usar pede pra entrar, e o admin aceita.'}
        </p>
      </div>

      {!solo && (
      <>

      <div className="mt-6 flex flex-col items-center gap-1 rounded-[20px] bg-lime [--focus-ring:var(--color-ink)] px-4 pt-5 pb-4 text-ink">
        <span className="text-xs font-semibold tracking-[0.08em] uppercase">Código do grupo</span>
        <span className="mr-[-0.16em] font-display text-7xl leading-none font-bold tracking-[0.16em]">{day.group.code}</span>
        <button type="button" onClick={() => void copy()} className="mt-2.5 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-ink text-[15px] font-semibold text-chalk">
          <Icon size={18}>
            <rect x="9" y="9" width="11" height="11" rx="2" />
            <path d="M5 15V6a2 2 0 0 1 2-2h9" />
          </Icon>
          <span aria-live="polite">{copied ? 'Código copiado' : 'Copiar código'}</span>
        </button>
      </div>

      {canShare && (
        <button type="button" onClick={() => void share()} className="mt-2.5 flex h-[52px] items-center justify-center gap-2 rounded-[14px] border border-line-strong text-[15px] font-semibold text-chalk">
          <Icon d="M12 15V4M8 8l4-4 4 4M5 13v6h14v-6" size={18} />
          Compartilhar link de convite
        </button>
      )}

      {requests.length > 0 && (
        <>
          <div className="mt-[26px] mb-2.5">
            <SectionLabel>
              Pedindo pra entrar · {count(requests.length, 'pessoa', 'pessoas')}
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
          No grupo · {count(day.members.length, 'pessoa', 'pessoas')}
        </SectionLabel>
      </div>
      <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
        {day.members.map((member, index) => {
          const manageable = day.isAdmin && !member.isMe
          const open = manageable && openMember === member.userId
          const badge = (
            <>
              <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-2 font-display text-[15px] font-bold ${member.isMe ? 'border-2 border-lime' : ''}`}>
                {initials(member.nickname)}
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
                ref={focus.target(`member-${member.userId}`)}
                type="button"
                aria-expanded={open}
                aria-label={`Opções de ${member.nickname}`}
                onClick={() => toggleMember(member.userId)}
                className="flex h-14 items-center gap-3 px-3.5 text-left text-chalk"
              >
                {badge}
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
                    const neighbor = day.members.slice(index + 1).find((other) => !other.isMe) ?? day.members.slice(0, index).reverse().find((other) => !other.isMe)
                    if (neighbor !== undefined) focus.later(`member-${neighbor.userId}`)
                    setOpenMember(null)
                  })}
                />
              )}
            </li>
          )
        })}
        {day.members.length === 1 && (
          <li className="flex h-14 items-center rounded-xl border border-dashed border-line-strong px-3.5 text-sm text-muted">Esperando o primeiro amigo entrar…</li>
        )}
      </ul>
      </>
      )}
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
        {day.isAdmin && !solo && (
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
            <TextButton type="button" onClick={onSignOut} className="text-muted">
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
  const focus = useFocusLater()
  function ask(next: 'admin' | 'remove' | null) {
    focus.later(next === null ? (asking ?? 'admin') : 'cancel')
    setAsking(next)
  }

  if (asking === null) {
    return (
      <div className="grid grid-cols-2 gap-1.5 px-2 pb-2">
        <button ref={focus.target('admin')} type="button" onClick={() => ask('admin')} className="h-11 rounded-[10px] border border-line-strong text-[13px] font-semibold text-chalk">
          Passar admin
        </button>
        <button ref={focus.target('remove')} type="button" onClick={() => ask('remove')} className="h-11 rounded-[10px] border border-warn text-[13px] font-semibold text-warn">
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
        <button ref={focus.target('cancel')} type="button" onClick={() => ask(null)} className="h-11 rounded-[10px] text-[13px] font-semibold text-muted">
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

function LeaveGroup({ solo, name, blocked, alone, busy, onLeave }: { solo: boolean; name: string; blocked: boolean; alone: boolean; busy: boolean; onLeave: () => void }) {
  const [asking, setAsking] = useState(false)
  const focus = useFocusLater()
  function ask(next: boolean) {
    focus.later(next ? 'stay' : 'leave')
    setAsking(next)
  }

  if (!asking) {
    return (
      <TextButton buttonRef={focus.target('leave')} type="button" onClick={() => ask(true)} className="text-warn">
        {solo ? 'Apagar treino solo' : 'Sair do grupo'}
      </TextButton>
    )
  }

  return (
    <div className="mb-1 flex flex-col gap-2.5 rounded-2xl border border-line-strong p-3.5">
      <p className="m-0 text-sm leading-[1.45]">
        {blocked
          ? 'Você é o admin. Antes de sair, passe o admin pra alguém: toque no nome da pessoa na lista acima.'
          : solo
            ? 'Apagar o treino solo com todos os treinos e séries dele? Não dá pra desfazer.'
            : alone
            ? `Você é a única pessoa em ${name}. Saindo, o grupo é apagado com todos os treinos.`
            : `Sair de ${name}? Você some do ranking. Pra voltar, é só pedir de novo com o código.`}
      </p>
      {blocked ? (
        <button ref={focus.target('stay')} type="button" onClick={() => ask(false)} className="h-11 rounded-[10px] bg-surface-2 text-[13px] font-semibold text-chalk">
          Entendi
        </button>
      ) : (
        <div className="grid grid-cols-2 gap-1.5">
          <button ref={focus.target('stay')} type="button" onClick={() => ask(false)} className="h-11 rounded-[10px] text-[13px] font-semibold text-muted">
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
