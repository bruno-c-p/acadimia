function key(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

function parse(dateKey: string): Date {
  const [year, month, day] = dateKey.split('-').map(Number)
  return new Date(year, month - 1, day)
}

function monthName(date: Date): string {
  return date.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')
}

export function todayKey(now = new Date()): string {
  return key(now)
}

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

export function weekRange(now = new Date()): { from: string; to: string } {
  const sinceMonday = (now.getDay() + 6) % 7
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - sinceMonday)
  const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6)
  return { from: key(monday), to: key(sunday) }
}

export function shortDate(dateKey: string): string {
  const date = parse(dateKey)
  const weekday = date.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')
  return `${weekday} · ${date.getDate()} ${monthName(date)}`
}

export function longDate(dateKey: string): string {
  const date = parse(dateKey)
  return `${weekdayName(dateKey)}, ${date.getDate()} ${monthName(date)}`
}

export function monthTitle(month: string, today: string): string {
  const date = parse(`${month}-01`)
  const name = date.toLocaleDateString('pt-BR', { month: 'long' })
  const title = name[0].toUpperCase() + name.slice(1)
  return month.slice(0, 4) === today.slice(0, 4) ? title : `${title} ${month.slice(0, 4)}`
}

export function count(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`
}

export function formatKg(value: number): string {
  return value.toLocaleString('pt-BR', { maximumFractionDigits: 1 })
}

export function weekdayName(dateKey: string): string {
  return parse(dateKey).toLocaleDateString('pt-BR', { weekday: 'long' }).replace('-feira', '')
}

export function shiftDay(dateKey: string, offset: number): string {
  const date = parse(dateKey)
  date.setDate(date.getDate() + offset)
  return key(date)
}
