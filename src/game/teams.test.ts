import { Up } from './ids'
import { expect, test } from 'bun:test'
import { bots, type Family, families, family } from './catalog'
import { equip, stowAll } from './loadout'
import { Run } from './session'
import { moor } from './surface'
import { alone, bonuses, EMPTY, inForce, TEAM, team } from './teams'

// A run flying `n` drones of one type, with slots enough for them.
const flying = (f: Family, n: number) => {
  const g = new Run(moor(), 7),
    of = bots.map((_, i) => i).filter((i) => family(i) === f)
  g.u[Up.MoreDroneSlots] = 3
  for (let i = 0; i < n; i++) g.companion(of[i % of.length], g.p)
  return g
}

test('three flying drones of a type are a team, and every type has a bonus', () => {
  for (const f of Object.keys(families) as Family[]) {
    expect(bonuses[f]).toBeTruthy()
    expect(team(flying(f, TEAM - 1), f)).toBe(false)
    const g = flying(f, TEAM)
    expect(team(g, f)).toBe(true)
    expect(inForce(g)[0]).toContain(families[f])
  }
})

test('a drone in the hold or shot down is in no team', () => {
  const g = flying('gun', TEAM)
  g.fleet[0].hp = 0
  expect(team(g, 'gun')).toBe(false)
  g.fleet[0].hp = 1
  stowAll(g)
  expect(team(g, 'gun')).toBe(false)
  for (const d of [...g.hold]) equip(g, d)
  expect(team(g, 'gun')).toBe(true)
})

test('each empty slot makes the gun hit harder', () => {
  const g = flying('gun', 1)
  expect(alone(g)).toBeCloseTo(1 + EMPTY * (g.cap - 1))
  stowAll(g)
  expect(alone(g)).toBeCloseTo(1 + EMPTY * g.cap)
})

test('a defence team takes a fifth off what the scavenger is hit for', () => {
  const lost = (g: Run) => {
    // The drones themselves are kept out of it: only the bonus is measured.
    g.immune = g.shield = 0
    const was = g.hp
    g.damage(20, g.p.clone())
    return was - g.hp
  }
  expect(lost(flying('guard', TEAM)) / lost(flying('guard', TEAM - 1))).toBeCloseTo(0.8, 1)
})
