import { expect, test } from 'bun:test'
import { Landscape, type Prop } from '../ui/map'
import { thornFrame } from './ruins'
import { moor, village } from '../game/surface'

test('the surface passes through each authored vertex, independent of the path and props', () => {
  const m = new Landscape(
    0,
    [
      [0, 0, 13, 3],
      [10, 34, -4, 12],
    ],
    [12, 15],
  )
  m.sculpt(
    [-12, 0, 4],
    [
      [-2, 3, 4.2, 4.2],
      [8, 2, 2.6, -7],
      [22, 5, 16, -12],
    ],
  )
  expect(m.ground(0, 2)).toBe(4.2)
  expect(m.ground(4, -8)).toBe(-7)
  expect(m.ground(0, -22)).toBe(16)
  expect(m.ground(2, -8)).toBeCloseTo(-2.2)
  expect(m.ground(-10, -4)).toBeCloseTo(m.sample(-10, -4))
  expect(() =>
    m.sculpt(
      [0, 4],
      [
        [0, 1, 1],
        [8, 2],
      ],
    ),
  ).toThrow()
  expect(() =>
    m.sculpt(
      [0, 3],
      [
        [0, 1, 1],
        [8, 2, 3],
      ],
    ),
  ).toThrow()
})
function corners(p: Prop) {
  const pts = []
  const c = Math.cos(p.yaw),
    s = Math.sin(p.yaw)
  for (const a of [-0.5, 0, 0.5])
    for (const b of [-0.5, -0.25, 0, 0.25, 0.5])
      pts.push([p.p.x + a * p.w * c - b * p.d * s, p.p.z + a * p.w * s + b * p.d * c])
  return pts
}

for (const build of [village, moor]) {
  test(build.name + ' has dry footing under the full width of each wall and a shelf under each home', () => {
    const m = build()
    const issues: string[] = []
    for (const p of m.props) {
      const house = ['cottage', 'gutted', 'belfry'].includes(p.kind)
      if (!house && !['dyke', 'rail', 'fence'].includes(p.kind)) continue
      for (const [x, z] of corners(p)) {
        const y = m.ground(x, z)
        if (y <= m.water(x, z) + 0.12 || (house && (p.p.y - y > 0.38 || y - p.p.y > 0.4))) {
          issues.push(
            `${p.kind} at ${p.p.x}, ${-p.p.z} has ${(p.p.y - y).toFixed(2)}m exposed, ${(y - m.water(x, z)).toFixed(2)}m above water`,
          )
          break
        }
      }
    }
    expect(issues).toEqual([])
  })
  test(
    build.name + ' thorns grow on a bank, with the full trunk and branches clear of cliffs and structures',
    () => {
      const m = build()
      const issues: string[] = []
      for (const p of m.props) {
        if (p.kind !== 'tree') continue
        const f = thornFrame(p)
        const label = `tree at ${p.p.x}, ${-p.p.z}`
        for (let i = 0; i < 12; i++) {
          const a = (i * Math.PI) / 6
          const x = p.p.x + Math.cos(a),
            z = p.p.z + Math.sin(a)
          if (Math.abs(m.ground(x, z) - p.p.y) > 0.52 || m.ground(x, z) <= m.water(x, z)) {
            issues.push(label + ' has no clear bank')
            break
          }
        }
        branches: for (const [x0, y0, z0, x1, y1, z1, w] of f.segs) {
          const len = Math.hypot((x1 - x0) * f.spread, (z1 - z0) * f.spread, (y1 - y0) * f.k)
          const n = Math.ceil(len / 0.12)
          for (let i = 0; i <= n; i++) {
            const t = i / n
            const x = p.p.x + (x0 + (x1 - x0) * t) * f.spread
            const z = p.p.z + (z0 + (z1 - z0) * t) * f.spread
            const y = p.p.y + (y0 + (y1 - y0) * t) * f.k
            if (y - p.p.y < 0.48) continue
            if (y - m.ground(x, z) < w * 0.5 + 0.04) {
              issues.push(label + ' intersects terrain')
              break branches
            }
            for (const b of m.blocks) {
              if (b.x === p.p.x && b.z === p.p.z) continue
              const margin = w * 0.5 + 0.15
              if (y < b.top + margin && y > b.bottom - margin && m.inside(b, x, z, margin)) {
                issues.push(label + ` intersects solid at ${b.x}, ${-b.z}`)
                break branches
              }
            }
          }
        }
      }
      expect(issues).toEqual([])
    },
  )
}
