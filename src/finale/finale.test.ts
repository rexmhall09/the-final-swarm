import { expect, test } from 'bun:test'
import * as T from 'three'
import { Lighting } from '../render/light'
import { V } from '../game/math'
import { HUSH, Ship } from './finaleShip'
import { Cloth, hawthorn, height, WIND } from './finaleWorld'
import { finale } from '../game/tick'

test('the ending keeps its length and its silence', () => {
  expect(finale).toBe(16.5)
  expect(HUSH).toBe(6.8)
})

test('the ship breaks after the core goes and before the silence', () => {
  const ship = new Ship(new V(-140, 255, -1150), 1.044)
  expect(ship.n).toBeGreaterThan(500)
  expect(ship.n).toBeLessThan(4000)
  expect(ship.bursts.length).toBeGreaterThan(10)
  for (const b of ship.bursts) {
    expect(b.t).toBeGreaterThan(2.18)
    expect(b.t).toBeLessThan(HUSH)
  }
  // It sags: the heart is lower when it goes than when the run starts.
  const before = ship.place(new V(), ship.core, 0, 2.2),
    after = ship.place(new V(), ship.core, 0, HUSH)
  expect(after.y).toBeLessThan(before.y - 20)
})

test('the thorn stands on the slope, grown the same every time, its tips above the turf', () => {
  const base = new V(5.2, height(5.2, -13), -13)
  const a = hawthorn(base, 41),
    b = hawthorn(base, 41)
  expect(a.segs.length).toBe(b.segs.length)
  expect(a.segs.at(-1)!.b.toArray()).toEqual(b.segs.at(-1)!.b.toArray())
  expect(a.tips.length).toBeGreaterThan(20)
  for (const t of a.tips) expect(t.p.y).toBeGreaterThan(base.y + 0.8)
  // It leans downwind.
  const top = a.segs.filter((s) => s.depth === 0).at(-1)!.b
  expect(top.clone().sub(base).dot(WIND)).toBeGreaterThan(0)
})

test('a cloth dropped onto a branch catches and hangs there', () => {
  const L = new Lighting(new T.Scene(), true),
    c = new Cloth(L, 100)
  const branch = { a: new V(-1, 2, 0), b: new V(1, 2, 0), r: 0.05 }
  const rows = 12
  const id = c.add(
    rows,
    3,
    (i, j) => new V((j - 1) * 0.1, 2.6, -0.5 + i * 0.1),
    () => 0xe0452b,
    true,
  )
  const still = (out: V) => out.set(0, 0, 0)
  for (let i = 0; i < 480; i++) c.step(1 / 120, still, [branch], () => 0)
  const s = c.strips[id]
  expect(s.caught).toBeGreaterThanOrEqual(0)
  // Both ends hang below the branch, and nothing fell to the ground.
  for (const k of [s.start, s.start + (rows - 1) * 3]) {
    expect(c.p[k * 3 + 1]).toBeLessThan(2)
    expect(c.p[k * 3 + 1]).toBeGreaterThan(0.5)
  }
})
