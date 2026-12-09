import { expect, test } from 'vitest'
import { recapPeriods } from './recap'
import { recapCard, type Recap } from './recapCard'

const base: Recap = {
  groupName: 'Os Marombas',
  solo: false,
  nickname: 'Nina',
  volume: 12_500,
  days: 10,
  volumePosition: 2,
  favorite: { name: 'Supino', days: 8 },
  heaviest: { name: 'Agachamento', kg: 102.5, reps: 5, date: '2026-12-03' },
  records: 4,
  recordExercises: 3,
  bestDay: { date: '2026-12-03', volume: 2_000 },
  timeline: [],
  members: [
    { nickname: 'Dani', isMe: false, days: 12, volume: 15_000 },
    { nickname: 'Nina', isMe: true, days: 10, volume: 12_500 },
  ],
  groupVolume: 27_500,
  groupDays: 12,
}
const [december, , year] = recapPeriods(new Date(2026, 11, 8)).periods

test('the group card shows who trained most and what the group lifted', () => {
  const card = recapCard(base, year)
  expect(card.title).toBe('MEU 2026')
  expect(card.volume).toBe('12.500 KG')
  expect(card.sub).toBe('em 10 treinos · 2º do grupo em volume')
  expect(card.tiles.map((tile) => [tile.label, tile.value, tile.detail])).toEqual([
    ['EXERCÍCIO FAVORITO', 'Supino', 'em 8 treinos'],
    ['MAIOR CARGA', '102,5 KG × 5', 'Agachamento'],
    ['RECORDES BATIDOS', '4', 'em 3 exercícios'],
    ['QUEM MAIS TREINOU', 'Dani', '12 treinos'],
  ])
  expect(card.note).toBe('O grupo levantou 27.500 kg em 2026')
})

test('solo swaps who trained most for the best day, and the group total for the average', () => {
  const card = recapCard({ ...base, solo: true, groupName: 'Treino solo', members: [base.members[1]] }, december)
  expect(card.title).toBe('MEU DEZEMBRO')
  expect(card.sub).toBe('em 10 treinos')
  expect(card.tiles[3]).toMatchObject({ label: 'MELHOR DIA', value: '2.000 KG' })
  expect(card.note).toBe('Média de 1.250 kg por treino')
})

test('when I trained most it says so', () => {
  const card = recapCard({ ...base, members: [base.members[1], base.members[0]] }, year)
  expect(card.tiles[3]).toMatchObject({ value: 'Nina', detail: '10 treinos · fui eu', highlight: true })
})
