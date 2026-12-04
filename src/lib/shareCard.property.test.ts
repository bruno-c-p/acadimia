/**
 * PR #17: on the Stories card, "RANKING DA SEMANA" ran off the right edge,
 * and long rankings had to keep my row while cutting the rest.
 */
import fc from 'fast-check'
import { expect, test } from 'vitest'
import { fitSize, visibleRows } from './shareCard'

test('the title is never wider than the card, and never grows', () => {
  fc.assert(
    fc.property(
      fc.string({ minLength: 1, maxLength: 40 }),
      fc.integer({ min: 40, max: 200 }),
      fc.integer({ min: 200, max: 1100 }),
      fc.double({ min: 0.3, max: 0.8, noNaN: true }),
      (title, size, max, perPx) => {
        // Text width grows in step with the font size: `perPx` px of width per px of size per character.
        const widthAt = (px: number) => title.length * px * perPx
        const fitted = fitSize(widthAt(size), size, max)
        expect(fitted).toBeLessThanOrEqual(size)
        expect(widthAt(fitted)).toBeLessThanOrEqual(max + 1e-9)
        if (widthAt(size) <= max) expect(fitted).toBe(size)
      },
    ),
  )
})

const ranking = fc
  .tuple(fc.integer({ min: 0, max: 30 }), fc.option(fc.nat(29), { nil: undefined }))
  .map(([count, me]) => Array.from({ length: count }, (_, i) => ({ id: i, isMe: i === me })))

test('the ranking image keeps my row and the top, and never draws more rows than fit', () => {
  fc.assert(
    fc.property(ranking, fc.integer({ min: 1, max: 15 }), (rows, room) => {
      const shown = visibleRows(rows, room)
      expect(shown.length).toBeLessThanOrEqual(room)
      if (rows.length <= room) expect(shown).toEqual(rows)
      // One slot goes to the "+ N pessoas" line.
      else expect(shown.length).toBeLessThanOrEqual(Math.max(room - 1, 1))
      const mine = rows.find((row) => row.isMe)
      if (mine !== undefined) expect(shown).toContain(mine)
      // In ranking order, starting from the top.
      const others = shown.filter((row) => !row.isMe)
      expect(others).toEqual(rows.filter((row) => !row.isMe).slice(0, others.length))
      expect(shown.map((row) => row.id)).toEqual([...shown.map((row) => row.id)].sort((a, b) => a - b))
    }),
  )
})
