import { getItem, setItem } from './storage'

const KEY = 'acadimia.nickname'

/** The nickname typed at sign-in, reused as the default name on the scoreboard. */
export function rememberNickname(nickname: string) {
  setItem(KEY, nickname)
}

export function recallNickname(): string {
  return getItem(KEY) ?? ''
}
