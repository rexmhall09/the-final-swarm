import { Up } from './ids'
import { expect, test } from 'bun:test'
import { aimAssist, bosses, bots, cost, given, upgrades } from './catalog'
import { stackText } from './stacks'
test('all drone and upgrade names are distinct', () => {
  expect(new Set(bots).size).toBe(38)
  expect(new Set(upgrades).size).toBe(36)
  expect(bosses.slice(1)).toHaveLength(5)
})
test('the fifth Aim assist stack snaps to a much wider cone', () => {
  expect(aimAssist(0, 20)).toBe(0)
  for (let i = 1; i <= 5; i++) expect(aimAssist(i, 20)).toBeGreaterThan(aimAssist(i - 1, 20))
  expect(aimAssist(5, 20)).toBeGreaterThan(3 * aimAssist(4, 20))
})
test('discounts use independent resources and never pay the player', () => {
  const u = upgrades.map(() => 0)
  expect(cost('Hack', u)).toBe(3)
  u[Up.CheaperHacks] = 1
  expect(cost('Hack', u)).toBe(2)
  u[Up.CheaperHacks] = 2
  expect(cost('Hack', u)).toBe(1)
  expect(cost('Build', u)).toBe(8)
  u[Up.CheaperDrones] = 100
  expect(cost('Trade', u)).toBe(1)
  expect(cost('Repair', u)).toBe(2)
})
test('a full Aim assist or Cheaper hacks stand gives its neighbour and every other upgrade gives itself', () => {
  const u = upgrades.map(() => 0)
  const lock = upgrades.indexOf('Aim assist'),
    hacks = upgrades.indexOf('Cheaper hacks')
  for (let n = 0; n < upgrades.length; n++) expect(given(n, u)).toBe(n)
  u[lock] = 4
  expect(given(lock, u)).toBe(lock)
  u[lock] = 5
  u[hacks] = 2
  expect(given(lock, u)).toBe(upgrades.indexOf('Longer range'))
  expect(given(hacks, u)).toBe(upgrades.indexOf('More power cells'))
  // Nothing else is ever full, however tall the stack.
  u.fill(40)
  for (let n = 0; n < upgrades.length; n++) if (n !== lock && n !== hacks) expect(given(n, u)).toBe(n)
})
test('every upgrade says in a short line what its next stack changes, and each stack changes it', () => {
  const lock = upgrades.indexOf('Aim assist'),
    hacks = upgrades.indexOf('Cheaper hacks')
  for (let n = 0; n < upgrades.length; n++) {
    // Those two stop at five and two stacks; a stand holding either goes on to something else.
    const last = n === lock ? 4 : n === hacks ? 1 : 12
    for (let s = 0; s <= last; s++) {
      const line = stackText(n, s)
      const [from, to] = line.split(' → ')
      expect(line.length).toBeLessThanOrEqual(32)
      expect(to).toBeTruthy()
      expect(from.endsWith(' ' + to)).toBe(false)
      expect(line).not.toMatch(/NaN|undefined|Infinity/)
    }
  }
  expect(stackText(lock, 4)).toBe('Shots bend 12° → 35°')
  expect(stackText(upgrades.indexOf('Stronger heavy shot'), 0)).toBe('Damage 0% → +30%')
  expect(stackText(upgrades.indexOf('More drone slots'), 0)).toBe('Slots 3 → 4')
  expect(stackText(upgrades.indexOf('Better crates'), 0)).toBe('Extra upgrade chance 0% → 8%')
  expect(stackText(upgrades.indexOf('Cheaper hacks'), 1)).toBe('Hack cost 2 cells → 1 cell')
})
test('an upgrade stand asks 3 cells on the moor, 4 on the island, and more in each place indoors', () => {
  const u = upgrades.map(() => 0)
  const at = [1, 2, 3, 4, 5].map((area) => cost('Tune', u, area))
  expect(at.slice(0, 2)).toEqual([3, 4])
  for (let i = 2; i < at.length; i++) expect(at[i]).toBeGreaterThan(at[i - 1])
})
