import { useSyncExternalStore } from 'react'
import { listeners } from './storage'

export type Lift = { kg: number; reps: number }
export type Best = Lift & { date: string }

export function heavier(a: Lift, b: Lift): boolean {
  return a.kg > b.kg || (a.kg === b.kg && a.reps > b.reps)
}

export function bestOf(sets: (Lift | null)[]): Lift | null {
  let best: Lift | null = null
  for (const set of sets) if (set !== null && (best === null || heavier(set, best))) best = set
  return best
}

export function newRecord(sets: (Lift | null)[], previous: Best | undefined): Lift | null {
  if (previous === undefined) return null
  const best = bestOf(sets)
  return best !== null && heavier(best, previous) ? best : null
}

export function exerciseHref(name: string): `#/exercicio/${string}` {
  return `#/exercicio/${encodeURIComponent(name)}`
}

export type ChartPoint = { x: number; y: number }

export function chartPoints(values: number[], width: number, height: number, pad = 6): ChartPoint[] {
  if (values.length === 0) return []
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min
  const inner = height - pad * 2
  return values.map((value, i) => ({
    x: values.length === 1 ? width / 2 : pad + (i * (width - pad * 2)) / (values.length - 1),
    y: span === 0 ? height / 2 : pad + inner - ((value - min) / span) * inner,
  }))
}

export type Celebration = { name: string; kg: number; reps: number; previous: Lift }

const { subscribe, notify } = listeners()
let current: Celebration | null = null
let timer: ReturnType<typeof setTimeout> | undefined

export function celebrate(next: Celebration, ms = 5000) {
  current = next
  notify()
  clearTimeout(timer)
  timer = setTimeout(dismissCelebration, ms)
}

export function dismissCelebration() {
  clearTimeout(timer)
  current = null
  notify()
}

export function useCelebration(): Celebration | null {
  return useSyncExternalStore(subscribe, () => current)
}
