import { useSignInWithUsernamePasskey } from '@convex-dev/auth/methods/username-passkey/react'
import { useState, type FormEvent } from 'react'
import { api } from '../../convex/_generated/api'
import { messageFor } from '../lib/errors'
import { rememberNickname } from '../lib/nickname'
import { ErrorNote, Field, PrimaryButton, Reveal, Screen } from '../lib/ui'

/** Nickname + passkey. A free nickname creates the account; a known one signs in. */
export default function SignIn() {
  const { signIn, pending } = useSignInWithUsernamePasskey(api.auth)
  const [nickname, setNickname] = useState('')
  const [error, setError] = useState<string | null>(null)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    const username = nickname.trim()
    const result = await signIn({ username })
    if (result.status === 'error') {
      setError(messageFor(result.userError.error))
      return
    }
    rememberNickname(username)
  }

  return (
    <Screen>
      <div className="flex flex-col gap-3.5 pt-12">
        <div className="flex h-16 w-16 items-center justify-center rounded-[18px] bg-lime text-ink">
          <svg aria-hidden="true" width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12" />
          </svg>
        </div>
        <h1 className="m-0 font-display text-7xl leading-[0.9] font-bold tracking-[0.01em] uppercase">Acadimia</h1>
        <p className="m-0 text-base leading-[1.45] text-muted">
          Um treino por dia, o mesmo pra todo mundo. Quem move mais peso, sobe no ranking.
        </p>
      </div>

      <form onSubmit={submit} className="mt-10 flex flex-col gap-5">
        <Field
          id="apelido"
          label="Seu apelido"
          hint="Apelido novo cria sua conta. Se já for seu, você entra com a passkey deste aparelho."
          value={nickname}
          onChange={(event) => setNickname(event.target.value)}
          placeholder="Como te chamam na academia"
          autoComplete="username webauthn"
          autoCapitalize="none"
          maxLength={16}
          required
          disabled={pending}
        />
        <Reveal gap={20}>{error !== null && <ErrorNote>{error}</ErrorNote>}</Reveal>
        <PrimaryButton type="submit" disabled={pending || nickname.trim() === ''}>
          {pending ? 'Confirme no aparelho…' : 'Entrar com passkey'}
        </PrimaryButton>
      </form>

      <p className="mt-auto mb-0 rounded-[14px] bg-surface px-4 py-3.5 text-[13px] leading-[1.4] text-muted">
        Sem senha: você confirma com digital, rosto ou o bloqueio de tela do celular.
      </p>
    </Screen>
  )
}
