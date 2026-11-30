import { useState } from 'react'
import type { Id } from '../../convex/_generated/dataModel'
import { selectGroup } from '../lib/group'
import { navigate } from '../lib/router'
import type { Day } from '../lib/score'
import { BackLink, Eyebrow, Screen, SectionLabel, TextButton, Title } from '../lib/ui'

/** The group's invite code, with copy and share, and who is already in. */
type Props = {
  day: Day
  groupId: Id<'groups'>
  groups?: { groupId: Id<'groups'>; name: string }[]
  onSignOut: () => void
}

export default function Invite({ day, groupId, groups, onSignOut }: Props) {
  const [copied, setCopied] = useState(false)
  const link = `${window.location.origin}/?codigo=${day.group.code}`
  const canShare = typeof navigator.share === 'function'
  // Right after creating the group, this screen is the second step of the setup.
  const justCreated = day.isAdmin && day.members.length === 1 && day.workout === null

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
        <p className="m-0 text-[15px] leading-[1.45] text-muted">Mande o código ou o link. Quem entrar já aparece no placar.</p>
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

      <div className="mt-[26px] mb-2.5">
        <SectionLabel>
          No grupo · {day.members.length} {day.members.length === 1 ? 'pessoa' : 'pessoas'}
        </SectionLabel>
      </div>
      <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
        {day.members.map((member) => (
          <li key={member.userId} className="flex h-14 items-center gap-3 rounded-xl bg-surface px-3.5">
            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-2 font-display text-[15px] font-bold ${member.isMe ? 'border-2 border-lime' : ''}`}>
              {member.nickname.slice(0, 2).toUpperCase()}
            </span>
            <span className="flex-1 truncate text-[15px] font-semibold">{member.isMe ? 'Você' : member.nickname}</span>
            {member.isAdmin && <span className="rounded-md bg-surface-2 px-2 py-1 text-xs font-semibold text-lime">Admin</span>}
          </li>
        ))}
        {day.members.length === 1 && (
          <li className="flex h-14 items-center rounded-xl border border-dashed border-line-strong px-3.5 text-sm text-muted">Esperando o primeiro amigo entrar…</li>
        )}
      </ul>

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
          <TextButton type="button" onClick={onSignOut} className="text-muted">
            Sair desta conta
          </TextButton>
        )}
      </div>
    </Screen>
  )
}
