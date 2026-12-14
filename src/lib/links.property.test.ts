import fc from 'fast-check'
import { expect, test } from 'vitest'
import { exerciseHref } from './history'
import { recapBars, recapPeriods } from './recap'
import { parse } from './router'

const text = fc.oneof(fc.string({ unit: 'grapheme', maxLength: 40 }), fc.constantFrom('Elevação  lateral', ' ELEVACAO lateral', 'Supino/inclinado 45%', 'Rosca Scott', 'İ', 'ß'))

test("an exercise's page link opens that exercise", () => {
  fc.assert(
    fc.property(text, (raw) => {
      const name = raw.trim().replace(/\s+/g, ' ')
      if (name === '') return
      expect(parse(exerciseHref(name))).toEqual({ name: 'exercise', exercise: name })
    }),
  )
})

test("the retrospectiva's bars add up to the period's volume, one bar per month or day", () => {
  const now = fc.date({ min: new Date(2024, 0, 1), max: new Date(2030, 11, 31), noInvalidDate: true })
  fc.assert(
    fc.property(now, fc.nat(3), fc.array(fc.tuple(fc.nat(400), fc.integer({ min: 1, max: 500_000 }).map((n) => n / 100)), { maxLength: 40 }), (when, pick, raw) => {
      const { periods, initial } = recapPeriods(when)
      expect(periods.map((period) => period.id)).toContain(initial)
      const period = periods[pick % periods.length]
      const first = Date.UTC(Number(period.from.slice(0, 4)), Number(period.from.slice(5, 7)) - 1, Number(period.from.slice(8)))
      const last = Date.UTC(Number(period.to.slice(0, 4)), Number(period.to.slice(5, 7)) - 1, Number(period.to.slice(8)))
      const span = Math.round((last - first) / 86_400_000) + 1
      const dates = [...new Set(raw.map(([offset]) => new Date(first + (offset % span) * 86_400_000).toISOString().slice(0, 10)))]
      const timeline = dates.map((date, i) => ({ date, volume: raw[i][1] }))
      const bars = recapBars(period, timeline)
      expect(bars).toHaveLength(period.kind === 'year' ? 12 : span)
      const sum = (values: number[]) => Math.round(values.reduce((a, b) => a + b, 0) * 100)
      expect(sum(bars.map((bar) => bar.volume))).toBe(sum(timeline.map((point) => point.volume)))
    }),
  )
})
