import { expect, test } from 'bun:test'
import { bots, upgrades } from './catalog'
import { Bot, Up } from './ids'

const name = (words: string) => words.replace(/(^| )(.)/g, (_, _gap, letter: string) => letter.toUpperCase())

test('every drone and upgrade has its number under its own name', () => {
  expect(bots.map((_, n) => Bot[n])).toEqual(bots.map(name))
  expect(upgrades.map((_, n) => Up[n])).toEqual(upgrades.map(name))
})
