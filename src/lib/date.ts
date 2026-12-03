function key(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

/** Today's date on this phone as YYYY-MM-DD, the key of the day's workout. */
export function todayKey(now = new Date()): string {
  return key(now)
}

/** Today and the following days, for the admin's day picker. */
export function upcomingDays(count: number, now = new Date()): { key: string; weekday: string; day: number }[] {
  return Array.from({ length: count }, (_, offset) => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset)
    return {
      key: key(date),
      weekday: date.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', ''),
      day: date.getDate(),
    }
  })
}

/** Monday to Sunday of the current week. */
export function weekRange(now = new Date()): { from: string; to: string } {
  const sinceMonday = (now.getDay() + 6) % 7
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - sinceMonday)
  const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6)
  return { from: key(monday), to: key(sunday) }
}

/** "seg · 30 nov" */
export function shortDate(dateKey: string): string {
  const [year, month, day] = dateKey.split('-').map(Number)
  const date = new Date(year, month - 1, day)
  const weekday = date.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')
  const monthName = date.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')
  return `${weekday} · ${day} ${monthName}`
}

/** "quarta, 2 dez" */
export function longDate(dateKey: string): string {
  const [year, month, day] = dateKey.split('-').map(Number)
  const date = new Date(year, month - 1, day)
  const weekday = date.toLocaleDateString('pt-BR', { weekday: 'long' }).replace('-feira', '')
  const monthName = date.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')
  return `${weekday}, ${day} ${monthName}`
}

export function formatKg(value: number): string {
  return value.toLocaleString('pt-BR', { maximumFractionDigits: 1 })
}

/** "terça", "sábado": the weekday of a date, without "-feira". */
export function weekdayName(dateKey: string): string {
  const [year, month, day] = dateKey.split('-').map(Number)
  return new Date(year, month - 1, day).toLocaleDateString('pt-BR', { weekday: 'long' }).replace('-feira', '')
}

/** The date `offset` days after (or before, if negative) a YYYY-MM-DD key. */
export function shiftDay(dateKey: string, offset: number): string {
  const [year, month, day] = dateKey.split('-').map(Number)
  return key(new Date(year, month - 1, day + offset))
}
