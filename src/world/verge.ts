import { bare } from './bare'
import type { GrassSheet } from './grass'
import type { Knot, Landscape } from '../ui/map'
import { hash, hypot, max } from '../game/math'

// Grass for the verges of a path cut into a surveyed place: clumps already drawn by hand for that place, planted again
// along both sides. A blade that would stand on trodden ground, in water, on a cliff or in something solid is left out.
export function verge(m: Landscape, from: GrassSheet, knots: Knot[]): GrassSheet {
  const out: [number, number, ...string[]][] = []
  // Only what stands near the clump being planted is looked at for each of its blades.
  let props = m.props,
    blocks = m.blocks
  const near = (x: number, s: number, wide: number, long: number) => {
    const about = (q: { x: number; z: number }, r: number) =>
      q.x > x - r && q.x < x + wide + r && -q.z > s - r && -q.z < s + long + r
    props = m.props.filter((p) => about(p.p, max(p.w, p.d) + 5))
    blocks = m.blocks.filter((b) => about(b, hypot(b.w, b.d) + 2))
  }
  const grows = (x: number, s: number) => {
    const y = m.ground(x, -s)
    if (y < -4 || y < m.water(x, -s) + 0.1 || m.worn(x, -s) < 1.8) return false
    if (hypot(m.ground(x + 1, -s) - y, m.ground(x, -s - 1) - y) > 0.9) return false
    // Clear of whatever stands there by the length its tip blows over.
    for (const [a, b] of [
      [0, 0],
      [0.7, 0],
      [-0.7, 0],
      [0, 0.7],
      [0, -0.7],
      [0.5, 0.5],
      [-0.5, 0.5],
      [0.5, -0.5],
      [-0.5, -0.5],
    ])
      if (bare(props, x + a, -s + b) || blocks.some((r) => m.inside(r, x + a, -s + b, 0.45))) return false
    return m.floorBelow(x, y + 30, -s) < y + 0.05
  }
  let n = 0
  for (let i = 1; i < knots.length; i++) {
    const [x0, s0] = knots[i - 1],
      [x1, s1] = knots[i],
      len = hypot(x1 - x0, s1 - s0)
    for (let d = 1; d < len; d += 3.2)
      for (const side of [-1, 1]) {
        const k = n++,
          off = side * (2.6 + 2.4 * hash(k * 1.7, x0)) - (side < 0 ? 1.4 : 0),
          x = x0 + ((x1 - x0) * d + (s1 - s0) * off) / len,
          s = s0 + ((s1 - s0) * d - (x1 - x0) * off) / len,
          [, , ...rows] = from[(k * 7 + 3) % from.length]
        near(x, s, max(...rows.map((row) => row.length)) * 0.16, rows.length * 0.18)
        const kept = rows.map((row, j) =>
          [...row]
            .map((c, a) => (c !== ' ' && grows(x + a * 0.16, s + j * 0.18) ? c : ' '))
            .join('')
            .trimEnd(),
        )
        if (kept.filter((row) => row).length > 1) out.push([x, s, ...kept])
      }
  }
  return out
}
