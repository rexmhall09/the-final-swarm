import { Bot } from './ids'
import { expect, test } from 'bun:test'
import { Landscape } from '../ui/map'
import { cos, PI, plus, sin, V } from './math'
import { move } from './scavenger'
import { idle, Run } from './session'
import { ship } from '../world/ship'
import { CS, CX } from '../world/shipPlan'
import { roundSolid } from './solids'
import { village } from './surface'

const step = 1 / 60

test('all six claw ledges and all five outer fin tops are reachable by flying from the deck', () => {
  const m = ship()
  const targets = Array.from({ length: 6 }, (_, i) => {
    const a = (PI * i) / 3
    return new V(CX + 9.24 * sin(a), 5.32, -CS - 9.24 * cos(a))
  })
  for (const p of m.props) if (p.kind === 'blade' && p.p.distanceTo(m.boss) < 30) targets.push(plus(p.p, 0, p.h))
  expect(targets.length).toBe(11)
  for (const goal of targets) {
    const g = new Run(m, 44)
    g.foes.length = 0
    const yaw = Math.atan2(CX - goal.x, goal.z + CS)
    g.p.set(goal.x - sin(yaw) * 3.2, 0, goal.z + cos(yaw) * 3.2)
    g.flightBase = g.p.y
    g.safe.copy(g.p)
    g.companion(Bot.Lift, g.p)
    // Launch beside the support, approach its crest with the stick and
    // let go of Lift when level. No position edits during the flight.
    let released = false
    for (let frame = 0; frame < 460; frame++) {
      const off = (goal.x - g.p.x) * sin(yaw) - (goal.z - g.p.z) * cos(yaw)
      const speed = g.velocity.x * sin(yaw) - g.velocity.z * cos(yaw)
      const high = g.p.y > goal.y + 0.18
      const forward = high ? Math.max(-0.6, Math.min(0.85, (off - speed * 0.135) * 0.9)) : 0
      if (high && Math.abs(off) < 0.14) released = true
      move(g, { ...idle(), yaw, jump: frame === 0, hover: !released, forward }, step)
      if (g.grounded) break
    }
    expect(released).toBe(true)
    for (let i = 0; i < 60; i++) move(g, { ...idle(), yaw }, step)
    expect(g.grounded).toBe(true)
    expect(g.p.distanceTo(goal)).toBeLessThan(0.13)
    expect(g.flightBase).toBeCloseTo(goal.y, 2)
    // Reverse direction and clear the support.
    for (let i = 0; i < 120; i++) move(g, { ...idle(), yaw: yaw + PI, forward: i < 32 ? 1 : 0, jump: i === 0 }, step)
    expect(g.grounded).toBe(true)
    expect(g.p.y).toBeLessThan(0.6)
  }
})

test('a beam hits the tip and the shoulder of the same claw, and misses the air beneath its tip', () => {
  const m = ship()
  function ray(radius: number, y: number) {
    return m.trace(new V(CX - 2, y, -CS - radius), new V(CX + 2, y, -CS - radius))
  }
  expect(ray(6.42, 7.35)).toBeLessThan(0.6)
  expect(ray(8.23, 3.85)).toBeLessThan(0.6)
  expect(ray(6.42, 4)).toBe(1)
})

test('a blade has a narrow crown and rounded shoulders, not invisible high corners', () => {
  const m = new Landscape(
    3,
    [
      [0, 0, 0, 10],
      [0, 55, 0, 10],
    ],
    [0, 52],
  )
  m.room(0, 20, 50, 72)
  roundSolid(m.block(0, 0, 1.5, 6.4, 3.2, 0, 0), 6.4)
  const top = (x: number) => m.resolve(new V(x, 8, 0), 0.01, 1.92, 0.1)
  expect(top(0)).toBeCloseTo(6.4, 2)
  expect(top(0.48)).toBeLessThan(5.1)
  expect(top(0.48)).toBeGreaterThan(4.8)
  expect(top(0.85)).toBe(0)
  expect(m.trace(new V(0.52, 6, 3), new V(0.52, 6, -3))).toBe(1)
  expect(m.trace(new V(0, 6, 3), new V(0, 6, -3))).toBeLessThan(0.5)
})

test('footing and shots follow both sloping sides and the ridge on every rotated cottage', () => {
  const m = village()
  const houses = m.props.filter((p) => p.kind === 'cottage')
  expect(houses.length).toBeGreaterThan(2)
  for (const p of houses) {
    const r = p.w / 2
    for (const offset of [-0.93, -0.42, 0, 0.42, 0.93]) {
      const x = p.p.x + r * offset * cos(p.yaw) - 1.4 * sin(p.yaw)
      const z = p.p.z + r * offset * sin(p.yaw) + 1.4 * cos(p.yaw)
      const above = new V(x, p.p.y + p.h + 5, z)
      const floor = m.resolve(above, 0.43, 1.92, 0)
      const beam = above.y - m.trace(above, plus(above, 0, -9)) * 9
      // Slates are tilted by 0.54 radians. The half thickness, normal
      // to the face, projects a little further on a vertical ray.
      const surface = p.p.y + p.h + 0.296 * r + (0.51 - Math.abs(offset)) * r * Math.tan(0.54) + 0.17 / cos(0.54)
      expect(beam).toBeCloseTo(surface, 4)
      expect(Math.abs(floor - surface)).toBeLessThan(0.05)
    }
  }
})
