import { expect, test } from 'bun:test'
import { island } from './island'
import type { Landscape } from '../ui/map'
import { atan2 } from '../game/math'
import { Run, idle } from '../game/session'
import { moor, village } from '../game/surface'
import { tick } from '../game/tick'

const lands: [string, () => Landscape][] = [
  ['village', village],
  ['moor', moor],
  ['island', island],
]

function stand(make: () => Landscape) {
  const g = new Run(make())
  if (g.map.area) g.enter(make())
  g.camps = []
  g.foes.length = 0
  g.guardian = undefined
  g.fleet = []
  return g
}

test('every ladder can be climbed from its foot to the floor it leads to, and back down', () => {
  let climbed = 0
  for (const [name, make] of lands) {
    const g = stand(make)
    for (const l of g.map.ladders) {
      const x = l.x + l.nx * 1.6,
        z = l.z + l.nz * 1.6
      g.p.set(x, g.map.ground(x, z), z)
      g.velocity.setScalar(0)
      g.climbing = false
      g.grounded = true
      g.immune = 1e6
      const i = idle(atan2(-l.nx, l.nz))
      i.forward = 1
      let n = 0
      while (n++ < 600 && !(g.grounded && Math.abs(g.p.y - l.top) < 0.1)) tick(g, i)
      expect(`${name} ${l.x.toFixed(0)},${(-l.z).toFixed(0)} up: ${Math.abs(g.p.y - l.top) < 0.1}`).toBe(
        `${name} ${l.x.toFixed(0)},${(-l.z).toFixed(0)} up: true`,
      )
      // Back over the edge, still facing the ladder, and down it.
      i.forward = -1
      n = 0
      while (n++ < 600 && !(g.grounded && g.p.y < l.bottom + 1)) tick(g, i)
      expect(g.p.y).toBeLessThan(l.bottom + 1)
      climbed++
    }
  }
  expect(climbed).toBeGreaterThanOrEqual(8)
})

test('let go of the stick on a ladder and the scavenger hangs there; a jump lets go of it', () => {
  const g = stand(moor),
    l = g.map.ladders[g.map.ladders.length - 1]
  g.p.set(l.x + l.nx * 0.6, l.bottom + 2, l.z + l.nz * 0.6)
  g.grounded = false
  const i = idle(atan2(-l.nx, l.nz))
  for (let n = 0; n < 60; n++) tick(g, i)
  expect(g.climbing).toBe(true)
  expect(g.p.y).toBeCloseTo(l.bottom + 2, 1)
  // The gun still works from there.
  const fired = g.projectiles.length + g.beams.length
  i.fire = true
  for (let n = 0; n < 12; n++) tick(g, i)
  expect(g.climbing).toBe(true)
  expect(g.projectiles.length + g.beams.length).toBeGreaterThan(fired)
  i.fire = false
  i.jump = true
  tick(g, i)
  expect(g.climbing).toBe(false)
  expect(g.velocity.y).toBeGreaterThan(5)
})

test('what lies on a deck, a ledge or a house floor lies on it, within reach of someone standing there', () => {
  for (const [name, make] of lands) {
    const g = stand(make)
    for (const [x, s, , , up] of g.map.stock) {
      if (!up) continue
      const l = g.stock.find((q) => q.p.x === x && q.p.z === -s)
      const y = g.map.floorBelow(x, g.map.ground(x, -s) + up, -s)
      expect(`${name} ${x},${s} raised: ${y > g.map.ground(x, -s) + 0.2}`).toBe(`${name} ${x},${s} raised: true`)
      expect(l!.p.y).toBeCloseTo(y + 0.58, 3)
    }
  }
})

test('the view and the gun follow the scavenger up a ladder', () => {
  const g = stand(moor),
    l = g.map.ladders.reduce((a, b) => (b.top - b.bottom > a.top - a.bottom ? b : a))
  g.p.set(l.x + l.nx * 0.6, l.bottom + 0.6, l.z + l.nz * 0.6)
  g.grounded = false
  const i = idle(atan2(-l.nx, l.nz))
  i.forward = 1
  for (let n = 0; n < 12; n++) tick(g, i)
  expect(g.climbing).toBe(true)
  const eye = g.eye.y
  for (let n = 0; n < 20; n++) tick(g, { ...i, yaw: i.yaw + 0.2, pitch: -0.3 })
  expect(g.climbing).toBe(true)
  expect(g.eye.y).toBeGreaterThan(eye + 0.5)
  expect(g.aim.y).toBeCloseTo(Math.sin(-0.3), 1)
})
