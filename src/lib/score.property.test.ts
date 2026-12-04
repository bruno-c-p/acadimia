import fc from 'fast-check'
import { expect, test } from 'vitest'
import { rank, shareOfLeader } from './score'
import { suggestedKg } from './logging'

const membersArb = fc.uniqueArray(
  fc.record({ userId: fc.string({ minLength: 1, maxLength: 3 }), nickname: fc.string({ maxLength: 3 }), isMe: fc.boolean(), volume: fc.constantFrom(0, 100, 250, 250, 1000) }),
  { selector: (member) => member.userId, maxLength: 8 },
)

test('rank: a place is 1 + how many moved strictly more, the same rule Perfil uses', () => {
  fc.assert(
    fc.property(membersArb, (members) => {
      const volumes = new Map(members.map((member) => [member.userId, member.volume]))
      const standings = rank(members, volumes)
      expect(standings).toHaveLength(members.length)
      for (const row of standings) {
        const expected = row.volume > 0 ? 1 + members.filter((other) => other.volume > row.volume).length : null
        expect(row.position).toBe(expected)
      }
      // Highest first, and nobody without volume sits above someone with it.
      for (let i = 1; i < standings.length; i++) expect(standings[i - 1].volume).toBeGreaterThanOrEqual(standings[i].volume)
    }),
  )
})

test('shareOfLeader stays between 0 and 1', () => {
  fc.assert(fc.property(fc.double({ noNaN: true, noDefaultInfinity: true }), fc.double({ noNaN: true, noDefaultInfinity: true }), (volume, leader) => {
    const share = shareOfLeader(volume, leader)
    expect(share >= 0 && share <= 1).toBe(true)
  }))
})

test('suggestedKg only ever suggests a weight used last time', () => {
  const kgArb = fc.array(fc.option(fc.constantFrom(10, 20, 22.5), { nil: null }), { maxLength: 6 })
  fc.assert(fc.property(kgArb, fc.nat(10), (kg, i) => {
    const suggestion = suggestedKg({ date: '2026-12-01', kg }, i)
    if (kg.every((value) => value === null)) expect(suggestion).toBeNull()
    else expect(kg).toContain(suggestion)
    // The set's own weight wins when it was done last time.
    if (i < kg.length && kg[i] !== null) expect(suggestion).toBe(kg[i])
  }))
})
