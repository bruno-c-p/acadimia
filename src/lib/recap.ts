import { formatKg } from './date'

const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const INITIALS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D']

export type RecapPeriod = {
  id: string
  kind: 'month' | 'year'
  label: string
  title: string
  phrase: string
  from: string
  to: string
}

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

function month(year: number, index: number): RecapPeriod {
  const last = new Date(year, index + 1, 0).getDate()
  const name = MONTHS[index]
  return {
    id: `${year}-${pad(index + 1)}`,
    kind: 'month',
    label: name[0].toUpperCase() + name.slice(1),
    title: `MEU ${name.toUpperCase()}`,
    phrase: `em ${name}`,
    from: `${year}-${pad(index + 1)}-01`,
    to: `${year}-${pad(index + 1)}-${pad(last)}`,
  }
}

function year(value: number): RecapPeriod {
  return { id: `${value}`, kind: 'year', label: `${value}`, title: `MEU ${value}`, phrase: `em ${value}`, from: `${value}-01-01`, to: `${value}-12-31` }
}

// Este mês, o anterior e este ano. Em janeiro o ano que acabou de fechar
// também aparece, e vem escolhido: é quando todo mundo quer o do ano.
export function recapPeriods(now = new Date()): { periods: RecapPeriod[]; initial: string } {
  const y = now.getFullYear()
  const m = now.getMonth()
  const periods = [month(y, m), m === 0 ? month(y - 1, 11) : month(y, m - 1), year(y)]
  if (m === 0) periods.push(year(y - 1))
  const initial = m === 0 ? `${y - 1}` : m === 11 ? `${y}` : periods[0].id
  return { periods, initial }
}

export type RecapBar = { label: string; volume: number }

// Barras do card de Stories: um mês por barra no ano, um dia por barra no mês.
export function recapBars(period: RecapPeriod, timeline: { date: string; volume: number }[]): RecapBar[] {
  if (period.kind === 'year') {
    const bars = INITIALS.map((label) => ({ label, volume: 0 }))
    for (const point of timeline) bars[Number(point.date.slice(5, 7)) - 1].volume += point.volume
    return bars
  }
  const days = Number(period.to.slice(8))
  const bars = Array.from({ length: days }, (_, i) => ({ label: i === 0 || (i + 1) % 5 === 0 ? `${i + 1}` : '', volume: 0 }))
  for (const point of timeline) bars[Number(point.date.slice(8)) - 1].volume += point.volume
  return bars
}

export function shortKg(value: number): string {
  if (value >= 100_000) return `${formatKg(Math.round(value / 100) / 10)} t`
  return `${formatKg(value)} kg`
}
