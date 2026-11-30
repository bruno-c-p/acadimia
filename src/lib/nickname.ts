const KEY = 'acadimia.nickname'

/** The nickname typed at sign-in, reused as the default name on the scoreboard. */
export function rememberNickname(nickname: string) {
  try {
    localStorage.setItem(KEY, nickname)
  } catch {
    // private mode: the group screen just starts with an empty field
  }
}

export function recallNickname(): string {
  try {
    return localStorage.getItem(KEY) ?? ''
  } catch {
    return ''
  }
}
