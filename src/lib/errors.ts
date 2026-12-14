import { ConvexError } from 'convex/values'
import { useState } from 'react'

const MESSAGES: Record<string, string> = {
  USERNAME_TOO_SHORT: 'Apelido curto demais.',
  USERNAME_TOO_LONG: 'Apelido longo demais.',
  USERNAME_HAS_SURROUNDING_WHITESPACE: 'Tire os espaços do começo e do fim do apelido.',
  USERNAME_HAS_INVALID_CHARACTERS: 'Use só letras, números, ponto, hífen ou sublinhado no apelido.',
  USERNAME_TAKEN: 'Esse apelido acabou de ser pego. Escolha outro.',
  CEREMONY_ABORTED: 'Não deu pra confirmar a passkey. Tente de novo ou, se esse apelido já é de outra pessoa, escolha outro.',
  UNKNOWN_CREDENTIAL: 'Esse apelido já existe e a passkey deste aparelho não é dele. Escolha outro apelido.',
  CHALLENGE_EXPIRED: 'Demorou demais. Tente de novo.',
  WEBAUTHN_UNSUPPORTED: 'Este navegador não suporta passkey.',
  ALREADY_PENDING: 'Já tem uma confirmação em andamento.',
  NOT_SIGNED_IN: 'Sua sessão acabou. Entre de novo.',
  GROUP_NOT_FOUND: 'Não achei nenhum grupo com esse código.',
  NAME_REQUIRED: 'Preencha o nome.',
  NAME_TOO_LONG: 'Nome longo demais.',
  NOT_A_MEMBER: 'Você não está nesse grupo.',
  REQUEST_NOT_FOUND: 'Esse pedido não existe mais.',
  NOT_ADMIN: 'Só o admin pode fazer isso.',
  NO_EXERCISES: 'Adicione pelo menos um exercício antes de publicar.',
  LAST_EXERCISE: 'O treino já foi publicado e precisa de pelo menos um exercício. Adicione outro antes de remover este.',
  BAD_SETS: 'Número de séries inválido.',
  EXERCISE_NOT_FOUND: 'Esse exercício foi removido do treino.',
  WORKOUT_NOT_PUBLISHED: 'O treino ainda não foi publicado.',
  ALL_SETS_REQUIRED: 'Faltou preencher alguma série.',
  TOO_MANY_SETS: 'Esse exercício tem menos séries agora.',
  BAD_KG: 'Carga inválida.',
  BAD_REPS: 'Repetições inválidas.',
  ADMIN_MUST_TRANSFER: 'Passe o admin pra alguém antes de sair do grupo.',
  CANNOT_REMOVE_SELF: 'Pra sair, use "Sair do grupo".',
  MEMBER_NOT_FOUND: 'Essa pessoa não está mais no grupo.',
  SETS_ALREADY_LOGGED: 'Já tem gente com séries lançadas além desse número. Escolha mais séries.',
  SAME_DAY: 'Escolha outro dia pra copiar.',
  WORKOUT_NOT_FOUND: 'Não achei o treino desse dia.',
  NOT_SOLO: 'A importação só funciona no seu treino solo.',
  TOO_MANY_DAYS: 'Dias demais de uma vez. Tente de novo.',
  BAD_DATE: 'Data inválida.',
}

const FALLBACK = 'Algo deu errado. Tente de novo.'

export function messageFor(error: unknown): string {
  if (typeof error === 'string') return MESSAGES[error] ?? FALLBACK
  if (error instanceof ConvexError && typeof error.data === 'string') return MESSAGES[error.data] ?? FALLBACK
  return FALLBACK
}

export type ActionState = { status: 'idle' } | { status: 'busy' } | { status: 'failed'; message: string }

export function useAction() {
  const [state, setState] = useState<ActionState>({ status: 'idle' })

  async function run(action: () => Promise<unknown>): Promise<boolean> {
    setState({ status: 'busy' })
    try {
      await action()
      setState({ status: 'idle' })
      return true
    } catch (caught) {
      setState({ status: 'failed', message: messageFor(caught) })
      return false
    }
  }

  function setError(message: string | null) {
    setState(message === null ? { status: 'idle' } : { status: 'failed', message })
  }

  return { state, busy: state.status === 'busy', error: state.status === 'failed' ? state.message : null, setError, run }
}
