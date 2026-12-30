import { expect, test } from 'bun:test'
import { CAVE, tor } from './cave'
import type { Landscape } from '../ui/map'
import { V } from '../game/math'
import { moor } from '../game/surface'

const m = moor(),
  p = m.props.find((p) => p.kind === 'cave')!,
  c = Math.cos(p.yaw),
  s = Math.sin(p.yaw)
/** A spot in the cave's own axes: across, up, out through its mouth. */
const at = (u: number, y: number, v: number) => new V(p.p.x + u * c - v * s, p.p.y + y, p.p.z + u * s + v * c)

/** Every spot that can be got to from one place, by one ordinary jump at a time. */
function roam(m: Landscape, first: V, jump = 1.45) {
  const got = new Map<string, V>(),
    step = 0.5,
    key = (p: V) => `${Math.round(p.x / step)},${Math.round(p.z / step)},${Math.round(p.y * 2)}`,
    queue = [first]
  got.set(key(first), first)
  for (const q of queue)
    for (const [dx, dz] of [
      [step, 0],
      [-step, 0],
      [0, step],
      [0, -step],
    ]) {
      const n = new V(q.x + dx, q.y, q.z + dz)
      if (Math.hypot(n.x - p.p.x, n.z - p.p.z) > 30) continue
      const top = m.resolve(n, 0.43, 1.92, jump)
      if (
        Math.hypot(n.x - q.x - dx, n.z - q.z - dz) > 0.05 ||
        top > q.y + jump ||
        top > m.headroom(new V(n.x, q.y, n.z), 0.43, 1.92) + 0.01
      )
        continue
      n.y = top
      if (got.has(key(n))) continue
      got.set(key(n), n)
      queue.push(n)
    }
  return (u: number, y: number, v: number, by = 0.7) => [...got.values()].some((q) => q.distanceTo(at(u, y, v)) < by)
}
const mouth = at(9, 0, 20)

test('the cave is walked into at its mouth, through the hall and out at the back', () => {
  const walk = roam(m, mouth, 0.33)
  expect(walk(8.6, 0, 9)).toBe(true)
  expect(walk(-2, 0, -4)).toBe(true)
  expect(walk(5, 0, -10.6)).toBe(true)
  expect(walk(12.3, 0, -18)).toBe(true)
  // Not up on anything on foot, and not into the rock between.
  expect(walk(-12, CAVE.shelf, -1.8)).toBe(false)
  expect(walk(5, 0, -3)).toBe(false)
  expect(walk(-16, 0, 0)).toBe(false)
}, 240000)

test('its finds are reached by jumping: the shelf inside, the top by the fallen blocks', () => {
  const got = roam(m, mouth)
  const finds = m.stock.filter(([x, n]) => Math.hypot(x - p.p.x, n + p.p.z) < 18)
  expect(finds.length).toBe(3)
  for (const [x, n, , , up = 0] of finds) {
    const y = m.ground(x, -n) + up - p.p.y,
      dx = x - p.p.x,
      dz = -n - p.p.z
    expect(got(dx * c + dz * s, y, dz * c - dx * s, 0.9)).toBe(true)
  }
  // The outside is climbed only at the fallen blocks.
  const west = roam(m, at(-22, 0, 0), 0.33)
  expect(west(-18, 2.7, 0)).toBe(false)
}, 240000)

test('its roof stops a shot, but for the hole', () => {
  expect(m.trace(at(-9, 3, -6), at(-9, 12, -6))).toBeLessThan(0.5)
  expect(m.trace(at(8.6, 1.5, 9), at(8.6, 9, 9))).toBeLessThan(0.5)
  expect(m.trace(at(-5.3, 1.5, -2.8), at(-5.3, 12, -2.8))).toBe(1)
}, 240000)

test('the rock that is drawn is where the blocks are', () => {
  let n = 0,
    high = 0,
    worst = 0
  tor(
    p,
    {
      vertex(x, y, z, nx, ny, nz) {
        n++
        if (ny > 0.9) high = Math.max(high, y - p.p.y)
        if (n % 41 || y < p.p.y + 0.5 || y > p.p.y + 2) return
        // Half a metre into the rock behind the face there is something solid, and half a metre out from it nothing.
        const q = new V(x, y, z),
          inward = new V(-nx, -ny, -nz)
        if (Math.abs(ny) > 0.3) return
        if (m.trace(q.clone().addScaledVector(inward, -0.5), q.clone().addScaledVector(inward, 0.5), 0, false) === 1)
          worst++
      },
    },
    true,
  )
  expect(n).toBeGreaterThan(20000)
  // Closed over the top of its highest block, not cut off short of it.
  expect(high).toBeGreaterThan(9.3)
  expect(worst / (n / 41)).toBeLessThan(0.01)
}, 240000)
