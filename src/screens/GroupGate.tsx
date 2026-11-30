import { useMutation } from 'convex/react'
import { useState, type FormEvent } from 'react'
import { api } from '../../convex/_generated/api'
import { messageFor } from '../lib/errors'
import { recallNickname } from '../lib/nickname'
import { navigate } from '../lib/router'
import { ErrorNote, Eyebrow, Field, PrimaryButton, Reveal, Screen, TextButton, Title } from '../lib/ui'

/** Signed in but in no group yet: join one by code, or create one and become its admin. */
export default function GroupGate({ onSignOut }: { onSignOut: () => void }) {
  const [mode, setMode] = useState<'join' | 'create'>('join')
  const join = useMutation(api.groups.join)
  const create = useMutation(api.groups.create)
  // An invite link carries the code as ?codigo=XXXXXX.
  const [code, setCode] = useState(() => (new URLSearchParams(window.location.search).get('codigo') ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))
  const [groupName, setGroupName] = useState('')
  const [nickname, setNickname] = useState(recallNickname)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setBusy(true)
    try {
      if (mode === 'join') await join({ code, nickname })
      else {
        await create({ name: groupName, nickname })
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
      <div className="flex flex-col gap-1.5 pt-6">
        <Eyebrow>{mode === 'join' ? 'Falta só o grupo' : 'Você vira o admin'}</Eyebrow>
        <Title>{mode === 'join' ? 'Entrar no grupo' : 'Criar grupo'}</Title>
        <p className="m-0 text-[15px] leading-[1.45] text-muted">
          {mode === 'join'
            ? 'Peça o código de 6 letras pra quem criou o grupo.'
            : 'Só você monta o treino de cada dia, e também entra no ranking como todo mundo.'}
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

        <div className="mt-auto flex flex-col gap-1 pt-6">
          <Reveal gap={4}>{error !== null && <ErrorNote>{error}</ErrorNote>}</Reveal>
          <PrimaryButton type="submit" disabled={busy || !ready}>
            {mode === 'join' ? 'Entrar na disputa' : 'Criar grupo'}
          </PrimaryButton>
          <TextButton type="button" onClick={() => { setMode(mode === 'join' ? 'create' : 'join'); setError(null) }}>
            {mode === 'join' ? 'Criar um grupo novo (você vira admin)' : 'Já tenho um código'}
          </TextButton>
          <TextButton type="button" onClick={onSignOut} className="text-muted">
            Sair desta conta
          </TextButton>
        </div>
      </form>
    </Screen>
  )
}
