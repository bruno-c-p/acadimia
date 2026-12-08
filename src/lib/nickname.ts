import { getItem, setItem } from './storage'

const KEY = 'acadimia.nickname'

export function rememberNickname(nickname: string) {
  setItem(KEY, nickname)
}

export function recallNickname(): string {
  return getItem(KEY) ?? ''
}
