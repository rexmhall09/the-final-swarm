import { expect, test } from 'bun:test'
import { island } from './island'
import type { Landscape } from '../ui/map'
import { V } from '../game/math'
import { moor, village } from '../game/surface'

/** Every spot a scavenger can get to from one place without leaving a square round it, with one ordinary jump at a time. */
function roam(m: Landscape, x: number, s: number, y: number, r: number, jump = 1.5) {
  const got = new Map<string, V>(),
    step = 0.5,
    key = (p: V) => `${Math.round(p.x / step)},${Math.round(p.z / step)},${Math.round(p.y * 2)}`,
    first = new V(x, y, -s),
    queue = [first]
  got.set(key(first), first)
  for (const p of queue)
    for (const [dx, dz] of [
      [step, 0],
      [-step, 0],
      [0, step],
      [0, -step],
    ]) {
      const q = new V(p.x + dx, p.y, p.z + dz)
      if (Math.abs(q.x - x) > r || Math.abs(q.z + s) > r) continue
      const top = m.resolve(q, 0.43, 1.92, jump)
      if (Math.hypot(q.x - p.x - dx, q.z - p.z - dz) > 0.05 || top > p.y + jump || top < p.y - 6 || top < -5) continue
      q.y = top
      if (got.has(key(q))) continue
      got.set(key(q), q)
      queue.push(q)
    }
  return (x: number, s: number, y: number, by = 0.8) =>
    [...got.values()].some((p) => Math.hypot(p.x - x, p.z + s) < by && Math.abs(p.y - y) < 0.4)
}

test('the slip leads down to the landing stage, and from that on to the boat', () => {
  const m = village()
  const from = roam(m, 34, -29, m.ground(34, 29), 32)
  expect(from(28, -8, m.ground(28, 8))).toBe(true)
  // The end of the stage, the fore deck and the crate's side of the mast.
  expect(from(57, -29, -3.85)).toBe(true)
  expect(from(53.5, -24.6, -3.7)).toBe(true)
  const crate = m.stock.find((l) => l[2] === 'Upgrade' && l[1] === -24.6)!
  expect(from(crate[0], crate[1], -3.7, 1.6)).toBe(true)
})

test('the old grave can be walked into, and stood on, but not walked through', () => {
  const m = moor(),
    p = m.props.find((p) => p.kind === 'tomb')!,
    y = m.ground(p.p.x, p.p.z),
    walk = roam(m, p.p.x + 11, -p.p.z, m.ground(p.p.x + 11, p.p.z), 20, 1.05)
  // Down the passage and into the chamber.
  expect(walk(p.p.x + 5, -p.p.z, y)).toBe(true)
  expect(walk(p.p.x - 1, -p.p.z + 1.6, y)).toBe(true)
  // Not into the walls, and not up on the turf on foot.
  expect(walk(p.p.x - 5.5, -p.p.z, y, 0.4)).toBe(false)
  expect(walk(p.p.x, -p.p.z, y + 4.7)).toBe(false)
  // A ceiling over it that a shot does not go through.
  expect(m.trace(new V(p.p.x - 1, y + 1.5, p.p.z), new V(p.p.x - 1, y + 9, p.p.z))).toBeLessThan(0.3)
})

test('the cargo in the fallen hold is a way up on to its roof', () => {
  const m = island(),
    roof = m.stock.find((l) => l[2] === 'Upgrade' && l[0] === -4.4)!,
    inside = m.stock.find((l) => l[2] === 'Repair' && l[0] === -8.9)!,
    y = m.ground(roof[0], -roof[1])
  const got = roam(m, 1, 457, m.ground(1, -457), 24)
  expect(got(inside[0], inside[1], y + 0.34)).toBe(true)
  expect(got(roof[0], roof[1], y + 4.9)).toBe(true)
  // It takes the jumps: nobody walks up there.
  expect(roam(m, 1, 457, m.ground(1, -457), 24, 1.05)(roof[0], roof[1], y + 4.9)).toBe(false)
})
