import { Area } from '../game/ids'
import { expect, test } from 'bun:test'
import { Landscape, GRID } from './map'
import { V } from '../game/math'
import { village, moor } from '../game/surface'

import { halls } from '../world/facility'
import { island } from '../world/island'
for (const build of [village, moor, island, halls]) {
  test(build.name + ' has continuous traversable land and accessible supplies', () => {
    const m = build()
    let last = m.start
    for (let d = 0; d < m.length; d += 0.5) {
      const p = m.along(d)
      expect(Math.abs(p.y - last.y)).toBeLessThan(1)
      expect(m.route(p.x, p.z).along).toBeCloseTo(d, 4)
      if (m.area >= Area.Halls && d < m.length - 3) {
        const q = p.clone()
        m.resolve(q, 0.45, 2, 0.33)
        expect(p.distanceTo(q)).toBeLessThan(0.12)
      }
      last = p
    }
    for (const [x, s, , , up] of m.stock) {
      const p = m.at(x, s)
      // One on a deck, a ledge or a house floor is measured from that floor.
      if (up) p.y = m.floorBelow(x, p.y + up, -s)
      const q = p.clone()
      expect(m.resolve(q, 0.49, 2, 0.24)).toBeLessThan(p.y + 0.6)
      expect(p.distanceTo(q)).toBeLessThan(0.5)
    }
    expect(m.ground(m.goal.x, m.goal.z)).toBeGreaterThan(-5)
  })
}
test('ray, dash and camera agree about diagonal cover; a jump can land on it', () => {
  const m = new Landscape(
    3,
    [
      [0, 0, 0, 10],
      [0, 30, 0, 10],
    ],
    [0, 20],
  )
  m.room(0, 10, 30, 50)
  m.block(0, 12, 0.38, 1.4, 9, Math.PI / 4)
  const a = new V(0, 0.8, 0),
    b = new V(0, 0.8, -20)
  const t = m.trace(a, b)
  expect(t).toBeGreaterThan(0.56)
  expect(t).toBeLessThan(0.6)
  expect(m.trace(a, b, 0.25)).toBeLessThan(t)
  expect(m.trace(a.setY(2), b.setY(2))).toBe(1)
  const foot = new V(0, 0, -12)
  m.resolve(foot, 0.4, 1.9, 0.28)
  expect(foot.distanceTo(new V(0, 0, -12))).toBeCloseTo(0.59)
  expect(m.resolve(new V(0, 1.33, -12), 0.4, 1.9, 0.28)).toBeCloseTo(1.4)
})
test('height query matches the mesh on a diagonal', () => {
  const m = moor()
  for (let k = -40; k < 40; k += GRID) {
    const y = (m.sample(k + GRID, -38) + m.sample(k, -38 + GRID)) * 0.5
    expect(m.ground(k + GRID / 2, -38 + GRID / 2)).toBeCloseTo(y, 6)
  }
})

test('washout leaves a traversable eastern span that the trail follows', () => {
  const m = island()
  expect(m.ground(0, -101)).toBeLessThan(-6)
  expect(m.ground(3.48, -101)).toBe(0)
  expect(m.along(m.route(3.4, -101).along).x).toBeGreaterThan(2.7)
  expect(m.stock.filter((l) => l[2] !== 'Upgrade').length).toBeGreaterThan(
    moor().stock.filter((l) => l[2] !== 'Upgrade').length,
  )
})

test('no living tree is rooted in a pool or in the shallows', () => {
  for (const build of [village, moor, island])
    for (const p of build().props) {
      if (p.kind !== 'tree') continue
      const m = build()
      expect(p.p.y).toBeGreaterThan(m.water(p.p.x, p.p.z) + 0.3)
    }
})

test("the island's western rock face rises from the sea instead of hanging over it", () => {
  const m = island()
  // The land is continuous across the old cut at the landing, and no step there is taller than a cliff cell.
  let wall = 0
  for (let x = -140; x < -18; x += GRID) {
    for (let s = 110; s < 150; s += GRID) {
      const a = m.sample(x, -s),
        b = m.sample(x, -(s + GRID))
      expect(Math.abs(b - a)).toBeLessThan(17)
    }
    // Every column of the face reaches down to the water.
    expect(m.sample(x, -118)).toBeLessThan(-6)
    wall = Math.max(wall, m.sample(x, -152))
  }
  expect(wall).toBeGreaterThan(30)
  // The bridge and its landing keep their level, and the sea is open east of the deck.
  expect(m.ground(0, -50)).toBe(0)
  expect(m.ground(0, -120)).toBe(0)
  expect(m.ground(20, -140)).toBe(-14)
})
