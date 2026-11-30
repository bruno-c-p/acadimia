import { useState } from 'react'
import type { Day } from '../lib/score'
import { BackLink, Eyebrow, Screen, SectionLabel, TextButton, Title } from '../lib/ui'

/** The group's invite code, with copy and share, and who is already in. */
export default function Invite({ day, onSignOut }: { day: Day; onSignOut: () => void }) {
  const [copied, setCopied] = useState(false)
  const link = `${window.location.origin}/?codigo=${day.group.code}`
  const canShare = typeof navigator.share === 'function'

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
      <div className="-mt-2">
        <BackLink href="#/" label="Voltar para o treino do dia" />
      </div>
      <div className="mt-1 flex flex-col gap-1.5">
        <Eyebrow>{day.group.name}</Eyebrow>
        <Title>Chame a galera</Title>
        <p className="m-0 text-[15px] leading-[1.45] text-muted">Mande o código ou o link. Quem entrar já aparece no placar.</p>
      </div>

      <div className="mt-6 flex flex-col items-center gap-1 rounded-[20px] bg-lime px-4 pt-5 pb-4 text-ink">
        <span className="text-xs font-semibold tracking-[0.08em] uppercase">Código do grupo</span>
        <span className="mr-[-0.16em] font-display text-7xl leading-none font-bold tracking-[0.16em]">{day.group.code}</span>
        <button type="button" onClick={() => void copy()} className="pressable relative mt-2.5 h-12 w-full rounded-xl bg-ink text-[15px] font-semibold text-chalk">
          <span aria-live="polite" className="sr-only">{copied ? 'Código copiado' : 'Copiar código'}</span>
          <span aria-hidden="true" className="morph-label" data-hidden={copied}>
            Copiar código
          </span>
          <span aria-hidden="true" className="morph-label" data-hidden={!copied}>
            ✓ Código copiado
          </span>
        </button>
      </div>

      {canShare && (
        <button type="button" onClick={() => void share()} className="pressable mt-2.5 flex h-[52px] items-center justify-center rounded-[14px] border border-line-strong text-[15px] font-semibold text-chalk">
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
            <span className="flex-1 truncate text-[15px] font-semibold">{member.nickname}</span>
            {member.isMe && <span className="rounded-md bg-surface-2 px-2 py-1 text-xs font-semibold text-lime">Você</span>}
          </li>
        ))}
        {day.members.length === 1 && (
          <li className="flex h-14 items-center rounded-xl border border-dashed border-line-strong px-3.5 text-sm text-muted">Esperando o primeiro amigo entrar…</li>
        )}
      </ul>

      <div className="mt-auto flex flex-col gap-1 pt-6">
      {day.isAdmin && (
        <a href="#/montar" className="pressable flex h-14 items-center justify-center rounded-2xl bg-chalk font-display text-[22px] font-bold tracking-[0.03em] text-ink uppercase no-underline">
          Montar treino
        </a>
      )}
        <TextButton type="button" onClick={onSignOut} className="text-muted">
          Sair desta conta
        </TextButton>
      </div>
    </Screen>
  )
}
