import { expect, test } from 'bun:test'
import { crag, footprint, towers } from './crags'
import { SEA } from '../ui/map'
import { moor } from '../game/surface'
import { island } from './island'

for (const build of [moor, island])
  test(build.name + ' sea stacks are closed faceted rock standing in the water', () => {
    const m = build()
    const stacks = m.props.filter((p) => p.kind === 'skerry')
    expect(stacks.length).toBeGreaterThan(5)
    for (const p of stacks) {
      const out = { n: 0, low: Infinity, high: -Infinity, bad: 0 }
      crag(m, p, {
        vertex(x, y, z, nx, ny, nz) {
          out.n++
          out.low = Math.min(out.low, y)
          out.high = Math.max(out.high, y)
          if (![x, y, z].every(Number.isFinite) || Math.abs(Math.hypot(nx, ny, nz) - 1) > 1e-3) out.bad++
        },
      })
      expect(out.bad).toBe(0)
      expect(out.n).toBeGreaterThan(600)
      // The foot is under the water, and the summit stands clear of it.
      expect(out.low).toBeLessThan(SEA - 2)
      expect(out.high).toBeGreaterThan(SEA + 3)
      expect(towers(p).filter((t) => t.kind === 0).length).toBeGreaterThanOrEqual(3)
      // The foam follows each tower and the shelf, in the same place every time.
      const loops = footprint(p)
      expect(loops.length).toBeGreaterThanOrEqual(4)
      expect(footprint(p)).toEqual(loops)
    }
  })
