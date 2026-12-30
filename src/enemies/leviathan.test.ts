import { expect, test } from 'bun:test'
import { island } from '../world/island'
import { BROW, CLIMB } from './leviathan'
import { V } from '../game/math'

const m = island(),
  p = m.props.find((p) => p.kind === 'leviathan')!,
  c = Math.cos(p.yaw),
  sn = Math.sin(p.yaw)
/** A spot in the bones' own axes, on the ground or `y` over their base. */
const at = (u: number, v: number, y?: number) => {
  const x = p.p.x + u * c - v * sn,
    z = p.p.z + u * sn + v * c
  return new V(x, y === undefined ? m.ground(x, z) : p.p.y + y, z)
}
/** Every spot that can be got to from `first` a third of a metre at a time, stepping or jumping up no more than `jump`. */
function roam(first: V, jump: number, r = 27, step = 0.34) {
  const got = new Map<string, V>(),
    key = (q: V) => `${Math.round(q.x / step)},${Math.round(q.z / step)},${Math.round(q.y * 2)}`,
    queue = [first]
  got.set(key(first), first)
  for (const o of queue)
    for (const [dx, dz] of [
      [step, 0],
      [-step, 0],
      [0, step],
      [0, -step],
    ]) {
      const q = new V(o.x + dx, o.y, o.z + dz)
      if (Math.abs(q.x - p.p.x) > r || Math.abs(q.z - p.p.z) > r) continue
      const top = m.resolve(q, 0.43, 1.92, jump)
      if (Math.hypot(q.x - o.x - dx, q.z - o.z - dz) > 0.05 || top > o.y + jump || top < o.y - 9) continue
      q.y = top
      if (got.has(key(q))) continue
      got.set(key(q), q)
      queue.push(q)
    }
  return (q: V, by = 0.6) =>
    [...got.values()].some((o) => Math.hypot(o.x - q.x, o.z - q.z) < by && Math.abs(o.y - q.y) < 0.45)
}

test('the jaws and the ribs of the sea giant are walked through from end to end', () => {
  // Between the teeth, down the throat, along the nave to the last ribs, with nothing overhead in the way.
  let q = at(0, 22.4)
  for (let v = 22.4; v > -9; v -= 0.25) {
    const next = at(0, v).setY(q.y),
      want = next.clone(),
      top = m.resolve(next, 0.43, 1.92, 0.33)
    expect(Math.hypot(next.x - want.x, next.z - want.z)).toBeLessThan(0.01)
    q = next.setY(top)
    expect(q.y).toBeCloseTo(m.ground(q.x, q.z), 3)
    expect(m.trace(q.clone().setY(q.y + 1), q.clone().setY(q.y + 4))).toBe(1)
  }
  // The ribs and the jaw are solid, and there is a roof of bone.
  for (const [u, v] of [
    [2.75, 18],
    [-2.75, 18],
  ])
    expect(
      Math.hypot(...((q) => (m.resolve(q, 0.43, 1.92, 0.33), [q.x - at(u, v).x, q.z - at(u, v).z]))(at(u, v))),
    ).toBeGreaterThan(0.2)
  expect(m.trace(at(0, 3).setY(p.p.y + 3), at(0, 3).setY(p.p.y + 12))).toBeLessThan(0.6)
})

test('the fallen ribs are walked up to the spine, and it takes one jump to get along it to the brow', () => {
  const foot = at(CLIMB.foot[0] + 1.2, CLIMB.foot[1] - 0.4),
    aft = at(0.3, -7, CLIMB.spine(-7)),
    brow = at(BROW.u, BROW.v, BROW.y)
  // A walking step is a third of a metre; the grid is a little coarser.
  const walk = roam(foot, 0.4)
  expect(walk(aft)).toBe(true)
  expect(walk(brow)).toBe(false)
  expect(roam(foot, 1.35)(brow)).toBe(true)
  // There is no other way up than the heap.
  expect(roam(at(0, 8), 1.35, 9)(aft)).toBe(false)
}, 240000)

test('what lies in the bones is where a scavenger can stand', () => {
  const best = m.stock.find((l) => l[2] === 'Upgrade' && l[3] === 32)!,
    brow = at(BROW.u, BROW.v, BROW.y)
  expect(Math.hypot(best[0] - brow.x, best[1] + brow.z)).toBeLessThan(1)
  expect(Math.abs(m.ground(best[0], -best[1]) + best[4]! - brow.y)).toBeLessThan(0.4)
  const walk = roam(at(0, 23), 0.5)
  for (const l of m.stock.filter((l) => l !== best && Math.hypot(l[0] - p.p.x, l[1] + p.p.z) < 20))
    expect(walk(new V(l[0], m.ground(l[0], -l[1]), -l[1]), 1.6)).toBe(true)
}, 240000)
