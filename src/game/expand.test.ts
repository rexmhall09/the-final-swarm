import { expect, test } from 'bun:test'
import { chamber } from '../world/chamber'
import { halls } from '../world/facility'
import { island } from '../world/island'
import type { Landscape } from '../ui/map'
import { V } from './math'
import { bodies, Run, SURGE, TOUGH } from './session'
import { ship } from '../world/ship'
import { moor, village } from './surface'

// Everywhere the scavenger can walk or jump to from the start, over a one-metre grid.
function walk(m: Landscape, high = 1.5, shut = false) {
  // Two floors can lie one over the other, under a catwalk.
  const seen = new Set<string>(),
    key = (x: number, z: number, y: number) => `${x},${z},${Math.round(y / 2)}`,
    spots = new Set<string>()
  const queue: [number, number, number][] = [[Math.round(m.start.x), Math.round(m.start.z), m.start.y]]
  for (let i = 0; i < queue.length; i++) {
    const [x, z, y] = queue[i]
    for (const [dx, dz] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const u = x + dx,
        w = z + dz
      if (m.ground(u, w) < -4.7 || Math.abs(u) > 220 || w < m.goal.z - 120) continue
      if (w > m.start.z + 60) {
        if (shut && Math.abs(u - m.start.x) < 60) throw new Error(`Open country behind the start at ${u}, ${-w}`)
        continue
      }
      const q = new V(u, y, w),
        top = m.resolve(q, 0.43, 1.92, high)
      if (Math.hypot(q.x - u, q.z - w) > 0.05 || top > y + high) continue
      if (seen.has(key(u, w, top))) continue
      seen.add(key(u, w, top))
      spots.add(`${u},${w}`)
      queue.push([u, w, top])
    }
  }
  return (x: number, s: number) => {
    for (let a = -2; a <= 2; a++)
      for (let b = -2; b <= 2; b++) if (spots.has(`${Math.round(x) + a},${Math.round(-s) + b}`)) return true
    return false
  }
}

// The way before the areas were made bigger, and how many finds lie off it now.
for (const [build, before] of [
  [village, 97],
  [moor, 505],
  [island, 668],
  [halls, 324],
  [chamber, 226],
  [ship, 753],
] as [() => Landscape, number][])
  test(`${build.name} is a fifth longer, and everything in it can be walked to`, () => {
    const m = build()
    expect(m.length / before).toBeGreaterThan(1.18)
    const got = walk(m),
      missing: string[] = []
    // What a Lift drone is needed for is left out: the island's three ledges.
    for (const [x, s, kind, , up] of [...m.stock, ...m.camps.map(([x, s, k]) => [x, s, k, 0] as const)])
      if (kind !== 'Sea' && !up && !got(x, s)) missing.push(`${kind} at ${x}, ${s}`)
    expect(got(m.goal.x, -m.goal.z - 5)).toBe(true)
    expect(missing.filter((l) => build !== island || !/ (-46, 160|-78, 224|-110, 284)$/.test(l))).toEqual([])
    // Nothing of the new ground lies on what was already there.
    for (const l of m.stock)
      for (const k of m.stock) if (l !== k) expect(Math.hypot(l[0] - k[0], l[1] - k[1])).toBeGreaterThan(5)
  })

test('the hills behind the first two ways in are too steep to walk over', () => {
  for (const build of [village, moor]) walk(build(), 1.05, true)
})

test('every five minutes the machines get stronger, and guardians do not', () => {
  const g = new Run(moor(), 3)
  const life = (t: number) => {
    g.t = t
    return g.spawn('Hunter', g.p).max / g.severity
  }
  expect(life(SURGE - 1)).toBeCloseTo(bodies.Hunter[0] * TOUGH, 4)
  expect(life(SURGE + 1)).toBeCloseTo(bodies.Hunter[0] * TOUGH * 1.05, 4)
  expect(life(SURGE * 40)).toBeCloseTo(bodies.Hunter[0] * TOUGH * 1.6, 4)
  expect(g.respite).toBeUndefined()
  g.t = SURGE * 2
  expect(g.respite).toBe(SURGE)
  const usual = g.strength
  g.guardian!.alert = true
  expect(usual / g.strength).toBeCloseTo(1.08, 4)
})
