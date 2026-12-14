import { useMutation, useQuery } from 'convex/react'
import { useState, type FormEvent } from 'react'
import { TextBone } from '../lib/skeleton'
import { api } from '../../convex/_generated/api'
import { cleanInput } from '../lib/cleanInput'
import { useAction } from '../lib/errors'
import { selectGroup } from '../lib/group'
import { recallNickname } from '../lib/nickname'
import { navigate } from '../lib/router'
import { BackButton, BackLink, ErrorNote, Field, Header, PrimaryButton, Screen, TextButton } from '../lib/ui'

export default function GroupGate({ onSignOut, extra = false }: { onSignOut: () => void; extra?: boolean }) {
  const [mode, setMode] = useState<'join' | 'create'>('join')
  const join = useMutation(api.groups.join)
  const create = useMutation(api.groups.create)
  const createSolo = useMutation(api.groups.createSolo)
  const [code, setCode] = useState(() => (new URLSearchParams(window.location.search).get('codigo') ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))
  const found = useQuery(api.groups.preview, mode === 'join' && code.length === 6 ? { code } : 'skip')
  const [groupName, setGroupName] = useState('')
  const [nickname, setNickname] = useState(recallNickname)
  const { busy, error, setError, run } = useAction()

  function submit(event: FormEvent) {
    event.preventDefault()
    void run(async () => {
      if (mode === 'join') {
        const { groupId, pending } = await join({ code, nickname })
        if (!pending) selectGroup(groupId)
        navigate(pending && extra ? '#/convidar' : '#/')
      } else {
        const { groupId } = await create({ name: groupName, nickname })
        selectGroup(groupId)
        navigate('#/convidar')
      }
    })
  }

  function startSolo() {
    void run(async () => {
      const { groupId } = await createSolo({ nickname: nickname.trim() === '' ? 'Eu' : nickname })
      selectGroup(groupId)
      navigate('#/')
    })
  }

  const ready = nickname.trim() !== '' && (mode === 'join' ? code.trim().length === 6 : groupName.trim() !== '')

  return (
    <Screen>
      <Header
        back={
          mode === 'create' ? (
            <BackButton onClick={() => { setMode('join'); setError(null) }} label="Voltar para entrar com código" />
          ) : extra ? (
            <BackLink href="#/convidar" label="Voltar para o grupo" />
          ) : undefined
        }
        title={mode === 'join' ? 'Entrar no grupo' : 'Criar grupo'}
      />

      <form onSubmit={submit} className="mt-8 flex flex-1 flex-col gap-6">
        {mode === 'join' ? (
          <Field
            id="codigo"
            label="Código do grupo"
            value={code}
            onChange={(event) => setCode(cleanInput(event, (text) => text.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)))}
            autoComplete="off"
            autoCapitalize="characters"
            className="h-16 text-center font-display text-xl font-bold tracking-widest uppercase"
            hint={
              code.length < 6
                ? undefined
                : found === undefined
                  ? <TextBone>Academia · 3 pessoas</TextBone>
                  : found === null
                    ? 'Nenhum grupo com esse código.'
                    : `${found.name} · ${found.members === 1 ? '1 pessoa' : `${found.members} pessoas`}`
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

        <div className="mt-auto flex flex-col gap-2 pt-8">
          {error !== null && <ErrorNote>{error}</ErrorNote>}
          <PrimaryButton type="submit" disabled={busy || !ready}>
            {mode === 'join' ? 'Pedir pra entrar' : 'Criar grupo'}
          </PrimaryButton>
          {mode === 'join' && (
            <TextButton type="button" onClick={() => { setMode('create'); setError(null) }}>
              Criar um grupo
            </TextButton>
          )}
          {mode === 'join' && (
            <TextButton type="button" disabled={busy} onClick={startSolo}>
              Treinar sozinho
            </TextButton>
          )}
          {!extra && (
            <TextButton type="button" onClick={onSignOut} tone="muted">
              Sair desta conta
            </TextButton>
          )}
        </div>
      </form>
    </Screen>
  )
}
