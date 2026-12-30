import { expect, test } from 'bun:test'
import { keptMotion, motionScale, nextMotion } from './follow'
import { lens } from './framing'
import { Landscape } from '../ui/map'
import { heading, plus, V } from '../game/math'
import { Run, idle } from '../game/session'
import { move, weapon } from '../game/scavenger'

const step = 1 / 60

test('camera motion respects the device until the player makes a choice', () => {
  expect(keptMotion(null, false)).toBe('Full')
  expect(keptMotion(null, true)).toBe('Steady')
  expect(keptMotion('invalid', true)).toBe('Steady')
  expect(keptMotion('', false)).toBe('Full')
  expect(keptMotion('Full', true)).toBe('Full')
  expect(keptMotion('Reduced', true)).toBe('Reduced')
  expect(keptMotion('Steady', false)).toBe('Steady')
  const reduced = nextMotion('Full')
  const steady = nextMotion(reduced)
  expect(motionScale[reduced]).toBeGreaterThan(0)
  expect(motionScale[reduced]).toBeLessThan(1)
  expect(motionScale[steady]).toBe(0)
  expect(motionScale[nextMotion(steady)]).toBe(1)
})

function room() {
  const map = new Landscape(
    3,
    [
      [0, 0, 0, 21],
      [0, 70, 0, 33],
      [0, 126, 0, 24],
    ],
    [0, 98],
  )
  map.room(0, 55, 100, 177)
  const g = new Run(map.finish(), 36)
  g.p.setScalar(0)
  g.yaw = g.pitch = 0
  g.grounded = true
  g.camera(1)
  return g
}

test('the gun tracks a raw turn instantly, and still points along the shoulder sight during a zoom', () => {
  const g = room()
  expect(g.lens.x).toBeCloseTo(1.44, 5)
  expect(g.lens.z).toBeCloseTo(5.07, 5)
  for (const reach of [8, 2, 0, 5.07]) {
    for (let k = 0; k < 14; k++) {
      const i = { ...idle(0.19 * k), pitch: 0.08, reach, fire: true }
      move(g, i, step)
      expect(g.aim.distanceTo(heading(i.yaw, i.pitch))).toBeLessThan(1e-8)
      expect(g.lens.distanceTo(g.eye)).toBe(0)
      g.fireCd = g.heat = 0
      weapon(g, i, step)
      const ray = g.beams.at(-1)!.b.clone().sub(g.lens).normalize()
      expect(ray.distanceTo(g.aim)).toBeLessThan(1e-6)
    }
  }
})

test('wheel distance eases without overshooting, with the same response across frame rates', () => {
  for (const hz of [30, 60, 120]) {
    const g = room()
    g.reach = 8
    let prev = g.zoom
    for (let k = 1; k <= hz / 3; k++) {
      g.camera(1 / hz)
      expect(g.zoom).toBeGreaterThanOrEqual(prev)
      expect(g.zoom).toBeLessThanOrEqual(8)
      if (k === hz / 10) expect(g.zoom).toBeCloseTo(8 - 2.93 * 4.6 * Math.exp(-3.6), 5)
      prev = g.zoom
    }
    expect(g.zoom).toBeCloseTo(8, 3)
    g.reach = 0
    g.camera(step)
    expect(g.first).toBe(true)
    expect(g.eye.distanceTo(plus(g.p, 0, 1.68))).toBeLessThan(0.001)
  }
})

test('a post alongside the camera tucks the shoulder, then restores it smoothly', () => {
  const g = room()
  g.map.block(1, -3.5, 0.3, 4, 0.3, 0, 0)
  g.camera(step)
  expect(g.zoom).toBeGreaterThan(5)
  expect(g.eye.x).toBeGreaterThan(0.5)
  expect(g.eye.x).toBeLessThan(1)
  expect(g.map.trace(new V(0, 1.68, 0), g.lens, 0.2)).toBe(1)
  g.p.x = -2
  let side = g.eye.x
  for (let k = 0; k < 36; k++) {
    g.camera(step)
    const now = g.eye.x - g.p.x
    expect(now - side).toBeGreaterThanOrEqual(-1e-6)
    expect(now - side).toBeLessThan(0.18)
    side = now
  }
  expect(side).toBeCloseTo(1.44, 2)
})

test('a backing wall cuts the camera in immediately and releases the arm gradually', () => {
  const g = room()
  g.map.block(0, -1, 20, 4, 0.6, 0, 0)
  g.camera(step)
  expect(g.first).toBe(true)
  expect(g.eye.z).toBeLessThan(0.5)
  g.p.z -= 7
  g.camera(step)
  expect(g.zoom).toBeGreaterThan(0.5)
  expect(g.zoom).toBeLessThan(1.6)
  for (let k = 0; k < 40; k++) g.camera(step)
  expect(g.zoom).toBeCloseTo(5.07, 3)
  expect(g.first).toBe(false)
})

test('the camera can skim a rising bank without jumping in half-metre steps', () => {
  const g = room()
  g.map.ground = (_x, z) => Math.max(0, z * 0.7)
  g.camera(1)
  let last = g.eye.z
  for (let k = 1; k <= 100; k++) {
    g.pitch = 0.002 * k
    g.camera(step)
    expect(g.eye.y - g.map.ground(g.eye.x, g.eye.z)).toBeGreaterThanOrEqual(0.219)
    expect(Math.abs(g.eye.z - last)).toBeLessThan(0.025)
    last = g.eye.z
  }
})

test('a stair and a dash soften as they arrive, shooting never pulses the lens', () => {
  const g = room()
  g.p.y += 0.18
  const y = g.lens.y
  g.camera(step)
  expect(g.lens.y - y).toBeGreaterThan(0)
  expect(g.lens.y - y).toBeLessThan(0.06)
  g.recoil = 1
  g.camera(step)
  expect(g.follow.widen).toBe(0)
  g.dash = 0.224
  g.camera(step)
  expect(g.follow.widen).toBeGreaterThan(0.1)
  expect(g.follow.widen).toBeLessThan(1)
  g.dash = 0
  for (let k = 0; k < 40; k++) g.camera(step)
  expect(g.lens.y - y).toBeCloseTo(0.18, 3)
  expect(g.follow.widen).toBeCloseTo(0, 4)
})

test('free look keeps the sight in place and the orbit on the same side through a full turn', () => {
  const g = room()
  const sight = g.eye.clone()
  for (let k = 1; k <= 100; k++) {
    g.orbit = (k * 2 * Math.PI) / 100
    g.camera(step)
    expect(g.eye.distanceTo(sight)).toBeLessThan(1e-6)
    expect(g.lens.x * Math.cos(g.orbit) + g.lens.z * Math.sin(g.orbit)).toBeCloseTo(1.44, 4)
  }
})

test('portrait and tablet framing change continuously across a window resize', () => {
  for (let w = 318; w <= 1220; w++) expect(Math.abs(lens(w / 844) - lens((w - 1) / 844))).toBeLessThan(0.05)
})
