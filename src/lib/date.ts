/** Today's date on this phone as YYYY-MM-DD, the key of the day's workout. */
export function todayKey(now = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

export function formatKg(value: number): string {
  return value.toLocaleString('pt-BR')
}
