import { cleanVolume } from '../../convex/volume'
import type { ProfileDay } from './profile'

/**
 * O que o quadradinho do dia mostra. `open` é o treino de hoje que ainda falta fazer e `before`
 * é treino do grupo de antes da primeira série da pessoa: nenhum dos dois conta como falta.
 */
export type DayKind = 'first' | 'trained' | 'missed' | 'open' | 'before' | 'rest'

export function firstTrained(days: ProfileDay[]): string | null {
  return days.find((day) => day.volume > 0)?.date ?? null
}

export function dayKind(day: ProfileDay | undefined, today: string, since: string | null): DayKind {
  if (day === undefined) return 'rest'
  if (day.volume > 0) return day.position === 1 ? 'first' : 'trained'
  if (day.date === today) return 'open'
  return since !== null && day.date > since ? 'missed' : 'before'
}

export function monthOf(dateKey: string): string {
  return dateKey.slice(0, 7)
}

export function shiftMonth(month: string, offset: number): string {
  const [year, at] = month.split('-').map(Number)
  const date = new Date(year, at - 1 + offset, 1)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

/** Os dias do mês e quantas casas vazias vêm antes do dia 1, com a semana começando na segunda. */
export function monthGrid(month: string): { blanks: number; dates: string[]; rows: number } {
  const [year, at] = month.split('-').map(Number)
  const blanks = (new Date(year, at - 1, 1).getDay() + 6) % 7
  const size = new Date(year, at, 0).getDate()
  const dates = Array.from({ length: size }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)
  return { blanks, dates, rows: Math.ceil((blanks + size) / 7) }
}

/** O dia que já vem aberto no mês: o último treinado ou, sem nenhum, o último treino do grupo. */
export function pickIn(days: ProfileDay[], month: string): string | null {
  const inMonth = days.filter((day) => monthOf(day.date) === month)
  return (inMonth.filter((day) => day.volume > 0).at(-1) ?? inMonth.at(-1))?.date ?? null
}

export function monthTotals(days: ProfileDay[], month: string): { trained: number; workouts: number; volume: number } {
  const since = firstTrained(days)
  const counted = days.filter((day) => monthOf(day.date) === month && since !== null && day.date >= since)
  const trained = counted.filter((day) => day.volume > 0)
  return { trained: trained.length, workouts: counted.length, volume: cleanVolume(trained.reduce((sum, day) => sum + day.volume, 0)) }
}
