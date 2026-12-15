import { afterAll, beforeAll, expect, test, vi } from 'vitest'
import { todayKey } from './date'
import { loadDraft } from './drafts'

const store = new Map<string, string>()
beforeAll(() => {
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
    removeItem: (key: string) => void store.delete(key),
  })
})
afterAll(() => vi.unstubAllGlobals())

test("a draft saved by the old app keeps only what was typed, not last time's prefilled values", () => {
  const rows = [
    { kg: '40', reps: '10', auto: true, autoReps: true },
    { kg: '45', reps: '12', auto: true, autoReps: false },
    { kg: '50', reps: '8' },
  ]
  store.set('acadimia.drafts', JSON.stringify({ owner: 'ana', entries: { ex: { date: todayKey(), rows } } }))
  expect(loadDraft('ana', 'ex')).toEqual([
    { kg: '', reps: '' },
    { kg: '', reps: '12' },
    { kg: '50', reps: '8' },
  ])
})
