import { useMutation } from 'convex/react'
import { useState, type FormEvent } from 'react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'
import { useAction } from '../lib/errors'
import { rememberNickname } from '../lib/nickname'
import { ErrorNote, Field, PrimaryButton, TextButton } from '../lib/ui'
import { BottomSheet } from './BottomSheet'

export default function NameSheet({ groupId, current, onClose }: { groupId: Id<'groups'>; current: string; onClose: () => void }) {
  const rename = useMutation(api.groups.rename)
  const [value, setValue] = useState(current)
  const { busy: saving, error, run } = useAction()
  const trimmed = value.trim().replace(/\s+/g, ' ')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving || trimmed === '') return
    // Fecha pelo dialog, e não desmontando, pro foco voltar pro botão que abriu.
    const dialog = event.currentTarget.closest('dialog')
    const saved = trimmed === current || (await run(async () => rememberNickname((await rename({ groupId, nickname: trimmed })).nickname)))
    if (saved) dialog?.close()
  }

  return (
    <BottomSheet title="Editar nome" onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <Field
          id="profile-nickname"
          label="Seu nome no grupo"
          hint="É assim que você aparece no ranking e nos cards deste grupo."
          value={value}
          onChange={(event) => setValue(event.target.value)}
          maxLength={16}
          autoFocus
          autoComplete="nickname"
          enterKeyHint="done"
          className="bg-ink!"
        />
        {error !== null && <ErrorNote>{error}</ErrorNote>}
        <PrimaryButton type="submit" disabled={saving || trimmed === ''}>
          {saving ? 'Salvando…' : 'Salvar'}
        </PrimaryButton>
        <TextButton type="button" disabled={saving} className="h-10 text-muted" onClick={(event) => event.currentTarget.closest('dialog')?.close()}>
          Cancelar
        </TextButton>
      </form>
    </BottomSheet>
  )
}
