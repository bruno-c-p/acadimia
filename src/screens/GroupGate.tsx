import { useMutation, useQuery } from 'convex/react'
import { useState, type FormEvent } from 'react'
import { TextBone } from '../lib/skeleton'
import { api } from '../../convex/_generated/api'
import { messageFor } from '../lib/errors'
import { selectGroup } from '../lib/group'
import { recallNickname } from '../lib/nickname'
import { navigate } from '../lib/router'
import { BackLink, ErrorNote, Eyebrow, Field, PrimaryButton, Screen, TextButton, Title } from '../lib/ui'

const ADMIN_FACTS = [
  'Só você monta e publica o treino de cada dia.',
  'Você também treina e entra no ranking como todo mundo.',
  'Quem tiver o código pede pra entrar, e você aceita ou recusa.',
]

// Already opened from the home screen: no need to suggest installing.
const INSTALLED = window.matchMedia('(display-mode: standalone)').matches

/**
 * Join a group by code, or create one and become its admin. Shown to someone
 * in no group yet, and (`extra`) to someone adding another group.
 */
export default function GroupGate({ onSignOut, extra = false }: { onSignOut: () => void; extra?: boolean }) {
  const [mode, setMode] = useState<'join' | 'create'>('join')
  const join = useMutation(api.groups.join)
  const create = useMutation(api.groups.create)
  // An invite link carries the code as ?codigo=XXXXXX.
  const [code, setCode] = useState(() => (new URLSearchParams(window.location.search).get('codigo') ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))
  const found = useQuery(api.groups.preview, mode === 'join' && code.length === 6 ? { code } : 'skip')
  const [groupName, setGroupName] = useState('')
  const [nickname, setNickname] = useState(recallNickname)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setBusy(true)
    try {
      if (mode === 'join') {
        const { groupId, pending } = await join({ code, nickname })
        // Not in yet: the admin has to accept. The waiting state shows on the next screen.
        if (!pending) selectGroup(groupId)
        navigate(pending && extra ? '#/convidar' : '#/')
      } else {
        const { groupId } = await create({ name: groupName, nickname })
        selectGroup(groupId)
        navigate('#/convidar')
      }
    } catch (caught) {
      setError(messageFor(caught))
    } finally {
      setBusy(false)
    }
  }

  const ready = nickname.trim() !== '' && (mode === 'join' ? code.trim().length === 6 : groupName.trim() !== '')

  return (
    <Screen>
      {mode === 'create' && (
        <div className="-mt-2 flex items-center justify-between">
          <button
            type="button"
            aria-label="Voltar para entrar com código"
            onClick={() => { setMode('join'); setError(null) }}
            className="-ml-2 flex h-11 w-11 items-center justify-center text-chalk"
          >
            <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </button>
          <Eyebrow>Passo 1 de 2</Eyebrow>
          <span className="w-11" />
        </div>
      )}
      {mode === 'join' && extra && (
        <div className="-mt-2">
          <BackLink href="#/convidar" label="Voltar para o grupo" />
        </div>
      )}
      <div className={`flex flex-col gap-1.5 ${mode === 'join' && !extra ? 'pt-6' : 'pt-2'}`}>
        {mode === 'join' && <Eyebrow>{extra ? 'Mais um grupo' : 'Falta só o grupo'}</Eyebrow>}
        <Title>{mode === 'join' ? 'Entrar no grupo' : 'Criar grupo'}</Title>
        <p className="m-0 text-[15px] leading-[1.45] text-muted">
          {mode === 'join'
            ? 'Peça o código de 6 letras pra quem criou o grupo. O admin aceita seu pedido.'
            : 'Dê um nome pra disputa. O código de convite aparece no próximo passo.'}
        </p>
      </div>

      <form onSubmit={submit} className="mt-7 flex flex-1 flex-col gap-[18px]">
        {mode === 'join' ? (
          <Field
            id="codigo"
            label="Código do grupo"
            value={code}
            onChange={(event) => setCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
            autoComplete="off"
            autoCapitalize="characters"
            className="h-16 text-center font-display text-4xl font-bold tracking-[0.3em] uppercase"
            hint={
              code.length < 6
                ? undefined
                : found === undefined
                  ? <TextBone>Grupo "Academia" · 3 pessoas já estão dentro</TextBone>
                  : found === null
                    ? 'Não achei nenhum grupo com esse código.'
                    : `Grupo "${found.name}" · ${found.members === 1 ? '1 pessoa já está dentro' : `${found.members} pessoas já estão dentro`}`
            }
            required
          />
        ) : (
          <Field
            id="grupo"
            label="Nome do grupo"
            value={groupName}
            onChange={(event) => setGroupName(event.target.value)}
            maxLength={24}
            autoComplete="off"
            className="text-lg font-semibold"
            required
          />
        )}
        <Field
          id="apelido-placar"
          label="Seu apelido no placar"
          value={nickname}
          onChange={(event) => setNickname(event.target.value)}
          maxLength={16}
          autoComplete="nickname"
          required
        />

        {mode === 'create' && (
          <div className="flex flex-col gap-3 rounded-2xl bg-surface p-4">
            <span className="text-xs font-semibold tracking-[0.08em] text-lime uppercase">Você vira o admin</span>
            {ADMIN_FACTS.map((fact) => (
              <div key={fact} className="flex items-start gap-2.5 text-sm leading-[1.4]">
                <svg aria-hidden="true" className="mt-px shrink-0 text-lime" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 12.5l4.5 4.5L19 7.5" />
                </svg>
                <span>{fact}</span>
              </div>
            ))}
          </div>
        )}

        <div className="mt-auto flex flex-col gap-1 pt-6">
          {mode === 'join' && !extra && !INSTALLED && (
            <div className="mb-3 flex items-center gap-3 rounded-[14px] bg-surface px-4 py-3.5">
              <svg aria-hidden="true" className="shrink-0 text-muted" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 4v11M8 11l4 4 4-4M5 20h14" />
              </svg>
              <span className="text-[13px] leading-[1.4] text-muted">Adicione à tela inicial pra abrir como app e funcionar sem sinal na academia.</span>
            </div>
          )}
          {error !== null && <ErrorNote>{error}</ErrorNote>}
          <PrimaryButton type="submit" disabled={busy || !ready}>
            {mode === 'join' ? 'Pedir pra entrar' : 'Criar grupo'}
          </PrimaryButton>
          {mode === 'join' && (
            <TextButton type="button" onClick={() => { setMode('create'); setError(null) }}>
              Criar um grupo novo (você vira admin)
            </TextButton>
          )}
          {!extra && (
            <TextButton type="button" onClick={onSignOut} className="text-muted">
              Sair desta conta
            </TextButton>
          )}
        </div>
      </form>
    </Screen>
  )
}
