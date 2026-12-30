import { expect, test } from 'bun:test'
import { village, moor } from '../game/surface'
import { island } from './island'
import { readGrass, paintBlade } from './grass'
import { bare } from './bare'
import { laneFlowers } from './villageGrass'
import { paving } from './slate'

test('the lane flowers leave the walking line clear and sway with their stems on both detail settings', () => {
  const m = village()
  const lane = readGrass(laneFlowers)
  expect(Math.min(...lane.map(({ x, z }) => m.worn(x, z)))).toBeGreaterThan(1.6)
  for (const fine of [false, true]) {
    let flowers = 0
    for (const b of lane) {
      const wind: number[] = []
      paintBlade(
        m,
        {
          vertex(_x, _y, _z, _nx, _ny, _nz, _c, _mark, weight) {
            wind.push(weight!)
          },
        },
        b,
        fine,
      )
      if (wind.length <= 9) continue
      flowers++
      expect(wind.length).toBe(9 + 3 * (fine ? 6 : 4))
      expect(wind.slice(9).every((w) => w === wind[8] && w > 0)).toBe(true)
    }
    expect(flowers).toBeGreaterThan(50)
  }
})

test('every flagstone sits in the ground and belongs to one tile even where the road crosses a seam', () => {
  const m = village()
  const draw = (left: number, back: number, size: number) => {
    const points: string[] = []
    paving(
      m,
      {
        vertex(x, y, z) {
          const height = y - m.ground(x, z)
          expect(height).toBeWithin(-0.026, 0.051)
          points.push([x, y, z].join())
        },
      },
      left,
      back,
      size,
    )
    return points
  }
  const road = draw(-32, -32, 64)
  expect(road.length).toBeGreaterThan(0)
  expect([...draw(-32, 0, 32), ...draw(0, 0, 32)].sort()).toEqual(road.sort())
})

for (const make of [village, moor, island]) {
  test(make.name + ' blade roots and windblown tips stay on the bank and out of props', () => {
    const m = make()
    const seen = new Set<string>(),
      issues = new Set<string>()
    for (const blade of readGrass(m.grass)) {
      const {
        x,
        z,
        stroke: [h, width, dx, dn],
      } = blade
      const key = x.toFixed(2) + ', ' + (-z).toFixed(2)
      if (seen.has(key)) issues.add('duplicate root at ' + key)
      seen.add(key)
      if (m.ground(x, z) < m.water(x, z) + 0.08) issues.add('wet root at ' + key)
      for (const [a, b] of [
        [x, z],
        [x + dx, z - dn],
        [x + dx + 0.3 * h, z - dn - 0.25 * h],
      ]) {
        if (bare(m.props, a, b) || m.blocks.some((r) => m.inside(r, a, b, width + 0.025)))
          issues.add('solid through blade at ' + key)
      }
    }
    expect(issues).toEqual(new Set<string>())
    expect(seen.size).toBeGreaterThan(1000)
  })
  test(make.name + ' rests both edges of each blade directly in the ground even on sloping banks', () => {
    const m = make()
    let bad = 0
    for (const blade of readGrass(m.grass))
      paintBlade(
        m,
        {
          vertex(x, y, z, _nx, _ny, _nz, _color, _mark, wind) {
            if (wind) return
            const depth = m.ground(x, z) - y
            if (!(depth >= 0 && depth < 0.02)) bad++
          },
        },
        blade,
      )
    expect(bad).toBe(0)
  })
}
