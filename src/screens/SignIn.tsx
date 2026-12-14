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
      <h1 className="pt-12 display-xl uppercase">Acadimia</h1>

      <form onSubmit={submit} className="mt-8 flex flex-col gap-4">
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
          {pending ? 'Confirme no aparelho…' : 'Entrar ou criar conta'}
        </PrimaryButton>
      </form>
    </Screen>
  )
}
