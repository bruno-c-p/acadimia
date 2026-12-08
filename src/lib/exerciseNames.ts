export function nameKey(name: string): string {
  return name.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().replace(/\s+/g, ' ').toLowerCase()
}

export function suggestNames(typed: string, names: readonly string[], limit = 5): string[] {
  const query = nameKey(typed)
  if (query === '') return []
  const tokens = query.split(' ')
  const starts: string[] = []
  const others: string[] = []
  for (const name of names) {
    const key = nameKey(name)
    if (key === query) return []
    const words = key.split(' ')
    if (!tokens.every((token) => words.some((word) => word.startsWith(token)))) continue
    if (key.startsWith(query)) starts.push(name)
    else others.push(name)
  }
  return [...starts, ...others].slice(0, limit)
}
