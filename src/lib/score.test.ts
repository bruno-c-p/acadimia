import { expect, test } from 'vitest'
import { dayStandings, exerciseStandings, exercisesDone, mySets, nameList, podiumHeight, rank, shareOfLeader, withPending, type Day } from './score'

const id = <T>(value: string) => value as unknown as T

function day(entries: [user: string, exercise: string, setIndex: number, kg: number, reps: number][]): Day {
  return {
    group: { name: 'Os Marombas', code: 'MONSTR', solo: false },
    isAdmin: false,
    members: ['eu', 'rafa', 'duda'].map((name) => ({ userId: id(name), nickname: name, isMe: name === 'eu', isAdmin: name === 'rafa' })),
    workout: { workoutId: id('w'), date: '2026-11-30', status: 'published' },
    exercises: [
      { exerciseId: id('supino'), name: 'Supino', sets: 2 },
      { exerciseId: id('agacho'), name: 'Agachamento', sets: 2 },
    ],
    entries: entries.map(([userId, exerciseId, setIndex, kg, reps]) => ({ userId: id(userId), exerciseId: id(exerciseId), setIndex, kg, reps })),
  }
}

test('volume is weight times reps, summed over every set and exercise', () => {
  const standings = dayStandings(day([
    ['eu', 'supino', 0, 80, 8],
    ['eu', 'supino', 1, 80, 6],
    ['eu', 'agacho', 0, 100, 5],
    ['rafa', 'supino', 0, 100, 10],
  ]))
  expect(standings.map((member) => [member.nickname, member.volume, member.position])).toEqual([
    ['eu', 1620, 1],
    ['rafa', 1000, 2],
    ['duda', 0, null],
  ])
})

test('ties share a position and the next one skips', () => {
  const members = ['a', 'b', 'c'].map((name) => ({ userId: name, nickname: name, isMe: false }))
  const standings = rank(members, new Map([['a', 500], ['b', 500], ['c', 100]]))
  expect(standings.map((member) => member.position)).toEqual([1, 1, 3])
})

test('the ranking of one exercise ignores the others', () => {
  const standings = exerciseStandings(day([
    ['eu', 'supino', 0, 50, 10],
    ['rafa', 'agacho', 0, 200, 10],
  ]), 'supino')
  expect(standings[0].nickname).toBe('eu')
  expect(standings[1].position).toBeNull()
})

test('sets waiting on the phone replace what the server has for that exercise', () => {
  const merged = withPending(day([
    ['eu', 'supino', 0, 50, 10],
    ['eu', 'supino', 1, 50, 10],
    ['rafa', 'supino', 0, 60, 10],
  ]), { supino: [{ kg: 70, reps: 10 }, { kg: 70, reps: 8 }], removido: [{ kg: 1, reps: 1 }] })
  expect(mySets(merged, 'supino')).toEqual([{ setIndex: 0, kg: 70, reps: 10 }, { setIndex: 1, kg: 70, reps: 8 }])
  expect(merged.entries).toHaveLength(3) // rafa's set stays, the removed exercise is ignored
})

test('exercises done counts each exercise once per member', () => {
  const done = exercisesDone(day([
    ['eu', 'supino', 0, 50, 10],
    ['eu', 'supino', 1, 50, 10],
    ['eu', 'agacho', 0, 50, 10],
    ['rafa', 'supino', 0, 50, 10],
  ]))
  expect(done.get('eu')).toBe(2)
  expect(done.get('rafa')).toBe(1)
  expect(done.get('duda')).toBeUndefined()
})

test('name lists read naturally', () => {
  expect(nameList(['Beto'])).toBe('Beto')
  expect(nameList(['Beto', 'Zeca'])).toBe('Beto e Zeca')
  expect(nameList(['Beto', 'Zeca', 'Lia'])).toBe('Beto, Zeca e Lia')
  expect(nameList(['Beto', 'Zeca', 'Lia', 'Bia'])).toBe('Beto, Zeca e mais 2')
})

test('a set left undone on the phone is not counted and keeps the others in place', () => {
  const merged = withPending(day([
    ['eu', 'supino', 0, 50, 10],
    ['eu', 'supino', 1, 50, 10],
  ]), { supino: [null, { kg: 70, reps: 8 }, { kg: 70, reps: 6 }] })
  expect(mySets(merged, 'supino')).toEqual([{ setIndex: 1, kg: 70, reps: 8 }, { setIndex: 2, kg: 70, reps: 6 }])
})

test('podium steps follow volume, not position', () => {
  expect(podiumHeight(5000, 5000)).toBe(140)
  expect(podiumHeight(2500, 5000)).toBe(70) // half the kg, half the height
  expect(podiumHeight(4900, 5000)).toBe(137)
  expect(podiumHeight(500, 5000)).toBe(56) // floor so the text still fits
  expect(podiumHeight(4000, 5000)).toBe(podiumHeight(4000, 5000)) // ties are the same height
  expect(podiumHeight(0, 5000)).toBe(56)
  expect(podiumHeight(10, 0)).toBe(56)
})

test('bars are a share of the leader', () => {
  expect(shareOfLeader(2500, 5000)).toBe(0.5)
  expect(shareOfLeader(5000, 5000)).toBe(1)
  expect(shareOfLeader(1, 0)).toBe(0)
})
