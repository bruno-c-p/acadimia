import { expect, test } from 'vitest'
import { suggestNames } from './exerciseNames'

const used = ['Supino reto', 'Agachamento livre', 'Supino inclinado', 'Rosca direta', 'Elevação lateral', 'Remada curvada']

test('nothing is suggested before typing', () => {
  expect(suggestNames('', used)).toEqual([])
  expect(suggestNames('   ', used)).toEqual([])
})

test('names that start with what was typed come first, in the order they were given', () => {
  expect(suggestNames('sup', used)).toEqual(['Supino reto', 'Supino inclinado'])
  expect(suggestNames('re', used)).toEqual(['Remada curvada', 'Supino reto'])
})

test('every word typed has to start a word of the name', () => {
  expect(suggestNames('sup inc', used)).toEqual(['Supino inclinado'])
  expect(suggestNames('pino', used)).toEqual([])
})

test('accents, case and extra spaces do not matter', () => {
  expect(suggestNames('ELEVACAO', used)).toEqual(['Elevação lateral'])
  expect(suggestNames('  agach   liv ', used)).toEqual(['Agachamento livre'])
})

test('the name already typed is not suggested again, but longer names that start with it are', () => {
  expect(suggestNames('supino reto', used)).toEqual([])
  expect(suggestNames('Rosca Diréta', used)).toEqual([])
  expect(suggestNames('supino', ['Supino', 'Supino reto'])).toEqual(['Supino reto'])
})

test('at most the limit is shown', () => {
  const many = Array.from({ length: 9 }, (_, i) => `Supino ${i}`)
  expect(suggestNames('sup', many)).toHaveLength(5)
  expect(suggestNames('sup', many, 3)).toEqual(['Supino 0', 'Supino 1', 'Supino 2'])
})
