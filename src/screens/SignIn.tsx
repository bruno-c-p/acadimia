import { useSignInWithUsernamePasskey } from '@convex-dev/auth/methods/username-passkey/react'
import { useState, type FormEvent } from 'react'
import { api } from '../../convex/_generated/api'
import { messageFor } from '../lib/errors'
import { rememberNickname } from '../lib/nickname'
import { ErrorNote, Field, PrimaryButton, Screen } from '../lib/ui'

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
      <h1 className="m-0 mt-12 font-display text-2xl font-bold uppercase">Acadimia</h1>

      <form onSubmit={submit} className="mt-auto flex flex-col gap-4 pt-12">
        <Field
          id="apelido"
          label="Seu apelido"
          value={nickname}
          onChange={(event) => setNickname(event.target.value)}
          autoComplete="username webauthn"
          autoCapitalize="none"
          maxLength={16}
          required
          disabled={pending}
        />
        {error !== null && <ErrorNote>{error}</ErrorNote>}
        <PrimaryButton type="submit" disabled={pending || nickname.trim() === ''}>
          {pending ? 'Confirme no aparelho…' : 'Entrar com passkey'}
        </PrimaryButton>
      </form>
    </Screen>
  )
}
