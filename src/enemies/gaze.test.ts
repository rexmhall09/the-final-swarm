import { expect, test } from 'bun:test'
import { V } from '../game/math'
import { idle, Run } from '../game/session'
import { moor, village } from '../game/surface'
import { tick } from '../game/tick'

// A Hunter flies up to them instead.
test('an enemy looks up at a scavenger above it and level at one beside it', () => {
  for (const kind of ['Crawler', 'Soldier', 'Golem'] as const) {
    const look = (up: number) => {
      const g = new Run(village(), 5)
      g.immune = 1e6
      const e = g.spawn(kind, g.map.at(0, 14))
      e.alert = true
      for (let i = 0; i < 40; i++) {
        g.p.set(0, g.map.ground(0, -4) + up, -4)
        g.velocity.setScalar(0)
        tick(g, idle(g.yaw))
      }
      return e.look
    }
    expect(`${kind} ${look(9).toFixed(2)} ${look(0).toFixed(2)} ${look(9) > look(0) + 0.25}`).toContain('true')
  }
})

test('shots leave along the line to the scavenger, up and down as well as across', () => {
  const g = new Run(moor(), 8)
  g.camps = []
  g.immune = 1e6
  const e = g.spawn('Soldier', new V(0, g.map.ground(0, -30), -30))
  e.alert = true
  let checked = 0
  for (let i = 0; i < 900 && checked < 3; i++) {
    g.p.set(0, g.map.ground(0, -14) + 6, -14)
    g.velocity.setScalar(0)
    g.projectiles.length = 0
    tick(g, idle(g.yaw))
    for (const s of g.projectiles) {
      const to = g.chest.clone().sub(s.p).normalize()
      expect(to.dot(s.v.clone().normalize())).toBeGreaterThan(0.985)
      checked++
    }
  }
  expect(checked).toBeGreaterThan(0)
})
