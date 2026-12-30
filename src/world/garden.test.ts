import { expect, test } from 'bun:test'
import { GARDEN, land, wet } from './garden'
import { V } from '../game/math'
import { ship } from './ship'

const m = ship(),
  p = m.props.find((p) => p.kind === 'garden')!,
  // A point in the garden's own axes: +x north, +z towards the nave.
  at = (x: number, y: number, z: number) => new V(p.p.x + z, y, p.p.z - x)

/** Everywhere within reach of a spot, half a metre at a time, with jumps no higher than `jump`. */
function roam(from: V, jump: number, reach = 20) {
  const got = new Map<string, V>(),
    key = (q: V) => `${Math.round(q.x * 2)},${Math.round(q.z * 2)},${Math.round(q.y * 2)}`,
    queue = [from]
  got.set(key(from), from)
  for (const a of queue)
    for (const [dx, dz] of [
      [0.5, 0],
      [-0.5, 0],
      [0, 0.5],
      [0, -0.5],
    ]) {
      const q = new V(a.x + dx, a.y, a.z + dz)
      if (Math.hypot(q.x - p.p.x, q.z - p.p.z) > reach) continue
      const top = m.resolve(q, 0.43, 1.92, jump)
      if (Math.hypot(q.x - a.x - dx, q.z - a.z - dz) > 0.05 || top > a.y + jump || top < -5) continue
      // No getting up through what is overhead.
      if (m.headroom(new V(q.x, a.y, q.z), 0.43, 1.92) < top - 0.01) continue
      q.y = top
      if (got.has(key(q))) continue
      got.set(key(q), q)
      queue.push(q)
    }
  return (to: V, by = 0.8) =>
    [...got.values()].some((q) => Math.hypot(q.x - to.x, q.z - to.z) < by && Math.abs(q.y - to.y) < 0.4)
}
const nave = new V(-3, 0, p.p.z)

test('the glass garden is walked into from the nave, over its turf and round its ring', () => {
  const walk = roam(nave, 0.34)
  expect(walk(at(0, 0, 9))).toBe(true)
  expect(walk(at(0, land(0, 3), 3))).toBe(true)
  // Up the rise to the thorn, and across the stream.
  expect(walk(at(-1.6, land(-1.6, -2.6), -2.6))).toBe(true)
  expect(walk(at(5, land(5, 0), 0))).toBe(true)
  expect(walk(at(0, 0, -9))).toBe(true)
  // Up the fallen length and round the ring beam to the far side of the gap it left.
  expect(walk(at(-9, 3.4, 5.2))).toBe(true)
  expect(walk(at(10, 3.4, 0))).toBe(true)
  expect(walk(at(-5.25, 3.4, -9.1))).toBe(true)
}, 240000)

test('the ring beam is climbed to by the wall and the tank too, and leads to the best find', () => {
  const jump = roam(nave, 1.4)
  const { wall, tank, turf } = GARDEN
  expect(jump(at((wall.from[0] + wall.to[0]) / 2, turf + wall.h, (wall.from[1] + wall.to[1]) / 2))).toBe(true)
  expect(jump(at(Math.sin(tank.a) * tank.r, tank.h, Math.cos(tank.a) * tank.r))).toBe(true)
  const finds = m.stock.filter(([x, s]) => Math.hypot(x - p.p.x, -s - p.p.z) < 13)
  expect(finds.length).toBe(3)
  for (const [x, s, , , up = 0] of finds) expect(jump(new V(x, up, -s))).toBe(true)
  // The length that fell leaves a gap in it.
  const gap = (10.5 * Math.PI) / 8
  expect(jump(at(Math.sin(gap) * 9.9, 3.4, Math.cos(gap) * 9.9), 0.4)).toBe(false)
}, 240000)

test('a broken pane is a second way in, from the ledge outside', () => {
  // Shut the door, and go round by the ledge.
  const b = m.block(p.p.x + 11.2, -p.p.z, 0.4, 3, 4.6, 0, 0),
    round = roam(nave, 1.4)
  expect(round(at(9.2, 0, 3.8))).toBe(true)
  expect(roam(nave, 0.5)(at(9.2, 0, 3.8))).toBe(false)
  b.top = b.bottom
}, 240000)

test('the glass that is whole stops a shot and a body', () => {
  for (let i = 1; i < 16; i++) {
    const a = (i * Math.PI) / 8,
      [s, c] = [Math.sin(a), Math.cos(a)]
    for (const [y, k] of [
      [2, 0],
      [4.2, 1],
      [5.7, 2],
      [7, 3],
    ]) {
      const open = m.trace(at(s * 8, y, c * 8), at(s * 12.6, y, c * 12.6)) === 1
      expect([i, k, open]).toEqual([
        i,
        k,
        ['3,0', '2,1', '10,1', '11,1', '11,2', '12,2', '4,3', '14,3'].includes(`${i},${k}`),
      ])
    }
  }
  expect(m.trace(at(3, 5, 0), at(3, 14, 0))).toBeLessThan(0.7)
})

test('the stream runs between banks, from the spring to the kerb, clear of the wall and the thorn', () => {
  expect(wet(GARDEN.thorn.x, GARDEN.thorn.z)).toBeGreaterThan(2)
  for (const [x, z] of [GARDEN.wall.from, GARDEN.wall.to]) expect(wet(x, z)).toBeGreaterThan(2)
})
