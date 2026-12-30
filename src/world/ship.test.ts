import { expect, test } from 'bun:test'
import { ship } from './ship'
import { CS, CX } from './shipPlan'

test('the mothership has one continuous walkable route to the core', () => {
  const m = ship()
  expect(m.area).toBe(5)
  expect(m.length).toBeGreaterThan(850)
  expect(m.length).toBeLessThan(950)
  let last = m.start
  for (let d = 0; d < m.length; d += 0.5) {
    const p = m.along(d)
    expect(Math.abs(p.y - last.y)).toBeLessThan(1)
    expect(m.route(p.x, p.z).along).toBeCloseTo(d, 4)
    if (d < m.length - 3) {
      const q = p.clone()
      m.resolve(q, 0.45, 2, 0.33)
      expect(p.distanceTo(q)).toBeLessThan(0.12)
    }
    // There is floor to step aside on, all the way.
    for (const off of [-2.5, 2.5]) expect(m.along(d, off).y).toBeGreaterThan(-5)
    last = p
  }
  expect(Math.hypot(m.boss.x - CX, -m.boss.z - CS)).toBeLessThan(1)
  expect(Math.hypot(m.goal.x - CX, -m.goal.z - CS)).toBeLessThan(20)
})

test('every cache and camp in the mothership stands on a deck that joins the route', () => {
  const m = ship()
  for (const [x, s] of m.stock) {
    // What lies past the side aisles is reached round a corner: expand.test.ts walks there.
    if (s < 240 && Math.abs(x) > 20) continue
    const p = m.at(x, s),
      q = p.clone()
    const top = m.resolve(q, 0.49, 2, 0.24)
    expect(top).toBeLessThan(p.y + 0.6)
    expect(p.distanceTo(q)).toBeLessThan(0.5)
    const r = m.route(p.x, p.z)
    for (let t = 0; t <= 1; t += 0.02)
      expect(m.ground(p.x + (r.x - p.x) * t, p.z + (r.z - p.z) * t)).toBeGreaterThan(-5)
  }
  for (const [x, s] of m.camps) expect(m.at(x, s).y).toBeGreaterThan(-5)
  expect(m.camps.length).toBeGreaterThanOrEqual(24)
  expect(m.camps.length).toBeLessThanOrEqual(38)
})

test('the core wakes only once the scavenger is on its bridge', () => {
  const m = ship()
  for (let x = -130; x <= 130; x += 2)
    for (let s = 240; s <= 520; s += 2) {
      if (m.ground(x, -s) < -5) continue
      const far = Math.hypot(x - CX, s - CS)
      if (far > 43 && !(x > 26 && Math.abs(s - CS) < 11)) expect(far).toBeGreaterThan(59)
    }
})
